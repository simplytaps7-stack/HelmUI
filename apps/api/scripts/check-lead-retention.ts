// Retention self-check: the daily purge removes old notifications, keeps audit entries until RE_AUDIT_RETENTION_DAYS, and never removes uploaded files, and clears idle guest demo accounts.
// Run from apps/api: pnpm exec tsx scripts/check-lead-retention.ts   (uses the dev DATABASE_URL; runs the real purge)
import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "../src/db/client.js";
import { activityEntries, files, notifications, sessions, users } from "../src/db/schema.js";
import { DATA_RETENTION_DAYS, RE_AUDIT_RETENTION_DAYS, purgeExpiredGeneratedData } from "../src/lib/data-retention.js";

const db = getDb(); const day = 86_400_000; const t = Date.now(); const uid = `usr_retention_${t}`;
const dir = process.env.FILES_DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "helm-retention-"));
const old = new Date(t - (DATA_RETENTION_DAYS + 3) * day), ancient = new Date(t - (RE_AUDIT_RETENTION_DAYS + 3) * day);
await db.insert(users).values({ id: uid, email: `retention+${t}@helm.local`, name: "Retention check" } as any);
const row = (id: string, createdAt: Date) => ({ id, userId: uid, title: id, detail: "", status: "info", taskId: null, actionId: null, metadata: { kind: "tax" }, createdAt });
const ids = { recent: `act_ret_g_${t}`, ancient: `act_ret_a_${t}` };
await db.insert(activityEntries).values([row(ids.recent, old), row(ids.ancient, ancient)] as any);
await db.insert(notifications).values({ id: `ntf_ret_${t}`, userId: uid, title: "old", createdAt: old } as any);
await db.insert(files).values({ id: `fil_ret_${t}`, userId: uid, name: "evidence.txt", mimeType: "text/plain", sizeBytes: 1, storageKey: `ret/${t}`, createdAt: ancient } as any);
const blob = path.join(dir, "evidence.txt"); await fs.writeFile(blob, "x"); await fs.utimes(blob, ancient, ancient);
// Guest demo accounts: idle one goes, one with a recent sign-in stays, however old the account is.
const guests = { idle: `usr_guest_i${t}`, active: `usr_guest_a${t}` };
await db.insert(users).values(Object.values(guests).map((id) => ({ id, email: `${id}@helm.demo`, name: "Guest", createdAt: ancient })) as any);
await db.insert(sessions).values([[guests.idle, -31], [guests.active, -29]].map(([userId, days]) => ({ id: `s_${userId}`, tokenHash: `h_${userId}`, userId, expiresAt: new Date(t + Number(days) * day) })) as any);

await purgeExpiredGeneratedData();
const left = new Set((await db.select({ id: activityEntries.id }).from(activityEntries).where(inArray(activityEntries.id, Object.values(ids)))).map((r) => r.id));
assert.equal(left.has(ids.recent), true, "audit entry inside the audit period should be kept");
assert.equal(left.has(ids.ancient), false, "audit entry past the audit period should be purged");
assert.equal((await db.select().from(notifications).where(eq(notifications.userId, uid))).length, 0, "old notification should be purged");
assert.equal((await db.select().from(files).where(eq(files.userId, uid))).length, 1, "uploaded file record must never be purged");
await fs.access(blob); // uploaded file content must never be purged
assert.deepEqual((await db.select({ id: users.id }).from(users).where(inArray(users.id, Object.values(guests)))).map((r) => r.id), [guests.active], "only the idle guest is removed");
await db.delete(users).where(inArray(users.id, [uid, guests.active])); await fs.rm(dir, { recursive: true });
console.log(`PASS retention: notifications purged after ${DATA_RETENTION_DAYS}d, audit kept ${RE_AUDIT_RETENTION_DAYS}d, uploaded files kept, idle guests removed`); process.exit(0);
