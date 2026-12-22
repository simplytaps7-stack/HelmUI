import { and, desc, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { browserSessionEvents, browserSessions, threads } from "../db/schema.js";
import { captureAutoDesktopAction, ensureAutoRecording, finalizeAutoRecordingForSession } from "../lib/auto-record.js";
import { kdeControl } from "../lib/kde-control.js";
import { newId } from "../lib/ids.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { resolveOwnedThread } from "../lib/thread-access.js";

export const computerSessionsRouter = Router();

const createSchema = z.object({
  threadId: z.string().max(64).optional(),
  url: z.string().url().optional(),
  title: z.string().max(300).optional(),
}).strict();

const actionSchema = z.object({
  type: z.enum([
    "open_url", "click", "type", "key", "scroll", "wait", "screenshot",
    "move", "drag", "wait_for", "observe", "launch", "bash", "clipboard_get", "clipboard_set",
    "window_focus", "windows", "agent_desktop"
  ]),
  url: z.string().url().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  from_x: z.number().optional(),
  from_y: z.number().optional(),
  to_x: z.number().optional(),
  to_y: z.number().optional(),
  text: z.string().max(10000).optional(),
  key: z.string().max(64).optional(),
  deltaY: z.number().optional(),
  direction: z.enum(["up","down","left","right"]).optional(),
  amount: z.number().int().min(1).max(20).optional(),
  seconds: z.number().min(0).max(30).optional(),
  ms: z.number().int().min(0).max(30000).optional(),
  button: z.string().max(16).optional(),
  command: z.string().max(10000).optional(),
  timeout: z.number().int().min(1).max(120).optional(),
  name: z.string().max(500).optional(),
  id: z.string().max(200).optional(),
  contains: z.string().max(500).optional(),
  gone: z.boolean().optional(),
  appear: z.boolean().optional(),
  window_name: z.string().max(500).optional(),
  window_id: z.string().max(200).optional(),
  args: z.array(z.union([z.string(), z.number()])).max(60).optional(),
  mode: z.enum(["auto","session","fresh"]).optional(),
  actor: z.enum(["human", "agent"]).optional(),
}).strict();

const workflowSchema = z.object({
  op: z.enum(["start","step","stop","status","list"]),
  name: z.string().max(200).optional(),
  note: z.string().max(500).optional(),
  label: z.string().max(200).optional(),
  video: z.boolean().optional(),
  fps: z.number().int().min(1).max(30).optional(),
}).strict();
const controlSchema = z.object({ action: z.enum(["take_control", "return_to_agent"]) }).strict();

function toDto(row: typeof browserSessions.$inferSelect) {
  return {
    id: row.id, userId: row.userId, threadId: row.threadId, mode: row.mode, provider: row.provider,
    status: row.status, controlState: row.controlState, title: row.title, url: row.url,
    screenshot: row.screenshotArtifactId ? { artifactId: row.screenshotArtifactId } : null,
    lastError: row.lastError ?? null, metadata: row.metadata ?? {},
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), closedAt: row.closedAt?.toISOString() ?? null,
  };
}

async function getOwnedSession(userId: string, id: string) {
  const [row] = await getDb().select().from(browserSessions).where(and(eq(browserSessions.id, id), eq(browserSessions.userId, userId), eq(browserSessions.mode, "desktop"))).limit(1);
  if (!row) throw new AppError({ code: "not_found", message: "Desktop session not found", status: 404, retryable: false });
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

computerSessionsRouter.get("/sessions", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const threadId = typeof req.query.threadId === "string" ? req.query.threadId : undefined;
    const where = threadId
      ? and(eq(browserSessions.userId, userId), eq(browserSessions.mode, "desktop"), eq(browserSessions.threadId, threadId))
      : and(eq(browserSessions.userId, userId), eq(browserSessions.mode, "desktop"));
    const rows = await getDb().select().from(browserSessions).where(where).orderBy(desc(browserSessions.updatedAt)).limit(50);
    res.json({ sessions: rows.map(toDto) });
  } catch (err) { next(err); }
});

