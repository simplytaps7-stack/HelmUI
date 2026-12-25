import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.js";
import { AppError } from "../middleware/errors.js";
import { getDb } from "../db/client.js";
import { notifications, pushSubscriptions } from "../db/schema.js";
import { z } from "zod";
import { env } from "../config/env.js";
import { newId } from "../lib/ids.js";
import { crmUrlProblem } from "../lib/re-crm-sync.js";

export const notificationsRouter = Router();

notificationsRouter.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const rows = await getDb().select().from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt));
    res.json({
      notifications: rows.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        read: n.read,
        taskId: n.taskId,
        actionId: n.actionId,
        noticeId: typeof (n.metadata as any)?.noticeId === "string" ? (n.metadata as any).noticeId : undefined, // tax case alerts open their case
        createdAt: n.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch("/:id/read", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const id = String(req.params.id);
    const [existing] = await getDb().select().from(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId))).limit(1);
    if (!existing) return next(new AppError({ code: "not_found", message: "Notification not found", status: 404, retryable: false }));
    if (!existing.read) {
      await getDb().update(notifications).set({ read: true }).where(eq(notifications.id, id));
    }
    const [updated] = await getDb().select().from(notifications).where(eq(notifications.id, id)).limit(1);
    res.json({
      notification: {
        id: updated!.id, title: updated!.title, body: updated!.body, read: updated!.read,
        taskId: updated!.taskId, actionId: updated!.actionId, createdAt: updated!.createdAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post("/read-all", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const result = await getDb().update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.userId, userId), eq(notifications.read, false)))
      .returning({ id: notifications.id });
    res.json({ ok: true, updated: result.length });
  } catch (err) {
    next(err);
  }
});

// M27 Web Push subscription. The server will POST to the endpoint, so it gets the same outbound-URL rules as webhooks (https, no private hosts).
notificationsRouter.get("/push/key", requireAuth, (_req, res) => { res.json({ publicKey: env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY ? env.VAPID_PUBLIC_KEY : null }); });
const subSchema = z.object({ endpoint: z.string().trim().url().max(1000), keys: z.object({ p256dh: z.string().trim().regex(/^[A-Za-z0-9_-]{40,200}$/), auth: z.string().trim().regex(/^[A-Za-z0-9_-]{8,100}$/) }) });
notificationsRouter.post("/push/subscribe", requireAuth, async (req, res, next) => {
  try {
    const b = subSchema.safeParse(req.body); const bad = b.success ? crmUrlProblem(b.data.endpoint) : "invalid subscription";
    if (!b.success || bad) return next(new AppError({ code: "invalid_subscription", message: `Push subscription ${bad}`, status: 400, retryable: false }));
    await getDb().insert(pushSubscriptions).values({ id: newId("psub"), userId: req.user!.id, endpoint: b.data.endpoint, p256dh: b.data.keys.p256dh, auth: b.data.keys.auth })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId: req.user!.id, p256dh: b.data.keys.p256dh, auth: b.data.keys.auth } });
    res.status(201).json({ ok: true });
  } catch (err) { next(err); }
});
notificationsRouter.post("/push/unsubscribe", requireAuth, async (req, res, next) => {
  try {
    const endpoint = String(req.body?.endpoint ?? "");
    await getDb().delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, req.user!.id)));
    res.json({ ok: true });
  } catch (err) { next(err); }
});
