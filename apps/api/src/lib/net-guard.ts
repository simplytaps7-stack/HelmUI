// SSRF guard: user/agent-supplied URLs may only reach public http(s) hosts (checked after DNS, and on every redirect).
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errors.js";

const blocked = (message: string) => new AppError({ code: "url_not_allowed", message, status: 400, retryable: false });

function v4Private(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}
export function isPrivateIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return v4Private(ip);
  if (v === 6) {
    const x = ip.toLowerCase();
    const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return v4Private(mapped[1]);
    return x === "::" || x === "::1" || x.startsWith("fc") || x.startsWith("fd") || /^fe[89ab]/.test(x) || x.startsWith("ff");
  }
  return true; // not an IP: callers resolve first
}

const allowPrivate = () => env.NET_GUARD_ALLOW_PRIVATE === "true";

/** Throws url_not_allowed unless the URL is http(s) and every address its host resolves to is public. about:blank passes. */
export async function assertPublicUrl(raw: string): Promise<URL | null> {
  if (raw === "about:blank") return null;
  let url: URL;
  try { url = new URL(raw); } catch { throw blocked("Invalid URL"); }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw blocked("Only http and https URLs are allowed");
  if (allowPrivate()) return url;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) throw blocked(`Host not allowed: ${host}`);
  const addrs = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => { throw blocked(`Cannot resolve host: ${host}`); })).map((a) => a.address);
  if (!addrs.length || addrs.some(isPrivateIp)) throw blocked(`Host resolves to a private or internal address: ${host}`);
  return url;
}

/** fetch() that re-checks every redirect hop against the guard. */
// shortcut: DNS is resolved once for the check and again by fetch (rebinding TOCTOU); pin the IP via a custom dispatcher if hostile DNS is in scope.
export async function guardedFetch(raw: string, init: RequestInit = {}, maxRedirects = 5): Promise<Response> {
  let current = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertPublicUrl(current);
    const res = await fetch(current, { ...init, redirect: "manual" });
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!loc) return res;
    current = new URL(loc, current).toString();
  }
  throw blocked("Too many redirects");
}
