import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { activityEntries, agentToolRuns, notifications, playbookVersions, reDeals, reLeads, workflowRuns } from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { newId } from "./ids.js";

// lead_chat.md §10 self-improvement tools. Autonomous = observe / diagnose / propose / probe / score / save draft / memory candidates / evals.
// Never autonomous: publishing, prod rollback, sensitive-memory changes (those create a pending request + notification for a person).
// Records live in activity_entries (kind improvement | memory | eval_case) with actor "system:self-improve" and source ids.

const DAY = 86_400_000;
const ACTOR = "system:self-improve";
const MAX_IMPROVEMENTS_PER_HOUR = 10;
const bad = (code: string, message: string, status = 400) => new AppError({ code, message, status, retryable: false });
const days = z.object({ days: z.number().int().min(1).max(90).optional().default(7) }).passthrough();
const db = () => getDb();
async function record(userId: string, kind: string, title: string, detail: string, metadata: Record<string, unknown>, status = "info") {
  const id = newId("act");
  await db().insert(activityEntries).values({ id, userId, title: title.slice(0, 300), detail: detail.slice(0, 2000), status, taskId: null, actionId: null, metadata: { kind, actor: ACTOR, ...metadata } } as any);
  return id;
}
async function rateLimit(userId: string) {
  const [r] = await db().select({ n: sql<number>`count(*)::int` }).from(activityEntries).where(and(eq(activityEntries.userId, userId), sql`${activityEntries.metadata}->>'kind' = 'improvement'`, sql`${activityEntries.metadata}->>'step' in ('propose','apply_draft')`, gte(activityEntries.createdAt, new Date(Date.now() - 3600_000))));
  if ((r?.n ?? 0) >= MAX_IMPROVEMENTS_PER_HOUR) throw bad("rate_limited", `Self-improvement is limited to ${MAX_IMPROVEMENTS_PER_HOUR} proposals an hour; try later.`, 429);
  const { getLeadSettings } = await import("../routes/re-leads.js");
  if ((await getLeadSettings(userId)).paused) throw bad("paused", "Automation is paused (kill switch); self-improvement is paused too.", 409);
}

