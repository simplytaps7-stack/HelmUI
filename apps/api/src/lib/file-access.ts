import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";

function secret() { return env.SESSION_SECRET.trim(); }

export function signFileAccess(fileId: string, userId: string, expiresAtMs: number) {
  const payload = `${fileId}.${userId}.${expiresAtMs}`;
  const sig = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${expiresAtMs}.${sig}`;
}

export function verifyFileAccess(fileId: string, userId: string, token: string | undefined | null) {
  if (!token) return false;
  const [expStr, sig] = String(token).split(".", 2);
  const exp = Number(expStr);
  if (!expStr || !sig || !Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = signFileAccess(fileId, userId, exp);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
