// Harness 2 for workflows (playbooks): Propose -> Probe -> Compose from a run, plus shared lessons.
// Probe = practice run: structural checks + read-only api tools execute; desktop/browser/script/file/email are simulated.
// Real-run failures of desktop/browser steps can only be mitigated (wait/retry), not proven, in practice: marked "unverified".
// Adopted result = new draft playbook version; it runs live only after a human publishes it.
import path from "node:path";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { playbookVersions, playbooks } from "../db/schema.js";
import { aiConfig } from "../config/env.js";
import { aiComplete } from "./ai.js";
import { newId } from "./ids.js";
import { AppError } from "../middleware/errors.js";
import { executeAgentTool, listAgentToolManifests } from "../routes/agent-tools.js";
import { PRACTICE_SAFE_TOOLS, closestTool, getHarnessLessons } from "./harness2.js";
import { appendRunEvent, getOwnedRun, getOwnedPlaybook } from "./workflow-runs.js";
import { cacheDel, playbookCacheKey } from "./playbook-cache.js";

type PStep = { id: string; kind: string; title: string; inputs: Record<string, unknown>; dependsOn?: string[]; requiresApproval?: boolean; errorPolicy?: string; [k: string]: unknown };
type Trace = { stepId: string; kind: string; outcome: "ok" | "simulated" | "error" | "unverified"; error?: string; code?: string; unguarded?: boolean; duplicate?: boolean };
type Probe = { score: number; trace: Trace[] };
type Edit = { type: string; reason: string; apply: (steps: PStep[]) => PStep[] };

const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v)) ? v as Record<string, unknown> : {};
const READ_UI = new Set(["observe", "observe_screen", "screenshot", "windows", "read", "clipboard_get"]);
const actionOf = (s: PStep) => String(s.inputs?.action || "").trim().toLowerCase();
const toolOf = (s: PStep) => String(s.inputs?.tool || s.inputs?.name || "").trim();
const isWait = (s?: PStep) => !!s && s.kind === "desktop" && ["wait", "wait_for"].includes(actionOf(s));

export function normSteps(raw: unknown): PStep[] {
  return (Array.isArray(raw) ? raw : []).map((s: any, i: number) => ({ ...asObj(s), id: String(s?.id || `step_${i + 1}`), kind: String(s?.kind || "api"), title: String(s?.title || `Step ${i + 1}`), inputs: asObj(s?.inputs), dependsOn: Array.isArray(s?.dependsOn) ? s.dependsOn.map(String) : [] }));
}