// ---------- observe + diagnose ----------
export async function improvementObserveRuns(userId: string, input: unknown) {
  const { days: d } = days.parse(input); const since = new Date(Date.now() - d * DAY);
  const runs = await db().select({ id: workflowRuns.id, playbookId: workflowRuns.playbookId, error: workflowRuns.error, createdAt: workflowRuns.createdAt }).from(workflowRuns).where(and(eq(workflowRuns.userId, userId), eq(workflowRuns.status, "failed"), gte(workflowRuns.createdAt, since))).orderBy(desc(workflowRuns.createdAt)).limit(200);
  const tools = await db().select({ tool: agentToolRuns.toolName, error: agentToolRuns.error, status: agentToolRuns.status }).from(agentToolRuns).where(and(eq(agentToolRuns.userId, userId), inArray(agentToolRuns.status, ["failed", "not_implemented"]), gte(agentToolRuns.createdAt, since))).limit(500);
  const acts = await db().select({ metadata: activityEntries.metadata }).from(activityEntries).where(and(eq(activityEntries.userId, userId), sql`${activityEntries.metadata}->>'kind' = 're_lead'`, gte(activityEntries.createdAt, since)));
  const sends: Record<string, number> = {}; let humanEdits = 0;
  for (const a of acts) { const m = a.metadata as any; if (m.send) sends[m.send] = (sends[m.send] ?? 0) + 1; if ((m.by ?? "human") === "human") humanEdits++; }
  const slaMisses = (await db().select({ n: sql<number>`count(*)::int` }).from(reLeads).where(and(eq(reLeads.userId, userId), sql`${reLeads.firstResponseAt} is null`, sql`${reLeads.slaDueAt} < now()`, gte(reLeads.createdAt, since))))[0]?.n ?? 0;
  const byTool: Record<string, number> = {}; for (const t of tools) byTool[t.tool] = (byTool[t.tool] ?? 0) + 1;
  const out = { days: d, failedRuns: runs.length, failedToolCalls: tools.length, failedByTool: byTool, sends, unknownOutcomes: sends.outcome_unknown ?? 0, blockedSends: sends.blocked ?? 0, humanEdits, slaMisses, samples: runs.slice(0, 10).map((r) => ({ runId: r.id, playbookId: r.playbookId, error: (r.error ?? "").slice(0, 200) })) };
  await record(userId, "improvement", "Self-improvement: observed runs", `${runs.length} failed runs, ${tools.length} failed tool calls, ${out.unknownOutcomes} unknown outcomes, ${slaMisses} SLA misses (${d}d)`, { step: "observe", summary: { ...out, samples: undefined } });
  return out;
}
const CAUSES: [string, RegExp, string][] = [
  ["data", /no lead named|not found|no open deal|no viewing|no matching|no free slot|already/i, "data or state the workflow needed was missing; fix the record or the trigger"],
  ["input", /required|invalid|must be|say how|describe|expected/i, "the request lacked a required field; improve the prompt hint or the workflow's input defaults"],
  ["tool", /tool not found|unsupported|not implemented|missing inputs/i, "the step references a tool or input the registry does not have; fix the workflow step"],
  ["provider", /connection|timeout|timed out|econn|fetch failed|provider|unavailable|429|5\d\d/i, "an external provider failed; retry policy or provider configuration"],
  ["policy", /blocked|guardrail|consent|opt|forbidden|paused|cap\b|window/i, "a guardrail or permission stopped it (working as intended unless repeated)"],
];
export function classifyError(err: string) { return (CAUSES.find(([, re]) => re.test(err)) ?? ["unknown", /./, "needs a person to look"]) as [string, RegExp, string]; }
export async function improvementDiagnose(userId: string, input: unknown) {
  const { days: d } = days.parse(input); const since = new Date(Date.now() - d * DAY);
  const runs = await db().select({ id: workflowRuns.id, error: workflowRuns.error }).from(workflowRuns).where(and(eq(workflowRuns.userId, userId), eq(workflowRuns.status, "failed"), gte(workflowRuns.createdAt, since))).limit(200);
  const tools = await db().select({ tool: agentToolRuns.toolName, error: agentToolRuns.error }).from(agentToolRuns).where(and(eq(agentToolRuns.userId, userId), eq(agentToolRuns.status, "failed"), gte(agentToolRuns.createdAt, since))).limit(500);
  const groups = new Map<string, { cause: string; advice: string; count: number; examples: string[] }>();
  for (const e of [...runs.map((r) => `run ${r.id}: ${r.error ?? ""}`), ...tools.map((t) => `tool ${t.tool}: ${t.error ?? ""}`)]) {
    const [cause, , advice] = classifyError(e); const g = groups.get(cause) ?? { cause, advice, count: 0, examples: [] };
    g.count++; if (g.examples.length < 3) g.examples.push(e.slice(0, 200)); groups.set(cause, g);
  }
  const diagnosis = [...groups.values()].sort((a, b) => b.count - a.count);
  await record(userId, "improvement", "Self-improvement: diagnosis", diagnosis.map((g) => `${g.cause} ${g.count}`).join(", ") || "no failures", { step: "diagnose", diagnosis });
  return { days: d, diagnosis };
}

