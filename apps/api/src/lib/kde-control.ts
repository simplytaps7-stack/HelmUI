import { env } from "../config/env.js";

/** Quotes text for bash so nothing in it can run as a command. */
export const shq = (v: string) => `'${v.replace(/'/g, "'\\''")}'`;

function headers() {
  const token = env.KDE_CONTROL_TOKEN?.trim();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function base() {
  return (env.KDE_CONTROL_URL || "").replace(/\/$/, "");
}

export async function kdeControl(path: string, init: RequestInit = {}) {
  const b = base();
  if (!b) return { ok: false, status: 503, body: { error: { code: "kde_control_not_configured", message: "KDE_CONTROL_URL not configured", retryable: false } } };
  const h = new Headers(init.headers || {});
  const baseHeaders = headers();
  for (const [k, v] of Object.entries(baseHeaders)) if (!h.has(k)) h.set(k, v);
  let resp: Response;
  // The longest desktop command may run 120 s. No reply does not mean nothing happened, so it is not marked as safe to repeat.
  try { resp = await fetch(b + path, { signal: AbortSignal.timeout(130_000), ...init, headers: h }); }
  catch (e: any) { const late = e?.name === "TimeoutError"; return { ok: false, status: late ? 504 : 502, body: { error: { code: late ? "desktop_timeout" : "desktop_unreachable", message: late ? "The computer did not answer in time." : "The computer is not running. Start it with: docker compose --profile desktop up -d desktop", retryable: false } } }; }
  const ct = resp.headers.get("content-type") || "";
  if (ct.includes("application/json")) return { ok: resp.ok, status: resp.status, body: await resp.json().catch(() => ({})), contentType: ct };
  const buf = Buffer.from(await resp.arrayBuffer());
  return { ok: resp.ok, status: resp.status, body: buf, contentType: ct };
}
