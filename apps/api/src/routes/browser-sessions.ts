import { and, desc, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { browserSessionEvents, browserSessions, threads } from "../db/schema.js";
import { captureAutoBrowserAction, ensureAutoRecording, finalizeAutoRecordingForSession } from "../lib/auto-record.js";
import { env } from "../config/env.js";
import { workerFetch } from "../lib/browser-worker.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { resolveOwnedThread } from "../lib/thread-access.js";

export const browserRouter = Router();

const createSchema = z.object({
  threadId: z.string().max(64).optional(),
  url: z.string().url().optional(),
  title: z.string().max(300).optional(),
}).strict();

const navigateSchema = z.object({ url: z.string().url(), actor: z.enum(["human", "agent"]).optional() }).strict();
const inputSchema = z.object({
  type: z.enum(["click", "text", "key", "scroll", "wait", "select", "navigate_back", "navigate_forward"]),
  x: z.number().optional(),
  y: z.number().optional(),
  text: z.string().max(10000).optional(),
  key: z.string().max(64).optional(),
  deltaY: z.number().optional(),
  ms: z.number().int().min(0).max(30000).optional(),
  selector: z.string().max(2000).optional(),
  value: z.string().max(10000).optional(),
  url: z.string().url().optional(),
  actor: z.enum(["human", "agent"]).optional(),
}).strict();
const controlSchema = z.object({ action: z.enum(["take_control", "return_to_agent"]) }).strict();

function toDto(row: typeof browserSessions.$inferSelect) {
  return {
    id: row.id,
    userId: row.userId,
    threadId: row.threadId,
    mode: row.mode,
    provider: row.provider,
    status: row.status,
    controlState: row.controlState,
    title: row.title,
    url: row.url,
    screenshot: row.screenshotArtifactId ? { artifactId: row.screenshotArtifactId } : null,
    lastError: row.lastError ?? null,
    metadata: row.metadata ?? {},
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    closedAt: row.closedAt?.toISOString() ?? null,
  };
}

async function getOwnedSession(userId: string, id: string) {
  const [row] = await getDb().select().from(browserSessions).where(and(eq(browserSessions.id, id), eq(browserSessions.userId, userId), eq(browserSessions.mode, "browser"))).limit(1);
  if (!row) throw new AppError({ code: "not_found", message: "Browser session not found", status: 404, retryable: false });
  return row;
}

async function appendEvent(userId: string, sessionId: string, kind: string, title: string, detail = "", metadata: Record<string, unknown> = {}) {
  await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId, userId, kind, title, detail, metadata, createdAt: new Date() });
}

function assertAgentAllowed(session: typeof browserSessions.$inferSelect, actor: "human" | "agent" | undefined) {
  if ((actor ?? "agent") === "agent" && (session.controlState === "human" || session.status === "human_control")) {
    throw new AppError({ code: "human_control", message: "Session is under human control", status: 409, retryable: true });
  }
}

browserRouter.get("/sessions", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const threadId = typeof req.query.threadId === "string" ? req.query.threadId : undefined;
    const where = threadId
      ? and(eq(browserSessions.userId, userId), eq(browserSessions.mode, "browser"), eq(browserSessions.threadId, threadId))
      : and(eq(browserSessions.userId, userId), eq(browserSessions.mode, "browser"));
    const rows = await getDb().select().from(browserSessions).where(where).orderBy(desc(browserSessions.updatedAt)).limit(50);
    res.json({ sessions: rows.map(toDto) });
  } catch (err) { next(err); }
});

browserRouter.post("/sessions", requireAuth, validateBody(createSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof createSchema>;
    let threadId: string | null = null;
    if (body.threadId) {
      const thread = await resolveOwnedThread(userId, body.threadId); // accepts the web app's "main" alias, like chat does
      if (!thread) throw new AppError({ code: "not_found", message: "Thread not found", status: 404, retryable: false });
      threadId = thread.id;
    }
    const now = new Date();
    const row = {
      id: newId("brs"), userId, threadId, mode: "browser", provider: "playwright-worker",
      status: "starting", controlState: "agent", title: body.title?.trim() || "Browser session", url: body.url || "",
      screenshotArtifactId: null, lastError: null,
      metadata: {}, createdAt: now, updatedAt: now, closedAt: null,
    };
    await getDb().insert(browserSessions).values(row);
    await appendEvent(userId, row.id, "created", "Browser session created", row.url, { mode: "browser", provider: row.provider });
    const wf = await workerFetch("/sessions", { method: "POST", body: JSON.stringify({ id: row.id, url: body.url || "about:blank" }) });
    if (wf.ok) {
      const ws: any = (wf.body as any).session || {};
      await getDb().update(browserSessions).set({ status: ws.status || "active", title: ws.title || row.title, url: ws.url || row.url, updatedAt: new Date(), lastError: null }).where(eq(browserSessions.id, row.id));
    } else if (wf.status !== 503) {
      await getDb().update(browserSessions).set({ status: "error", lastError: (wf.body as any)?.error || { code: "worker_error", message: "Worker create failed", retryable: true }, updatedAt: new Date() }).where(eq(browserSessions.id, row.id));
    }
    try { await ensureAutoRecording({ userId, sessionId: row.id, sessionMode: "browser", sessionTitle: row.title, sessionUrl: row.url }); } catch {}
    res.status(201).json({ session: toDto(await getOwnedSession(userId, row.id)) });
  } catch (err) { next(err); }
});

