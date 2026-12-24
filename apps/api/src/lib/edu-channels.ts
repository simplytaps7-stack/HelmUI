import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, gte, lt, or, sql } from "drizzle-orm";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { actionAudits, actions, activityEntries, eduIntegrations, eduStudents } from "../db/schema.js";
import type { ActionExecutionResult } from "./executors.js";
import { actorFor, DAY, logEdu, notifyEdu, type EduStudent } from "./edu-core.js";
import { newId } from "./ids.js";
import { logger } from "./logger.js";

// WhatsApp, Telegram, SMS and voice calls. Messages leave only through executeMessageSend, after a person approved the action.
// An incoming message is logged and shown to the teacher; it may get a reply DRAFT, never an automatic reply.
export const CHANNELS = ["email", "whatsapp", "telegram", "sms", "call"] as const;
export type Channel = (typeof CHANNELS)[number];
export type Audience = "student" | "guardian";
type Sent = { status: "succeeded" | "failed" | "outcome_unknown"; result: string; providerId?: string };
const set = (...v: (string | undefined)[]) => v.every((x) => Boolean(x?.trim()));
export const channelReady = (c: Channel) => c === "email" || (c === "whatsapp" ? set(env.WHATSAPP_TOKEN, env.WHATSAPP_PHONE_NUMBER_ID) : c === "telegram" ? set(env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_BOT_USERNAME) : set(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN, env.TWILIO_FROM_NUMBER));
export const publicBase = () => (env.API_PUBLIC_URL?.trim() || `http://localhost:${env.PORT}`).replace(/\/$/, "");
export async function integrationsFor(userId: string) {
  const [r] = await getDb().select().from(eduIntegrations).where(eq(eduIntegrations.userId, userId)).limit(1);
  return r ?? { userId, syncUrl: "", syncSecret: "", crmProvider: "", whatsappTemplate: null, campusAreas: [], updatedAt: new Date(0) };
}
export function sameSecret(got: string, want: string) { const a = Buffer.from(got), b = Buffer.from(want); return a.length === b.length && timingSafeEqual(a, b); }

// ---------- addresses ----------
/** "+44 7700 900123" -> "447700900123". Numbers without a country code are refused: they could reach a stranger in another country. */
const digits = (phone: string) => { const p = phone.trim(); const d = p.replace(/\D/g, ""); return p.startsWith("+") && d.length >= 7 && d.length <= 15 ? d : ""; };
export function addressOf(s: EduStudent, channel: Channel, audience: Audience) {
  const g = audience === "guardian";
  if (channel === "email") return g ? s.guardianEmail : s.email;
  if (channel === "telegram") return g ? s.guardianTelegramChatId : s.telegramChatId;
  return digits(g ? s.guardianPhone : s.phone);
}
export const noAddress = (c: Channel, a: Audience) => (c === "email" ? `no ${a} email` : c === "telegram" ? `the ${a} has not opened the Telegram link` : `no ${a} phone number with a country code (+...)`);
/** WhatsApp allows free text only within 24 hours of the person's last message; otherwise an approved template is needed. */
export async function whatsappWindowOpen(s: EduStudent, audience: Audience) {
  const [r] = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, s.userId), gte(activityEntries.createdAt, new Date(Date.now() - DAY)), sql`${activityEntries.metadata}->>'inboundRef' is not null`,
    sql`${activityEntries.metadata}->>'channel' = 'whatsapp'`, sql`${activityEntries.metadata}->>'studentId' = ${s.id}`, sql`${activityEntries.metadata}->>'audience' = ${audience}`)).limit(1);
  return !!r;
}

