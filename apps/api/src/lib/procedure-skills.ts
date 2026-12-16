import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { agentRunCycles, agentRuns, playbookVersions, playbooks, procedureSkillRuns, procedureSkillVersions, procedureSkills, workflowRuns } from "../db/schema.js";
import { newId } from "./ids.js";
import { AppError } from "../middleware/errors.js";
import { enqueueJob } from "./jobs.js";
import { executeAgentTool, listAgentToolManifests } from "../routes/agent-tools.js";

type Json = Record<string, unknown>;
const now = () => new Date();
const asObj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v)) ? v as Json : {};
const asArr = (v: unknown): any[] => Array.isArray(v) ? v : [];
const clamp = (s: string, n: number) => String(s || "").trim().slice(0, n);

function validateSpec(spec: { name?: string; description?: string; steps?: any[]; toolRequirements?: string[] }) {
  const name = clamp(spec.name || "", 240);
  const description = clamp(spec.description || "", 5000);
  const steps = asArr(spec.steps).slice(0, 100).map((s, i) => {
    const kind = clamp(String(s?.kind || "tool"), 40) || "tool";
    const title = clamp(String(s?.title || `Step ${i+1}`), 240);
    const tool = s?.tool ? clamp(String(s.tool), 120) : undefined;
    const inputs = asObj(s?.inputs);
    return { id: clamp(String(s?.id || `step_${i+1}`), 64) || `step_${i+1}`, kind, title, tool, inputs, requiresApproval: !!s?.requiresApproval, notes: clamp(String(s?.notes || ""), 1000) };
  });
  const tools = new Set(listAgentToolManifests().map(t=>String(t.name)));
  const toolRequirements = Array.from(new Set(asArr(spec.toolRequirements).concat(steps.map(s=>s.tool).filter(Boolean)).map(x=>clamp(String(x),120)).filter(Boolean)));
  const issues: {code:string;message:string;stepId?:string}[] = [];
  if (!name) issues.push({code:"name_required", message:"Name is required"});
  if (!description) issues.push({code:"description_required", message:"Description is required"});
  if (steps.length === 0) issues.push({code:"steps_required", message:"At least one step is required"});
  for (const s of steps) {
    if (s.kind === 'tool' && !s.tool) issues.push({code:"tool_required", message:`Tool step missing tool`, stepId:s.id});
    if (s.tool && !tools.has(s.tool)) issues.push({code:"unknown_tool", message:`Unknown tool ${s.tool}`, stepId:s.id});
  }
  const ok = issues.length === 0;
  return { ok, name, description, steps, toolRequirements, issues, validatedAt: now().toISOString(), toolCatalogVersion: "agent-tools-v1" };
}

async function getOwnedSkill(userId:string, id:string) {
  const [row] = await getDb().select().from(procedureSkills).where(and(eq(procedureSkills.id,id), eq(procedureSkills.userId,userId))).limit(1);
  if (!row) throw new AppError({code:"not_found", message:"Procedure skill not found", status:404, retryable:false});
  return row;
}
async function getOwnedVersion(userId:string, skillId:string, version:number) {
  const [row] = await getDb().select().from(procedureSkillVersions).where(and(eq(procedureSkillVersions.skillId,skillId), eq(procedureSkillVersions.userId,userId), eq(procedureSkillVersions.version,version))).limit(1);
  if (!row) throw new AppError({code:"not_found", message:"Procedure skill version not found", status:404, retryable:false});
  return row;
}

export async function listProcedureSkills(userId:string) {
  return await getDb().select().from(procedureSkills).where(eq(procedureSkills.userId,userId)).orderBy(desc(procedureSkills.updatedAt)).limit(200);
}
export async function getProcedureSkillDetail(userId:string, id:string) {
  const skill = await getOwnedSkill(userId,id);
  const versions = await getDb().select().from(procedureSkillVersions).where(and(eq(procedureSkillVersions.skillId,id), eq(procedureSkillVersions.userId,userId))).orderBy(desc(procedureSkillVersions.version)).limit(100);
  const runs = await getDb().select().from(procedureSkillRuns).where(and(eq(procedureSkillRuns.skillId,id), eq(procedureSkillRuns.userId,userId))).orderBy(desc(procedureSkillRuns.createdAt)).limit(100);
  return { skill, versions, runs };
}

