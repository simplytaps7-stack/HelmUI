// RE-M5 retention self-check: generic activity is purged after DATA_RETENTION_DAYS; lead audit entries survive until RE_AUDIT_RETENTION_DAYS.
// Run from apps/api: pnpm exec tsx scripts/check-lead-retention.ts   (uses the dev DATABASE_URL; runs the real purge)
import "dotenv/config";
import assert from "node:assert/strict";
import { inArray } from "drizzle-orm";
import { getDb } from "../src/db/client.js";
import { activityEntries, users } from "../src/db/schema.js";
import { DATA_RETENTION_DAYS, RE_AUDIT_RETENTION_DAYS, purgeExpiredGeneratedData } from "../src/lib/data-retention.js";

const db = getDb(); const day = 86_400_000; const t = Date.now(); const uid = `usr_retention_${t}`;
await db.insert(users).values({ id: uid, email: `retention+${t}@helm.local`, name: "Retention check" } as any);
const row = (id: string, ageDays: number, kind: string) => ({ id, userId: uid, title: id, detail: "", status: "info", taskId: null, actionId: null, metadata: { kind }, createdAt: new Date(t - ageDays * day) });
const ids = { generic: `act_ret_g_${t}`, lead: `act_ret_l_${t}`, leadAncient: `act_ret_a_${t}` };
await db.insert(activityEntries).values([row(ids.generic, DATA_RETENTION_DAYS + 3, "other"), row(ids.lead, DATA_RETENTION_DAYS + 3, "re_lead"), row(ids.leadAncient, RE_AUDIT_RETENTION_DAYS + 3, "re_lead")] as any);
await purgeExpiredGeneratedData();
const left = new Set((await db.select({ id: activityEntries.id }).from(activityEntries).where(inArray(activityEntries.id, Object.values(ids)))).map((r) => r.id));
assert.equal(left.has(ids.generic), false, "generic old activity should be purged");
assert.equal(left.has(ids.lead), true, "lead audit entry inside RE retention should be kept");
assert.equal(left.has(ids.leadAncient), false, "lead audit entry past RE retention should be purged");
await db.delete(users).where(inArray(users.id, [uid]));
console.log(`PASS lead retention: generic purged after ${DATA_RETENTION_DAYS}d, lead audit kept until ${RE_AUDIT_RETENTION_DAYS}d`); process.exit(0);