computerSessionsRouter.post("/sessions", requireAuth, validateBody(createSchema), async (req, res, next) => {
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
      id: newId("dks"), userId, threadId, mode: "desktop", provider: "kde-desktop",
      status: "starting", controlState: "agent", title: body.title?.trim() || "Desktop session", url: body.url || "",
      screenshotArtifactId: null, lastError: null,
      metadata: { desktop: "kde" },
      createdAt: now, updatedAt: now, closedAt: null,
    };
    await getDb().insert(browserSessions).values(row);
    await appendEvent(userId, row.id, "created", "Desktop session created", row.url, { mode: "desktop", provider: row.provider });
    // Best-effort wake: verify KDE control API is reachable
    const wake = await kdeControl("/info");
    if (wake.ok) {
      await getDb().update(browserSessions).set({ status: "active", lastError: null, updatedAt: new Date() }).where(eq(browserSessions.id, row.id));
      if (body.url) {
        const cmd = `export DISPLAY=:1; nohup xdg-open ${JSON.stringify(body.url)} >/tmp/desktop-open.log 2>&1 &`;
        await kdeControl("/bash", { method: "POST", body: JSON.stringify({ command: cmd, timeout: 15 }) });
        await getDb().update(browserSessions).set({ url: body.url, updatedAt: new Date() }).where(eq(browserSessions.id, row.id));
        await appendEvent(userId, row.id, "navigated", "Desktop open requested", body.url);
      }
    } else if (wake.status !== 503) {
      await getDb().update(browserSessions).set({ status: "error", lastError: (wake.body as any)?.error || { code: "kde_error", message: "KDE control unavailable", retryable: true }, updatedAt: new Date() }).where(eq(browserSessions.id, row.id));
    }
    try { await ensureAutoRecording({ userId, sessionId: row.id, sessionMode: "desktop", sessionTitle: row.title, sessionUrl: row.url }); } catch {}
    res.status(201).json({ session: toDto(await getOwnedSession(userId, row.id)) });
  } catch (err) { next(err); }
});

computerSessionsRouter.get("/sessions/:id", requireAuth, async (req, res, next) => {
  try { res.json({ session: toDto(await getOwnedSession(req.user!.id, String(req.params.id))) }); }
  catch (err) { next(err); }
});

computerSessionsRouter.get("/sessions/:id/observe", requireAuth, async (req, res, next) => {
  try {
    const session = await getOwnedSession(req.user!.id, String(req.params.id));
    const r = await kdeControl("/observe");
    if (!r.ok) return res.status(r.status).json(r.body);
    await appendEvent(session.userId, session.id, "read", "Desktop observed");
    res.json({ sessionId: session.id, mode: "desktop", provider: "kde-desktop", observe: r.body });
  } catch (err) { next(err); }
});

computerSessionsRouter.get("/sessions/:id/screenshot", requireAuth, async (req, res, next) => {
  try {
    const session = await getOwnedSession(req.user!.id, String(req.params.id));
    const r = await kdeControl("/screenshot?pointer=1");
    if (!r.ok) return res.status(r.status).json(r.body);
    await appendEvent(session.userId, session.id, "screenshot", "Desktop screenshot captured");
    const b: any = r.body;
    if (b && typeof b.image === "string") {
      const buf = Buffer.from(b.image, "base64");
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).send(buf);
    }
    res.setHeader("Content-Type", (r as any).contentType || "application/octet-stream");
    return res.status(200).send(r.body as Buffer);
  } catch (err) { next(err); }
});

