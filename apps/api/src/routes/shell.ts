import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { actions, agentIdentities, ideas, notifications, tasks, threads, userPreferences, users } from "../db/schema.js";

export const themeSchema = z.enum(["paper", "muse", "sand", "dusk", "ocean", "forest", "midnight", "rose", "graphite", "transparent"]);
export const toneSchema = z.enum(["warm", "concise", "thoughtful"]);
export const avatarSchema = z.string().trim().min(1).max(700000).refine((v) =>
  ["sky", "sand", "lilac", "bunny", "man", "woman"].includes(v) || /^https?:\/\//i.test(v) || v.startsWith("data:image/"),
  "Avatar must be a preset or an http(s)/data:image URL",
);
export const workspaceRoleSchema = z.enum(["agent", "broker"]);

export const preferencesPatchSchema = z.object({
  theme: themeSchema.optional(),
  autoWorkflowRecording: z.boolean().optional(),
  workspaceRole: workspaceRoleSchema.optional(),
  leadAutomationPaused: z.boolean().optional(),
}).strict();

export const identityPatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  tone: toneSchema.optional(),
  avatar: avatarSchema.optional(),
  pov: z.string().trim().max(2000).optional(),
  showChatUpdates: z.boolean().optional(),
}).strict().refine((v) => Object.keys(v).length > 0, { message: "At least one field is required" });

export async function getOrCreatePreferences(userId: string) {
  const db = getDb();
  const rows = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1);
  if (rows[0]) return rows[0];
  await db.insert(userPreferences).values({ userId, theme: "paper", autoWorkflowRecording: false, workspaceRole: "agent" } as any).onConflictDoNothing();
  return (await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1))[0]!;
}

export async function isAutoWorkflowRecordingEnabled(userId: string) {
  try {
    const prefs = await getOrCreatePreferences(userId) as any;
    return prefs?.autoWorkflowRecording === true;
  } catch {
    return false;
  }
}

export async function getOrCreateIdentity(userId: string) {
  const db = getDb();
  const rows = await db.select().from(agentIdentities).where(eq(agentIdentities.userId, userId)).limit(1);
  if (rows[0]) return rows[0];
  await db.insert(agentIdentities).values({ userId }).onConflictDoNothing();
  return (await db.select().from(agentIdentities).where(eq(agentIdentities.userId, userId)).limit(1))[0]!;
}

export async function getShellSummary(userId: string) {
  const db = getDb();
  const [unreadRow] = await db.select({ count: sql<number>`count(*)::int` }).from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));
  const [threadRow] = await db.select({ count: sql<number>`count(*)::int` }).from(threads)
    .where(and(eq(threads.userId, userId), eq(threads.archived, false)));
  const [actionRow] = await db.select({ count: sql<number>`count(*)::int` }).from(actions)
    .where(and(eq(actions.userId, userId), eq(actions.status, "awaiting_review")));
  const [activeTask] = await db.select({ id: tasks.id, title: tasks.title, status: tasks.status }).from(tasks)
    .where(and(eq(tasks.userId, userId), inArray(tasks.status, ["running", "waiting_approval", "waiting_input", "queued", "paused", "scheduled"])))
    .orderBy(desc(tasks.updatedAt)).limit(1);
  const [ideaRow] = await db.select({ count: sql<number>`count(*)::int` }).from(ideas)
    .where(and(eq(ideas.userId, userId), eq(ideas.status, "new")));
  return {
    unreadNotifications: unreadRow?.count ?? 0,
    awaitingApprovals: actionRow?.count ?? 0,
    newIdeas: ideaRow?.count ?? 0,
    activeTask: activeTask ? { id: activeTask.id, title: activeTask.title, status: activeTask.status } : null,
    threadCount: threadRow?.count ?? 0,
  };
}

export async function getMePayload(userId: string) {
  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;
  const [preferences, identity, summary] = await Promise.all([
    getOrCreatePreferences(userId),
    getOrCreateIdentity(userId),
    getShellSummary(userId),
  ]);
  return {
    user: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl },
    preferences: { theme: preferences.theme, autoWorkflowRecording: (preferences as any).autoWorkflowRecording === true, workspaceRole: ((preferences as any).workspaceRole === "broker" ? "broker" : "agent"), leadAutomationPaused: preferences.leadAutomationPaused === true },
    identity: {
      name: identity.name,
      tone: identity.tone,
      avatar: identity.avatar,
      pov: (identity as any).pov ?? "",
      showChatUpdates: identity.showChatUpdates,
    },
    summary,
  };
}