export async function practicePlaybook(userId: string, steps: PStep[], realFailures: Map<string, string>): Promise<Probe> {
  const ids = new Set(steps.map((s) => s.id));
  const tools = new Map(listAgentToolManifests().map((t) => [String(t.name), t]));
  const root = path.resolve(process.cwd());
  const trace: Trace[] = [];
  let prevSig = "";
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]; const input = s.inputs; const action = actionOf(s); const tool = toolOf(s);
    const sig = JSON.stringify([s.kind, input]);
    const duplicate = sig === prevSig && (((s.kind === "desktop" || s.kind === "browser") && READ_UI.has(action)) || (s.kind === "api" && PRACTICE_SAFE_TOOLS.has(tool)));
    prevSig = sig;
    const t: Trace = { stepId: s.id, kind: s.kind, outcome: "simulated", duplicate };
    const missingDeps = (s.dependsOn || []).filter((d) => !ids.has(d));
    if (missingDeps.length) Object.assign(t, { outcome: "error", code: "deps", error: `Depends on missing step(s): ${missingDeps.join(", ")}` });
    else if (s.kind === "condition") {
      const expr = String(input.expression || input.value || "").trim();
      if (expr === "false" || expr === "0") Object.assign(t, { outcome: "error", code: "condition", error: `Condition is always false: ${expr}` }); else t.outcome = "ok";
    } else if (s.kind === "api") {
      const m = tools.get(tool);
      if (!m) Object.assign(t, { outcome: "error", code: "unknown_tool", error: `Unknown tool ${tool || "(none)"}` });
      else if (PRACTICE_SAFE_TOOLS.has(tool)) {
        try { const out: any = await executeAgentTool({ userId, name: tool, input: asObj(input.input), idempotencyKey: null }); Object.assign(t, out?.status === "failed" ? { outcome: "error", code: "tool", error: String(out?.error || "tool failed") } : { outcome: "ok" }); }
        catch (e: any) { Object.assign(t, { outcome: "error", code: "tool", error: String(e?.message || e).slice(0, 300) }); }
      } else t.unguarded = !s.requiresApproval && !m.requiresApproval && !/^(lead|deal|viewing|report|improvement|memory|eval)_/.test(tool); // lead.autonomy.v2: these enforce guardrails inside the tool, an approval step would only re-add clicks
    } else if (s.kind === "script" && !String(input.command || input.cmd || "").trim()) Object.assign(t, { outcome: "error", code: "input", error: "Script step missing inputs.command" });
    else if (s.kind === "file") {
      const p = String(input.path || input.filePath || "").trim(); const full = path.resolve(root, p);
      if (!p) Object.assign(t, { outcome: "error", code: "input", error: "File step missing inputs.path" });
      else if (!(full === root || full.startsWith(root + path.sep))) Object.assign(t, { outcome: "error", code: "input", error: "File path must be inside workspace" });
    } else if (s.kind === "desktop" || s.kind === "browser") {
      if (["navigate", "open_url"].includes(action) && !String(input.url || "").trim()) Object.assign(t, { outcome: "error", code: "input", error: `${s.kind} ${action} missing inputs.url` });
      else if (action === "type" && !String(input.text ?? "").length) Object.assign(t, { outcome: "error", code: "input", error: "type missing inputs.text" });
      else if (realFailures.has(s.id)) {
        const mitigated = isWait(steps[i - 1]) || s.errorPolicy === "retry";
        Object.assign(t, mitigated ? { outcome: "unverified", error: `Failed in last run; mitigation added, needs a real run: ${realFailures.get(s.id)}` } : { outcome: "error", code: "runtime", error: `Failed in last run: ${realFailures.get(s.id)}` });
      }
    }
    trace.push(t);
  }
  // working/simulated +1, failing -1, unverified fix 0, unguarded change -0.5, repeated read -0.25 (earns nothing)
  const score = trace.reduce((a, t) => a + (t.duplicate ? -0.25 : t.outcome === "ok" || t.outcome === "simulated" ? 1 : t.outcome === "error" ? -1 : 0) - (t.unguarded ? 0.5 : 0), 0);
  return { score, trace };
}

export function proposeEdits(steps: PStep[], probe: Probe): Edit[] {
  const known = listAgentToolManifests().map((t) => String(t.name));
  const err = (code: string) => probe.trace.filter((t) => t.outcome === "error" && t.code === code).map((t) => t.stepId);
  const edits: Edit[] = [];
  const unknown = err("unknown_tool").map((id) => ({ id, to: closestTool(toolOf(steps.find((s) => s.id === id)!), known) })).filter((x) => x.to);
  if (unknown.length) edits.push({ type: "fix_unknown_tool", reason: unknown.map((u) => `${u.id} -> ${u.to}`).join(", "), apply: (ss) => ss.map((s) => { const u = unknown.find((x) => x.id === s.id); return u ? { ...s, inputs: { ...s.inputs, tool: u.to, ...(s.inputs.name ? { name: u.to } : {}) } } : s; }) });
  const deps = err("deps");
  if (deps.length) edits.push({ type: "fix_broken_dependency", reason: `remove links to missing steps on ${deps.join(", ")}`, apply: (ss) => { const ids = new Set(ss.map((s) => s.id)); return ss.map((s) => deps.includes(s.id) ? { ...s, dependsOn: (s.dependsOn || []).filter((d) => ids.has(d)) } : s); } });
  const unguarded = probe.trace.filter((t) => t.unguarded).map((t) => t.stepId);
  if (unguarded.length) edits.push({ type: "guard_side_effects", reason: `require approval on ${unguarded.join(", ")}`, apply: (ss) => ss.map((s) => unguarded.includes(s.id) ? { ...s, requiresApproval: true } : s) });
  const dups = probe.trace.filter((t) => t.duplicate).map((t) => t.stepId);
  if (dups.length) edits.push({ type: "dedupe_steps", reason: `remove repeated ${dups.join(", ")}`, apply: (ss) => {
    const out: PStep[] = []; const remap = new Map<string, string>();
    for (const s of ss) { if (dups.includes(s.id) && out.length) { remap.set(s.id, out[out.length - 1].id); continue; } out.push(s); }
    return out.map((s) => ({ ...s, dependsOn: (s.dependsOn || []).map((d) => remap.get(d) || d) }));
  } });
  const runtime = err("runtime");
  if (runtime.length) edits.push({ type: "add_wait_before_ui_step", reason: `wait before desktop / retry browser: ${runtime.join(", ")}`, apply: (ss) => ss.flatMap((s) => {
    if (!runtime.includes(s.id)) return [s];
    if (s.kind === "browser") return [{ ...s, errorPolicy: "retry" }];
    const w: PStep = { id: `${s.id}_wait`, kind: "desktop", title: `Wait before ${s.title}`, inputs: { action: "wait", seconds: 2 }, dependsOn: s.dependsOn || [] };
    return [w, { ...s, dependsOn: [w.id] }];
  }) });
  const fixable = new Set([...unknown.map((u) => u.id), ...deps, ...runtime]);
  const failing = probe.trace.filter((t) => t.outcome === "error" && !fixable.has(t.stepId)).map((t) => t.stepId);
  if (failing.length && failing.length < steps.length) edits.push({ type: "drop_failing_step", reason: `drop ${failing.join(", ")}`, apply: (ss) => ss.filter((s) => !failing.includes(s.id)).map((s) => ({ ...s, dependsOn: (s.dependsOn || []).filter((d) => !failing.includes(d)) })) });
  return edits;
}

