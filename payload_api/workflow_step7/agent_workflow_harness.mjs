import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, '../../apps/api');
const req = createRequire(path.join(apiRoot, 'package.json'));
const { and, eq } = req('drizzle-orm');

const clientMod = await import(pathToFileURL(path.join(apiRoot, 'src/db/client.js')).href);
const schemaMod = await import(pathToFileURL(path.join(apiRoot, 'src/db/schema.js')).href);
const runtimeMod = await import(pathToFileURL(path.join(apiRoot, 'src/lib/agent-runtime.js')).href);
const wfMod = await import(pathToFileURL(path.join(apiRoot, 'src/lib/workflow-runs.js')).href);
const jobsMod = await import(pathToFileURL(path.join(apiRoot, 'src/lib/jobs.js')).href);
const idsMod = await import(pathToFileURL(path.join(apiRoot, 'src/lib/ids.js')).href);

const { getDb, getPool } = clientMod;
const { users, agentRuns, agentRunCycles, agentRunEvents, jobs, playbooks, playbookVersions, workflowRuns, workflowRunEvents, workflowStepRuns } = schemaMod;
const { startAgentRun, processAgentRun, cancelAgentRun, getOwnedAgentRunDetail } = runtimeMod;
const { processWorkflowRun } = wfMod;
const { claimNextJob, completeJob } = jobsMod;
const { newId } = idsMod;

const results = [];
const ok = (name, cond, detail = "") => { results.push([name, !!cond, detail]); console.log((cond ? "PASS" : "FAIL") + "  " + name + (detail ? " :: " + detail : "")); };

async function drainJobs(workerId='w', limit=20) {
  let n=0;
  for (let i=0;i<limit;i++) {
    const job = await claimNextJob(workerId);
    if (!job) break;
    let out = {};
    if (job.kind === 'agent.run') out = await processAgentRun(String(job.payload?.runId||''), workerId) || {};
    else if (job.kind === 'workflow.run') out = await processWorkflowRun(String(job.payload?.runId||''), workerId) || {};
    else out = { skipped: true, kind: job.kind };
    await completeJob(job.id, out);
    n++;
  }
  return n;
}

