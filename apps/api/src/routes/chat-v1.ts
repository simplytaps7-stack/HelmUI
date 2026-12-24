import { Router } from "express";
import { and, asc, desc, eq, notInArray } from "drizzle-orm";
import { resolveOwnedThread } from "../lib/thread-access.js";
import { RISKY_LABEL, terminalWindow, TERMINAL_BLOCKED, agentDesktopClicks, agentDesktopTypes, computerRunLimiter } from "../lib/computer-guard.js";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { getDb } from "../db/client.js";
import { actionAudits, actions, activityEntries, agentIdentities, browserSessionEvents, browserSessions, chatRunEvents, chatRuns, threadMessages, threads } from "../db/schema.js";
import { runLeadCommand } from "../lib/sb-lead-commands.js";
import { actorFor } from "../lib/sb-leads.js";
import { installSbPlaybooks } from "../lib/sb-ops.js";
import { newId } from "../lib/ids.js";
import { env, aiConfig } from "../config/env.js";
import { aiComplete, assertAiBudget } from "../lib/ai.js";
import { toolResultForModel, UNTRUSTED_SYSTEM_RULE } from "../lib/untrusted.js";
import { assertPublicUrl } from "../lib/net-guard.js";
import { collectSources, toolSummary, type Source } from "../lib/run-trace.js";
import { domainInstructions } from "../lib/domain-packs.js";

// The app pointer never presses decisions that belong to the user (web/src/agentPointer.ts has the same list).
const POINTER_BLOCKED = /\b(approve|deny|reject|send|delete|remove|pay|purchase|confirm|sign ?out|log ?out|disconnect|revoke)\b/i;

// Single-quote for bash: nothing inside is expanded ($(), backticks, $VAR).
const shq = (v: string) => `'${v.replace(/'/g, "'\\''")}'`;
import { workerFetch } from "../lib/browser-worker.js";
import { kdeControl } from "../lib/kde-control.js";
import { computeActionHash } from "./actions.js";
import { executeAgentTool, listAgentToolManifests, MAINTENANCE_TOOLS, agentToolNames as registryToolNames } from "./agent-tools.js";
import { captureAutoBrowserAction, ensureAutoRecording } from "../lib/auto-record.js";
import { cacheGet, cacheSet, cacheDel, playbookCacheKey } from "../lib/playbook-cache.js";
import { chatResponseCacheGet, chatResponseCacheKey, chatResponseCacheSet } from "../lib/chat-response-cache.js";
import { and as and2, desc as desc2, eq as eq2, ilike } from "drizzle-orm";
import { playbookVersions, playbooks } from "../db/schema.js";
import { startWorkflowRun, getOwnedRun, runDto, getOwnedPlaybook } from "../lib/workflow-runs.js";
import { withProvenance, provenanceDto } from "../lib/provenance.js";

export const chatV1Router = Router();

const runSchema = z.object({
  threadId: z.string().min(1),
  prompt: z.string().min(1).max(20000),
  computeMode: z.enum(["browser","desktop"]).optional(),
}).strict();

const activeRuns = new Map<string, AbortController>();
const runEventBuffers = new Map<string, Array<{ id: number; event: string; data: unknown }>>();
function bufferEvent(runId: string, id: number, event: string, data: unknown) {
  const arr = runEventBuffers.get(runId) || [];
  arr.push({ id, event, data });
  if (arr.length > 500) arr.splice(0, arr.length - 500);
  runEventBuffers.set(runId, arr);
}

async function assertThread(userId: string, threadId: string) {
  const thread = await resolveOwnedThread(userId, threadId);
  if (!thread) throw new AppError({ code: "not_found", message: "Thread not found", status: 404, retryable: false });
  return thread;
}

function sse(res: import("express").Response, event: string, data: unknown, id?: string | number) {
  if (id !== undefined) res.write(`id: ${id}\n`);
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

type UiCard = Record<string, unknown> & { kind?: string; type?: string };

async function desktopApproval(userId: string, sessionId: string, type: string, label: string, input: Record<string, unknown>, cards: any[]) {
  const action = await recordAction(userId, `Desktop: press "${label.slice(0, 60)}"`, "computer.click", { mode: "desktop", sessionId, label, input });
  cards.push({ type:"review", actionId: action.id });
  return { cards, result: { ok:true, sessionId, type, status: "awaiting_review", actionId: action.id, note: `"${label}" is a final action; it runs once the user approves it.` } };
}
async function recordAction(userId: string, title: string, kind: string, data: Record<string, unknown>) {
  const now = new Date();
  const hash = computeActionHash(userId, kind, data);
  const row = { id: newId("action"), userId, title, kind, data, status: "awaiting_review", hash, account: null, result: null, error: null, expiresAt: new Date(Date.now()+24*60*60*1000), decidedAt: null, createdAt: now, updatedAt: now } as any;
  await getDb().insert(actions).values(row);
  await getDb().insert(actionAudits).values({ id: newId("aa"), actionId: row.id, userId, event: "created", idempotencyKey: null, requestHash: hash, detail: { kind } }).onConflictDoNothing();
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `Review requested: ${title}`, detail: "Action is awaiting your review.", status: "awaiting_review", actionId: row.id, taskId: null, metadata: { kind } });
  return row;
}

async function createBrowserSession(userId: string, threadId: string, url: string, mode: "browser"|"desktop", title?: string) {
  if (url) await assertPublicUrl(url);
  const now = new Date();
  const id = mode === "desktop" ? newId("dks") : newId("brs");
  const row = { id, userId, threadId, mode, provider: mode==="desktop" ? "kde-desktop" : "playwright-worker", status: "starting", controlState: "agent", title: title?.trim() || (mode==="desktop"?"Desktop session":"Browser session"), url, screenshotArtifactId: null, lastError: null, metadata: {}, createdAt: now, updatedAt: now, closedAt: null } as any;
  await getDb().insert(browserSessions).values(row);
  await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId: id, userId, kind: "created", title: "Session created", detail: url, metadata: { mode, provider: row.provider }, createdAt: now });
  if (mode === "browser") {
    const wf = await workerFetch("/sessions", { method: "POST", body: JSON.stringify({ id, url: url || "about:blank" }) });
    if (wf.ok) {
      const ws: any = (wf.body as any).session || {};
      await getDb().update(browserSessions).set({ status: ws.status || "active", title: ws.title || row.title, url: ws.url || url, updatedAt: new Date(), lastError: null }).where(eq(browserSessions.id, id));
    } else {
      const err = (wf.body as any)?.error || { code: "worker_error", message: "Browser worker unavailable", retryable: wf.status >= 500 || wf.status === 503 };
      await getDb().update(browserSessions).set({ status: "error", lastError: err, updatedAt: new Date() }).where(eq(browserSessions.id, id));
      await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId: id, userId, kind: "error", title: "Session create failed", detail: String(err.message || "Worker error"), metadata: { mode, status: wf.status, error: err }, createdAt: new Date() });
    }
  } else {
    const wake = await kdeControl("/info");
    if (wake.ok) {
      await getDb().update(browserSessions).set({ status: "active", lastError: null, updatedAt: new Date() }).where(eq(browserSessions.id, id));
      const cmd = url
        ? `export DISPLAY=:1; nohup xdg-open ${shq(url)} >/tmp/desktop-open.log 2>&1 &`
        : "true";
      if (cmd !== "true") {
        const bash = await kdeControl("/bash", { method: "POST", body: JSON.stringify({ command: cmd, timeout: 15 }) });
        if (!bash.ok) {
          const err = (bash.body as any)?.error || { code: "kde_error", message: "Desktop command failed", retryable: true };
          await getDb().update(browserSessions).set({ status: "error", lastError: err, updatedAt: new Date() }).where(eq(browserSessions.id, id));
          await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId: id, userId, kind: "error", title: "Desktop session command failed", detail: String(err.message || "KDE error"), metadata: { mode, status: bash.status, error: err }, createdAt: new Date() });
        }
      }
    } else {
      const err = (wake.body as any)?.error || { code: "kde_unavailable", message: "KDE control unavailable", retryable: true };
      await getDb().update(browserSessions).set({ status: "error", lastError: err, updatedAt: new Date() }).where(eq(browserSessions.id, id));
      await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId: id, userId, kind: "error", title: "Desktop session unavailable", detail: String(err.message || "KDE unavailable"), metadata: { mode, status: wake.status, error: err }, createdAt: new Date() });
    }
  }
  try { await ensureAutoRecording({ userId, sessionId: id, sessionMode: mode, sessionTitle: row.title, sessionUrl: url }); } catch {}
  const [saved] = await getDb().select().from(browserSessions).where(eq(browserSessions.id, id)).limit(1);
  return saved;
}

const agentToolDefs: any[] = listAgentToolManifests().filter((t) => !MAINTENANCE_TOOLS.has(t.name)).map((t) => ({
  type: "function",
  function: { name: t.name, description: `[Agent tool] ${t.description}${t.requiresApproval ? " (requires approval; creates Step 3 action, no direct side effect)." : ""}`, parameters: t.inputSchema },
}));