// ---------- propose / probe / score / apply draft (Harness 2, practice mode: read-only tools, side effects simulated) ----------
const runIn = z.object({ runId: z.string().trim().min(1) }).strict();
export async function improvementPropose(userId: string, input: unknown) {
  const { runId } = runIn.parse(input); await rateLimit(userId);
  const { getOwnedRun } = await import("./workflow-runs.js"); const h = await import("./harness2-playbooks.js");
  const run = await getOwnedRun(userId, runId);
  const [ver] = await db().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, run.playbookId), eq(playbookVersions.version, run.playbookVersion), eq(playbookVersions.userId, userId))).limit(1);
  if (!ver) throw bad("not_found", "Playbook version not found", 404);
  const steps = h.normSteps(ver.steps); const baseline = await h.practicePlaybook(userId, steps, new Map());
  const candidates = [];
  for (const e of h.proposeEdits(steps, baseline)) { const p = await h.practicePlaybook(userId, e.apply(steps), new Map()); candidates.push({ edit: e.type, reason: e.reason, score: p.score, delta: p.score - baseline.score }); }
  const out = { runId, playbookId: run.playbookId, version: ver.version, baseline: baseline.score, candidates: candidates.sort((a, b) => b.delta - a.delta), saved: false, next: candidates.some((c) => c.delta > 0) ? "improvement_apply_draft saves the best as a draft version" : "no edit beats the baseline; nothing to save" };
  await record(userId, "improvement", "Self-improvement: proposals", `${candidates.length} candidate edits for ${run.playbookId} v${ver.version}; best delta ${candidates[0]?.delta ?? 0}`, { step: "propose", runId, proposal: out });
  return out;
}
const verIn = z.object({ playbookId: z.string().trim().min(1), version: z.number().int().min(1) }).strict();
async function probeVersion(userId: string, playbookId: string, version: number) {
  const h = await import("./harness2-playbooks.js");
  const [ver] = await db().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, playbookId), eq(playbookVersions.version, version), eq(playbookVersions.userId, userId))).limit(1);
  if (!ver) throw bad("not_found", `Version ${version} not found`, 404);
  return { ver, probe: await h.practicePlaybook(userId, h.normSteps(ver.steps), new Map()) };
}
export async function improvementProbe(userId: string, input: unknown) {
  const b = verIn.parse(input); const { ver, probe } = await probeVersion(userId, b.playbookId, b.version);
  return { playbookId: b.playbookId, version: b.version, status: ver.status, score: probe.score, trace: probe.trace, note: "Practice run: read-only tools execute, side effects are simulated." };
}
export async function improvementScore(userId: string, input: unknown) {
  const b = z.object({ playbookId: z.string().trim().min(1), baseVersion: z.number().int().min(1), candidateVersion: z.number().int().min(1) }).strict().parse(input);
  const base = await probeVersion(userId, b.playbookId, b.baseVersion); const cand = await probeVersion(userId, b.playbookId, b.candidateVersion);
  const unguarded = cand.probe.trace.filter((t) => t.unguarded).length; const unverified = cand.probe.trace.filter((t) => t.outcome === "unverified").length;
  const risk = unguarded ? "high" : unverified ? "medium" : "low";
  return { playbookId: b.playbookId, baseline: base.probe.score, candidate: cand.probe.score, delta: cand.probe.score - base.probe.score, risk, unguardedSteps: unguarded, unverifiedSteps: unverified, verdict: cand.probe.score > base.probe.score && risk !== "high" ? "better; request publish after a real run" : "keep baseline" };
}
export async function improvementApplyDraft(userId: string, input: unknown) {
  const { runId } = runIn.parse(input); await rateLimit(userId);
  const { improvePlaybookFromRun } = await import("./harness2-playbooks.js");
  const s: any = await improvePlaybookFromRun(userId, runId, { trigger: "self_improve" });
  await record(userId, "improvement", "Self-improvement: draft", s.adoptedVersion ? `Draft v${s.adoptedVersion} saved (no production effect)` : "No improvement beat the baseline", { step: "apply_draft", runId, improvementId: s.improvementId, adoptedVersion: s.adoptedVersion, playbookId: s.playbookId });
  return { improvementId: s.improvementId, outcome: s.outcome, playbookId: s.playbookId, draftVersion: s.adoptedVersion, baseline: s.baseline?.score, best: s.best };
}

