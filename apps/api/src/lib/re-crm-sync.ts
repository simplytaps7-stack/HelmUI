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
  if (cfg.crmProvider && crmProviderReady(cfg.crmProvider)) await enqueueJob({ userId: ownerId, kind: "re.crm_native", payload: { leadId, event, provider: cfg.crmProvider }, idempotencyKey: `crmn:${cfg.crmProvider}:${leadId}:${event}:${version.getTime()}`, maxAttempts: 5 });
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

// ---------- M26 native CRM adapters: upsert the lead as a HubSpot contact / Salesforce Lead / Zoho Lead ----------
// Helm deletes never delete CRM records (the CRM is the system of record); they are logged instead.
type Provider = "hubspot" | "salesforce" | "zoho";
export const crmProviderReady = (p: Provider) => p === "hubspot" ? Boolean(env.HUBSPOT_TOKEN) : p === "salesforce" ? Boolean(env.SALESFORCE_TOKEN && env.SALESFORCE_INSTANCE_URL) : Boolean(env.ZOHO_TOKEN);
const HS_STATUS: Record<string, string> = { new: "NEW", contacting: "ATTEMPTED_TO_CONTACT", contacted: "CONNECTED", qualified: "OPEN", nurturing: "OPEN", viewing: "IN_PROGRESS", offer: "IN_PROGRESS", closing: "OPEN_DEAL", won: "OPEN_DEAL", lost: "UNQUALIFIED" };
export function crmRequest(p: Provider, lead: typeof reLeads.$inferSelect): { url: string; method: string; headers: Record<string, string>; body: unknown } | { skip: string } {
  const [first, ...rest] = lead.name.trim().split(/\s+/); const last = rest.join(" ") || first;
  const about = [lead.interest && `Interest: ${lead.interest}`, lead.budget && `Budget: ${lead.budget}`, `Stage: ${lead.stage}`, `Helm lead ${lead.id}`].filter(Boolean).join(" · ");
  if (p === "hubspot") {
    if (!lead.email) return { skip: "HubSpot contacts are matched by email and this lead has none" };
    return { url: `${env.HUBSPOT_API_BASE}/crm/v3/objects/contacts/batch/upsert`, method: "POST", headers: { Authorization: `Bearer ${env.HUBSPOT_TOKEN}` },
      body: { inputs: [{ idProperty: "email", id: lead.email, properties: { email: lead.email, firstname: first, lastname: rest.join(" "), phone: lead.phone, hs_lead_status: HS_STATUS[lead.stage] ?? "OPEN" } }] } };
  }
  if (p === "salesforce") // upsert by an external id field the admin adds once: Lead.Helm_Lead_Id__c (text, unique, external id)
    return { url: `${env.SALESFORCE_INSTANCE_URL!.replace(/\/$/, "")}/services/data/v60.0/sobjects/Lead/Helm_Lead_Id__c/${encodeURIComponent(lead.id)}`, method: "PATCH", headers: { Authorization: `Bearer ${env.SALESFORCE_TOKEN}` },
      body: { FirstName: rest.length ? first : null, LastName: last, Company: "Individual", Email: lead.email || null, Phone: lead.phone || null, LeadSource: lead.source, Description: about } };
  if (!lead.email && !lead.phone) return { skip: "Zoho duplicate check needs an email or phone" };
  return { url: `${env.ZOHO_API_BASE}/crm/v6/Leads/upsert`, method: "POST", headers: { Authorization: `Zoho-oauthtoken ${env.ZOHO_TOKEN}` },
    body: { data: [{ First_Name: rest.length ? first : undefined, Last_Name: last, Email: lead.email || undefined, Phone: lead.phone || undefined, Lead_Source: lead.source, Description: about }], duplicate_check_fields: lead.email ? ["Email"] : ["Phone"] } };
}
const crmLog = (ownerId: string, leadId: string, title: string, detail: string, status: string, extra: Record<string, unknown> = {}) =>
  getDb().insert(activityEntries).values({ id: newId("act"), userId: ownerId, title, detail, status, taskId: null, actionId: null, metadata: { kind: "re_lead", leadId, ...extra } } as any);
export async function handleCrmNative(job: any): Promise<Record<string, unknown>> {
  const ownerId = String(job.userId || ""); const { leadId, event, provider } = job.payload ?? {};
  const name = { hubspot: "HubSpot", salesforce: "Salesforce", zoho: "Zoho" }[provider as Provider];
  if (!name || !crmProviderReady(provider)) return { skipped: true, reason: "crm_provider_not_configured" };
  const [lead] = await getDb().select().from(reLeads).where(eq(reLeads.id, String(leadId))).limit(1);
  if (!lead || lead.userId !== ownerId || event === "lead.deleted") { await crmLog(ownerId, String(leadId), `${name}: lead removed in Helm`, `The ${name} record is kept (Helm never deletes CRM records).`, "info", { crmSync: "delete_kept" }); return { skipped: true, reason: "delete_kept" }; }
  const req = crmRequest(provider, lead);
  if ("skip" in req) { await crmLog(ownerId, lead.id, `${name} sync skipped · ${lead.name}`, req.skip, "info", { crmSync: "skipped" }); return { skipped: true, reason: req.skip }; }
  let r: Response;
  try { r = await fetch(req.url, { method: req.method, redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { "Content-Type": "application/json", ...req.headers }, body: JSON.stringify(req.body) }); }
  catch (err: any) { throw Object.assign(new Error(`${name} unreachable: ${err?.message || err}`), { retryable: true }); }
  const j: any = await r.json().catch(() => ({}));
  if (r.status >= 500 || r.status === 429) throw Object.assign(new Error(`${name} ${r.status}`), { retryable: true });
  const recordErr = provider === "zoho" ? (j?.data?.[0]?.status === "error" ? j.data[0].message || "record rejected" : null) : r.status === 207 ? j?.errors?.[0]?.message || "partial failure" : null;
  if (!r.ok || recordErr) { await crmLog(ownerId, lead.id, `${name} sync rejected · ${lead.name}`, `${name} answered ${r.status}: ${recordErr || j?.message || j?.[0]?.message || "rejected"}; not retried`, "blocked", { crmSync: "rejected", provider }); return { delivered: false, status: r.status }; }
  const id = provider === "zoho" ? j?.data?.[0]?.details?.id : provider === "hubspot" ? j?.results?.[0]?.id : j?.id;
  return { delivered: true, status: r.status, crmId: id ?? null };
}
