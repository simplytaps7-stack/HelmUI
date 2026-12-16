// Harness 2: self-improvement loop for procedure skills (method from "Harness²: Recursive Agent Harnessing", Propose–Probe–Compose).
// Task level: propose edits from practice-run evidence, probe each edit in practice mode, compose the edits that helped.
// Harnessing level: every improvement stores which edit types helped; later improvements try those first.
// Governance: practice mode executes read-only tools only; anything that changes data is simulated, never executed.
// An adopted improvement is a draft version (validated + controlled-tested) and needs human approve + publish.
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { procedureSkillRuns, procedureSkills, procedureSkillVersions, workflowRunEvents } from "../db/schema.js";
import { newId } from "./ids.js";
import { aiConfig } from "../config/env.js";
import { AppError } from "../middleware/errors.js";
import { executeAgentTool, listAgentToolManifests } from "../routes/agent-tools.js";
import { controlledTestProcedureSkillVersion, createProcedureSkillVersion, validateProcedureSkillVersion } from "./procedure-skills.js";

type Step = { id: string; kind: string; title: string; tool?: string; inputs: Record<string, unknown>; requiresApproval?: boolean; notes?: string };
type StepTrace = { stepId: string; tool: string | null; outcome: "ok" | "simulated" | "error" | "skipped"; error?: string; unguarded?: boolean; duplicate?: boolean };
type Probe = { score: number; trace: StepTrace[] };
type Edit = { type: string; reason: string; apply: (steps: Step[]) => Step[] };

// Tools that only read data; everything else is simulated during practice.
export const PRACTICE_SAFE_TOOLS = new Set(["list_tasks", "list_goals", "list_mail", "list_drafts", "get_draft", "read_email", "search_email", "search_document_evidence", "skills_list", "skill_view", "procedure_skills_list", "procedure_skill_view"]);
const EDIT_TYPES = ["fix_unknown_tool", "fix_broken_dependency", "guard_side_effects", "add_wait_before_ui_step", "dedupe_steps", "drop_failing_step", "llm_rewrite"];
const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v)) ? v as Record<string, unknown> : {};

function normSteps(raw: unknown): Step[] {
  return (Array.isArray(raw) ? raw : []).map((s: any, i: number) => ({ id: String(s?.id || `step_${i + 1}`), kind: String(s?.kind || "tool"), title: String(s?.title || `Step ${i + 1}`), tool: s?.tool ? String(s.tool) : undefined, inputs: asObj(s?.inputs), requiresApproval: !!s?.requiresApproval, notes: String(s?.notes || "") }));
}

// Probe: run the skill in practice mode and score its behavior (no ground truth needed).
export async function practiceRun(userId: string, steps: Step[]): Promise<Probe> {
  const tools = new Map(listAgentToolManifests().map((t) => [String(t.name), t]));
  const trace: StepTrace[] = [];
  const seen = new Set<string>();
  for (const s of steps) {
    const sig = JSON.stringify([s.tool, s.inputs]);
    const duplicate = s.kind === "tool" && PRACTICE_SAFE_TOOLS.has(String(s.tool)) && seen.has(sig);
    seen.add(sig);
    if (s.kind !== "tool") { trace.push({ stepId: s.id, tool: null, outcome: "skipped" }); continue; }
    const m = s.tool ? tools.get(s.tool) : undefined;
    if (!m) { trace.push({ stepId: s.id, tool: s.tool ?? null, outcome: "error", error: `Unknown tool ${s.tool ?? "(none)"}` }); continue; }
    if (!PRACTICE_SAFE_TOOLS.has(s.tool!)) {
      trace.push({ stepId: s.id, tool: s.tool!, outcome: "simulated", unguarded: !s.requiresApproval && !m.requiresApproval });
      continue;
    }
    try {
      const out: any = await executeAgentTool({ userId, name: s.tool!, input: s.inputs, idempotencyKey: null });
      trace.push(out?.status === "failed" ? { stepId: s.id, tool: s.tool!, outcome: "error", error: String(out?.error || "tool failed") } : { stepId: s.id, tool: s.tool!, outcome: "ok", duplicate });
    } catch (e: any) {
      trace.push({ stepId: s.id, tool: s.tool!, outcome: "error", error: String(e?.message || e).slice(0, 300), duplicate });
    }
  }
  // ok/simulated step = 1, failing step = -1, unguarded change = -0.5, repeated read = -0.25 (earns nothing)
  const score = trace.reduce((acc, t) => acc + (t.duplicate ? -0.25 : t.outcome === "ok" || t.outcome === "simulated" ? 1 : t.outcome === "error" ? -1 : 0) - (t.unguarded ? 0.5 : 0), 0);
  return { score, trace };
}

export function closestTool(name: string, known: string[]) {
  const dist = (a: string, b: string) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  const best = known.map((k) => ({ k, d: dist(name, k) })).sort((x, y) => x.d - y.d)[0];
  return best && best.d <= 3 ? best.k : null;
}

