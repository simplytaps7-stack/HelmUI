// TN-0 / G2 check: 7-day purge keeps live memory and tax cases, still drops old generic rows and expired memory.
// Run (DEV DB ONLY: it runs the real purge on every user): cd apps/api && DATABASE_URL=... npx tsx scripts/tax-retention-check.ts
import { eq, inArray } from "drizzle-orm";
import { getDb } from "../src/db/client.js";
import { activityEntries, taxNotices, users } from "../src/db/schema.js";
import { purgeExpiredGeneratedData } from "../src/lib/data-retention.js";

const db = getDb(), old = new Date(Date.now() - 30 * 864e5), tag = `ret${Date.now()}`;
const [u] = await db.select().from(users).limit(1);
if (!u) throw new Error("need one user in the DB (run the tn0 smoke first)");
const row = (id: string, metadata: any) => ({ id: `${tag}_${id}`, userId: u.id, title: id, detail: "", status: "info", actionId: null, taskId: null, metadata, createdAt: old } as any);
await db.insert(activityEntries).values([
  row("mem_live", { kind: "memory", key: "k1", value: "v", ttlAt: new Date(Date.now() + 864e5).toISOString() }),
  row("mem_nottl", { kind: "memory", key: "k2", value: "v" }),
  row("mem_expired", { kind: "memory", key: "k3", value: "v", ttlAt: new Date(Date.now() - 864e5).toISOString() }),
  row("generic", { kind: "other" }),
]);
await db.insert(taxNotices).values({ id: `${tag}_n`, userId: u.id, ref: `${tag}`, client: "c", dept: "Income Tax", section: "142(1)", title: "t", din: "", period: "", received: "", deadline: "2026-01-01", priority: "Normal", status: "Investigation", assignedCA: "x", data: { chat: [{ at: old.toISOString(), who: "CA", name: "x", text: "old task" }], approval: { by: "x", at: old.toISOString() } }, createdAt: old, updatedAt: old } as any);
await purgeExpiredGeneratedData();
const left = new Set((await db.select({ id: activityEntries.id }).from(activityEntries).where(inArray(activityEntries.id, ["mem_live", "mem_nottl", "mem_expired", "generic"].map((x) => `${tag}_${x}`)))).map((r) => r.id.slice(tag.length + 1)));
const kept = await db.select().from(taxNotices).where(eq(taxNotices.id, `${tag}_n`)); const notice = kept.length;
const checks: [string, boolean][] = [
  ["live memory kept", left.has("mem_live")], ["memory without ttl kept", left.has("mem_nottl")],
  ["expired memory purged", !left.has("mem_expired")], ["old generic activity purged", !left.has("generic")], ["old tax notice kept", notice === 1], ["old case chat + approval kept", (kept[0]?.data as any)?.chat?.length === 1 && !!(kept[0]?.data as any)?.approval],
];
for (const [n, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"}  ${n}`);
await db.delete(activityEntries).where(inArray(activityEntries.id, [...left].map((x) => `${tag}_${x}`)));
await db.delete(taxNotices).where(eq(taxNotices.id, `${tag}_n`));
console.log(`${checks.filter((c) => c[1]).length}/${checks.length} PASS`); process.exit(checks.every((c) => c[1]) ? 0 : 1);