export async function createProcedureSkillDraft(userId:string, body: {name:string; description:string; instructions?:string; inputs?:any[]; prerequisites?:string[]; toolRequirements?:string[]; steps?:any[]; sourceType?:string; sourceId?:string; provenance?:Json}) {
  const spec = validateSpec({ name: body.name, description: body.description, steps: body.steps || [], toolRequirements: body.toolRequirements || [] });
  const id = newId('psk'); const vid = newId('pskv'); const createdAt = now();
  await getDb().insert(procedureSkills).values({ id, userId, name: spec.name || clamp(body.name,240), description: spec.description || clamp(body.description,5000), status:'draft', activeVersion:null, latestVersion:1, sourceType: clamp(body.sourceType||'manual',32), sourceId: body.sourceId?clamp(body.sourceId,64):null, provenance: body.provenance||{}, metadata:{}, createdAt, updatedAt:createdAt } as any);
  await getDb().insert(procedureSkillVersions).values({ id: vid, skillId:id, userId, version:1, status:'draft', description: spec.description || clamp(body.description,5000), instructions: clamp(body.instructions||'',20000), inputs: asArr(body.inputs).slice(0,100), prerequisites: asArr(body.prerequisites).map((x:any)=>clamp(String(x),240)).filter(Boolean).slice(0,100), toolRequirements: spec.toolRequirements, steps: spec.steps, validationReport: spec, testReport:null, provenance: body.provenance||{}, approvedByUserId:null, approvedAt:null, publishedAt:null, createdAt } as any);
  return await getProcedureSkillDetail(userId,id);
}

export async function createProcedureSkillVersion(userId:string, skillId:string, body: {description?:string; instructions?:string; inputs?:any[]; prerequisites?:string[]; toolRequirements?:string[]; steps?:any[]; provenance?:Json}) {
  const skill = await getOwnedSkill(userId,skillId);
  const spec = validateSpec({ name: skill.name, description: body.description || skill.description, steps: body.steps || [], toolRequirements: body.toolRequirements || [] });
  // version number taken at insert time; retry if a concurrent writer (e.g. Harness 2 job) took it first
  let row: any; let version = 0;
  for (let attempt = 0; ; attempt++) {
    const [mx] = await getDb().select({ v: sql<number>`max(${procedureSkillVersions.version})` }).from(procedureSkillVersions).where(eq(procedureSkillVersions.skillId, skillId));
    version = Number(mx?.v || 0) + 1;
    try {
  [row] = await getDb().insert(procedureSkillVersions).values({ id:newId('pskv'), skillId, userId, version, status:'draft', description: spec.description, instructions: clamp(body.instructions||'',20000), inputs: asArr(body.inputs).slice(0,100), prerequisites: asArr(body.prerequisites).map((x:any)=>clamp(String(x),240)).filter(Boolean).slice(0,100), toolRequirements: spec.toolRequirements, steps: spec.steps, validationReport: spec, testReport:null, provenance: body.provenance || skill.provenance || {}, approvedByUserId:null, approvedAt:null, publishedAt:null, createdAt: now() } as any).returning();
      break;
    } catch (e: any) { if ((e?.code ?? e?.cause?.code) !== "23505" || attempt >= 2) throw e; }
  }
  await getDb().update(procedureSkills).set({ latestVersion: sql`greatest(${procedureSkills.latestVersion}, ${version})`, updatedAt: now(), description: spec.description } as any).where(and(eq(procedureSkills.id,skillId), eq(procedureSkills.userId,userId)));
  return row;
}

export async function validateProcedureSkillVersion(userId:string, skillId:string, version:number) {
  const ver = await getOwnedVersion(userId,skillId,version);
  const spec = validateSpec({ name: (await getOwnedSkill(userId,skillId)).name, description: ver.description, steps: asArr(ver.steps), toolRequirements: asArr(ver.toolRequirements).map(String) });
  const [row] = await getDb().update(procedureSkillVersions).set({ validationReport: spec as any, status: spec.ok ? 'validated' : 'draft' } as any).where(and(eq(procedureSkillVersions.id,ver.id), eq(procedureSkillVersions.userId,userId))).returning();
  await getDb().update(procedureSkills).set({ updatedAt: now() } as any).where(eq(procedureSkills.id, skillId));
  return row;
}

