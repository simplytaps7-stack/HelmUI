import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { AccessToken, RoomAgentDispatch, RoomConfiguration } from "livekit-server-sdk";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { eduClasses, eduEnrollments, eduSessions } from "../db/schema.js";
import { actorFor, bad, classFor, logEdu, myRosterIds, myWork, myWorkDto, notifyEdu, type Actor } from "./edu-core.js";
import { attention } from "./edu-ops.js";
import { pickByName } from "./edu-student-tools.js";

// Live audio over LiveKit: a room per class session, and a voice assistant (live-agent.ts) for one person.
export const LIVE_AGENT_NAME = "helm-edu-live";
export const liveReady = () => Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
export const assistantReady = () => liveReady() && Boolean(env.STT_API_KEY);
const needLive = (ok: boolean, what: string) => { if (!ok) throw bad("live_not_configured", `${what} is not set up on the server.`, 503); };
async function token(actor: Actor, room: string, teacher: boolean, ttl: string, config?: RoomConfiguration) {
  const at = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, { identity: actor.id, name: actor.name || actor.email, ttl });
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true, roomAdmin: teacher }); // a teacher can mute and remove people
  if (config) at.roomConfig = config;
  return { url: env.LIVEKIT_URL!, token: await at.toJwt(), room };
}
/** Teachers of the class and its active students, from 30 minutes before the session until 30 minutes after it. */
export async function joinClass(actor: Actor, sessionId: string, now = Date.now()) {
  needLive(liveReady(), "Live class");
  const none = () => bad("not_found", "Session not found", 404);
  const [s] = await getDb().select().from(eduSessions).where(eq(eduSessions.id, sessionId)).limit(1); if (!s) throw none();
  let teacher = false;
  if (actor.role === "teacher") teacher = !!(await classFor(actor, s.classId).catch(() => { throw none(); }));
  else {
    const roster = await myRosterIds(actor);
    const [e] = roster.length ? await getDb().select({ id: eduEnrollments.id }).from(eduEnrollments).innerJoin(eduClasses, eq(eduClasses.id, eduEnrollments.classId)).where(and(eq(eduEnrollments.classId, s.classId), eq(eduClasses.status, "active"), inArray(eduEnrollments.studentId, roster), eq(eduEnrollments.status, "active"))).limit(1) : [];
    if (!e) throw none();
  }
  if (s.status === "cancelled") throw bad("session_cancelled", "This session was cancelled.", 409);
  const end = s.endsAt.getTime() + 30 * 60_000; if (now < s.startsAt.getTime() - 30 * 60_000 || now > end) throw bad("session_not_open", "The room opens 30 minutes before the session and closes 30 minutes after it.", 409);
  return { ...(await token(actor, `edu-class-${s.id}`, teacher, `${Math.ceil((end - now) / 1000)}s`)), role: teacher ? "teacher" : "student" };
}
export async function talkToAssistant(actor: Actor) {
  needLive(assistantReady(), "The voice assistant");
  return token(actor, `edu-assistant-${randomUUID().slice(0, 12)}`, false, "20m", new RoomConfiguration({ agents: [new RoomAgentDispatch({ agentName: LIVE_AGENT_NAME, metadata: JSON.stringify({ userId: actor.id }) })] }));
}

// ---------- what the voice assistant may do: read the caller's own work, and pass a question to a teacher ----------
export async function liveWork(userId: string) {
  const a = await actorFor(userId);
  if (a.role === "student") return (await myWork(a)).map((w) => myWorkDto(w)).filter((w) => ["assigned", "missing", "needs_revision"].includes(w.status) && w.assignmentStatus === "published").slice(0, 10).map((w) => ({ title: w.title, class: w.className, due: w.dueAt, status: w.status }));
  return (await attention(a)).slice(0, 10).map((i) => ({ title: i.title, detail: i.detail }));
}
export async function liveAskTeacher(userId: string, question: string, className?: string | null) {
  const a = await actorFor(userId); const roster = a.role === "student" ? await myRosterIds(a) : [];
  const classes = roster.length ? await getDb().selectDistinct({ id: eduClasses.id, name: eduClasses.name, userId: eduClasses.userId }).from(eduEnrollments).innerJoin(eduClasses, eq(eduClasses.id, eduEnrollments.classId)).where(and(inArray(eduEnrollments.studentId, roster), eq(eduEnrollments.status, "active"), eq(eduClasses.status, "active"))) : [];
  const hit = className ? pickByName(classes, (c) => c.name, className) : null; const c = hit && !Array.isArray(hit) ? hit : classes.length === 1 ? classes[0] : null;
  if (!c) return classes.length ? { sent: false, ask: `Which class is it about: ${classes.map((x) => x.name).join(", ")}?` } : { sent: false, ask: "There is no teacher to pass this to." };
  await notifyEdu(c.userId, `Question from ${a.name || a.email}: ${c.name}`, question.slice(0, 1000), { classId: c.id, live: true });
  await logEdu(userId, `Question sent to the teacher of ${c.name}`, question, { classId: c.id, live: true }, "done");
  return { sent: true, class: c.name };
}
export async function liveSaveTranscript(userId: string, room: string, lines: { role: string; text: string }[]) {
  if (lines.length) await logEdu(userId, "Voice assistant conversation", lines.map((l) => `${l.role === "user" ? "You" : "Assistant"}: ${l.text}`).join("\n"), { live: "transcript", room }, "done");
}
