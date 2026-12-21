import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { actions, activityEntries, reLeads, userPreferences } from "../db/schema.js";
import { assignableUsers, getLeadSettings, listLeads, updateLead } from "../routes/re-leads.js";
import { getOrCreatePreferences } from "../routes/shell.js";
import { newId } from "./ids.js";
import { leadAssign, leadTelegramLink, leadAiCallStart, runLeadCadence } from "./re-lead-tools.js";

// Lead chat commands from lead_chat.md §4.2/§5.2/§6, answered from real data without an AI model.
// Returns null when the prompt is not a lead command (chat falls through to playbooks / the model).

type Actor = { id: string; email: string; name?: string | null };
type Lead = typeof reLeads.$inferSelect;
export type LeadCommandResult = { text: string; card?: { kind: "table"; title: string; columns: string[]; rows: string[][] } };

const OPEN = (l: Lead) => !["won", "lost", "dormant"].includes(l.stage);
const fmt = (d: Date | null) => (d ? d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" }) : "-");
const table = (title: string, columns: string[], rows: string[][]): LeadCommandResult["card"] => ({ kind: "table", title, columns, rows: rows.length ? rows : [columns.map((_, i) => (i ? "" : "None"))] });

// Name lookup: exact (case-insensitive) beats contains; ambiguity is reported, never guessed.
export function findLead(leads: Lead[], q: string): Lead | { ambiguous: Lead[] } | null {
  const n = q.trim().toLowerCase().replace(/^lead\s+/, "");
  const exact = leads.filter((l) => l.name.toLowerCase() === n);
  if (exact.length === 1) return exact[0];
  const part = exact.length ? exact : leads.filter((l) => l.name.toLowerCase().includes(n));
  return part.length === 1 ? part[0] : part.length ? { ambiguous: part } : null;
}
const leadNotFound = (q: string, r: ReturnType<typeof findLead>): LeadCommandResult =>
  r && "ambiguous" in r ? { text: `More than one lead matches "${q}": ${r.ambiguous.slice(0, 6).map((l) => l.name).join(", ")}. Use the full name.` } : { text: `No lead named "${q}" in your leads.` };

async function teamNames(ownerId: string) { return new Map((await assignableUsers(ownerId)).map((u) => [u.userId, u.name])); }

export async function runLeadCommand(actor: Actor, prompt: string): Promise<LeadCommandResult | null> {
  const p = prompt.trim().replace(/[.!]+$/, "");
  const low = p.toLowerCase();
  const now = new Date();
  // Catalog codes run as playbooks (live workflow card), except the ones answered directly below.
  const code = p.match(/^(?:run|execute|\/?workflow)\s+([ab]\d{1,2})\b/i)?.[1]?.toUpperCase();
  if (code && !["B2", "B10", "A7"].includes(code)) return null;

  // morning brief (B10)
  if (/^\/?(?:workflow\s+|run\s+)?(?:morning[- ]brief|b10)\b/.test(low) || /\b(lead dashboard|morning brief)\b/.test(low)) {
    const leads = (await listLeads(actor)).filter(OPEN);
    const since = new Date(now.getTime() - 24 * 3600_000);
    const blocked = await getDb().select({ id: activityEntries.id }).from(activityEntries).where(and(eq(activityEntries.userId, actor.id), eq(activityEntries.status, "blocked"), gte(activityEntries.createdAt, since)));
    const unassigned = leads.filter((l) => !l.assignedUserId);
    const breached = leads.filter((l) => !l.firstResponseAt && l.slaDueAt && l.slaDueAt < now);
    const high = leads.filter((l) => l.priority === "high");
    const due = leads.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt <= now);
    const noNext = leads.filter((l) => !l.nextAction.trim() || !l.nextFollowUpAt); // §7: every active lead needs a next action + due time
    const { paused } = await getLeadSettings(actor.id);
    return { text: `Morning brief: ${leads.length} open leads, ${unassigned.length} unassigned, ${breached.length} past the 5-minute first-response SLA, ${high.length} high priority, ${due.length} follow-ups due, ${noNext.length} missing a next action or due time, ${blocked.length} blocked sends in the last 24h. Automation is ${paused ? "PAUSED" : "active"}.`,
      card: table("Morning brief", ["Item", "Count", "Leads"], [
        ["Unassigned", String(unassigned.length), unassigned.slice(0, 5).map((l) => l.name).join(", ")],
        ["SLA breached (no first response)", String(breached.length), breached.slice(0, 5).map((l) => l.name).join(", ")],
        ["High priority", String(high.length), high.slice(0, 5).map((l) => l.name).join(", ")],
        ["Follow-ups due now", String(due.length), due.slice(0, 5).map((l) => l.name).join(", ")],
        ["Missing next action or due time", String(noNext.length), noNext.slice(0, 5).map((l) => l.name).join(", ")],
        ["Blocked sends (24h)", String(blocked.length), "Say: show blocked and failed actions"],
      ]) };
  }

  // high-priority leads + why
  if (/\bhigh[- ]priority\b/.test(low) && /\b(show|list|which|leads?)\b/.test(low)) {
    const high = (await listLeads(actor)).filter((l) => OPEN(l) && l.priority === "high").sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    return { text: high.length ? `${high.length} high-priority lead${high.length > 1 ? "s" : ""} (score 60+).` : "No high-priority leads right now (high = score 60+).",
      card: table("High-priority leads", ["Lead", "Score", "Why", "Stage", "Next action"], high.slice(0, 20).map((l) => [l.name, String(l.score ?? "-"), (l.scoreReasons ?? []).slice(0, 3).join("; "), l.stage, l.nextAction || "-"])) };
  }

  // route unassigned (B2)
  if (/^\/?(?:workflow\s+)?(?:unassigned[- ]queue|assign[- ]reassign)\b/.test(low) || /^run\s+b2\b/.test(low) || /\broute (?:all )?(?:\d+ )?unassigned\b/.test(low)) {
    const unassigned = (await listLeads(actor)).filter((l) => OPEN(l) && !l.assignedUserId && l.userId === actor.id);
    const names = await teamNames(actor.id); const rows: string[][] = [];
    for (const l of unassigned.slice(0, 50)) {
      try { const r: any = await leadAssign(actor.id, { leadId: l.id }); const to = r.assignedUserId; rows.push([l.name, !to || to === actor.id ? "Me (owner)" : names.get(to) ?? to, r.reason ?? "auto"]); }
      catch (e: any) { rows.push([l.name, "not assigned", e?.message ?? "error"]); }
    }
    const moved = rows.filter((r) => !["not assigned", "Me (owner)"].includes(r[1])).length;
    return { text: unassigned.length ? `Routed ${moved} of ${unassigned.length} unassigned leads to agents${moved < unassigned.length ? "; the rest stay with you (see why)" : ""}.` : "No unassigned open leads.", card: table("Unassigned queue routed", ["Lead", "Assigned to", "Why"], rows) };
  }

  // assign / reassign <lead> to <agent> [for <task>] [(reason: ...)]
  const asg = p.match(/^(?:re)?assign\s+(?:lead\s+)?(.+?)(?:\s+from\s+(?:agent\s+)?.+?)?\s+to\s+(?:agent\s+)?([^,;.(]+?)(?:\s+(?:for|task:?)\s+([^(]+?))?\s*(?:[;,.].*?)?(?:\(reason:\s*(.+?)\))?$/i);
  if (asg) {
    const leads = await listLeads(actor); const found = findLead(leads, asg[1]);
    if (!found || "ambiguous" in found) return leadNotFound(asg[1], found);
    const who = asg[2].trim().toLowerCase();
    const team = await assignableUsers(actor.id);
    const target = ["me", "myself"].includes(who) ? { userId: actor.id, name: "you" } : team.find((u) => u.name.toLowerCase() === who) ?? team.find((u) => u.name.toLowerCase().includes(who));
    if (!target) return { text: `"${asg[2].trim()}" is not an active team member with a Helm login, so the lead can't be assigned to them. Add them under Team (with their login email) first.` };
    await leadAssign(actor.id, { leadId: found.id, assignedUserId: target.userId });
    const task = [asg[3]?.trim(), asg[4] ? `reason: ${asg[4].trim()}` : ""].filter(Boolean).join(" · ");
    if (task) await updateLead(actor, found.id, { nextAction: task.slice(0, 300), nextFollowUpAt: now.toISOString() }, "human");
    return { text: `Assigned ${found.name} to ${target.name}${task ? ` · next action: ${task}` : ""}. Logged in the lead's activity.` };
  }

  // per-lead pause / resume: "pause AI for <lead> [until 9 AM | for 2 hours]", "resume AI for <lead>"
  const pl = p.match(/^(pause|resume)\s+(?:the\s+)?(?:ai|follow[- ]?ups?|automation|messages?)\s+for\s+(?!\d)(?:lead\s+)?(.+?)(?:\s+((?:until|for)\s+.+))?$/i);
  if (pl) {
    const found = findLead(await listLeads(actor), pl[2]); if (!found || "ambiguous" in found) return leadNotFound(pl[2], found);
    const { leadFollowupPause, leadFollowupResume } = await import("./re-lead-workflows.js");
    if (/^resume/i.test(pl[1])) { await leadFollowupResume(actor.id, { leadId: found.id }); return { text: `AI messages and follow-ups are back on for ${found.name}.` }; }
    try { const r = await leadFollowupPause(actor.id, { leadId: found.id, ...(pl[3] ? { until: pl[3] } : {}) });
      return { text: r.until ? `Paused AI for ${found.name} until ${fmt(new Date(r.until))}; it resumes automatically.` : `Paused AI for ${found.name}. Say "resume AI for ${found.name}" to turn it back on.` };
    } catch (e: any) { return { text: e?.message || "Could not read that time." }; }
  }

  // pause / resume automation (kill switch)
  if (/^(?:pause|stop)\b.*\b(?:follow[- ]?ups?|automation|campaigns?|outreach|messages?|sequences?)\b/.test(low) || /^(?:resume|restart|unpause|start)\b.*\b(?:follow[- ]?ups?|automation|campaigns?|outreach|messages?|sequences?)\b/.test(low)) {
    const pause = /^(?:pause|stop)/.test(low);
    await getOrCreatePreferences(actor.id);
    const { pauseUntil } = await import("./re-lead-workflows.js");
    const until = pause ? pauseUntil(low, (await getLeadSettings(actor.id)).timezone, now) : null;
    await getDb().update(userPreferences).set({ leadAutomationPaused: pause, updatedAt: now, leadSettings: until ? sql`${userPreferences.leadSettings} || ${JSON.stringify({ pausedUntil: until.toISOString() })}::jsonb` : sql`${userPreferences.leadSettings} - 'pausedUntil'` } as any).where(eq(userPreferences.userId, actor.id));
    await getDb().insert(activityEntries).values({ id: newId("act"), userId: actor.id, title: pause ? "Lead automation paused" : "Lead automation resumed", detail: `From chat: "${p.slice(0, 200)}"`, status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead_settings", by: "human" } } as any);
    const unread = pause && /\b(until|for)\s+\S/.test(low) && !until;
    return { text: pause ? `Paused all lead automation (AI messages, follow-ups, outreach, rules)${until ? ` until ${fmt(until)}; it resumes automatically` : ""}.${unread ? " I couldn't read the time, so it stays paused until you say \"resume follow-ups\"." : ""} Leads keep their schedules.` : "Resumed lead automation. Due follow-ups run within a minute." };
  }

  // blocked / failed actions
  if (/\b(?:blocked|failed)\b.*\bactions?\b|\bactions?\b.*\b(?:blocked|failed)\b/.test(low)) {
    const since = new Date(now.getTime() - 7 * 86400_000);
    const blocked = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, actor.id), eq(activityEntries.status, "blocked"), gte(activityEntries.createdAt, since))).orderBy(desc(activityEntries.createdAt)).limit(15);
    const failed = await getDb().select().from(actions).where(and(eq(actions.userId, actor.id), inArray(actions.status, ["failed", "outcome_unknown"]), gte(actions.createdAt, since))).orderBy(desc(actions.createdAt)).limit(15);
    const rows = [...blocked.map((a) => [fmt(a.createdAt), "blocked", a.title, a.detail.slice(0, 120)]), ...failed.map((a) => [fmt(a.createdAt), a.status, a.title, (a.result ?? "").slice(0, 120)])];
    return { text: `${blocked.length} blocked and ${failed.length} failed/unknown-outcome actions in the last 7 days. Unknown outcomes are never resent automatically.`, card: table("Blocked and failed (7 days)", ["When", "Status", "What", "Why"], rows) };
  }

  // audit trail / timeline / what was sent + replies
  const aud = p.match(/(?:audit(?: trail)?|timeline|history)\s+(?:for\s+)?(?:lead\s+)?(.+)$/i) ?? p.match(/^show\s+(.+?)\s+(?:timeline|audit(?: trail)?|history)(?:\s+and\s+audit)?$/i) ?? p.match(/what\s+(?:helm|you|the ai)\s+sent\s+to\s+(.+?)(?:\s+and\s+(?:his|her|their)\s+repl(?:y|ies))?$/i);
  if (aud) {
    const leads = await listLeads(actor); const found = findLead(leads, aud[1]);
    if (!found || "ambiguous" in found) return leadNotFound(aud[1], found);
    const ev = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, found.userId), sql`${activityEntries.metadata}->>'leadId' = ${found.id}`)).orderBy(desc(activityEntries.createdAt)).limit(30);
    return { text: `${found.name}: stage ${found.stage}, ${found.priority ?? "no"} priority, consent ${found.consent}${(found.cadence as any)?.aiPaused ? ", a person has taken over" : ""}. Last ${ev.length} events below (newest first).`,
      card: table(`Timeline · ${found.name}`, ["When", "Who", "Event", "Detail"], ev.map((a) => [fmt(a.createdAt), (a.metadata as any)?.by === "ai" ? "Helm" : "Human", a.title, a.detail.slice(0, 140)])) };
  }

  // which agent has overdue follow-ups (broker)
  if (/which agents?\b.*\boverdue\b/.test(low)) {
    const leads = (await listLeads(actor)).filter((l) => OPEN(l) && l.userId === actor.id && l.nextFollowUpAt && l.nextFollowUpAt < now);
    const names = await teamNames(actor.id); const by = new Map<string, Lead[]>();
    for (const l of leads) { const k = l.assignedUserId ?? actor.id; by.set(k, [...(by.get(k) ?? []), l]); }
    return { text: leads.length ? `${leads.length} overdue follow-ups across ${by.size} owner${by.size > 1 ? "s" : ""}.` : "No overdue follow-ups.",
      card: table("Overdue follow-ups by agent", ["Agent", "Overdue", "Leads"], [...by].map(([k, ls]) => [k === actor.id ? "Me" : names.get(k) ?? k, String(ls.length), ls.slice(0, 5).map((l) => l.name).join(", ")])) };
  }

  // leads assigned today
  if (/\bassigned today\b/.test(low)) {
    const start = new Date(now); start.setUTCHours(0, 0, 0, 0);
    const ev = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, actor.id), gte(activityEntries.createdAt, start), sql`${activityEntries.title} like 'Lead assigned%'`)).orderBy(desc(activityEntries.createdAt));
    const ids = [...new Set(ev.map((a) => (a.metadata as any)?.leadId).filter(Boolean))] as string[];
    const leads = (await listLeads(actor)).filter((l) => ids.includes(l.id)); const names = await teamNames(actor.id);
    return { text: `${leads.length} lead${leads.length === 1 ? "" : "s"} assigned today.`, card: table("Assigned today", ["Lead", "Owner", "Stage", "Next action", "First response"], leads.map((l) => [l.name, !l.assignedUserId || l.assignedUserId === actor.id ? "Me" : names.get(l.assignedUserId) ?? l.assignedUserId, l.stage, l.nextAction || "-", l.firstResponseAt ? fmt(l.firstResponseAt) : "waiting"])) };
  }

  // my day / due today + overdue (agent)
  if (/^\/?(?:workflow\s+)?my[- ]day\b/.test(low) || /\b(?:due today|my (?:due )?follow[- ]?ups|leads due|overdue)\b/.test(low)) {
    const end = new Date(now); end.setUTCHours(23, 59, 59, 999);
    const mine = (await listLeads(actor)).filter((l) => OPEN(l) && (l.assignedUserId ?? l.userId) === actor.id && l.nextFollowUpAt && l.nextFollowUpAt <= end)
      .sort((a, b) => a.nextFollowUpAt!.getTime() - b.nextFollowUpAt!.getTime());
    const overdue = mine.filter((l) => l.nextFollowUpAt! < now).length;
    return { text: mine.length ? `${mine.length} lead${mine.length > 1 ? "s" : ""} due today, ${overdue} overdue.` : "Nothing due today.",
      card: table("My day", ["Lead", "Due", "Status", "Priority", "Next action"], mine.map((l) => [l.name, fmt(l.nextFollowUpAt), l.nextFollowUpAt! < now ? "OVERDUE" : "today", l.priority ?? "-", l.nextAction || "-"])) };
  }

  // mark <lead> as lost, reason: ...
  const lost = p.match(/^mark\s+(?:lead\s+)?(.+?)\s+as\s+lost\b[\s,:-]*(?:reason\s*[:\-]?\s*)?(.*)$/i) ?? p.match(/^mark\s+(?:lead\s+)?(.+?)\s+lost\b[\s,:-]*(?:reason\s*[:\-]?\s*)?(.*)$/i);
  if (lost) {
    const leads = await listLeads(actor); const found = findLead(leads, lost[1]);
    if (!found || "ambiguous" in found) return leadNotFound(lost[1], found);
    const reason = lost[2].trim();
    if (reason.length < 3) return { text: `A lost reason is required. Say: mark ${found.name} as lost, reason: <why>.` };
    await updateLead(actor, found.id, { stage: "lost", lostReason: reason.slice(0, 300), nextFollowUpAt: null }, "human");
    return { text: `Marked ${found.name} as lost (${reason}). Automated messages to this lead have stopped.` };
  }

  // M31 god's-eye map: "open god's eye map", "show hot leads and today's viewings on the map" (broker only)
  if (/\bgod'?s?[- ]?eye\b|\bportfolio map\b|\b(?:open|show)(?: the| my)? (?:broker |business )?map\b/.test(low)) {
    const { assertBroker, godsEyeMap } = await import("./re-map.js");
    try { await assertBroker(actor.id); } catch (e: any) { return { text: e?.message || "The god's-eye map is broker-only." }; }
    const m = await godsEyeMap(actor.id, {}); const c = m.counts;
    const hot = m.layers.leads.filter((l: any) => l.hot || l.attention);
    const rows = [...hot.slice(0, 10).map((l: any) => [l.attention ? "Needs attention" : "Hot lead", l.name, l.owner, l.attention === "sla_breached" ? "First reply overdue" : l.attention === "follow_up_overdue" ? "Follow-up overdue" : `${l.stage} · score ${l.score ?? "-"}`]),
      ...m.layers.viewings.slice(0, 10).map((v: any) => ["Viewing today", v.title.replace(/^Viewing:\s*/, ""), "-", fmt(new Date(v.startAt))])];
    const off = m.unplaced.leads + m.unplaced.properties;
    return { text: `God's-eye map (Overview): ${c.properties} properties, ${c.leads} open leads (${c.hotLeads} hot, ${c.attention} need attention), ${c.viewings} viewing${c.viewings === 1 ? "" : "s"} today, ${c.openDeals} open deal${c.openDeals === 1 ? "" : "s"} worth AED ${c.dealValueAed.toLocaleString("en-US")}.${off ? ` ${off} records have no known area, so they are not on the map.` : ""}`,
      card: table("Hot leads and today's viewings", ["What", "Who", "Owner", "Detail"], rows) };
  }
  // Telegram opt-in link: "telegram link" (public, creates new leads) or "telegram link for <lead>"
  const tl = p.match(/^(?:send\s+|get\s+|show\s+)?telegram (?:opt[- ]?in )?link(?:\s+for\s+(.+))?$/i);
  if (tl) {
    let leadId: string | undefined;
    if (tl[1]) { const found = findLead(await listLeads(actor), tl[1]); if (!found || "ambiguous" in found) return leadNotFound(tl[1], found); leadId = found.id; }
    const r: any = await leadTelegramLink(actor.id, { leadId });
    if (!r.url) return { text: r.note };
    return { text: `${r.note}\n${r.url}`, card: table(leadId ? "Telegram opt-in link" : "Your public Telegram link", ["Link", "Status"], [[r.url, leadId ? (r.linked ? "already linked" : "not linked yet") : "creates new leads"]]) };
  }

  // AI qualification call: "ai call <lead>" or "ai call <lead> transfer to +971..."
  const ac = p.match(/^(?:start\s+(?:an?\s+)?)?ai call\s+(?:to\s+)?(.+?)(?:\s+transfer to\s+(\+?[0-9 ()-]{7,20}))?$/i);
  if (ac) {
    const found = findLead(await listLeads(actor), ac[1]); if (!found || "ambiguous" in found) return leadNotFound(ac[1], found);
    const r: any = await leadAiCallStart(actor.id, { leadId: found.id, ...(ac[2] ? { agentPhone: ac[2].trim() } : {}) });
    const text = r.status === "started" ? (r.duplicatePrevented ? `An AI call to ${found.name} already started in the last 2 minutes.` : `AI call to ${found.name} started. It will ask the missing questions and save the answers; the summary appears in the audit trail.`)
      : r.status === "blocked" ? `AI call to ${found.name} blocked: ${r.blockedBy.join(", ")}.` : r.note || `AI call ${r.status}: ${r.result ?? ""}`;
    return { text };
  }

  // take over / hand back
  const tk = p.match(/^(?:take over|takeover)\s+(?:lead\s+)?(.+)$/i) ?? p.match(/^hand\s+(?:lead\s+)?(.+?)\s+back(?:\s+to\s+(?:the\s+)?ai)?$/i);
  if (tk) {
    const leads = await listLeads(actor); const found = findLead(leads, tk[1]);
    if (!found || "ambiguous" in found) return leadNotFound(tk[1], found);
    const aiPaused = /^take/i.test(p);
    await getDb().update(reLeads).set({ cadence: { ...(found.cadence as any), aiPaused, pausedReason: aiPaused ? "taken over from chat" : undefined }, updatedAt: now }).where(eq(reLeads.id, found.id));
    await getDb().insert(activityEntries).values({ id: newId("act"), userId: found.userId, title: aiPaused ? `Lead taken over · ${found.name}` : `Lead handed back to AI · ${found.name}`, detail: "From chat", status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead", leadId: found.id, by: "human" } } as any);
    return { text: aiPaused ? `You now own the conversation with ${found.name}; the AI will not message them until you hand back.` : `${found.name} is back with the AI.` };
  }

  // follow-up-due (A7): run due follow-ups now
  if (/^\/?(?:workflow\s+)?follow[- ]?ups?[- ]due\b/.test(low) || /^run\s+(?:a7|due follow[- ]?ups?)\b/.test(low)) {
    const r = await runLeadCadence(now, actor.id);
    const leads = new Map((await listLeads(actor)).map((l) => [l.id, l.name]));
    return { text: r.processed ? `Ran ${r.processed} due follow-up${r.processed > 1 ? "s" : ""}. Every send went through the guardrails; statuses below are what the provider reported.` : "No follow-ups are due right now.",
      card: table("Due follow-ups", ["Lead", "Outcome", "Detail"], r.results.map((x) => [leads.get(x.leadId) ?? x.leadId, x.outcome, x.detail])) };
  }

  // B14 decisions (lead owner only; enforced in the tool)
  const exc = p.match(/^(approve|reject)\s+exception\s+(exc_[a-z0-9]+)\b[\s,:-]*(?:reason\s*[:\-]?\s*)?(.*)$/i);
  if (exc) {
    const { dealExceptionDecide } = await import("./re-lead-workflows.js");
    const r = await dealExceptionDecide(actor.id, { exceptionId: exc[2], decision: /^approve/i.test(exc[1]) ? "approved" : "rejected", ...(exc[3].trim() ? { note: exc[3].trim() } : {}) });
    return { text: `Exception ${r.exceptionId} ${r.status}. The requester has been notified and the deal notes updated.` };
  }
  if (/^(?:show\s+)?pending exceptions?$/.test(low)) {
    const rows = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, actor.id), sql`${activityEntries.metadata}->>'kind' = 're_deal_exception'`, sql`${activityEntries.metadata}->>'status' = 'pending'`)).orderBy(desc(activityEntries.createdAt)).limit(50);
    return { text: rows.length ? `${rows.length} exception${rows.length > 1 ? "s" : ""} waiting for your decision.` : "No pending exceptions.", card: table("Pending exceptions", ["Id", "Requested", "By", "Request"], rows.map((r) => [r.id, fmt(r.createdAt), String((r.metadata as any).requestedByName ?? ""), r.detail])) };
  }
  // B15 soft merge / unmerge (ids or names)
  const mg = p.match(/^merge\s+(?:lead\s+)?(.+?)\s+into\s+(?:lead\s+)?(.+)$/i); const um = p.match(/^unmerge\s+(?:lead\s+)?(.+)$/i);
  if (mg || um) {
    const leads = await listLeads(actor);
    const pick = (q: string) => leads.find((l) => l.id === q.trim()) ?? findLead(leads, q);
    const w = await import("./re-lead-workflows.js");
    if (mg) {
      const a = pick(mg[1]), b = pick(mg[2]);
      if (!a || "ambiguous" in a) return leadNotFound(mg[1], a as any); if (!b || "ambiguous" in b) return leadNotFound(mg[2], b as any);
      const r = await w.leadMerge(actor.id, { fromLeadId: a.id, intoLeadId: b.id });
      return { text: `Merged ${a.name} into ${b.name} (copied: ${r.copied.join(", ") || "nothing"}). ${a.name} is closed as merged. Undo with: ${r.undo}` };
    }
    const a = pick(um![1]); if (!a || "ambiguous" in a) return leadNotFound(um![1], a as any);
    await w.leadUnmerge(actor.id, { leadId: a.id });
    return { text: `Restored ${a.name} and reverted the fields copied into the surviving lead.` };
  }

  if (/^\/?(?:lead commands(?: help)?|leads? help|help with leads)$/.test(low)) return { text: "Lead commands: morning brief · show high-priority leads · route unassigned leads (run B2) · assign <lead> to <agent> for <task> · pause / resume follow-ups · show blocked and failed actions · show audit trail for <lead> · my day · which agent has overdue follow-ups · show leads assigned today · mark <lead> as lost, reason: <why> · take over <lead> / hand <lead> back · pause AI for <lead> [until 9 AM] / resume AI for <lead> · /workflow follow-up-due · approve/reject exception <id> · show pending exceptions · merge <lead> into <lead> / unmerge <lead> · telegram link [for <lead>] · ai call <lead> [transfer to <phone>] · open god's eye map · run A1..A14 / B1..B15 (e.g. run A2 for <lead>)." };
  return null;
}
