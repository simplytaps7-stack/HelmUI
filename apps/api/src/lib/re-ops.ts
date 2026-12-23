import { createHash } from "node:crypto";
import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { actionAudits, actions, activityEntries, notifications, reDeals, reLeads, reProperties, reRecords, reTeamMembers, tasks, users } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { assignableUsers, getLead, getLeadSettings, listLeads, updateLead } from "../routes/re-leads.js";
import { computeActionHash } from "./approval-policy.js";
import { executeApprovedAction } from "./executors.js";
import { newId } from "./ids.js";
import { actorFor, leadAssign, leadCapture, leadSendMessage, runApproved } from "./re-lead-tools.js";

// Real estate operations workflows N1-N36 (Docs/real estate/workflows_plan.md). Each workflow is a playbook built from a few
// shared step tools that work on one "case" row in re_records. Sends need an approved approval step in the same run;
// government portal steps ([you]) are approval steps completed by entering the official number (POST /v1/re/ops/portal/:actionId).

type Rec = typeof reRecords.$inferSelect;
const DAY = 86_400_000;
const bad = (code: string, message: string, status = 400) => new AppError({ code, message, status, retryable: false });

// Fees, deadlines and thresholds are settings (defaults from public sources; confirm with your broker/legal team).
export const OPS_DEFAULTS = {
  dldFeePct: 4, dldAdminAed: 580, trusteeFeeAed: 4200, mortgageRegPct: 0.25, saleCommissionPct: 2, rentCommissionPct: 5, vatPct: 5,
  agentSplitPct: 50, maxDiscountPct: 5, amlCashThresholdAed: 55000, recordRetentionYears: 5, renewalNoticeDays: 90,
  reservationDays: 7, listingReviewDays: 14, expiryAlertDays: 30, staleListingDays: 14, approvalEscalationHours: 24,
};
export type OpsSettings = typeof OPS_DEFAULTS;
export async function opsSettings(userId: string): Promise<OpsSettings> {
  const [s] = await getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), eq(reRecords.kind, "settings"))).limit(1);
  return { ...OPS_DEFAULTS, ...((s?.data as any)?.values ?? {}) };
}
export async function saveOpsSettings(userId: string, values: Partial<OpsSettings>) {
  const clean = z.object(Object.fromEntries(Object.keys(OPS_DEFAULTS).map((k) => [k, z.number().min(0).max(10_000_000).optional()]))).strict().parse(values);
  const [s] = await getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), eq(reRecords.kind, "settings"))).limit(1);
  const merged = { ...((s?.data as any)?.values ?? {}), ...clean };
  if (s) await getDb().update(reRecords).set({ data: { values: merged }, updatedAt: new Date() }).where(eq(reRecords.id, s.id));
  else await getDb().insert(reRecords).values({ id: newId("rec"), userId, kind: "settings", title: "Workflow settings", data: { values: merged } });
  return opsSettings(userId);
}

// ---------- text facts: "offer price: AED 1.2m, deposit 120k, owner email: a@b.com, end: 2027-03-01" ----------
export function money(v: string): number | null {
  const m = String(v).toLowerCase().replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(m|mn|million|k|thousand)?\b/);
  if (!m) return null;
  const n = Number(m[1]) * (/^m/.test(m[2] ?? "") ? 1_000_000 : /^(k|th)/.test(m[2] ?? "") ? 1_000 : 1);
  return Number.isFinite(n) ? Math.round(n) : null;
}
const KEY = (k: string) => k.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
// A key starts after a separator (start, comma, semicolon, colon, newline) and ends at ":" or "="; its value runs to the next key.
export function facts(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const ms = [...text.matchAll(/(?<=^|[,;\n:(]\s*)([a-zA-Z][a-zA-Z0-9 /_-]{0,30}?)\s*[:=](?!\/)\s*/g)];
  ms.forEach((m, i) => { const v = text.slice(m.index! + m[0].length, i + 1 < ms.length ? ms[i + 1].index! : text.length).replace(/[\s,;]+$/, "").trim(); if (v) out[KEY(m[1])] = v; });
  const email = text.match(/[^\s,;:]+@[^\s,;]+\.[a-z]{2,}/i)?.[0];
  if (email && !Object.values(out).some((v) => v.includes(email))) out.email = email;
  return out;
}
const num = (d: Record<string, any>, ...keys: string[]) => { for (const k of keys) { const v = d[k]; if (v != null && v !== "") { const n = typeof v === "number" ? v : money(String(v)); if (n != null) return n; } } return null; };
const date = (v: any) => { const t = v ? Date.parse(String(v)) : NaN; return Number.isFinite(t) ? new Date(t) : null; };
const aed = (n: number | null | undefined) => (n == null ? "—" : `AED ${Math.round(n).toLocaleString("en-US")}`);
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ---------- records ----------
async function getRec(userId: string, id: string) {
  const [r] = await getDb().select().from(reRecords).where(and(eq(reRecords.id, id), eq(reRecords.userId, userId))).limit(1);
  if (!r) throw bad("case_not_found", "Case not found", 404);
  return r;
}
async function patchRec(r: Rec, patch: { data?: Record<string, any>; status?: string; title?: string; dueAt?: Date | null; propertyId?: string | null; dealId?: string | null; leadId?: string | null }) {
  const data = { ...(r.data as any), ...(patch.data ?? {}) };
  const [u] = await getDb().update(reRecords).set({ ...patch, data, updatedAt: new Date() } as any).where(eq(reRecords.id, r.id)).returning();
  return u;
}
async function log(userId: string, r: Rec, title: string, detail: string, status = "info") {
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: title.slice(0, 300), detail: detail.slice(0, 2000), status, taskId: null, actionId: null, metadata: { kind: "re_ops", recordId: r.id, caseKind: r.kind, by: "ai" } } as any);
}
async function notify(userId: string, title: string, body: string, meta: Record<string, unknown> = {}) {
  await getDb().insert(notifications).values({ id: newId("ntf"), userId, title: title.slice(0, 300), body, read: false, taskId: null, actionId: null, metadata: { kind: "re_ops", ...meta } } as any);
}
// Same item -> same task id, so reruns never create copies.
async function task(userId: string, key: string, title: string, dueInDays = 1, recordId?: string) {
  const id = `task_ops_${createHash("sha256").update(`${userId}:${key}`).digest("hex").slice(0, 24)}`;
  const now = new Date();
  const res = await getDb().insert(tasks).values({ id, userId, title: title.slice(0, 500), prompt: title, kind: "re_ops", status: "scheduled", plan: [], evidence: [], input: { recordId }, state: {}, suggestions: [], artifactIds: [], nextRunAt: new Date(now.getTime() + dueInDays * DAY), createdAt: now, updatedAt: now } as any).onConflictDoNothing().returning({ id: tasks.id });
  return { id, created: res.length > 0, title };
}

async function subjects(userId: string) {
  const actor = await actorFor(userId);
  const [leads, props, deals] = await Promise.all([
    listLeads(actor),
    getDb().select().from(reProperties).where(eq(reProperties.userId, userId)).limit(1000),
    getDb().select().from(reDeals).where(eq(reDeals.userId, userId)).orderBy(desc(reDeals.updatedAt)).limit(1000),
  ]);
  return { actor, leads, props, deals };
}
const longest = <T>(rows: T[], name: (r: T) => string, low: string): T | undefined => rows.filter((r) => { const n = name(r).trim().toLowerCase(); return n.length >= 3 && low.includes(n); }).sort((a, b) => name(b).length - name(a).length)[0];

const OPEN_KINDS = ["listing", "sale", "tenancy", "maintenance", "research", "campaign", "import", "target", "policy", "assignment", "feedback", "commission"] as const;
const openSchema = z.object({ kind: z.enum(OPEN_KINDS), text: z.string().max(8000).optional().default(""), createProperty: z.boolean().optional() }).strict();
// Find or open the case for the deal / property / lead named in the request, and record the facts it gives.
export async function opsOpen(userId: string, input: unknown) {
  const b = openSchema.parse(input);
  const text = b.text.replace(/^\s*(?:\/?workflow|run|execute)\s+n\d{1,2}\b\s*[:\-]?\s*(?:for\s+)?/i, "").trim();
  const low = text.toLowerCase();
  const { leads, props, deals } = await subjects(userId);
  let deal = longest(deals, (d) => d.title, low) ?? longest(deals, (d) => d.clientName, low);
  let prop = longest(props, (p) => p.title, low) ?? (deal?.propertyId ? props.find((p) => p.id === deal!.propertyId) : undefined);
  const lead = longest(leads, (l) => l.name, low) ?? (deal?.leadId ? leads.find((l) => l.id === deal!.leadId) : undefined);
  if (!deal && lead && ["sale", "commission"].includes(b.kind)) deal = deals.find((d) => d.leadId === lead.id && !["won", "lost"].includes(d.stage));
  if (!prop && deal?.propertyId) prop = props.find((p) => p.id === deal!.propertyId);
  const f = facts(text);
  if (!prop && b.createProperty && f.area) { // N1: a new instruction from an owner creates the property record
    const title = (f.property || f.title || `${f.type || "Property"} in ${f.area}`).slice(0, 300);
    [prop] = await getDb().insert(reProperties).values({ id: newId("prop"), userId, title, area: f.area.slice(0, 200), priceAed: num(f, "asking_price", "price"), priceLabel: f.asking_price || f.price || "", status: "new_listing", kind: (f.type || "apartment").toLowerCase().slice(0, 60), sqft: num(f, "sqft", "size"), beds: num(f, "beds", "bedrooms") } as any).returning();
  }
  const refs = { leadId: lead?.id ?? null, propertyId: prop?.id ?? null, dealId: deal?.id ?? null };
  const subjectName = deal?.title || prop?.title || lead?.name || (text.split(/[,:;]/)[0] || b.kind).slice(0, 120);
  const match = (r: Rec) => (refs.dealId && r.dealId === refs.dealId) || (!refs.dealId && refs.propertyId && r.propertyId === refs.propertyId) || (!refs.dealId && !refs.propertyId && refs.leadId && r.leadId === refs.leadId) || (!refs.dealId && !refs.propertyId && !refs.leadId && r.title.toLowerCase() === `${b.kind}: ${subjectName}`.toLowerCase());
  const open = (await getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), eq(reRecords.kind, b.kind))).orderBy(desc(reRecords.updatedAt)).limit(500)).filter((r) => !["closed", "cancelled"].includes(r.status));
  let rec = open.find(match);
  const now = new Date().toISOString();
  if (!rec) {
    [rec] = await getDb().insert(reRecords).values({ id: newId("rec"), userId, kind: b.kind, title: `${b.kind}: ${subjectName}`.slice(0, 300), ...refs, data: { fields: {}, history: [], outbox: [] } }).returning();
    await log(userId, rec, `Case opened · ${rec.title}`, text.slice(0, 500));
  }
  const d = rec.data as any;
  rec = await patchRec(rec, { ...Object.fromEntries(Object.entries(refs).filter(([, v]) => v)), data: { fields: { ...(d.fields ?? {}), ...f }, history: [...(d.history ?? []), ...(text ? [{ at: now, text: text.slice(0, 1000) }] : [])].slice(-50) } });
  return { recordId: rec.id, title: rec.title, kind: rec.kind, status: rec.status, leadId: rec.leadId, propertyId: rec.propertyId, dealId: rec.dealId, fields: (rec.data as any).fields, newFacts: f };
}

