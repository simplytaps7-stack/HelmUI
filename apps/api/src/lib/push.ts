// M27 Web Push: new notifications reach the user's browser even when Helm is closed. Each notification is claimed once (pushed_at),
// so the API inline workers and the worker never double-send; dead subscriptions (404/410) are removed.
import { isIP } from "node:net";
import webpush from "web-push";
import { eq, inArray, sql } from "drizzle-orm";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { pushSubscriptions } from "../db/schema.js";
import { logger } from "./logger.js";
import { isPrivateIp } from "./net-guard.js";

export const pushConfigured = () => Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
// Trust boundary: the browser gives this URL and the server calls it. https only; plain http just for localhost outside production.
// shortcut: hostname check only (no DNS resolution), use net-guard assertPublicUrl before each send if a public name pointing at a private IP matters.
export function pushUrlProblem(raw: string): string | null {
  let u: URL; try { u = new URL(raw); } catch { return "endpoint is not a valid URL"; }
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (u.username || u.password) return "endpoint must not contain credentials";
  if (u.protocol === "http:" && local && env.NODE_ENV !== "production") return null;
  if (u.protocol !== "https:") return "endpoint must use https";
  if (local || (isIP(host) && isPrivateIp(host)) || /\.(internal|local|localhost)$/.test(host)) return "endpoint must be a public address";
  return null;
}
let lastRun = 0;
export async function pushPending() {
  if (!pushConfigured() || Date.now() - lastRun < 5_000) return 0;
  lastRun = Date.now();
  // Claim recent unpushed notifications of users who have a subscription; older ones are just marked (no flood after downtime).
  const claimed: any = await getDb().execute(sql`update notifications set pushed_at = now() where id in (
      select id from notifications where pushed_at is null and created_at > now() - interval '30 minutes'
        and user_id in (select user_id from push_subscriptions) order by created_at limit 50 for update skip locked)
    returning id, user_id, title, body`);
  const rows = (claimed.rows ?? claimed) as { id: string; user_id: string; title: string; body: string }[];
  if (!rows.length) return 0;
  const subs = await getDb().select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, [...new Set(rows.map((r) => r.user_id))]));
  let sent = 0;
  for (const n of rows) for (const s of subs.filter((x) => x.userId === n.user_id)) {
    // web-push builds the VAPID header + aes128gcm body; global fetch sends it (honours the HTTPS proxy like every other outbound call).
    const req = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ id: n.id, title: n.title, body: n.body.slice(0, 300) }),
      { TTL: 3600, vapidDetails: { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY!, privateKey: env.VAPID_PRIVATE_KEY! } });
    const r = await fetch(req.endpoint, { method: req.method, headers: req.headers as Record<string, string>, body: req.body as any, redirect: "manual", signal: AbortSignal.timeout(10_000) }).catch((err) => err as Error);
    if (r instanceof Error) logger.warn({ err: String(r.message).slice(0, 200) }, "web push failed");
    else if (r.ok) sent++;
    else if (r.status === 404 || r.status === 410) await getDb().delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id)); // browser unsubscribed
    else logger.warn({ status: r.status }, "web push rejected");
  }
  return sent;
}
