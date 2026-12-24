import { and, desc, eq } from "drizzle-orm";
import { CONTACT_KINDS } from "./approval-policy.js";
import { env } from "../config/env.js";
import { getDb } from "../db/client.js";
import { actionAudits } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { composioConfigured, providerAuthConfigId } from "./connectors.js";
import { kdeControl } from "./kde-control.js";
import { workerFetch } from "./browser-worker.js";

type ActionRow = { id: string; kind: string; data: Record<string, unknown>; title: string };

export type ActionExecutionResult = {
  status: "succeeded" | "outcome_unknown" | "failed";
  result: string;
  metadata: Record<string, unknown>;
};

function asString(v: unknown) { return typeof v === "string" ? v : ""; }
function asStringArray(v: unknown) {
  const raw = Array.isArray(v) ? v : typeof v === "string" && v ? [v] : [];
  const out = raw.flatMap((x) => String(x).split(/[,;\n]/)).map((s) => s.trim()).filter(Boolean);
  return [...new Set(out)];
}
function invalidEmail(v: string) { return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
function asObj(v: unknown): Record<string, unknown> { return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {}; }

function pickProviderId(obj: unknown): string | null {
  const o = asObj(obj);
  for (const k of ["providerMessageId", "messageId", "message_id", "id", "gmailMessageId"]) {
    const v = o[k]; if (typeof v === "string" && v.trim()) return v.trim();
  }
  const d = asObj(o.data);
  for (const k of ["id", "messageId", "message_id", "message_id", "providerMessageId"]) { const v = d[k]; if (typeof v === "string" && v.trim()) return v.trim(); }
  const rd = asObj(d.response_data);
  for (const k of ["id", "messageId", "message_id", "providerMessageId"]) { const v = rd[k]; if (typeof v === "string" && v.trim()) return v.trim(); }
  const msg = asObj(o.message); for (const k of ["id", "messageId"]) { const v = msg[k]; if (typeof v === "string" && v.trim()) return v.trim(); }
  return null;
}
function pickThreadId(obj: unknown): string | null {
  const o = asObj(obj);
  for (const container of [o, asObj(o.data), asObj(asObj(o.data).response_data), asObj(o.message)]) {
    for (const k of ["threadId", "thread_id", "providerThreadId"]) {
      const v = (container as any)[k]; if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return null;
}

export const EMAIL_SEND_PROVIDER_TIMEOUT_MS = 30_000;
export const EMAIL_SEND_EXECUTION_LEASE_MS = 120_000;
export const EMAIL_SEND_LEASE_HEARTBEAT_MS = 15_000;

async function composioExecuteRaw(userId: string, tool: string, args: Record<string, unknown>, connectedAccountId?: string | null, opts?: { timeoutMs?: number }): Promise<{ ok: boolean; status: number; data: any }> {
  const key = env.COMPOSIO_API_KEY?.trim();
  if (!key) throw new AppError({ code: "composio_not_configured", message: "COMPOSIO_API_KEY is not configured", status: 503, retryable: false });
  const base = env.COMPOSIO_BASE_URL.replace(/\/$/, "");
  const body: Record<string, unknown> = { user_id: userId, arguments: args };
  if (connectedAccountId) body.connected_account_id = connectedAccountId;
  const timeoutMs = Math.max(1_000, Number(opts?.timeoutMs ?? EMAIL_SEND_PROVIDER_TIMEOUT_MS) || EMAIL_SEND_PROVIDER_TIMEOUT_MS);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`provider_timeout_after_${timeoutMs}ms`)), timeoutMs);
  try {
    const res = await fetch(`${base}/tools/execute/${encodeURIComponent(tool)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let data: any = null; try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text.slice(0, 800) }; }
    return { ok: res.ok, status: res.status, data };
  } catch (e: any) {
    if (e?.name === "AbortError" || String(e?.message || e).includes("provider_timeout_after_")) {
      throw new AppError({ code: "provider_timeout", message: `Provider request timed out after ${timeoutMs}ms`, status: 504, retryable: false, details: { timeoutMs, tool } });
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function composioExecute(userId: string, tool: string, args: Record<string, unknown>, connectedAccountId?: string | null) {
  const out = await composioExecuteRaw(userId, tool, args, connectedAccountId);
  if (!out.ok) {
    throw new AppError({
      code: "composio_error",
      message: out.data?.error?.message || out.data?.message || `Composio tool execution failed (${out.status})`,
      status: 502,
      retryable: out.status >= 500,
      details: { status: out.status, tool, data: typeof out.data === "object" ? out.data : undefined },
    });
  }
  if (out.data?.successful === false || out.data?.success === false || out.data?.error) {
    throw new AppError({ code: "composio_tool_failed", message: out.data?.error?.message || out.data?.error || out.data?.message || "Composio tool execution failed", status: 502, retryable: true, details: { tool } });
  }
  return out.data;
}

export async function getEmailSendReceipt(actionId: string): Promise<Record<string, unknown> | null> {
  const rows = await getDb().select().from(actionAudits)
    .where(and(eq(actionAudits.actionId, actionId), eq(actionAudits.event, "execution.accepted_by_provider")))
    .orderBy(desc(actionAudits.createdAt)).limit(10);
  for (const r of rows) {
    const d = asObj(r.detail);
    const providerMessageId = asString(d.providerMessageId) || asString(asObj(d.evidence).providerMessageId);
    if (providerMessageId) return { ...d, providerMessageId };
  }
  // Backward-safe fallback for older succeeded rows that may include providerMessageId.
  const rows2 = await getDb().select().from(actionAudits)
    .where(and(eq(actionAudits.actionId, actionId), eq(actionAudits.event, "succeeded")))
    .orderBy(desc(actionAudits.createdAt)).limit(10);
  for (const r of rows2) {
    const d = asObj(r.detail);
    const providerMessageId = asString(d.providerMessageId) || asString(asObj(d.metadata).providerMessageId) || asString(asObj(asObj(d.metadata).evidence).providerMessageId);
    if (providerMessageId) return { ...d, outcome: "accepted_by_provider", delivery: "unconfirmed", providerMessageId };
  }
  return null;
}

export async function getEmailSendAttemptStarted(actionId: string): Promise<boolean> {
  const rows = await getDb().select({ id: actionAudits.id }).from(actionAudits)
    .where(and(eq(actionAudits.actionId, actionId), eq(actionAudits.event, "execution.attempt_started")))
    .limit(1);
  return rows.length > 0;
}

async function claimEmailSendAttempt(actionId: string, userId: string, idempotencyKey: string): Promise<boolean> {
  // Atomic: only one attempt-start row per action. If it already exists, do NOT resend.
  const id = `aa_${actionId}_attempt`;
  const inserted = await getDb().insert(actionAudits).values({
    id,
    actionId,
    userId,
    event: "execution.attempt_started",
    idempotencyKey: `action:${actionId}:attempt_started`,
    requestHash: null,
    detail: { actionId, idempotencyKey, at: new Date().toISOString() },
  } as any).onConflictDoNothing().returning({ id: actionAudits.id });
  return inserted.length > 0;
}

export async function executeApprovedAction(action: ActionRow, userId: string, opts?: { idempotencyKey?: string | null }): Promise<ActionExecutionResult> {
  if (action.kind === "email.send") {
    const why = await (await import("./channels.js")).emailBlockedReason(userId, action.data);
    if (why) return { status: "failed", result: `Not sent. ${why}`, metadata: { outcome: "failed", delivery: "not_applicable", provider: "gmail" } };
    return await executeEmailSendAction(action, userId, opts);
  }
  if (CONTACT_KINDS.includes(action.kind)) return await (await import("./channels.js")).executeContactAction(action, userId);

  if (action.kind === "calendar.create") {
    if (!composioConfigured() || !providerAuthConfigId("google-calendar")) {
      return { status: "outcome_unknown", result: "Approved but Google Calendar connector is not configured; no event was created.", metadata: { outcome: "outcome_unknown", delivery: "not_applicable", provider: "google-calendar" } };
    }
    const d = action.data || {};
    await composioExecute(userId, "GOOGLECALENDAR_CREATE_EVENT", {
      summary: asString(d.title) || asString((d as any).summary) || "Untitled event",
      description: asString(d.description),
      location: asString(d.location),
      start_datetime: asString(d.start),
      end_datetime: asString(d.end),
      timezone: asString(d.timeZone) || "UTC",
      attendees: asStringArray(d.attendees),
      calendar_id: asString(d.calendarId) || "primary",
    });
    return { status: "succeeded", result: `Calendar event created (approved): ${asString(d.title) || "Untitled event"}`, metadata: { outcome: "accepted_by_provider", delivery: "not_applicable", provider: "google-calendar", tool: "GOOGLECALENDAR_CREATE_EVENT" } };
  }

  if (action.kind === "calendar.update") {
    if (!composioConfigured() || !providerAuthConfigId("google-calendar")) {
      return { status: "outcome_unknown", result: "Approved but Google Calendar connector is not configured; no event was updated.", metadata: { outcome: "outcome_unknown", delivery: "not_applicable", provider: "google-calendar" } };
    }
    const d = action.data || {};
    const eventId = asString((d as any).eventId) || asString((d as any).id);
    if (!eventId) return { status: "failed", result: "Calendar update missing eventId.", metadata: { outcome: "failed", delivery: "not_applicable", provider: "google-calendar" } };
    await composioExecute(userId, "GOOGLECALENDAR_UPDATE_EVENT", {
      event_id: eventId,
      calendar_id: asString(d.calendarId) || "primary",
      summary: asString(d.title) || undefined,
      description: asString(d.description) || undefined,
      location: asString(d.location) || undefined,
      start_datetime: asString(d.start) || undefined,
      end_datetime: asString(d.end) || undefined,
      timezone: asString(d.timeZone) || undefined,
      attendees: asStringArray(d.attendees),
    });
    return { status: "succeeded", result: `Calendar event updated (approved): ${asString(d.title) || eventId}`, metadata: { outcome: "accepted_by_provider", delivery: "not_applicable", provider: "google-calendar", tool: "GOOGLECALENDAR_UPDATE_EVENT" } };
  }

  if (action.kind === "calendar.delete") {
    if (!composioConfigured() || !providerAuthConfigId("google-calendar")) {
      return { status: "outcome_unknown", result: "Approved but Google Calendar connector is not configured; no event was deleted.", metadata: { outcome: "outcome_unknown", delivery: "not_applicable", provider: "google-calendar" } };
    }
    const d = action.data || {};
    const eventId = asString((d as any).eventId) || asString((d as any).id);
    if (!eventId) return { status: "failed", result: "Calendar delete missing eventId.", metadata: { outcome: "failed", delivery: "not_applicable", provider: "google-calendar" } };
    await composioExecute(userId, "GOOGLECALENDAR_DELETE_EVENT", { event_id: eventId, calendar_id: asString(d.calendarId) || "primary" });
    return { status: "succeeded", result: `Calendar event deleted (approved): ${asString(d.title) || eventId}`, metadata: { outcome: "accepted_by_provider", delivery: "not_applicable", provider: "google-calendar", tool: "GOOGLECALENDAR_DELETE_EVENT" } };
  }

  if (action.kind === "desktop.command") {
    const d = action.data || {};
    const op = asString(d.op) === "launch" ? "launch" : "bash";
    const command = asString(d.command);
    if (!command) return { status: "failed", result: "Desktop command missing.", metadata: { outcome: "failed", delivery: "not_applicable", provider: "kde" } };
    const r = await kdeControl(`/${op}`, { method: "POST", body: JSON.stringify(op === "bash" ? { command, timeout: Math.min(120, Math.max(1, Number(d.timeout) || 30)), idempotencyKey: opts?.idempotencyKey || `action:${action.id}:execute` } : { command }) });
    if (!r.ok) return { status: "failed", result: `Desktop ${op} failed (${r.status})${(r.body as any)?.error?.message ? `: ${String((r.body as any).error.message).slice(0, 160)}` : "."}`, metadata: { outcome: "failed", delivery: "not_applicable", provider: "kde", error: (r.body as any)?.error ?? null } };
    return { status: "succeeded", result: `Desktop ${op} ran (approved): ${command.slice(0, 120)}`, metadata: { outcome: "accepted_by_provider", delivery: "not_applicable", provider: "kde", output: r.body } };
  }

  if (action.kind === "computer.click") {
    // Runs the one approved click/Enter on the browser or desktop exactly as it was asked.
    const d: any = action.data || {};
    const input = (d.input && typeof d.input === "object") ? d.input : {};
    const sessionId = asString(d.sessionId);
    const label = asString(d.label) || "action";
    let r: any;
    if (d.mode === "browser") r = await workerFetch(`/sessions/${encodeURIComponent(sessionId)}/input`, { method: "POST", body: JSON.stringify({ ...input, actor: "agent", confirmed: true }), headers: { "Idempotency-Key": opts?.idempotencyKey || `action:${action.id}:execute` } });
    else if (Array.isArray(input.agentDesktopArgs)) r = await kdeControl("/agent-desktop/cmd", { method: "POST", body: JSON.stringify({ args: input.agentDesktopArgs, mode: input.mode || "auto", idempotencyKey: opts?.idempotencyKey || `action:${action.id}:execute` }) });
    else r = await kdeControl("/click", { method: "POST", body: JSON.stringify({ x: input.x, y: input.y, button: input.button || "left", idempotencyKey: opts?.idempotencyKey || `action:${action.id}:execute` }) });
    if (!r.ok) return { status: "failed", result: `Pressing "${label}" failed (${r.status}).`, metadata: { outcome: "failed", delivery: "not_applicable", provider: d.mode === "browser" ? "browser" : "kde", error: (r.body as any)?.error ?? null } };
    return { status: "succeeded", result: `Pressed "${label}" (approved).`, metadata: { outcome: "accepted_by_provider", delivery: "not_applicable", provider: d.mode === "browser" ? "browser" : "kde" } };
  }

  return { status: "succeeded", result: "Approved.", metadata: { outcome: "accepted_by_provider", delivery: "not_applicable" } };
}

async function executeEmailSendAction(action: ActionRow, userId: string, opts?: { idempotencyKey?: string | null }): Promise<ActionExecutionResult> {
  const idempotencyKey = opts?.idempotencyKey || `action:${action.id}:execute`;

  const receipt = await getEmailSendReceipt(action.id);
  if (receipt) {
    const providerMessageId = asString(receipt.providerMessageId) || null;
    const providerThreadId = asString(receipt.providerThreadId) || null;
    return {
      status: "succeeded",
      result: `Email send already accepted by provider (duplicate execution prevented). Provider message ID: ${providerMessageId || "unknown"}. Delivery not confirmed.`,
      metadata: {
        ...receipt,
        outcome: "accepted_by_provider",
        delivery: "unconfirmed",
        duplicatePrevented: true,
        idempotencyKey,
        provider: "gmail",
        providerMessageId,
        providerThreadId,
      },
    };
  }

  if (!composioConfigured() || !providerAuthConfigId("google-gmail")) {
    return { status: "outcome_unknown", result: "Approved but Gmail connector is not configured; no email was sent.", metadata: { outcome: "outcome_unknown", delivery: "unconfirmed", provider: "gmail", idempotencyKey, reason: "connector_not_configured" } };
  }

  const d = action.data || {};
  const to = asStringArray(d.to);
  const subject = asString(d.subject);
  const body = asString(d.body);
  const cc = asStringArray(d.cc);
  const bcc = asStringArray(d.bcc);
  if (!to.length || !subject) {
    return { status: "failed", result: "Email action missing required fields (to, subject).", metadata: { outcome: "failed", delivery: "unconfirmed", provider: "gmail", idempotencyKey, reason: "validation" } };
  }
  const bad = [...to, ...cc, ...bcc].filter(invalidEmail);
  if (bad.length) {
    return { status: "failed", result: `Email send blocked: invalid email address (${bad.join(", ")}).`, metadata: { outcome: "failed", delivery: "unconfirmed", provider: "gmail", idempotencyKey, reason: "invalid_email", invalid: bad.slice(0, 10) } };
  }

  // Atomic ownership marker before provider call. If another attempt already exists, never resend.
  const claimed = await claimEmailSendAttempt(action.id, userId, idempotencyKey);
  if (!claimed) {
    const receipt2 = await getEmailSendReceipt(action.id);
    if (receipt2) {
      const providerMessageId = asString(receipt2.providerMessageId) || null;
      const providerThreadId = asString(receipt2.providerThreadId) || null;
      return { status: "succeeded", result: `Email send already accepted by provider (duplicate execution prevented). Provider message ID: ${providerMessageId || "unknown"}. Delivery not confirmed.`, metadata: { ...receipt2, outcome: "accepted_by_provider", delivery: "unconfirmed", duplicatePrevented: true, idempotencyKey, provider: "gmail", providerMessageId, providerThreadId } };
    }
    return {
      status: "outcome_unknown",
      result: "Previous email send attempt was interrupted or ambiguous before a provider receipt was persisted. No automatic resend was attempted. Delivery not confirmed; reconciliation required.",
      metadata: { outcome: "outcome_unknown", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", idempotencyKey, reason: "attempt_started_without_receipt" },
    };
  }

  const args: Record<string, unknown> = {
    recipient_email: to.join(","),
    subject,
    body,
    ...(cc.length ? { cc } : {}),
    ...(bcc.length ? { bcc } : {}),
    is_html: /<\w+/.test(body),
  };
  // Best-effort metadata only; provider idempotency support is unknown and not relied on.
  (args as any).idempotency_key = idempotencyKey;

  try {
    const out = await composioExecuteRaw(userId, "GMAIL_SEND_EMAIL", args, undefined, { timeoutMs: EMAIL_SEND_PROVIDER_TIMEOUT_MS });
    const payload = out.data;
    if (!out.ok) {
      const msg = payload?.error?.message || payload?.message || `Composio tool execution failed (${out.status})`;
      if (out.status >= 500 || out.status === 408 || out.status === 429) {
        return { status: "outcome_unknown", result: `Email send outcome unknown after provider/transport error; not resent automatically. ${msg}`, metadata: { outcome: "outcome_unknown", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", idempotencyKey, httpStatus: out.status, errorCode: "provider_transport_uncertain", errorMessage: msg } };
      }
      return { status: "failed", result: `Email send failed before confirmed provider acceptance: ${msg}`, metadata: { outcome: "failed", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", idempotencyKey, httpStatus: out.status, errorCode: payload?.code || "provider_error", errorMessage: msg } };
    }
    if (payload?.successful === false || payload?.success === false || payload?.error) {
      const msg = payload?.error?.message || payload?.error || payload?.message || "Composio tool execution failed";
      return { status: "failed", result: `Email send failed: ${msg}`, metadata: { outcome: "failed", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", idempotencyKey, errorCode: "composio_tool_failed", errorMessage: msg } };
    }

    const providerMessageId = pickProviderId(payload) || pickProviderId(asObj(payload).data) || pickProviderId(asObj(asObj(payload).data).response_data);
    const providerThreadId = pickThreadId(payload);
    if (!providerMessageId) {
      return {
        status: "outcome_unknown",
        result: "Provider response did not include a message ID; email send outcome is unknown and will not be retried automatically. Delivery not confirmed.",
        metadata: { outcome: "outcome_unknown", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", idempotencyKey, providerMessageId: null, providerThreadId, providerResponseShape: Object.keys(asObj(payload)).slice(0, 20) },
      };
    }

    return {
      status: "succeeded",
      result: `Email accepted by provider (delivery not confirmed). Provider message ID: ${providerMessageId}${providerThreadId ? `, thread ID: ${providerThreadId}` : ""}.`,
      metadata: {
        outcome: "accepted_by_provider",
        delivery: "unconfirmed",
        provider: "gmail",
        tool: "GMAIL_SEND_EMAIL",
        idempotencyKey,
        providerMessageId,
        providerThreadId,
        providerAcceptedAt: new Date().toISOString(),
      },
    };
  } catch (e: any) {
    const msg = e?.message || String(e);
    const code = e?.code || "executor_exception";
    return {
      status: "outcome_unknown",
      result: `Email send outcome unknown after exception; not resent automatically. ${msg}`,
      metadata: { outcome: "outcome_unknown", delivery: "unconfirmed", provider: "gmail", tool: "GMAIL_SEND_EMAIL", idempotencyKey, errorCode: code, errorMessage: msg },
    };
  }
}
