import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { actions, activityEntries, reLeads } from "../db/schema.js";
import { createApproval, e164, publicUrl } from "./channels.js";
import { blockedLog, cardFor, classifyReply, firstName, leadQualify, notifyOwners, pauseForPerson, qualifyText, runRef, sendChecks } from "./sb-lead-tools.js";
import { actorFor, err, getLead, isOpen, type Lead, logLead, updateLead } from "./sb-leads.js";

// AI qualification call: after the owner approves the call card, Twilio rings the client and posts each answer here.
// The assistant says it is an AI, asks only what is missing, and stops for good when the client asks.

export async function leadAiCall(userId: string, input: unknown, key: string | null = null) {
  const b = z.object({ leadId: z.string().trim().min(1).max(64), transferTo: z.string().trim().max(40).optional() }).strict().parse(input), lead = await getLead(await actorFor(userId), b.leadId), ring = b.transferTo ? e164(b.transferTo) : null;
  if (b.transferTo && !ring) throw err("validation_error", "Give your own number with country code, for example +971501234567.");
  const failed = (await sendChecks(lead, "ai_call")).filter((c) => !c.pass);
  if (failed.length) { await blockedLog(lead, "AI call", failed); return { status: "blocked", blockedBy: failed.map((f) => f.check), reasons: failed.map((f) => f.detail) }; }
  const [open] = await getDb().select({ id: actions.id }).from(actions).where(and(eq(actions.userId, lead.userId), eq(actions.kind, "call.ai"), inArray(actions.status, ["awaiting_review", "executing"]), sql`${actions.data}->>'leadId' = ${lead.id}`, sql`${actions.expiresAt} > now()`)).limit(1);
  const card = await createApproval(lead.userId, "call.ai", `AI call to ${lead.name}`, { leadId: lead.id, client: lead.name, to: e164(lead.phone), ...(ring ? { ring } : {}), body: `An AI assistant calls ${lead.name}, says it is an AI, and asks: ${missing(lead).map((m) => QUESTIONS[m]).join(" ") || "how you can help."}`, preparedBy: "helm", ...runRef(key) }, open?.id);
  return { status: card.status, ...cardFor(lead, userId, card), note: "Waiting for approval. Nobody has been called." };
}