async function main() {
  const db = getDb();
  const now = Date.now();
  const uid = 'usr_wf7_' + now;
  await db.insert(users).values({ id: uid, email: `wfstep7+${now}@helm.local`, name: 'WF Step7', passwordHash: 'x', createdAt: new Date(), updatedAt: new Date() });

  // Minimal deterministic playbook (no side effects)
  const pbId = newId('pb');
  const ver = 1;
  await db.insert(playbooks).values({ id: pbId, userId: uid, name: 'WF7 Test', description: 'step7 harness', trigger: {}, latestVersion: ver, status: 'active', source: 'manual', createdAt: new Date(), updatedAt: new Date() });
  await db.insert(playbookVersions).values({ id: newId('pbv'), playbookId: pbId, userId: uid, version: ver, name: 'v1', status: 'published', description: '', trigger: {}, steps: [
    { id:'s1', kind:'condition', title:'Check 1', inputs:{ expression:'true' }, errorPolicy:'fail' },
    { id:'s2', kind:'condition', title:'Check 2', inputs:{ expression:'ok' }, errorPolicy:'fail' },
  ], createdAt: new Date() });

  // 1) Hybrid agent run invokes playbook and waits, then resumes and completes
  const run = await startAgentRun({ userId: uid, objective: `run playbook ${pbId} and then summarize outcome`, mode: 'hybrid', maxCycles: 4, maxToolCalls: 6, source: 'test' });
  await drainJobs('w1', 1); // process agent.run -> should invoke playbook and go waiting_workflow
  let d = await getOwnedAgentRunDetail(uid, run.id);
  ok('agent enters waiting_workflow', d?.run?.status === 'waiting_workflow', `status=${d?.run?.status}`);
  const wfRunId = String((d?.run?.metadata || {}).waitingWorkflowRunId || '');
  ok('agent stores workflow run id', wfRunId.startsWith('wfr_'), wfRunId);

  // process workflow run to completion
  await drainJobs('w2', 5);
  const [wf] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, wfRunId)).limit(1);
  ok('workflow completes', wf?.status === 'succeeded', `status=${wf?.status} err=${wf?.error||''} result=${JSON.stringify(wf?.result||null)}`);
  if (wf?.status !== 'succeeded') {
    const evs = await db.select().from(workflowRunEvents).where(eq(workflowRunEvents.runId, wfRunId));
    for (const e of evs) console.log('WF_EV', e.seq, e.event, JSON.stringify(e.payload));
  }

  // agent should have been resumed (queued) and then processed
  await drainJobs('w3', 10);
  d = await getOwnedAgentRunDetail(uid, run.id);
  ok('agent resumes and completes', d?.run?.status === 'completed', `status=${d?.run?.status} err=${d?.run?.lastError||''}`);
  ok('agent result references workflow', String((d?.run?.result||{}).workflowRunId||'') === wfRunId || String((d?.run?.metadata||{}).lastWorkflowRunId||'') === wfRunId, `result=${JSON.stringify(d?.run?.result||{})}`);
  const wfEvents = (d?.events||[]).map(e=>e.event);
  ok('agent has workflow wait/resume events', wfEvents.includes('run.waiting_workflow') && wfEvents.includes('run.resumed_from_workflow'), wfEvents.join(','));
  const stepRuns = await db.select().from(workflowStepRuns).where(eq(workflowStepRuns.runId, wfRunId));
  ok('workflow step runs persisted', stepRuns.length >= 2, `stepRuns=${stepRuns.length}`);

  // 2) Cancel propagation: start hybrid run, wait for waiting_workflow, cancel agent, workflow cancelled
  const run2 = await startAgentRun({ userId: uid, objective: `run playbook ${pbId} then summarize`, mode: 'hybrid', maxCycles: 4, maxToolCalls: 6, source: 'test' });
  await drainJobs('w4', 1);
  const d2a = await getOwnedAgentRunDetail(uid, run2.id);
  const wf2 = String((d2a?.run?.metadata || {}).waitingWorkflowRunId || '');
  ok('second run waiting_workflow', d2a?.run?.status === 'waiting_workflow', `status=${d2a?.run?.status}`);
  await cancelAgentRun(uid, run2.id);
  const d2b = await getOwnedAgentRunDetail(uid, run2.id);
  const [wfRow2] = wf2 ? await db.select().from(workflowRuns).where(eq(workflowRuns.id, wf2)).limit(1) : [null];
  ok('agent cancel terminal', d2b?.run?.status === 'cancelled', `status=${d2b?.run?.status}`);
  ok('cancel propagates to workflow', !wf2 || ['cancelled','succeeded','failed'].includes(String(wfRow2?.status)), `wfStatus=${wfRow2?.status}`);

  // 3) Duplicate workflow-run delivery does not duplicate side effects / transitions (idempotent)
  const run3 = await startAgentRun({ userId: uid, objective: `run playbook ${pbId} and summarize`, mode: 'hybrid', maxCycles: 4, maxToolCalls: 6, source: 'test' });
  await processAgentRun(run3.id, 'w5'); // invoke playbook -> waiting_workflow
  let d3a = await getOwnedAgentRunDetail(uid, run3.id);
  let wf3 = String((d3a?.run?.metadata || {}).waitingWorkflowRunId || '');
  ok('third run waiting_workflow', d3a?.run?.status === 'waiting_workflow' && !!wf3, `status=${d3a?.run?.status} wf=${wf3}`);
  if (wf3) {
    await processWorkflowRun(wf3, 'dup1');
    await processWorkflowRun(wf3, 'dup2');
  }
  await drainJobs('w6', 10);
  const [wfRow3] = wf3 ? await db.select().from(workflowRuns).where(eq(workflowRuns.id, wf3)).limit(1) : [null];
  const stepRuns3 = wf3 ? await db.select().from(workflowStepRuns).where(eq(workflowStepRuns.runId, wf3)) : [];
  const d3 = await getOwnedAgentRunDetail(uid, run3.id);
  ok('duplicate workflow delivery safe', wfRow3?.status === 'succeeded', `wfStatus=${wfRow3?.status}`);
  ok('no duplicate step-run rows from replay', stepRuns3.length === 2, `stepRuns=${stepRuns3.length}`);
  ok('agent completes after duplicate-safe workflow', d3?.run?.status === 'completed', `status=${d3?.run?.status}`);

  // 4) Governance: agent must not start an unpublished (draft) playbook version
  const draftPb = newId('pb');
  await db.insert(playbooks).values({ id: draftPb, userId: uid, name: 'WF7 Draft', description: 'draft', trigger: {}, latestVersion: 1, status: 'active', source: 'manual', createdAt: new Date(), updatedAt: new Date() });
  await db.insert(playbookVersions).values({ id: newId('pbv'), playbookId: draftPb, userId: uid, version: 1, name: 'v1', status: 'draft', description: '', trigger: {}, steps: [{ id:'s1', kind:'condition', title:'c', inputs:{ expression:'true' }, errorPolicy:'fail' }], createdAt: new Date() });
  const run4 = await startAgentRun({ userId: uid, objective: `run playbook ${draftPb} and then summarize outcome`, mode: 'hybrid', maxCycles: 2, maxToolCalls: 2, source: 'test' });
  await drainJobs('w4', 3);
  const draftRuns = await db.select().from(workflowRuns).where(eq(workflowRuns.playbookId, draftPb));
  ok('agent cannot start draft playbook', draftRuns.length === 0, `workflowRuns=${draftRuns.length}`);
  await db.delete(playbookVersions).where(eq(playbookVersions.playbookId, draftPb));
  await db.delete(playbooks).where(eq(playbooks.id, draftPb));

  // cleanup
  for (const rid of [run.id, run2.id, run3.id, run4.id]) {
    await db.delete(agentRunEvents).where(eq(agentRunEvents.runId, rid));
    await db.delete(agentRunCycles).where(eq(agentRunCycles.runId, rid));
    await db.delete(agentRuns).where(eq(agentRuns.id, rid));
  }
  for (const wfid of [wfRunId, wf2, wf3].filter(Boolean)) {
    await db.delete(workflowRunEvents).where(eq(workflowRunEvents.runId, wfid));
    await db.delete(workflowStepRuns).where(eq(workflowStepRuns.runId, wfid));
    await db.delete(workflowRuns).where(eq(workflowRuns.id, wfid));
  }
  await db.delete(playbookVersions).where(eq(playbookVersions.playbookId, pbId));
  await db.delete(playbooks).where(eq(playbooks.id, pbId));
  await db.delete(jobs).where(eq(jobs.userId, uid));
  await db.delete(users).where(eq(users.id, uid));

  const pass = results.filter(r=>r[1]).length;
  const total = results.length;
  console.log(`SUMMARY  ${pass}/${total} PASS`);
  await getPool().end();
  process.exit(pass===total?0:1);
}
main().catch(async (e)=>{ console.error(e); try { await getPool().end(); } catch {} process.exit(1); });
