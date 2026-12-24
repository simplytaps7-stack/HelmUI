import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { env } from "../config/env.js";
import { consumeOAuthState, createOAuthState, upsertGoogleUser } from "../db/auth.js";
import { createDevSession, createSessionForUser, deleteSessionByToken, ensureUserShell, SESSION_COOKIE_NAME } from "../db/bootstrap.js";
import { AppError } from "../middleware/errors.js";
import { getSessionToken, requireAuth } from "../middleware/auth.js";

export const authRouter = Router();

const devSessionSchema = z.object({
  email: z.string().email().optional(),
  name: z.string().trim().min(1).max(200).optional(),
  role: z.enum(["teacher", "student"]).optional(),
}).strict().optional();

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
  const base = (env.API_PUBLIC_URL?.trim() || `http://localhost:${env.PORT}`).replace(/\/$/, "");
  return `${base}/v1/auth/google/callback`;
}
function safeNext(next: unknown) {
  const v = typeof next === "string" ? next : "";
  if (!v.startsWith("/")) return "/";
  if (v.startsWith("//")) return "/";
  // Prevent protocol-relative/open redirects; allow only in-app paths.
  return v;
}

function nextForRole(role: unknown) {
  return role === "teacher" ? "/teacher" : role === "student" ? "/student" : "/login?selectRole=1";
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

authRouter.get("/google/start", async (req, res, next) => {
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
  } catch (err) { next(err); }
});

authRouter.get("/google/callback", async (req, res, next) => {
  try {
    const err = typeof req.query.error === "string" ? req.query.error : "";
    if (err) {
      const msg = typeof req.query.error_description === "string" ? req.query.error_description : err;
      return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/?auth_error=${encodeURIComponent(msg)}`);
    }
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const cookieState = getSessionTokenFromCookieHeader(req.headers.cookie, "helm_google_oauth_state");
    if (!state || !code || !cookieState || cookieState !== state) {
      return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/login?auth_error=${encodeURIComponent("invalid_oauth_state")}`);
    }
    const row = await consumeOAuthState("google", state);
    if (!row || !row.codeVerifier) {
      return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/login?auth_error=${encodeURIComponent("oauth_state_expired")}`);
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
    const nextPath = safeNext(row.redirectTo || "/");
    const role = (user as any)?.role as "teacher" | "student" | null;
    const inferred = nextPath.startsWith("/teacher") ? "teacher" : nextPath.startsWith("/student") ? "student" : null;
    if ((role === "teacher" || role === "student") && inferred && inferred !== role) {
      res.clearCookie("helm_google_oauth_state", { path: "/" });
      const msg = `This account is registered as ${role}. Sign in to the ${role} workspace.`;
      return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/login/${inferred}?auth_error=${encodeURIComponent(msg)}`);
    }
    const session = await createSessionForUser(user.id);
    res.clearCookie("helm_google_oauth_state", { path: "/" });
    res.cookie(SESSION_COOKIE_NAME, session.token, cookieOptions(session.expiresAt));
    let targetPath = nextPath;
    if (role === "teacher" || role === "student") {
      if (nextPath === "/" || nextPath.startsWith("/login") || (inferred && inferred !== role)) targetPath = nextForRole(role);
      else targetPath = nextPath;
    } else {
      const pick = inferred;
      targetPath = pick ? `/login/${pick}?selectRole=1&next=${encodeURIComponent(nextForRole(pick))}` : `/login?selectRole=1&next=${encodeURIComponent("/")}`;
    }
    const target = new URL(targetPath, env.APP_WEB_URL);
    target.searchParams.set("auth", "google");
    res.redirect(target.toString());
  } catch (err) {
    const msg = err instanceof AppError ? err.code : "google_oauth_failed";
    return res.redirect(`${env.APP_WEB_URL.replace(/\/$/, "")}/login?auth_error=${encodeURIComponent(msg)}`);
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

export function devSessionEnabled() {
  if (env.NODE_ENV === "production") return false;
  if (env.ALLOW_DEV_SESSION === "true") return true;
  if (env.ALLOW_DEV_SESSION === "false") return false;
  return env.NODE_ENV === "development" || env.NODE_ENV === "test";
}

authRouter.post("/dev-session", (req, res, next) => {
  if (!devSessionEnabled()) {
    return next(new AppError({ code: "not_found", message: "Route not found", status: 404, retryable: false }));
  }
  const parsed = devSessionSchema.safeParse(req.body ?? {});
  if (!parsed.success) return next(parsed.error);
  createDevSession(parsed.data || undefined)
    .then(({ token, expiresAt, user }) => {
      const requestedRole = parsed.data?.role;
      if (requestedRole && user.role && requestedRole !== user.role) {
        return next(new AppError({ code: "workspace_role_mismatch", message: `This account is registered as ${user.role}. Sign in to the ${user.role} workspace.`, status: 403, retryable: false }));
      }
      res.cookie(SESSION_COOKIE_NAME, token, cookieOptions(expiresAt));
      res.json({ ok: true, expiresAt: expiresAt.toISOString(), user });
    })
    .catch(next);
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