// ---------- providers. A request that may have arrived is "outcome_unknown" and is never sent again. ----------
const hide = (t: string) => [env.WHATSAPP_TOKEN, env.TELEGRAM_BOT_TOKEN, env.TWILIO_AUTH_TOKEN].filter(Boolean).reduce<string>((s, k) => s.replaceAll(k!, "***"), t);
async function post(label: string, url: string, init: RequestInit, idOf: (j: any) => string | undefined, errOf: (j: any) => string | undefined): Promise<Sent> {
  let r: Response;
  try { r = await fetch(url, { method: "POST", signal: AbortSignal.timeout(15_000), ...init }); }
  catch (e: any) { return { status: "outcome_unknown", result: hide(`${label}: no answer (${e?.message || e})`) }; }
  const j: any = await r.json().catch(() => ({})); const providerId = r.ok ? idOf(j) : undefined;
  if (providerId) return { status: "succeeded", result: `${label} accepted it`, providerId };
  return { status: r.ok || r.status >= 500 ? "outcome_unknown" : "failed", result: hide(`${label} ${r.status}: ${errOf(j) || "rejected"}`.slice(0, 300)) };
}
const json = (body: unknown, headers: Record<string, string> = {}) => ({ headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const sendWhatsapp = (to: string, body: string, template: { name: string; language: string } | null) => post("WhatsApp", `${env.WHATSAPP_API_BASE}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, json({ messaging_product: "whatsapp", to,
  ...(template ? { type: "template", template: { name: template.name, language: { code: template.language }, components: [{ type: "body", parameters: [{ type: "text", text: body.replace(/\s+/g, " ").slice(0, 1000) }] }] } } : { type: "text", text: { body: body.slice(0, 4096) } }) },
  { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` }), (j) => j?.messages?.[0]?.id, (j) => j?.error?.message);
