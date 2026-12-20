import { createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { env } from "../config/env.js";
import { recordInbound, recordWhatsappStatus } from "../lib/re-lead-tools.js";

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
      // shortcut: text messages only (and button replies); media/location are ignored until a human-handoff inbox exists.
      const text = m?.text?.body ?? m?.button?.text ?? m?.interactive?.button_reply?.title;
      if (typeof m?.from === "string" && typeof text === "string" && m?.id) results.push(...(await recordInbound("whatsapp", m.from, text, `wa:${m.id}`)));
    }
    res.json({ ok: true, results }); // 200 even for unknown senders so Meta does not retry forever
  } catch (e) { next(e); }
});
