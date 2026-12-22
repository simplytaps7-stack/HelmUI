// Auto-runner: run a playbook's latest PUBLISHED version every N minutes, with no chat and no model calls.
// Governance still applies inside the run (destructive steps pause for approval).
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { playbookVersions, playbooks } from "../db/schema.js";
import { cacheDel, playbookCacheKey } from "./playbook-cache.js";
import { getOwnedPlaybook, startWorkflowRun } from "./workflow-runs.js";

const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v)) ? v as Record<string, unknown> : {};

export async function setPlaybookSchedule(userId: string, playbookId: string, everyMinutes: number | null) {
  const pb = await getOwnedPlaybook(userId, playbookId);
  const meta = asObj(pb.metadata);
  const schedule = everyMinutes ? { everyMinutes, nextRunAt: new Date().toISOString(), lastRunAt: asObj(meta.schedule).lastRunAt ?? null } : null;
  const [row] = await getDb().update(playbooks).set({ metadata: { ...meta, schedule }, updatedAt: new Date() } as any).where(and(eq(playbooks.id, pb.id), eq(playbooks.userId, userId))).returning();
  cacheDel(playbookCacheKey(userId));
  return asObj(row?.metadata).schedule ?? null;
}

export async function runDueSchedules(now = new Date()) {
  const db = getDb();
  const rows = (await db.select().from(playbooks).where(sql`${playbooks.metadata} ? 'schedule'`)).filter((p) => Number(asObj(asObj(p.metadata).schedule).everyMinutes) > 0);
  let started = 0;
  for (const pb of rows) {
    const sch = asObj(asObj(pb.metadata).schedule);
    const every = Number(sch.everyMinutes);
    if (sch.nextRunAt && new Date(String(sch.nextRunAt)) > now) continue;
    const [pub] = await db.select().from(playbookVersions).where(and(eq(playbookVersions.playbookId, pb.id), eq(playbookVersions.userId, pb.userId), eq(playbookVersions.status, "published"))).orderBy(desc(playbookVersions.version)).limit(1);
    const slot = Math.floor(now.getTime() / (every * 60_000));
    let lastRunId: string | null = null; let skip: string | null = null;
    if (!pub) skip = "no_published_version";
    else { const out = await startWorkflowRun({ userId: pb.userId, playbookId: pb.id, version: pub.version, input: {}, idempotencyKey: `schedule:${pb.id}:${slot}`, trigger: "schedule" }); lastRunId = out.run.id; if (out.created) started++; }
    const next = { ...sch, nextRunAt: new Date(now.getTime() + every * 60_000).toISOString(), lastRunAt: now.toISOString(), lastRunId, lastSkipReason: skip };
    await db.update(playbooks).set({ metadata: { ...asObj(pb.metadata), schedule: next } } as any).where(eq(playbooks.id, pb.id));
  }
  return { checked: rows.length, started };
}
