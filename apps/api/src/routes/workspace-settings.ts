// M32 settings center + reset/retention: read-only overview, reset with preview -> confirm -> audit, optional weekly performance reset.
// Reset never deletes business or audit records: chat sessions are archived (kept, just hidden), only read notifications are removed.
import { Router } from "express";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, agentIdentities, userPreferences, users } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { aiConfig, aiLimits, env, isFreeModelRoute, FREE_ROUTE_WARNING } from "../config/env.js";
import { aiUsageToday } from "../lib/ai.js";
import { newId } from "../lib/ids.js";
import { getOrCreatePreferences } from "./shell.js";
import { getLeadSettings } from "./re-leads.js";

export const workspaceSettingsRouter = Router();
const SCOPES = ["session", "workspace", "full", "performance"] as const;
type Scope = (typeof SCOPES)[number];
const WEEK_MS = 7 * 86_400_000;
const LIVE_RUN = `('queued','running','pending','waiting_approval')`;
const rows = (r: any) => (r?.rows ?? r) as any[];
const n = async (q: ReturnType<typeof sql>) => Number(rows(await getDb().execute(q))[0]?.n ?? 0);

// Threads a reset may archive: not main, not already archived, no run still in flight, not kept; "performance" only touches ones idle 7+ days.
function threadFilter(userId: string, scope: Scope, keep: string[]) {
  const idle = scope === "performance" ? sql` and t.updated_at < now() - interval '7 days'` : sql``;
  const kept = keep.length ? sql` and t.id not in (${sql.join(keep.map((k) => sql`${k}`), sql`, `)})` : sql``;
  return sql`t.user_id = ${userId} and t.is_main = false and t.archived = false${idle}${kept}
    and not exists (select 1 from chat_runs r where r.thread_id = t.id and r.status in ${sql.raw(LIVE_RUN)})
    and not exists (select 1 from agent_runs a where a.thread_id = t.id and a.status in ${sql.raw(LIVE_RUN)})`;
}
const notifFilter = (userId: string, scope: Scope) => sql`user_id = ${userId} and read = true${scope === "performance" ? sql` and created_at < now() - interval '7 days'` : sql``}`;

export async function resetPreview(userId: string, scope: Scope, keep: string[] = []) {
  const reset: { what: string; count?: number }[] = [
    { what: "Chat sessions archived (kept in the database, hidden from the list)", count: await n(sql`select count(*)::int n from threads t where ${threadFilter(userId, scope, keep)}`) },
  ];
  if (scope !== "session") reset.push({ what: "Read notifications removed", count: await n(sql`select count(*)::int n from notifications where ${notifFilter(userId, scope)}`) });
  if (scope === "workspace" || scope === "full") reset.push({ what: "This browser's saved view settings (alerts toggle, selected run)" });
  if (scope === "full") reset.push({ what: "Lead automation back to defaults (send window, caps, routing and automation rules, pause); CRM and WhatsApp connection settings stay" }, { what: "Theme and auto-recording back to defaults (workspace role stays)" });
  const kept = [
    { what: "Main chat, chats with a run in progress, and chats you chose to keep", count: await n(sql`select count(*)::int n from threads t where t.user_id = ${userId} and t.archived = false`) - reset[0].count! },
    { what: "Leads, deals, properties and team", count: await n(sql`select (select count(*) from re_leads where user_id = ${userId}) + (select count(*) from re_deals where user_id = ${userId}) + (select count(*) from re_properties where user_id = ${userId}) + (select count(*) from re_team_members where user_id = ${userId}) as n`) },
    { what: "Approvals and actions (pending ones stay pending)", count: await n(sql`select count(*)::int n from actions where user_id = ${userId}`) },
    { what: "Audit trail and activity history", count: await n(sql`select count(*)::int n from activity_entries where user_id = ${userId}`) },
    { what: "Workflow runs, recordings and playbooks", count: await n(sql`select (select count(*) from workflow_runs where user_id = ${userId}) + (select count(*) from playbooks where user_id = ${userId}) as n`) },
    { what: "Memory: agent identity, skills, AI usage ledger" },
    { what: "Account, sign-in and connected apps" },
    { what: "Unread notifications" },
  ];
  return { scope, reset, kept };
}

