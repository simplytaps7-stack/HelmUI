import { createHmac, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { env } from "../config/env.js";
import { aiCallLinkOk, aiCallStatus, aiCallTurn, fetchAudio, handleTelegramUpdate, recordInbound, recordVoiceNote, twilioConfigured, recordWhatsappStatus } from "../lib/re-lead-tools.js";
import { companionInbound } from "../lib/companion-alerts.js";

// M8: WhatsApp Cloud API webhook (Meta). Unauthenticated by design; trust comes from the app-secret signature on every POST.
export const reWebhooksRouter = Router();

reWebhooksRouter.get("/whatsapp", (req, res) => { // Meta subscription handshake
  if (!env.WHATSAPP_VERIFY_TOKEN) return res.status(503).json({ error: { code: "not_configured", message: "WhatsApp webhook is not configured" } });
  if (req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === env.WHATSAPP_VERIFY_TOKEN) return res.type("text/plain").send(String(req.query["hub.challenge"] ?? ""));
  res.sendStatus(403);
});

export function validSignature(raw: Buffer | undefined, header: string | undefined, secret: string) {
  if (!raw || !header?.startsWith("sha256=")) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex")), got = Buffer.from(header.slice(7));
  return want.length === got.length && timingSafeEqual(want, got);
}

reWebhooksRouter.post("/whatsapp", async (req: any, res, next) => {
  try {
    if (!env.WHATSAPP_APP_SECRET) return res.status(503).json({ error: { code: "not_configured", message: "WhatsApp webhook is not configured" } });
    if (!validSignature(req.rawBody, req.get("x-hub-signature-256"), env.WHATSAPP_APP_SECRET)) return res.status(401).json({ error: { code: "invalid_signature", message: "Invalid webhook signature" } });
    const results: unknown[] = [];
    for (const entry of req.body?.entry ?? []) for (const ch of entry?.changes ?? []) for (const st of ch?.value?.statuses ?? [])
      if (typeof st?.id === "string" && typeof st?.status === "string") results.push(await recordWhatsappStatus(st.id, st.status, st.errors?.[0]?.title ?? st.errors?.[0]?.message));
    for (const entry of req.body?.entry ?? []) for (const ch of entry?.changes ?? []) for (const m of ch?.value?.messages ?? []) {
      if (m?.type === "audio" && m.audio?.id && typeof m.from === "string" && m.id) { // voice note: media id -> signed URL -> bytes (both calls need the token)
        const auth = { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` };
        results.push(...(await recordVoiceNote("whatsapp", m.from, `wa:${m.id}`, async () => {
          const meta: any = await (await fetch(`${env.WHATSAPP_API_BASE}/${encodeURIComponent(m.audio.id)}`, { headers: auth, signal: AbortSignal.timeout(15_000) })).json();
          const bytes = typeof meta?.url === "string" ? await fetchAudio(meta.url, auth) : null;
          return bytes ? { bytes, name: "voice.ogg", mime: String(m.audio.mime_type || "audio/ogg").split(";")[0] } : null;
        })));
        continue;
      }
      // shortcut: text, button replies and voice notes only; images/location are ignored until a human-handoff inbox exists.
      const text = m?.text?.body ?? m?.button?.text ?? m?.interactive?.button_reply?.title;
      if (typeof m?.from === "string" && typeof text === "string" && m?.id) { results.push(...(await recordInbound("whatsapp", m.from, text, `wa:${m.id}`))); const o = await companionInbound("whatsapp", m.from, text, `wa:${m.id}`); if (o) results.push(o as any); }
    }
    res.json({ ok: true, results }); // 200 even for unknown senders so Meta does not retry forever
  } catch (e) { next(e); }
});

// M21: Telegram Bot API webhook (setWebhook with secret_token). Trust comes from the secret header Telegram echoes on every update.
reWebhooksRouter.post("/telegram", async (req: any, res, next) => {
  try {
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) return res.status(503).json({ error: { code: "not_configured", message: "Telegram webhook is not configured" } });
    const got = Buffer.from(String(req.get("x-telegram-bot-api-secret-token") ?? "")), want = Buffer.from(env.TELEGRAM_WEBHOOK_SECRET);
    if (got.length !== want.length || !timingSafeEqual(got, want)) return res.status(401).json({ error: { code: "invalid_secret", message: "Invalid webhook secret" } });
    res.json({ ok: true, results: await handleTelegramUpdate(req.body) }); // 200 for ignored updates so Telegram does not retry
  } catch (e) { next(e); }
});

// Twilio signs the full public URL (path + query) followed by the sorted POST params: base64 HMAC-SHA1 with the auth token.
function twilioParams(req: any): Record<string, string> | null {
  const url = `${(env.API_PUBLIC_URL?.trim() || `http://localhost:${env.PORT}`).replace(/\/$/, "")}${req.originalUrl}`;
  const params = req.body && typeof req.body === "object" ? req.body as Record<string, string> : {};
  const want = Buffer.from(createHmac("sha1", env.TWILIO_AUTH_TOKEN!).update(url + Object.keys(params).sort().map((k) => k + params[k]).join("")).digest("base64"));
  const got = Buffer.from(String(req.get("x-twilio-signature") ?? ""));
  return want.length === got.length && timingSafeEqual(want, got) ? params : null;
}
// M24: AI qualification call webhooks. Two locks: Twilio's signature and our per-lead link signature.
for (const path of ["ai", "status"] as const) reWebhooksRouter.post(`/voice/${path}`, express.urlencoded({ extended: false, limit: "64kb" }), async (req: any, res, next) => {
  try {
    if (!twilioConfigured()) return res.status(503).json({ error: { code: "not_configured", message: "Voice webhook is not configured" } });
    const params = twilioParams(req), q = req.query as Record<string, string>;
    if (!params || typeof q.lead !== "string" || !aiCallLinkOk(q.lead, String(q.a ?? ""), String(q.t ?? ""))) return res.status(401).json({ error: { code: "invalid_signature", message: "Invalid webhook signature" } });
    if (path === "status") { await aiCallStatus(q as any, params); return res.type("text/xml").send("<Response/>"); }
    res.type("text/xml").send(await aiCallTurn(q as any, params));
  } catch (e) { next(e); }
});

// M22: Twilio inbound SMS (form-encoded). Trust: X-Twilio-Signature = base64 HMAC-SHA1(auth token, public URL + sorted params).
reWebhooksRouter.post("/sms", express.urlencoded({ extended: false, limit: "64kb" }), async (req: any, res, next) => {
  try {
    if (!twilioConfigured()) return res.status(503).json({ error: { code: "not_configured", message: "SMS webhook is not configured" } });
    const params = twilioParams(req); if (!params) return res.status(401).json({ error: { code: "invalid_signature", message: "Invalid webhook signature" } });
    if (params.From && typeof params.Body === "string" && params.MessageSid) { await recordInbound("sms", params.From, params.Body, `sms:${params.MessageSid}`); await companionInbound("sms", params.From, params.Body, `sms:${params.MessageSid}`); }
    res.type("text/xml").send("<Response/>"); // replies go out through the REST API with guardrails, not TwiML
  } catch (e) { next(e); }
});