computerSessionsRouter.post("/sessions/:id/action", requireAuth, validateBody(actionSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    const session = await getOwnedSession(userId, id);
    const body = req.body as any;
    assertAgentAllowed(session, body.actor);
    let r: any;
    if (body.type === "open_url") {
      const url = String(body.url || "");
      if (!/^https?:\/\//i.test(url)) throw new AppError({ code: "invalid_request", message: "open_url requires http(s) url", status: 400, retryable: false });
      const cmd = `export DISPLAY=:1; nohup xdg-open ${JSON.stringify(url)} >/tmp/desktop-open.log 2>&1 &`;
      r = await kdeControl("/bash", { method: "POST", body: JSON.stringify({ command: cmd, timeout: 15 }) });
      if (r.ok) await getDb().update(browserSessions).set({ url, status: "active", updatedAt: new Date(), lastError: null }).where(eq(browserSessions.id, id));
    } else if (body.type === "click") {
      r = await kdeControl("/click", { method: "POST", body: JSON.stringify({ x: body.x, y: body.y, button: body.button || "left" }) });
    } else if (body.type === "type") {
      r = await kdeControl("/type", { method: "POST", body: JSON.stringify({ text: body.text || "" }) });
    } else if (body.type === "key") {
      r = await kdeControl("/key", { method: "POST", body: JSON.stringify({ key: body.key || "" }) });
    } else if (body.type === "scroll") {
      r = await kdeControl("/scroll", { method: "POST", body: JSON.stringify({ deltaY: body.deltaY || 0, x: body.x, y: body.y }) });
    } else if (body.type === "wait") {
      // KDE /wait expects seconds; keep ms for compatibility.
      const seconds = typeof body.seconds === "number" ? body.seconds : ((body.ms || 500) / 1000);
      r = await kdeControl("/wait", { method: "POST", body: JSON.stringify({ seconds }) });
    } else if (body.type === "wait_for") {
      r = await kdeControl("/wait_for", { method: "POST", body: JSON.stringify({
        name: body.name, contains: body.contains, window_name: body.window_name, window_id: body.window_id,
        gone: body.gone, appear: body.appear, timeout: body.timeout, interval: body.ms ? body.ms/1000 : undefined,
      }) });
    } else if (body.type === "move") {
      r = await kdeControl("/move", { method: "POST", body: JSON.stringify({ x: body.x, y: body.y }) });
    } else if (body.type === "drag") {
      r = await kdeControl("/drag", { method: "POST", body: JSON.stringify({ from_x: body.from_x, from_y: body.from_y, to_x: body.to_x, to_y: body.to_y, button: body.button || "left" }) });
    } else if (body.type === "observe") {
      r = await kdeControl("/observe");
    } else if (body.type === "launch") {
      r = await kdeControl("/launch", { method: "POST", body: JSON.stringify({ command: body.command || "" }) });
    } else if (body.type === "bash") {
      r = await kdeControl("/bash", { method: "POST", body: JSON.stringify({ command: body.command || "", timeout: body.timeout || 30 }) });
    } else if (body.type === "clipboard_get") {
      r = await kdeControl("/clipboard");
    } else if (body.type === "clipboard_set") {
      r = await kdeControl("/clipboard", { method: "POST", body: JSON.stringify({ text: body.text || "" }) });
    } else if (body.type === "window_focus") {
      r = await kdeControl("/window/focus", { method: "POST", body: JSON.stringify({ id: body.window_id || body.id, name: body.window_name || body.name }) });
    } else if (body.type === "windows") {
      r = await kdeControl("/windows");
    } else if (body.type === "agent_desktop") {
      const args = Array.isArray(body.args) ? body.args : [];
      r = await kdeControl("/agent-desktop/cmd", { method: "POST", body: JSON.stringify({ args, timeout: body.timeout, mode: body.mode || "auto" }) });
    } else if (body.type === "screenshot") {
      r = await kdeControl("/screenshot?pointer=1");
    } else {
      throw new AppError({ code: "invalid_request", message: "Unsupported desktop action", status: 400, retryable: false });
    }
    if (!r.ok) return res.status(r.status).json(r.body);
    await appendEvent(userId, id, "input", "Desktop action applied", body.type, { action: body });
    try { await captureAutoDesktopAction({ userId, sessionId: id, action: body, result: r.body, ok: true }); } catch {}
    await getDb().update(browserSessions).set({ status: "active", updatedAt: new Date(), lastError: null }).where(eq(browserSessions.id, id));
    res.json({ ok: true, session: toDto(await getOwnedSession(userId, id)), result: r.body });
  } catch (err) { next(err); }
});

computerSessionsRouter.post("/sessions/:id/control", requireAuth, validateBody(controlSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    await getOwnedSession(userId, id);
    const action = req.body.action as "take_control" | "return_to_agent";
    await getDb().update(browserSessions).set({
      controlState: action === "take_control" ? "human" : "agent",
      status: action === "take_control" ? "human_control" : "agent_resumed",
      updatedAt: new Date(),
    }).where(eq(browserSessions.id, id));
    await appendEvent(userId, id, action === "take_control" ? "take_control" : "returned", action === "take_control" ? "Human took control (Desktop)" : "Returned to agent (Desktop)");
    res.json({ session: toDto(await getOwnedSession(userId, id)) });
  } catch (err) { next(err); }
});

async function closeOwnedDesktopSession(userId: string, id: string) {
  await getOwnedSession(userId, id);
  const now = new Date();
  await getDb().update(browserSessions).set({ status: "closed", controlState: "agent", closedAt: now, updatedAt: now }).where(eq(browserSessions.id, id));
  await appendEvent(userId, id, "closed", "Desktop session closed");
  try { await finalizeAutoRecordingForSession({ userId, sessionId: id, sessionMode: "desktop", reason: "session_closed" }); } catch {}
  return getOwnedSession(userId, id);
}