const QUESTIONS: Record<string, string> = { service: "What can we help you with?", budget: "Do you have a budget in mind?", timeline: "When would you like to start?" };
const missing = (l: Lead) => qualifyText(l).qualification.missing.filter((m) => QUESTIONS[m]);
const NO_CALLS = /\b(stop calling|don'?t call|do not call|remove (me|my number)|unsubscribe)\b|^\s*stop\b/i;
const xml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`), say = (t: string) => `<Say>${xml(t)}</Say>`;
async function callOf(id: string) {
  const [a] = await getDb().select().from(actions).where(and(eq(actions.id, id), eq(actions.kind, "call.ai"), inArray(actions.status, ["executing", "succeeded", "outcome_unknown"]))).limit(1);
  const [lead] = a ? await getDb().select().from(reLeads).where(and(eq(reLeads.id, String(a.data.leadId)), eq(reLeads.userId, a.userId))).limit(1) : [];
  return a && lead ? { a, lead } : null;
}
const once = async (l: Lead, ref: string, title: string, detail: string, extra: Record<string, unknown> = {}) => (await getDb().insert(activityEntries).values({ id: `act_${ref}`.slice(0, 64), userId: l.userId, title, detail, status: "info", taskId: null, actionId: null, metadata: { kind: "re_lead", leadId: l.id, by: "ai", channel: "call", ...extra } }).onConflictDoNothing().returning({ id: activityEntries.id })).length > 0;

/** One Twilio request per turn; answers TwiML. The caller has already checked Twilio's signature. */
export async function aiCallTurn(q: Record<string, string>, p: Record<string, string>) {
  const found = await callOf(String(q.call ?? "")), end = (t: string) => `<Response>${say(t)}<Hangup/></Response>`;
  if (!found) return end("Sorry, this call cannot continue. Goodbye.");
  const { a, lead } = found, owner = await actorFor(lead.userId), turn = Math.min(20, Math.max(0, Number(q.turn) || 0)), asked = String(q.asked ?? "").split(",").filter((x) => QUESTIONS[x]); // each question once, so an unclear answer never loops
  if (lead.contactOptOutAt || !isOpen(lead)) return end("Sorry to bother you. Goodbye.");
  const next = (add = "", extra = "") => xml(`${publicUrl()}/v1/channels/webhooks/voice/ai?call=${a.id}&turn=${turn + 1}&asked=${[...asked, add].filter(Boolean).join(",")}${extra}`);
  const ask = (t: string, add = "") => `<Gather input="speech" method="POST" speechTimeout="auto" timeout="6" action="${next(add)}">${say(t)}</Gather><Redirect method="POST">${next(add, "&silent=1")}</Redirect>`;
  const open = (l: Lead) => missing(l).filter((m) => !asked.includes(m));
  if (turn === 0) {
    const m = open(lead)[0];
    return `<Response>${say(`Hi ${firstName(lead.name)}, this is an AI assistant calling for ${owner.name}. You can ask for a person at any time.`)}${ask(m ? QUESTIONS[m]! : "How can we help you?", m)}</Response>`;
  }
  const speech = String(p.SpeechResult ?? "").trim().slice(0, 500);
  if (!speech) return q.silent && turn >= 2 ? end(`No problem, ${owner.name} will follow up. Goodbye.`) : `<Response>${ask("Sorry, I didn't catch that. Could you say it again?")}</Response>`;
  if (!(await once(lead, `${a.id}_${turn}`, `${lead.name} said on the AI call`, speech, { direction: "in" }))) return `<Response>${ask("Sorry, could you say that again?")}</Response>`; // Twilio repeated the same turn
  const save = (set: Parameters<typeof updateLead>[2]) => updateLead(owner, lead.id, { contactState: "connected", ...set }, "ai");
  if (NO_CALLS.test(speech)) { await save({ consent: "opted_out", nextAction: "Asked not to be contacted (AI call)" }); await notifyOwners(lead, `${lead.name} asked not to be contacted`, `On the AI call: "${speech}"`); return end("Understood. We won't contact you again. Goodbye."); }
  const intent = classifyReply(speech);
  if (intent === "handoff" || intent === "escalate") {
    await save({ nextAction: `Call ${lead.name} back: they asked for a person`, nextFollowUpAt: new Date().toISOString() });
    await pauseForPerson(lead, "asked for a person on the AI call");
    await notifyOwners(lead, `Call back: ${lead.name}`, `On the AI call: "${speech.slice(0, 200)}"`, { handoff: true });
    const ring = typeof a.data.ring === "string" ? e164(a.data.ring) : null;
    return ring ? `<Response>${say(`Of course, connecting you to ${owner.name}.`)}<Dial callerId="${xml(env.TWILIO_FROM_NUMBER ?? "")}" timeout="30"><Number>${ring}</Number></Dial></Response>` : end(`Of course. ${owner.name} will call you back. Goodbye.`);
  }
  if (intent === "not_interested" || intent === "chose_other") { await save({ nextAction: `Said on the AI call: "${speech.slice(0, 200)}". Close the lead if you agree`, nextFollowUpAt: new Date().toISOString() }); return end("Thanks for letting us know. Have a great day. Goodbye."); }
  // The question just asked tells which field the answer belongs to; the words are kept as spoken.
  const field = asked.at(-1), row = await save({ notes: `${lead.notes}\n[AI call] ${speech}`.trim().slice(-5000), ...(field === "service" && !lead.interest ? { interest: speech.slice(0, 300) } : field === "budget" && !lead.budget ? { budget: speech.slice(0, 80) } : {}) });
  const m = open(row)[0];
  if (m && turn < 6) return `<Response>${ask(`Thanks. ${QUESTIONS[m]}`, m)}</Response>`;
  const s = await leadQualify(lead.userId, { leadId: lead.id });
  await updateLead(owner, lead.id, { nextAction: "AI call done: send the details they asked for", nextFollowUpAt: new Date().toISOString() }, "ai");
  await logLead(lead.userId, lead.id, `AI call summary · ${lead.name}`, `Score ${s.score}. ${s.reasons.join("; ")}. Still missing: ${s.qualification.missing.join(", ") || "nothing"}.`, { call: "ai_summary" });
  return end(`Thank you, I've noted that. ${owner.name} will get back to you shortly. Goodbye.`);
}
export async function aiCallStatus(callId: string, p: Record<string, string>) {
  const label = ({ completed: "ended", busy: "busy", "no-answer": "not answered", failed: "failed", canceled: "cancelled" } as Record<string, string>)[String(p.CallStatus)], found = label ? await callOf(callId) : null;
  if (!found || !(await once(found.lead, `${callId}_${p.CallStatus}`, `AI call ${label} · ${found.lead.name}`, p.CallDuration ? `${Number(p.CallDuration) || 0} seconds` : ""))) return;
  if (label !== "ended") await updateLead(await actorFor(found.lead.userId), found.lead.id, { nextAction: `AI call ${label}: message them or try again later`, nextFollowUpAt: new Date(Date.now() + 3 * 3_600_000).toISOString() }, "ai");
}
