import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "./client.js";
import { authAccounts, oauthStates, sessions, userCredentials, users } from "./schema.js";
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
    // Password sign-up does not prove who owns the address; Google does. So the first Google sign-in removes a password (and its sessions) someone else may have set.
    if (userId && (await db.delete(userCredentials).where(eq(userCredentials.userId, userId)).returning()).length) await db.delete(sessions).where(eq(sessions.userId, userId));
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

// ---------- email + password: scrypt$<salt>$<hash> ----------
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(password.normalize("NFKC"), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
const hashPassword = async (password: string) => { const salt = randomBytes(16); return `scrypt$${salt.toString("base64url")}$${(await derive(password, salt)).toString("base64url")}`; };
export async function createPasswordUser(input: { email: string; password: string; name: string }) {
  const passwordHash = await hashPassword(input.password);
  return getDb().transaction(async (tx) => {
    if ((await tx.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${input.email}`).limit(1)).length) return null;
    const [user] = await tx.insert(users).values({ id: newId("usr"), email: input.email, name: input.name }).onConflictDoNothing().returning();
    if (!user) return null;
    await tx.insert(userCredentials).values({ userId: user.id, passwordHash });
    return user;
  });
}
const DUMMY = `scrypt$${randomBytes(16).toString("base64url")}$${randomBytes(32).toString("base64url")}`; // same work for unknown emails, so timing does not reveal accounts
export async function checkPassword(email: string, password: string) {
  const [row] = await getDb().select({ user: users, hash: userCredentials.passwordHash }).from(users).innerJoin(userCredentials, eq(userCredentials.userId, users.id)).where(sql`lower(${users.email}) = ${email}`).limit(1);
  const [, salt, hash] = (row?.hash ?? DUMMY).split("$");
  const want = Buffer.from(hash, "base64url"), got = await derive(password, Buffer.from(salt, "base64url"));
  return want.length === got.length && timingSafeEqual(want, got) && row ? row.user : null;
}