// Required fields/documents: missing items become tasks (one per item). strict=true stops the run instead.
const reqSchema = z.object({ recordId: z.string().min(1), fields: z.array(z.string()).optional().default([]), docs: z.array(z.string()).optional().default([]), strict: z.boolean().optional(), label: z.string().max(200).optional() }).strict();
export async function opsRequire(userId: string, input: unknown) {
  const b = reqSchema.parse(input);
  const r = await getRec(userId, b.recordId); const d = r.data as any; const fl = d.fields ?? {};
  const docsGiven = String(fl.docs ?? fl.documents ?? "").toLowerCase();
  const has = (k: string) => k.split("|").some((x) => fl[x] != null && String(fl[x]).trim() !== "" && String(fl[x]).toLowerCase() !== "missing");
  const missing = [...b.fields.filter((k) => !has(k)).map((k) => k.split("|")[0]), ...b.docs.filter((k) => !has(k) && !docsGiven.includes(k.replace(/_/g, " "))).map((k) => `document: ${k.replace(/_/g, " ")}`)];
  if (b.strict && missing.length) throw bad("case_incomplete", `${b.label || "Missing on this case"}: ${missing.join(", ")}. Add it in chat (e.g. "${missing[0].replace("document: ", "")}: ...") or on the approval card, then run the workflow again.`);
  const made = [];
  for (const m of missing) made.push(await task(userId, `${r.id}:missing:${m}`, `${r.title}: get ${m.replace(/_/g, " ")}`, 2, r.id));
  await patchRec(r, { data: { missing } });
  return { recordId: r.id, complete: missing.length === 0, missing, tasks: made.filter((t) => t.created).length };
}

// ---------- drafting + sending ----------
const T: Record<string, { subject: string; body: string }> = {
  listing_agreement: { subject: "Listing agreement for {title}", body: "Dear {owner_name},\n\nThank you for choosing us to market {title}. Suggested price range: {valuation_range}. Commission: {commission_pct}% for {term}.\nThe Form A (listing agreement) will be sent to you on Dubai REST for signature. Please have your Emirates ID and title deed ready.\n\nKind regards" },
  valuation_report: { subject: "Price estimate for {title}", body: "Dear {owner_name},\n\nBased on {comparables} comparable properties in {area}, the suggested price range is {valuation_range} ({price_per_sqft} per sq ft).\nThis is a market estimate, not an official DLD valuation.\n\nKind regards" },
  availability_check: { subject: "Is {title} still available?", body: "Dear owner,\n\nWe are still marketing {title}. Could you confirm it is available and the price is unchanged?\n\nKind regards" },
  listing_renewal: { subject: "Your listing agreement for {title}", body: "Dear owner,\n\nThe {expiring} for {title} ends on {expiry_date}. Shall we renew it so marketing continues without a break?\n\nKind regards" },
  owner_update: { subject: "Update on {title}", body: "Dear owner,\n\nIn the last {days} days {title} had {enquiries} enquiries and {offers} offers. Similar listings average {peer_enquiries}. We suggest: {suggestion}.\n\nKind regards" },
  offer: { subject: "Offer for {title}", body: "Dear {seller_name},\n\nWe have received an offer of {offer_price} for {title} ({payment}). Deposit: {deposit}. Proposed transfer: {transfer_date}.\nThe offer is {discount_pct}% below the asking price of {asking}.\n\nKind regards" },
  counter_reply: { subject: "Update on your offer for {title}", body: "Dear {buyer_name},\n\nThe seller's answer: {seller_answer}{counter_text}.\n\nKind regards" },
  cost_sheet: { subject: "Transfer costs for {title}", body: "Dear {buyer_name},\n\nEstimated costs at transfer for {title} (price {price}):\n- DLD fee: {dld_fee}\n- Trustee office: {trustee_fee}\n- Agency fee incl. VAT: {agency_fee}\n{mortgage_line}Total for the buyer: {buyer_total}.\nFinal amounts are confirmed by the trustee office.\n\nKind regards" },
  feedback_followup: { subject: "Options after your viewing", body: "Hi {buyer_name},\n\nThank you for your feedback. Based on it we found {matches} new options for you.\n\nKind regards" },
  failed_recovery: { subject: "Other options for you", body: "Hi {first},\n\nI'm sorry the last property did not work out. I have {matches} similar options that fit what you were looking for. Would you like to see them?\n\nKind regards" },
  tenancy_contract: { subject: "Tenancy for {title}", body: "Dear {tenant_name},\n\nTenancy terms for {title}: annual rent {rent}, {cheques} cheques, start {start}, end {end}, security deposit {deposit}.\nAfter signing, the tenancy will be registered on Ejari.\n\nKind regards" },
  renewal_offer: { subject: "Renewal of your tenancy at {title}", body: "Dear {tenant_name},\n\nYour tenancy ends on {end}. The landlord offers to renew at {new_rent} per year (change of {allowed_increase}% under the DLD rental index).\nPlease reply to confirm.\n\nKind regards" },
  quote_request: { subject: "Quote request: {issue} at {title}", body: "Hello,\n\nPlease send your quote for: {issue} at {title} ({area}). Urgency: {urgency}.\n\nKind regards" },
  research: { subject: "Market update: {area}", body: "Hi {first},\n\nMarket summary for {area} ({segment}): {count} comparable properties, median {median_price}, about {price_per_sqft} per sq ft.\n{trend}\nSources: your agency's listings and closed deals.\n\nKind regards" },
  campaign: { subject: "{campaign_subject}", body: "Hi {first},\n\n{message}\n\nKind regards" },
  invoice: { subject: "Invoice {invoice_no}: agency fee for {title}", body: "Dear {client_name},\n\nInvoice {invoice_no} for agency services on {title}:\nFee: {fee}\nVAT ({vat_pct}%): {vat}\nTotal due: {total} by {due}.\n\nKind regards" },
  weekly_report: { subject: "Weekly business report", body: "{report}" },
  thank_you: { subject: "Thank you", body: "Hi {first},\n\nCongratulations on your new property and thank you for working with us. If you were happy, a short review would mean a lot.\n\nKind regards" },
  referral_ask: { subject: "Know someone looking?", body: "Hi {first},\n\nIf a friend or colleague is looking to buy, sell or rent, I would be glad to help them the same way.\n\nKind regards" },
  repeat_business: { subject: "Thinking about your next move?", body: "Hi {first},\n\n{reason} Would a short catch-up about your options be useful?\n\nKind regards" },
};
const fill = (s: string, v: Record<string, any>) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] == null || v[k] === "" ? "—" : String(v[k])));
type Out = { id: string; to: string; subject: string; body: string; status?: string; actionId?: string; result?: string; sentAt?: string };
const outId = (to: string, subject: string, body: string) => createHash("sha256").update(`${to}\n${subject}\n${body}`).digest("hex").slice(0, 16);
// Drafts are queued once: the same text to the same person is never queued (or sent) twice.
export async function queue(r: Rec, items: Omit<Out, "id">[]) {
  const d = r.data as any; const outbox: Out[] = [...(d.outbox ?? [])];
  for (const it of items) { const id = outId(it.to, it.subject, it.body); if (!outbox.some((o) => o.id === id)) outbox.push({ id, ...it }); }
  return patchRec(r, { data: { outbox: outbox.slice(-200) } });
}
const draftSchema = z.object({ recordId: z.string().min(1), template: z.string().min(1), to: z.string().min(1) }).strict();
export async function opsDraft(userId: string, input: unknown) {
  const b = draftSchema.parse(input);
  const tpl = T[b.template]; if (!tpl) throw bad("unknown_template", `Unknown template ${b.template}`);
  const r = await getRec(userId, b.recordId); const d = r.data as any;
  const to = await recipient(userId, r, b.to);
  if (!to) throw bad("no_recipient", `No ${b.to} contact on this case. Add "${b.to} email: name@example.com" in chat and run the workflow again.`);
  const lead = r.leadId ? await getDb().select().from(reLeads).where(eq(reLeads.id, r.leadId)).limit(1).then((x) => x[0]) : undefined;
  const cfg = await opsSettings(userId);
  const v = { commission_pct: r.kind === "tenancy" ? cfg.rentCommissionPct : cfg.saleCommissionPct, term: "6 months", owner_name: "owner", title: r.title.replace(/^\w+: /, ""), first: (lead?.name ?? "").split(/\s+/)[0] || "there", buyer_name: lead?.name, ...(d.fields ?? {}), ...flat(d.computed ?? {}) };
  const subject = fill(tpl.subject, v).slice(0, 300), body = fill(tpl.body, v);
  const u = await queue(r, [{ to, subject, body }]);
  return { recordId: r.id, to, subject, body, queued: (u.data as any).outbox.filter((o: Out) => !o.status).length };
}
const flat = (o: Record<string, any>) => Object.assign({}, ...Object.values(o).filter((x) => x && typeof x === "object" && !Array.isArray(x)));
async function recipient(userId: string, r: Rec, who: string) {
  const f = (r.data as any).fields ?? {};
  if (who === "me") { const [u] = await getDb().select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1); return u?.email ? `email:${u.email}` : null; }
  if (["lead", "buyer", "client", "tenant"].includes(who) && r.leadId && !f[`${who}_email`]) return `lead:${r.leadId}`;
  const e = f[`${who}_email`] || (who === "seller" ? f.owner_email : who === "owner" ? f.seller_email || f.landlord_email : who === "landlord" ? f.owner_email : null);
  return e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e)) ? `email:${String(e).trim()}` : null;
}
// Sends every queued message on the case. Only after a person approved this run (approval step); never twice.
export async function opsSend(userId: string, input: unknown, key: string | null) {
  const b = z.object({ recordId: z.string().min(1), max: z.number().int().min(1).max(200).optional().default(50) }).strict().parse(input);
  if (!(await runApproved(userId, key))) throw bad("approval_required", "Nothing was sent: this step only runs after the approval step of the same workflow run.");
  const r = await getRec(userId, b.recordId); const outbox: Out[] = [...((r.data as any).outbox ?? [])];
  const results = []; let n = 0;
  for (const o of outbox) {
    // Only "blocked" / "not_configured" (nothing left the workspace) may be tried again; sent, failed or unknown never repeat.
    if ((o.status && !["blocked", "not_configured"].includes(o.status)) || n >= b.max) continue;
    n++;
    const res: any = o.to.startsWith("lead:")
      ? await leadSendMessage(userId, { leadId: o.to.slice(5), subject: o.subject, body: o.body }, `${key}:${o.id}`)
      : await sendEmail(userId, o.to.slice(6), o.subject, o.body, `${key}:${o.id}`);
    Object.assign(o, { status: res.status, actionId: res.actionId, result: res.result ?? res.note ?? (res.blockedBy ? `blocked: ${res.blockedBy.join(", ")}` : undefined), sentAt: new Date().toISOString() });
    results.push({ to: o.to, subject: o.subject, status: o.status, result: o.result });
  }
  await patchRec(r, { data: { outbox } });
  await log(userId, r, `Messages processed · ${r.title}`, results.map((x) => `${x.to}: ${x.status}`).join("; ") || "nothing queued");
  return { recordId: r.id, processed: results.length, sent: results.filter((x) => x.status === "sent").length, results, note: "Sent = accepted by the provider; delivery is not confirmed." };
}
export async function sendEmail(userId: string, to: string, subject: string, body: string, key: string) {
  const kind = "email.send"; const data = { to: [to], cc: [], bcc: [], subject, body, source: "re_ops.send" };
  const actionId = `action_ops_${createHash("sha256").update(`${userId}:${key}`).digest("hex").slice(0, 24)}`;
  const [prior] = await getDb().select().from(actions).where(and(eq(actions.id, actionId), eq(actions.userId, userId))).limit(1);
  if (prior && prior.status !== "executing") return { status: prior.status === "succeeded" ? "sent" : prior.status, actionId, result: prior.result };
  const now = new Date();
  if (!prior) {
    await getDb().insert(actions).values({ id: actionId, userId, title: `Email: ${subject}`.slice(0, 300), kind, data, status: "executing", hash: computeActionHash(userId, kind, data as any), account: null, result: null, error: null, expiresAt: new Date(now.getTime() + DAY), decidedAt: now, createdAt: now, updatedAt: now } as any).onConflictDoNothing();
    await getDb().insert(actionAudits).values({ id: newId("aa"), actionId, userId, event: "approved_in_workflow", idempotencyKey: `${key}:approved`, requestHash: null, detail: { source: "re_ops" } } as any).onConflictDoNothing();
  }
  let out;
  try { out = await executeApprovedAction({ id: actionId, kind, data, title: `Email: ${subject}` } as any, userId, { idempotencyKey: `action:${actionId}:execute` }); }
  catch (e: any) { out = { status: "outcome_unknown" as const, result: e?.message || "Email send outcome unknown" }; }
  await getDb().update(actions).set({ status: out.status, result: out.result, error: out.status === "failed" ? out.result : null, updatedAt: new Date() } as any).where(and(eq(actions.id, actionId), eq(actions.status, "executing")));
  const status = out.status === "succeeded" ? "sent" : out.status === "outcome_unknown" && /not configured/i.test(out.result || "") ? "not_configured" : out.status;
  return { status, actionId, result: out.result };
}

