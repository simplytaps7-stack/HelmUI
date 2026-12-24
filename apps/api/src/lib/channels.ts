// Client channels: WhatsApp, SMS, Telegram, phone call and CRM. Every outbound step is an approval-gated action;
// inbound messages are recorded under the client; Helm may draft a reply card, and never answers by itself.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { actionAudits, actions, activityEntries, notifications, reLeads, users } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { actionExpiryDate, computeActionHash } from "./approval-policy.js";
import type { ActionExecutionResult } from "./executors.js";
import { newId } from "./ids.js";
import { enqueueJob } from "./jobs.js";
import { logger } from "./logger.js";

export const CHANNELS = ["whatsapp", "sms", "telegram"] as const;
export type Channel = typeof CHANNELS[number];
const LABEL = { whatsapp: "WhatsApp", sms: "SMS", telegram: "Telegram", call: "Phone call", ai_call: "AI call", crm: "CRM" } as const;
const MAX_BODY: Record<Channel, number> = { whatsapp: 4096, sms: 1600, telegram: 4096 };
type Via = keyof typeof LABEL;
type Lead = typeof reLeads.$inferSelect;
export type WaTemplate = { name: string; language: string };
export const publicUrl = () => env.API_PUBLIC_URL?.replace(/\/$/, "") ?? "";

const twilioReady = () => Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER);
export function channelStatus() {
  return {
    whatsapp: Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID),
    sms: twilioReady(), call: twilioReady(),
    telegram: Boolean(env.TELEGRAM_BOT_TOKEN),
    crm: Boolean(crmTarget()),
  };
}

/** The one connected CRM. shortcut: first configured wins; add a setting if someone runs two. */
function crmTarget() {
  return env.HUBSPOT_TOKEN ? "HubSpot" : env.SALESFORCE_TOKEN && env.SALESFORCE_INSTANCE_URL ? "Salesforce" : env.ZOHO_TOKEN ? "Zoho" : env.CRM_WEBHOOK_URL ? new URL(env.CRM_WEBHOOK_URL).host : null;
}

// The provider accounts belong to the business, so only its owner's Helm account may send on them or see replies. Unset = off.
async function channelOwner() {
  const email = env.CHANNELS_OWNER_EMAIL?.trim().toLowerCase();
  if (!email) return null;
  const [u] = await getDb().select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`).limit(1);
  return u?.id ?? null;
}
export async function isChannelOwner(userId: string) { return (await channelOwner()) === userId; }

/** International number as +digits, or null: a local number would reach the wrong person. */
export function e164(raw: unknown) {
  const n = String(raw ?? "").trim().replace(/^00/, "+").replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
}
const bad = (message: string, code = "validation_error", status = 400) => new AppError({ code, message, status, retryable: false });

export async function whatsappWindowOpen(userId: string, leadId: string) {
  const [row] = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, userId), gt(activityEntries.createdAt, new Date(Date.now() - 24 * 3600_000)),
    sql`${activityEntries.metadata}->>'leadId' = ${leadId}`, sql`${activityEntries.metadata}->>'channel' = 'whatsapp'`, sql`${activityEntries.metadata}->>'direction' = 'in'`)).limit(1);
  return Boolean(row);
}
/** Checked when the card is made and again right before sending. Returns why the client cannot be reached, or null. */
export async function blockedReason(userId: string, lead: Lead, via: Via, template?: WaTemplate | null) {
  if (!(await isChannelOwner(userId))) return "Client channels are off for this account. Set CHANNELS_OWNER_EMAIL to the owner's sign-in email.";
  if (via === "ai_call" && !publicUrl()) return "AI calls need API_PUBLIC_URL, so that Twilio can reach Helm.";
  if (!channelStatus()[via === "ai_call" ? "call" : via]) return `${LABEL[via]} is not connected. Add its keys to apps/api/.env.`;
  if (via === "crm") {
    if (crmTarget() === "HubSpot" && !lead.email) return `HubSpot matches contacts by email, and ${lead.name} has none.`;
    return crmTarget() === "Zoho" && !lead.email && !lead.phone ? `Zoho matches contacts by email or phone, and ${lead.name} has neither.` : null;
  }
  if (lead.contactOptOutAt) return `${lead.name} asked not to be contacted.`;
  if (via === "whatsapp" && !template && !(await whatsappWindowOpen(userId, lead.id))) return `WhatsApp only allows a message within 24 hours of the client's last one. Use SMS or email until ${lead.name} writes.`;
  return null;
}

