import { createHash } from "node:crypto";

export const ACTION_KINDS = ["email.send", "calendar.create", "calendar.update", "calendar.delete", "workflow.approval", "desktop.command", "computer.click", "message.send", "call.start", "call.ai", "crm.sync"] as const;
export type ActionKind = typeof ACTION_KINDS[number];
export type ActionRisk = "low" | "medium" | "high" | "critical";
export type ActionDecision = "approve" | "deny";

const ACTION_POLICY: Record<ActionKind, { risk: ActionRisk; requiresApproval: boolean; sideEffect: boolean; defaultExpiryMs: number }> = {
  "email.send": { risk: "high", requiresApproval: true, sideEffect: true, defaultExpiryMs: 24 * 60 * 60 * 1000 },
  "calendar.create": { risk: "high", requiresApproval: true, sideEffect: true, defaultExpiryMs: 24 * 60 * 60 * 1000 },
  "calendar.update": { risk: "high", requiresApproval: true, sideEffect: true, defaultExpiryMs: 24 * 60 * 60 * 1000 },
  "calendar.delete": { risk: "critical", requiresApproval: true, sideEffect: true, defaultExpiryMs: 24 * 60 * 60 * 1000 },
  "desktop.command": { risk: "high", requiresApproval: true, sideEffect: true, defaultExpiryMs: 24 * 60 * 60 * 1000 },
  "computer.click": { risk: "high", requiresApproval: true, sideEffect: true, defaultExpiryMs: 60 * 60 * 1000 },
  "message.send": { risk: "high", requiresApproval: true, sideEffect: true, defaultExpiryMs: 24 * 60 * 60 * 1000 },
  "call.start": { risk: "high", requiresApproval: true, sideEffect: true, defaultExpiryMs: 60 * 60 * 1000 },
  "call.ai": { risk: "high", requiresApproval: true, sideEffect: true, defaultExpiryMs: 60 * 60 * 1000 },
  "crm.sync": { risk: "high", requiresApproval: true, sideEffect: true, defaultExpiryMs: 24 * 60 * 60 * 1000 },
  "workflow.approval": { risk: "medium", requiresApproval: true, sideEffect: false, defaultExpiryMs: 24 * 60 * 60 * 1000 },
};

/** Reaches a client or outside record and cannot be undone: run once in the approve request, never by the worker. */
export const CONTACT_KINDS: readonly string[] = ["message.send", "call.start", "call.ai", "crm.sync"];
export const isSendOnce = (kind: string) => kind === "email.send" || CONTACT_KINDS.includes(kind);

export function isActionKind(kind: string): kind is ActionKind {
  return (ACTION_KINDS as readonly string[]).includes(kind);
}
export function assertActionKindAllowed(kind: string): asserts kind is ActionKind {
  if (!isActionKind(kind)) { const err: any = new Error(`Action kind not allowed: ${kind}`); err.code = "action_kind_not_allowed"; err.status = 400; err.retryable = false; throw err; }
}
export function getActionPolicy(kind: string) { assertActionKindAllowed(kind); return ACTION_POLICY[kind]; }
export function actionRequiresApproval(kind: string) { return getActionPolicy(kind).requiresApproval; }
export function actionIsSideEffect(kind: string) { return getActionPolicy(kind).sideEffect; }
export function actionExpiryDate(kind: string, requested?: Date | null) { const policy = getActionPolicy(kind); return requested ?? new Date(Date.now() + policy.defaultExpiryMs); }

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = normalize((value as Record<string, unknown>)[key]);
      return acc;
    }, {});
  }
  return value;
}
export function canonicalActionPayload(userId: string, kind: string, data: Record<string, unknown>) {
  assertActionKindAllowed(kind);
  return { userId, kind, data: normalize(data ?? {}) as Record<string, unknown> };
}
export function computeActionHash(userId: string, kind: string, data: Record<string, unknown>) {
  return createHash("sha256").update(JSON.stringify(canonicalActionPayload(userId, kind, data))).digest("hex");
}
export function verifyActionHash(args: { userId: string; kind: string; data: Record<string, unknown>; hash: string }) {
  const expected = computeActionHash(args.userId, args.kind, args.data);
  return { ok: expected === args.hash, expected, actual: args.hash };
}
export function assertActionHashMatch(args: { userId: string; kind: string; data: Record<string, unknown>; hash: string }) {
  const out = verifyActionHash(args);
  if (!out.ok) { const err: any = new Error("Action hash mismatch; review required"); err.code = "action_hash_mismatch"; err.status = 409; err.retryable = false; err.details = { expectedHash: out.expected, storedHash: out.actual }; throw err; }
  return out;
}
export function isActionExpired(expiresAt: Date | string | null | undefined) {
  if (!expiresAt) return false;
  const d = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  return !Number.isNaN(d.getTime()) && d.getTime() <= Date.now();
}
export function assertActionNotExpired(expiresAt: Date | string | null | undefined) {
  if (isActionExpired(expiresAt)) { const err: any = new Error("Action has expired"); err.code = "action_expired"; err.status = 410; err.retryable = false; throw err; }
}
export type ReviewableActionState = { status: string; expiresAt: Date | string | null | undefined; hash: string; kind: string; data: Record<string, unknown>; userId: string };
export function evaluateActionDecision(action: ReviewableActionState, decision: ActionDecision) {
  assertActionKindAllowed(action.kind);
  if (["succeeded", "failed", "denied", "cancelled", "expired", "outcome_unknown"].includes(action.status)) {
    if ((decision === "approve" && ["succeeded", "failed", "outcome_unknown"].includes(action.status)) || (decision === "deny" && action.status === "denied")) return { allow: false as const, reason: "idempotent_terminal" as const };
    const err: any = new Error(`Action is ${action.status}`); err.code = "action_not_reviewable"; err.status = 409; err.retryable = false; err.details = { status: action.status }; throw err;
  }
  if (action.status !== "awaiting_review") {
    const err: any = new Error(`Action is ${action.status}`); err.code = "action_not_reviewable"; err.status = 409; err.retryable = false; err.details = { status: action.status }; throw err;
  }
  assertActionNotExpired(action.expiresAt);
  assertActionHashMatch({ userId: action.userId, kind: action.kind, data: action.data ?? {}, hash: action.hash });
  return { allow: true as const };
}