// ---------- set status on the case and its property / deal ----------
const setSchema = z.object({ recordId: z.string().min(1), status: z.string().max(40).optional(), propertyStatus: z.enum(["available", "new_listing", "exclusive", "under_offer", "sold", "rented"]).optional(), dealStage: z.enum(["qualified", "viewing", "offer", "negotiation", "agreement", "won", "lost"]).optional(), dueInDays: z.number().min(0).max(3650).optional(), dueField: z.string().max(60).optional(), note: z.string().max(300).optional() }).strict();
export async function opsSet(userId: string, input: unknown) {
  const b = setSchema.parse(input);
  const r = await getRec(userId, b.recordId); const f = (r.data as any).fields ?? {};
  const dueAt = b.dueField && date(f[b.dueField]) ? date(f[b.dueField]) : b.dueInDays != null ? new Date(Date.now() + b.dueInDays * DAY) : undefined;
  const u = await patchRec(r, { ...(b.status ? { status: b.status } : {}), ...(dueAt ? { dueAt } : {}) });
  if (b.propertyStatus && r.propertyId) await getDb().update(reProperties).set({ status: b.propertyStatus, updatedAt: new Date() }).where(and(eq(reProperties.id, r.propertyId), eq(reProperties.userId, userId)));
  if (b.dealStage && r.dealId) await getDb().update(reDeals).set({ stage: b.dealStage, ...(b.dealStage === "won" ? { closedAt: new Date() } : {}), updatedAt: new Date() } as any).where(and(eq(reDeals.id, r.dealId), eq(reDeals.userId, userId)));
  let leadNote = "";
  if (b.dealStage === "won" && r.leadId) { try { await updateLead(await actorFor(userId), r.leadId, { stage: "won" }, "ai"); } catch (e: any) { leadNote = `lead not moved to won: ${e?.message ?? "rule"}`; } }
  await log(userId, u, `Case updated · ${u.title}`, [b.status && `status ${b.status}`, b.propertyStatus && `property ${b.propertyStatus}`, b.dealStage && `deal ${b.dealStage}`, dueAt && `due ${dueAt.toISOString().slice(0, 10)}`, b.note, leadNote].filter(Boolean).join(", "));
  return { recordId: u.id, status: u.status, dueAt: u.dueAt?.toISOString() ?? null, propertyStatus: b.propertyStatus ?? null, dealStage: b.dealStage ?? null, ...(leadNote ? { note: leadNote } : {}) };
}
export async function opsTask(userId: string, input: unknown) {
  const b = z.object({ recordId: z.string().min(1), title: z.string().min(1).max(300), dueInDays: z.number().min(0).max(3650).optional().default(1), repeat: z.array(z.number().min(0).max(3650)).optional() }).strict().parse(input);
  const r = await getRec(userId, b.recordId);
  const made = [];
  for (const days of b.repeat ?? [b.dueInDays]) made.push(await task(userId, `${r.id}:${b.title}:${days}`, `${r.title.replace(/^\w+: /, "")}: ${b.title}${b.repeat ? ` (day ${days})` : ""}`, days, r.id));
  return { recordId: r.id, tasks: made };
}

// ---------- calculations ----------
type Ctx = { userId: string; r?: Rec; s: OpsSettings; f: Record<string, any> };
async function scanRecord(userId: string, kind: string, title: string) { // scans keep their result on a dated case so the send step can find it
  const t = `${title} · ${new Date().toISOString().slice(0, 10)}`;
  const [found] = await getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), eq(reRecords.kind, kind), eq(reRecords.title, t))).limit(1);
  return found ?? (await getDb().insert(reRecords).values({ id: newId("rec"), userId, kind, title: t, data: { fields: {}, outbox: [] } }).returning())[0];
}
async function propsOf(userId: string) { return getDb().select().from(reProperties).where(eq(reProperties.userId, userId)).limit(2000); }
async function recsOf(userId: string, kind: string) { return getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), eq(reRecords.kind, kind))).limit(2000); }

