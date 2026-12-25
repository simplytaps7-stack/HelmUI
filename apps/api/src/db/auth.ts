import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "./client.js";
import { authAccounts, oauthStates, users } from "./schema.js";
import { newId } from "../lib/ids.js";

export type GoogleProfile = {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

export async function upsertGoogleUser(profile: GoogleProfile, scope?: string) {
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
    scope: scope || null,
    accessToken: null, refreshToken: null, tokenExpiresAt: null, // Google tokens are used once to read the profile and never kept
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
