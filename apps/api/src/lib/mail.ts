import { env } from "../config/env.js";

// Mail from Helm itself (password reset, companion messages without a connected Gmail). Resend's HTTP API, no SDK needed.
export const mailConfigured = () => Boolean(env.RESEND_API_KEY && env.MAIL_FROM);
export async function sendSystemEmail(to: string, subject: string, text: string, key?: string): Promise<{ status: "sent" | "not_configured" | "failed" | "outcome_unknown"; result?: string }> {
  if (!mailConfigured()) return { status: "not_configured" };
  try {
    const r = await fetch(`${env.RESEND_API_BASE}/emails`, { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key.slice(0, 250) } : {}) }, body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text }), signal: AbortSignal.timeout(15_000) });
    return r.ok ? { status: "sent" } : { status: r.status >= 500 ? "outcome_unknown" : "failed", result: `Mail service answered ${r.status}` };
  } catch { return { status: "outcome_unknown", result: "Mail service did not answer" }; }
}
