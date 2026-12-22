// Client channels: WhatsApp, SMS, Telegram, phone call and CRM. Every outbound step is an approval-gated action;
// inbound messages are recorded under the client and never answered automatically.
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
import { logger } from "./logger.js";

export const CHANNELS = ["whatsapp", "sms", "telegram"] as const;
export type Channel = typeof CHANNELS[number];
const LABEL = { whatsapp: "WhatsApp", sms: "SMS", telegram: "Telegram", call: "Phone call", crm: "CRM" } as const;
const MAX_BODY: Record<Channel, number> = { whatsapp: 4096, sms: 1600, telegram: 4096 };
type Lead = typeof reLeads.$inferSelect;

const twilioReady = () => Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER);
export function channelStatus() {
  return {
    whatsapp: Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID),
    sms: twilioReady(), call: twilioReady(),
    telegram: Boolean(env.TELEGRAM_BOT_TOKEN),
    crm: Boolean(env.HUBSPOT_TOKEN || env.CRM_WEBHOOK_URL),
  };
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

async function whatsappWindowOpen(userId: string, leadId: string) {
  const [row] = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, userId), gt(activityEntries.createdAt, new Date(Date.now() - 24 * 3600_000)),
    sql`${activityEntries.metadata}->>'leadId' = ${leadId}`, sql`${activityEntries.metadata}->>'channel' = 'whatsapp'`, sql`${activityEntries.metadata}->>'direction' = 'in'`)).limit(1);
  return Boolean(row);
}
/** Checked when the card is made and again right before sending. Returns why the client cannot be reached, or null. */
async function blockedReason(userId: string, lead: Lead, via: Channel | "call" | "crm") {
  if (!(await isChannelOwner(userId))) return "Client channels are off for this account. Set CHANNELS_OWNER_EMAIL to the owner's sign-in email.";
  if (!channelStatus()[via]) return `${LABEL[via]} is not connected. Add its keys to apps/api/.env.`;
  if (via === "crm") return !env.HUBSPOT_TOKEN || lead.email ? null : `HubSpot matches contacts by email, and ${lead.name} has none.`;
  if (lead.contactOptOutAt) return `${lead.name} asked not to be contacted.`;
  // shortcut: free text only. To start a WhatsApp chat outside 24h, add support for Meta-approved templates.
  if (via === "whatsapp" && !(await whatsappWindowOpen(userId, lead.id))) return `WhatsApp only allows a message within 24 hours of the client's last one. Use SMS or email until ${lead.name} writes.`;
  return null;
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
    data = { ...client, to: env.HUBSPOT_TOKEN ? "HubSpot" : new URL(env.CRM_WEBHOOK_URL!).host, name: lead.name, email: lead.email, phone: lead.phone, service: lead.interest, budget: lead.budget, stage: lead.stage };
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
  const now = new Date(); const hash = computeActionHash(userId, kind, data);
  const row = { id: newId("action"), userId, title, kind, data, status: "awaiting_review" as const, hash, account: null, result: null, error: null, expiresAt: actionExpiryDate(kind), decidedAt: null, createdAt: now, updatedAt: now };
  await getDb().transaction(async (tx) => {
    await tx.insert(actions).values(row);
    await tx.insert(actionAudits).values({ id: newId("aa"), actionId: row.id, userId, event: "created", idempotencyKey: null, requestHash: hash, detail: { kind } });
    await tx.insert(activityEntries).values({ id: newId("act"), userId, title: `Review requested: ${title}`, detail: "Action is awaiting your review.", status: "awaiting_review", actionId: row.id, taskId: null, metadata: { kind } });
  });
  return { id: row.id, status: row.status, kind, title, expiresAt: row.expiresAt.toISOString() };
}

/* ---------- Sending: only from an approved action, at most once ---------- */
const HUBSPOT_STATUS: Record<string, string> = { new: "NEW", qualified: "OPEN", follow_up: "ATTEMPTED_TO_CONTACT", viewing: "IN_PROGRESS", negotiation: "OPEN_DEAL", won: "OPEN_DEAL", lost: "UNQUALIFIED" };