export async function applyReset(userId: string, scope: Scope, keep: string[] = [], by: "user" | "schedule" = "user") {
  const db = getDb();
  const archived = rows(await db.execute(sql`update threads t set archived = true, updated_at = now() where ${threadFilter(userId, scope, keep)} returning t.id`)).length;
  const removed = scope === "session" ? 0 : rows(await db.execute(sql`delete from notifications where ${notifFilter(userId, scope)} returning id`)).length;
  const prefs = await getOrCreatePreferences(userId);
  const m: Record<string, unknown> = { ...((prefs as any).maintenance ?? {}) };
  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (scope === "full") {
    const ls = (prefs.leadSettings ?? {}) as Record<string, unknown>;
    set.leadSettings = Object.fromEntries(["crmWebhookUrl", "crmProvider", "whatsappTemplate"].filter((k) => k in ls).map((k) => [k, ls[k]]));
    set.leadAutomationPaused = false; set.theme = "paper"; set.autoWorkflowRecording = false;
  }
  const at = new Date().toISOString();
  if (scope === "performance") m.lastPerformanceResetAt = at; else { m.lastResetAt = at; m.lastResetScope = scope; }
  set.maintenance = m;
  await db.update(userPreferences).set(set as any).where(eq(userPreferences.userId, userId));
  const detail = `${archived} chat session${archived === 1 ? "" : "s"} archived, ${removed} read notification${removed === 1 ? "" : "s"} removed${scope === "full" ? ", lead automation and theme back to defaults" : ""}. Nothing deleted from leads, deals, approvals, runs or audit.`;
  await db.insert(activityEntries).values({ id: newId("act"), userId, title: scope === "performance" ? "Weekly performance reset ran" : `Workspace reset (${scope})`, detail, status: "info", taskId: null, actionId: null,
    metadata: { kind: "workspace_reset", scope, by, archived, removedNotifications: removed } } as any);
  return { scope, archived, removedNotifications: removed, detail, at };
}

/** Worker: users who turned on the weekly performance reset and are due (7+ days since the last one). */
export async function runDuePerformanceResets() {
  // claim first (stamp the time) so two workers never reset the same user twice
  const due = rows(await getDb().execute(sql`update user_preferences set maintenance = jsonb_set(maintenance, '{lastPerformanceResetAt}', to_jsonb(now()::text))
    where user_id in (select user_id from user_preferences where (maintenance->>'performanceReset')::boolean is true
      and coalesce((maintenance->>'lastPerformanceResetAt')::timestamptz, 'epoch') < now() - interval '7 days' limit 50 for update skip locked) returning user_id`));
  const out: string[] = [];
  for (const r of due) { const x = await applyReset(r.user_id, "performance", [], "schedule"); out.push(`${r.user_id}: ${x.detail}`); }
  return out;
}

