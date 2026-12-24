import { Router } from "express";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { userCredentials, users } from "../db/schema.js";
import { newId } from "../lib/ids.js";
import { rateLimit } from "../middleware/rate-limit.js";
import { z } from "zod";
import { env } from "../config/env.js";
import { consumeOAuthState, createOAuthState, upsertGoogleUser } from "../db/auth.js";
import { createDemoSession, createDevSession, createSessionForUser, deleteSessionByToken, ensureUserShell, SESSION_COOKIE_NAME } from "../db/bootstrap.js";
import { AppError, validateBody } from "../middleware/errors.js";
import { logger } from "../lib/logger.js";
import { getSessionToken, requireAuth } from "../middleware/auth.js";

export const authRouter = Router();

const devSessionSchema = z.object({
  email: z.string().email().optional(),
  name: z.string().trim().min(1).max(200).optional(),
  role: z.enum(["agent", "broker"]).optional(),
}).strict().optional();

const demoSessionSchema = z.object({
  role: z.enum(["agent", "broker"]).optional(),
}).strict();

function cookieSecure() {
  if (typeof env.AUTH_COOKIE_SECURE === "string") return env.AUTH_COOKIE_SECURE === "true";
  return env.NODE_ENV === "production";
}
function cookieOptions(expires?: Date) {
  return { httpOnly: true, sameSite: "lax" as const, secure: cookieSecure(), path: "/", ...(expires ? { expires } : {}) };
}
function googleConfigured() {
  return Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim() && (env.GOOGLE_OAUTH_REDIRECT_URL?.trim() || env.API_PUBLIC_URL?.trim() || env.PORT));
}
function googleRedirectUri() {
  const explicit = env.GOOGLE_OAUTH_REDIRECT_URL?.trim();
  if (explicit) return explicit;
  // Use the web-app origin (nginx/vite proxies /v1 to the API) so the OAuth callback and the
  // session cookie land on the same origin the SPA runs on. API_PUBLIC_URL alone points at the API
  // port, which leaves the cookie on the wrong origin in proxy-mode dev.
  const base = (env.APP_WEB_URL?.trim() || env.API_PUBLIC_URL?.trim() || `http://localhost:${env.PORT}`).replace(/\/$/, "");
  return `${base}/v1/auth/google/callback`;
}
function safeNext(next: unknown) {
  const v = typeof next === "string" ? next : "";
  if (!v.startsWith("/")) return "/";
  if (v.startsWith("//")) return "/";
  return v;
}
function base64url(buf: Buffer) { return buf.toString("base64url"); }
function sha256base64url(s: string) { return base64url(createHash("sha256").update(s).digest()); }

async function exchangeGoogleCode(code: string, codeVerifier: string) {
  const body = new URLSearchParams({
    code,
    client_id: env.GOOGLE_CLIENT_ID!.trim(),
    client_secret: env.GOOGLE_CLIENT_SECRET!.trim(),
    redirect_uri: googleRedirectUri(),
    grant_type: "authorization_code",
    code_verifier: codeVerifier,
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AppError({ code: "google_oauth_failed", message: data?.error_description || data?.error || "Google token exchange failed", status: 502, retryable: true });
  }
  return data as { access_token?: string; id_token?: string; refresh_token?: string; expires_in?: number; scope?: string; token_type?: string };
}

async function fetchGoogleProfile(accessToken: string) {
  const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AppError({ code: "google_profile_failed", message: data?.error_description || data?.error || "Failed to fetch Google profile", status: 502, retryable: true });
  }
  return data;
}

authRouter.get("/google/start", async (req, res) => {
  try {
    if (!googleConfigured()) {
      const msg = "Google Sign-In is not configured (set GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET)";
      return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/?auth_error=${encodeURIComponent(msg)}`);
    }
    const codeVerifier = base64url(randomBytes(32));
    const codeChallenge = sha256base64url(codeVerifier);
    const nonce = base64url(randomBytes(16));
    const nextPath = safeNext(req.query.next);
    const { state, expiresAt } = await createOAuthState({ provider: "google", redirectTo: nextPath, nonce, codeVerifier, ttlMs: 10 * 60 * 1000 });

    res.cookie("helm_google_oauth_state", state, { ...cookieOptions(expiresAt), httpOnly: true });
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID!.trim());
    url.searchParams.set("redirect_uri", googleRedirectUri());
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", state);
    url.searchParams.set("nonce", nonce);
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("access_type", "online");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("prompt", "select_account");
    res.redirect(url.toString());
  } catch (err: any) {
    console.error("[helm-api] Google sign-in start failed:", err?.message || err);
    res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/?auth_error=${encodeURIComponent(`could not start (${err?.message || "unknown error"})`)}`);
  }
});

