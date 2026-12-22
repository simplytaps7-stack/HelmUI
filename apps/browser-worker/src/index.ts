import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { chromium, type BrowserContext, type CDPSession, type Page } from "playwright";

type Session = { id: string; title: string; url: string; status: "active"|"closed"|"error"; updatedAt: string };
type Running = { context: BrowserContext; page: Page; cdp: CDPSession; touched: number; screencasting: boolean; clients: Set<ServerResponse> };

const PORT = Number(process.env.PORT || 8790);
const TOKEN = process.env.WORKER_TOKEN || "";
const DATA_DIR = process.env.DATA_DIR || "/data/browser-profiles";
const MAX_SESSIONS = Number(process.env.MAX_SESSIONS || 10);
const ID_RE = /^[A-Za-z0-9_-]{8,80}$/;
const sessions = new Map<string, Session>();
const running = new Map<string, Running>();
const queues = new Map<string, Promise<unknown>>();
const idem = new Map<string, { at: number; status: number; body: unknown }>();
const IDEM_TTL_MS = 10 * 60 * 1000;
const IDEM_FILE = path.join(DATA_DIR, "idempotency.json");
let idemLoaded = false;
let idemSave: Promise<void> = Promise.resolve();
function pruneIdem(now = Date.now()) {
  for (const [k, v] of idem) if (now - v.at > IDEM_TTL_MS) idem.delete(k);
}
async function loadIdem() {
  if (idemLoaded) return;
  idemLoaded = true;
  try {
    const raw = JSON.parse(await readFile(IDEM_FILE, "utf8"));
    const now = Date.now();
    for (const [k, v] of Object.entries(raw || {})) {
      const row = v as any;
      if (!k || !row || typeof row.at !== "number" || now - row.at > IDEM_TTL_MS) continue;
      idem.set(k, { at: row.at, status: Number(row.status) || 200, body: row.body });
    }
  } catch {}
}
async function persistIdem() {
  pruneIdem();
  const obj: Record<string, { at: number; status: number; body: unknown }> = {};
  for (const [k, v] of idem) obj[k] = v;
  const tmp = `${IDEM_FILE}.tmp`;
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(tmp, JSON.stringify(obj));
  await rename(tmp, IDEM_FILE);
}
function queuePersistIdem() {
  idemSave = idemSave.catch(() => {}).then(() => persistIdem()).catch(() => {});
  return idemSave;
}
function idemKey(req: IncomingMessage, sessionId: string, action: string) {
  const k = String(req.headers["idempotency-key"] || "").trim();
  if (!k) return "";
  return `${sessionId}:${action}:${k.slice(0, 200)}`;
}
function idemGet(key: string) {
  if (!key) return null;
  const v = idem.get(key);
  if (!v) return null;
  if (Date.now() - v.at > IDEM_TTL_MS) { idem.delete(key); void queuePersistIdem(); return null; }
  return v;
}
async function idemSet(key: string, status: number, body: unknown) {
  if (!key) return;
  idem.set(key, { at: Date.now(), status, body });
  pruneIdem();
  await queuePersistIdem();
}