/** Client emails prepared by Helm carry the client's id; an opt-out after the draft still stops them. */
export async function emailBlockedReason(userId: string, data: Record<string, unknown>) {
  if (!data?.leadId) return null;
  const [lead] = await getDb().select().from(reLeads).where(and(eq(reLeads.id, String(data.leadId)), eq(reLeads.userId, userId))).limit(1);
  return !lead ? "The client no longer exists." : lead.contactOptOutAt ? `${lead.name} asked not to be contacted.` : null;
}

export const contactSchema = z.object({
  client: z.string().trim().min(1).max(320).describe("Client id, name, phone or email"),
  via: z.enum([...CHANNELS, "call", "crm"]),
  body: z.string().trim().max(4096).optional(),
  ring: z.string().trim().max(40).optional(),
}).strict();

async function findClient(userId: string, q: string) {
  const digits = q.replace(/\D/g, "");
  const rows = await getDb().select().from(reLeads).where(and(eq(reLeads.userId, userId), sql`(${reLeads.id} = ${q} or lower(${reLeads.name}) = lower(${q}) or lower(${reLeads.email}) = lower(${q}) or (${digits.length >= 8} and regexp_replace(${reLeads.phone}, '[^0-9]', '', 'g') = ${digits}))`)).limit(6);
  if (!rows.length) throw bad(`No client matches "${q}". Add the client first.`, "client_not_found", 404);
  if (rows.length > 1) throw bad(`More than one client matches "${q}": ${rows.map((r) => `${r.name} (${r.phone || r.email || r.id})`).join(", ")}. Use the phone or email.`, "client_ambiguous", 409);
  return rows[0]!;
}

/** Creates the approval card. Nothing leaves Helm here. */
export async function proposeContact(userId: string, input: unknown) {
  const b = contactSchema.parse(input);
  const lead = await findClient(userId, b.client);
  const reason = await blockedReason(userId, lead, b.via);
  if (reason) throw bad(reason, "contact_blocked", 409);
  const client = { leadId: lead.id, client: lead.name };
  let kind: string, title: string, data: Record<string, unknown>;
  if (b.via === "crm") {
    kind = "crm.sync"; title = `Update CRM: ${lead.name}`;
    data = { ...client, to: crmTarget(), name: lead.name, email: lead.email, phone: lead.phone, service: lead.interest, budget: lead.budget, stage: lead.stage };
  } else {
    const to = b.via === "telegram" ? lead.telegramChatId : e164(lead.phone);
    if (!to) throw bad(b.via === "telegram" ? `${lead.name} has not opened your Telegram link yet.` : `${lead.name} needs a phone number with country code, for example +971501234567.`, "contact_unreachable");
    if (b.via === "call") {
      const ring = e164(b.ring);
      if (!ring) throw bad("Give your own phone number with country code: Helm rings you first, then connects the client.");
      kind = "call.start"; title = `Call ${lead.name}`; data = { ...client, to, ring };
    } else {
      if (!b.body) throw bad("Write the message first.");
      if (b.body.length > MAX_BODY[b.via]) throw bad(`${LABEL[b.via]} messages can be up to ${MAX_BODY[b.via]} characters.`);
      kind = "message.send"; title = `${LABEL[b.via]} to ${lead.name}`; data = { ...client, channel: b.via, to, body: b.body };
    }
  }
  return createApproval(userId, kind, title, data);
}