const uiToolDefs: any[] = [
  { type:"function", function:{ name:"show_choice_card", description:"Render interactive choice card in chat.", parameters:{ type:"object", properties:{ title:{type:"string"}, options:{type:"array", items:{type:"object", properties:{id:{type:"string"},label:{type:"string"},description:{type:"string"}}, required:["id","label"]}} }, required:["title","options"] } } },
  { type:"function", function:{ name:"show_form_card", description:"Render a form card for structured user input.", parameters:{ type:"object", properties:{ title:{type:"string"}, submitLabel:{type:"string"}, fields:{type:"array", items:{type:"object", properties:{name:{type:"string"},label:{type:"string"},type:{type:"string",enum:["text","email","number","textarea"]},placeholder:{type:"string"},required:{type:"boolean"}}, required:["name","label"]}} }, required:["title","fields"] } } },
  { type:"function", function:{ name:"show_buttons_card", description:"Render quick action buttons that send prompts back to chat.", parameters:{ type:"object", properties:{ title:{type:"string"}, buttons:{type:"array", items:{type:"object", properties:{id:{type:"string"},label:{type:"string"},variant:{type:"string",enum:["primary","secondary","danger"]},prompt:{type:"string"}}, required:["id","label"]}} }, required:["buttons"] } } },
  { type:"function", function:{ name:"show_table_card", description:"Render a table.", parameters:{ type:"object", properties:{ title:{type:"string"}, columns:{type:"array", items:{type:"string"}}, rows:{type:"array", items:{type:"array", items:{}}} }, required:["columns","rows"] } } },
  { type:"function", function:{ name:"show_chart_card", description:"Render a simple bar/line chart.", parameters:{ type:"object", properties:{ title:{type:"string"}, chartType:{type:"string",enum:["bar","line"]}, labels:{type:"array",items:{type:"string"}}, values:{type:"array",items:{type:"number"}} }, required:["labels","values"] } } },
  { type:"function", function:{ name:"show_progress_card", description:"Render progress indicator.", parameters:{ type:"object", properties:{ title:{type:"string"}, value:{type:"number"}, max:{type:"number"}, status:{type:"string"}, detail:{type:"string"} }, required:["title","value"] } } },
  { type:"function", function:{ name:"open_browser_session", description:"Open a real browser/desktop session and render live interactive browser preview card. Uses selected mode.", parameters:{ type:"object", properties:{ url:{type:"string"}, mode:{type:"string",enum:["browser","desktop"]}, title:{type:"string"} }, required:["url"] } } },
  { type:"function", function:{ name:"browser_action", description:"Run a deterministic Playwright browser action in an existing browser session (brs_*). Use after open_browser_session. Supports navigate/click/text/key/scroll/wait/select/navigate_back/navigate_forward/screenshot/read. Actions are recorded for workflow draft.", parameters:{ type:"object", properties:{ sessionId:{type:"string"}, type:{type:"string",enum:["navigate","click","text","key","scroll","wait","select","navigate_back","navigate_forward","screenshot","read"]}, url:{type:"string"}, x:{type:"number"}, y:{type:"number"}, text:{type:"string"}, key:{type:"string"}, deltaY:{type:"number"}, ms:{type:"number"}, selector:{type:"string"}, value:{type:"string"} }, required:["sessionId","type"] } } },
  { type:"function", function:{ name:"desktop_action", description:"Run a deterministic desktop action in an existing desktop session. Primary for agent-desktop semantic control; falls back to KDE primitives. Use snapshot via agent_desktop args ['snapshot','-i','--compact'] then act on refs, then verify. Never type into a terminal window: use type bash (approval-gated).", parameters:{ type:"object", properties:{ sessionId:{type:"string"}, type:{type:"string",enum:["open_url","click","type","key","scroll","wait","screenshot","move","drag","wait_for","observe","launch","bash","clipboard_get","clipboard_set","window_focus","windows","agent_desktop"]}, url:{type:"string"}, x:{type:"number"}, y:{type:"number"}, from_x:{type:"number"}, from_y:{type:"number"}, to_x:{type:"number"}, to_y:{type:"number"}, text:{type:"string"}, key:{type:"string"}, deltaY:{type:"number"}, seconds:{type:"number"}, ms:{type:"number"}, command:{type:"string"}, timeout:{type:"number"}, name:{type:"string"}, contains:{type:"string"}, args:{type:"array",items:{type:["string","number"]}}, mode:{type:"string",enum:["auto","session","fresh"]}, target:{type:"string",description:"Required for click and agent_desktop clicks: the visible label of what you click. Final actions (Submit, Pay, Send, Delete, Confirm...) wait for the user's approval."} }, required:["sessionId","type"] } } },
  { type:"function", function:{ name:"desktop_workflow", description:"Create/manage a deterministic desktop workflow recording (screenshots + optional video) for the active desktop session.", parameters:{ type:"object", properties:{ sessionId:{type:"string"}, op:{type:"string",enum:["start","step","stop","status","list"]}, name:{type:"string"}, label:{type:"string"}, note:{type:"string"}, video:{type:"boolean"}, fps:{type:"number"} }, required:["sessionId","op"] } } },
  { type:"function", function:{ name:"create_approval_action", description:"Create a backend approval action and render approval card. Sensitive/external actions must use this.", parameters:{ type:"object", properties:{ title:{type:"string"}, kind:{type:"string",enum:["email.send","calendar.create","calendar.update","calendar.delete"]}, data:{type:"object"} }, required:["title","kind","data"] } } },
  { type:"function", function:{ name:"control_app", description:"Operate the Helm app for the user like a mouse, with a visible pointer in their browser: open a screen, click a button/tab/link by its visible label, type into a field (by its label or placeholder), scroll, or point at something to show where it is. Screens: chat, activity, workflow, apps, settings, mail, calendar, files, computer, goals, ideas, tasks, memory, connections, today, overview, business areas, AI workflows, clients, sales, finance, operations, team, meetings, reports. It never presses Approve/Deny/Send/Delete/Pay/Sign out: tell the user to press those. Up to 10 steps.", parameters:{ type:"object", properties:{ steps:{ type:"array", items:{ type:"object", properties:{ action:{type:"string",enum:["open","click","type","scroll","point"]}, target:{type:"string"}, text:{type:"string"} }, required:["action"] } } }, required:["steps"] } } },
  { type:"function", function:{ name:"show_plan", description:"Before a multi-step job (checks, reports, several tools), show the plan as numbered steps so the user sees what will happen. Then do the steps.", parameters:{ type:"object", properties:{ title:{type:"string"}, steps:{type:"array", items:{type:"string"}} }, required:["title","steps"] } } },
  ...agentToolDefs,
];

