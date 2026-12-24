import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { actions, activityEntries, sbRecords } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { leadAiCall } from "./sb-ai-call.js";
import { fmtWhen, leadAssign, leadDraftMessage, runLeadCadence } from "./sb-lead-tools.js";
import { exceptionDecide, LEAD_TOOLS, leadMarkLost, leadMerge, leadPause, leadResume, leadTimeline, leadUnmerge, pauseAll, pauseUntil, pickLead } from "./sb-lead-workflows.js";
import { type Actor, assignableUsers, DAY, getLeadSettings, isOpen, type Lead, listLeads, optedOut } from "./sb-leads.js";

// Chat commands about leads, answered from the data without an AI model. null = not a lead command, so chat carries on as usual.
export type CommandResult = { text: string; card?: { kind: "table"; title: string; columns: string[]; rows: string[][] } };
const table = (title: string, columns: string[], rows: string[][]): CommandResult["card"] => ({ kind: "table", title, columns, rows: rows.length ? rows : [columns.map((_, i) => (i ? "" : "None"))] });
const names = (ls: Lead[]) => ls.slice(0, 5).map((l) => l.name).join(", ");
const tool = (name: string) => LEAD_TOOLS.find((t) => t.name === name)!.run;
const HELP = "You can say: morning brief · show high-priority leads · my day · leads assigned today · who has overdue follow-ups · assign <lead> to <name> · assign unassigned leads · message <lead>: <text> · follow-ups due · pause or resume follow-ups [until 9 AM] · pause Helm for <lead> · take over <lead> / hand <lead> back · show history for <lead> · mark <lead> as lost, reason: <why> · show blocked and failed actions · telegram link for <lead> · ai call <lead> · show my map · pending exceptions · approve exception <id> · merge <lead> into <lead> / unmerge <lead> · run L1 to L25, or run S1 to S12.";