/** One approval card. The same id never makes a second card: the existing one is returned. */
export async function createApproval(userId: string, kind: string, title: string, data: Record<string, unknown>, id = newId("action")) {
  const now = new Date(); const hash = computeActionHash(userId, kind, data);
  const row = { id, userId, title: title.slice(0, 300), kind, data, status: "awaiting_review" as const, hash, account: null, result: null, error: null, expiresAt: actionExpiryDate(kind), decidedAt: null, createdAt: now, updatedAt: now };
  await getDb().transaction(async (tx) => {
    if (!(await tx.insert(actions).values(row).onConflictDoNothing().returning({ id: actions.id })).length) return;
    await tx.insert(actionAudits).values({ id: newId("aa"), actionId: row.id, userId, event: "created", idempotencyKey: null, requestHash: hash, detail: { kind } });
    await tx.insert(activityEntries).values({ id: newId("act"), userId, title: `Review requested: ${title}`, detail: "Action is awaiting your review.", status: "awaiting_review", actionId: row.id, taskId: null, metadata: { kind } });
  });
  const [saved] = await getDb().select().from(actions).where(and(eq(actions.id, id), eq(actions.userId, userId))).limit(1);
  return { id, status: saved!.status, kind, title: saved!.title, expiresAt: saved!.expiresAt!.toISOString() };
}

/* ---------- Sending: only from an approved action, at most once ---------- */
const HUBSPOT_STATUS: Record<string, string> = { new: "NEW", qualified: "OPEN", follow_up: "ATTEMPTED_TO_CONTACT", viewing: "IN_PROGRESS", negotiation: "OPEN_DEAL", won: "OPEN_DEAL", lost: "UNQUALIFIED" };

