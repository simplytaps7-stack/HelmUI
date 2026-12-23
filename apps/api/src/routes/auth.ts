import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { env } from "../config/env.js";
import { consumeOAuthState, createOAuthState, createPasswordReset, createPasswordUser, findPasswordUser, resetPassword, upsertGoogleUser } from "../db/auth.js";
import { createDemoSession, createDevSession, createSessionForUser, deleteSessionByToken, ensureUserShell, SESSION_COOKIE_NAME } from "../db/bootstrap.js";
import { AppError } from "../middleware/errors.js";
import { logger } from "../lib/logger.js";
import { mailConfigured, sendSystemEmail } from "../lib/mail.js";
import { getSessionToken, requireAuth } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rate-limit.js";

export const authRouter = Router();

const devSessionSchema = z.object({
  email: z.string().email().optional(),
  name: z.string().trim().min(1).max(200).optional(),
  role: z.enum(["agent", "broker"]).optional(),
}).strict().optional();

const demoSessionSchema = z.object({
  role: z.enum(["agent", "broker"]),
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

// What the login page can offer on this server.
authRouter.get("/options", (_req, res) => { res.json({ google: googleConfigured(), demo: demoLoginEnabled(), password: true, reset: mailConfigured() }); });

const emailField = z.string().trim().toLowerCase().email().max(320);
const remember = z.boolean().default(true); // off = the cookie ends with the browser
const signupSchema = z.object({ remember, email: emailField, password: z.string().min(10, "Please use at least 10 characters").max(200), name: z.string().trim().min(1).max(100) }).strict();
const loginSchema = z.object({ remember, email: emailField, password: z.string().min(1).max(200) }).strict();
// shortcut: counted in memory per API process, move to the database when more than one API instance runs.
const failures = new Map<string, { n: number; until: number }>();
const passwordLimit = rateLimit("auth-password", { windowMs: 10 * 60_000, max: 30 });
async function startSession(res: any, user: { id: string; email: string; name: string }, keep: boolean) {
  await ensureUserShell({ id: user.id, email: user.email, name: user.name });
  const session = await createSessionForUser(user.id);
  res.cookie(SESSION_COOKIE_NAME, session.token, cookieOptions(keep ? session.expiresAt : undefined));
  res.json({ ok: true, expiresAt: session.expiresAt.toISOString(), user: { id: user.id, email: user.email, name: user.name } });
}
authRouter.post("/signup", passwordLimit, async (req, res, next) => {
  try {
    const body = signupSchema.parse(req.body ?? {}), user = await createPasswordUser(body);
    if (!user) throw new AppError({ code: "email_in_use", message: "This email already has an account. Please log in instead.", status: 409, retryable: false });
    await startSession(res, user, body.remember);
  } catch (err) { next(err); }
});
authRouter.post("/login", passwordLimit, async (req, res, next) => {
  try {
    const { email, password, remember } = loginSchema.parse(req.body ?? {}), now = Date.now();
    for (const [k, v] of failures) if (v.until < now) failures.delete(k);
    if ((failures.get(email)?.n ?? 0) >= 8) throw new AppError({ code: "rate_limited", message: "Too many tries. Please wait 15 minutes and try again.", status: 429, retryable: true });
    const user = await findPasswordUser(email, password);
    if (!user) { failures.set(email, { n: (failures.get(email)?.n ?? 0) + 1, until: now + 15 * 60_000 }); throw new AppError({ code: "wrong_login", message: "The email or password is not right. Please try again.", status: 401, retryable: false }); }
    failures.delete(email);
    await startSession(res, user, remember);
  } catch (err) { next(err); }
});

async function mailReset(email: string) {
  const token = await createPasswordReset(email); if (!token) return;
  const r = await sendSystemEmail(email, "Choose a new Helm password", `Hello,\n\nOpen this link to choose a new password. It works once, for 30 minutes:\n${env.APP_WEB_URL.replace(/\/$/, "")}/?page=reset#${token}\n\nIf you did not ask for this, you can ignore this email. Helm will never ask you for your password.`);
  if (r.status !== "sent") logger.error({ status: r.status, result: r.result }, "password reset email failed");
}
authRouter.post("/forgot", passwordLimit, async (req, res, next) => {
  try {
    const { email } = z.object({ email: emailField }).strict().parse(req.body ?? {});
    if (!mailConfigured()) throw new AppError({ code: "not_configured", message: "Helm cannot send a reset email yet. Please contact us.", status: 503, retryable: false });
    if ((failures.get(`reset:${email}`)?.n ?? 0) < 3) { // at most three mails per address in 15 minutes
      failures.set(`reset:${email}`, { n: (failures.get(`reset:${email}`)?.n ?? 0) + 1, until: Date.now() + 15 * 60_000 });
      // Not awaited: the answer and its timing are the same whether or not the account exists.
      void mailReset(email).catch((err) => logger.error({ err }, "password reset failed"));
    }
    res.json({ ok: true });
  } catch (err) { next(err); }
});
authRouter.post("/reset", passwordLimit, async (req, res, next) => {
  try {
    const b = z.object({ token: z.string().min(20).max(100), password: signupSchema.shape.password }).strict().parse(req.body ?? {}), user = await resetPassword(b.token, b.password);
    if (!user) throw new AppError({ code: "link_ended", message: "This link has ended or was used already. Please ask for a new one.", status: 400, retryable: false });
    failures.delete(user.email.toLowerCase());
    await startSession(res, user, true);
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
