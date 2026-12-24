import { createHmac } from "node:crypto";
import express, { Router, type RequestHandler } from "express";
import { env } from "../config/env.js";
import { channelReady, handleTelegram, handleWhatsapp, publicBase, recordDelivery, recordInbound, sameSecret, voiceLinkOk } from "../lib/edu-channels.js";
import { importFromSchoolSystem } from "../lib/edu-crm-sync.js";
import { bad } from "../lib/edu-core.js";

// /v1/webhooks/edu: called by providers, so there is no session. Every POST proves itself with the provider's signature or secret.
export const eduWebhooksRouter = Router();
const h = (fn: (req: any, res: any) => Promise<unknown>): RequestHandler => (req, res, next) => { fn(req, res).then((b) => { if (!res.headersSent) res.json(b); }).catch(next); };
const off = (name: string) => bad("not_configured", `${name} is not set up on the server.`, 503);
const denied = () => bad("invalid_signature", "Invalid webhook signature", 401);

eduWebhooksRouter.get("/whatsapp", (req, res, next) => { // Meta's subscription check
  if (!env.WHATSAPP_VERIFY_TOKEN) return next(off("WhatsApp"));
  if (req.query["hub.mode"] !== "subscribe" || !sameSecret(String(req.query["hub.verify_token"] ?? ""), env.WHATSAPP_VERIFY_TOKEN)) return res.sendStatus(403);
  res.type("text/plain").send(String(req.query["hub.challenge"] ?? ""));
});
eduWebhooksRouter.post("/whatsapp", h(async (req) => {
  if (!env.WHATSAPP_APP_SECRET) throw off("WhatsApp");
  if (!req.rawBody || !sameSecret(String(req.get("x-hub-signature-256") ?? ""), `sha256=${createHmac("sha256", env.WHATSAPP_APP_SECRET).update(req.rawBody).digest("hex")}`)) throw denied();
  return { ok: true, results: await handleWhatsapp(req.body) }; // unknown senders also get 200, or Meta retries for days
}));
eduWebhooksRouter.post("/telegram", h(async (req) => {
  if (!channelReady("telegram") || !env.TELEGRAM_WEBHOOK_SECRET) throw off("Telegram");
  if (!sameSecret(String(req.get("x-telegram-bot-api-secret-token") ?? ""), env.TELEGRAM_WEBHOOK_SECRET)) throw denied();
  return { ok: true, results: await handleTelegram(req.body) };
}));

const form = express.urlencoded({ extended: false, limit: "64kb" });
/** Twilio signs the full public URL plus the sorted form fields. */
function twilioForm(req: any): Record<string, string> {
  if (!channelReady("sms")) throw off("SMS and calls");
  const p = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, string>;
  const want = createHmac("sha1", env.TWILIO_AUTH_TOKEN!).update(`${publicBase()}${req.originalUrl}${Object.keys(p).sort().map((k) => k + p[k]).join("")}`).digest("base64");
  if (!sameSecret(String(req.get("x-twilio-signature") ?? ""), want)) throw denied();
  return p;
}
const twiml = (res: any, say = "") => { res.type("text/xml").send(`<Response>${say ? `<Say>${say}</Say>` : ""}</Response>`); };
eduWebhooksRouter.post("/twilio/sms", form, h(async (req, res) => { const p = twilioForm(req); if (p.From && p.MessageSid && typeof p.Body === "string") await recordInbound("sms", p.From, p.Body, `sms:${p.MessageSid}`); twiml(res); }));
eduWebhooksRouter.post("/twilio/status", form, h(async (req, res) => { const p = twilioForm(req); const sid = p.MessageSid || p.CallSid; if (sid) await recordDelivery(sid, String(p.MessageStatus || p.CallStatus || ""), p.ErrorCode ? `Twilio error ${p.ErrorCode}` : undefined); twiml(res); }));
eduWebhooksRouter.post("/voice", form, h(async (req, res) => { // what the person said at the end of an approved call
  const p = twilioForm(req); if (!voiceLinkOk(String(req.query.s ?? ""), String(req.query.a ?? ""), String(req.query.t ?? ""))) throw denied();
  if (p.SpeechResult && p.CallSid && p.To) await recordInbound("call", p.To, p.SpeechResult, `call:${p.CallSid}`);
  twiml(res, p.SpeechResult ? "Thank you. Your reply was passed on. Goodbye." : "Goodbye.");
}));

/** School system -> Helm: adds or updates students on the owner's list. */
eduWebhooksRouter.post("/roster/:ownerId", h(async (req) => importFromSchoolSystem(String(req.params.ownerId), req.rawBody, String(req.get("x-helm-signature") ?? ""), req.body)));