computerSessionsRouter.post("/sessions/:id/agent-desktop", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    const session = await getOwnedSession(userId, id);
    const body = (req.body || {}) as any;
    const args = Array.isArray(body.args) ? body.args : [];
    if (!args.length || !args.every((x: any) => typeof x === "string" || typeof x === "number")) {
      throw new AppError({ code: "invalid_request", message: "args must be a non-empty string/number array", status: 400, retryable: false });
    }
    if (args.length > 60) throw new AppError({ code: "invalid_request", message: "args too long", status: 400, retryable: false });
    assertAgentAllowed(session, body.actor);
    const r = await kdeControl("/agent-desktop/cmd", { method: "POST", body: JSON.stringify({ args, timeout: body.timeout, mode: body.mode || "auto" }) });
    await appendEvent(userId, id, "agent_desktop", "agent-desktop command", String(args[0] || "cmd"), { args, mode: body.mode || "auto", ok: r.ok, status: r.status });
    if (!r.ok) return res.status(r.status).json(r.body);
    res.json({ ok: true, sessionId: id, result: r.body });
  } catch (err) { next(err); }
});

computerSessionsRouter.get("/sessions/:id/workflows", requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await getOwnedSession(req.user!.id, id);
    const r = await kdeControl("/workflows");
    if (!r.ok) return res.status(r.status).json(r.body);
    res.json({ sessionId: id, ...(r.body as any) });
  } catch (err) { next(err); }
});

computerSessionsRouter.get("/sessions/:id/workflows/:workflowId", requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id); const workflowId = String(req.params.workflowId);
    await getOwnedSession(req.user!.id, id);
    const r = await kdeControl(`/workflows/${encodeURIComponent(workflowId)}`);
    if (!r.ok) return res.status(r.status).json(r.body);
    res.json({ sessionId: id, ...(r.body as any) });
  } catch (err) { next(err); }
});

computerSessionsRouter.get("/sessions/:id/workflows/:workflowId/artifact/*", requireAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id); const workflowId = String(req.params.workflowId);
    await getOwnedSession(req.user!.id, id);
    const artifactPath = String((req.params as any)[0] || "");
    const r = await kdeControl(`/workflows/${encodeURIComponent(workflowId)}/artifact/${artifactPath.split('/').map(encodeURIComponent).join('/')}`);
    if (!r.ok) return res.status(r.status).json(r.body);
    const ct = (r as any).contentType || "application/octet-stream";
    res.setHeader("Content-Type", ct);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(r.body as any);
  } catch (err) { next(err); }
});

computerSessionsRouter.post("/sessions/:id/workflow", requireAuth, validateBody(workflowSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    const session = await getOwnedSession(userId, id);
    const body = req.body as z.infer<typeof workflowSchema>;
    assertAgentAllowed(session, undefined);
    let r: any;
    if (body.op === "start") r = await kdeControl("/workflow/start", { method: "POST", body: JSON.stringify({ name: body.name, video: body.video ?? true, fps: body.fps ?? 10 }) });
    else if (body.op === "step") r = await kdeControl("/workflow/step", { method: "POST", body: JSON.stringify({ label: body.label, note: body.note }) });
    else if (body.op === "stop") r = await kdeControl("/workflow/stop", { method: "POST", body: JSON.stringify({}) });
    else if (body.op === "status") r = await kdeControl("/workflow/status");
    else r = await kdeControl("/workflows");
    await appendEvent(userId, id, "workflow", `Workflow ${body.op}`, body.name || body.label || "", { op: body.op, ok: r.ok, status: r.status });
    if (!r.ok) return res.status(r.status).json(r.body);
    res.json({ ok: true, sessionId: id, op: body.op, result: r.body });
  } catch (err) { next(err); }
});

computerSessionsRouter.post("/sessions/:id/close", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    const session = await closeOwnedDesktopSession(userId, id);
    res.json({ session: toDto(session) });
  } catch (err) { next(err); }
});

computerSessionsRouter.delete("/sessions/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id; const id = String(req.params.id);
    const existing = await getOwnedSession(userId, id);
    const session = existing.status == "closed" ? existing : await closeOwnedDesktopSession(userId, id);
    res.json({ session: toDto(session), deleted: true, idempotent: existing.status == "closed" });
  } catch (err) { next(err); }
});

computerSessionsRouter.get("/sessions/:id/stream", requireAuth, async (req, res, next) => {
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
        res.write(`data: ${JSON.stringify({ error: { code: "not_found", message: "Desktop session not found", retryable: false } })}\n\n`);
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