export async function controlledTestProcedureSkillVersion(userId:string, skillId:string, version:number) {
  const ver = await getOwnedVersion(userId,skillId,version);
  const validation = ver.validationReport as any;
  const spec = validation?.ok ? validation : validateSpec({ name: (await getOwnedSkill(userId,skillId)).name, description: ver.description, steps: asArr(ver.steps), toolRequirements: asArr(ver.toolRequirements).map(String) });
  if (!spec.ok) throw new AppError({code:"validation_failed", message:"Skill draft must pass validation before controlled test", status:409, retryable:false, details:{issues:spec.issues}});
  // controlled test: dry-run only (no side effects). Verify tools exist and inputs are objects.
  const checks = asArr(spec.steps).map((s:any)=>({ stepId:s.id, tool:s.tool||null, ok: s.kind!=='tool' || (!!s.tool && listAgentToolManifests().some(t=>t.name===s.tool)), note: s.kind==='tool' ? 'dry-run: tool resolved; not executed' : 'non-tool step' }));
  const ok = checks.every(c=>c.ok);
  const report = { ok, mode:'controlled_dry_run', checks, testedAt: now().toISOString(), note: 'No side-effecting tools executed during controlled test.' };
  const [row] = await getDb().update(procedureSkillVersions).set({ validationReport: spec as any, testReport: report as any, status: ok ? 'tested' : 'draft' } as any).where(and(eq(procedureSkillVersions.id,ver.id), eq(procedureSkillVersions.userId,userId))).returning();
  await getDb().update(procedureSkills).set({ updatedAt: now() } as any).where(eq(procedureSkills.id, skillId));
  return row;
}

export async function approveProcedureSkillVersion(userId:string, skillId:string, version:number) {
  const ver = await getOwnedVersion(userId,skillId,version);
  const validation = ver.validationReport as any;
  const test = ver.testReport as any;
  if (!validation?.ok) throw new AppError({code:"validation_required", message:"Validate skill before approval", status:409, retryable:false});
  if (!test?.ok) throw new AppError({code:"test_required", message:"Run controlled test before approval", status:409, retryable:false});
  const [row] = await getDb().update(procedureSkillVersions).set({ status:'approved', approvedByUserId:userId, approvedAt: now() } as any).where(and(eq(procedureSkillVersions.id,ver.id), eq(procedureSkillVersions.userId,userId))).returning();
  await getDb().update(procedureSkills).set({ status:'approved', updatedAt: now() } as any).where(and(eq(procedureSkills.id,skillId), eq(procedureSkills.userId,userId)));
  return row;
}

export async function publishProcedureSkillVersion(userId:string, skillId:string, version:number) {
  const ver = await getOwnedVersion(userId,skillId,version);
  if (ver.status !== 'approved') throw new AppError({code:"approval_required", message:"Only approved skill versions can be published", status:409, retryable:false});
  const [row] = await getDb().update(procedureSkillVersions).set({ status:'published', publishedAt: now() } as any).where(and(eq(procedureSkillVersions.id,ver.id), eq(procedureSkillVersions.userId,userId))).returning();
  await getDb().update(procedureSkills).set({ status:'published', activeVersion: version, latestVersion: Math.max(version, (await getOwnedSkill(userId,skillId)).latestVersion||version), updatedAt: now() } as any).where(and(eq(procedureSkills.id,skillId), eq(procedureSkills.userId,userId)));
  return row;
}

export async function rollbackProcedureSkill(userId:string, skillId:string, version:number) {
  const ver = await getOwnedVersion(userId,skillId,version);
  if (!['approved','published','deprecated'].includes(ver.status)) throw new AppError({code:"invalid_state", message:"Only approved/published versions can be rolled back to", status:409, retryable:false});
  await getDb().update(procedureSkills).set({ activeVersion: version, status:'published', updatedAt: now() } as any).where(and(eq(procedureSkills.id,skillId), eq(procedureSkills.userId,userId)));
  return await getProcedureSkillDetail(userId,skillId);
}

export async function setProcedureSkillStatus(userId:string, skillId:string, status:'active'|'disabled'|'deprecated') {
  const skill = await getOwnedSkill(userId,skillId);
  if (status === 'active' && !skill.activeVersion) throw new AppError({code:"invalid_state", message:"Publish/rollback to a version before activating", status:409, retryable:false});
  const mapped = status === 'active' ? 'published' : status;
  const [row] = await getDb().update(procedureSkills).set({ status: mapped, updatedAt: now() } as any).where(and(eq(procedureSkills.id,skillId), eq(procedureSkills.userId,userId))).returning();
  return row;
}