async function proposeLlmEdit(userId: string, steps: PStep[], probe: Probe, lessons: Record<string, unknown>): Promise<Edit | null> {
  if (!aiConfig.apiKey) return null;
  try {
    const resp: any = await aiComplete({
      temperature: 0, response_format: { type: "json_object" } as any,
      messages: [
        { role: "system", content: "You improve a deterministic workflow (playbook). Step kinds: desktop, browser, api, script, file, condition, approval, email_send. api steps use inputs.tool from the tool list and inputs.input for arguments. Keep ids stable, keep steps that work, fix or remove failing ones, keep dependsOn valid, require approval on steps that change data. Return strict JSON {\"steps\":[...],\"reason\":string}." },
        { role: "user", content: JSON.stringify({ steps, practiceTrace: probe.trace, lessons, tools: listAgentToolManifests().map((t) => t.name) }) },
      ] as any,
    }, { userId, purpose: "harness2", timeoutMs: 20000 });
    const parsed = JSON.parse(resp.choices?.[0]?.message?.content || "{}");
    const next = normSteps(parsed.steps).slice(0, 200);
    if (!next.length || new Set(next.map((s) => s.id)).size !== next.length) return null;
    return { type: "llm_rewrite", reason: String(parsed.reason || "model rewrite").slice(0, 300), apply: () => next };
  } catch { return null; }
}