authRouter.get("/google/callback", async (req, res) => {
  try {
    const err = typeof req.query.error === "string" ? req.query.error : "";
    if (err) {
      const msg = typeof req.query.error_description === "string" ? req.query.error_description : err;
      return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/?auth_error=${encodeURIComponent(msg)}`);
    }
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const cookieState = getSessionTokenFromCookieHeader(req.headers.cookie, "helm_google_oauth_state");
    if (!state || !code) {
      return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/?auth_error=${encodeURIComponent("Google sign-in could not be completed. Please try again.")}`);
    }
    // Cookie is a best-effort CSRF check; DB state is single-use + TTL and is the source of truth.
    if (cookieState && cookieState !== state) {
      return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/?auth_error=${encodeURIComponent("Google sign-in session mismatch. Please try again.")}`);
    }
    const row = await consumeOAuthState("google", state);
    if (!row || !row.codeVerifier) {
      return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/?auth_error=${encodeURIComponent("Google sign-in expired. Please try again.")}`);
    }
    const token = await exchangeGoogleCode(code, row.codeVerifier);
    if (!token.access_token) throw new AppError({ code: "google_oauth_failed", message: "Google token response missing access_token", status: 502, retryable: true });
    const profile = await fetchGoogleProfile(token.access_token);
    if (!profile?.sub) throw new AppError({ code: "google_profile_failed", message: "Google profile missing subject", status: 502, retryable: true });
    const user = await upsertGoogleUser(profile, {
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : undefined,
      scope: token.scope,
    });
    await ensureUserShell({ id: user.id, email: user.email, name: user.name, avatarUrl: (user as any).avatarUrl ?? null });
    const session = await createSessionForUser(user.id);
    res.clearCookie("helm_google_oauth_state", { path: "/" });
    res.cookie(SESSION_COOKIE_NAME, session.token, cookieOptions(session.expiresAt));
    const nextPath = safeNext(row.redirectTo || "/");
    const target = new URL(nextPath, env.APP_WEB_URL);
    target.searchParams.set("auth", "google");
    res.redirect(target.toString());
  } catch (err: any) {
    // Send the user back to the app with the reason instead of a raw JSON error on the API port.
    console.error("[helm-api] Google sign-in failed:", err?.message || err);
    const hint = /redirect_uri/i.test(String(err?.message)) ? ` (add ${googleRedirectUri()} to the Google OAuth client's redirect URIs)` : /invalid_client|unauthorized/i.test(String(err?.message)) ? " (check GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)" : "";
    res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/?auth_error=${encodeURIComponent(`${err?.message || "unknown error"}${hint}`)}`);
  }
});

function getSessionTokenFromCookieHeader(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function devSessionEnabled() {
  if (env.NODE_ENV === "production") return false;
  if (env.ALLOW_DEV_SESSION === "true") return true;
  if (env.ALLOW_DEV_SESSION === "false") return false;
  return env.NODE_ENV === "development" || env.NODE_ENV === "test";
}

function demoLoginEnabled() {
  if (env.ALLOW_DEMO_LOGIN === "true") return true;
  if (env.ALLOW_DEMO_LOGIN === "false") return false;
  return env.NODE_ENV !== "production"; // on by default outside production; set ALLOW_DEMO_LOGIN=true to allow in prod
}

authRouter.post("/demo-session", (req, res, next) => {
  if (!demoLoginEnabled()) {
    return next(new AppError({ code: "not_found", message: "Route not found", status: 404, retryable: false }));
  }
  const parsed = demoSessionSchema.safeParse(req.body ?? {});
  if (!parsed.success) return next(parsed.error);
  createDemoSession(parsed.data.role)
    .then(({ token, expiresAt, user }) => {
      res.cookie(SESSION_COOKIE_NAME, token, cookieOptions(expiresAt));
      res.json({ ok: true, expiresAt: expiresAt.toISOString(), user });
    })
    .catch(next);
});

authRouter.post("/dev-session", (req, res, next) => {
  if (!devSessionEnabled()) {
    return next(new AppError({ code: "not_found", message: "Route not found", status: 404, retryable: false }));
  }
  const parsed = devSessionSchema.safeParse(req.body ?? {});
  if (!parsed.success) return next(parsed.error);
  createDevSession(parsed.data || undefined)
    .then(({ token, expiresAt, user }) => {
      res.cookie(SESSION_COOKIE_NAME, token, cookieOptions(expiresAt));
      res.json({ ok: true, expiresAt: expiresAt.toISOString(), user });
    })
    .catch(next);
});

// ---- Email + password ----
const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
async function hashPassword(pw: string) { const salt = randomBytes(16); return `scrypt$${salt.toString("base64")}$${(await scryptAsync(pw.normalize("NFKC"), salt, 32, SCRYPT)).toString("base64")}`; }
async function passwordMatches(pw: string, stored?: string) {
  const [, salt, key] = (stored || `scrypt$${"A".repeat(22)}==$${"A".repeat(43)}=`).split("$"); // unknown accounts cost the same time
  const got = await scryptAsync(pw.normalize("NFKC"), Buffer.from(salt, "base64"), 32, SCRYPT);
  return timingSafeEqual(got, Buffer.from(key, "base64")) && !!stored;
}
const emailField = z.string().trim().toLowerCase().max(320).email();
const passwordField = z.string().min(10, "Use at least 10 characters").max(200);
const authErr = (code: string, message: string, status: number) => new AppError({ code, message, status, retryable: false });
const passwordLimit = rateLimit("password", { windowMs: 15 * 60_000, max: 30 });
// shortcut: failures are counted per API process, move to the database when running more than one.
const failures = new Map<string, { n: number; until: number }>();
function assertNotLocked(email: string) { const f = failures.get(email); if (f && f.until > Date.now() && f.n >= 8) throw authErr("too_many_attempts", "Too many wrong passwords for this account. Try again in 15 minutes.", 429); }
function noteFailure(email: string) { const f = failures.get(email); if (failures.size > 10_000) failures.clear(); failures.set(email, f && f.until > Date.now() ? { n: f.n + 1, until: f.until } : { n: 1, until: Date.now() + 15 * 60_000 }); }

authRouter.get("/options", (_req, res) => { res.json({ google: googleConfigured(), password: true, demo: demoLoginEnabled() }); });

authRouter.post("/password/signup", passwordLimit, validateBody(z.object({ name: z.string().trim().min(1).max(200), email: emailField, password: passwordField }).strict()), async (req, res, next) => {
  try {
    const { name, email, password } = req.body; const db = getDb(); const passwordHash = await hashPassword(password); const id = newId("usr");
    const [created] = await db.insert(users).values({ id, email, name }).onConflictDoNothing().returning({ id: users.id });
    if (!created) throw authErr("account_exists", "An account with this email already exists. Sign in instead.", 409);
    await db.insert(userCredentials).values({ userId: id, passwordHash }); await ensureUserShell({ id, email, name });
    const s = await createSessionForUser(id); res.cookie(SESSION_COOKIE_NAME, s.token, cookieOptions(s.expiresAt)); res.status(201).json({ ok: true, user: { id, email, name } });
  } catch (err) { next(err); }
});
authRouter.post("/password/login", passwordLimit, validateBody(z.object({ email: emailField, password: z.string().min(1).max(200), remember: z.boolean().default(true) }).strict()), async (req, res, next) => {
  try {
    const { email, password, remember } = req.body; assertNotLocked(email);
    const [row] = await getDb().select({ id: users.id, email: users.email, name: users.name, hash: userCredentials.passwordHash }).from(users).innerJoin(userCredentials, eq(userCredentials.userId, users.id)).where(eq(users.email, email)).limit(1);
    if (!(await passwordMatches(password, row?.hash))) { noteFailure(email); throw authErr("invalid_credentials", "Email or password is not correct.", 401); }
    failures.delete(email); const s = await createSessionForUser(row.id); res.cookie(SESSION_COOKIE_NAME, s.token, cookieOptions(remember ? s.expiresAt : undefined)); res.json({ ok: true, user: { id: row.id, email: row.email, name: row.name } });
  } catch (err) { next(err); }
});
authRouter.post("/password/change", passwordLimit, requireAuth, validateBody(z.object({ currentPassword: z.string().max(200).optional(), newPassword: passwordField }).strict()), async (req, res, next) => {
  try {
    const db = getDb(); const userId = req.user!.id; const [cred] = await db.select().from(userCredentials).where(eq(userCredentials.userId, userId)).limit(1);
    if (cred) { assertNotLocked(req.user!.email); if (!(await passwordMatches(req.body.currentPassword || "", cred.passwordHash))) { noteFailure(req.user!.email); throw authErr("invalid_credentials", "The current password is not correct.", 400); } }
    const passwordHash = await hashPassword(req.body.newPassword); await db.insert(userCredentials).values({ userId, passwordHash }).onConflictDoUpdate({ target: userCredentials.userId, set: { passwordHash, updatedAt: new Date() } });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

authRouter.get("/me", requireAuth, async (req, res) => {
  res.json({ user: req.user });
});

authRouter.post("/logout", requireAuth, async (req, res, next) => {
  try {
    const token = getSessionToken(req);
    if (token) await deleteSessionByToken(token);
    res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