async function executeUiTool(name: string, args: any, ctx: { userId: string; threadId: string; computeMode: "browser"|"desktop" }) {
  const cards: any[] = [];
  // Step 11 agent tool registry (real backend execution / approval-gated side effects)
  if (registryToolNames.has(name)) {
    const out = await executeAgentTool({ userId: ctx.userId, name, input: (args && typeof args === 'object') ? args : {} });
    const actionId = (out as any)?.output?.action?.id || (out as any)?.actionId;
    if (actionId) cards.push({ type: "review", actionId });
    // Core tools may return ready-made cards (e.g. run_check results); show them and keep them out of the model's context.
    const outCards = (out as any)?.output?.cards;
    if (Array.isArray(outCards)) { cards.push(...outCards.slice(0, 5)); delete (out as any).output.cards; }
    return { cards, result: out };
  }
  if (name === "control_app") {
    const steps = (Array.isArray(args.steps) ? args.steps : []).slice(0, 10).map((x: any) => ({ action: String(x?.action || ""), target: String(x?.target ?? "").slice(0, 120), ...(x?.text != null ? { text: String(x.text).slice(0, 2000) } : {}) }))
      .filter((x: any) => ["open", "click", "type", "scroll", "point"].includes(x.action));
    if (!steps.length) return { cards, result: { ok:false, error: { code:"no_steps", message:"control_app needs at least one valid step" } } };
    const blocked = steps.find((x: any) => x.action !== "type" && POINTER_BLOCKED.test(x.target));
    if (blocked) return { cards, result: { ok:false, error: { code:"user_decision", message:`"${blocked.target}" is a decision the user makes; ask them to press it.` } } };
    cards.push({ type:"ui", card:{ kind:"pointer", id: newId("ptr"), steps } });
    return { cards, result: { ok:true, queued: steps.length, note:"The steps run in the user's browser with a visible pointer; it stops at anything it cannot find." } };
  }
  if (name === "show_plan") {
    const steps = (Array.isArray(args.steps) ? args.steps : []).slice(0, 12).map((x: any) => String(x).slice(0, 200));
    cards.push({ type:"ui", card:{ kind:"progress", title:String(args.title||"Plan"), value:0, max:steps.length||1, status:"planned", detail:`${steps.length} steps`, steps } });
    return { cards, result: { ok:true, planned: steps.length } };
  }
  if (name === "show_choice_card") cards.push({ type:"ui", card:{ kind:"choice", title:String(args.title||"Choose"), options:Array.isArray(args.options)?args.options.slice(0,8).map((o:any,i:number)=>({id:String(o.id||`opt${i+1}`),label:String(o.label||`Option ${i+1}`),description:o.description?String(o.description):undefined})):[] } });
  else if (name === "show_form_card") cards.push({ type:"ui", card:{ kind:"form", title:String(args.title||"Form"), submitLabel: args.submitLabel?String(args.submitLabel):"Submit", fields:Array.isArray(args.fields)?args.fields.slice(0,12).map((f:any)=>({name:String(f.name||"field"),label:String(f.label||f.name||"Field"),type:["text","email","number","textarea"].includes(f.type)?f.type:"text",placeholder:f.placeholder?String(f.placeholder):undefined,required:!!f.required})):[] } });
  else if (name === "show_buttons_card") cards.push({ type:"ui", card:{ kind:"buttons", title: args.title?String(args.title):undefined, buttons:Array.isArray(args.buttons)?args.buttons.slice(0,8).map((b:any,i:number)=>({id:String(b.id||`btn${i+1}`),label:String(b.label||`Button ${i+1}`),variant:["primary","secondary","danger"].includes(b.variant)?b.variant:"secondary",prompt:b.prompt?String(b.prompt):undefined})):[] } });
  else if (name === "show_table_card") cards.push({ type:"ui", card:{ kind:"table", title: args.title?String(args.title):undefined, columns:Array.isArray(args.columns)?args.columns.map((c:any)=>String(c)).slice(0,12):[], rows:Array.isArray(args.rows)?args.rows.slice(0,30).map((r:any)=>Array.isArray(r)?r.slice(0,12):[r]):[] } });
  else if (name === "show_chart_card") cards.push({ type:"ui", card:{ kind:"chart", title: args.title?String(args.title):undefined, chartType: args.chartType==="line"?"line":"bar", labels:Array.isArray(args.labels)?args.labels.map((l:any)=>String(l)).slice(0,20):[], values:Array.isArray(args.values)?args.values.map((v:any)=>Number(v)||0).slice(0,20):[] } });
  else if (name === "show_progress_card") cards.push({ type:"ui", card:{ kind:"progress", title:String(args.title||"Progress"), value:Number(args.value)||0, max: args.max==null?100:Number(args.max)||100, status: args.status?String(args.status):undefined, detail: args.detail?String(args.detail):undefined } });
  else if (name === "open_browser_session") {
    const raw = String(args.url || args.query || args.prompt || "").trim();
    let url = raw;
    if (!/^https?:\/\//i.test(url)) {
      if (/hacker\s*news|hn/i.test(raw)) url = "https://news.ycombinator.com";
      else if (/chart|graph|plot|dashboard/i.test(raw)) url = "https://quickchart.io/chart?c={type:'bar',data:{labels:['A','B','C'],datasets:[{label:'Demo',data:[12,19,7]}]}}";
      else if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(raw)) url = `https://${raw}`;
      else if (raw) url = `https://www.google.com/search?q=${encodeURIComponent(raw)}`;
      else throw new Error("Invalid url");
    }
    const mode = ctx.computeMode;
    const session = await createBrowserSession(ctx.userId, ctx.threadId, url, mode, args.title?String(args.title):undefined);
    if (session) cards.push({ type:"browser", browserId: session.id });
    if (/chart|graph|plot/i.test(raw)) cards.push({ type:"ui", card:{ kind:"chart", title:"Chart", chartType:"bar", labels:["A","B","C","D"], values:[12,19,7,15] } });
    return { cards, result: { ok:true, sessionId: session?.id, mode, url } };
  }
  else if (name === "browser_action") {
    const sessionId = String(args.sessionId || "").trim();
    const type = String(args.type || "").trim();
    if (!sessionId || !type) throw new Error("sessionId and type are required");
    const [session] = await getDb().select().from(browserSessions).where(and(eq(browserSessions.id, sessionId), eq(browserSessions.userId, ctx.userId))).limit(1);
    if (!session) throw new Error("Browser session not found");
    if (session.mode !== "browser") throw new Error("browser_action requires a Playwright browser session (brs_*)");
    if (session.controlState === "human" || session.status === "human_control") {
      return { cards, result: { ok:false, error: { code:"human_control", message:"Session is under human control" } } };
    }
    const inputTypes = new Set(["click","text","key","scroll","wait","select","navigate_back","navigate_forward"]);
    let wf: any;
    if (type === "navigate") {
      const url = String(args.url || "").trim();
      if (!/^https?:\/\//i.test(url)) throw new Error("navigate requires http(s) url");
      wf = await workerFetch(`/sessions/${encodeURIComponent(sessionId)}/navigate`, { method: "POST", body: JSON.stringify({ url }) });
      if (wf.ok) {
        const ws: any = (wf.body as any).session || {};
        await getDb().update(browserSessions).set({ url: ws.url || url, title: ws.title || session.title, status: ws.status || "active", updatedAt: new Date(), lastError: null }).where(eq(browserSessions.id, sessionId));
        await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId, userId: ctx.userId, kind: "navigated", title: "Navigated", detail: ws.url || url, metadata: { actor: "agent" }, createdAt: new Date() });
        try { await captureAutoBrowserAction({ userId: ctx.userId, sessionId, action: { action: "navigate", url }, result: wf.body, ok: true }); } catch {}
      }
    } else if (inputTypes.has(type)) {
      const body: any = { type, actor: "agent" };
      for (const k of ["x","y","text","key","deltaY","ms","selector","value","url"]) if ((args as any)[k] !== undefined) body[k] = (args as any)[k];
      wf = await workerFetch(`/sessions/${encodeURIComponent(sessionId)}/input`, { method: "POST", body: JSON.stringify(body) });
      if (wf.ok) {
        const ws: any = (wf.body as any).session || {};
        await getDb().update(browserSessions).set({ url: ws.url || session.url, title: ws.title || session.title, status: ws.status || session.status, updatedAt: new Date(), lastError: null }).where(eq(browserSessions.id, sessionId));
        await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId, userId: ctx.userId, kind: "input", title: "Input applied", detail: type, metadata: { input: body, actor: "agent" }, createdAt: new Date() });
        try { await captureAutoBrowserAction({ userId: ctx.userId, sessionId, action: { action: type, ...body }, result: wf.body, ok: true }); } catch {}
      }
    } else if (type === "screenshot") {
      wf = await workerFetch(`/sessions/${encodeURIComponent(sessionId)}/screenshot`);
      if (wf.ok) {
        await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId, userId: ctx.userId, kind: "screenshot", title: "Screenshot captured", detail: undefined, metadata: { actor: "agent" }, createdAt: new Date() });
        try { await captureAutoBrowserAction({ userId: ctx.userId, sessionId, action: { action: "screenshot" }, result: { ok: true, contentType: (wf as any).contentType || "image/png" }, ok: true }); } catch {}
      }
    } else if (type === "read") {
      wf = await workerFetch(`/sessions/${encodeURIComponent(sessionId)}/read`);
    } else {
      throw new Error("Unsupported browser action");
    }
    if (!wf.ok && (wf.body as any)?.error?.code === "needs_approval") {
      const label = String((wf.body as any).error.label || "final action");
      const input: any = { type, actor: "agent" };
      for (const k of ["x","y","key"]) if ((args as any)[k] !== undefined) input[k] = (args as any)[k];
      const action = await recordAction(ctx.userId, `Browser: press "${label.slice(0, 60)}"`, "computer.click", { mode: "browser", sessionId, label, input });
      cards.push({ type:"review", actionId: action.id });
      return { cards, result: { ok:true, sessionId, type, status: "awaiting_review", actionId: action.id, note: `"${label}" is a final action; it runs once the user approves it.` } };
    }
    if (!wf.ok) {
      const err = (wf.body as any)?.error || { code: "browser_action_failed", message: "Browser action failed", retryable: true };
      await getDb().update(browserSessions).set({ status: "error", lastError: err, updatedAt: new Date() }).where(eq(browserSessions.id, sessionId));
      return { cards, result: { ok:false, sessionId, type, error: err } };
    }
    if (type === "screenshot") return { cards, result: { ok:true, sessionId, type, contentType: (wf as any).contentType || "image/png", bytes: Buffer.isBuffer(wf.body) ? (wf.body as Buffer).length : undefined } };
    if (type === "read") {
      const body = (wf.body && typeof wf.body === "object") ? (wf.body as any) : {};
      const text = String(body.text || body.content || JSON.stringify(body)).slice(0, 8000);
      return { cards, result: { ok:true, sessionId, type, page: { url: body.url, title: body.title }, text } };
    }
    return { cards, result: { ok:true, sessionId, type, session: (wf.body as any)?.session ?? null } };
  }
  else if (name === "desktop_action") {
    const sessionId = String(args.sessionId || "").trim();
    const type = String(args.type || "").trim();
    if (!sessionId || !type) throw new Error("sessionId and type are required");
    const [session] = await getDb().select().from(browserSessions).where(and(eq(browserSessions.id, sessionId), eq(browserSessions.userId, ctx.userId), eq(browserSessions.mode, "desktop"))).limit(1);
    if (!session) throw new Error("Desktop session not found");
    if (session.controlState === "human" || session.status === "human_control") {
      return { cards, result: { ok:false, error: { code:"human_control", message:"Session is under human control" } } };
    }
    const body: any = { ...args, type, actor: "agent" };
    // deterministic primary path hint: agent_desktop args => /agent-desktop/cmd; others => KDE primitives
    let r: any;
    if (type === "open_url") {
      const url = String(args.url || "");
      if (!/^https?:\/\//i.test(url)) throw new Error("open_url requires http(s) url");
      await assertPublicUrl(url);
      const cmd = `export DISPLAY=:1; nohup xdg-open ${shq(url)} >/tmp/desktop-open.log 2>&1 &`;
      r = await kdeControl("/bash", { method: "POST", body: JSON.stringify({ command: cmd, timeout: 15 }) });
      if (r.ok) await getDb().update(browserSessions).set({ url, status: "active", updatedAt: new Date(), lastError: null }).where(eq(browserSessions.id, sessionId));
    } else if (type === "click") {
      // shortcut: desktop clicks are checked by the label the AI names (x/y alone has no label); upgrade: read the accessibility element at x,y.
      const target = String(args.target || "").trim();
      if (!target) return { cards, result: { ok:false, sessionId, type, error: { code:"target_required", message:"Say what you are clicking: pass target = the visible label of the button/field." } } };
      if (RISKY_LABEL.test(target)) return await desktopApproval(ctx.userId, sessionId, type, target, { x: args.x, y: args.y, button: args.button || "left" }, cards);
      r = await kdeControl("/click", { method: "POST", body: JSON.stringify({ x: args.x, y: args.y, button: args.button || "left" }) });
    } else if (type === "type" || type === "key") {
      const win = await terminalWindow();
      if (win) return { cards, result: { ok:false, sessionId, type, error: TERMINAL_BLOCKED(win) } };
      r = type === "type"
        ? await kdeControl("/type", { method: "POST", body: JSON.stringify({ text: args.text || "" }) })
        : await kdeControl("/key", { method: "POST", body: JSON.stringify({ key: args.key || "" }) });
    } else if (type === "scroll") {
      r = await kdeControl("/scroll", { method: "POST", body: JSON.stringify({ deltaY: args.deltaY || 0, x: args.x, y: args.y }) });
    } else if (type === "wait") {
      const seconds = typeof args.seconds === "number" ? args.seconds : ((Number(args.ms) || 500) / 1000);
      r = await kdeControl("/wait", { method: "POST", body: JSON.stringify({ seconds }) });
    } else if (type === "wait_for") {
      r = await kdeControl("/wait_for", { method: "POST", body: JSON.stringify({ name: args.name, contains: args.contains, timeout: args.timeout, gone: args.gone, appear: args.appear }) });
    } else if (type === "move") {
      r = await kdeControl("/move", { method: "POST", body: JSON.stringify({ x: args.x, y: args.y }) });
    } else if (type === "drag") {
      r = await kdeControl("/drag", { method: "POST", body: JSON.stringify({ from_x: args.from_x, from_y: args.from_y, to_x: args.to_x, to_y: args.to_y, button: args.button || "left" }) });
    } else if (type === "observe") {
      r = await kdeControl("/observe");
    } else if (type === "launch" || type === "bash") {
      // Arbitrary shell on the desktop is high risk: it waits for the user's approval instead of running now.
      const command = String(args.command || "").trim();
      if (!command) throw new Error("command is required");
      const action = await recordAction(ctx.userId, `Run on desktop: ${command.slice(0, 80)}`, "desktop.command", { op: type, command, timeout: Math.min(120, Math.max(1, Number(args.timeout) || 30)), sessionId } /* seconds, 1..120 like the desktop accepts */);
      cards.push({ type:"review", actionId: action.id });
      return { cards, result: { ok:true, sessionId, type, status: "awaiting_review", actionId: action.id, note: "Command not run yet: it runs once the user approves it." } };
    } else if (type === "clipboard_get") {
      r = await kdeControl("/clipboard");
    } else if (type === "clipboard_set") {
      r = await kdeControl("/clipboard", { method: "POST", body: JSON.stringify({ text: args.text || "" }) });
    } else if (type === "window_focus") {
      r = await kdeControl("/window/focus", { method: "POST", body: JSON.stringify({ id: args.window_id || args.id, name: args.window_name || args.name }) });
    } else if (type === "windows") {
      r = await kdeControl("/windows");
    } else if (type === "agent_desktop") {
      const cmdArgs = Array.isArray(args.args) ? args.args : [];
      if (agentDesktopClicks(cmdArgs)) {
        const target = String(args.target || "").trim();
        if (!target) return { cards, result: { ok:false, sessionId, type, error: { code:"target_required", message:"Say what you are clicking: pass target = the visible label from the snapshot." } } };
        if (RISKY_LABEL.test(target) || RISKY_LABEL.test(cmdArgs.join(" "))) return await desktopApproval(ctx.userId, sessionId, type, target, { agentDesktopArgs: cmdArgs, mode: args.mode || "auto" }, cards);
      }
      if (agentDesktopTypes(cmdArgs)) {
        const win = await terminalWindow();
        if (win) return { cards, result: { ok:false, sessionId, type, error: TERMINAL_BLOCKED(win) } };
      }
      r = await kdeControl("/agent-desktop/cmd", { method: "POST", body: JSON.stringify({ args: cmdArgs, timeout: args.timeout, mode: args.mode || "auto" }) });
    } else if (type === "screenshot") {
      r = await kdeControl("/screenshot?pointer=1");
    } else {
      throw new Error("Unsupported desktop action");
    }
    await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId, userId: ctx.userId, kind: "input", title: "Desktop action", detail: type, metadata: { action: body, ok: r.ok, status: r.status }, createdAt: new Date() });
    await getDb().update(browserSessions).set({ status: r.ok ? "active" : "error", updatedAt: new Date(), lastError: r.ok ? null : ((r.body as any)?.error || { code: "desktop_action_failed", message: "Desktop action failed", retryable: true }) }).where(eq(browserSessions.id, sessionId));
    if (!r.ok) return { cards, result: { ok:false, sessionId, type, error: (r.body as any)?.error || r.body, fallback: "Use KDE primitive action (click/type/key/bash) if agent_desktop semantic action failed." } };
    // Screenshots are base64 PNGs (~100k+ chars): sending them as text blows the token cap and the model cannot see them anyway.
    const out = r.body && typeof r.body === "object" ? Object.fromEntries(Object.entries(r.body as any).map(([k, v]) => typeof v === "string" && v.length > 4000 ? [k, `[${k} omitted: ${v.length} chars; the user sees the live desktop. Use observe, windows or agent_desktop snapshot to read the screen.]`] : [k, v])) : r.body;
    const outJson = JSON.stringify(out ?? null);
    // shortcut: long results (accessibility snapshots) are cut to 6k chars to stay under the per-turn token cap; upgrade to ref-aware trimming if the AI misses elements.
    return { cards, result: { ok:true, sessionId, type, result: outJson.length > 6000 ? `${outJson.slice(0, 6000)} …[truncated ${outJson.length - 6000} chars]` : out } };
  }
  else if (name === "desktop_workflow") {
    const sessionId = String(args.sessionId || "").trim();
    const op = String(args.op || "").trim();
    if (!sessionId || !op) throw new Error("sessionId and op are required");
    const [session] = await getDb().select().from(browserSessions).where(and(eq(browserSessions.id, sessionId), eq(browserSessions.userId, ctx.userId), eq(browserSessions.mode, "desktop"))).limit(1);
    if (!session) throw new Error("Desktop session not found");
    let r: any;
    if (op === "start") r = await kdeControl("/workflow/start", { method: "POST", body: JSON.stringify({ name: args.name, video: args.video ?? true, fps: args.fps ?? 10 }) });
    else if (op === "step") r = await kdeControl("/workflow/step", { method: "POST", body: JSON.stringify({ label: args.label, note: args.note }) });
    else if (op === "stop") r = await kdeControl("/workflow/stop", { method: "POST", body: JSON.stringify({}) });
    else if (op === "status") r = await kdeControl("/workflow/status");
    else if (op === "list") r = await kdeControl("/workflows");
    else throw new Error("Unsupported workflow op");
    await getDb().insert(browserSessionEvents).values({ id: newId("bse"), sessionId, userId: ctx.userId, kind: "workflow", title: `Workflow ${op}`, detail: String(args.name || args.label || ""), metadata: { op, ok: r.ok, status: r.status }, createdAt: new Date() });
    if (!r.ok) return { cards, result: { ok:false, sessionId, op, error: (r.body as any)?.error || r.body } };
    return { cards, result: { ok:true, sessionId, op, result: r.body } };
  }
  else if (name === "create_approval_action") {
    const kind = String(args.kind||"");
    if (!["email.send","calendar.create","calendar.update","calendar.delete"].includes(kind)) throw new Error("Unsupported action kind");
    const data = (args.data && typeof args.data==="object") ? args.data as Record<string,unknown> : {};
    // An approval card the executor cannot carry out (no recipient, no date, no event id) only misleads the user: refuse it here.
    const need: Record<string, string[]> = { "email.send": ["to","subject"], "calendar.create": ["title","start"], "calendar.update": ["eventId"], "calendar.delete": ["eventId"] };
    const missing = need[kind].filter(f => !(f === "eventId" ? (data.eventId || data.id) : (Array.isArray(data[f]) ? (data[f] as unknown[]).length : String(data[f] ?? "").trim())));
    if (missing.length) throw new Error(`${kind} needs ${missing.join(", ")} in data. This tool is only for email and calendar; desktop commands go through desktop_action (bash/launch).`);
    const action = await recordAction(ctx.userId, String(args.title||"Approval required"), kind, data);
    cards.push({ type:"review", actionId: action.id });
    return { cards, result: { ok:true, actionId: action.id, status: action.status } };
  }
  return { cards, result: { ok:true } };
}
chatV1Router.post("/runs", requireAuth, validateBody(runSchema), async (req, res, next) => {
  const userId = req.user!.id;
  const body = req.body as z.infer<typeof runSchema>;
  try {
    body.threadId = (await assertThread(userId, body.threadId)).id; // "main" is an alias: store under the real main thread id
    const now = new Date();
    const runId = newId("run");
    const promptMessageId = newId("msg");
    const assistantMessageId = newId("msg");

    await getDb().insert(threadMessages).values({
      id: promptMessageId, threadId: body.threadId, userId, role: "user", text: body.prompt, cards: [], toolTrace: [], runId, createdAt: now, updatedAt: now,
    });
    await getDb().insert(threadMessages).values({
      id: assistantMessageId, threadId: body.threadId, userId, role: "assistant", text: "", cards: [], toolTrace: [], runId, createdAt: new Date(now.getTime() + 1), updatedAt: new Date(now.getTime() + 1),
    });
    await getDb().insert(chatRuns).values({
      id: runId, threadId: body.threadId, userId, status: "running", model: aiConfig.model, provider: aiConfig.provider,
      promptMessageId, assistantMessageId, startedAt: now, createdAt: now,
    });
    await getDb().update(threads).set({ updatedAt: now }).where(eq(threads.id, body.threadId));

    const wantsStream = String(req.headers.accept || "").includes("text/event-stream");
    const controller = new AbortController();
    activeRuns.set(runId, controller);
    const cards: any[] = [];
    let full = "";
    let seq = 0;
    const nextId = () => ++seq;
    const emit = (event: string, data: unknown) => {
      const id = nextId();
      bufferEvent(runId, id, event, data);
      if (wantsStream) sse(res, event, data, id);
      void getDb().insert(chatRunEvents).values({ id: newId("crev"), runId, userId, seq: id, event, data: (data ?? {}) as any, createdAt: new Date() }).catch(() => {});
    };
    const heartbeat = wantsStream ? setInterval(() => { try { res.write(`: ping\n\n`); } catch {} }, 15000) : null;
    const persistMessageState = async (text: string) => {
      await getDb().update(threadMessages).set({ text, cards, updatedAt: new Date() }).where(eq(threadMessages.id, assistantMessageId));
    };
    const finalize = async (status: string, text: string, error?: Record<string, unknown> | null) => {
      if (heartbeat) clearInterval(heartbeat);
      activeRuns.delete(runId);
      await persistMessageState(text);
      await getDb().update(chatRuns).set({ status, error: error ?? null, finishedAt: new Date() }).where(eq(chatRuns.id, runId));
    };
    const pushCard = async (card: any) => {
      cards.push(card);
      await persistMessageState(full);
      if (wantsStream) emit("message.card", { runId, assistantMessageId, card });
    };

    // Deterministic Step 11 tool execution for explicit chat commands (works even without LLM key).
    const tryDeterministicTool = async (): Promise<{ handled: boolean; text?: string }> => {
      const p = body.prompt.trim();
      const m = p.match(/^\/tool\s+([a-z_]+)\s*([\s\S]*)$/i);
      let name = "";
      let input: any = {};
      if (m) {
        name = m[1].toLowerCase();
        const rest = (m[2] || "").trim();
        if (rest) { try { input = JSON.parse(rest); } catch { return { handled: true, text: `Invalid JSON for /tool ${name}. Use: /tool ${name} {"key":"value"}` }; } }
      } else {
        const lower = p.toLowerCase();
        const saveRun = p.match(/^save\s+(?:workflow\s+)?run\s+([A-Za-z0-9_-]+)(?:\s+as\s+playbook)?\s*$/i);
        const goal = p.match(/^(?:create\s+goal|goal)\s*[:\-]\s*(.+)$/i) || p.match(/^create\s+goal\s+(.+)$/i);
        const remember = p.match(/^remember\s*[:\-]?\s+(.+)$/i);
        const search = p.match(/^(?:search\s+email|find\s+email)\s*[:\-]?\s+(.+)$/i);
        const open = p.match(/^open\s+(today|chat|activity|ideas|goals|apps|mail|calendar|computer|files|workflow|workflows|playbooks)\s*$/i);
        if (saveRun) {
          try {
            const run = await getOwnedRun(userId, saveRun[1]);
            if (run.status !== "succeeded") return { handled: true, text: `Run ${run.id} is ${run.status}; only succeeded runs can be saved as a draft playbook.` };
            const pb = await getOwnedPlaybook(userId, run.playbookId);
            const [ver] = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId), eq(playbookVersions.version, run.playbookVersion))).limit(1);
            if (!ver) return { handled: true, text: `Playbook version not found for run ${run.id}.` };
            const now = new Date();
            const playbookId = newId("pb");
            const pname = `${ver.name || pb.name} (from run)`.slice(0, 240);
            const description = ver.description || pb.description || `Saved from successful run ${run.id}`;
            const steps = (Array.isArray(ver.steps) ? ver.steps : []).map((s:any, i:number) => ({ ...(s && typeof s === "object" ? s : {}), id: String(s?.id || `step_${i+1}`) }));
            await getDb().insert(playbooks).values({ id: playbookId, userId, name: pname, description, status: "active", latestVersion: 1, metadata: { sourceRunId: run.id, sourcePlaybookId: pb.id, sourceVersion: ver.version, savedFromRun: true }, createdAt: now, updatedAt: now } as any);
            const versionRow = { id: newId("pbv"), playbookId, userId, version: 1, name: pname, description, status: "draft" as const, steps, metadata: { sourceRunId: run.id, sourcePlaybookId: pb.id, sourceVersion: ver.version, savedFromRun: true }, createdAt: now };
            await getDb().insert(playbookVersions).values(versionRow as any);
            cacheDel(playbookCacheKey(userId));
            await pushCard({ type: 'ui', card: { kind: 'buttons', title: `Saved draft playbook: ${pname}`, buttons: [{ id: 'open-workflows', label: 'Open Workflows', variant: 'primary', openSection: 'workflow' }] } });
            return { handled: true, text: `Saved successful run ${run.id} as draft playbook \"${pname}\" (v1). Draft only; not published.` };
          } catch (e:any) {
            return { handled: true, text: `Save run failed: ${e?.message || String(e)}` };
          }
        }
        if (goal) { name = "create_goal"; input = { title: goal[1].trim() }; }
        else if (/^(list\s+goals|show\s+goals)$/i.test(lower)) { name = "list_goals"; input = {}; }
        else if (/^(list\s+tasks|show\s+tasks)$/i.test(lower)) { name = "list_tasks"; input = {}; }
        else if (search) { name = "search_email"; input = { q: search[1].trim() }; }
        else if (remember) { const v = remember[1].trim(); const parts = v.split(/\s*[:=]\s*/); input = parts.length > 1 ? { key: parts[0].trim().slice(0,120), value: parts.slice(1).join(":").trim() } : { key: "note", value: v }; name = "remember"; }
        else if (open) { name = "open_screen"; input = { screen: open[1].toLowerCase().replace(/s$/, '') === 'workflow' ? 'workflow' : open[1].toLowerCase() }; }
      }
      if (!name) return { handled: false };
      try {
        const out: any = await executeAgentTool({ userId, name, input });
        const actionId = out?.output?.action?.id || out?.actionId;
        if (actionId) await pushCard({ type: "review", actionId });
        const summary = out?.status === "approval_required"
          ? `Executed ${name}. Approval required (action ${actionId}) before any external side effect.`
          : `Executed ${name}.\n\nResult:\n${JSON.stringify(out.output ?? out, null, 2)}`;
        return { handled: true, text: summary };
      } catch (e: any) {
        return { handled: true, text: `Tool ${name} failed: ${e?.message || String(e)}` };
      }
    };

    const isExplicitPlaybookGenerationRequest = (prompt: string): string | null => {
      const raw = prompt.trim();
      if (!raw || raw.length > 300) return null;
      // Explicit reusable workflow intent only. Ordinary "create X" / questions are excluded.
      const patterns: RegExp[] = [
        /^(?:create|make|build|generate|save)\s+(?:a\s+)?(?:reusable\s+)?(?:workflow\s+playbook|playbook\s+workflow|workflow|playbook)\s*(?:for|to|that)\s+(.+)$/i,
        /^(?:turn|convert)\s+(?:this|that)\s+into\s+(?:a\s+)?(?:reusable\s+)?(?:workflow\s+playbook|playbook\s+workflow|workflow|playbook)\s*(?::|-)?\s*(.*)$/i,
        /^(?:save|make)\s+this\s+(?:as\s+)?(?:a\s+)?(?:reusable\s+)?(?:workflow\s+playbook|playbook\s+workflow|workflow|playbook)\s*(?::|-)?\s*(.*)$/i,
      ];
      for (const re of patterns) {
        const m = raw.match(re);
        if (m) return (m[1] || raw).trim().slice(0, 160) || raw.slice(0, 160);
      }
      return null;
    };

    const inferDraftStepsFromPrompt = (goal: string) => {
      const g = goal.toLowerCase();
      const steps: any[] = [];
      let n = 1;
      const add = (step: any) => steps.push({ id: `step_${n++}`, ...step });
      if (/(goal|goals)/.test(g)) add({ kind: 'api', title: 'List goals', inputs: { tool: 'list_goals', input: {} } });
      if (/(task|tasks)/.test(g)) add({ kind: 'api', title: 'List tasks', inputs: { tool: 'list_tasks', input: {} } });
      if (/(email|mail|inbox)/.test(g)) add({ kind: 'api', title: 'Search email', inputs: { tool: 'search_email', input: { q: goal.slice(0, 80) } } });
      if (/(calendar|event|meeting|schedule)/.test(g)) add({ kind: 'api', title: 'Propose calendar event (approval required)', inputs: { tool: 'propose_event', input: { title: goal.slice(0, 80) } }, requiresApproval: true });
      if (!steps.length) {
        add({ kind: 'api', title: 'Collect context (list tasks)', inputs: { tool: 'list_tasks', input: {} } });
        add({ kind: 'api', title: 'Collect context (list goals)', inputs: { tool: 'list_goals', input: {} } });
      }
      add({ kind: 'approval', title: 'Review outcome before reuse', requiresApproval: true, inputs: { reason: `Review draft workflow result for: ${goal.slice(0, 120)}` } });
      return steps.slice(0, 8);
    };

    const tryPlaybookGenerationFastPath = async (): Promise<{ handled: boolean; text?: string }> => {
      const raw = body.prompt.trim();
      const goal = isExplicitPlaybookGenerationRequest(raw);
      if (!goal) return { handled: false };

      const norm = (v:string)=>v.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
      const goalNorm = norm(goal);
      const existing = await getDb().select().from(playbooks).where(eq(playbooks.userId, userId)).orderBy(desc(playbooks.updatedAt)).limit(200);
      const dup = existing.find((p:any) => {
        const meta = (p.metadata && typeof p.metadata === 'object') ? p.metadata as any : {};
        const sameOrigin = meta.origin === 'autonomous_chat';
        const sameGoal = norm(String(meta.sourcePrompt || meta.goal || '')) === goalNorm;
        const sameName = norm(String(p.name || '')) === norm(`Workflow: ${goal}`);
        return sameOrigin && (sameGoal || sameName);
      });
      if (dup) {
        await pushCard({ type: 'ui', card: { kind: 'buttons', title: `Draft playbook already exists: ${dup.name}`, buttons: [{ id: 'open-workflows', label: 'Open Playbooks', variant: 'primary', openSection: 'workflow' }, { id: 'run-existing', label: 'Run existing', prompt: `run ${dup.name}` }] } });
        return { handled: true, text: `Reusable draft already exists for this request: "${dup.name}" (v${dup.latestVersion || 1}). Open Playbooks to edit/run it instead of creating a duplicate.` };
      }

      const now = new Date();
      const playbookId = newId('pb');
      const name = `Workflow: ${goal}`.slice(0, 120);
      const description = `Draft generated from explicit chat request. Review before run/publish.`;
      const steps = inferDraftStepsFromPrompt(goal);
      const metaBase = { origin: 'autonomous_chat', createdBy: userId, sourceChatThreadId: body.threadId, sourceMessageId: promptMessageId, sourcePrompt: raw.slice(0, 1000) };
      const pbMeta = withProvenance({ ...metaBase, generatedFromChat: true, goal }, { origin: 'autonomous_chat', createdBy: userId, sourceChatThreadId: body.threadId, sourceMessageId: promptMessageId });
      const verMeta = withProvenance({ ...metaBase, generatedFromChat: true, goal, draft: true }, { origin: 'autonomous_chat', createdBy: userId, sourceChatThreadId: body.threadId, sourceMessageId: promptMessageId, sourcePlaybookId: playbookId, sourceVersion: 1 });
      await getDb().insert(playbooks).values({ id: playbookId, userId, name, description, status: 'active', latestVersion: 1, metadata: pbMeta, createdAt: now, updatedAt: now } as any);
      await getDb().insert(playbookVersions).values({ id: newId('pbv'), playbookId, userId, version: 1, name, description, status: 'draft', steps, metadata: verMeta, createdAt: now } as any);
      cacheDel(playbookCacheKey(userId));

      await pushCard({ type: 'ui', card: { kind: 'table', title: 'Draft playbook generated (not executed)', columns: ['Field', 'Value'], rows: [['Playbook', name], ['Version', 'v1 (draft)'], ['Origin', 'autonomous_chat'], ['Steps', String(steps.length)], ['Mode', 'explicit request only']] } });
      await pushCard({ type: 'ui', card: { kind: 'buttons', title: 'Next actions', buttons: [{ id: 'open-workflows', label: 'Open Playbooks', variant: 'primary', openSection: 'workflow' }, { id: 'run-draft', label: 'Run draft', prompt: `run ${name}` }] } });
      return { handled: true, text: `Created draft playbook "${name}" (v1, origin=autonomous_chat) from your explicit request. It was saved before execution. Open Playbooks to review/edit it, then run when ready.` };
    };

    const tryPlaybookFastPath = async (): Promise<{ handled: boolean; text?: string; done?: boolean }> => {
      const raw = body.prompt.trim();
      const m = raw.match(/^(?:run|execute|playbook|run playbook|execute playbook|\/?workflow)\s*[:\-]?\s+(.+)$/i);
      // "run S5: client ..., items ..." names a Small Business workflow by its code; the rest of the message is its input.
      const code = raw.match(/^(?:run|execute|\/?workflow)\s+([sl]\d{1,2})\b/i)?.[1]?.toUpperCase();
      const coded = code ? (await installSbPlaybooks(userId, [code]))[0] : undefined;
      const nameQuery = (m ? m[1] : raw).trim().replace(/^["']|["']$/g, "");
      if (!coded && (!nameQuery || nameQuery.length > 160)) return { handled: false };
      // only fast-path explicit run commands or exact-ish name matches
      if (!coded && !m && /\s/.test(nameQuery) && nameQuery.split(/\s+/).length > 8) return { handled: false };
      const cacheKey = playbookCacheKey(userId);
      let rows = cacheGet<any[]>(cacheKey);
      if (!rows) {
        rows = await getDb().select().from(playbooks).where(eq(playbooks.userId, userId)).orderBy(desc(playbooks.updatedAt)).limit(200);
        cacheSet(cacheKey, rows, 30_000);
      }
      if (!rows.length) return { handled: false };
      const norm = (v:string)=>v.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
      const q = norm(nameQuery);
      const match = (coded && rows.find((p:any)=>p.id===coded.id)) || rows.find((p:any)=>norm(p.name)===q) || (m ? rows.find((p:any)=>norm(p.name).includes(q) || q.includes(norm(p.name))) : null);
      if (!match) return { handled: false };
      // prefer published latest version, else latest version
      const verKey = `${cacheKey}:v:${match.id}`;
      let ver = cacheGet<any>(verKey);
      if (!ver) {
        const versions = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, match.id), eq(playbookVersions.userId, userId))).orderBy(desc(playbookVersions.version)).limit(20);
        ver = versions.find((v:any)=>v.status==='published') || versions[0] || null;
        if (ver) cacheSet(verKey, ver, 30_000);
      }
      if (!ver) return { handled: true, text: `Playbook "${match.name}" has no saved version to run.` };
      const { run, created } = await startWorkflowRun({ userId, playbookId: match.id, version: ver.version, input: { source: 'chat-fast-path', prompt: raw }, idempotencyKey: `chat:${runId}:${match.id}:${ver.version}` });
      // Open the stream before pushCard writes card events, otherwise headers are already sent.
      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        emit("run.started", { runId, threadId: body.threadId, assistantMessageId });
      }
      // Live card: the client subscribes to /v1/workflow-runs/:id/events and re-reads the run on every event.
      await pushCard({ type: 'ui', card: { kind: 'workflow_run', runId: String(run.id), title: `${match.name} · v${ver.version}`, created } });
      await pushCard({ type: 'ui', card: { kind: 'buttons', title: 'Workflow actions', buttons: [{ id: 'open-workflows', label: 'Open Workflows', variant: 'primary', openSection: 'workflow' }, { id: 'run-again', label: 'Run again', prompt: `run ${match.name}` }] } });

      const terminal = new Set(['succeeded','failed','cancelled']);
      const base = `${created ? 'Started' : 'Reused'} playbook "${match.name}" v${ver.version} (${ver.status}) directly (deterministic fast path, no LLM planning).\nRun: ${(run as any).id}\nOpen Workflows to watch live timeline/evidence.`;
      full = base + `\nStatus: ${(run as any).status}`;
      if (wantsStream) {
        emit("message.delta", { runId, assistantMessageId, delta: full });
        await getDb().update(threadMessages).set({ text: full, cards, updatedAt: new Date() }).where(eq(threadMessages.id, assistantMessageId));
      }

      const started = Date.now();
      let last = String((run as any).status || '');
      let latest: any = run;
      while (Date.now() - started < 60_000) {
        const row = await getOwnedRun(userId, String((run as any).id));
        latest = runDto(row as any);
        const stepStates = Array.isArray(latest.stepStates) ? latest.stepStates : [];
        const done = stepStates.filter((s:any)=>['succeeded','failed','skipped','cancelled'].includes(String(s?.status))).length;
        const running = stepStates.find((s:any)=>s?.status==='running') || stepStates.find((s:any)=>s?.status==='waiting_approval') || null;
        const line = `Status: ${latest.status} (${done}/${stepStates.length}${running ? `, current: ${running.title||running.id} ${running.status}` : ''})`;
        if (line !== last) {
          last = line;
          const delta = `\n${line}`;
          full += delta;
          if (wantsStream) emit('message.delta', { runId, assistantMessageId, delta });
          await getDb().update(threadMessages).set({ text: full, cards, updatedAt: new Date() }).where(eq(threadMessages.id, assistantMessageId));
        }
        if (terminal.has(String(latest.status)) || running?.status === 'waiting_approval') break; // the live card carries the Approve button
        await new Promise((r) => setTimeout(r, 1500));
      }

      const finalStatus = String((latest as any)?.status || (run as any)?.status || 'running');
      if (!last.includes(finalStatus)) {
        const tail = `\nFinal status: ${finalStatus}`;
        full += tail;
        if (wantsStream) emit('message.delta', { runId, assistantMessageId, delta: tail });
      }
      if (finalStatus === 'succeeded') {
        await pushCard({ type: 'ui', card: { kind: 'buttons', title: 'Run succeeded', buttons: [{ id: 'save-run-playbook', label: 'Save as playbook', variant: 'primary', prompt: `save run ${String((latest as any)?.id || (run as any).id)} as playbook` }, { id: 'open-workflows', label: 'Open Workflows', openSection: 'workflow' }] } });
      }
      await getDb().update(threadMessages).set({ text: full, cards, updatedAt: new Date() }).where(eq(threadMessages.id, assistantMessageId));

      if (wantsStream) {
        await finalize('succeeded', full);
        emit('message.completed', { runId, assistantMessageId, text: full, cards });
        emit('run.completed', { runId, status: 'succeeded' });
        res.end();
        return { handled: true, done: true, text: full };
      }
      await finalize('succeeded', full);
      res.status(201).json({ run: { id: runId, status: 'succeeded', threadId: body.threadId, assistantMessageId }, message: { id: assistantMessageId, role: 'assistant', text: full, cards } });
      return { handled: true, done: true, text: full };
    };

    const tryLeadCommand = async (): Promise<{ handled: boolean; text?: string; done?: boolean }> => {
      const r = await runLeadCommand(await actorFor(userId), body.prompt);
      if (!r) return { handled: false };
      if (r.card) await pushCard({ type: "ui", card: r.card });
      return { handled: true, text: r.text };
    };

    const command = await tryLeadCommand();
    const fast = command.handled ? command : await tryPlaybookFastPath();
    if (fast.handled) {
      if ((fast as any).done) return;
      const text = fast.text || "Done.";
      full = text;
      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        emit("run.started", { runId, threadId: body.threadId, assistantMessageId });
        emit("message.delta", { runId, assistantMessageId, delta: text });
        await finalize("succeeded", text);
        emit("message.completed", { runId, assistantMessageId, text, cards });
        emit("run.completed", { runId, status: "succeeded" });
        return res.end();
      }
      await finalize("succeeded", text);
      return res.status(201).json({ run: { id: runId, status: "succeeded", threadId: body.threadId, assistantMessageId }, message: { id: assistantMessageId, role: "assistant", text, cards } });
    }

    const generatedPlaybook = await tryPlaybookGenerationFastPath();
    if (generatedPlaybook.handled) {
      const text = generatedPlaybook.text || "Done.";
      full = text;
      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        emit("run.started", { runId, threadId: body.threadId, assistantMessageId });
        // emit card events for any cards pushed before headers (buffered in DB/memory already; send now)
        for (const card of cards) emit("message.card", { runId, assistantMessageId, card });
        emit("message.delta", { runId, assistantMessageId, delta: text });
        await finalize("succeeded", text);
        emit("message.completed", { runId, assistantMessageId, text, cards });
        emit("run.completed", { runId, status: "succeeded" });
        return res.end();
      }
      await finalize("succeeded", text);
      return res.status(201).json({ run: { id: runId, status: "succeeded", threadId: body.threadId, assistantMessageId }, message: { id: assistantMessageId, role: "assistant", text, cards } });
    }

    const deterministic = await tryDeterministicTool();
    if (deterministic.handled) {
      const text = deterministic.text || "Done.";
      full = text;
      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        emit("run.started", { runId, threadId: body.threadId, assistantMessageId });
        emit("message.delta", { runId, assistantMessageId, delta: text });
        await finalize("succeeded", text);
        emit("message.completed", { runId, assistantMessageId, text, cards });
        emit("run.completed", { runId, status: "succeeded" });
        return res.end();
      }
      await finalize("succeeded", text);
      return res.status(201).json({ run: { id: runId, status: "succeeded", threadId: body.threadId, assistantMessageId }, message: { id: assistantMessageId, role: "assistant", text, cards } });
    }

    const cacheKey = chatResponseCacheKey(userId, body.prompt, (body.computeMode === "desktop" ? "desktop" : "browser"));
    const cachedSafe = chatResponseCacheGet<{ text: string; cards: any[] }>(cacheKey);
    if (cachedSafe && typeof cachedSafe.text === "string") {
      const text = cachedSafe.text;
      const cachedCards = Array.isArray(cachedSafe.cards) ? cachedSafe.cards : [];
      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        emit("run.started", { runId, threadId: body.threadId, assistantMessageId });
        emit("message.delta", { runId, assistantMessageId, delta: text });
        for (const card of cachedCards) await pushCard(card);
        await finalize("succeeded", text);
        emit("message.completed", { runId, assistantMessageId, text, cards: cachedCards });
        emit("run.completed", { runId, status: "succeeded" });
        return res.end();
      }
      for (const card of cachedCards) cards.push(card);
      await finalize("succeeded", text);
      return res.status(201).json({ run: { id: runId, status: "succeeded", threadId: body.threadId, assistantMessageId }, message: { id: assistantMessageId, role: "assistant", text, cards: cachedCards } });
    }

    if (!aiConfig.apiKey) {
      const text = `I received your request: ${body.prompt}\n\nAI provider is not configured on the backend, so this is a persisted scripted response.`;
      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        emit("run.started", { runId, threadId: body.threadId, assistantMessageId });
        let sent = "";
        const chunks = text.match(/[\s\S]{1,24}/g) || [text];
        try {
          for (const delta of chunks) {
            if (controller.signal.aborted) {
              const abortErr = new Error("AbortError");
              abortErr.name = "AbortError";
              throw abortErr;
            }
            sent += delta;
            emit("message.delta", { runId, assistantMessageId, delta });
            await new Promise((resolve) => setTimeout(resolve, 60));
          }
          await finalize("succeeded", text);
          chatResponseCacheSet(cacheKey, { text, cards: [] }, 120_000);
          emit("message.completed", { runId, assistantMessageId, text, cards: [] });
          emit("run.completed", { runId, status: "succeeded" });
        } catch (err) {
          if (controllerAborted(err) || controller.signal.aborted) {
            await finalize("cancelled", sent, null);
            emit("run.cancelled", { runId, status: "cancelled" });
            return res.end();
          }
          throw err;
        }
        return res.end();
      }
      await finalize("succeeded", text);
      chatResponseCacheSet(cacheKey, { text, cards: [] }, 120_000);
      return res.status(201).json({ run: { id: runId, status: "succeeded", threadId: body.threadId, assistantMessageId }, message: { id: assistantMessageId, role: "assistant", text, cards: [] } });
    }

    const identity = (await getDb().select().from(agentIdentities).where(eq(agentIdentities.userId, userId)).limit(1))[0];
    const agentName = String(identity?.name || "Helm").trim() || "Helm";
    const agentTone = String((identity as any)?.tone || "warm").trim() || "warm";
    const agentPov = String((identity as any)?.pov || "").trim();
    const liveMode = body.computeMode === "desktop" ? "desktop" : "browser";
    // The model can only act on a session it knows the id of; give it the newest live one for the chosen mode.
    const [liveSession] = await getDb().select({ id: browserSessions.id }).from(browserSessions)
      .where(and(eq(browserSessions.userId, userId), eq(browserSessions.mode, liveMode), notInArray(browserSessions.status, ["closed", "error"])))
      .orderBy(desc(browserSessions.updatedAt)).limit(1);
    const systemPrompt = [
      `You are ${agentName}, the user's personal AI assistant in Helm.`,
      liveSession ? `Open ${liveMode} session: ${liveSession.id}. Use this sessionId for ${liveMode === "desktop" ? "desktop_action/desktop_workflow" : "browser_action"} (for desktop: observe or screenshot first, then act, then verify).` : "",
      "Only say a task is done after a tool result confirms it; if you did not run a tool or it failed, say so plainly.",
      `Tone: ${agentTone}.`,
      agentPov ? `Point of view / personality instructions: ${agentPov}` : "",
      "Use tools when they match the request. Step 11 real task tools (execute directly when asked): create_goal, list_goals, list_tasks, read_email, search_email, draft_email, remember, open_screen. propose_event creates an approval-gated calendar action (no direct calendar mutation) and you must say approval is required. track_website is not implemented. For UI cards use show_* tools. For browser/desktop requests call open_browser_session. For Playwright browser sessions (brs_*) use browser_action to navigate/click/type/key/scroll/wait/select/read/screenshot in sequence. For desktop control use desktop_action/desktop_workflow. For sensitive/external actions also use create_approval_action when appropriate; never claim external side effects are done without approval flow. Keep text concise and report actual tool results.",
      "For leads, clients, meetings, proposals, invoices, suppliers, contracts and reports use the lead_*, invoice_*, vendor_*, contract* and business_* tools. Get sums and prices only from their results. Messages they prepare wait for approval: say 'ready for your approval', never 'sent'.",
      "Format replies as short plain Markdown (bold, lists). Never output HTML tags or buttons; suggest follow-ups as plain text.",
      UNTRUSTED_SYSTEM_RULE,
      "For jobs with 3 or more steps, call show_plan first, then carry out the steps.",
      await domainInstructions(),
    ].filter(Boolean).join(" ");

    await assertAiBudget({ userId, threadId: body.threadId }); // refuse before streaming starts, so the client gets a clean 429
    if (wantsStream) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      emit("run.started", { runId, threadId: body.threadId, assistantMessageId });
    }

    const turn = { tokens: 0 };
    const history = await getDb().select().from(threadMessages)
      .where(and(eq(threadMessages.threadId, body.threadId), eq(threadMessages.userId, userId)))
      .orderBy(desc(threadMessages.createdAt)).limit(20);
    const messages: any[] = [
      { role: "system", content: systemPrompt },
      ...history.reverse().filter(m => m.role === "user" || m.role === "assistant").map(m => ({ role: m.role as "user" | "assistant", content: m.text })),
    ];
    const computeMode = (body.computeMode === "desktop" ? "desktop" : "browser") as "browser" | "desktop";
    // full declared above
    let hadToolCalls = false;
    let step = 0;
    const runSources: Source[] = [];
    const computerLimit = computerRunLimiter();
    let computerFocus = false; // after the first desktop/browser step, only send those tools: the full toolbox is ~9k tokens per round
    const computerTools = uiToolDefs.filter((t: any) => ["desktop_action", "desktop_workflow", "browser_action", "create_approval_action"].includes(t.function?.name));
    for (let round = 0; round < 8; round++) { // desktop tasks need look -> act -> verify rounds
      let completion: any;
      try {
        completion = await aiComplete({ messages, tools: computerFocus ? computerTools : uiToolDefs, tool_choice: "auto" }, { userId, threadId: body.threadId, runId, purpose: "chat", signal: controller.signal, turn });
      } catch (e: any) {
        if (e instanceof AppError && (e.code === "budget_exceeded" || e.code === "ai_unavailable")) { full = `I had to stop: ${e.message}`; await persistMessageState(full); if (wantsStream) emit("message.delta", { runId, assistantMessageId, delta: full }); break; }
        throw e;
      }
      const msg: any = completion.choices[0]?.message || {};
      if (msg.tool_calls?.length) {
        hadToolCalls = true; // tool replies must never be served from the response cache
        if (msg.tool_calls.some((tc: any) => /^(desktop_|browser_action)/.test(tc.function?.name || ""))) computerFocus = true;
        messages.push(msg);
        for (const tc of msg.tool_calls) {
          let args: any = {};
          try { args = JSON.parse(tc.function?.arguments || "{}"); } catch {}
          const tool = tc.function?.name || "";
          const stepNo = ++step, t0 = Date.now();
          hadToolCalls = true;
          emit("tool.started", { runId, assistantMessageId, step: stepNo, tool, summary: toolSummary(tool, args) });
          const stop = computerLimit(tool, args);
          if (stop) {
            emit("tool.completed", { runId, assistantMessageId, step: stepNo, tool, ok: false, ms: 0, error: { code: "computer_limit", message: stop } });
            messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify({ ok:false, error: { code: "computer_limit", message: stop } }) });
            continue;
          }
          try {
            const out = await executeUiTool(tool, args, { userId, threadId: body.threadId, computeMode: (body.computeMode === "desktop" ? "desktop" : "browser") as "browser" | "desktop" });
            for (const card of out.cards || []) await pushCard(card);
            const ok = (out.result as any)?.ok !== false;
            const sources = collectSources(tool, args, out.result);
            for (const s of sources) if (!runSources.some((x) => x.type === s.type && x.id === s.id)) runSources.push(s);
            emit("tool.completed", { runId, assistantMessageId, step: stepNo, tool, ok, ms: Date.now() - t0, sources, ...(ok ? {} : { error: (out.result as any)?.error ?? null }) });
            messages.push({ role: "tool", tool_call_id: tc.id, content: toolResultForModel(tool, out.result || { ok:true }) });
          } catch (e:any) {
            emit("tool.completed", { runId, assistantMessageId, step: stepNo, tool, ok: false, ms: Date.now() - t0, error: { message: e?.message || String(e) } });
            messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify({ ok:false, error: e?.message || String(e) }) });
          }
        }
        continue;
      }
      full = String(msg.content || "");
      if (full) { await persistMessageState(full); if (wantsStream) emit("message.delta", { runId, assistantMessageId, delta: full }); }
      break;
    }
    if (!full && hadToolCalls) {
      // Out of rounds with only tool calls: ask once more, without tools, for an honest summary of what happened.
      try {
        const sum: any = await aiComplete({ messages: [...messages, { role: "user", content: "Stop using tools. In 1-3 sentences, say what you actually did and what is still not done, based only on the tool results above." }], tools: computerFocus ? computerTools : uiToolDefs, tool_choice: "none" }, { userId, threadId: body.threadId, runId, purpose: "chat", signal: controller.signal, turn });
        full = String(sum.choices[0]?.message?.content || "");
      } catch { /* fall through to the plain notice */ }
      if (full) { await persistMessageState(full); if (wantsStream) emit("message.delta", { runId, assistantMessageId, delta: full }); }
    }
    const finalText = full || (cards.length ? "Rendered interactive UI." : hadToolCalls ? "I ran some steps but could not confirm the result. Please check and try again." : "No reply came back, so nothing is confirmed. Please try again.");
    if (runSources.length) emit("run.sources", { runId, assistantMessageId, sources: runSources });
    await finalize("succeeded", finalText);
    if (!hadToolCalls && cards.length === 0) chatResponseCacheSet(cacheKey, { text: finalText, cards: [] }, 120_000);
    if (wantsStream) {
      sse(res, "message.completed", { runId, assistantMessageId, text: finalText, cards });
      emit("run.completed", { runId, status: "succeeded" });
      return res.end();
    }
    return res.status(201).json({ run: { id: runId, status: "succeeded", threadId: body.threadId, assistantMessageId }, message: { id: assistantMessageId, role: "assistant", text: finalText, cards } });
  } catch (err) {
    if (controllerAborted(err)) {
      if (String(req.headers.accept || "").includes("text/event-stream")) return res.end();
      return res.status(200).json({ ok: true, status: "cancelled" });
    }
    next(err);
  }
});