const CALC: Record<string, (c: Ctx) => Promise<Record<string, any>>> = {
  async valuation({ userId, r, f }) {
    const props = await propsOf(userId); const subj = props.find((p) => p.id === r?.propertyId);
    const area = (subj?.area || f.area || "").toLowerCase(), kind = (subj?.kind || f.type || "").toLowerCase(), sqft = subj?.sqft ?? num(f, "sqft", "size");
    const comps = props.filter((p) => p.id !== subj?.id && p.priceAed && p.sqft && area && p.area.toLowerCase().includes(area) && (!kind || p.kind.toLowerCase() === kind));
    const ppsf = median(comps.map((p) => p.priceAed! / p.sqft!));
    if (!ppsf || !sqft) return { comparables: comps.length, note: comps.length ? "Size missing: add \"sqft: ...\"." : `No comparable properties with price and size in ${area || "this area"} yet; add listings or enter a price.`, sources: comps.map((p) => p.title) };
    const mid = ppsf * sqft;
    return { comparables: comps.length, price_per_sqft: aed(ppsf), valuation_low: Math.round(mid * 0.95), valuation_high: Math.round(mid * 1.05), valuation_range: `${aed(mid * 0.95)} – ${aed(mid * 1.05)}`, sources: comps.slice(0, 10).map((p) => `${p.title} (${aed(p.priceAed)}, ${p.sqft} sq ft)`), note: "Market estimate from your own listings; not an official DLD valuation." };
  },
  async listing_readiness({ userId, r, f }) {
    const [p] = r?.propertyId ? await getDb().select().from(reProperties).where(eq(reProperties.id, r.propertyId)).limit(1) : [];
    const checks = { price: !!(p?.priceAed || f.asking_price || f.price), size: !!(p?.sqft || f.sqft), area: !!(p?.area || f.area), description: (p?.description ?? f.description ?? "").length >= 80, photos: !!(p?.imageUrl || f.photos) };
    const gaps = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
    for (const g of gaps) await task(userId, `${r!.id}:readiness:${g}`, `${r!.title}: add ${g}`, 2, r!.id);
    return { score: Math.round(100 * (5 - gaps.length) / 5), gaps, property: p?.title ?? null };
  },
  async listing_copy({ userId, r, f }) {
    const [p] = r?.propertyId ? await getDb().select().from(reProperties).where(eq(reProperties.id, r.propertyId)).limit(1) : [];
    if (!p) throw bad("property_required", "Name the property (its title) in the request so the listing can be written.");
    const title = `${p.beds ? `${p.beds}-bed ` : ""}${p.kind} in ${p.area}`.replace(/^\w/, (c) => c.toUpperCase());
    const desc = [`${title}${p.sqft ? `, ${p.sqft} sq ft` : ""}${p.priceAed ? `, offered at ${aed(p.priceAed)}` : ""}.`, p.description, f.highlights ? `Highlights: ${f.highlights}.` : "", f.trakheesi_permit ? `Trakheesi permit: ${f.trakheesi_permit}.` : "Trakheesi permit: pending."].filter(Boolean).join(" ");
    return { listing_title: title, listing_text: desc.slice(0, 2000) };
  },
  async publish({ r, f }) {
    if (!f.trakheesi_permit) throw bad("permit_required", "Publishing is blocked until the Trakheesi permit number is recorded on the case.");
    const c = ((r!.data as any).computed ?? {}).listing_copy ?? {};
    return { channels: [{ channel: "Property Finder / Bayut", status: "exported", note: "No portal partner keys configured: copy the export text and upload it; nothing was published automatically." }], export: `${c.listing_title ?? r!.title}\n\n${c.listing_text ?? ""}\n\nPermit: ${f.trakheesi_permit}` };
  },
  async availability_scan({ userId, s }) {
    const rec = await scanRecord(userId, "scan", "Availability check");
    const listings = (await recsOf(userId, "listing")).filter((l) => l.propertyId && !["closed", "cancelled"].includes(l.status));
    const props = await propsOf(userId); const old = Date.now() - s.staleListingDays * DAY; const items = [];
    for (const l of listings) {
      const p = props.find((x) => x.id === l.propertyId); if (!p || !["available", "new_listing", "exclusive"].includes(p.status) || p.updatedAt.getTime() > old) continue;
      const to = await recipient(userId, l, "owner");
      items.push({ property: p.title, owner: to ?? "no owner email" });
      if (to) await queue(rec, [{ to, subject: fill(T.availability_check.subject, { title: p.title }), body: fill(T.availability_check.body, { title: p.title }) }]);
      await task(userId, `${l.id}:availability:${rec.title}`, `${p.title}: confirm availability and update status`, 2, l.id);
    }
    return { recordId: rec.id, checked: listings.length, toConfirm: items };
  },
  async expiry_scan({ userId, s }) {
    const rec = await scanRecord(userId, "scan", "Expiry check");
    const soon = Date.now() + s.expiryAlertDays * DAY; const found = [];
    for (const l of [...(await recsOf(userId, "listing")), ...(await recsOf(userId, "tenancy")), ...(await recsOf(userId, "sale"))]) {
      const f = (l.data as any).fields ?? {};
      for (const [k, v] of Object.entries(f)) {
        if (!/(expiry|expires|end_date|^end$|valid_until)/.test(k)) continue;
        const dt = date(v); if (!dt || dt.getTime() > soon) continue;
        found.push({ case: l.title, item: k.replace(/_/g, " "), date: dt.toISOString().slice(0, 10), days: Math.ceil((dt.getTime() - Date.now()) / DAY) });
        await task(userId, `${l.id}:expiry:${k}:${dt.toISOString().slice(0, 10)}`, `${l.title}: ${k.replace(/_/g, " ")} ends ${dt.toISOString().slice(0, 10)}`, 1, l.id);
        const to = l.kind === "listing" ? await recipient(userId, l, "owner") : null;
        if (to) await queue(rec, [{ to, subject: fill(T.listing_renewal.subject, { title: l.title.replace(/^\w+: /, "") }), body: fill(T.listing_renewal.body, { title: l.title.replace(/^\w+: /, ""), expiring: k.replace(/_/g, " "), expiry_date: dt.toISOString().slice(0, 10) }) }]);
      }
    }
    if (found.length) await notify(userId, `${found.length} item(s) expiring within ${s.expiryAlertDays} days`, found.map((x) => `${x.case}: ${x.item} ${x.date}`).join("\n").slice(0, 2000));
    return { recordId: rec.id, expiring: found };
  },
  async listing_performance({ userId, s }) {
    const rec = await scanRecord(userId, "scan", "Listing performance");
    const actor = await actorFor(userId); const leads = await listLeads(actor); const since = Date.now() - s.staleListingDays * DAY;
    const sales = await recsOf(userId, "sale"); const listings = (await recsOf(userId, "listing")).filter((l) => l.propertyId && !["closed", "cancelled"].includes(l.status));
    const props = await propsOf(userId);
    const rows = listings.map((l) => { const p = props.find((x) => x.id === l.propertyId)!; const t = p?.title.toLowerCase() ?? "";
      return { l, p, enquiries: leads.filter((x) => x.createdAt.getTime() >= since && t && `${x.interest} ${x.notes}`.toLowerCase().includes(t)).length, offers: sales.filter((x) => x.propertyId === l.propertyId).length }; }).filter((x) => x.p);
    const peer = rows.length ? Math.round(rows.reduce((a, x) => a + x.enquiries, 0) / rows.length * 10) / 10 : 0;
    const stale = rows.filter((x) => x.enquiries < Math.max(1, peer) && x.offers === 0);
    for (const x of stale) { const to = await recipient(userId, x.l, "owner"); const v = { title: x.p.title, days: s.staleListingDays, enquiries: x.enquiries, offers: x.offers, peer_enquiries: peer, suggestion: "a price review of about 3% and fresh photos" };
      if (to) await queue(rec, [{ to, subject: fill(T.owner_update.subject, v), body: fill(T.owner_update.body, v) }]); }
    return { recordId: rec.id, listings: rows.map((x) => ({ property: x.p.title, enquiries: x.enquiries, offers: x.offers })), peerAverage: peer, stale: stale.map((x) => x.p.title) };
  },
  async workload({ userId }) {
    const rec = await scanRecord(userId, "scan", "Agent workload");
    const team = await assignableUsers(userId); const leads = await listLeads(await actorFor(userId));
    const open = leads.filter((l) => !["won", "lost", "dormant"].includes(l.stage));
    const rows = [{ userId, name: "Me" }, ...team.map((t) => ({ userId: t.userId, name: t.name }))].map((m) => ({ ...m, openLeads: open.filter((l) => (l.assignedUserId ?? l.userId) === m.userId).length, viewingsDue: open.filter((l) => (l.assignedUserId ?? l.userId) === m.userId && l.stage === "viewing").length }));
    const avg = rows.reduce((a, x) => a + x.openLeads, 0) / Math.max(1, rows.length);
    return { recordId: rec.id, agents: rows, overloaded: rows.filter((x) => x.openLeads > avg * 1.5 && x.openLeads > 3).map((x) => x.name), suggestion: rows.length ? `Next viewing to ${[...rows].sort((a, b) => a.openLeads - b.openLeads)[0].name} (lowest load)` : "No team yet" };
  },
  async notify_agents({ userId }) {
    const team = await assignableUsers(userId); for (const t of team) await notify(t.userId, "Workload update", "Your broker rebalanced viewings. Check your calendar and leads.");
    return { notified: team.length };
  },
  async feedback({ userId, r, f }) {
    if (!r?.leadId) throw bad("lead_required", "Name the buyer (lead) and give the feedback, e.g. \"run N33 for Sara Ahmed: liked: view; disliked: small kitchen; budget: 2.5m\".");
    const actor = await actorFor(userId); const lead = await getLead(actor, r.leadId);
    const note = `Viewing feedback ${new Date().toISOString().slice(0, 10)}: likes ${f.liked ?? f.likes ?? "—"}; dislikes ${f.disliked ?? f.dislikes ?? "—"}${f.budget ? `; budget now ${f.budget}` : ""}`;
    await updateLead(actor, lead.id, { notes: `${lead.notes}\n${note}`.trim().slice(0, 5000), ...(f.budget ? { budget: String(f.budget).slice(0, 80) } : {}), ...(f.wants ? { interest: `${lead.interest}; ${f.wants}`.slice(0, 300) } : {}) }, "ai");
    return { leadId: lead.id, saved: note };
  },
  async offer_check({ userId, r, f, s }) {
    const [p] = r?.propertyId ? await getDb().select().from(reProperties).where(eq(reProperties.id, r.propertyId)).limit(1) : [];
    const offer = num(f, "offer_price", "offer", "price"), asking = p?.priceAed ?? num(f, "asking", "asking_price");
    if (!offer) throw bad("offer_required", "Add the offer amount, e.g. \"offer price: AED 1.9m\".");
    const discount = asking ? Math.round(1000 * (asking - offer) / asking) / 10 : null;
    const exception = discount != null && discount > s.maxDiscountPct;
    if (exception && r) await notify(userId, `Discount above ${s.maxDiscountPct}% on ${r.title}`, `Offer ${aed(offer)} vs asking ${aed(asking)} (${discount}%). Use B14 to request a broker exception.`);
    return { offer_price: aed(offer), asking: aed(asking), discount_pct: discount ?? "—", payment: f.payment ?? (f.mortgage ? "mortgage" : "cash"), deposit: f.deposit ? aed(money(String(f.deposit))) : "10% on MOU", transfer_date: f.transfer_date ?? "to agree", needsException: exception };
  },
  async negotiation({ r, f }) {
    const ans = String(f.seller_answer ?? f.answer ?? "").toLowerCase();
    if (!/accept|counter|reject/.test(ans)) throw bad("answer_required", "Add the seller's answer: \"seller answer: accept\", \"seller answer: counter, counter price: 2.05m\" or \"seller answer: reject\".");
    const d = r!.data as any; const hist = [...(d.offers ?? []), { at: new Date().toISOString(), offer: f.offer_price ?? null, answer: ans, counter: f.counter_price ?? null }];
    await patchRec(r!, { data: { offers: hist } });
    return { seller_answer: ans.match(/accept|counter|reject/)![0], counter_text: f.counter_price ? ` at ${aed(money(String(f.counter_price)))}` : "", rounds: hist.length, accepted: /accept/.test(ans) };
  },
  async reservation({ userId, r, f, s }) {
    const until = date(f.reservation_expiry) ?? new Date(Date.now() + s.reservationDays * DAY);
    if (r!.propertyId) await getDb().update(reProperties).set({ status: "under_offer", updatedAt: new Date() }).where(eq(reProperties.id, r!.propertyId));
    await patchRec(r!, { status: "reserved", dueAt: until });
    await task(userId, `${r!.id}:reservation:${until.toISOString().slice(0, 10)}`, `${r!.title}: reservation ends ${until.toISOString().slice(0, 10)} — convert to MOU or release`, Math.max(0, Math.ceil((until.getTime() - Date.now()) / DAY) - 1), r!.id);
    return { reserved_until: until.toISOString().slice(0, 10), deposit: f.reservation_deposit ? aed(money(String(f.reservation_deposit))) : "—", property_status: "under_offer (removed from matching)" };
  },
  async sale_checklist({ f }) {
    const items = ["buyer_id", "seller_id", "title_deed", "mou_number", "deposit_cheque", "noc", ...(f.mortgage || /mortgage/i.test(String(f.payment ?? "")) ? ["mortgage_offer", "valuation"] : [])];
    return { checklist: items.map((k) => ({ item: k.replace(/_/g, " "), done: !!f[k] || String(f.docs ?? "").toLowerCase().includes(k.replace(/_/g, " ")) })) };
  },
  async mou_draft({ r, f }) {
    const v = { price: num(f, "agreed_price", "offer_price", "price"), deposit: num(f, "deposit") };
    if (!v.price) throw bad("price_required", "Add the agreed price, e.g. \"agreed price: 1.95m\".");
    return { form_f: { property: r!.title.replace(/^\w+: /, ""), buyer: f.buyer_name ?? "—", seller: f.seller_name ?? f.owner_name ?? "—", price: aed(v.price), deposit: aed(v.deposit ?? v.price * 0.1), transfer_by: f.transfer_date ?? "—", mortgage: f.mortgage ? "yes" : "no" }, note: "Details to enter on Dubai REST (Form F). Helm does not submit Form F." };
  },
  async aml({ f, s }) {
    const cash = num(f, "cash", "cash_amount") ?? (/cash/i.test(String(f.payment ?? "")) ? num(f, "agreed_price", "offer_price", "price") : null);
    const crypto = /crypto|virtual|bitcoin|usdt/i.test(JSON.stringify(f));
    const flag = (cash ?? 0) >= s.amlCashThresholdAed || crypto;
    const ids = ["buyer_id_expiry", "seller_id_expiry"].map((k) => ({ k, d: date(f[k]) })).filter((x) => x.d && x.d.getTime() < Date.now()).map((x) => x.k);
    return { goaml_required: flag, reason: flag ? (crypto ? "Virtual-asset payment" : `Cash ${aed(cash)} ≥ ${aed(s.amlCashThresholdAed)}`) : "Below threshold", expired_ids: ids, retain_until: new Date(Date.now() + s.recordRetentionYears * 365 * DAY).toISOString().slice(0, 10) };
  },
  async kyc_gate({ r, f }) {
    const k = ((r!.data as any).computed ?? {}).aml;
    const missing = ["buyer_id", "seller_id"].filter((x) => !f[x] && !String(f.docs ?? "").toLowerCase().includes(x.replace("_", " ")));
    if ((missing.length || k?.goaml_required && !f.goaml_reference) && !f.kyc_override) throw bad("kyc_incomplete", `KYC is incomplete (${[...missing, ...(k?.goaml_required && !f.goaml_reference ? ["goAML reference"] : [])].join(", ")}). Run N14 first, or a broker adds "kyc override: <reason>".`);
    return { kyc: f.kyc_override ? `override: ${f.kyc_override}` : "complete" };
  },
  async sale_costs({ f, s }) {
    const price = num(f, "agreed_price", "offer_price", "price"); if (!price) throw bad("price_required", "Add the agreed price first.");
    const mortgage = num(f, "mortgage_amount", "mortgage") ?? 0;
    const dld = price * s.dldFeePct / 100 + s.dldAdminAed, agency = price * s.saleCommissionPct / 100 * (1 + s.vatPct / 100), mreg = mortgage * s.mortgageRegPct / 100;
    return { price: aed(price), dld_fee: aed(dld), trustee_fee: aed(s.trusteeFeeAed), agency_fee: aed(agency), mortgage_line: mortgage ? `- Mortgage registration: ${aed(mreg)}\n` : "", buyer_total: aed(dld + s.trusteeFeeAed + agency + mreg), assumptions: `DLD ${s.dldFeePct}% paid by the buyer unless agreed otherwise; commission ${s.saleCommissionPct}% + VAT ${s.vatPct}%.` };
  },
  async payment_plan({ userId, r, f }) {
    const lines = Object.entries(f).filter(([k]) => /^(payment|installment|deposit|balance)/.test(k) && /due|date/.test(k) === false).map(([k, v]) => ({ item: k.replace(/_/g, " "), amount: money(String(v)), due: date(f[`${k}_due`]) }));
    const out = [];
    for (const l of lines) {
      const paid = !!f[`${l.item.replace(/ /g, "_")}_paid`];
      const overdue = !paid && l.due && l.due.getTime() < Date.now();
      if (l.due && !paid) await task(userId, `${r!.id}:pay:${l.item}:${l.due.toISOString().slice(0, 10)}`, `${r!.title}: ${l.item} ${aed(l.amount)} due ${l.due.toISOString().slice(0, 10)}`, Math.max(0, Math.ceil((l.due.getTime() - Date.now()) / DAY) - 1), r!.id);
      if (overdue) await notify(userId, `Overdue: ${l.item} on ${r!.title}`, `${aed(l.amount)} was due ${l.due!.toISOString().slice(0, 10)}.`);
      out.push({ ...l, due: l.due?.toISOString().slice(0, 10) ?? null, paid, overdue: !!overdue });
    }
    if (!out.length) throw bad("payments_required", "Add payment lines, e.g. \"deposit: 195k, deposit due: 2027-01-10, balance: 1.75m, balance due: 2027-02-15\".");
    return { lines: out, overdue: out.filter((x) => x.overdue).length };
  },
  async handover_checklist({ f }) {
    return { checklist: ["keys", "access_cards", "dewa_transfer", "service_charges_clearance", "snag_list"].map((k) => ({ item: k.replace(/_/g, " "), done: !!f[k] })) };
  },
  async failed_deals({ userId }) {
    const rec = await scanRecord(userId, "scan", "Failed deal recovery");
    const lost = await getDb().select().from(reDeals).where(and(eq(reDeals.userId, userId), eq(reDeals.stage, "lost"))).limit(200);
    const { leadMatchProperties } = await import("./re-lead-tools.js"); const out = [];
    for (const d of lost) {
      if (!d.leadId) continue; const [l] = await getDb().select().from(reLeads).where(eq(reLeads.id, d.leadId)).limit(1);
      if (!l || l.consent === "opted_out" || l.contactState === "opted_out") continue;
      const m: any = await leadMatchProperties(userId, { leadId: l.id, limit: 3 }).catch(() => ({ matches: [] }));
      const matches = (m.matches ?? m.properties ?? []).length; if (!matches) continue;
      out.push({ deal: d.title, buyer: l.name, matches });
      await queue(rec, [{ to: `lead:${l.id}`, subject: T.failed_recovery.subject, body: fill(T.failed_recovery.body, { first: l.name.split(/\s+/)[0], matches }) }]);
    }
    return { recordId: rec.id, lostDeals: lost.length, recoverable: out };
  },
  async tenancy_contract({ userId, r, f }) {
    const rent = num(f, "rent", "annual_rent"); if (!rent) throw bad("rent_required", "Add \"rent: 120k, cheques: 4, start: 2027-02-01\".");
    const cheques = Math.max(1, Math.min(12, Number(f.cheques) || 4)); const start = date(f.start) ?? new Date(); const end = date(f.end) ?? new Date(start.getTime() + 365 * DAY - DAY);
    const schedule = Array.from({ length: cheques }, (_, i) => ({ cheque: i + 1, amount: Math.round(rent / cheques), date: new Date(start.getTime() + i * (365 / cheques) * DAY).toISOString().slice(0, 10) }));
    await patchRec(r!, { data: { fields: { ...f, end: end.toISOString().slice(0, 10) } } });
    for (const c of schedule.slice(1)) await task(userId, `${r!.id}:cheque:${c.cheque}`, `${r!.title}: cheque ${c.cheque} (${aed(c.amount)}) due ${c.date}`, Math.max(0, Math.ceil((Date.parse(c.date) - Date.now()) / DAY)), r!.id);
    return { rent: aed(rent), cheques, start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10), deposit: aed(num(f, "deposit") ?? rent * 0.05), schedule };
  },
  async renewal({ r, f, s }) {
    const end = date(f.end ?? f.end_date); if (!end) throw bad("end_required", "Add the lease end date, e.g. \"end: 2027-06-30\".");
    const deadline = new Date(end.getTime() - s.renewalNoticeDays * DAY); const left = Math.ceil((deadline.getTime() - Date.now()) / DAY);
    const rent = num(f, "rent", "annual_rent"); const inc = Number(f.allowed_increase ?? 0);
    await patchRec(r!, { dueAt: deadline });
    return { end: end.toISOString().slice(0, 10), notice_deadline: deadline.toISOString().slice(0, 10), days_to_deadline: left, too_late_for_increase: left < 0, new_rent: rent ? aed(rent * (1 + (left < 0 ? 0 : inc) / 100)) : "—", note: left < 0 ? "The 90-day notice deadline has passed: no increase can be applied at this renewal." : "" };
  },
  async quotes({ f }) {
    const q = Object.entries(f).filter(([k]) => k.startsWith("quote_")).map(([k, v]) => ({ vendor: k.slice(6).replace(/_/g, " "), amount: money(String(v)) })).filter((x) => x.amount);
    if (!q.length) return { quotes: [], recommendation: "No quotes recorded yet. Add \"quote fixit: 1200, quote coolair: 950\" and run N36 again." };
    const best = [...q].sort((a, b) => a.amount! - b.amount!)[0];
    return { quotes: q, recommendation: `${best.vendor} at ${aed(best.amount)} (lowest of ${q.length})`, vendor: best.vendor };
  },
  async market_research({ userId, f }) {
    const area = String(f.area ?? "").toLowerCase(); if (!area) throw bad("area_required", "Add the area, e.g. \"area: Dubai Marina, type: apartment\".");
    const props = (await propsOf(userId)).filter((p) => p.area.toLowerCase().includes(area) && (!f.type || p.kind.toLowerCase() === String(f.type).toLowerCase()));
    const priced = props.filter((p) => p.priceAed); const ppsf = median(priced.filter((p) => p.sqft).map((p) => p.priceAed! / p.sqft!));
    const deals = await getDb().select().from(reDeals).where(and(eq(reDeals.userId, userId), eq(reDeals.stage, "won"))).limit(500);
    const inArea = deals.filter((d) => props.some((p) => p.id === d.propertyId) && d.valueAed);
    return { area: f.area, segment: f.type ?? "all types", count: props.length, median_price: aed(median(priced.map((p) => p.priceAed!))), price_per_sqft: aed(ppsf), closed_deals: inArea.length, trend: inArea.length >= 2 ? `Closed deals: ${inArea.length}, median ${aed(median(inArea.map((d) => d.valueAed!)))}.` : "Not enough closed deals in your data for a trend.", sources: props.slice(0, 10).map((p) => p.title), note: "From your agency's data. For public market data, ask the assistant to research the web; sources are then listed." };
  },
  async campaign_audience({ userId, r, f }) {
    const leads = await listLeads(await actorFor(userId)); const t = `${f.area ?? ""} ${f.type ?? ""}`.toLowerCase().trim(); const cut = Date.now() - 30 * DAY;
    const aud = leads.filter((l) => l.consent === "granted" && l.contactState !== "opted_out" && !["won", "lost"].includes(l.stage) && (!l.lastContactAt || l.lastContactAt.getTime() < cut) && (!t || t.split(/\s+/).some((w) => w && `${l.interest} ${l.notes}`.toLowerCase().includes(w)))).slice(0, 200);
    const msg = String(f.message ?? "").trim(); if (msg.length < 10) throw bad("message_required", "Add the campaign message, e.g. \"message: New 2-bed units in Dubai Marina from AED 1.6m\".");
    await queue(r!, aud.map((l) => ({ to: `lead:${l.id}`, subject: String(f.subject ?? "New options for you").slice(0, 300), body: fill(T.campaign.body, { first: l.name.split(/\s+/)[0], message: msg }) })));
    return { audience: aud.length, excluded: "no consent, opted out, closed, or contacted in the last 30 days", budget: f.budget ? aed(money(String(f.budget))) : "—" };
  },
  async lead_import({ userId, r }) {
    const text = ((r!.data as any).history ?? []).at(-1)?.text ?? "";
    const rows = text.split(/\n|;/).map((s: string) => s.trim()).filter((s: string) => /@|\+?\d{7,}/.test(s));
    const src = String(((r!.data as any).fields ?? {}).source ?? "import"); let created = 0, dup = 0, consented = 0;
    for (const row of rows.slice(0, 500)) {
      const email = row.match(/[^\s,;:]+@[^\s,;]+\.[a-z]{2,}/i)?.[0]; // passed apart so digits inside an address are not read as a phone
      const res: any = await leadCapture(userId, { text: email ? row.replace(email, " ") : row, ...(email ? { email } : {}) }); if (res.duplicate) dup++; else { created++; if (res.lead?.id) await updateLead(await actorFor(userId), res.lead.id, { source: src.slice(0, 80) }, "ai"); }
      if (/consent\s*[:=]?\s*yes/i.test(row) && res.lead?.id) { await updateLead(await actorFor(userId), res.lead.id, { consent: "granted" }, "ai"); consented++; }
    }
    if (!rows.length) throw bad("rows_required", "Paste one contact per line or separated by ';': \"Ali Khan, ali@x.com, +971501234567, consent: yes\".");
    return { rows: rows.length, created, duplicates: dup, consented, note: "Only contacts with consent can enter outreach campaigns." };
  },
  async campaign_perf({ userId }) {
    const rec = await scanRecord(userId, "scan", "Campaign performance");
    const camps = await recsOf(userId, "campaign"); const leads = await listLeads(await actorFor(userId));
    const rows = camps.map((c) => { const f = (c.data as any).fields ?? {}; const tag = String(f.source ?? f.name ?? "").toLowerCase(); const spend = num(f, "budget", "spend") ?? 0;
      const ls = tag ? leads.filter((l) => l.source.toLowerCase() === tag) : []; const sent = ((c.data as any).outbox ?? []).filter((o: Out) => o.status === "sent").length; const won = ls.filter((l) => l.stage === "won").length;
      return { campaign: c.title, spend: aed(spend), sent, leads: ls.length, won, costPerLead: ls.length ? aed(spend / ls.length) : "—", costPerDeal: won ? aed(spend / won) : "—" }; });
    return { recordId: rec.id, campaigns: rows, recommendation: rows.length ? "Shift budget to the campaign with the lowest cost per deal." : "No campaigns yet (run N20)." };
  },
  async targets({ userId }) {
    const rec = await scanRecord(userId, "scan", "Target tracking");
    const tg = (await recsOf(userId, "target")).filter((t) => t.status !== "closed"); const deals = await getDb().select().from(reDeals).where(eq(reDeals.userId, userId)).limit(2000);
    const P: Record<string, number> = { qualified: 0.1, viewing: 0.2, offer: 0.4, negotiation: 0.5, agreement: 0.8 };
    const forecast = deals.filter((d) => P[d.stage]).reduce((a, d) => a + (d.valueAed ?? 0) * P[d.stage], 0);
    const rows = tg.map((t) => { const f = (t.data as any).fields ?? {}; const start = date(f.start) ?? new Date(new Date().getFullYear(), new Date().getMonth(), 1); const end = date(f.end) ?? new Date(start.getFullYear(), start.getMonth() + 1, 0);
      const won = deals.filter((d) => d.stage === "won" && d.closedAt && d.closedAt >= start && d.closedAt <= end); const rev = won.reduce((a, d) => a + (d.valueAed ?? 0), 0);
      const goal = num(f, "revenue", "target_revenue") ?? 0; const elapsed = Math.min(1, Math.max(0.01, (Date.now() - start.getTime()) / Math.max(DAY, end.getTime() - start.getTime())));
      return { target: t.title, deals: `${won.length}/${f.deals ?? "—"}`, revenue: `${aed(rev)} / ${aed(goal)}`, progressPct: goal ? Math.round(100 * rev / goal) : null, atRisk: !!goal && rev / goal < elapsed * 0.8 }; });
    for (const x of rows.filter((x) => x.atRisk)) await notify(userId, `Target at risk: ${x.target}`, `${x.revenue} with ${x.progressPct}% done.`);
    return { recordId: rec.id, targets: rows, pipelineForecast: aed(forecast) };
  },
  async commission({ r, f, s }) {
    const rent = r!.kind === "tenancy" || f.rent; const base = num(f, "agreed_price", "price", "rent", "annual_rent");
    if (!base) throw bad("amount_required", "Add the sale price or annual rent, e.g. \"price: 1.95m\" or \"rent: 120k\".");
    const pct = Number(f.commission_pct ?? (rent ? s.rentCommissionPct : s.saleCommissionPct)); const fee = base * pct / 100, vat = fee * s.vatPct / 100;
    const split = Number(f.agent_split ?? s.agentSplitPct), cobroke = Number(f.cobroker_pct ?? 0);
    const n = `INV-${new Date().getFullYear()}-${r!.id.slice(-6).toUpperCase()}`;
    return { invoice_no: n, fee: aed(fee), vat: aed(vat), vat_pct: s.vatPct, total: aed(fee + vat), due: new Date(Date.now() + 14 * DAY).toISOString().slice(0, 10), agent_payout: aed(fee * (1 - cobroke / 100) * split / 100), cobroker_share: aed(fee * cobroke / 100), client_name: f.client_name ?? f.buyer_name ?? "client" };
  },
  async approval_escalation({ userId, s }) {
    const cut = new Date(Date.now() - s.approvalEscalationHours * 3600_000);
    const old = await getDb().select({ id: actions.id, title: actions.title, createdAt: actions.createdAt }).from(actions).where(and(eq(actions.userId, userId), eq(actions.status, "awaiting_review"), lt(actions.createdAt, cut))).limit(100);
    if (old.length) await notify(userId, `${old.length} approval(s) waiting more than ${s.approvalEscalationHours}h`, old.map((a) => a.title).join("\n").slice(0, 2000));
    const pol = (await recsOf(userId, "policy")).map((p) => (p.data as any).fields ?? {});
    return { waiting: old.map((a) => ({ title: a.title, since: a.createdAt.toISOString() })), policies: pol };
  },
  async compliance_scan(c) {
    const exp = await CALC.expiry_scan(c); const { userId } = c; const issues: any[] = [];
    for (const r of await recsOf(userId, "sale")) { const f = (r.data as any).fields ?? {}; const k = ((r.data as any).computed ?? {}).aml;
      if (!["closed"].includes(r.status) && !(f.buyer_id || f.seller_id || f.docs)) issues.push({ case: r.title, issue: "KYC documents missing" });
      if (k?.goaml_required && !f.goaml_reference) issues.push({ case: r.title, issue: "goAML report not recorded" }); }
    for (const r of await recsOf(userId, "tenancy")) { const f = (r.data as any).fields ?? {}; if (r.status === "active" && !f.ejari_number) issues.push({ case: r.title, issue: "Ejari number missing" });
      const end = date(f.end); if (end) { const dl = end.getTime() - c.s.renewalNoticeDays * DAY; if (dl > Date.now() && dl < Date.now() + 30 * DAY) issues.push({ case: r.title, issue: `Renewal notice deadline ${new Date(dl).toISOString().slice(0, 10)}` }); } }
    for (const i of issues) await task(userId, `compliance:${i.case}:${i.issue}`, `${i.case}: ${i.issue}`, 1);
    if (issues.length) await notify(userId, `${issues.length} compliance item(s) need attention`, issues.map((i) => `${i.case}: ${i.issue}`).join("\n").slice(0, 2000));
    return { recordId: exp.recordId, expiring: exp.expiring, issues };
  },
  async weekly_report({ userId }) {
    const rec = await scanRecord(userId, "report", "Weekly business report");
    const { leadAnalytics } = await import("../routes/re-leads.js"); const actor = await actorFor(userId);
    const [w, prev] = [await leadAnalytics(actor as any, 7) as any, await leadAnalytics(actor as any, 14) as any];
    const deals = await getDb().select().from(reDeals).where(eq(reDeals.userId, userId)).limit(2000); const since = Date.now() - 7 * DAY;
    const won = deals.filter((d) => d.stage === "won" && d.closedAt && d.closedAt.getTime() >= since);
    const comm = (await recsOf(userId, "commission")); const expected = comm.reduce((a, c) => a + (money(String(((c.data as any).computed ?? {}).commission?.total ?? "0")) ?? 0), 0);
    const received = comm.filter((c) => c.status === "paid").reduce((a, c) => a + (money(String(((c.data as any).computed ?? {}).commission?.total ?? "0")) ?? 0), 0);
    const open = deals.filter((d) => !["won", "lost"].includes(d.stage));
    const newLeads = w?.leads?.new ?? w?.totals?.leads ?? w?.recent ?? null; const lines = [
      `Weekly business report (${new Date(since).toISOString().slice(0, 10)} – ${new Date().toISOString().slice(0, 10)})`,
      `Leads this week: ${JSON.stringify(newLeads ?? w?.funnel ?? {})}`.slice(0, 300),
      `Deals won: ${won.length} (${aed(won.reduce((a, d) => a + (d.valueAed ?? 0), 0))}); open pipeline ${open.length} deals (${aed(open.reduce((a, d) => a + (d.valueAed ?? 0), 0))})`,
      `Commission expected ${aed(expected)}, received ${aed(received)}`,
      `Previous 14 days for comparison: ${JSON.stringify(prev?.funnel ?? {})}`.slice(0, 300),
    ];
    await queue(rec, []); await patchRec(rec, { data: { fields: { report: lines.join("\n") } } });
    return { recordId: rec.id, report: lines.join("\n"), complete: !!w };
  },
  async smart_assign({ userId, r }) {
    if (!r?.leadId) throw bad("lead_required", "Name the lead to assign.");
    const actor = await actorFor(userId); const lead = await getLead(actor, r.leadId);
    const members = await getDb().select().from(reTeamMembers).where(and(eq(reTeamMembers.userId, userId), eq(reTeamMembers.status, "active"))).limit(200);
    const team = await assignableUsers(userId); const text = `${lead.interest} ${lead.notes}`.toLowerCase();
    const fit = members.map((m) => ({ m, u: team.find((t) => t.name === m.name), hits: m.focus.toLowerCase().split(/[,;/]+/).map((x) => x.trim()).filter((x) => x && text.includes(x)) })).filter((x) => x.u && x.hits.length).sort((a, b) => b.hits.length - a.hits.length)[0];
    const res: any = await leadAssign(userId, { leadId: lead.id, ...(fit ? { assignedUserId: fit.u!.userId } : {}) });
    return { lead: lead.name, assignedUserId: res.assignedUserId, reason: fit ? `Expertise match: ${fit.hits.join(", ")} (${fit.m.name})` : res.reason };
  },
  async lost_analysis({ userId }) {
    const rec = await scanRecord(userId, "scan", "Lost lead analysis");
    const lost = (await listLeads(await actorFor(userId))).filter((l) => l.stage === "lost");
    const by = (k: (l: any) => string) => Object.entries(lost.reduce((a: any, l) => { const x = k(l) || "unknown"; a[x] = (a[x] ?? 0) + 1; return a; }, {})).sort((a: any, b: any) => b[1] - a[1]);
    const recoverable = lost.filter((l) => l.consent !== "opted_out" && l.contactState !== "opted_out" && /budget|timing|later|not ready|price/i.test(l.lostReason ?? "") && l.updatedAt.getTime() < Date.now() - 30 * DAY);
    for (const l of recoverable) await updateLead(await actorFor(userId), l.id, { nextAction: "Recoverable: re-engage (N32)" }, "ai");
    return { recordId: rec.id, lost: lost.length, byReason: by((l) => (l.lostReason ?? "").toLowerCase().slice(0, 40)), bySource: by((l) => l.source), recoverable: recoverable.map((l) => l.name) };
  },
  async referral_candidates({ userId }) {
    const rec = await scanRecord(userId, "scan", "Referral asks");
    const leads = await listLeads(await actorFor(userId)); const won = leads.filter((l) => l.stage === "won" && l.consent !== "opted_out" && l.contactState !== "opted_out");
    await queue(rec, won.map((l) => ({ to: `lead:${l.id}`, subject: T.referral_ask.subject, body: fill(T.referral_ask.body, { first: l.name.split(/\s+/)[0] }) })));
    const referred = leads.filter((l) => /referral/i.test(l.source)).map((l) => ({ lead: l.name, referrer: l.notes.match(/referred by\s+([^.;\n]+)/i)?.[1] ?? "—", stage: l.stage }));
    return { recordId: rec.id, askable: won.length, referredLeads: referred };
  },
  async repeat_signals({ userId }) {
    const rec = await scanRecord(userId, "scan", "Repeat business");
    const leads = await listLeads(await actorFor(userId)); const deals = await getDb().select().from(reDeals).where(and(eq(reDeals.userId, userId), eq(reDeals.stage, "won"))).limit(1000);
    const items: { lead: any; reason: string }[] = [];
    for (const d of deals) { const l = leads.find((x) => x.id === d.leadId); if (!l || l.consent === "opted_out" || l.contactState === "opted_out") continue;
      if (d.closedAt && d.closedAt.getTime() < Date.now() - 330 * DAY) items.push({ lead: l, reason: "It's about a year since your purchase, and values in your area may have moved." }); }
    for (const t of await recsOf(userId, "tenancy")) { const end = date(((t.data as any).fields ?? {}).end); const l = leads.find((x) => x.id === t.leadId);
      if (l && end && end.getTime() < Date.now() + 120 * DAY && end.getTime() > Date.now()) items.push({ lead: l, reason: `Your tenancy ends on ${end.toISOString().slice(0, 10)}; buying may now cost less than renting.` }); }
    await queue(rec, items.map((x) => ({ to: `lead:${x.lead.id}`, subject: T.repeat_business.subject, body: fill(T.repeat_business.body, { first: x.lead.name.split(/\s+/)[0], reason: x.reason }) })));
    return { recordId: rec.id, likelyToMove: items.map((x) => ({ client: x.lead.name, reason: x.reason })) };
  },
};
const SCAN_CALCS = new Set(["availability_scan", "expiry_scan", "listing_performance", "workload", "failed_deals", "campaign_perf", "targets", "compliance_scan", "weekly_report", "lost_analysis", "referral_candidates", "repeat_signals", "approval_escalation", "notify_agents"]);
export async function opsCompute(userId: string, input: unknown) {
  const b = z.object({ calc: z.string().min(1), recordId: z.string().optional() }).strict().parse(input);
  const fn = CALC[b.calc]; if (!fn) throw bad("unknown_calc", `Unknown calculation ${b.calc}`);
  const r = b.recordId ? await getRec(userId, b.recordId) : undefined;
  if (!r && !SCAN_CALCS.has(b.calc)) throw bad("case_required", "This step needs the case from the first step.");
  const res = await fn({ userId, r, s: await opsSettings(userId), f: ((r?.data as any)?.fields ?? {}) });
  if (r) { const fresh = await getRec(userId, r.id); await patchRec(fresh, { data: { computed: { ...((fresh.data as any).computed ?? {}), [b.calc]: res } } }); }
  return { ...(r ? { recordId: r.id } : {}), ...res };
}

