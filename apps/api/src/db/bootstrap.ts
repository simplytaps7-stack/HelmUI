import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { env } from "../config/env.js";
import { getDb } from "./client.js";
import { agentIdentities, notifications, sessions, threads, userPreferences, users } from "./schema.js";

export const DEV_USER = {
  id: "usr_local_dev",
  email: "tapas@example.com",
  name: "Tapas",
} as const;

export const SESSION_COOKIE_NAME = env.AUTH_COOKIE_NAME || "helm_session";

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function ensureDevSeed(): Promise<void> {
  const db = getDb();
  await db.insert(users).values({
    id: DEV_USER.id,
    email: DEV_USER.email,
    name: DEV_USER.name,
  }).onConflictDoUpdate({
    target: users.id,
    set: { email: DEV_USER.email, name: DEV_USER.name, updatedAt: new Date() },
  });

  await db.insert(userPreferences).values({
    userId: DEV_USER.id,
    theme: "sand",
  }).onConflictDoNothing();

  await db.insert(agentIdentities).values({
    userId: DEV_USER.id,
    name: "Helm",
    tone: "warm",
    avatar: "sky",
    showChatUpdates: true,
  }).onConflictDoNothing();

  const existingMain = await db.select({ id: threads.id }).from(threads)
    .where(and(eq(threads.userId, DEV_USER.id), eq(threads.isMain, true))).limit(1);
  if (existingMain.length === 0) {
    await db.insert(threads).values({
      id: "main",
      userId: DEV_USER.id,
      name: "Helm",
      archived: false,
      isMain: true,
    }).onConflictDoNothing();
  }

  const existingNotifs = await db.select({ count: sql<number>`count(*)::int` }).from(notifications)
    .where(eq(notifications.userId, DEV_USER.id));
  if ((existingNotifs[0]?.count ?? 0) === 0) {
    await db.insert(notifications).values([
      {
        id: "notif_seed_1",
        userId: DEV_USER.id,
        title: "Workspace ready",
        body: "Step 1 shell data is now backed by the database.",
        read: false,
        metadata: {},
      },
    ]).onConflictDoNothing();
  }
}

export async function ensureUserShell(user: { id: string; email: string; name: string; avatarUrl?: string | null }): Promise<void> {
  const db = getDb();
  await db.insert(users).values({ id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl ?? null }).onConflictDoUpdate({
    target: users.id,
    set: { email: user.email, name: user.name, avatarUrl: user.avatarUrl ?? null, updatedAt: new Date() },
  });
  await db.insert(userPreferences).values({ userId: user.id, theme: "sand" }).onConflictDoNothing();
  await db.insert(agentIdentities).values({ userId: user.id, name: "Volunteer Agent", tone: "warm", avatar: "sky", showChatUpdates: true }).onConflictDoNothing();
  const existingMain = await db.select({ id: threads.id }).from(threads).where(and(eq(threads.userId, user.id), eq(threads.isMain, true))).limit(1);
  if (existingMain.length === 0) {
    await db.insert(threads).values({ id: user.id === DEV_USER.id ? "main" : `main_${user.id}`, userId: user.id, name: "Volunteer Agent", archived: false, isMain: true }).onConflictDoNothing();
  }
}

export async function createSessionForUser(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await getDb().insert(sessions).values({
    id: `sess_${randomBytes(12).toString("hex")}`,
    tokenHash,
    userId,
    expiresAt,
  });
  return { token, expiresAt };
}

export async function createDevSession(input?: { email?: string; name?: string }): Promise<{ token: string; expiresAt: Date; user: { id: string; email: string; name: string } }> {
  await ensureDevSeed();
  const email = input?.email?.trim().toLowerCase();
  const isDefault = !email || email === DEV_USER.email.toLowerCase();
  const user = isDefault
    ? { ...DEV_USER }
    : { id: `usr_dev_${createHash("sha256").update(email).digest("hex").slice(0, 16)}`, email, name: input?.name?.trim() || email.split("@")[0] || "Dev User" };
  await ensureUserShell(user);
  const { token, expiresAt } = await createSessionForUser(user.id);
  return { token, expiresAt, user };
}

export async function createDemoSession(role: "agent" | "broker" | "coordinator" | "volunteer"): Promise<{ token: string; expiresAt: Date; user: { id: string; email: string; name: string; workspaceRole?: "agent" | "broker" } }> {
  if (role === "coordinator" || role === "volunteer") {
    const { DEMO_COORDINATOR, DEMO_VOLUNTEER, seedDemoOrg } = await import("../lib/volunteer-demo.js");
    for (const u of [DEMO_COORDINATOR, DEMO_VOLUNTEER]) await ensureUserShell(u);
    await seedDemoOrg();
    const user = role === "coordinator" ? DEMO_COORDINATOR : DEMO_VOLUNTEER;
    return { ...(await createSessionForUser(user.id)), user };
  }
  const demo = role === "broker"
    ? { id: "usr_demo_broker", email: "demo-broker@helm.demo", name: "Demo Broker (Judge)" }
    : { id: "usr_demo_agent", email: "demo-agent@helm.demo", name: "Demo Agent (Judge)" };
  await ensureUserShell(demo);
  await getDb().insert(userPreferences).values({ userId: demo.id, theme: "sand", workspaceRole: role })
    .onConflictDoUpdate({ target: userPreferences.userId, set: { workspaceRole: role, updatedAt: new Date() } });
  const { token, expiresAt } = await createSessionForUser(demo.id);
  return { token, expiresAt, user: { ...demo, workspaceRole: role } };
}

export async function getSessionUserByToken(token: string) {
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const rows = await getDb()
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      userId: users.id,
      email: users.email,
      name: users.name,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  await getDb().update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, row.sessionId));
  return { id: row.userId, email: row.email, name: row.name };
}

export async function deleteSessionByToken(token: string): Promise<void> {
  const tokenHash = hashSessionToken(token);
  await getDb().delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}