export async function improvePlaybookFromRun(userId: string, runId: string, opts: { k?: number; trigger?: string } = {}) {
  const db = getDb();
  const run = await getOwnedRun(userId, runId);
  const pb = await getOwnedPlaybook(userId, run.playbookId);
  const [ver] = await db.select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, userId), eq(playbookVersions.version, run.playbookVersion))).limit(1);
  if (!ver) throw new AppError({ code: "not_found", message: "Playbook version not found", status: 404, retryable: false });
  const k = Math.max(1, Math.min(6, Number(opts.k ?? 4) || 4));
  const improvementId = newId("h2");
  const lessons = await getHarnessLessons(userId);
  const realFailures = new Map<string, string>((Array.isArray(run.stepStates) ? run.stepStates as any[] : []).filter((s) => s?.status === "failed" && ["desktop", "browser"].includes(String(s?.kind))).map((s) => [String(s.id), String(s.error || "failed")]));

  const baseSteps = normSteps(ver.steps);
  const baseline = await practicePlaybook(userId, baseSteps, realFailures);
  const llm = await proposeLlmEdit(userId, baseSteps, baseline, lessons.stats);
  const proposals = [...proposeEdits(baseSteps, baseline), ...(llm ? [llm] : [])].sort((a, b) => lessons.order.indexOf(a.type) - lessons.order.indexOf(b.type)).slice(0, k);
  const candidates: { edit: Edit; steps: PStep[]; probe: Probe }[] = [];
  for (const edit of proposals) { const steps = edit.apply(baseSteps); candidates.push({ edit, steps, probe: await practicePlaybook(userId, steps, realFailures) }); }
  const helpful = candidates.filter((c) => c.probe.score > baseline.score);
  // Greedy compose: start from the best single edit, keep each further edit only if it raises the score (a later edit, e.g. llm_rewrite, can undo earlier fixes).
  let composed: { steps: PStep[]; probe: Probe; from: string[] } | null = null;
  if (helpful.length > 1) {
    const [first, ...rest] = [...helpful].sort((a, b) => b.probe.score - a.probe.score);
    composed = { steps: first.steps, probe: first.probe, from: [first.edit.type] };
    for (const c of rest) { const steps = c.edit.apply(composed.steps); const probe = await practicePlaybook(userId, steps, realFailures); if (probe.score > composed.probe.score) composed = { steps, probe, from: [...composed.from, c.edit.type] }; }
  }
  const best = [...helpful.map((c) => ({ steps: c.steps, probe: c.probe, from: c.edit.type })), ...(composed ? [{ ...composed, from: "composed" }] : [])].sort((a, b) => b.probe.score - a.probe.score)[0];

  let adoptedVersion: number | null = null;
  if (best && best.probe.score > baseline.score) {
    // version number taken at insert time; retry if a concurrent improvement took it first
    for (let attempt = 0; ; attempt++) {
      const [mx] = await db.select({ v: sql<number>`max(${playbookVersions.version})` }).from(playbookVersions).where(eq(playbookVersions.playbookId, pb.id));
      adoptedVersion = Number(mx?.v || 0) + 1;
      try {
    await db.insert(playbookVersions).values({ id: newId("pbv"), playbookId: pb.id, userId, version: adoptedVersion, name: ver.name, description: ver.description || "", status: "draft", steps: best.steps, metadata: { ...asObj(ver.metadata), origin: "harness2", improvementId, sourceWorkflowRunId: run.id, sourceVersion: ver.version, needsRealRun: best.probe.trace.some((t) => t.outcome === "unverified") }, createdAt: new Date() } as any);
        break;
      } catch (e: any) { if ((e?.code ?? e?.cause?.code) !== "23505" || attempt >= 2) throw e; }
    }
    await db.update(playbooks).set({ latestVersion: sql`greatest(${playbooks.latestVersion}, ${adoptedVersion})`, updatedAt: new Date() } as any).where(and(eq(playbooks.id, pb.id), eq(playbooks.userId, userId)));
    cacheDel(playbookCacheKey(userId));
  }
  const summary = {
    improvementId, playbookId: pb.id, sourceRunId: run.id, baseVersion: ver.version, k, trigger: opts.trigger || "manual",
    outcome: adoptedVersion ? "adopted_pending_review" : "no_improvement", adoptedVersion,
    baseline: { score: baseline.score, trace: baseline.trace },
    candidates: candidates.map((c) => ({ edit: c.edit.type, reason: c.edit.reason, score: c.probe.score, helped: c.probe.score > baseline.score })),
    composed: composed ? { score: composed.probe.score, from: composed.from } : null,
    best: best ? { from: best.from, score: best.probe.score, needsRealRun: best.probe.trace.some((t) => t.outcome === "unverified") } : null,
    lessons: candidates.map((c) => ({ edit: c.edit.type, helped: c.probe.score > baseline.score, delta: c.probe.score - baseline.score })),
    editOrderUsed: lessons.order,
  };
  await appendRunEvent(run.id, userId, "harness2.improvement", summary as any);
  return summary;
}

export async function shouldAutoImprovePlaybook(userId: string, playbookId: string) {
  const [latest] = await getDb().select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, playbookId), eq(playbookVersions.userId, userId))).orderBy(desc(playbookVersions.version)).limit(1);
  return !(latest && asObj(latest.metadata).origin === "harness2" && !["published", "archived"].includes(latest.status)); // archived = discarded by improvement_rollback
}