// ---------- [you] portal step: the person enters the official number, which also approves the step ----------
export async function opsPortalSubmit(userId: string, actionId: string, value: string) {
  const v = z.string().trim().min(1).max(120).parse(value);
  const [a] = await getDb().select().from(actions).where(and(eq(actions.id, actionId), eq(actions.userId, userId))).limit(1);
  const d = (a?.data ?? {}) as any; const field = d.stepInputs?.portalField;
  if (!a || a.kind !== "workflow.approval" || !field) throw bad("not_a_portal_step", "This approval is not a portal step.", 404);
  if (a.status !== "awaiting_review") throw bad("already_decided", `This step is already ${a.status}.`, 409);
  const { workflowRuns } = await import("../db/schema.js");
  const [run] = await getDb().select().from(workflowRuns).where(and(eq(workflowRuns.id, String(d.workflowRunId)), eq(workflowRuns.userId, userId))).limit(1);
  const recordId = ((run?.stepStates ?? []) as any[]).find((s) => s.id === "open")?.output?.output?.recordId;
  if (!recordId) throw bad("case_not_found", "Could not find the case for this workflow run.", 404);
  const r = await getRec(userId, recordId); const f = (r.data as any).fields ?? {};
  await patchRec(r, { data: { fields: { ...f, [field]: v }, numbers: { ...((r.data as any).numbers ?? {}), [field]: { value: v, at: new Date().toISOString(), by: userId } } } });
  await log(userId, r, `${d.stepInputs?.portalLabel ?? field} recorded · ${r.title}`, v);
  const now = new Date();
  const ok = await getDb().update(actions).set({ status: "succeeded", result: `Recorded ${d.stepInputs?.portalLabel ?? field}: ${v}. Workflow will continue.`, decidedAt: now, updatedAt: now, error: null } as any).where(and(eq(actions.id, a.id), eq(actions.status, "awaiting_review"))).returning();
  if (!ok.length) throw bad("already_decided", "This step was decided meanwhile.", 409);
  await getDb().insert(actionAudits).values({ id: newId("aa"), actionId: a.id, userId, event: "approved", idempotencyKey: `portal:${a.id}`, requestHash: a.hash, detail: { portalField: field, value: v } } as any).onConflictDoNothing();
  const { resumeWorkflowRunAfterApproval } = await import("./workflow-runs.js");
  await resumeWorkflowRunAfterApproval({ userId, runId: String(d.workflowRunId), stepId: String(d.workflowStepId), approved: true, actionId: a.id, reason: undefined });
  return { recordId: r.id, field, value: v };
}