// Propose: deterministic editors driven by the practice evidence.
function proposeEdits(steps: Step[], probe: Probe): Edit[] {
  const known = listAgentToolManifests().map((t) => String(t.name));
  const edits: Edit[] = [];
  const unknown = probe.trace.filter((t) => t.outcome === "error" && t.error?.startsWith("Unknown tool") && t.tool).map((t) => ({ id: t.stepId, to: closestTool(String(t.tool), known) })).filter((x) => x.to);
  if (unknown.length) edits.push({ type: "fix_unknown_tool", reason: unknown.map((u) => `${u.id} -> ${u.to}`).join(", "), apply: (ss) => ss.map((s) => { const u = unknown.find((x) => x.id === s.id); return u ? { ...s, tool: u.to! } : s; }) });
  const unguarded = probe.trace.filter((t) => t.unguarded).map((t) => t.stepId);
  if (unguarded.length) edits.push({ type: "guard_side_effects", reason: `require approval on ${unguarded.join(", ")}`, apply: (ss) => ss.map((s) => unguarded.includes(s.id) ? { ...s, requiresApproval: true } : s) });
  const dups = probe.trace.filter((t) => t.duplicate).map((t) => t.stepId);
  if (dups.length) edits.push({ type: "dedupe_steps", reason: `remove repeated ${dups.join(", ")}`, apply: (ss) => ss.filter((s) => !dups.includes(s.id)) });
  const fixable = new Set(unknown.map((u) => u.id));
  const failing = probe.trace.filter((t) => t.outcome === "error" && !fixable.has(t.stepId)).map((t) => t.stepId);
  if (failing.length && failing.length < steps.length) edits.push({ type: "drop_failing_step", reason: `drop ${failing.join(", ")}`, apply: (ss) => ss.filter((s) => !failing.includes(s.id)) });
  return edits;
}

// Optional model-backed editor; its output is only a proposal and is probed like any other edit.
async function proposeLlmEdit(steps: Step[], probe: Probe, lessons: Record<string, unknown>): Promise<Edit | null> {
  if (!aiConfig.apiKey) return null;
  try {
    const OpenAI = (await import("openai")).default;
    const client = new OpenAI({ apiKey: aiConfig.apiKey, ...(aiConfig.baseURL ? { baseURL: aiConfig.baseURL } : {}), timeout: 20000 });
    const resp = await client.chat.completions.create({
      model: aiConfig.model, temperature: 0, response_format: { type: "json_object" } as any,
      messages: [
        { role: "system", content: "You improve a procedure skill (ordered tool steps). Use only the listed tools. Return strict JSON {\"steps\":[{id,kind:'tool',title,tool,inputs,requiresApproval}],\"reason\":string}. Keep steps that work; fix or remove failing ones; require approval on steps that change data." },
        { role: "user", content: JSON.stringify({ steps, practiceTrace: probe.trace, lessons, tools: listAgentToolManifests().map((t) => t.name) }) },
      ] as any,
    } as any);
    const parsed = JSON.parse(resp.choices?.[0]?.message?.content || "{}");
    const next = normSteps(parsed.steps).slice(0, 100);
    if (!next.length) return null;
    return { type: "llm_rewrite", reason: String(parsed.reason || "model rewrite").slice(0, 300), apply: () => next };
  } catch { return null; }
}

// Harnessing level: aggregate which edit types helped in past improvements.
export async function getHarnessLessons(userId: string) {
  const rows = await getDb().select().from(procedureSkillRuns).where(and(eq(procedureSkillRuns.userId, userId), eq(procedureSkillRuns.status, "harness2"))).orderBy(desc(procedureSkillRuns.createdAt)).limit(100);
  // workflow improvements are recorded as run events; skills and workflows share one lesson pool
  const wf = await getDb().select().from(workflowRunEvents).where(and(eq(workflowRunEvents.userId, userId), eq(workflowRunEvents.event, "harness2.improvement"))).orderBy(desc(workflowRunEvents.createdAt)).limit(100);
  const stats: Record<string, { tried: number; helped: number }> = {};
  for (const r of [...rows.map((x) => x.metadata), ...wf.map((x) => x.data)]) for (const l of (asObj(r).lessons as any[]) || []) {
    const s = (stats[l.edit] ||= { tried: 0, helped: 0 });
    s.tried++; if (l.helped) s.helped++;
  }
  const order = [...EDIT_TYPES].sort((a, b) => ((stats[b]?.helped ?? 0) + 1) / ((stats[b]?.tried ?? 0) + 2) - ((stats[a]?.helped ?? 0) + 1) / ((stats[a]?.tried ?? 0) + 2));
  return { stats, order, improvements: rows.length + wf.length };
}