workspaceSettingsRouter.get("/overview", requireAuth, async (req, res, next) => {
  try {
    const uid = req.user!.id; const db = getDb();
    const prefs: any = await getOrCreatePreferences(uid); const m = prefs.maintenance ?? {};
    const [me] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, uid)).limit(1);
    const [idn] = await db.select().from(agentIdentities).where(eq(agentIdentities.userId, uid)).limit(1);
    const ls = await getLeadSettings(uid); const usage = await aiUsageToday(uid);
    const conns = rows(await db.execute(sql`select provider, status from connections where user_id = ${uid} order by provider`));
    const sess = rows(await db.execute(sql`select (select count(*) from browser_sessions where user_id = ${uid} and status not in ('closed','failed','stopped')) b, (select count(*) from computer_sessions where user_id = ${uid} and status not in ('closed','failed','stopped')) c,
      (select count(*) from threads where user_id = ${uid} and archived = false) open, (select count(*) from threads where user_id = ${uid} and archived = true) arch,
      (select count(*) from push_subscriptions where user_id = ${uid}) push, (select count(*) from notifications where user_id = ${uid} and read = false) unread`))[0] ?? {};
    const when = (v?: string) => (v ? new Date(v).toISOString() : null);
    const nextPerf = m.performanceReset ? new Date(Math.max(Date.now(), (m.lastPerformanceResetAt ? Date.parse(m.lastPerformanceResetAt) : 0) + WEEK_MS)).toISOString() : null;
    const hours = `${String(ls.sendStartHour).padStart(2, "0")}:00–${String(ls.sendEndHour).padStart(2, "0")}:00`;
    res.json({ groups: [
      { id: "profile", title: "Profile & identity", items: [["Name", me?.name || "-"], ["Email", me?.email || "-"], ["Assistant name", idn?.name ?? "Helm"], ["Assistant tone", idn?.tone ?? "warm"]] },
      { id: "workspace", title: "Workspace", items: [["Workspace role", prefs.workspaceRole === "broker" ? "Broker" : "Agent"], ["Theme", prefs.theme], ["Auto-record workflows", prefs.autoWorkflowRecording ? "on" : "off"]] },
      { id: "ai", title: "AI behaviour & safety", items: [["Main model", aiConfig.apiKey ? `${aiConfig.model}${isFreeModelRoute(aiConfig.model) ? ` ⚠ ${FREE_ROUTE_WARNING}` : ""}` : "not configured"], ["Fallback model", aiLimits.fallbackModel ? `${aiLimits.fallbackModel} (${aiLimits.fallbackApiKey ? "second provider" : "same provider"})${isFreeModelRoute(aiLimits.fallbackModel) ? ` ⚠ ${FREE_ROUTE_WARNING}` : ""}` : "none"],
        ["AI tokens today", `${usage.tokens.toLocaleString("en-US")} of ${aiLimits.dailyTokenCap ? aiLimits.dailyTokenCap.toLocaleString("en-US") : "no cap"}`], ["Lead automation", ls.paused ? "paused" : "active"],
        ["Send window", `${hours} ${ls.timezone}`], ["Max messages per lead per 24h", String(ls.maxSendsPer24h)], ["Lead routing", ls.assignMode === "owner_only" ? "owner only" : "lowest load"], ["Automation rules", String((ls.automationRules ?? []).length)]] },
      { id: "notifications", title: "Notifications", items: [["Unread", String(sess.unread ?? 0)], ["Background push", env.VAPID_PUBLIC_KEY ? `available · ${sess.push ?? 0} device${Number(sess.push) === 1 ? "" : "s"} subscribed` : "needs VAPID keys"]] },
      { id: "sessions", title: "Browser & computer sessions", items: [["Open browser sessions", String(sess.b ?? 0)], ["Open computer sessions", String(sess.c ?? 0)], ["Chat sessions", `${sess.open ?? 0} open · ${sess.arch ?? 0} archived`]] },
      { id: "retention", title: "Memory & retention", items: [["Weekly performance reset", m.performanceReset ? "on" : "off"], ["Last performance reset", when(m.lastPerformanceResetAt) ?? "never"], ["Next performance reset", nextPerf ?? "-"],
        ["Last manual reset", m.lastResetAt ? `${when(m.lastResetAt)} (${m.lastResetScope})` : "never"]] },
      { id: "apps", title: "Connected apps", items: conns.length ? conns.map((c) => [c.provider, c.status]) : [["Apps", "none connected"]] },
    ], maintenance: { performanceReset: !!m.performanceReset, lastPerformanceResetAt: m.lastPerformanceResetAt ?? null, nextPerformanceResetAt: nextPerf, lastResetAt: m.lastResetAt ?? null, lastResetScope: m.lastResetScope ?? null } });
  } catch (e) { next(e); }
});

const resetBody = z.object({ scope: z.enum(SCOPES), keepThreadIds: z.array(z.string().max(64)).max(200).default([]) }).strict();
workspaceSettingsRouter.post("/reset/preview", requireAuth, validateBody(resetBody), async (req, res, next) => {
  try { res.json(await resetPreview(req.user!.id, req.body.scope, req.body.keepThreadIds)); } catch (e) { next(e); }
});
workspaceSettingsRouter.post("/reset", requireAuth, validateBody(resetBody.extend({ confirm: z.string() })), async (req, res, next) => {
  try {
    if (req.body.confirm !== "RESET") throw new AppError({ code: "confirmation_required", message: 'Type RESET to confirm.', status: 400, retryable: false });
    res.json(await applyReset(req.user!.id, req.body.scope, req.body.keepThreadIds));
  } catch (e) { next(e); }
});
workspaceSettingsRouter.patch("/maintenance", requireAuth, validateBody(z.object({ performanceReset: z.boolean() }).strict()), async (req, res, next) => {
  try {
    const prefs: any = await getOrCreatePreferences(req.user!.id); const m = { ...(prefs.maintenance ?? {}), performanceReset: req.body.performanceReset };
    // first weekly run is a week after switching on, not immediately
    if (req.body.performanceReset && !m.lastPerformanceResetAt) m.lastPerformanceResetAt = new Date().toISOString();
    await getDb().update(userPreferences).set({ maintenance: m, updatedAt: new Date() } as any).where(eq(userPreferences.userId, req.user!.id));
    await getDb().insert(activityEntries).values({ id: newId("act"), userId: req.user!.id, title: `Weekly performance reset turned ${req.body.performanceReset ? "on" : "off"}`, detail: "", status: "info", taskId: null, actionId: null, metadata: { kind: "workspace_reset" } } as any);
    res.json({ maintenance: m });
  } catch (e) { next(e); }
});