export async function listCases(userId: string) {
  const rows = await getDb().select().from(reRecords).where(and(eq(reRecords.userId, userId), inArray(reRecords.kind, [...OPEN_KINDS, "scan", "report"]))).orderBy(desc(reRecords.updatedAt)).limit(100);
  return rows.map((r) => { const d = r.data as any; return { id: r.id, kind: r.kind, title: r.title, status: r.status, dueAt: r.dueAt?.toISOString() ?? null, updatedAt: r.updatedAt.toISOString(), missing: d.missing ?? [], numbers: Object.fromEntries(Object.entries(d.numbers ?? {}).map(([k, x]: any) => [k, x.value])), queued: (d.outbox ?? []).filter((o: Out) => !o.status).length, sent: (d.outbox ?? []).filter((o: Out) => o.status === "sent").length }; });
}

// ---------- registry tools ----------
export const OPS_TOOLS: { name: string; description: string; risk: "low" | "medium" | "high"; props: Record<string, unknown>; required?: string[]; run: (userId: string, input: unknown, key: string | null) => Promise<unknown> }[] = [
  { name: "ops_open", description: "N1-N36: find or open the workflow case (listing, sale, tenancy, maintenance, research, campaign, import, target, policy, assignment, feedback, commission) for the deal/property/lead named in text, and record facts given as 'key: value'.", risk: "low", props: { kind: { type: "string", enum: [...OPEN_KINDS] }, text: { type: "string" } }, required: ["kind"], run: (u, i) => opsOpen(u, i) },
  { name: "ops_require", description: "Check required fields/documents on a case; missing items become tasks (strict stops the run).", risk: "low", props: { recordId: { type: "string" }, fields: { type: "array", items: { type: "string" } }, docs: { type: "array", items: { type: "string" } }, strict: { type: "boolean" } }, required: ["recordId"], run: (u, i) => opsRequire(u, i) },
  { name: "ops_compute", description: `Run a case calculation or scan: ${Object.keys(CALC).join(", ")}.`, risk: "low", props: { calc: { type: "string" }, recordId: { type: "string" } }, required: ["calc"], run: (u, i) => opsCompute(u, i) },
  { name: "ops_draft", description: "Queue a message for the case from a template to a recipient role (lead, buyer, seller, owner, tenant, landlord, vendor, client, me).", risk: "low", props: { recordId: { type: "string" }, template: { type: "string" }, to: { type: "string" } }, required: ["recordId", "template", "to"], run: (u, i) => opsDraft(u, i) },
  { name: "ops_send", description: "Send the queued messages of a case. Only inside a workflow run whose approval step was approved; never sends twice.", risk: "high", props: { recordId: { type: "string" } }, required: ["recordId"], run: (u, i, k) => opsSend(u, i, k) },
  { name: "ops_set", description: "Update a case status and its property status / deal stage / due date.", risk: "medium", props: { recordId: { type: "string" }, status: { type: "string" }, propertyStatus: { type: "string" }, dealStage: { type: "string" }, dueInDays: { type: "number" } }, required: ["recordId"], run: (u, i) => opsSet(u, i) },
  { name: "ops_task", description: "Create reminder tasks for a case (one per due day, no copies).", risk: "low", props: { recordId: { type: "string" }, title: { type: "string" }, dueInDays: { type: "number" } }, required: ["recordId", "title"], run: (u, i) => opsTask(u, i) },
];