export async function improveProcedureSkill(userId: string, skillId: string, opts: { version?: number; k?: number; trigger?: string } = {}) {
  const db = getDb();
  const [skill] = await db.select().from(procedureSkills).where(and(eq(procedureSkills.id, skillId), eq(procedureSkills.userId, userId))).limit(1);
  if (!skill) throw new AppError({ code: "not_found", message: "Procedure skill not found", status: 404, retryable: false });
  const baseVersion = opts.version ?? skill.activeVersion ?? skill.latestVersion;
  const [base] = await db.select().from(procedureSkillVersions).where(and(eq(procedureSkillVersions.skillId, skillId), eq(procedureSkillVersions.userId, userId), eq(procedureSkillVersions.version, baseVersion))).limit(1);
  if (!base) throw new AppError({ code: "not_found", message: "Procedure skill version not found", status: 404, retryable: false });
  const k = Math.max(1, Math.min(5, Number(opts.k ?? 3) || 3));
  const improvementId = newId("h2");
  const lessons = await getHarnessLessons(userId);

  const baseSteps = normSteps(base.steps);
  const baseline = await practiceRun(userId, baseSteps);
  const llm = await proposeLlmEdit(baseSteps, baseline, lessons.stats);
  const proposals = [...proposeEdits(baseSteps, baseline), ...(llm ? [llm] : [])]
    .sort((a, b) => lessons.order.indexOf(a.type) - lessons.order.indexOf(b.type)).slice(0, k);

  const candidates: { edit: Edit; steps: Step[]; probe: Probe }[] = [];
  for (const edit of proposals) { const steps = edit.apply(baseSteps); candidates.push({ edit, steps, probe: await practiceRun(userId, steps) }); }

  const helpful = candidates.filter((c) => c.probe.score > baseline.score);
  // Greedy compose: start from the best single edit, keep each further edit only if it raises the score (a later edit, e.g. llm_rewrite, can undo earlier fixes).
  let composed: { steps: Step[]; probe: Probe; from: string[] } | null = null;
  if (helpful.length > 1) {
    const [first, ...rest] = [...helpful].sort((a, b) => b.probe.score - a.probe.score);
    composed = { steps: first.steps, probe: first.probe, from: [first.edit.type] };
    for (const c of rest) { const steps = c.edit.apply(composed.steps); const probe = await practiceRun(userId, steps); if (probe.score > composed.probe.score) composed = { steps, probe, from: [...composed.from, c.edit.type] }; }
  }
  const pool = [...helpful.map((c) => ({ steps: c.steps, probe: c.probe, from: c.edit.type })), ...(composed ? [{ ...composed, from: "composed" }] : [])];
  const best = pool.sort((a, b) => b.probe.score - a.probe.score)[0];

  let adoptedVersion: number | null = null;
  if (best && best.probe.score > baseline.score) {
    const row = await createProcedureSkillVersion(userId, skillId, { description: base.description, instructions: base.instructions, inputs: base.inputs as any[], prerequisites: base.prerequisites as string[], toolRequirements: [], steps: best.steps, provenance: { origin: "harness2", improvementId, baseVersion, from: best.from } });
    adoptedVersion = (row as any).version;
    await validateProcedureSkillVersion(userId, skillId, adoptedVersion!);
    try { await controlledTestProcedureSkillVersion(userId, skillId, adoptedVersion!); } catch { /* stays draft; reason is in its validation report */ }
  }

  const summary = {
    improvementId, skillId, baseVersion, k, trigger: opts.trigger || "manual",
    outcome: adoptedVersion ? "adopted_pending_review" : "no_improvement", adoptedVersion,
    baseline: { score: baseline.score, trace: baseline.trace },
    candidates: candidates.map((c) => ({ edit: c.edit.type, reason: c.edit.reason, score: c.probe.score, helped: c.probe.score > baseline.score, trace: c.probe.trace })),
    composed: composed ? { score: composed.probe.score, from: composed.from, trace: composed.probe.trace } : null,
    best: best ? { from: best.from, score: best.probe.score } : null,
    lessons: candidates.map((c) => ({ edit: c.edit.type, helped: c.probe.score > baseline.score, delta: c.probe.score - baseline.score })),
    editOrderUsed: lessons.order,
  };
  await db.insert(procedureSkillRuns).values({ id: newId("pskr"), skillId, skillVersion: baseVersion, userId, sourceRunId: improvementId, status: "harness2", note: `Harness 2: ${summary.outcome}${adoptedVersion ? ` (v${adoptedVersion} awaits review)` : ""}`, error: null, metadata: summary as any, createdAt: new Date() } as any);
  return summary;
}

// Loop trigger: improve after a failed run, unless an earlier improvement still awaits review.
export async function shouldAutoImprove(userId: string, skillId: string) {
  const [latest] = await getDb().select().from(procedureSkillVersions).where(and(eq(procedureSkillVersions.skillId, skillId), eq(procedureSkillVersions.userId, userId))).orderBy(desc(procedureSkillVersions.version)).limit(1);
  return !(latest && asObj(latest.provenance).origin === "harness2" && !["published", "deprecated"].includes(String(latest.status)));
}