export const sendTelegram = (chatId: string, body: string) => post("Telegram", `${env.TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, json({ chat_id: chatId, text: body.slice(0, 4096) }), (j) => (j?.result?.message_id ? `${chatId}:${j.result.message_id}` : undefined), (j) => j?.description);
const twilio = (path: "Messages" | "Calls", params: Record<string, string>) => post(path === "Calls" ? "Phone call" : "SMS", `${env.TWILIO_API_BASE}/Accounts/${env.TWILIO_ACCOUNT_SID}/${path}.json`, {
  headers: { Authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
  // Twilio calls back only on a public address.
  body: new URLSearchParams({ From: env.TWILIO_FROM_NUMBER!, ...params, ...(env.API_PUBLIC_URL ? { StatusCallback: `${publicBase()}/v1/webhooks/edu/twilio/status` } : {}) }).toString() }, (j) => j?.sid, (j) => j?.message);
const xml = (t: string) => t.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const linkSig = (v: string) => createHmac("sha256", `edu-link:${env.SESSION_SECRET}`).update(v).digest("hex").slice(0, 12);
export const voiceLinkOk = (s: string, a: string, t: string) => sameSecret(t, linkSig(`voice:${s}:${a}`));
export function callScript(teacher: string, body: string, studentId: string, audience: Audience) {
  const action = `${publicBase()}/v1/webhooks/edu/voice?s=${studentId}&a=${audience}&t=${linkSig(`voice:${studentId}:${audience}`)}`;
  return `<Response><Say>${xml(`Hello. This is an automated call for ${teacher}. ${body.slice(0, 2500)}`)}</Say><Gather input="speech" speechTimeout="auto" action="${xml(action)}"><Say>You can leave a short reply now, or say stop to get no more messages.</Say></Gather><Say>Thank you. Goodbye.</Say></Response>`;
}

/** Runs one approved message.send action. Opt-outs are checked again here: someone may have said STOP after the message was drafted. */
export async function executeMessageSend(action: { id: string; data: Record<string, unknown> }, userId: string): Promise<ActionExecutionResult> {
  const d = action.data as { channel: Channel; audience: Audience; body: string; recipientIds: { studentId: string; address: string }[] };
  const meta = (outcome: string, extra = {}) => ({ outcome, delivery: "unconfirmed", provider: d.channel, tool: "message.send", ...extra });
  if (d.channel === "email" || !CHANNELS.includes(d.channel) || !Array.isArray(d.recipientIds)) return { status: "failed", result: "This message has no valid channel or recipients.", metadata: meta("failed") };
  if (!channelReady(d.channel)) return { status: "failed", result: `Nothing was sent: ${d.channel} is not set up on the server.`, metadata: meta("failed", { errorCode: "not_configured" }) };
  const claimed = await getDb().insert(actionAudits).values({ id: `aa_${action.id}_attempt`, actionId: action.id, userId, event: "execution.attempt_started", idempotencyKey: `action:${action.id}:attempt_started`, requestHash: null, detail: {} } as any).onConflictDoNothing().returning({ id: actionAudits.id });
  if (!claimed.length) return { status: "outcome_unknown", result: "This message was already being sent; it was not sent again.", metadata: meta("outcome_unknown", { duplicatePrevented: true }) };
  const teacher = (await actorFor(userId)).name || "your teacher"; const { whatsappTemplate } = await integrationsFor(userId);
  const out: (Sent & { name: string })[] = [];
  for (const r of d.recipientIds) {
    const [s] = await getDb().select().from(eduStudents).where(and(eq(eduStudents.id, r.studentId), eq(eduStudents.userId, userId))).limit(1);
    const stop = !s ? "no longer on your list" : s.contactConsent === "opted_out" ? "opted out" : addressOf(s, d.channel, d.audience) !== r.address ? "contact details changed after you approved" : null;
    if (stop) { out.push({ status: "failed", result: stop, name: s?.name ?? r.studentId }); continue; }
    let sent: Sent;
    if (d.channel === "whatsapp") { const open = await whatsappWindowOpen(s, d.audience); sent = open || whatsappTemplate ? await sendWhatsapp(r.address, d.body, open ? null : whatsappTemplate) : { status: "failed", result: "WhatsApp's 24-hour window closed and no template is set" }; }
    else if (d.channel === "telegram") sent = await sendTelegram(r.address, d.body);
    else if (d.channel === "sms") sent = await twilio("Messages", { To: `+${r.address}`, Body: d.body.slice(0, 1600) });
    else sent = await twilio("Calls", { To: `+${r.address}`, Twiml: callScript(teacher, d.body, s.id, d.audience) });
    out.push({ ...sent, name: s.name });
    await logEdu(userId, `${d.channel === "call" ? "Call" : "Message"} to ${s.name}: ${sent.status === "succeeded" ? "accepted" : sent.status === "failed" ? "failed" : "outcome unknown"}`, sent.result, { actionId: action.id, studentId: s.id, channel: d.channel, audience: d.audience, providerMessageId: sent.providerId ?? null }, sent.status === "succeeded" ? "done" : "attention");
  }
  const of = (st: Sent["status"]) => out.filter((o) => o.status === st); const good = of("succeeded"), unknown = of("outcome_unknown");
  const status = unknown.length ? "outcome_unknown" : good.length ? "succeeded" : "failed";
  const rest = out.filter((o) => o.status !== "succeeded").map((o) => `${o.name}: ${o.result}`).join("; ");
  return { status, result: `${d.channel}: ${good.length} of ${out.length} accepted (delivery not confirmed).${rest ? ` Not accepted: ${rest}` : ""}`.slice(0, 2000), metadata: meta(status === "succeeded" ? "accepted_by_provider" : status, { providerMessageId: good[0]?.providerId ?? null, accepted: good.length, total: out.length }) };
}
/** The API stopped while sending: nobody knows what went out, so the action is closed as unknown instead of staying "executing". */
export async function closeStaleSends(olderThanMs = 10 * 60_000) {
  const result = "Sending was interrupted. Some messages may have been sent; nothing was sent again. Check with the recipients.";
  const rows = await getDb().update(actions).set({ status: "outcome_unknown", result, updatedAt: new Date() }).where(and(eq(actions.kind, "message.send"), eq(actions.status, "executing"), lt(actions.updatedAt, new Date(Date.now() - olderThanMs)))).returning();
  for (const a of rows) { const d = a.data as any; if (d.workflowRunId && d.workflowStepId) await (await import("./workflow-runs.js")).resumeWorkflowRunAfterApproval({ userId: a.userId, runId: d.workflowRunId, stepId: d.workflowStepId, approved: false, actionId: a.id, reason: result }); }
  return rows.length;
}

// ---------- incoming ----------
async function senders(channel: Channel, from: string): Promise<{ s: EduStudent; audience: Audience }[]> {
  const d = from.replace(/\D/g, ""); if (channel === "telegram" ? !from : d.length < 7) return [];
  const phone = (c: any) => sql`(${c} like '+%' and regexp_replace(${c}, '[^0-9]', '', 'g') = ${d})`;
  const rows = await getDb().select().from(eduStudents).where(channel === "telegram" ? or(eq(eduStudents.telegramChatId, from), eq(eduStudents.guardianTelegramChatId, from)) : or(phone(eduStudents.phone), phone(eduStudents.guardianPhone))).limit(50);
  return rows.filter((s) => s.status !== "inactive").map((s) => ({ s, audience: addressOf(s, channel, "guardian") === (channel === "telegram" ? from : d) ? "guardian" as const : "student" as const }));
}
const STOP = /^\s*(stop|unsubscribe|opt[ -]?out|stop (?:all|messages?|calling|texting))\s*[.!]*\s*$/i;
/** One incoming message. Handled once per provider message, even when the provider repeats the webhook. */
export async function recordInbound(channel: Channel, from: string, text: string, ref: string, voice?: "transcribed" | "untranscribed") {
  const out: { studentId: string; outcome: string }[] = [];
  for (const { s, audience } of await senders(channel, from)) {
    const who = audience === "guardian" ? `${s.guardianName || "Guardian"} (${s.name})` : s.name; const stop = STOP.test(text);
    const detail = voice === "untranscribed" ? "Voice note. It could not be turned into text; listen to it in the app it was sent with." : `${voice ? "Voice note: " : ""}${text}`.slice(0, 2000);
    const fresh = await getDb().transaction(async (tx) => { // log and opt-out together: a retry can never skip the opt-out
      const [row] = await tx.insert(activityEntries).values({ id: newId("act"), userId: s.userId, title: `${stop ? "Opted out" : "Message"} on ${channel}: ${who}`.slice(0, 300), detail, status: stop ? "blocked" : "attention", taskId: null, actionId: null, metadata: { kind: "edu", inboundRef: ref, channel, studentId: s.id, audience, ...(voice ? { voice } : {}) } } as any).onConflictDoNothing().returning({ id: activityEntries.id });
      if (row && stop) await tx.update(eduStudents).set({ contactConsent: "opted_out", updatedAt: new Date() }).where(eq(eduStudents.id, s.id));
      return !!row;
    });
    if (!fresh) { out.push({ studentId: s.id, outcome: "duplicate" }); continue; }
    await notifyEdu(s.userId, stop ? `${who} asked for no more messages` : `${who} wrote on ${channel}`, stop ? "Messages to this student and guardian are now blocked." : detail.slice(0, 500), { studentId: s.id, channel });
    const drafted = !stop && voice !== "untranscribed" && text.trim() ? await (await import("./edu-student-tools.js")).draftReply(s, audience, channel, text).catch((e) => { logger.warn({ err: String(e?.message ?? e).slice(0, 200) }, "reply draft skipped"); return false; }) : false;
    out.push({ studentId: s.id, outcome: stop ? "opted_out" : voice === "untranscribed" ? "voice_untranscribed" : drafted ? "reply_drafted" : "logged" });
  }
  return out;
}
/** Delivery news from WhatsApp or Twilio for a message sent earlier. Only failures need a person. */
export async function recordDelivery(providerId: string, status: string, error?: string) {
  const [a] = await getDb().select().from(activityEntries).where(sql`${activityEntries.metadata}->>'providerMessageId' = ${providerId}`).limit(1);
  if (!a) return "unknown_message";
  if (!/^(failed|undelivered|busy|no-answer|canceled)$/.test(status)) return "noted";
  const m = a.metadata as any;
  if (await notifyEdu(a.userId, `Not delivered on ${m.channel}`, `${a.title}. ${error || status}`.slice(0, 500), { studentId: m.studentId, channel: m.channel }, `ntf_edu_dlv_${a.id}`.slice(0, 64))) await logEdu(a.userId, `Not delivered on ${m.channel}`, error || status, { studentId: m.studentId, channel: m.channel }, "attention");
  return "failed";
}

// ---------- voice notes ----------
const MAX_AUDIO = 10 * 1024 * 1024;
async function fetchAudio(url: string, headers: Record<string, string> = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (!r?.ok || Number(r.headers.get("content-length") || 0) > MAX_AUDIO) return null;
  const b = await r.arrayBuffer(); return b.byteLength && b.byteLength <= MAX_AUDIO ? b : null;
}
async function transcribe(bytes: ArrayBuffer, name: string, mime: string): Promise<string | null> {
  const fd = new FormData(); fd.append("file", new Blob([bytes], { type: mime }), name); fd.append("model", env.STT_MODEL);
  const r = await fetch(`${env.STT_BASE_URL.replace(/\/$/, "")}/audio/transcriptions`, { method: "POST", headers: { Authorization: `Bearer ${env.STT_API_KEY}` }, body: fd, signal: AbortSignal.timeout(60_000) }).catch(() => null);
  const j: any = await r?.json().catch(() => null); return r?.ok && typeof j?.text === "string" && j.text.trim() ? j.text.trim().slice(0, 4000) : null;
}
async function recordVoiceNote(channel: Channel, from: string, ref: string, load: () => Promise<{ bytes: ArrayBuffer | null; name: string; mime: string }>) {
  const known = await senders(channel, from); if (!known.length) return []; // strangers never cost a download
  const [seen] = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, known[0].s.userId), sql`${activityEntries.metadata}->>'inboundRef' = ${ref}`)).limit(1);
  const a = !seen && env.STT_API_KEY ? await load().catch(() => null) : null; const text = a?.bytes ? await transcribe(a.bytes, a.name, a.mime) : null;
  return recordInbound(channel, from, text ?? "", ref, text ? "transcribed" : "untranscribed");
}

// ---------- WhatsApp ----------
export async function handleWhatsapp(body: any) {
  const out: unknown[] = [];
  for (const entry of body?.entry ?? []) for (const ch of entry?.changes ?? []) {
    for (const st of ch?.value?.statuses ?? []) if (typeof st?.id === "string" && typeof st?.status === "string") out.push({ delivery: await recordDelivery(st.id, st.status, st.errors?.[0]?.title ?? st.errors?.[0]?.message) });
    for (const m of ch?.value?.messages ?? []) {
      if (typeof m?.from !== "string" || !m.id) continue;
      if (m.type === "audio" && m.audio?.id) {
        const auth = { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` };
        out.push(...await recordVoiceNote("whatsapp", m.from, `wa:${m.id}`, async () => { const f: any = await (await fetch(`${env.WHATSAPP_API_BASE}/${encodeURIComponent(m.audio.id)}`, { headers: auth, signal: AbortSignal.timeout(15_000) })).json(); return { bytes: typeof f?.url === "string" ? await fetchAudio(f.url, auth) : null, name: "voice.ogg", mime: String(m.audio.mime_type || "audio/ogg").split(";")[0] }; }));
      } else { // shortcut: text, buttons and voice notes only; pictures and files are ignored until teachers ask for them.
        const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title; if (typeof text === "string") out.push(...await recordInbound("whatsapp", m.from, text, `wa:${m.id}`));
      }
    }
  }
  return out;
}

