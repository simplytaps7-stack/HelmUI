import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { AccessToken, RoomAgentDispatch, RoomConfiguration } from "livekit-server-sdk";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { sbServices } from "../db/schema.js";
import { notify, notifyOwners, pauseForPerson } from "./sb-lead-tools.js";
import { actorFor, err, getLead, getLeadSettings, logLead, money, updateLead } from "./sb-leads.js";

// Live voice agent: room tokens for the browser caller, and the data the agent worker (src/live-agent.ts) reads and writes.
export const LIVE_AGENT_NAME = "helm-live";
export const liveConfigured = () => Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET && env.STT_API_KEY);

/** Token for the caller's browser. The room asks for exactly one Helm agent, which gets the owner and lead ids. */
export async function liveSession(ownerId: string, leadId?: string) {
  if (!liveConfigured()) throw err("live_not_configured", "Live calls need LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET and STT_API_KEY.", 503);
  const owner = await actorFor(ownerId), room = `helm-live-${randomUUID().slice(0, 12)}`;
  if (leadId && (await getLead(owner, leadId)).userId !== ownerId) throw err("not_found", "Lead not found", 404);
  const at = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, { identity: `caller-${ownerId}`, name: owner.name, ttl: "30m" });
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  at.roomConfig = new RoomConfiguration({ agents: [new RoomAgentDispatch({ agentName: LIVE_AGENT_NAME, metadata: JSON.stringify({ ownerId, leadId: leadId ?? null }) })] });
  return { url: env.LIVEKIT_URL!, token: await at.toJwt(), room };
}
/** What the business sells, as the owner entered it. */
export async function liveFindServices(ownerId: string, q: { need?: string | null; maxBudget?: number | null }) {
  const { currency } = await getLeadSettings(ownerId), words = (q.need ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3);
  const rows = await getDb().select().from(sbServices).where(and(eq(sbServices.userId, ownerId), eq(sbServices.status, "active"))).limit(500), score = (s: (typeof rows)[number]) => words.filter((w) => `${s.name} ${s.category} ${s.description}`.toLowerCase().includes(w)).length;
  return rows.filter((s) => (!words.length || score(s) > 0) && (!q.maxBudget || !s.price || s.price <= q.maxBudget * 1.1)).sort((a, b) => score(b) - score(a)).slice(0, 3).map((s) => ({ name: s.name, description: s.description.slice(0, 200), price: s.priceLabel || (s.price ? money(s.price, currency) : "price on request") }));
}
export async function liveHandoff(ownerId: string, leadId: string | null, reason: string) {
  const body = `Asked for a person on the live AI call: "${reason.slice(0, 200)}"`;
  if (!leadId) return notify(ownerId, "Call back: live caller", body, { handoff: true });
  const owner = await actorFor(ownerId), lead = await getLead(owner, leadId);
  await updateLead(owner, leadId, { nextAction: `Call ${lead.name} back: they asked for a person on the live call`.slice(0, 300), nextFollowUpAt: new Date().toISOString() }, "ai");
  await pauseForPerson(lead, "asked for a person on the live call");
  await logLead(ownerId, leadId, `Live call handed to a person · ${lead.name}`, reason.slice(0, 500), { call: "live_handoff" }, "attention");
  await notifyOwners(lead, `Call back: ${lead.name}`, body, { handoff: true });
}
export async function liveSaveTranscript(ownerId: string, leadId: string | null, room: string, lines: { role: string; text: string }[]) {
  if (lines.length) await logLead(ownerId, leadId ?? "", `Live AI call · ${lines.filter((l) => l.role === "user").length} answers`, lines.map((l) => `${l.role === "user" ? "Caller" : "Assistant"}: ${l.text}`).join("\n").slice(0, 8000), { call: "live_transcript", room });
}