browserRouter.get("/sessions/:id", requireAuth, async (req, res, next) => {
  try { res.json({ session: toDto(await getOwnedSession(req.user!.id, String(req.params.id))) }); }
  catch (err) { next(err); }
});

browserRouter.post("/sessions/:id/navigate", requireAuth, validateBody(navigateSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    const session = await getOwnedSession(userId, id);
    const body = req.body as z.infer<typeof navigateSchema>;
    assertAgentAllowed(session, body.actor);
    const wf = await workerFetch(`/sessions/${encodeURIComponent(id)}/navigate`, { method: "POST", body: JSON.stringify({ url: body.url }) });
    if (!wf.ok) return res.status(wf.status).json(wf.body);
    const ws: any = (wf.body as any).session || {};
    await getDb().update(browserSessions).set({ url: ws.url || body.url, title: ws.title || "Browser session", status: ws.status || "active", updatedAt: new Date(), lastError: null }).where(eq(browserSessions.id, id));
    await appendEvent(userId, id, "navigated", "Navigated", ws.url || body.url, { actor: body.actor || "agent" });
    try { await captureAutoBrowserAction({ userId, sessionId: id, action: { action: "navigate", url: body.url }, result: wf.body, ok: true }); } catch {}
    res.json({ session: toDto(await getOwnedSession(userId, id)) });
  } catch (err) { next(err); }
});

browserRouter.get("/sessions/:id/read", requireAuth, async (req, res, next) => {
  try {
    const session = await getOwnedSession(req.user!.id, String(req.params.id));
    const wf = await workerFetch(`/sessions/${encodeURIComponent(session.id)}/read`);
    if (!wf.ok) return res.status(wf.status).json(wf.body);
    await appendEvent(session.userId, session.id, "read", "Page read", String((wf.body as any).title || ""));
    res.json(wf.body);
  } catch (err) { next(err); }
});

browserRouter.get("/sessions/:id/screenshot", requireAuth, async (req, res, next) => {
  try {
    const session = await getOwnedSession(req.user!.id, String(req.params.id));
    const wf = await workerFetch(`/sessions/${encodeURIComponent(session.id)}/screenshot`);
    if (!wf.ok) return res.status(wf.status).json(wf.body);
    await appendEvent(session.userId, session.id, "screenshot", "Screenshot captured");
    try { await captureAutoBrowserAction({ userId: session.userId, sessionId: session.id, action: { action: "screenshot" }, result: { ok: true, contentType: (wf as any).contentType || "image/png" }, ok: true }); } catch {}
    res.setHeader("Content-Type", (wf as any).contentType || "image/png");
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(wf.body as Buffer);
  } catch (err) { next(err); }
});


browserRouter.get("/sessions/:id/live", requireAuth, async (req, res, next) => {
  try {
    const session = await getOwnedSession(req.user!.id, String(req.params.id));
    if (!env.BROWSER_WORKER_URL || !env.WORKER_TOKEN) return res.status(503).json({ error: { code: "browser_worker_not_configured", message: "BROWSER_WORKER_URL/WORKER_TOKEN not configured", retryable: false } });
    const url = env.BROWSER_WORKER_URL.replace(/\/$/, "") + `/sessions/${encodeURIComponent(session.id)}/stream`;
    const upstream = await fetch(url, { headers: { Authorization: `Bearer ${env.WORKER_TOKEN}` } });
    if (!upstream.ok || !upstream.body) {
      const body = await upstream.text().catch(() => "");
      return res.status(upstream.status || 502).json({ error: { code: "stream_unavailable", message: body || "Live stream unavailable", retryable: true } });
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const reader = (upstream.body as any).getReader();
    let closed = false;
    const close = async () => { if (closed) return; closed = true; try { await reader.cancel(); } catch {} };
    req.on("close", () => { void close(); });
    while (!closed) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) { next(err); }
});browserRouter.post("/sessions/:id/input", requireAuth, validateBody(inputSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    const session = await getOwnedSession(userId, id);
    const body = req.body as z.infer<typeof inputSchema>;
    assertAgentAllowed(session, body.actor);
    const wf = await workerFetch(`/sessions/${encodeURIComponent(session.id)}/input`, { method: "POST", body: JSON.stringify(body) });
    if (!wf.ok) return res.status(wf.status).json(wf.body);
    const ws: any = (wf.body as any).session || {};
    await getDb().update(browserSessions).set({ url: ws.url || session.url, title: ws.title || session.title, status: ws.status || session.status, updatedAt: new Date() }).where(eq(browserSessions.id, id));
    await appendEvent(userId, id, "input", "Input applied", body.type, { input: body, actor: body.actor || "agent" });
    try { await captureAutoBrowserAction({ userId, sessionId: id, action: { action: body.type, ...body }, result: wf.body, ok: true }); } catch {}
    res.json({ session: toDto(await getOwnedSession(userId, id)) });
  } catch (err) { next(err); }
});