// ---------- the 36 playbooks ----------
const RID = "{{steps.open.output.output.recordId}}", P = "{{input.prompt}}";
const st = (id: string, title: string, tool: string, input: Record<string, unknown> = {}) => ({ id, kind: "api", title, inputs: { tool, input } });
const open = (kind: string, extra: Record<string, unknown> = {}) => st("open", "Open the case", "ops_open", { kind, text: P, ...extra });
const scan = (title: string, calc: string) => st("open", title, "ops_compute", { calc });
const req = (id: string, title: string, fields: string[], docs: string[] = [], strict = false) => st(id, title, "ops_require", { recordId: RID, fields, docs, ...(strict ? { strict: true } : {}) });
const calc = (id: string, title: string, c: string) => st(id, title, "ops_compute", { calc: c, recordId: RID });
const draft = (id: string, title: string, template: string, to: string) => st(id, title, "ops_draft", { recordId: RID, template, to });
const appr = (id: string, title: string) => ({ id, kind: "approval", title: `Approve: ${title}`, inputs: { reason: title } });
const send = (id = "send", title = "Send the approved messages") => st(id, title, "ops_send", { recordId: RID });
const set = (id: string, title: string, patch: Record<string, unknown>) => st(id, title, "ops_set", { recordId: RID, ...patch });
const todo = (id: string, title: string, t: string, dueInDays = 1, repeat?: number[]) => st(id, title, "ops_task", { recordId: RID, title: t, dueInDays, ...(repeat ? { repeat } : {}) });
const you = (id: string, title: string, field: string, label: string) => [{ id, kind: "approval", title: `[you] ${title}`, inputs: { reason: title, portalField: field, portalLabel: label } }, req(`${id}_ok`, `Check the ${label} is recorded`, [field], [], true)];

