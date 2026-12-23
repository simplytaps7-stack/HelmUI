import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "./client.js";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { authAccounts, oauthStates, sessions, users } from "./schema.js";
import { newId } from "../lib/ids.js";

export type GoogleProfile = {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

export async function upsertGoogleUser(profile: GoogleProfile, tokens: { accessToken?: string; refreshToken?: string; expiresAt?: Date; scope?: string }) {
  const db = getDb();
  const provider = "google";
  const providerAccountId = String(profile.sub || "").trim();
  if (!providerAccountId) throw new Error("Google profile missing sub");
  const email = (profile.email || "").trim().toLowerCase();
  const name = (profile.name || email.split("@")[0] || "Helm User").trim().slice(0, 200);
  const avatarUrl = profile.picture || null;

  const [existingAccount] = await db.select().from(authAccounts)
    .where(and(eq(authAccounts.provider, provider), eq(authAccounts.providerAccountId, providerAccountId))).limit(1);

  let userId = existingAccount?.userId;
  if (!userId && email) {
    const [byEmail] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    userId = byEmail?.id;
    if (userId) { // the password account never proved it owns this email; Google just did, so the old password and its sessions stop working
      const dropped = await db.delete(authAccounts).where(and(eq(authAccounts.provider, "password"), eq(authAccounts.userId, userId))).returning({ id: authAccounts.id });
      if (dropped.length) await db.delete(sessions).where(eq(sessions.userId, userId));
    }
  }
  if (!userId) userId = `usr_${providerAccountId.slice(0, 24)}`;

  await db.insert(users).values({ id: userId, email: email || `${providerAccountId}@google.local`, name, avatarUrl })
    .onConflictDoUpdate({ target: users.id, set: { email: email || `${providerAccountId}@google.local`, name, avatarUrl, updatedAt: new Date() } });

  const accountRow = {
    id: existingAccount?.id || newId("gaa"),
    userId,
    provider,
    providerAccountId,
    email: email || null,
    emailVerified: !!profile.email_verified,
    displayName: name,
    avatarUrl,
    scope: tokens.scope || null,
    accessToken: tokens.accessToken || null,
    refreshToken: tokens.refreshToken || existingAccount?.refreshToken || null,
    tokenExpiresAt: tokens.expiresAt || null,
    rawProfile: profile as any,
    updatedAt: new Date(),
    createdAt: existingAccount?.createdAt || new Date(),
  };
  if (existingAccount) {
    await db.update(authAccounts).set(accountRow).where(eq(authAccounts.id, existingAccount.id));
  } else {
    await db.insert(authAccounts).values(accountRow);
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return user!;
}

const derive = promisify(scrypt) as (password: string, salt: Buffer, len: number) => Promise<Buffer>;
export async function hashPassword(password: string) { const salt = randomBytes(16); return `${salt.toString("base64")}.${(await derive(password.normalize("NFKC"), salt, 64)).toString("base64")}`; }
export async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(".").map((v) => Buffer.from(v, "base64"));
  return timingSafeEqual(await derive(password.normalize("NFKC"), salt, 64), hash);
}
/** null when the email already has an account (Google, demo or password). */
export async function createPasswordUser(input: { email: string; password: string; name: string }) {
  const id = newId("usr"), hash = await hashPassword(input.password);
  return getDb().transaction(async (tx) => {
    const [user] = await tx.insert(users).values({ id, email: input.email, name: input.name }).onConflictDoNothing().returning();
    if (!user) return null;
    await tx.insert(authAccounts).values({ id: newId("gaa"), userId: id, provider: "password", providerAccountId: input.email, email: input.email, emailVerified: false, displayName: input.name, rawProfile: { hash } } as any);
    return user;
  });
}
const DUMMY = hashPassword(randomBytes(16).toString("hex")); // same work for unknown emails, so timing does not reveal who has an account
export async function findPasswordUser(email: string, password: string) {
  const [row] = await getDb().select({ raw: authAccounts.rawProfile, user: users }).from(authAccounts).innerJoin(users, eq(users.id, authAccounts.userId)).where(and(eq(authAccounts.provider, "password"), eq(authAccounts.providerAccountId, email))).limit(1);
  const ok = await checkPassword(password, String((row?.raw as any)?.hash || (await DUMMY)));
  return ok && row ? row.user : null;
}

export async function createOAuthState(input: { provider: string; redirectTo?: string; nonce?: string; codeVerifier?: string; ttlMs?: number }) {
  const id = newId("oas");
  const state = newId("state");
  const expiresAt = new Date(Date.now() + (input.ttlMs ?? 10 * 60 * 1000));
  await getDb().insert(oauthStates).values({
    id,
    provider: input.provider,
    state,
    nonce: input.nonce || null,
    codeVerifier: input.codeVerifier || null,
    redirectTo: input.redirectTo || null,
    expiresAt,
  });
  return { id, state, expiresAt };
}

export async function consumeOAuthState(provider: string, state: string) {
  const [row] = await getDb().select().from(oauthStates).where(and(eq(oauthStates.provider, provider), eq(oauthStates.state, state), isNull(oauthStates.consumedAt))).limit(1);
  if (!row) return null;
  if (row.expiresAt.getTime() < Date.now()) return null;
  await getDb().update(oauthStates).set({ consumedAt: new Date() }).where(eq(oauthStates.id, row.id));
  return row;
}

// ---------- password reset: one-time link, only its hash is stored ----------
const resetHash = (token: string) => createHash("sha256").update(token).digest("hex");
/** null when there is no password account for this email. */
export async function createPasswordReset(email: string) {
  const [a] = await getDb().select({ userId: authAccounts.userId }).from(authAccounts).where(and(eq(authAccounts.provider, "password"), eq(authAccounts.providerAccountId, email))).limit(1);
  if (!a) return null;
  const token = randomBytes(32).toString("base64url");
  await getDb().insert(oauthStates).values({ id: newId("rst"), provider: "reset", state: resetHash(token), codeVerifier: a.userId, expiresAt: new Date(Date.now() + 30 * 60_000) } as any);
  return token;
}
/** Uses the link once, sets the password and ends every session. */
export async function resetPassword(token: string, password: string) {
  const hash = await hashPassword(password);
  return getDb().transaction(async (tx) => {
    const [row] = await tx.update(oauthStates).set({ consumedAt: new Date() }).where(and(eq(oauthStates.provider, "reset"), eq(oauthStates.state, resetHash(token)), isNull(oauthStates.consumedAt), gt(oauthStates.expiresAt, new Date()))).returning();
    if (!row?.codeVerifier) return null;
    const [acc] = await tx.update(authAccounts).set({ rawProfile: { hash }, emailVerified: true } as any).where(and(eq(authAccounts.provider, "password"), eq(authAccounts.userId, row.codeVerifier))).returning();
    if (!acc) return null;
    await tx.update(oauthStates).set({ consumedAt: new Date() }).where(and(eq(oauthStates.provider, "reset"), eq(oauthStates.codeVerifier, row.codeVerifier), isNull(oauthStates.consumedAt)));
    await tx.delete(sessions).where(eq(sessions.userId, row.codeVerifier));
    return (await tx.select().from(users).where(eq(users.id, row.codeVerifier)).limit(1))[0] ?? null;
  });
}