function providerRequest(kind: string, d: any, actionId: string): { url: string; method?: "PATCH"; headers: Record<string, string>; body: string; id: (j: any) => unknown } {
  const json = { "Content-Type": "application/json" };
  if (kind === "crm.sync") {
    const [first, ...rest] = String(d.name).trim().split(/\s+/), last = rest.join(" ") || first, given = rest.length ? first : undefined;
    const about = [d.service && `Service: ${d.service}`, d.budget && `Budget: ${d.budget}`, `Stage: ${d.stage}`].filter(Boolean).join(" · ");
    if (crmTarget() === "Salesforce") return { method: "PATCH", url: `${env.SALESFORCE_INSTANCE_URL!.replace(/\/$/, "")}/services/data/v60.0/sobjects/Lead/Helm_Lead_Id__c/${encodeURIComponent(d.leadId)}`, headers: { ...json, Authorization: `Bearer ${env.SALESFORCE_TOKEN}` }, id: (j) => j?.id ?? d.leadId, // an update answers 204 with no body
      body: JSON.stringify({ FirstName: given, LastName: last, Company: "Individual", Email: d.email || undefined, Phone: d.phone || undefined, Description: about }) };
    if (crmTarget() === "Zoho") return { url: `${env.ZOHO_API_BASE}/crm/v6/Leads/upsert`, headers: { ...json, Authorization: `Zoho-oauthtoken ${env.ZOHO_TOKEN}` }, id: (j) => j?.data?.[0]?.code === "SUCCESS" && j.data[0].details?.id,
      body: JSON.stringify({ data: [{ First_Name: given, Last_Name: last, Email: d.email || undefined, Phone: d.phone || undefined, Description: about }], duplicate_check_fields: [d.email ? "Email" : "Phone"] }) };
    if (crmTarget() === "HubSpot") {
      return { url: `${env.HUBSPOT_API_BASE}/crm/v3/objects/contacts/batch/upsert`, headers: { ...json, Authorization: `Bearer ${env.HUBSPOT_TOKEN}` }, id: (j) => j?.results?.[0]?.id,
        body: JSON.stringify({ inputs: [{ idProperty: "email", id: d.email, properties: { email: d.email, firstname: first, lastname: rest.join(" "), phone: d.phone, hs_lead_status: HUBSPOT_STATUS[d.stage] ?? "OPEN" } }] }) };
    }
    const { to: _to, ...client } = d; const body = JSON.stringify({ event: "client.updated", sentAt: new Date().toISOString(), client });
    return { url: env.CRM_WEBHOOK_URL!, body, id: () => actionId, headers: { ...json, "Idempotency-Key": actionId, ...(env.CRM_WEBHOOK_SECRET ? { "X-Helm-Signature": `sha256=${createHmac("sha256", env.CRM_WEBHOOK_SECRET).update(body).digest("hex")}` } : {}) } };
  }
  if (kind === "message.send" && d.channel === "whatsapp") return { url: `${env.WHATSAPP_API_BASE}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, headers: { ...json, Authorization: `Bearer ${env.WHATSAPP_TOKEN}` }, id: (j) => j?.messages?.[0]?.id,
    body: JSON.stringify({ messaging_product: "whatsapp", to: d.to.slice(1), ...(d.template ? { type: "template", template: { name: d.template.name, language: { code: d.template.language }, components: [{ type: "body", parameters: [{ type: "text", text: d.templateName }] }] } } : { type: "text", text: { body: d.body } }) }) };
  if (kind === "message.send" && d.channel === "telegram") return { url: `${env.TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, headers: json, id: (j) => j?.ok && j.result?.message_id, body: JSON.stringify({ chat_id: d.to, text: d.body }) };
  const twilio = { Authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" };
  const base = `${env.TWILIO_API_BASE}/Accounts/${env.TWILIO_ACCOUNT_SID}`, From = env.TWILIO_FROM_NUMBER!;
  if (kind === "call.ai") return { url: `${base}/Calls.json`, headers: twilio, id: (j) => j?.sid, body: new URLSearchParams({ To: d.to, From, Url: `${publicUrl()}/v1/channels/webhooks/voice/ai?call=${actionId}&turn=0`, StatusCallback: `${publicUrl()}/v1/channels/webhooks/voice/status?call=${actionId}` }).toString() };
  return kind === "call.start"
    ? { url: `${base}/Calls.json`, headers: twilio, id: (j) => j?.sid, body: new URLSearchParams({ To: d.ring, From, Twiml: `<Response><Dial callerId="${From}"><Number>${d.to}</Number></Dial></Response>` }).toString() }
    : { url: `${base}/Messages.json`, headers: twilio, id: (j) => j?.sid, body: new URLSearchParams({ To: d.to, From, Body: d.body }).toString() };
}

export async function executeContactAction(action: { id: string; kind: string; data: Record<string, unknown> }, userId: string): Promise<ActionExecutionResult> {
  const d: any = action.data ?? {};
  const via: Via = action.kind === "crm.sync" ? "crm" : action.kind === "call.start" ? "call" : action.kind === "call.ai" ? "ai_call" : d.channel;
  const label = LABEL[via];
  const meta = (outcome: string, extra: Record<string, unknown> = {}) => ({ outcome, delivery: "unconfirmed", provider: via, leadId: d.leadId, ...extra });
  const failed = (why: string): ActionExecutionResult => ({ status: "failed", result: `Not sent. ${why}`, metadata: meta("failed") });
  // POST /v1/actions accepts any data for a known kind, so the payload is checked again here.
  const [lead] = await getDb().select().from(reLeads).where(and(eq(reLeads.id, String(d.leadId ?? "")), eq(reLeads.userId, userId))).limit(1);
  if (!lead || !label) return failed("The client no longer exists.");
  const reason = await blockedReason(userId, lead, via, d.template);
  if (reason) return failed(reason);
  if (d.template && !(typeof d.template.name === "string" && typeof d.template.language === "string" && d.templateName)) return failed("The WhatsApp template is not valid.");
  if (via === "crm" ? !String(d.name ?? "").trim() || (crmTarget() === "HubSpot" && !d.email) : via === "telegram" ? d.to !== lead.telegramChatId : e164(d.to) !== d.to || ((via === "call" || d.ring) && e164(d.ring) !== d.ring)) return failed("The contact details are not valid or have changed.");
  if (action.kind === "message.send" && (typeof d.body !== "string" || !d.body.trim() || d.body.length > MAX_BODY[via as Channel])) return failed("The message is empty or too long.");

  const req = providerRequest(action.kind, d, action.id);
  const clean = (s: unknown) => String(s ?? "").replaceAll(env.TELEGRAM_BOT_TOKEN || "\u0000", "***").slice(0, 300);
  let r: Response;
  try { r = await fetch(req.url, { method: req.method ?? "POST", headers: req.headers, body: req.body, redirect: "manual", signal: AbortSignal.timeout(15_000) }); }
  catch (err: any) { return { status: "outcome_unknown", result: `${label}: no answer from the provider, so it may or may not have gone out. It was not sent again. ${clean(err?.message)}`, metadata: meta("outcome_unknown") }; }
  const j: any = await r.json().catch(() => ({}));
  const why = clean(j?.error?.message ?? j?.description ?? j?.message ?? j?.errors?.[0]?.message ?? j?.data?.[0]?.message ?? j?.[0]?.message ?? "");
  if (r.status >= 500) return { status: "outcome_unknown", result: `${label}: provider error ${r.status}, so it may or may not have gone out. It was not sent again. ${why}`, metadata: meta("outcome_unknown", { httpStatus: r.status }) };
  if (!r.ok) return { status: "failed", result: `${label} refused it (${r.status}). ${why}`, metadata: meta("failed", { httpStatus: r.status }) };
  const id = req.id(j);
  if (!id) return { status: "outcome_unknown", result: `${label} answered without a confirmation number, so the outcome is unknown. ${why}`, metadata: meta("outcome_unknown", { httpStatus: r.status }) };
  await getDb().update(reLeads).set({ lastActivityAt: new Date() }).where(eq(reLeads.id, lead.id));
  const done = via === "crm" ? `CRM updated for ${lead.name}.` : via === "ai_call" ? `The AI assistant is calling ${lead.name}. The answers will appear in the client's history.` : via === "call" ? `Calling your phone, then connecting ${lead.name}.` : `${label} message accepted for ${lead.name}. Delivery is not confirmed.`;
  return { status: "succeeded", result: done, metadata: meta("accepted_by_provider", { providerMessageId: String(id) }) };
}

/* ---------- Inbound ---------- */
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 20);
const text = (s: unknown, max: number) => String(s ?? "").replaceAll("\u0000", "").trim().slice(0, max); // Postgres rejects NUL

/** Stores one inbound message once (`ref` is the provider's id). Unknown senders become a new client. */
export async function recordInbound(m: { channel: Channel; from: string; name?: string; body: string; ref: string; leadId?: string }) {
  const userId = await channelOwner();
  if (!userId) return "no_owner";
  const { channel } = m; const body = text(m.body, 4000), phone = channel === "telegram" ? "" : e164(`+${m.from.replace(/\D/g, "")}`);
  if (phone === null) return "invalid_sender";
  let leadId = "";
  const out = await getDb().transaction(async (tx) => {
    const mine = eq(reLeads.userId, userId);
    const [known] = await tx.select().from(reLeads).where(and(mine, m.leadId ? eq(reLeads.id, m.leadId) : channel === "telegram" ? eq(reLeads.telegramChatId, m.from) : sql`regexp_replace(regexp_replace(${reLeads.phone}, '[^0-9]', '', 'g'), '^00', '') = ${phone.slice(1)}`)).orderBy(desc(reLeads.lastActivityAt)).limit(1);
    const lead = { id: known?.id ?? `lead_${hash(`${userId}:${channel}:${m.from}`)}`, name: known?.name ?? (text(m.name, 200) || phone || "Telegram client") };
    const [entry] = await tx.insert(activityEntries).values({ id: `act_${hash(m.ref)}`, userId, title: `${LABEL[channel]} from ${lead.name}`.slice(0, 300), detail: body, status: "info", taskId: null, actionId: null, metadata: { kind: "client_message", leadId: lead.id, client: lead.name, channel, direction: "in" } }).onConflictDoNothing().returning({ id: activityEntries.id });
    if (!entry) return "duplicate";
    leadId = lead.id;
    const word = body.toLowerCase().replace(/^\//, "").replace(/[.!]$/, "");
    const optOut = /^(stop|stopall|unsubscribe|opt ?out)$/.test(word) ? new Date() : /^(start|unstop)\b/.test(word) ? null : undefined;
    const set = { lastActivityAt: new Date(), ...(optOut !== undefined ? { contactOptOutAt: optOut } : {}), ...(channel === "telegram" ? { telegramChatId: m.from } : {}) };
    await tx.insert(reLeads).values({ id: lead.id, userId, name: lead.name, phone, source: channel, ...set }).onConflictDoUpdate({ target: reLeads.id, set });
    await tx.insert(notifications).values({ id: `ntf_${hash(m.ref)}`, userId, title: optOut ? `${lead.name} asked not to be contacted` : `${LABEL[channel]} from ${lead.name}`.slice(0, 300), body: body.slice(0, 500) }).onConflictDoNothing();
    return optOut === undefined ? "recorded" : "command";
  });
  // Drafting a reply may use the AI model, so it runs as a job and never holds up the provider's webhook.
  if (out === "recorded" && !/^\/start\b/.test(body)) await enqueueJob({ userId, kind: "sb.lead_reply", payload: { leadId, channel, body, ref: m.ref }, idempotencyKey: `reply:${m.ref}`, maxAttempts: 3 });
  return out;
}

/* ---------- Voice notes: downloaded and transcribed by the worker, then recorded like a typed message ---------- */
type VoiceNote = { channel: "whatsapp" | "telegram"; from: string; name?: string; ref: string; mediaId: string; mime?: string };
const VOICE_FALLBACK = (channel: Channel) => `[Voice note: open ${LABEL[channel]} to hear it]`;
export async function receiveVoiceNote(v: VoiceNote) {
  const userId = await channelOwner();
  if (!userId || !env.STT_API_KEY) return recordInbound({ ...v, body: VOICE_FALLBACK(v.channel) });
  await enqueueJob({ userId, kind: "sb.voice_note", payload: v, idempotencyKey: `voice:${v.ref}`, maxAttempts: 3 });
  return "queued";
}
const MAX_AUDIO = 10 * 1024 * 1024;
async function voiceText(v: VoiceNote) {
  const get = (url: string, headers: Record<string, string> = {}) => fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  const auth = { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` };
  let r: Response;
  if (v.channel === "whatsapp") {
    const media: any = await (await get(`${env.WHATSAPP_API_BASE}/${encodeURIComponent(v.mediaId)}`, auth)).json();
    if (!media?.url) return null;
    r = await get(media.url, auth);
  } else {
    const f: any = await (await get(`${env.TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/getFile?file_id=${encodeURIComponent(v.mediaId)}`)).json();
    if (!f?.result?.file_path) return null;
    r = await get(`${env.TELEGRAM_API_BASE}/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`);
  }
  if (!r.ok || Number(r.headers.get("content-length") ?? 0) > MAX_AUDIO) return null;
  const bytes = await r.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_AUDIO) return null;
  const form = new FormData(); form.append("file", new Blob([bytes], { type: v.mime || "audio/ogg" }), "voice.ogg"); form.append("model", env.STT_MODEL);
  const s = await fetch(`${env.STT_BASE_URL.replace(/\/$/, "")}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${env.STT_API_KEY}` }, body: form, signal: AbortSignal.timeout(60_000) });
  const j: any = await s.json().catch(() => null);
  return s.ok && typeof j?.text === "string" ? j.text.trim() || null : null;
}
export async function processVoiceNote(v: VoiceNote) {
  const said = await voiceText(v).catch((err) => { logger.warn({ err: String(err?.message ?? err).replaceAll(env.TELEGRAM_BOT_TOKEN || "\u0000", "***"), channel: v.channel }, "voice note not transcribed"); return null; });
  return { outcome: await recordInbound({ ...v, body: said ?? VOICE_FALLBACK(v.channel) }), transcribed: Boolean(said) };
}

/** WhatsApp delivery receipts. A refusal can arrive after the message was first accepted. */
export async function recordWhatsappStatus(providerMessageId: string, status: string, why = "") {
  if (!["sent", "delivered", "read", "failed"].includes(status)) return;
  const [a] = await getDb().select({ id: actionAudits.actionId, userId: actionAudits.userId }).from(actionAudits).where(and(eq(actionAudits.event, "succeeded"), sql`${actionAudits.detail}->>'providerMessageId' = ${providerMessageId}`)).limit(1);
  if (!a) return;
  await getDb().insert(actionAudits).values({ id: newId("aa"), actionId: a.id, userId: a.userId, event: `provider.${status}`, idempotencyKey: `wa-status:${status}`, requestHash: null, detail: { providerMessageId } }).onConflictDoNothing();
  if (status !== "failed") return;
  const result = `WhatsApp could not deliver it. ${text(why, 300)}`.trim();
  const [row] = await getDb().update(actions).set({ status: "failed", result, error: result, updatedAt: new Date() }).where(and(eq(actions.id, a.id), eq(actions.status, "succeeded"))).returning();
  if (row) await getDb().insert(notifications).values({ id: newId("ntf"), userId: a.userId, title: `Not delivered: ${row.title}`.slice(0, 300), body: result, actionId: row.id });
}

/* ---------- Telegram: polled by the worker, so no public address is needed ---------- */
const linkSig = (leadId: string) => createHmac("sha256", `tg:${env.TELEGRAM_BOT_TOKEN}`).update(leadId).digest("hex").slice(0, 16);
export async function telegramLink(userId: string, leadId: string) {
  if (!(await isChannelOwner(userId)) || !env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_BOT_USERNAME) return null;
  const lead = await findClient(userId, leadId);
  return `https://t.me/${env.TELEGRAM_BOT_USERNAME.replace(/^@/, "")}?start=${lead.id}_${linkSig(lead.id)}`;
}
function linkedLead(message: string) {
  const [, id, sig] = /^\/start (lead_\w+)_([0-9a-f]{16})$/.exec(message) ?? [];
  return id && sig && timingSafeEqual(Buffer.from(sig), Buffer.from(linkSig(id))) ? id : undefined;
}
let tgOffset = 0, tgNext = 0, tgBusy = false;
// shortcut: one worker process may poll (Telegram allows a single reader); switch to a webhook when running several.
export async function pollTelegram() {
  if (!env.TELEGRAM_BOT_TOKEN || !env.CHANNELS_OWNER_EMAIL || tgBusy || Date.now() < tgNext) return;
  tgBusy = true; tgNext = Date.now() + 3_000;
  try {
    const r = await fetch(`${env.TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/getUpdates?offset=${tgOffset}&allowed_updates=${encodeURIComponent('["message"]')}`, { signal: AbortSignal.timeout(10_000) });
    const j: any = await r.json().catch(() => null);
    if (!r.ok || !j?.ok) { tgNext = Date.now() + 60_000; logger.warn({ status: r.status, reason: j?.description }, "Telegram polling refused"); return; }
    for (const u of j.result ?? []) {
      const m = u.message;
      const voice = m?.voice ?? m?.audio;
      if (m?.chat?.type === "private" && voice?.file_id) {
        if (await receiveVoiceNote({ channel: "telegram", from: String(m.chat.id), name: [m.from?.first_name, m.from?.last_name].filter(Boolean).join(" "), ref: `tg:${u.update_id}`, mediaId: voice.file_id, mime: voice.mime_type }) === "no_owner") return;
      } else if (m?.chat?.type === "private") {
        const body = String(m.text ?? m.caption ?? "[Attachment: open Telegram to see it]");
        const out = await recordInbound({ channel: "telegram", from: String(m.chat.id), name: [m.from?.first_name, m.from?.last_name].filter(Boolean).join(" "), body, ref: `tg:${u.update_id}`, leadId: linkedLead(body) });
        if (out === "no_owner") return; // keep the messages at Telegram until the owner has signed in once
      }
      tgOffset = u.update_id + 1;
    }
  } catch (err: any) { tgNext = Date.now() + 15_000; logger.warn({ err: String(err?.message ?? err).replaceAll(env.TELEGRAM_BOT_TOKEN, "***") }, "Telegram polling failed"); }
  finally { tgBusy = false; }
}

/** Latest messages both ways, newest first. */
export async function listMessages(userId: string, client?: string) {
  const lead = client ? await findClient(userId, client) : null;
  const [inbound, outbound] = await Promise.all([
    getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, userId), sql`${activityEntries.metadata}->>'kind' = 'client_message'`, lead ? sql`${activityEntries.metadata}->>'leadId' = ${lead.id}` : undefined)).orderBy(desc(activityEntries.createdAt)).limit(30),
    getDb().select().from(actions).where(and(eq(actions.userId, userId), inArray(actions.kind, ["message.send", "call.start", "call.ai"]), lead ? sql`${actions.data}->>'leadId' = ${lead.id}` : undefined)).orderBy(desc(actions.createdAt)).limit(30),
  ]);
  return [
    ...inbound.map((r) => { const m = r.metadata as any; return { id: r.id, direction: "in", channel: m.channel, leadId: m.leadId, client: m.client, body: r.detail, status: "received", at: r.createdAt.toISOString() }; }),
    ...outbound.map((r) => { const d = r.data as any; return { id: r.id, direction: "out", channel: d.channel ?? "call", leadId: d.leadId, client: d.client, body: d.body ?? r.title, status: r.status, at: r.createdAt.toISOString() }; }),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
}
