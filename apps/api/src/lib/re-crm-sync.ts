// M22 CRM sync: every lead create/update/delete is pushed to the owner's CRM webhook as a signed, idempotent upsert.
// Queued on the jobs table (one job per lead version), so a slow or down CRM never blocks lead work and 5xx/network errors retry with backoff.
import { createHmac, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { activityEntries, reLeads } from "../db/schema.js";
import { enqueueJob } from "./jobs.js";
import { newId } from "./ids.js";

export const newCrmSecret = () => `whsec_${randomBytes(24).toString("hex")}`;
// Trust boundary: the owner chooses the URL and the server calls it. https only; plain http just for localhost outside production.
// shortcut: hostname check only (no DNS resolution), so a public name pointing at a private IP is not caught; resolve + re-check before each call if that matters.
export function crmUrlProblem(raw: string): string | null {
  let u: URL; try { u = new URL(raw); } catch { return "not a valid URL"; }
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (u.protocol === "http:" && local && env.NODE_ENV !== "production") return null;
  if (u.protocol !== "https:") return "must use https";
  if (local || /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|127\.)/.test(host) || /^(fc|fd|fe80)/.test(host) || host.endsWith(".internal") || host.endsWith(".local")) return "private or local addresses are not allowed";
  if (u.username || u.password) return "credentials in the URL are not allowed";
  return null;
}

export async function queueCrmSync(ownerId: string, leadId: string, event: "lead.created" | "lead.updated" | "lead.deleted", version: Date) {
  const { getLeadSettings } = await import("../routes/re-leads.js"); // lazy: re-leads calls this module
  const cfg = await getLeadSettings(ownerId) as any;
  if (!cfg.crmWebhookUrl) return null;
  return enqueueJob({ userId: ownerId, kind: "re.crm_sync", payload: { leadId, event }, idempotencyKey: `crm:${leadId}:${event}:${version.getTime()}`, maxAttempts: 5 });
}

export async function handleCrmSync(job: any): Promise<Record<string, unknown>> {
  const { getLeadSettings, leadDto } = await import("../routes/re-leads.js");
  const ownerId = String(job.userId || ""); const { leadId, event } = job.payload ?? {};
  const cfg = await getLeadSettings(ownerId) as any;
  if (!cfg.crmWebhookUrl || !cfg.crmWebhookSecret) return { skipped: true, reason: "crm_sync_disabled" };
  const problem = crmUrlProblem(cfg.crmWebhookUrl); if (problem) return { skipped: true, reason: `crm_url_${problem}` };
  const [lead] = await getDb().select().from(reLeads).where(eq(reLeads.id, String(leadId))).limit(1);
  // Always the latest state (an upsert), plus updatedAt so the CRM can drop an older delivery that arrives late after a retry.
  const body = JSON.stringify(lead && lead.userId === ownerId ? { event, sentAt: new Date().toISOString(), lead: leadDto(lead) } : { event: "lead.deleted", sentAt: new Date().toISOString(), leadId });
  const sig = createHmac("sha256", cfg.crmWebhookSecret).update(body).digest("hex");
  let r: Response;
  try { r = await fetch(cfg.crmWebhookUrl, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(15_000), body,
    headers: { "Content-Type": "application/json", "X-Helm-Event": String(event), "X-Helm-Signature": `sha256=${sig}`, "Idempotency-Key": String(job.idempotencyKey ?? job.id) } }); }
  catch (err: any) { throw Object.assign(new Error(`CRM unreachable: ${err?.message || err}`), { retryable: true }); }
  if (r.ok) return { delivered: true, status: r.status };
  if (r.status >= 500 || r.status === 429) throw Object.assign(new Error(`CRM ${r.status}`), { retryable: true });
  await getDb().insert(activityEntries).values({ id: newId("act"), userId: ownerId, title: "CRM sync rejected", detail: `CRM answered ${r.status} for lead ${leadId}; not retried`, status: "blocked", taskId: null, actionId: null, metadata: { kind: "re_lead", leadId, crmSync: "rejected" } } as any);
  return { delivered: false, status: r.status };
}
