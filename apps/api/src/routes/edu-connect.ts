import { Router, type RequestHandler } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { eduStudents } from "../db/schema.js";
import { campusMap } from "../lib/edu-campus-map.js";
import { CHANNELS, channelReady, integrationsFor, publicBase, telegramLink } from "../lib/edu-channels.js";
import { bad, logEdu, ownStudent, teacherOnly } from "../lib/edu-core.js";
import { newSyncSecret, PROVIDERS, providerReady, queueSync, saveIntegrations } from "../lib/edu-crm-sync.js";
import { assistantReady, joinClass, liveReady, talkToAssistant } from "../lib/edu-live.js";
import { assertPublicUrl } from "../lib/net-guard.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/errors.js";

// /v1/edu: message channels, school system sync, live audio, campus map.
export const eduConnectRouter = Router();
eduConnectRouter.use(requireAuth);
const h = (fn: (req: any) => Promise<unknown>): RequestHandler => (req, res, next) => { fn(req).then((b) => res.json(b)).catch(next); };
const view = async (userId: string) => {
  const c = await integrationsFor(userId);
  return { syncUrl: c.syncUrl, hasSyncSecret: !!c.syncSecret, rosterUrl: `${publicBase()}/v1/webhooks/edu/roster/${userId}`, crmProvider: c.crmProvider, whatsappTemplate: c.whatsappTemplate, campusAreas: c.campusAreas,
    server: { channels: Object.fromEntries(CHANNELS.map((x) => [x, channelReady(x)])), providers: Object.fromEntries(PROVIDERS.map((x) => [x, providerReady(x)])), liveClass: liveReady(), voiceAssistant: assistantReady() } };
};
eduConnectRouter.get("/integrations", teacherOnly, h(async (req) => view(req.user.id)));
const area = z.object({ name: z.string().trim().min(1).max(80), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), rooms: z.array(z.string().trim().min(1).max(120)).max(200).default([]) }).strict();
eduConnectRouter.patch("/integrations", teacherOnly, validateBody(z.object({ syncUrl: z.string().trim().max(500).url().or(z.literal("")), crmProvider: z.enum(PROVIDERS).or(z.literal("")),
  whatsappTemplate: z.object({ name: z.string().trim().regex(/^[a-z0-9_]{1,512}$/), language: z.string().trim().regex(/^[a-zA-Z_]{2,10}$/) }).strict().nullable(), campusAreas: z.array(area).max(50).refine((a) => new Set(a.map((x) => x.name.toLowerCase())).size === a.length, "Area names must be different") }).partial().strict()), h(async (req) => {
  if (req.body.syncUrl) await assertPublicUrl(req.body.syncUrl);
  if (req.body.crmProvider && !providerReady(req.body.crmProvider)) throw bad("not_configured", `${req.body.crmProvider} is not set up on the server.`, 409);
  await saveIntegrations(req.user.id, req.body); await logEdu(req.user.id, "Connections changed", Object.keys(req.body).join(", ")); return view(req.user.id);
}));
/** The secret is shown only in this answer. Making a new one stops the old one at once. */
eduConnectRouter.post("/integrations/secret", teacherOnly, h(async (req) => { const secret = newSyncSecret(); await saveIntegrations(req.user.id, { syncSecret: secret }); await logEdu(req.user.id, "School system secret created", "The previous secret no longer works."); return { secret }; }));
eduConnectRouter.post("/integrations/sync-all", teacherOnly, h(async (req) => { const ids = (await getDb().select({ id: eduStudents.id }).from(eduStudents).where(eq(eduStudents.userId, req.user.id)).orderBy(eduStudents.id)).map((r) => r.id); for (let i = 0; i < ids.length; i += 200) await queueSync(req.user.id, ids.slice(i, i + 200)); return { queued: ids.length }; }));

const audience = z.enum(["student", "guardian"]);
eduConnectRouter.get("/students/:id/telegram", teacherOnly, h(async (req) => { const s = await ownStudent(req.user.id, String(req.params.id)); if (!channelReady("telegram")) throw bad("not_configured", "Telegram is not set up on the server.", 503); return { student: telegramLink(s.id, "student"), guardian: telegramLink(s.id, "guardian") }; }));
eduConnectRouter.delete("/students/:id/telegram/:audience", teacherOnly, h(async (req) => { const s = await ownStudent(req.user.id, String(req.params.id)); const a = audience.parse(req.params.audience); await getDb().update(eduStudents).set({ [a === "guardian" ? "guardianTelegramChatId" : "telegramChatId"]: "", updatedAt: new Date() }).where(eq(eduStudents.id, s.id)); await logEdu(req.user.id, `Telegram disconnected: ${s.name}`, a, { studentId: s.id }); return { ok: true }; }));

eduConnectRouter.get("/live", h(async () => ({ liveClass: liveReady(), voiceAssistant: assistantReady() })));
eduConnectRouter.post("/sessions/:id/live", h(async (req) => joinClass(req.user, String(req.params.id))));
eduConnectRouter.post("/live/assistant", h(async (req) => talkToAssistant(req.user)));
eduConnectRouter.get("/campus-map", teacherOnly, h(async (req) => campusMap(req.user)));