function controllerAborted(err: unknown) {
  return err instanceof Error && (err.name === "AbortError" || /abort/i.test(err.message));
}

chatV1Router.post("/:runId/cancel", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const runId = String(req.params.runId);
    const [run] = await getDb().select().from(chatRuns).where(and(eq(chatRuns.id, runId), eq(chatRuns.userId, userId))).limit(1);
    if (!run) return next(new AppError({ code: "not_found", message: "Run not found", status: 404, retryable: false }));
    if (run.status === "cancelled" || run.status === "succeeded" || run.status === "failed") {
      return res.json({ run: { id: run.id, status: run.status } });
    }
    activeRuns.get(runId)?.abort();
    activeRuns.delete(runId);
    await getDb().update(chatRuns).set({ status: "cancelled", finishedAt: new Date() }).where(eq(chatRuns.id, runId));
    res.json({ run: { id: runId, status: "cancelled" } });
  } catch (err) { next(err); }
});

chatV1Router.get("/runs/:runId", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const runId = String(req.params.runId);
    const [run] = await getDb().select().from(chatRuns).where(and(eq(chatRuns.id, runId), eq(chatRuns.userId, userId))).limit(1);
    if (!run) return next(new AppError({ code: "not_found", message: "Run not found", status: 404, retryable: false }));
    const wantsStream = String(req.headers.accept || "").includes("text/event-stream");
    if (!wantsStream) return res.json({ run });
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    const lastEventId = Number(req.header("Last-Event-ID") || req.query.lastEventId || 0);
    let buf = runEventBuffers.get(runId) || [];
    if (buf.length === 0) {
      const rows = await getDb().select().from(chatRunEvents).where(and(eq(chatRunEvents.runId, runId), eq(chatRunEvents.userId, userId))).orderBy(asc(chatRunEvents.seq)).limit(1000);
      buf = rows.map((r) => ({ id: r.seq, event: r.event, data: (r.data ?? {}) as any }));
    }
    for (const ev of buf) {
      if (ev.id > lastEventId) sse(res, ev.event, ev.data, ev.id);
    }
    if (["succeeded","failed","cancelled"].includes(String(run.status))) {
      sse(res, "run.snapshot", { runId, status: run.status }, (buf[buf.length-1]?.id || 0) + 1);
      return res.end();
    }
    res.write(`: ping\n\n`);
    sse(res, "run.snapshot", { runId, status: run.status }, (buf[buf.length-1]?.id || 0) + 1);
    return res.end();
  } catch (err) { next(err); }
});

