export async function runLeadCommand(actor: Actor, prompt: string): Promise<CommandResult | null> {
  try { return await command(actor, prompt.trim().replace(/[.!?]+$/, "")); }
  catch (e: any) { // an unclear name or a refused step is an answer, not a failed chat
    if (e instanceof AppError && e.status < 500) return { text: e.message };
    if (e?.name === "ZodError") return { text: String(e.issues?.[0]?.message ?? "I could not read that.") };
    throw e;
  }
}
async function command(actor: Actor, p: string): Promise<CommandResult | null> {
  const low = p.toLowerCase(), now = new Date(), me = actor.id;
  const leads = () => listLeads(actor, 1000), pick = async (q: string) => pickLead(await leads(), q), tz = async () => (await getLeadSettings(me)).timezone;
  const nameOf = async () => { const m = new Map((await assignableUsers(me)).map((u) => [u.userId, u.name])); return (id: string | null) => (!id || id === me ? "Me" : m.get(id) ?? "Team member"); };

  if (/^(lead commands|leads? help|help with (my )?leads)$/.test(low)) return { text: HELP };
  if (/^(show |give me )?(my |the |a )?(morning brief|lead (summary|dashboard))$/.test(low)) {
    const open = (await leads()).filter(isOpen), { paused } = await getLeadSettings(me);
    const late = open.filter((l) => !l.firstResponseAt && l.slaDueAt && l.slaDueAt < now), due = open.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt <= now), high = open.filter((l) => l.priority === "high"), none = open.filter((l) => !l.nextAction), free = open.filter((l) => !l.assignedUserId);
    const [w] = await getDb().select({ n: sql<number>`count(*)::int` }).from(actions).where(and(eq(actions.userId, me), eq(actions.status, "awaiting_review"), sql`${actions.data}->>'leadId' is not null`));
    return { text: `${open.length} open leads. ${late.length} wait for a first reply, ${due.length} follow-ups are due, ${high.length} are high priority, and ${w!.n} drafts wait for your approval.${paused ? " Lead automation is paused." : ""}`,
      card: table("Leads today", ["What", "Count", "Leads"], [["No first reply yet", late], ["Follow-ups due", due], ["High priority", high], ["Nobody assigned", free], ["No next step", none]].map(([t, ls]) => [t as string, String(ls!.length), names(ls as Lead[])])) };
  }
  if (/^(show|list|which)\b.*\bhigh[- ]priority\b.*\bleads?\b/.test(low) || /^high[- ]priority leads$/.test(low)) {
    const high = (await leads()).filter((l) => isOpen(l) && l.priority === "high").sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    return { text: high.length ? `${high.length} high-priority lead${high.length > 1 ? "s" : ""} (score 60 or more).` : "No high-priority leads right now.", card: table("High-priority leads", ["Lead", "Score", "Why", "Next step"], high.slice(0, 20).map((l) => [l.name, String(l.score ?? "-"), l.scoreReasons.slice(0, 3).join("; "), l.nextAction || "-"])) };
  }
  if (/^(my day|what'?s due today|leads due( today)?|my follow[- ]?ups|overdue leads)$/.test(low)) {
    const zone = await tz(), end = pauseUntil("until 23:59", zone, now)!, mine = (await leads()).filter((l) => isOpen(l) && (l.assignedUserId ?? l.userId) === me && l.nextFollowUpAt && l.nextFollowUpAt <= end).sort((a, b) => a.nextFollowUpAt!.getTime() - b.nextFollowUpAt!.getTime());
    return { text: mine.length ? `${mine.length} lead${mine.length > 1 ? "s" : ""} due today, ${mine.filter((l) => l.nextFollowUpAt! < now).length} overdue.` : "Nothing is due today.", card: table("My day", ["Lead", "Due", "Next step"], mine.map((l) => [l.name, `${fmtWhen(l.nextFollowUpAt!, zone)}${l.nextFollowUpAt! < now ? " (overdue)" : ""}`, l.nextAction || "-"])) };
  }
  if (/^(who|which (person|team member|agent)s?)\b.*\boverdue\b/.test(low)) {
    const late = (await leads()).filter((l) => isOpen(l) && l.userId === me && l.nextFollowUpAt && l.nextFollowUpAt < now), who = await nameOf(), by = new Map<string, Lead[]>();
    for (const l of late) by.set(l.assignedUserId ?? me, [...(by.get(l.assignedUserId ?? me) ?? []), l]);
    return { text: late.length ? `${late.length} overdue follow-ups.` : "No overdue follow-ups.", card: table("Overdue follow-ups", ["Who", "Count", "Leads"], [...by].map(([k, ls]) => [who(k), String(ls.length), names(ls)])) };
  }
  if (/^(show |list )?(the )?leads assigned today$/.test(low)) {
    const ev = await getDb().select({ m: activityEntries.metadata }).from(activityEntries).where(and(eq(activityEntries.userId, me), gte(activityEntries.createdAt, new Date(pauseUntil("until 23:59", await tz(), now)!.getTime() - DAY)), sql`${activityEntries.metadata} ? 'assignedTo'`)), ids = new Set(ev.map((e) => (e.m as any).leadId)), ls = (await leads()).filter((l) => ids.has(l.id)), who = await nameOf();
    return { text: `${ls.length} lead${ls.length === 1 ? "" : "s"} assigned today.`, card: table("Assigned today", ["Lead", "Who", "Next step"], ls.map((l) => [l.name, who(l.assignedUserId), l.nextAction || "-"])) };
  }
  if (/^(assign|route)( all)?( the| my)? unassigned( leads)?$/.test(low)) {
    const r: any = await tool("lead_route_unassigned")(me, {}, null), who = await nameOf();
    return { text: r.considered ? `${r.routed} of ${r.considered} leads assigned to your team.` : "Every open lead is already assigned.", card: table("Assigned leads", ["Lead", "Who", "Why"], r.results.map((x: any) => [x.lead, who(x.assignedUserId), x.reason])) };
  }
  let m = p.match(/^(?:re)?assign\s+(.+?)\s+to\s+(.+)$/i);
  if (m) {
    const team = [{ userId: me, name: "me" }, ...(await assignableUsers(me))], who = m[2]!.trim().toLowerCase(), hits = team.filter((t) => t.name.toLowerCase() === who || who === "myself" && t.userId === me), some = hits.length ? hits : team.filter((t) => t.userId !== me && t.name.toLowerCase().includes(who));
    if (/\btasks?\b|\binvoices?\b/i.test(m[1]!) && !(await leads()).some((l) => l.name.toLowerCase() === m![1]!.toLowerCase())) return null; // about something else
    const lead = await pick(m[1]!);
    if (some.length !== 1) return { text: some.length ? `More than one person matches "${m[2]}".` : `"${m[2]}" is not an active team member with a Helm login. Add them to your team first.` };
    await leadAssign(me, { leadId: lead.id, assignedUserId: some[0]!.userId });
    return { text: `${lead.name} is now with ${some[0]!.userId === me ? "you" : some[0]!.name}.` };
  }
  if ((m = p.match(/^(?:message|write to|text)\s+(.{2,80}?)\s*:\s*([\s\S]{2,})$/i))) {
    const r: any = await leadDraftMessage(me, { leadId: (await pick(m[1]!)).id, body: m[2]!.trim() });
    return { text: r.status === "blocked" ? `Not prepared. ${r.reasons.join(". ")}.` : "The draft is ready in Approvals. Nothing has been sent." };
  }
  if ((m = p.match(/^(pause|resume)\s+(?:helm|ai|the ai|follow[- ]?ups?|messages?|automation)\s+for\s+(?!\d)(.+?)(?:\s+((?:until|for)\s+.+))?$/i))) {
    const lead = await pick(m[2]!);
    if (/^resume/i.test(m[1]!)) { await leadResume(me, { leadId: lead.id }); return { text: `Helm can draft for ${lead.name} again.` }; }
    const r = await leadPause(me, { leadId: lead.id, ...(m[3] ? { until: m[3] } : {}) });
    return { text: r.until ? `Paused for ${lead.name} until ${fmtWhen(new Date(r.until), await tz())}.` : `Paused for ${lead.name}. Say "resume Helm for ${lead.name}" to undo it.` };
  }
  if ((m = low.match(/^(pause|stop|resume|restart)\s+(?:all\s+|my\s+|the\s+)?(?:lead\s+)?(?:follow[- ]?ups?|automation|outreach)(\s+(?:until|for)\s+.+)?$/))) {
    const pause = /pause|stop/.test(m[1]!), zone = await tz(), until = pause && m[2] ? pauseUntil(m[2], zone, now) : null;
    if (m[2] && pause && !until) return { text: `I could not read the time in "${m[2].trim()}". Try "until 9 AM" or "for 2 hours".` };
    await pauseAll(me, pause, until);
    return { text: pause ? `Lead automation is paused${until ? ` until ${fmtWhen(until, zone)}` : ""}. Helm makes no drafts for leads.` : "Lead automation is on again." };
  }
  if ((m = p.match(/^take over\s+(.+)$/i) ?? p.match(/^hand\s+(.+?)\s+back(?:\s+to\s+(?:helm|the ai|ai))?$/i))) {
    const lead = await pick(m[1]!), take = /^take/i.test(p);
    await (take ? leadPause : leadResume)(me, { leadId: lead.id });
    return { text: take ? `You have ${lead.name} now. Helm makes no drafts for them until you hand them back.` : `Helm looks after ${lead.name} again.` };
  }
  if (/^(show |list )?(my )?(blocked|failed)( and failed)? actions$/.test(low)) {
    const since = new Date(now.getTime() - 7 * DAY), zone = await tz();
    const blocked = await getDb().select().from(activityEntries).where(and(eq(activityEntries.userId, me), eq(activityEntries.status, "blocked"), gte(activityEntries.createdAt, since))).orderBy(desc(activityEntries.createdAt)).limit(15), failed = await getDb().select().from(actions).where(and(eq(actions.userId, me), inArray(actions.status, ["failed", "outcome_unknown"]), gte(actions.createdAt, since))).orderBy(desc(actions.createdAt)).limit(15);
    return { text: `${blocked.length} blocked and ${failed.length} failed or unclear in the last 7 days. Unclear ones are never sent again by themselves.`, card: table("Blocked and failed", ["When", "What", "Why"], [...blocked.map((a) => [fmtWhen(a.createdAt, zone), a.title, a.detail.slice(0, 140)]), ...failed.map((a) => [fmtWhen(a.createdAt, zone), a.title, (a.result ?? "").slice(0, 140)])]) };
  }
  if ((m = p.match(/^(?:show\s+)?(?:the\s+)?(?:lead\s+)?(?:history|timeline|audit trail)\s+(?:for|of)\s+(.+)$/i) ?? p.match(/^what (?:did|has) (?:you|helm) (?:send|sent) to (.+)$/i))) {
    const lead = await pick(m[1]!), t = await leadTimeline(me, { leadId: lead.id }), zone = await tz();
    return { text: `${lead.name}: ${lead.stage.replace("_", " ")}${optedOut(lead) ? ", asked not to be contacted" : ""}${lead.cadence.aiPaused ? ", a person has taken over" : ""}.`, card: table(`History · ${lead.name}`, ["When", "Who", "What", "Detail"], t.events.map((e) => [fmtWhen(new Date(e.at), zone), { helm: "Helm", client: "Client", person: "Person" }[e.by] ?? e.by, e.title, e.detail.slice(0, 140)])) };
  }
  if ((m = p.match(/^mark\s+(.+?)\s+(?:as\s+)?lost\b[\s,:-]*(?:reason\s*[:-]?\s*)?(.*)$/i))) {
    const lead = await pick(m[1]!);
    if (m[2]!.trim().length < 3) return { text: `Add the reason: mark ${lead.name} as lost, reason: <why>.` };
    await leadMarkLost(me, { leadId: lead.id, reason: m[2] });
    return { text: `${lead.name} is closed as lost (${m[2]!.trim()}).` };
  }
  if ((m = p.match(/^(?:send\s+|get\s+|show\s+)?telegram link\s+for\s+(.+)$/i))) { const r: any = await tool("lead_telegram_link")(me, { leadId: (await pick(m[1]!)).id }, null); return { text: r.url ? `${r.note}\n${r.url}` : r.note }; }
  if ((m = p.match(/^ai call\s+(?:to\s+)?(.+?)(?:\s+transfer to\s+(\+[0-9 ()-]{7,20}))?$/i))) {
    const r: any = await leadAiCall(me, { leadId: (await pick(m[1]!)).id, ...(m[2] ? { transferTo: m[2] } : {}) });
    return { text: r.status === "blocked" ? `Not prepared. ${r.reasons.join(". ")}.` : "The call is ready in Approvals. Nobody has been called." };
  }
  if (/^(run |show )?(the )?(due follow[- ]?ups|follow[- ]?ups due)$/.test(low)) { const r = await runLeadCadence(now, me); return { text: r.processed ? `${r.processed} follow-up${r.processed > 1 ? "s" : ""} checked. Drafts wait in Approvals.` : "No planned follow-ups are due.", card: table("Follow-ups", ["Lead", "Result", "Detail"], r.results.map((x) => [x.lead, x.outcome, x.detail])) }; }
  if (/^(open|show)( me)?( the| my)? (business |client |lead )?map$/.test(low)) {
    const { businessMap } = await import("./sb-map.js"), r = await businessMap(me);
    return { text: `${r.layers.leads.length} open leads on your map, ${r.unplaced.leads} without a known area.${r.areas.length ? "" : " Add your service areas in the lead settings to place them."}`, card: table("Leads by area", ["Area", "Leads"], r.areas.map((a) => [a.name, String(a.leads)])) };
  }
  if ((m = p.match(/^(approve|reject)\s+exception\s+(sbr_\w+)\b[\s,:-]*(?:reason\s*[:-]?\s*)?(.*)$/i))) { const r = await exceptionDecide(me, { exceptionId: m[2], decision: /^a/i.test(m[1]!) ? "approved" : "rejected", note: m[3]!.trim() }); return { text: `Exception ${r.status}. The person who asked was told.` }; }
  if (/^(show )?pending exceptions$/.test(low)) { const rows = await getDb().select().from(sbRecords).where(and(eq(sbRecords.userId, me), eq(sbRecords.kind, "exception"), eq(sbRecords.status, "pending"))).orderBy(desc(sbRecords.createdAt)).limit(50); return { text: rows.length ? `${rows.length} waiting for your decision.` : "No pending exceptions.", card: table("Pending exceptions", ["Id", "By", "Request"], rows.map((r) => [r.id, String(r.data.requestedByName ?? ""), String(r.data.reason ?? "")])) }; }
  if ((m = p.match(/^merge\s+(.+?)\s+into\s+(.+)$/i))) { const [a, b] = [await pick(m[1]!), await pick(m[2]!)], r = await leadMerge(me, { fromLeadId: a.id, intoLeadId: b.id }); return { text: `${a.name} is merged into ${b.name}. To undo it, say: ${r.undo}` }; }
  if ((m = p.match(/^unmerge\s+(.+)$/i))) { const a = await pick(m[1]!); await leadUnmerge(me, { leadId: a.id }); return { text: `${a.name} is a separate lead again.` }; }
  return null;
}