// ---------- Telegram. Bots can only write to people who pressed Start, so each person gets a signed link. ----------
export const telegramLink = (studentId: string, audience: Audience) => { const v = `${audience === "guardian" ? "g" : "s"}${studentId}`; return `https://t.me/${env.TELEGRAM_BOT_USERNAME!.replace(/^@/, "")}?start=${v}_${linkSig(`tg:${v}`)}`; };
export async function handleTelegram(u: any): Promise<{ studentId?: string; outcome: string }[]> {
  const m = u?.message; if (m?.chat?.type !== "private" || typeof u.update_id !== "number") return [{ outcome: "ignored" }];
  const chat = String(m.chat.id), ref = `tg:${u.update_id}`, audio = m.voice ?? m.audio; let out: { studentId?: string; outcome: string }[];
  const start = typeof m.text === "string" ? /^\/start(?:\s+(\S+))?$/.exec(m.text.trim()) : null;
  if (start) {
    const p = /^([sg])(\w{1,48})_([0-9a-f]{12})$/.exec(start[1] ?? "");
    if (p && sameSecret(p[3], linkSig(`tg:${p[1]}${p[2]}`))) {
      const col = p[1] === "g" ? "guardianTelegramChatId" as const : "telegramChatId" as const;
      // The first chat to use the link keeps it; a forwarded link cannot take over someone else's messages.
      const [s] = await getDb().update(eduStudents).set({ [col]: chat, updatedAt: new Date() }).where(and(eq(eduStudents.id, p[2]), or(eq(eduStudents[col], ""), eq(eduStudents[col], chat)))).returning();
      if (s) { await logEdu(s.userId, `Telegram connected: ${s.name}`, p[1] === "g" ? "guardian" : "student", { studentId: s.id, channel: "telegram" }, "done"); await sendTelegram(chat, `You are connected to ${(await actorFor(s.userId)).name || "the teacher"}. Write here to send a message. Send STOP to get no more messages.`); return [{ studentId: s.id, outcome: "connected" }]; }
    }
    await sendTelegram(chat, "This link is not valid or is already in use. Please ask the teacher for a new one."); return [{ outcome: "bad_link" }];
  }
  if (audio?.file_id) out = await recordVoiceNote("telegram", chat, ref, async () => { const base = env.TELEGRAM_API_BASE, tok = env.TELEGRAM_BOT_TOKEN; const f: any = await (await fetch(`${base}/bot${tok}/getFile?file_id=${encodeURIComponent(audio.file_id)}`, { signal: AbortSignal.timeout(15_000) })).json(); const path = f?.ok ? String(f.result?.file_path ?? "") : ""; return { bytes: path ? await fetchAudio(`${base}/file/bot${tok}/${path}`) : null, name: path.split("/").pop() || "voice.ogg", mime: audio.mime_type || "audio/ogg" }; });
  else if (typeof m.text === "string") out = await recordInbound("telegram", chat, m.text.trim().replace(/^\/stop\b/i, "STOP"), ref);
  else return [{ outcome: "ignored" }];
  if (!out.length) { await sendTelegram(chat, "Please open the Telegram link your teacher gave you first."); return [{ outcome: "unknown_chat" }]; }
  return out;
}
let tgOffset = 0, tgLast = 0;
/** Worker tick. Updates are confirmed only by the next call, so one that failed half-way is read again and de-duplicated by its id. */
export async function pollTelegram() {
  if (env.TELEGRAM_POLL !== "true" || !channelReady("telegram") || Date.now() - tgLast < 3000) return 0;
  tgLast = Date.now();
  const r = await fetch(`${env.TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/getUpdates?timeout=0&offset=${tgOffset}`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const j: any = await r?.json().catch(() => null); if (!j?.ok) return 0;
  for (const u of j.result ?? []) { await handleTelegram(u); tgOffset = Math.max(tgOffset, Number(u.update_id) + 1); }
  return (j.result ?? []).length;
}

