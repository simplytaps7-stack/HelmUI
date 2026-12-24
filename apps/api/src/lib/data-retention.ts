import fs from "node:fs/promises";
import path from "node:path";
import { and, lt, inArray, not, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { logger } from "./logger.js";
import {
  actionAudits, actions, activityEntries, agentRunCycles, agentRunEvents, agentRuns, agentToolRuns,
  browserSessionEvents, browserSessions, calendarEventsCache, chatRunEvents, chatRuns, choiceSelections,
  computerSessions, fileDerivatives, files, ideas, jobs, mailDrafts, mailMessages, messageAttachments, notifications,
  oauthStates, playbookVersions, playbooks, procedureSkillRuns, procedureSkillVersions, procedureSkills,
  legalDocuments, legalSources, skillScans, taskEvents, tasks, threadMessages, threads, workflowRecordings,
  workflowRunEvents, workflowRuns, workflowStepRuns,
} from "../db/schema.js";

const DAY_MS = 24 * 60 * 60 * 1000;
export const DATA_RETENTION_DAYS = Math.max(1, Number(process.env.DATA_RETENTION_DAYS || 7));
// Lead audit trail (sends, blocks, stage changes, pause) and lead send receipts outlive generic data: Autonomy policy v2 requires full audit.
export const RE_AUDIT_RETENTION_DAYS = Math.max(DATA_RETENTION_DAYS, Number(process.env.RE_AUDIT_RETENTION_DAYS || 365));
const LEAD_AUDIT_KEEP: Record<string, () => SQL> = {
  activity_entries: () => sql`coalesce(${activityEntries.metadata}->>'kind', '') like 're_lead%'`,
  actions: () => sql`${actions.id} like 'action_lead_%'`,
  action_audits: () => sql`${actionAudits.actionId} like 'action_lead_%'`,
};
// Case documents, library sources and the legal audit trail are the lawyer's records: never purged by age.
const inLegalUse = (fileId: any) => sql`(exists (select 1 from ${legalDocuments} ld where ld.file_id = ${fileId}) or exists (select 1 from ${legalSources} ls where ls.file_id = ${fileId}))`;
const NEVER_PURGE: Record<string, () => SQL> = {
  activity_entries: () => sql`coalesce(${activityEntries.metadata}->>'area', '') = 'legal'`,
  files: () => inLegalUse(files.id),
  file_derivatives: () => inLegalUse(fileDerivatives.fileId),
};
export const DATA_PURGE_ON_STARTUP = process.env.DATA_PURGE_ON_STARTUP !== "false";
export const DATA_PURGE_INTERVAL_MS = Math.max(60_000, Number(process.env.DATA_PURGE_INTERVAL_MS || DAY_MS));

type TableLike = any;

// Generated/runtime data only. Schema + auth/users/preferences/connections are preserved.
const RETENTION_TABLES: Array<{ name: string; table: TableLike; col: any }> = [
  { name: "agent_run_events", table: agentRunEvents, col: agentRunEvents.createdAt },
  { name: "agent_run_cycles", table: agentRunCycles, col: agentRunCycles.createdAt },
  { name: "agent_runs", table: agentRuns, col: agentRuns.createdAt },
  { name: "workflow_run_events", table: workflowRunEvents, col: workflowRunEvents.createdAt },
  { name: "workflow_step_runs", table: workflowStepRuns, col: workflowStepRuns.createdAt },
  { name: "workflow_runs", table: workflowRuns, col: workflowRuns.createdAt },
  { name: "workflow_recordings", table: workflowRecordings, col: workflowRecordings.createdAt },
  { name: "chat_run_events", table: chatRunEvents, col: chatRunEvents.createdAt },
  { name: "chat_runs", table: chatRuns, col: chatRuns.createdAt },
  { name: "message_attachments", table: messageAttachments, col: messageAttachments.createdAt },
  { name: "choice_selections", table: choiceSelections, col: choiceSelections.createdAt },
  { name: "thread_messages", table: threadMessages, col: threadMessages.createdAt },
  { name: "threads", table: threads, col: threads.createdAt },
  { name: "action_audits", table: actionAudits, col: actionAudits.createdAt },
  { name: "actions", table: actions, col: actions.createdAt },
  { name: "agent_tool_runs", table: agentToolRuns, col: agentToolRuns.createdAt },
  { name: "activity_entries", table: activityEntries, col: activityEntries.createdAt },
  { name: "task_events", table: taskEvents, col: taskEvents.createdAt },
  { name: "tasks", table: tasks, col: tasks.createdAt },
  { name: "ideas", table: ideas, col: ideas.createdAt },
  { name: "mail_messages", table: mailMessages, col: mailMessages.createdAt },
  { name: "mail_drafts", table: mailDrafts, col: mailDrafts.createdAt },
  { name: "calendar_events_cache", table: calendarEventsCache, col: calendarEventsCache.createdAt },
  { name: "file_derivatives", table: fileDerivatives, col: fileDerivatives.createdAt },
  { name: "files", table: files, col: files.createdAt },
  { name: "browser_session_events", table: browserSessionEvents, col: browserSessionEvents.createdAt },
  { name: "browser_sessions", table: browserSessions, col: browserSessions.createdAt },
  { name: "computer_sessions", table: computerSessions, col: computerSessions.createdAt },
  { name: "notifications", table: notifications, col: notifications.createdAt },
  { name: "jobs", table: jobs, col: jobs.createdAt },
  { name: "oauth_states", table: oauthStates, col: oauthStates.createdAt },
  { name: "procedure_skill_runs", table: procedureSkillRuns, col: procedureSkillRuns.createdAt },
  { name: "skill_scans", table: skillScans, col: skillScans.createdAt },
];

async function purgeDirOlderThan(dir: string, cutoffMs: number, keep?: { root: string; keys: Set<string> }): Promise<{ scanned: number; deleted: number; skipped: number }> {
  let scanned = 0, deleted = 0, skipped = 0;
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      scanned++;
      try {
        const st = await fs.stat(full);
        if (keep && st.isDirectory()) { const r = await purgeDirOlderThan(full, cutoffMs, keep); deleted += r.deleted; skipped += r.skipped; continue; } // a user folder's age says nothing about the files in it
        if (keep?.keys.has(path.relative(keep.root, full))) { skipped++; continue; }
        if (st.mtimeMs >= cutoffMs) { skipped++; continue; }
        await fs.rm(full, { recursive: true, force: true });
        deleted++;
      } catch {
        skipped++;
      }
    }
  } catch (e: any) {
    if (e?.code !== "ENOENT") throw e;
  }
  return { scanned, deleted, skipped };
}

