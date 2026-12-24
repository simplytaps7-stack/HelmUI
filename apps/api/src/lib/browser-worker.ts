import { env } from "../config/env.js";
import { assertPublicUrl } from "./net-guard.js";

export async function workerFetch(path: string, init: RequestInit = {}) {
  if (!env.BROWSER_WORKER_URL || !env.WORKER_TOKEN) {
    return { ok: false, status: 503, body: { error: { code: "browser_worker_not_configured", message: "BROWSER_WORKER_URL/WORKER_TOKEN not configured", retryable: false } } };
  }
  // Every page the worker is told to open passes the SSRF guard (covers chat, workflows and the sessions API).
  if (typeof init.body === "string" && /^\/sessions(\/[^/]+\/navigate)?$/.test(path)) {
    let target: unknown; try { target = JSON.parse(init.body).url; } catch {}
    if (typeof target === "string" && target) {
      try { await assertPublicUrl(target); } catch (e: any) { return { ok: false, status: 400, body: { error: { code: e?.code || "url_not_allowed", message: e?.message || "URL not allowed", retryable: false } } }; }
    }
  }
  const url = env.BROWSER_WORKER_URL.replace(/\/$/, "") + path;
  const headers = new Headers(init.headers || {});
  headers.set("Authorization", `Bearer ${env.WORKER_TOKEN}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  let resp: Response;
  try { resp = await fetch(url, { signal: AbortSignal.timeout(130_000), ...init, headers }); }
  catch (e: any) { const late = e?.name === "TimeoutError"; return { ok: false, status: late ? 504 : 502, body: { error: { code: late ? "browser_timeout" : "browser_unreachable", message: late ? "The browser did not answer in time." : "The browser service is not running. Start it with: docker compose up -d browser-worker", retryable: false } } }; }
  const ct = resp.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    const body = await resp.json().catch(() => ({}));
    return { ok: resp.ok, status: resp.status, body };
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  return { ok: resp.ok, status: resp.status, body: buf, contentType: ct };
}