export async function recordProcedureSkillRun(userId:string, skillId:string, body:{status:'succeeded'|'failed'; skillVersion?:number|null; sourceRunId?:string|null; note?:string|null; error?:string|null; metadata?:Json}) {
  await getOwnedSkill(userId,skillId);
  const row = { id:newId('pskr'), skillId, skillVersion: body.skillVersion ?? null, userId, sourceRunId: body.sourceRunId ?? null, status: body.status, note: body.note ?? null, error: body.error ?? null, metadata: body.metadata ?? {}, createdAt: now() };
  await getDb().insert(procedureSkillRuns).values(row as any);
  const skill = await getOwnedSkill(userId,skillId);
  await getDb().update(procedureSkills).set({ successCount: (skill.successCount||0) + (body.status==='succeeded'?1:0), failureCount: (skill.failureCount||0) + (body.status==='failed'?1:0), lastUsedAt: now(), updatedAt: now() } as any).where(eq(procedureSkills.id, skillId));
  // Harness 2 loop: a failed run queues a practice-mode improvement (result is a draft awaiting human review).
  if (body.status === 'failed') await enqueueJob({ userId, kind: 'harness2.improve', payload: { skillId, version: body.skillVersion ?? null }, idempotencyKey: `harness2:${skillId}:${row.id}`, maxAttempts: 2 });
  return row;
}

export async function draftProcedureSkillFromRun(userId:string, body:{ runType:'agent'|'workflow'; runId:string; name?:string }) {
  if (body.runType === 'agent') {
    const [run] = await getDb().select().from(agentRuns).where(and(eq(agentRuns.id, body.runId), eq(agentRuns.userId, userId))).limit(1);
    if (!run) throw new AppError({code:'not_found', message:'Agent run not found', status:404, retryable:false});
    const cycles = await getDb().select().from(agentRunCycles).where(and(eq(agentRunCycles.runId, run.id), eq(agentRunCycles.userId,userId))).orderBy(desc(agentRunCycles.cycleNo));
    const steps = cycles.reverse().filter(c=>c.selectedTool).map((c, i)=>({ id:`step_${i+1}`, kind:'tool', title:`Use ${c.selectedTool}`, tool:c.selectedTool, inputs: asObj(c.toolInput), requiresApproval:false, notes:`Observed from agent run ${run.id} cycle ${c.cycleNo}` }));
    return await createProcedureSkillDraft(userId, {
      name: body.name || `Skill from agent run ${run.id.slice(-6)}`,
      description: `Drafted from successful agent run objective: ${clamp(run.objective, 300)}`,
      instructions: `Reuse only after review. Source objective: ${run.objective}`,
      toolRequirements: Array.from(new Set(steps.map(s=>s.tool).filter(Boolean))) as string[],
      steps,
      sourceType:'agent_run',
      sourceId: run.id,
      provenance: { runType:'agent', runId: run.id, objective: run.objective, status: run.status, cycleCount: cycles.length, generatedAt: now().toISOString() },
    });
  }
  const [run] = await getDb().select().from(workflowRuns).where(and(eq(workflowRuns.id, body.runId), eq(workflowRuns.userId, userId))).limit(1);
  if (!run) throw new AppError({code:'not_found', message:'Workflow run not found', status:404, retryable:false});
  const states = asArr(run.stepStates);
  const steps = states.map((s:any, i:number)=>({ id: clamp(String(s.id||`step_${i+1}`),64), kind: String(s.kind||'workflow_step'), title: clamp(String(s.title||s.id||`Step ${i+1}`),240), tool: s.tool || undefined, inputs: asObj(s.input), requiresApproval: String(s.kind)==='approval', notes:`Observed from workflow run ${run.id}` }));
  return await createProcedureSkillDraft(userId, {
    name: body.name || `Skill from workflow ${run.id.slice(-6)}`,
    description: `Drafted from workflow run ${run.id} (${run.status})`,
    instructions: `Reuse only after review. Validate tool requirements and approvals before publish.`,
    toolRequirements: Array.from(new Set(steps.map(s=>s.tool).filter(Boolean))) as string[],
    steps,
    sourceType:'workflow_run',
    sourceId: run.id,
    provenance: { runType:'workflow', runId: run.id, playbookId: run.playbookId, playbookVersion: run.playbookVersion, status: run.status, stepCount: steps.length, generatedAt: now().toISOString() },
  });
}
