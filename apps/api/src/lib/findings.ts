import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { activityEntries, findings } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { newId } from "./ids.js";

export const FINDING_SEVERITIES = ["low", "medium", "high", "critical"] as const;
export const FINDING_STATUSES = ["open", "accepted", "dismissed", "query_sent", "resolved"] as const;

export type NewFinding = {
  domain?: string; subjectType?: string; subjectId?: string; severity?: string; title: string; detail?: string;
  evidence?: Record<string, unknown>[]; source?: "user" | "ai" | "check"; checkId?: string | null; runId?: string | null;
};

export async function createFindings(userId: string, items: NewFinding[]) {
  if (!items.length) return [];
  const now = new Date();
  const rows = items.map((f) => ({
    id: newId("fnd"), userId, domain: f.domain || "general", subjectType: f.subjectType || "", subjectId: f.subjectId || "",
    severity: (FINDING_SEVERITIES as readonly string[]).includes(String(f.severity)) ? String(f.severity) : "medium",
    title: f.title.slice(0, 500), detail: f.detail || "", evidence: (f.evidence || []).slice(0, 50), status: "open",
    history: [{ at: now.toISOString(), status: "open", by: f.source || "user", note: "Created" }],
    source: f.source || "user", checkId: f.checkId ?? null, runId: f.runId ?? null, createdAt: now, updatedAt: now,
  }));
  const saved = await getDb().insert(findings).values(rows).returning();
  await getDb().insert(activityEntries).values({ id: newId("act"), userId, title: `${saved.length} finding${saved.length === 1 ? "" : "s"} recorded`, detail: saved.slice(0, 3).map((r) => r.title).join("; "), status: "awaiting_review", actionId: null, taskId: null, metadata: { kind: "findings", findingIds: saved.map((r) => r.id), checkId: items[0]?.checkId ?? null } });
  return saved;
}

export async function listFindings(userId: string, q: { status?: string; domain?: string; checkId?: string; limit?: number }) {
  const conds = [eq(findings.userId, userId)];
  if (q.status) conds.push(eq(findings.status, q.status));
  if (q.domain) conds.push(eq(findings.domain, q.domain));
  if (q.checkId) conds.push(eq(findings.checkId, q.checkId));
  return getDb().select().from(findings).where(and(...conds)).orderBy(desc(findings.updatedAt)).limit(Math.min(q.limit || 100, 500));
}

/** Status changes keep a history entry (who/when/why) so reviewers can see the trail. */
export async function updateFinding(userId: string, id: string, patch: { status?: string; note?: string; by?: string }) {
  const [row] = await getDb().select().from(findings).where(and(eq(findings.id, id), eq(findings.userId, userId))).limit(1);
  if (!row) throw new AppError({ code: "not_found", message: "Finding not found", status: 404, retryable: false });
  if (patch.status && !(FINDING_STATUSES as readonly string[]).includes(patch.status)) throw new AppError({ code: "validation_error", message: `status must be one of ${FINDING_STATUSES.join(", ")}`, status: 400, retryable: false });
  const now = new Date();
  const history = [...(row.history || []), { at: now.toISOString(), status: patch.status || row.status, by: patch.by || "user", note: patch.note || "" }];
  const [saved] = await getDb().update(findings).set({ status: patch.status || row.status, history, updatedAt: now }).where(eq(findings.id, id)).returning();
  return saved;
}