function json(res: ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(data);
}
async function readJson(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(Buffer.from(c));
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw Object.assign(new Error("Invalid JSON"), { status: 400 }); }
}
function auth(req: IncomingMessage) {
  if (!TOKEN || TOKEN.length < 32) throw Object.assign(new Error("WORKER_TOKEN missing/weak"), { status: 503 });
  const h = req.headers.authorization || "";
  if (h !== `Bearer ${TOKEN}`) throw Object.assign(new Error("Unauthorized"), { status: 401 });
}
function sid(v: unknown) {
  if (typeof v !== "string" || !ID_RE.test(v)) throw Object.assign(new Error("Invalid session id"), { status: 400 });
  return v;
}
async function serial<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(id) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  queues.set(id, next);
  try { return await next; } finally { if (queues.get(id) === next) queues.delete(id); }
}
function sseWrite(res: ServerResponse, event: string, data: unknown) {
  try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch {}
}
async function ensureScreencast(r: Running) {
  if (r.screencasting) return;
  r.screencasting = true;
  r.cdp.on("Page.screencastFrame", async (frame: any) => {
    const payload = JSON.stringify({ type: "frame", data: frame.data, metadata: frame.metadata, sessionId: undefined });
    for (const client of r.clients) {
      try { client.write(`event: frame\ndata: ${payload}\n\n`); } catch {}
    }
    try { await r.cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }); } catch {}
  });
  await r.cdp.send("Page.startScreencast", { format: "jpeg", quality: 50, maxWidth: 1280, maxHeight: 800, everyNthFrame: 2 }).catch(() => {});
}
async function stopScreencastIfIdle(r: Running) {
  if (r.clients.size > 0 || !r.screencasting) return;
  r.screencasting = false;
  await r.cdp.send("Page.stopScreencast").catch(() => {});
}
async function ensureContext(id: string) {
  let r = running.get(id);
  if (r && !r.page.isClosed()) { r.touched = Date.now(); return r; }
  if (r) { try { await r.context.close(); } catch {} running.delete(id); }
  for (const [rid, rr] of running) {
    if (rr.page.isClosed()) { try { await rr.context.close(); } catch {} running.delete(rid); }
  }
  if (running.size >= MAX_SESSIONS) {
    const oldest = [...running.entries()].sort((a,b)=>a[1].touched-b[1].touched)[0];
    if (oldest) {
      const [oid, or] = oldest;
      try { await or.context.close(); } catch {}
      running.delete(oid);
      const prev = sessions.get(oid);
      sessions.set(oid, { id: oid, title: prev?.title || "Browser session", url: prev?.url || "about:blank", status: "closed", updatedAt: new Date().toISOString() });
    }
  }
  if (running.size >= MAX_SESSIONS) throw Object.assign(new Error("Session limit reached"), { status: 409 });
  const profileDir = path.join(DATA_DIR, id);
  await mkdir(profileDir, { recursive: true });
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: process.env.HEADLESS !== "false",
    executablePath: process.env.CHROMIUM_PATH || undefined, // optional: use a system Chromium instead of Playwright's download
    viewport: { width: 1280, height: 800 },
    locale: "en-US",
    timezoneId: "Asia/Dubai",
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-blink-features=AutomationControlled",
    ],
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => undefined });
  });
  const page = context.pages()[0] || await context.newPage();
  const cdp = await context.newCDPSession(page);
  r = { context, page, cdp, touched: Date.now(), screencasting: false, clients: new Set() };
  running.set(id, r);
  return r;
}
async function snapshot(id: string): Promise<Session> {
  const r = await ensureContext(id);
  const title = (await r.page.title().catch(() => "")) || "Browser session";
  const url = r.page.url() || "about:blank";
  const s: Session = { id, title, url, status: "active", updatedAt: new Date().toISOString() };
  sessions.set(id, s);
  return s;
}

// Keep in sync with RISKY_LABEL in apps/api/src/lib/computer-guard.ts.
export const RISKY_LABEL = /\b(submit|pay|payment|purchase|buy|place order|checkout|confirm|approve|authori[sz]e|transfer|file (?:return|now)|e-?verify|send|delete|remove|sign ?out|log ?out)\b/i;

// Label of the control at (x,y), or of the focused control / its form's submit button for Enter; "" when not risky.
// Plain-text script: bundlers' helper wrappers don't exist inside the page. Fails closed: an unreadable label needs approval.
const LABEL_SCRIPT = `(([px, py]) => {
  const text = (el) => el ? (el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("title") || "").trim().slice(0, 80) : "";
  const ctl = (el) => (el && el.closest) ? el.closest("button, a, [role=button], input[type=submit], input[type=button], input[type=image]") : null;
  if (Number.isFinite(px) && Number.isFinite(py)) return text(ctl(document.elementFromPoint(px, py)));
  const a = document.activeElement, c = ctl(a);
  if (c) return text(c);
  return a && a.form ? text(a.form.querySelector("button[type=submit], input[type=submit], button:not([type])")) : "";
})`;
async function riskyLabelAt(page: any, x: number, y: number): Promise<string> {
  let label: unknown;
  try { label = await page.evaluate(`${LABEL_SCRIPT}(${JSON.stringify([Number.isFinite(x) ? x : null, Number.isFinite(y) ? y : null])})`); }
  catch { return "(control could not be read)"; }
  if (typeof label !== "string") return "(control could not be read)";
  return RISKY_LABEL.test(label) ? label : "";
}