browserRouter.post("/sessions/:id/control", requireAuth, validateBody(controlSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    await getOwnedSession(userId, id);
    const action = req.body.action as "take_control" | "return_to_agent";
    const controlState = action === "take_control" ? "human" : "agent";
    const status = action === "take_control" ? "human_control" : "agent_resumed";
    await getDb().update(browserSessions).set({ controlState, status, updatedAt: new Date() }).where(eq(browserSessions.id, id));
    await appendEvent(userId, id, action === "take_control" ? "take_control" : "returned", action === "take_control" ? "Human took control" : "Returned to agent");
    res.json({ session: toDto(await getOwnedSession(userId, id)) });
  } catch (err) { next(err); }
});

async function closeOwnedSession(userId: string, id: string) {
  await getOwnedSession(userId, id);
  await workerFetch(`/sessions/${encodeURIComponent(id)}/close`, { method: "POST" });
  const now = new Date();
  await getDb().update(browserSessions).set({ status: "closed", controlState: "agent", closedAt: now, updatedAt: now }).where(eq(browserSessions.id, id));
  await appendEvent(userId, id, "closed", "Browser session closed");
  try { await finalizeAutoRecordingForSession({ userId, sessionId: id, sessionMode: "browser", reason: "session_closed" }); } catch {}
  return getOwnedSession(userId, id);
}

browserRouter.post("/sessions/:id/close", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    const session = await closeOwnedSession(userId, id);
    res.json({ session: toDto(session) });
  } catch (err) { next(err); }
});

browserRouter.delete("/sessions/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    const existing = await getOwnedSession(userId, id);
    const session = existing.status == "closed" ? existing : await closeOwnedSession(userId, id);
    res.json({ session: toDto(session), deleted: true, idempotent: existing.status == "closed" });
  } catch (err) { next(err); }
});

browserRouter.get("/sessions/:id/stream", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    await getOwnedSession(userId, id);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    let closed = false;
    let seq = 0;
    const lastEventId = String(req.header("Last-Event-ID") || req.query.lastEventId || "");
    if (lastEventId) {
      const rows = await getDb().select().from(browserSessionEvents).where(and(eq(browserSessionEvents.sessionId, id), eq(browserSessionEvents.userId, userId))).orderBy(desc(browserSessionEvents.createdAt)).limit(50);
      for (const ev of rows.reverse()) {
        seq += 1;
        const eventId = `${ev.createdAt.getTime()}-${ev.id}`;
        if (lastEventId && eventId <= lastEventId) continue;
        res.write(`id: ${eventId}\n`);
        res.write(`event: session.event\n`);
        res.write(`data: ${JSON.stringify({ event: { id: ev.id, kind: ev.kind, title: ev.title, detail: ev.detail, metadata: ev.metadata ?? {}, createdAt: ev.createdAt.toISOString() } })}\n\n`);
      }
    }
    const send = async (event: string) => {
      if (closed) return;
      const [row] = await getDb().select().from(browserSessions).where(and(eq(browserSessions.id, id), eq(browserSessions.userId, userId))).limit(1);
      if (!row) {
        res.write(`event: error\n`);
        res.write(`data: ${JSON.stringify({ error: { code: "not_found", message: "Browser session not found", retryable: false } })}\n\n`);
        return;
      }
      seq += 1;
      res.write(`id: ${Date.now()}-${seq}\n`);
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify({ session: toDto(row) })}\n\n`);
    };
    await send("snapshot");
    const heartbeat = setInterval(() => { if (closed) return; res.write(`: heartbeat ${Date.now()}\n\n`); }, 15000);
    const poll = setInterval(() => { void send("session.updated"); }, 2000);
    req.on("close", () => { closed = true; clearInterval(heartbeat); clearInterval(poll); });
  } catch (err) { next(err); }
});