// ---------- publish request / rollback (human gate for production) ----------
export async function improvementPublishRequest(userId: string, input: unknown) {
  const b = verIn.extend({ reason: z.string().max(500).optional() }).strict().parse(input);
  const { ver } = await probeVersion(userId, b.playbookId, b.version);
  if (ver.status === "published") throw bad("already_published", `v${b.version} is already published.`, 409);
  const id = await record(userId, "improvement_publish_request", `Publish request: ${ver.name} v${b.version}`, b.reason ?? "Self-improvement draft ready for review", { step: "publish_request", playbookId: b.playbookId, version: b.version, status: "pending" }, "attention");
  await db().insert(notifications).values({ id: newId("ntf"), userId, title: `Review draft: ${ver.name} v${b.version}`, body: `Self-improvement saved a draft. Publish it from Workflows (playbook ${b.playbookId}, version ${b.version}) if the practice result looks right.`, read: false, taskId: null, actionId: null, metadata: { kind: "improvement", requestId: id, playbookId: b.playbookId, version: b.version } } as any);
  return { requestId: id, status: "pending", publishedBy: "a person, via POST /v1/playbooks/:id/versions/:version/publish", autoPublished: false };
}
export async function improvementRollback(userId: string, input: unknown) {
  const b = verIn.strict().parse(input);
  const { ver } = await probeVersion(userId, b.playbookId, b.version);
  if (ver.status === "draft") {
    await db().update(playbookVersions).set({ status: "archived" } as any).where(eq(playbookVersions.id, ver.id));
    await record(userId, "improvement", `Self-improvement: draft v${b.version} discarded`, `${ver.name} v${b.version} archived (draft only)`, { step: "rollback", playbookId: b.playbookId, version: b.version });
    return { rolledBack: true, version: b.version, status: "archived" };
  }
  const r = await improvementPublishRequest(userId, { ...b, reason: `Rollback requested for published v${b.version}` }).catch((e) => ({ error: e.message }));
  return { rolledBack: false, reason: "Published versions roll back only with a person's approval; a request was filed.", request: r };
}

