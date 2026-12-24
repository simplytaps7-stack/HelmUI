// The 7-day cleanup must never touch case files. Run: cd apps/api && FILES_DATA_DIR=/tmp/ret DATABASE_URL=... npx tsx ../../payload_api/legal/test_retention.ts (use a scratch database: it runs the real purge)
import assert from "node:assert/strict"; import fs from "node:fs/promises"; import path from "node:path";
import { eq, sql } from "../../apps/api/node_modules/drizzle-orm/index.js";
import { getDb } from "../../apps/api/src/db/client.js"; import { createDevSession } from "../../apps/api/src/db/bootstrap.js";
import { activityEntries, files, legalDocuments, legalMatters } from "../../apps/api/src/db/schema.js";
import { newId } from "../../apps/api/src/lib/ids.js"; import { purgeExpiredGeneratedData } from "../../apps/api/src/lib/data-retention.js";
if (!process.env.FILES_DATA_DIR) throw new Error("Set FILES_DATA_DIR to a scratch folder");
(async () => {
const db = getDb(); const { user } = await createDevSession({ email: `ret-${Date.now()}@example.com` }); const old = new Date(Date.now() - 30 * 864e5);
const add = async (name: string) => { const id = newId("file"); const storageKey = path.join(user.id, `${id}-${name}`); const full = path.join(process.env.FILES_DATA_DIR!, storageKey); await fs.mkdir(path.dirname(full), { recursive: true }); await fs.writeFile(full, name); await fs.utimes(full, old, old); await db.insert(files).values({ id, userId: user.id, name, storageKey, createdAt: old }); return { id, full }; };
const kept = await add("case.pdf"), gone = await add("temp.pdf"); const dir = path.dirname(kept.full); await fs.utimes(dir, old, old);
const matterId = newId("mat"); await db.insert(legalMatters).values({ id: matterId, userId: user.id, title: "Retention" }); await db.insert(legalDocuments).values({ id: newId("ldoc"), userId: user.id, matterId, fileId: kept.id, createdAt: old });
const act = async (metadata: any) => { const id = newId("act"); await db.insert(activityEntries).values({ id, userId: user.id, title: "t", metadata, createdAt: old }); return id; };
const legalAct = await act({ area: "legal" }), plainAct = await act({});
const out: any = await purgeExpiredGeneratedData(); assert(!Object.values(out.deleted).includes(-1), JSON.stringify(out.deleted));
const has = async (t: any, id: string) => (await db.select().from(t).where(eq(t.id, id))).length === 1; const onDisk = (f: string) => fs.access(f).then(() => true, () => false);
assert(await has(files, kept.id) && await onDisk(kept.full), "case file must survive"); assert(!(await has(files, gone.id)) && !(await onDisk(gone.full)), "unused old upload is still cleaned");
assert.equal(await db.$count(legalDocuments, eq(legalDocuments.matterId, matterId)), 1); assert(await has(activityEntries, legalAct)); assert(!(await has(activityEntries, plainAct)));
console.log("retention: case files, documents and audit kept; other old data cleaned"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
