import { Router } from "express";
import type { Request, RequestHandler } from "express";
import { env } from "../config/env.js";
import { AppError } from "./errors.js";
import { getSessionUserByToken, SESSION_COOKIE_NAME } from "../db/bootstrap.js";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role?: string | null;
};

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export function getSessionToken(req: Request): string | undefined {
  const cookieToken = readCookie(req, SESSION_COOKIE_NAME);
  if (cookieToken) return cookieToken;
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  return undefined;
}

async function resolveUser(req: Request): Promise<AuthUser | null> {
  if (req.user) return req.user;
  const token = getSessionToken(req);
  if (!token) return null;
  const user = await getSessionUserByToken(token);
  if (user) req.user = user;
  return user;
}

export const optionalAuth: RequestHandler = (req, _res, next) => {
  if (!env.DATABASE_URL) return next();
  resolveUser(req).then(() => next()).catch(next);
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!env.DATABASE_URL) {
    return next(new AppError({ code: "database_not_configured", message: "DATABASE_URL is required", status: 503, retryable: true }));
  }
  resolveUser(req)
    .then((user) => {
      if (!user) {
        return next(new AppError({ code: "unauthorized", message: "Authentication required", status: 401, retryable: false }));
      }
      next();
    })
    .catch(next);
};