// ---------- memory (candidates with provenance, confidence, TTL; no secrets) ----------
const SECRET = /(api[_ -]?key|secret|token|password|passcode|\botp\b|one[- ]time code|bearer\s+[a-z0-9]|sk-[a-z0-9]{8,}|\b\d{6}\b(?=.*code))/i;
const SENSITIVE = /(passport|emirates id|national id|iban|card number|salary|health|medical|religion)/i;
const memIn = z.object({ key: z.string().trim().min(2).max(120), value: z.string().trim().min(1).max(1000), provenance: z.array(z.string().max(120)).max(20).optional().default([]), confidence: z.number().min(0).max(1).optional().default(0.6), ttlDays: z.number().int().min(1).max(730).optional().default(180) }).strict();
async function memories(userId: string) {
  return db().select().from(activityEntries).where(and(eq(activityEntries.userId, userId), sql`${activityEntries.metadata}->>'kind' = 'memory'`, sql`coalesce(${activityEntries.metadata}->>'status', 'active') <> 'forgotten'`)).orderBy(desc(activityEntries.createdAt)).limit(1000);
}
/** G1: what chat may recall — newest first; skips forgotten, sensitive (needs_approval) and expired memories. */
export async function memoryRecall(userId: string, limit = 20) {
  const now = Date.now();
  return (await memories(userId)).map((r) => r.metadata as any)
    .filter((m) => m.status !== "needs_approval" && !(m.ttlAt && new Date(m.ttlAt).getTime() < now))
    .slice(0, limit).map((m) => ({ key: String(m.key ?? "").slice(0, 120), value: String(m.value ?? "").slice(0, 300) }));
}
export async function memoryUpsertCandidate(userId: string, input: unknown) {
  const b = memIn.parse(input);
  if (SECRET.test(`${b.key} ${b.value}`)) throw bad("secret_rejected", "Memory cannot store secrets, keys, passwords or codes.");
  const existing = (await memories(userId)).find((m) => (m.metadata as any).key === b.key);
  if (existing && (existing.metadata as any).value === b.value) return { memoryId: existing.id, status: (existing.metadata as any).status ?? "active", duplicate: true };
  const status = SENSITIVE.test(`${b.key} ${b.value}`) ? "needs_approval" : "candidate";
  const id = await record(userId, "memory", `Memory candidate: ${b.key}`, b.value, { key: b.key, value: b.value, provenance: b.provenance, confidence: b.confidence, ttlAt: new Date(Date.now() + b.ttlDays * DAY).toISOString(), status, conflictsWith: existing?.id ?? null });
  return { memoryId: id, status, conflictsWith: existing?.id ?? null };
}
export async function memoryExtract(userId: string, input: unknown) {
  const { days: d } = z.object({ days: z.number().int().min(1).max(365).optional().default(90) }).passthrough().parse(input); const since = new Date(Date.now() - d * DAY);
  const leads = await db().select().from(reLeads).where(and(eq(reLeads.userId, userId), gte(reLeads.createdAt, since))).limit(5000);
  const won = await db().select().from(reDeals).where(and(eq(reDeals.userId, userId), eq(reDeals.stage, "won"), gte(reDeals.updatedAt, since))).limit(1000);
  const facts: { key: string; value: string; provenance: string[]; confidence: number }[] = [];
  const lost = leads.filter((l) => l.stage === "lost" && l.lostReason && !/^Merged into/.test(l.lostReason));
  if (lost.length >= 3) { const c = new Map<string, string[]>(); for (const l of lost) { const k = l.lostReason.toLowerCase().slice(0, 60); c.set(k, [...(c.get(k) ?? []), l.id]); } const [reason, ids] = [...c].sort((a, b) => b[1].length - a[1].length)[0]; facts.push({ key: "lead.top_lost_reason", value: `${reason} (${ids.length} of ${lost.length} lost leads, last ${d} days)`, provenance: ids.slice(0, 10), confidence: Math.min(0.9, ids.length / lost.length + 0.3) }); }
  const bySrc = new Map<string, { n: number; won: number; ids: string[] }>(); const wonLeads = new Set(won.map((w) => w.leadId));
  for (const l of leads) { const s = bySrc.get(l.source) ?? { n: 0, won: 0, ids: [] }; s.n++; if (wonLeads.has(l.id) || l.stage === "won") { s.won++; s.ids.push(l.id); } bySrc.set(l.source, s); }
  const best = [...bySrc].filter(([, s]) => s.n >= 3 && s.won > 0).sort((a, b) => b[1].won / b[1].n - a[1].won / a[1].n)[0];
  if (best) facts.push({ key: "lead.best_source", value: `${best[0]} converts best (${best[1].won}/${best[1].n} won, last ${d} days)`, provenance: best[1].ids.slice(0, 10), confidence: Math.min(0.9, 0.4 + best[1].n / 50) });
  const resp = leads.filter((l) => l.firstResponseAt).map((l) => (l.firstResponseAt!.getTime() - l.createdAt.getTime()) / 60_000).sort((a, b) => a - b);
  if (resp.length >= 5) facts.push({ key: "lead.median_first_response_min", value: `${Math.round(resp[Math.floor(resp.length / 2)])} minutes (n=${resp.length}, last ${d} days)`, provenance: [`re_leads:${resp.length}`], confidence: 0.8 });
  const saved = []; for (const f of facts) saved.push({ ...f, ...(await memoryUpsertCandidate(userId, { ...f, ttlDays: 90 })) });
  return { days: d, extracted: saved.length, memories: saved, note: facts.length ? undefined : "Not enough verified outcomes yet (needs 3+ lost, 3+ per source, 5+ responses)." };
}
export async function memoryDedupeConflict(userId: string, _input: unknown) {
  const rows = await memories(userId); const byKey = new Map<string, typeof rows>();
  for (const r of rows) { const k = String((r.metadata as any).key ?? ""); byKey.set(k, [...(byKey.get(k) ?? []), r]); }
  const duplicates: { key: string; ids: string[]; values: unknown[] }[] = [], conflicts: typeof duplicates = [], expired: { key: string; id: string }[] = [];
  for (const [key, rs] of byKey) {
    if (rs.length > 1) { const vals = new Set(rs.map((r) => (r.metadata as any).value)); (vals.size === 1 ? duplicates : conflicts).push({ key, ids: rs.map((r) => r.id), values: [...vals].slice(0, 5) }); }
    for (const r of rs) if ((r.metadata as any).ttlAt && new Date((r.metadata as any).ttlAt).getTime() < Date.now()) expired.push({ key, id: r.id });
  }
  return { memories: rows.length, duplicates, conflicts, expired, note: "Read-only: resolve conflicts with memory_forget on the wrong one." };
}
export async function memoryForget(userId: string, input: unknown) {
  const b = z.object({ key: z.string().trim().min(2).max(120).optional(), memoryId: z.string().trim().optional(), reason: z.string().max(300).optional() }).strict().refine((x) => x.key || x.memoryId, "key or memoryId required").parse(input);
  const rows = (await memories(userId)).filter((m) => (b.memoryId ? m.id === b.memoryId : (m.metadata as any).key === b.key));
  if (!rows.length) throw bad("not_found", "No such memory", 404);
  const sensitive = rows.filter((r) => (r.metadata as any).status === "needs_approval" || SENSITIVE.test(`${(r.metadata as any).key} ${(r.metadata as any).value}`));
  for (const r of rows) await db().update(activityEntries).set({ metadata: { ...(r.metadata as any), status: "forgotten", forgottenAt: new Date().toISOString(), forgetReason: b.reason ?? "user request", value: "[forgotten]" }, detail: "[forgotten]" }).where(eq(activityEntries.id, r.id));
  return { forgotten: rows.length, sensitive: sensitive.length, note: "Value erased; the entry keeps only that it existed and why it was forgotten." };
}