function providerRequest(kind: string, d: any, actionId: string): { url: string; headers: Record<string, string>; body: string; id: (j: any) => unknown } {
  const json = { "Content-Type": "application/json" };
  if (kind === "crm.sync") {
    if (env.HUBSPOT_TOKEN) {
      const [first, ...rest] = String(d.name).trim().split(/\s+/);
      return { url: `${env.HUBSPOT_API_BASE}/crm/v3/objects/contacts/batch/upsert`, headers: { ...json, Authorization: `Bearer ${env.HUBSPOT_TOKEN}` }, id: (j) => j?.results?.[0]?.id,
        body: JSON.stringify({ inputs: [{ idProperty: "email", id: d.email, properties: { email: d.email, firstname: first, lastname: rest.join(" "), phone: d.phone, hs_lead_status: HUBSPOT_STATUS[d.stage] ?? "OPEN" } }] }) };
    }
    const { to: _to, ...client } = d; const body = JSON.stringify({ event: "client.updated", sentAt: new Date().toISOString(), client });
    return { url: env.CRM_WEBHOOK_URL!, body, id: () => actionId, headers: { ...json, "Idempotency-Key": actionId, ...(env.CRM_WEBHOOK_SECRET ? { "X-Helm-Signature": `sha256=${createHmac("sha256", env.CRM_WEBHOOK_SECRET).update(body).digest("hex")}` } : {}) } };
  }
  if (kind === "message.send" && d.channel === "whatsapp") return { url: `${env.WHATSAPP_API_BASE}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, headers: { ...json, Authorization: `Bearer ${env.WHATSAPP_TOKEN}` }, id: (j) => j?.messages?.[0]?.id,
    body: JSON.stringify({ messaging_product: "whatsapp", to: d.to.slice(1), type: "text", text: { body: d.body } }) };
  if (kind === "message.send" && d.channel === "telegram") return { url: `${env.TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, headers: json, id: (j) => j?.ok && j.result?.message_id, body: JSON.stringify({ chat_id: d.to, text: d.body }) };
  const twilio = { Authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" };
  const base = `${env.TWILIO_API_BASE}/Accounts/${env.TWILIO_ACCOUNT_SID}`, From = env.TWILIO_FROM_NUMBER!;
  return kind === "call.start"
    ? { url: `${base}/Calls.json`, headers: twilio, id: (j) => j?.sid, body: new URLSearchParams({ To: d.ring, From, Twiml: `<Response><Dial callerId="${From}"><Number>${d.to}</Number></Dial></Response>` }).toString() }
    : { url: `${base}/Messages.json`, headers: twilio, id: (j) => j?.sid, body: new URLSearchParams({ To: d.to, From, Body: d.body }).toString() };
}

export async function executeContactAction(action: { id: string; kind: string; data: Record<string, unknown> }, userId: string): Promise<ActionExecutionResult> {
  const d: any = action.data ?? {};
  const via: Channel | "call" | "crm" = action.kind === "crm.sync" ? "crm" : action.kind === "call.start" ? "call" : d.channel;
  const label = LABEL[via];
  const meta = (outcome: string, extra: Record<string, unknown> = {}) => ({ outcome, delivery: "unconfirmed", provider: via, leadId: d.leadId, ...extra });
  const failed = (why: string): ActionExecutionResult => ({ status: "failed", result: `Not sent. ${why}`, metadata: meta("failed") });
  // POST /v1/actions accepts any data for a known kind, so the payload is checked again here.
  const [lead] = await getDb().select().from(reLeads).where(and(eq(reLeads.id, String(d.leadId ?? "")), eq(reLeads.userId, userId))).limit(1);
  if (!lead || !label) return failed("The client no longer exists.");
  const reason = await blockedReason(userId, lead, via);
  if (reason) return failed(reason);
  if (via === "crm" ? !String(d.name ?? "").trim() || (env.HUBSPOT_TOKEN && !d.email) : via === "telegram" ? d.to !== lead.telegramChatId : e164(d.to) !== d.to || (via === "call" && e164(d.ring) !== d.ring)) return failed("The contact details are not valid or have changed.");
  if (action.kind === "message.send" && (typeof d.body !== "string" || !d.body.trim() || d.body.length > MAX_BODY[via as Channel])) return failed("The message is empty or too long.");

  const req = providerRequest(action.kind, d, action.id);
  const clean = (s: unknown) => String(s ?? "").replaceAll(env.TELEGRAM_BOT_TOKEN || "\u0000", "***").slice(0, 300);
  let r: Response;
  try { r = await fetch(req.url, { method: "POST", headers: req.headers, body: req.body, redirect: "manual", signal: AbortSignal.timeout(15_000) }); }
  catch (err: any) { return { status: "outcome_unknown", result: `${label}: no answer from the provider, so it may or may not have gone out. It was not sent again. ${clean(err?.message)}`, metadata: meta("outcome_unknown") }; }
  const j: any = await r.json().catch(() => ({}));
  const why = clean(j?.error?.message ?? j?.description ?? j?.message ?? j?.errors?.[0]?.message ?? "");
  if (r.status >= 500) return { status: "outcome_unknown", result: `${label}: provider error ${r.status}, so it may or may not have gone out. It was not sent again. ${why}`, metadata: meta("outcome_unknown", { httpStatus: r.status }) };
  if (!r.ok) return { status: "failed", result: `${label} refused it (${r.status}). ${why}`, metadata: meta("failed", { httpStatus: r.status }) };
  const id = req.id(j);
  if (!id) return { status: "outcome_unknown", result: `${label} answered without a confirmation number, so the outcome is unknown. ${why}`, metadata: meta("outcome_unknown", { httpStatus: r.status }) };
  await getDb().update(reLeads).set({ lastActivityAt: new Date() }).where(eq(reLeads.id, lead.id));
  const done = via === "crm" ? `CRM updated for ${lead.name}.` : via === "call" ? `Calling your phone, then connecting ${lead.name}.` : `${label} message accepted for ${lead.name}. Delivery is not confirmed.`;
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
  return getDb().transaction(async (tx) => {
    const mine = eq(reLeads.userId, userId);
    const [known] = await tx.select().from(reLeads).where(and(mine, m.leadId ? eq(reLeads.id, m.leadId) : channel === "telegram" ? eq(reLeads.telegramChatId, m.from) : sql`regexp_replace(regexp_replace(${reLeads.phone}, '[^0-9]', '', 'g'), '^00', '') = ${phone.slice(1)}`)).orderBy(desc(reLeads.lastActivityAt)).limit(1);
    const lead = { id: known?.id ?? `lead_${hash(`${userId}:${channel}:${m.from}`)}`, name: known?.name ?? (text(m.name, 200) || phone || "Telegram client") };
    const [entry] = await tx.insert(activityEntries).values({ id: `act_${hash(m.ref)}`, userId, title: `${LABEL[channel]} from ${lead.name}`.slice(0, 300), detail: body, status: "info", taskId: null, actionId: null, metadata: { kind: "client_message", leadId: lead.id, client: lead.name, channel, direction: "in" } }).onConflictDoNothing().returning({ id: activityEntries.id });
    if (!entry) return "duplicate";
    const word = body.toLowerCase().replace(/^\//, "").replace(/[.!]$/, "");
    const optOut = /^(stop|stopall|unsubscribe|opt ?out)$/.test(word) ? new Date() : /^(start|unstop)\b/.test(word) ? null : undefined;
    const set = { lastActivityAt: new Date(), ...(optOut !== undefined ? { contactOptOutAt: optOut } : {}), ...(channel === "telegram" ? { telegramChatId: m.from } : {}) };
    await tx.insert(reLeads).values({ id: lead.id, userId, name: lead.name, phone, source: channel, ...set }).onConflictDoUpdate({ target: reLeads.id, set });
    await tx.insert(notifications).values({ id: `ntf_${hash(m.ref)}`, userId, title: optOut ? `${lead.name} asked not to be contacted` : `${LABEL[channel]} from ${lead.name}`.slice(0, 300), body: body.slice(0, 500) }).onConflictDoNothing();
    return "recorded";
  });
}

/** WhatsApp reports refused messages later, after it first accepted them. */
export async function recordWhatsappFailure(providerMessageId: string, why: string) {
  const [a] = await getDb().select({ id: actionAudits.actionId, userId: actionAudits.userId }).from(actionAudits).where(and(eq(actionAudits.event, "succeeded"), sql`${actionAudits.detail}->>'providerMessageId' = ${providerMessageId}`)).limit(1);
  if (!a) return;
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
      if (m?.chat?.type === "private") {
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
    getDb().select().from(actions).where(and(eq(actions.userId, userId), inArray(actions.kind, ["message.send", "call.start"]), lead ? sql`${actions.data}->>'leadId' = ${lead.id}` : undefined)).orderBy(desc(actions.createdAt)).limit(30),
  ]);
  return [
    ...inbound.map((r) => { const m = r.metadata as any; return { id: r.id, direction: "in", channel: m.channel, leadId: m.leadId, client: m.client, body: r.detail, status: "received", at: r.createdAt.toISOString() }; }),
    ...outbound.map((r) => { const d = r.data as any; return { id: r.id, direction: "out", channel: d.channel ?? "call", leadId: d.leadId, client: d.client, body: d.body ?? r.title, status: r.status, at: r.createdAt.toISOString() }; }),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
}