const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
    if (req.method === "GET" && u.pathname === "/health") return json(res, 200, { ok: true, service: "helm-browser-worker" });
    auth(req);
    await loadIdem();
    if (req.method === "GET" && u.pathname === "/sessions") return json(res, 200, { sessions: [...sessions.values()] });
    if (req.method === "POST" && u.pathname === "/sessions") {
      const body = await readJson(req) as any;
      const id = sid(body.id);
      const url = typeof body.url === "string" && body.url ? body.url : "about:blank";
      const s = await serial(id, async () => {
        const r = await ensureContext(id);
        if (url !== "about:blank") await r.page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
        return snapshot(id);
      });
      return json(res, 201, { session: s });
    }
    const m = u.pathname.match(/^\/sessions\/([^/]+)(?:\/(navigate|read|screenshot|input|close|stream))?$/);
    if (!m) return json(res, 404, { error: { code: "not_found", message: "Not found" } });
    const id = sid(decodeURIComponent(m[1]));
    const action = m[2];
    if (!action && req.method === "GET") return json(res, 200, { session: await snapshot(id) });
    if (action === "stream" && req.method === "GET") {
      const r = await ensureContext(id);
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      res.write(`event: ready\ndata: ${JSON.stringify({ ok: true, sessionId: id })}\n\n`);
      r.clients.add(res);
      await ensureScreencast(r);
      const keep = setInterval(() => { try { res.write(": keepalive\n\n"); } catch {} }, 15000);
      req.on("close", async () => { clearInterval(keep); r.clients.delete(res); await stopScreencastIfIdle(r); });
      return;
    }
    if (action === "navigate" && req.method === "POST") {
      const body = await readJson(req) as any;
      const url = typeof body.url === "string" ? body.url : "";
      if (!/^https?:\/\//i.test(url)) throw Object.assign(new Error("Invalid url"), { status: 400 });
      const s = await serial(id, async () => { const r = await ensureContext(id); await r.page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 }); return snapshot(id); });
      return json(res, 200, { session: s });
    }
    if (action === "read" && req.method === "GET") {
      const out = await serial(id, async () => {
        const r = await ensureContext(id);
        const title = await r.page.title().catch(() => "");
        const url = r.page.url();
        const text = await r.page.evaluate(() => (document.body?.innerText || "").slice(0, 20000)).catch(() => "");
        return { url, title, text, truncated: text.length >= 20000 };
      });
      return json(res, 200, out);
    }
    if (action === "screenshot" && req.method === "GET") {
      const buf = await serial(id, async () => { const r = await ensureContext(id); return r.page.screenshot({ type: "png", fullPage: false }); });
      res.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" });
      return res.end(buf);
    }
    if (action === "input" && req.method === "POST") {
      const body = await readJson(req) as any;
      const key = idemKey(req, id, "input");
      const hit = idemGet(key);
      if (hit) return json(res, hit.status, { ...(hit.body as any), idempotent: true });
      const s = await serial(id, async () => {
        const r = await ensureContext(id);
        // Final actions (Submit/Pay/Send/Delete...) need the user's approval: the API resends them with confirmed=true once approved.
        if (body.confirmed !== true && (body.type === "click" || (body.type === "key" && /^(Enter|NumpadEnter| |Space)$/.test(String(body.key))))) {
          const label = await riskyLabelAt(r.page, body.type === "click" ? Number(body.x) : NaN, body.type === "click" ? Number(body.y) : NaN);
          if (label) throw Object.assign(new Error(`"${label}" is a final action: it needs the user's approval`), { status: 409, code: "needs_approval", label });
        }
        if (body.type === "click" && Number.isFinite(body.x) && Number.isFinite(body.y)) await r.page.mouse.click(Number(body.x), Number(body.y));
        else if (body.type === "text" && typeof body.text === "string") {
          const text = body.text.slice(0, 10000);
          if (text.length <= 50) await r.page.keyboard.type(text, { delay: 0 });
          else await r.page.keyboard.insertText(text);
        }
        else if (body.type === "key" && typeof body.key === "string") await r.page.keyboard.press(body.key);
        else if (body.type === "scroll" && Number.isFinite(body.deltaY)) await r.page.mouse.wheel(0, Number(body.deltaY));
        else if (body.type === "wait") await r.page.waitForTimeout(Math.min(30000, Math.max(0, Number(body.ms || 500))));
        else throw Object.assign(new Error("Unsupported input"), { status: 400 });
        return snapshot(id);
      });
      const out = { session: s, idempotent: false };
      await idemSet(key, 200, out);
      return json(res, 200, out);
    }
    if (action === "close" && req.method === "POST") {
      const s = await serial(id, async () => {
        const r = running.get(id);
        if (r) { try { await r.cdp.send("Page.stopScreencast"); } catch {} for (const c of r.clients) try { c.end(); } catch {} await r.context.close().catch(() => {}); running.delete(id); }
        const prev = sessions.get(id);
        const closed: Session = { id, title: prev?.title || "Browser session", url: prev?.url || "about:blank", status: "closed", updatedAt: new Date().toISOString() };
        sessions.set(id, closed);
        return closed;
      });
      return json(res, 200, { session: s });
    }
    return json(res, 404, { error: { code: "not_found", message: "Not found" } });
  } catch (e: any) {
    const status = Number(e?.status) || 500;
    return json(res, status, { error: { code: e?.code || (status === 401 ? "unauthorized" : status === 400 ? "invalid_request" : "worker_error"), message: String(e?.message || e), ...(e?.label ? { label: e.label } : {}) } });
  }
});

await mkdir(DATA_DIR, { recursive: true });
await loadIdem();
server.listen(PORT, "0.0.0.0", () => console.log(`[browser-worker] listening on ${PORT}`));