// ---------- evals (regression cases over deterministic lead logic) ----------
const EVAL_FNS = ["parseBudgetAed", "qualifyScore", "parseLeadName", "classifyError"] as const;
const evalIn = z.object({ name: z.string().trim().min(3).max(120), fn: z.enum(EVAL_FNS), input: z.string().max(2000), expect: z.union([z.string(), z.number(), z.null()]), source: z.string().max(200).optional() }).strict();
async function evalFn(fn: (typeof EVAL_FNS)[number], input: string): Promise<unknown> {
  const t = await import("./re-lead-tools.js");
  if (fn === "parseBudgetAed") return t.parseBudgetAed(input, input);
  if (fn === "qualifyScore") return t.qualifyText({ email: "", phone: "", budget: "", interest: input, notes: "", source: "manual" }).score;
  if (fn === "parseLeadName") return t.parseLeadText(input).name;
  return classifyError(input)[0];
}
export async function evalCaseCreate(userId: string, input: unknown) {
  const b = evalIn.parse(input);
  const id = await record(userId, "eval_case", `Eval case: ${b.name}`, `${b.fn}(${JSON.stringify(b.input).slice(0, 200)}) == ${JSON.stringify(b.expect)}`, { fn: b.fn, input: b.input, expect: b.expect, source: b.source ?? null });
  const got = await evalFn(b.fn, b.input);
  return { caseId: id, currentlyPasses: got === b.expect, got };
}
export async function evalRun(userId: string, _input: unknown) {
  const cases = await db().select().from(activityEntries).where(and(eq(activityEntries.userId, userId), sql`${activityEntries.metadata}->>'kind' = 'eval_case'`)).orderBy(activityEntries.createdAt).limit(500);
  const results = [];
  for (const c of cases) { const m = c.metadata as any; let got: unknown; try { got = await evalFn(m.fn, m.input); } catch (e: any) { got = `error: ${e?.message}`; } results.push({ caseId: c.id, name: c.title.replace(/^Eval case: /, ""), fn: m.fn, expect: m.expect, got, pass: got === m.expect }); }
  const passed = results.filter((r) => r.pass).length;
  await record(userId, "improvement", "Self-improvement: eval run", `${passed}/${results.length} passed`, { step: "eval_run", passed, total: results.length, failed: results.filter((r) => !r.pass).map((r) => r.caseId) }, passed === results.length ? "done" : "attention");
  return { total: results.length, passed, failed: results.length - passed, results };
}

