// M33 live voice agent: LiveKit room tokens for the web caller, plus the data tools the agent worker (src/live-agent.ts) uses.
import { randomUUID } from "node:crypto";
import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { AccessToken, RoomAgentDispatch, RoomConfiguration } from "livekit-server-sdk";
import { getDb } from "../db/client.js";
import { notifications, reLeads, reProperties } from "../db/schema.js";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errors.js";
import { newId } from "./ids.js";
import { logLead, OPEN_STOCK } from "./re-lead-tools.js";

export const LIVE_AGENT_NAME = "helm-live";
export const liveConfigured = () => Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET && env.STT_API_KEY);

/** Token for the caller's browser; the room carries an explicit dispatch so exactly one Helm agent joins with the owner/lead context. */
export async function liveSession(ownerId: string, callerName: string, leadId?: string) {
  if (!liveConfigured()) throw new AppError({ code: "live_not_configured", message: "Live calls need LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET and STT_API_KEY", status: 503, retryable: false });
  if (leadId && !(await getDb().select({ id: reLeads.id }).from(reLeads).where(and(eq(reLeads.id, leadId), eq(reLeads.userId, ownerId))).limit(1))[0])
    throw new AppError({ code: "not_found", message: "Lead not found", status: 404, retryable: false });
  const room = `helm-live-${randomUUID().slice(0, 12)}`;
  const at = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, { identity: `caller-${ownerId}`, name: callerName, ttl: "30m" });
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  at.roomConfig = new RoomConfiguration({ agents: [new RoomAgentDispatch({ agentName: LIVE_AGENT_NAME, metadata: JSON.stringify({ ownerId, leadId: leadId ?? null }) })] });
  return { url: env.LIVEKIT_URL!, token: await at.toJwt(), room };
}

/** Open stock only (never under offer / sold / rented), cheapest-fit first. */
export async function liveFindListings(ownerId: string, q: { area?: string | null; beds?: number | null; maxBudgetAed?: number | null }) {
  const where = [eq(reProperties.userId, ownerId), inArray(reProperties.status, [...OPEN_STOCK])];
  if (q.area) where.push(sql`${reProperties.area} ilike ${"%" + q.area.trim() + "%"}`);
  if (q.beds) where.push(eq(reProperties.beds, q.beds));
  if (q.maxBudgetAed) where.push(lte(reProperties.priceAed, Math.round(q.maxBudgetAed * 1.1)));
  const rows = await getDb().select().from(reProperties).where(and(...where)).orderBy(reProperties.priceAed).limit(3);
  return rows.map((p) => ({ title: p.title, area: p.area, beds: p.beds, kind: p.kind, price: p.priceLabel || (p.priceAed ? `AED ${p.priceAed.toLocaleString("en-US")}` : "price on request") }));
}

/** Caller asked for a person: pause AI on the lead, notify owner + assignee, audit it. */
export async function liveHandoff(ownerId: string, leadId: string | null, reason: string) {
  const lead = leadId ? (await getDb().select().from(reLeads).where(and(eq(reLeads.id, leadId), eq(reLeads.userId, ownerId))).limit(1))[0] : undefined;
  const who = lead?.name ?? "Live caller";
  if (lead) {
    await getDb().update(reLeads).set({ cadence: { ...(lead.cadence as any), aiPaused: true, pausedReason: "asked for a person on live call" }, nextAction: `Call ${lead.name} back: asked for a person on the live call`, nextFollowUpAt: new Date(), updatedAt: new Date() } as any).where(eq(reLeads.id, lead.id));
    await logLead(ownerId, lead.id, `Live call handed to a person · ${lead.name}`, reason.slice(0, 500), { call: "live_handoff", ai: true }, "attention");
  }
  for (const uid of new Set([ownerId, lead?.assignedUserId].filter(Boolean) as string[]))
    await getDb().insert(notifications).values({ id: newId("ntf"), userId: uid, title: `Call back: ${who}`.slice(0, 300), body: `Asked for a person on the live AI call: "${reason.slice(0, 200)}"`, read: false, taskId: null, actionId: null, metadata: { kind: "re_lead", leadId, handoff: true, live: true } } as any);
}

/** Whole conversation into the audit trail when the call ends (lead timeline when known, otherwise the owner's activity feed). */
export async function liveSaveTranscript(ownerId: string, leadId: string | null, room: string, lines: { role: string; text: string }[]) {
  if (!lines.length) return;
  const detail = lines.map((l) => `${l.role === "user" ? "Caller" : "Agent"}: ${l.text}`).join("\n").slice(0, 8000);
  await logLead(ownerId, leadId ?? "", `Live AI call · ${lines.filter((l) => l.role === "user").length} caller turns`, detail, { call: "live_transcript", ai: true, room });
}
