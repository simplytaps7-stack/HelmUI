import { createHmac, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { env } from "../config/env.js";
import { channelStatus, contactSchema, isChannelOwner, listMessages, proposeContact, receiveVoiceNote, recordInbound, recordWhatsappStatus, telegramLink } from "../lib/channels.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/errors.js";

export const channelsRouter = Router();
channelsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const owner = await isChannelOwner(req.user!.id), on = channelStatus();
    res.json({ enabled: owner, channels: owner ? on : Object.fromEntries(Object.keys(on).map((k) => [k, false])), messages: await listMessages(req.user!.id) });
  } catch (e) { next(e); }
});
channelsRouter.post("/contact", requireAuth, validateBody(contactSchema), async (req, res, next) => {
  try { res.status(201).json({ action: await proposeContact(req.user!.id, req.body) }); } catch (e) { next(e); }
});
channelsRouter.get("/telegram-link/:leadId", requireAuth, async (req, res, next) => {
  try { res.json({ url: await telegramLink(req.user!.id, String(req.params.leadId)) }); } catch (e) { next(e); }
});

// Provider webhooks: no login, so trust comes only from the provider's signature.
export const channelWebhooksRouter = Router();
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const refuse = (res: express.Response, status: number, code: string) => res.status(status).json({ error: { code, message: status === 503 ? "This channel is not configured" : "Invalid webhook signature", retryable: false } });

channelWebhooksRouter.get("/whatsapp", (req, res) => { // Meta's one-time address check
  if (!env.WHATSAPP_VERIFY_TOKEN) return refuse(res, 503, "not_configured");
  if (!same(String(req.query["hub.verify_token"] ?? ""), env.WHATSAPP_VERIFY_TOKEN)) return refuse(res, 403, "invalid_token");
  return res.type("text/plain").send(String(req.query["hub.challenge"] ?? ""));
});
channelWebhooksRouter.post("/whatsapp", express.raw({ type: "*/*", limit: "2mb" }), async (req, res, next) => {
  try {
    if (!env.WHATSAPP_APP_SECRET) return refuse(res, 503, "not_configured");
    if (!Buffer.isBuffer(req.body) || !same(String(req.get("x-hub-signature-256") ?? ""), `sha256=${createHmac("sha256", env.WHATSAPP_APP_SECRET).update(req.body).digest("hex")}`)) return refuse(res, 401, "invalid_signature");
    for (const entry of JSON.parse(req.body.toString("utf8"))?.entry ?? []) for (const { value } of entry?.changes ?? []) {
      for (const st of value?.statuses ?? []) if (st?.id) await recordWhatsappStatus(String(st.id), String(st.status), st.errors?.[0]?.title ?? "");
      for (const m of value?.messages ?? []) {
        if (!m?.id || !m.from || m.type === "reaction") continue;
        const body = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m[m.type]?.caption ?? "[Attachment: open WhatsApp to see it]";
        const from = { channel: "whatsapp" as const, from: String(m.from), name: value.contacts?.find((c: any) => c?.wa_id === m.from)?.profile?.name, ref: `wa:${m.id}` };
        if (m.type === "audio" && m.audio?.id) await receiveVoiceNote({ ...from, mediaId: String(m.audio.id), mime: String(m.audio.mime_type ?? "").split(";")[0] });
        else await recordInbound({ ...from, body });
      }
    }
    return res.json({ ok: true });
  } catch (e) { return next(e); }
});
const fromTwilio: express.RequestHandler[] = [express.urlencoded({ extended: false, limit: "64kb" }), (req, res, next) => {
  if (!env.TWILIO_AUTH_TOKEN || !env.API_PUBLIC_URL) return refuse(res, 503, "not_configured");
  const p = req.body as Record<string, string>;
  // Twilio signs the public address (with its query) followed by the sorted form fields.
  const signed = `${env.API_PUBLIC_URL.replace(/\/$/, "")}${req.originalUrl}${Object.keys(p).sort().map((k) => k + p[k]).join("")}`;
  return same(String(req.get("x-twilio-signature") ?? ""), createHmac("sha1", env.TWILIO_AUTH_TOKEN).update(signed).digest("base64")) ? next() : refuse(res, 401, "invalid_signature");
}];
// The AI call, one request per turn. The signature covers `call`, so it can only be a call Helm started.
channelWebhooksRouter.post("/voice/ai", ...fromTwilio, async (req, res, next) => {
  try { res.type("text/xml").send(await (await import("../lib/sb-ai-call.js")).aiCallTurn(req.query as Record<string, string>, req.body)); } catch (e) { next(e); }
});
channelWebhooksRouter.post("/voice/status", ...fromTwilio, async (req, res, next) => {
  try { await (await import("../lib/sb-ai-call.js")).aiCallStatus(String(req.query.call ?? ""), req.body); res.type("text/xml").send("<Response/>"); } catch (e) { next(e); }
});
channelWebhooksRouter.post("/sms", ...fromTwilio, async (req, res, next) => {
  try {
    const p = req.body as Record<string, string>;
    if (p.MessageSid && p.From) await recordInbound({ channel: "sms", from: p.From, body: p.Body || "[Attachment]", ref: `sms:${p.MessageSid}` });
    return res.type("text/xml").send("<Response/>"); // empty: Helm never replies by itself, it drafts a card
  } catch (e) { return next(e); }
});