export async function purgeExpiredGeneratedData(now = new Date()): Promise<Record<string, unknown>> {
  const cutoff = new Date(now.getTime() - DATA_RETENTION_DAYS * DAY_MS);
  const db = getDb();
  const deleted: Record<string, number> = {};
  for (const t of RETENTION_TABLES) {
    try {
      const keep = LEAD_AUDIT_KEEP[t.name];
      const leadCutoff = new Date(now.getTime() - RE_AUDIT_RETENTION_DAYS * DAY_MS);
      const never = NEVER_PURGE[t.name]?.();
      const where = and(lt(t.col, cutoff), keep ? or(not(keep()), lt(t.col, leadCutoff)) : undefined, never ? not(never) : undefined);
      const rows = await db.delete(t.table).where(where).returning({ id: (t.table as any).id });
      deleted[t.name] = rows.length;
    } catch (err: any) {
      deleted[t.name] = -1;
      logger.warn({ err, table: t.name }, "data retention delete failed");
    }
  }

  // Local generated/cache dirs (safe: runtime data only)
  const dataDirs = [
    path.resolve(process.cwd(), ".data"),
    process.env.FILES_DATA_DIR?.trim() || path.resolve(process.cwd(), "data", "files"),
  ];
  const fsDeleted: Record<string, unknown> = {};
  for (const [i, dir] of dataDirs.entries()) {
    try {
      // Files that still have a database row stay on disk. If the rows cannot be read, nothing is deleted.
      const keep = i === 1 ? { root: dir, keys: new Set([...await db.select({ k: files.storageKey }).from(files), ...await db.select({ k: fileDerivatives.storageKey }).from(fileDerivatives)].map((r) => r.k || "")) } : undefined;
      fsDeleted[dir] = await purgeDirOlderThan(dir, cutoff.getTime(), keep);
    } catch (err: any) {
      fsDeleted[dir] = { error: err?.message || String(err) };
      logger.warn({ err, dir }, "data retention fs purge failed");
    }
  }

  const summary = { ok: true, retentionDays: DATA_RETENTION_DAYS, cutoff: cutoff.toISOString(), deleted, fsDeleted };
  logger.info({ retentionDays: DATA_RETENTION_DAYS, cutoff: cutoff.toISOString() }, "data retention purge completed");
  return summary;
}