export const OPS_PLAYBOOKS: { code: string; name: string; description: string; steps: unknown[]; rev?: number }[] = [
  { code: "N1", name: "N1 Property onboarding", description: "Owner + property, documents, price estimate, listing agreement pack, approval, send, Form A number.", steps: [open("listing", { createProperty: true }), req("docs", "Collect owner ID and title deed (missing -> tasks)", ["owner_email|owner_name"], ["owner_id", "title_deed"]), calc("price", "Price estimate from comparables", "valuation"), draft("pack", "Prepare the listing agreement pack", "listing_agreement", "owner"), appr("approve", "listing agreement pack and price"), send(), ...you("form_a", "Sign Form A on Dubai REST and enter the Form A number", "form_a_number", "Form A number"), set("done", "Mark mandate signed", { status: "mandate_signed", propertyStatus: "new_listing" })] },
  { code: "N2", name: "N2 Listing verification", description: "Check fields, photos and documents; gaps become tasks.", steps: [open("listing"), calc("fields", "Check price, size, area, description, photos", "listing_readiness"), req("docs", "Check documents: title deed, Form A, owner ID", ["form_a_number"], ["title_deed", "owner_id"]), set("done", "Record verification result", { status: "verified_check_done" })] },
  { code: "N3", name: "N3 Property listing", description: "Write the listing, Trakheesi permit, approval, export/publish, 14-day review.", steps: [open("listing"), req("mandate", "Check the mandate (Form A) is signed", ["form_a_number"], [], true), calc("copy", "Write title and description", "listing_copy"), ...you("permit", "Get the Trakheesi permit and enter the number", "trakheesi_permit", "Trakheesi permit number"), appr("approve", "listing text, photos and price"), calc("publish", "Publish or export the listing", "publish"), set("done", "Mark listed, review in 14 days", { status: "listed", propertyStatus: "available", dueInDays: 14 })] },
  { code: "N4", name: "N4 Inventory availability", description: "Find listings to re-check, ask owners (approval), tasks to update status.", steps: [scan("Find listings to re-check and draft owner checks", "availability_scan"), appr("approve", "availability messages to owners"), send()] },
  { code: "N5", name: "N5 Property valuation", description: "Comparables from your data, range and price per sq ft, approval, share with owner.", steps: [open("listing"), calc("value", "Comparables, price per sq ft and range", "valuation"), draft("draft", "Prepare the valuation for the owner", "valuation_report", "owner"), appr("approve", "valuation before sharing"), send()] },
  { code: "N6", name: "N6 Listing distribution", description: "Permit check, portal versions, approval, publish/export, store per channel.", steps: [open("listing"), req("permit", "Check the Trakheesi permit is recorded", ["trakheesi_permit"], [], true), calc("copy", "Prepare portal and social versions", "listing_copy"), appr("approve", "publishing"), calc("publish", "Publish via portal keys or export for upload", "publish"), set("done", "Mark distributed", { status: "listed" })] },
  { code: "N7", name: "N7 Listing expiry monitoring", description: "Agreements, permits and contracts ending soon; renewal messages after approval.", steps: [scan("Scan agreement and permit end dates", "expiry_scan"), appr("approve", "renewal messages to owners"), send()] },
  { code: "N8", name: "N8 Property performance", description: "Enquiries and offers per listing vs peers; owner updates after approval.", steps: [scan("Count enquiries and offers vs similar listings", "listing_performance"), appr("approve", "owner updates"), send()] },
  { code: "N9", name: "N9 Agent scheduling", description: "Workload per agent, suggestion, broker approval, notify agents.", steps: [scan("Measure workload per agent", "workload"), appr("approve", "rebalancing (broker)"), st("notify", "Notify the agents", "ops_compute", { calc: "notify_agents" })] },
  { code: "N10", name: "N10 Offer preparation", description: "Record the offer, check vs asking and rules, summary, approval, send to seller.", steps: [open("sale"), req("terms", "Check the offer amount is recorded", ["offer_price"], [], true), calc("check", "Check against asking price and broker rules", "offer_check"), draft("draft", "Write the offer summary for the seller", "offer", "seller"), appr("approve", "offer to the seller"), send(), set("done", "Deal stage: offer made", { status: "offer_made", dealStage: "offer" })] },
  { code: "N11", name: "N11 Negotiation assistance", description: "Seller answer, offer history, reply to buyer after approval.", steps: [open("sale"), calc("answer", "Record the seller answer and offer history", "negotiation"), draft("draft", "Draft the reply to the buyer", "counter_reply", "buyer"), appr("approve", "reply to the buyer"), send(), set("done", "Deal stage: negotiation", { status: "negotiating", dealStage: "negotiation" })] },
  { code: "N12", name: "N12 Reservation management", description: "Reserve the property, deposit and expiry, reminder before expiry.", steps: [open("sale"), calc("reserve", "Reserve the property and set expiry", "reservation")] },
  { code: "N13", name: "N13 Deal documentation", description: "Checklist, Form F (MOU) details, approval, MOU number.", steps: [open("sale"), calc("checklist", "Build the deal checklist", "sale_checklist"), req("docs", "Missing documents become tasks", [], ["buyer_id", "seller_id", "title_deed"]), calc("form_f", "Prepare the Form F details", "mou_draft"), appr("approve", "Form F terms"), ...you("mou", "Sign Form F on Dubai REST and enter the MOU number", "mou_number", "MOU number"), set("done", "Mark MOU signed", { status: "mou_signed", dealStage: "agreement", propertyStatus: "under_offer" })] },
  { code: "N14", name: "N14 KYC collection", description: "IDs for every party, AML check (cash/virtual assets), goAML reference, retention.", steps: [open("sale"), req("ids", "Collect ID for every party (missing -> tasks)", [], ["buyer_id", "seller_id"]), calc("aml", "Check names, expiry and AML triggers", "aml"), ...you("goaml", "File on goAML if flagged and enter the reference (or 'not required')", "goaml_reference", "goAML reference"), set("done", "Record KYC result", { note: "KYC checked" })] },
  { code: "N15", name: "N15 Transaction closing", description: "MOU and KYC gate, cost sheet, approval, trustee date, title deed, close won.", steps: [open("sale"), req("mou", "Check the MOU is signed", ["mou_number"], [], true), calc("kyc", "Check KYC is complete", "kyc_gate"), calc("costs", "Prepare the cost sheet", "sale_costs"), draft("draft", "Cost sheet for the buyer", "cost_sheet", "buyer"), appr("approve", "cost sheet"), send(), ...you("trustee", "Book the trustee office and enter the date", "trustee_date", "trustee appointment date"), ...you("deed", "Enter the title deed number after transfer", "title_deed_number", "title deed number"), set("done", "Close the deal as won", { status: "closed_won", dealStage: "won", propertyStatus: "sold" })] },
  { code: "N16", name: "N16 Payment tracking", description: "Payment plan, reminders before due dates, overdue alerts.", steps: [open("sale"), calc("plan", "Build the payment plan and reminders", "payment_plan")] },
  { code: "N17", name: "N17 Handover coordination", description: "Handover checklist, scheduling, reminders, sign-off.", steps: [open("sale"), calc("checklist", "Build the handover checklist", "handover_checklist"), todo("schedule", "Schedule the handover and remind", "handover: confirm date with buyer and seller", 2, [2, 5]), ...you("signoff", "Record the handover sign-off date", "handover_signed_on", "handover sign-off date"), set("done", "Mark handed over", { status: "handed_over" })] },
  { code: "N18", name: "N18 Failed deal recovery", description: "Lost deals, buyers still open, alternatives, approval, send.", steps: [scan("Find failed deals and alternative matches", "failed_deals"), appr("approve", "recovery messages"), send()] },
  { code: "N19", name: "N19 Market research", description: "Area data from your listings and deals, summary, approval, send to client.", steps: [open("research"), calc("data", "Collect and compare prices", "market_research"), draft("draft", "Prepare the summary for the client", "research", "client"), appr("approve", "research before sending"), send()] },
  { code: "N20", name: "N20 Marketing campaign", description: "Consented audience, message per lead, approval, capped send.", steps: [open("campaign"), calc("audience", "Choose the audience (consent, 30-day rule)", "campaign_audience"), appr("approve", "campaign send"), send("send", "Send in batches (guardrails, kill switch)"), set("done", "Mark campaign sent", { status: "sent" })] },
  { code: "N21", name: "N21 Lead generation", description: "Import an approved list with source and consent; duplicates skipped.", steps: [open("import"), calc("import", "Import, dedupe and record consent", "lead_import")] },
  { code: "N22", name: "N22 Campaign performance", description: "Spend, leads, deals per campaign; cost per lead and deal.", steps: [scan("Collect spend and results per campaign", "campaign_perf")] },
  { code: "N23", name: "N23 Team target tracking", description: "Targets vs won deals, at-risk alerts, pipeline forecast.", steps: [open("target"), st("track", "Track progress and forecast", "ops_compute", { calc: "targets" })] },
  { code: "N24", name: "N24 Commission management", description: "Commission and split, invoice, approval, send, reminders, payment.", steps: [open("commission"), calc("calc", "Calculate commission and agent split", "commission"), draft("draft", "Prepare the invoice", "invoice", "client"), appr("approve", "invoice (broker)"), send(), todo("remind", "Payment reminders", "check commission payment", 14, [14, 21, 28]), ...you("paid", "Record the payment reference when paid", "payment_reference", "payment reference"), set("done", "Mark commission paid", { status: "paid" })] },
  { code: "N25", name: "N25 Approval routing", description: "Record approval policies; escalate approvals waiting too long.", steps: [open("policy"), st("escalate", "Escalate unanswered approvals", "ops_compute", { calc: "approval_escalation" })] },
  { code: "N26", name: "N26 Compliance monitoring", description: "Expiring documents, KYC and Ejari gaps, renewal deadlines -> tasks and alerts.", steps: [scan("Scan documents, KYC and deadlines", "compliance_scan")] },
  { code: "N27", name: "N27 Weekly business report", description: "Leads, deals, commission and pipeline vs last period; approval; share.", steps: [scan("Pull the week's numbers and draft the report", "weekly_report"), draft("draft", "Address the report to you", "weekly_report", "me"), appr("approve", "weekly report"), send("send", "Share the report")] },
  { code: "N28", name: "N28 Post-sale follow-up", description: "Thank-you and review request, check-ins at 30 and 90 days.", steps: [open("sale"), draft("draft", "Draft thank-you and review request", "thank_you", "buyer"), appr("approve", "thank-you message"), send(), todo("checkins", "Schedule check-ins", "client check-in", 30, [30, 90, 365])] },
  { code: "N29", name: "N29 Referral management", description: "Ask happy clients for referrals; track referred leads.", steps: [scan("Find clients to ask and referred leads", "referral_candidates"), appr("approve", "referral asks"), send()] },
  { code: "N30", name: "N30 Repeat business identification", description: "Past clients likely to move, sell or buy; re-engagement after approval.", steps: [scan("Find likely movers", "repeat_signals"), appr("approve", "re-engagement messages"), send()] },
  { code: "N31", name: "N31 Smart lead distribution", description: "Assign by expertise (team focus) or lowest load, with the reason.", steps: [open("assignment"), calc("assign", "Assign by expertise, then load", "smart_assign")] },
  { code: "N32", name: "N32 Lost lead analysis", description: "Lost reasons by source and stage; recoverable leads flagged for recycling.", steps: [scan("Analyse lost leads and flag recoverable ones", "lost_analysis")] },
  { code: "N33", name: "N33 Viewing feedback", description: "Save feedback, update preferences, re-match, next action.", steps: [open("feedback"), calc("save", "Save feedback and update preferences", "feedback"), st("match", "Re-run property matching", "lead_match_properties", { leadId: "{{steps.open.output.output.leadId}}", limit: 3 }), st("next", "Set the next action", "lead_set_next_action", { leadId: "{{steps.open.output.output.leadId}}", nextAction: "Share new matches after viewing feedback", dueInHours: 24 })] },
  { code: "N34", name: "N34 New tenancy", description: "Tenant documents, contract and cheques, approval, send, Ejari, rented.", steps: [open("tenancy"), req("docs", "Collect tenant documents (missing -> tasks)", [], ["tenant_id", "visa", "passport"]), calc("contract", "Prepare contract terms and cheque schedule", "tenancy_contract"), draft("draft", "Tenancy terms for the tenant", "tenancy_contract", "tenant"), appr("approve", "tenancy terms (agent and landlord)"), send(), ...you("ejari", "Register Ejari and enter the number", "ejari_number", "Ejari number"), set("done", "Mark rented", { status: "active", propertyStatus: "rented", dueField: "end" })] },
  { code: "N35", name: "N35 Tenancy renewal", description: "90-day notice deadline, rental index increase, offer after approval, Ejari renewal.", steps: [open("tenancy"), calc("deadline", "Check the 90-day notice deadline", "renewal"), ...you("index", "Enter the allowed increase % from the DLD rental index (0 if none)", "allowed_increase", "allowed increase %"), calc("offer", "Recalculate the renewal rent", "renewal"), draft("draft", "Draft the renewal offer", "renewal_offer", "tenant"), appr("approve", "renewal offer"), send(), ...you("renew", "Renew Ejari and enter the number (or 'vacating')", "ejari_renewal", "Ejari renewal number")] },
  { code: "N36", name: "N36 Maintenance request", description: "Request, urgency task, vendor quote requests, compare quotes, landlord approval, booking.", steps: [open("maintenance"), todo("urgent", "Set urgency and create a task", "maintenance: follow up the request", 1), draft("draft", "Quote request to the vendor", "quote_request", "vendor"), appr("approve", "quote requests"), send(), calc("compare", "Compare quotes", "quotes"), appr("vendor", "vendor booking (after landlord OK)"), set("done", "Mark vendor booked", { status: "booked" })] },
];
// Self-check: every playbook step id is unique and every [you] step is followed by its strict check.
for (const pb of OPS_PLAYBOOKS) {
  const ids = (pb.steps as any[]).map((s) => s.id); if (new Set(ids).size !== ids.length) throw new Error(`duplicate step id in ${pb.code}`);
  (pb.steps as any[]).forEach((s, i) => { if (s.inputs?.portalField && (pb.steps as any[])[i + 1]?.inputs?.input?.strict !== true) throw new Error(`${pb.code}: portal step without check`); });
}