type Exec = (userId: string, input: unknown) => Promise<unknown>;
export const SELF_IMPROVE_TOOLS: { name: string; description: string; risk: "low" | "medium" | "high"; props: Record<string, unknown>; required?: string[]; run: Exec }[] = [
  { name: "improvement_observe_runs", description: "Collect failed workflow runs and tool calls, send outcomes, human edits and SLA misses for the last N days.", risk: "low", props: { days: { type: "number" } }, run: improvementObserveRuns },
  { name: "improvement_diagnose", description: "Classify failures by root cause (data, input, tool, provider, policy, unknown) with advice and examples.", risk: "low", props: { days: { type: "number" } }, run: improvementDiagnose },
  { name: "improvement_propose", description: "Propose edits for a failed workflow run and practice-score each (read-only practice, nothing saved).", risk: "low", props: { runId: { type: "string" } }, required: ["runId"], run: improvementPropose },
  { name: "improvement_probe", description: "Practice-run a playbook version (read-only tools run, side effects simulated) and return the score and trace.", risk: "low", props: { playbookId: { type: "string" }, version: { type: "number" } }, required: ["playbookId", "version"], run: improvementProbe },
  { name: "improvement_score", description: "Compare a candidate playbook version against a baseline: score delta and risk.", risk: "low", props: { playbookId: { type: "string" }, baseVersion: { type: "number" }, candidateVersion: { type: "number" } }, required: ["playbookId", "baseVersion", "candidateVersion"], run: improvementScore },
  { name: "improvement_apply_draft", description: "Run the Harness 2 cycle for a failed run and save the best improvement as a DRAFT version (no production effect).", risk: "low", props: { runId: { type: "string" } }, required: ["runId"], run: improvementApplyDraft },
  { name: "improvement_publish_request", description: "Ask a person to publish a draft version (creates a pending request + notification; never publishes).", risk: "low", props: { playbookId: { type: "string" }, version: { type: "number" }, reason: { type: "string" } }, required: ["playbookId", "version"], run: improvementPublishRequest },
  { name: "improvement_rollback", description: "Discard a draft version automatically; for a published version, file a rollback request for a person.", risk: "medium", props: { playbookId: { type: "string" }, version: { type: "number" } }, required: ["playbookId", "version"], run: improvementRollback },
  { name: "memory_extract", description: "Extract candidate memories from verified outcomes (top lost reason, best source, median first response) with provenance.", risk: "low", props: { days: { type: "number" } }, run: memoryExtract },
  { name: "memory_dedupe_conflict", description: "Find duplicate, conflicting and expired memories (read-only).", risk: "low", props: {}, run: memoryDedupeConflict },
  { name: "memory_upsert_candidate", description: "Store a memory candidate with provenance, confidence and TTL; secrets are rejected, sensitive classes need approval.", risk: "low", props: { key: { type: "string" }, value: { type: "string" }, provenance: { type: "array", items: { type: "string" } }, confidence: { type: "number" }, ttlDays: { type: "number" } }, required: ["key", "value"], run: memoryUpsertCandidate },
  { name: "memory_forget", description: "Forget a memory by key or id (value erased, tombstone kept).", risk: "medium", props: { key: { type: "string" }, memoryId: { type: "string" }, reason: { type: "string" } }, run: memoryForget },
  { name: "eval_case_create", description: "Create a regression eval case from an incident (deterministic lead logic: parseBudgetAed, qualifyScore, parseLeadName, classifyError).", risk: "low", props: { name: { type: "string" }, fn: { type: "string", enum: [...EVAL_FNS] }, input: { type: "string" }, expect: {}, source: { type: "string" } }, required: ["name", "fn", "input", "expect"], run: evalCaseCreate },
  { name: "eval_run", description: "Run all eval cases and report pass/fail.", risk: "low", props: {}, run: evalRun },
];
