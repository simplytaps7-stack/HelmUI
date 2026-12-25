// A person's own data: download everything (ZIP) and delete the account. Also clears guest demo accounts nobody uses.
import type { Writable } from "node:stream";
import { once } from "node:events";
import fs from "node:fs/promises";
import { crc32 } from "node:zlib";
import { and, eq, exists, getTableColumns, is, like, lt, not, or } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { getDb } from "../db/client.js";
import * as schema from "../db/schema.js";
import { AppError } from "../middleware/errors.js";
import { readStoredFile, resolveStoragePath } from "./file-storage.js";

const { feedback, files, sessions, taxFirmMembers, users } = schema;
const SECRET_COLUMN = /token|secret|hash|password|p256dh|^auth$|nonce|verifier/i;

/** Every row owned by the user, found through the foreign keys to users, without tokens and hashes. */
async function ownRows(userId: string) {
  const out: Record<string, unknown[]> = {};
  for (const table of Object.values(schema)) {
    if (!is(table, PgTable)) continue;
    const { name, foreignKeys } = getTableConfig(table);
    const owner = name === "users" ? [users.id] : foreignKeys.map((k) => k.reference()).filter((r) => r.foreignTable === users).map((r) => r.columns[0]);
    if (!owner.length || name === "sessions") continue;
    const cols = Object.fromEntries(Object.entries(getTableColumns(table)).filter(([, c]) => !SECRET_COLUMN.test(c.name)));
    const rows = await getDb().select(cols as any).from(table as any).where(or(...owner.map((c) => eq(c, userId))));
    if (rows.length) out[name] = rows;
  }
  return out;
}

/** Plain (stored) ZIP written entry by entry, so only one file is in memory at a time. shortcut: no ZIP64, enough up to 4 GB. */
export async function writeZip(out: Writable, entries: AsyncIterable<{ name: string; data: Buffer }>) {
  const central: Buffer[] = []; let offset = 0;
  const put = async (b: Buffer) => { offset += b.length; if (!out.write(b)) await once(out, "drain"); };
  for await (const { name, data } of entries) {
    const file = Buffer.from(name), at = offset, h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(0x21, 8); // version, UTF-8 names, date 1980-01-01
    h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(data.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(file.length, 22);
    await put(Buffer.concat([Buffer.from("PK\x03\x04"), h, file])); await put(data);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10);
    central.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\0"), h, tail, file]));
  }
  const start = offset, dir = Buffer.concat(central), end = Buffer.alloc(18);
  end.writeUInt16LE(central.length, 4); end.writeUInt16LE(central.length, 6); end.writeUInt32LE(dir.length, 8); end.writeUInt32LE(start, 12);
  await put(Buffer.concat([dir, Buffer.from("PK\x05\x06"), end]));
}

export async function* exportEntries(userId: string) {
  const rows = await ownRows(userId), missing: string[] = [];
  for (const f of await getDb().select().from(files).where(eq(files.userId, userId))) {
    try { yield { name: `files/${f.id}-${f.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_")}`, data: await readStoredFile(f.storageKey) }; }
    catch (e: any) { missing.push(`${f.name}: ${e?.code === "ENOENT" ? "not on the server any more" : e?.message}`); }
  }
  yield { name: "data.json", data: Buffer.from(JSON.stringify({ exportedAt: new Date().toISOString(), filesNotIncluded: missing, data: rows }, null, 2)) };
}

export async function deleteAccount(userId: string) {
  if (/^usr_(demo_|local_dev$)/.test(userId)) throw new AppError({ code: "shared_account", message: "This is a shared demo account and cannot be deleted", status: 409, retryable: false });
  const [member] = await getDb().select({ email: taxFirmMembers.email }).from(taxFirmMembers).where(eq(taxFirmMembers.ownerUserId, userId)).limit(1);
  if (member) throw new AppError({ code: "firm_has_members", message: "Remove the members of your firm first. They would lose its cases.", status: 409, retryable: false });
  await getDb().transaction(async (tx) => {
    await tx.delete(feedback).where(eq(feedback.userId, userId)); // holds name and email, and would otherwise only be unlinked
    await tx.delete(users).where(eq(users.id, userId)); // everything else goes with it (foreign keys)
  });
  await fs.rm(resolveStoragePath(userId), { recursive: true, force: true });
}

/** Guest demo workspaces: removed 30 days after their last sign-in has expired (a sign-in lasts 30 days). */
export async function purgeIdleGuests(now = new Date()) {
  const cutoff = new Date(now.getTime() - 30 * 86_400_000), db = getDb();
  const idle = await db.select({ id: users.id }).from(users).where(and(like(users.id, "usr\\_guest\\_%"), lt(users.createdAt, cutoff),
    not(exists(db.select().from(sessions).where(and(eq(sessions.userId, users.id), not(lt(sessions.expiresAt, cutoff))))))));
  for (const g of idle) await deleteAccount(g.id);
  return idle.length;
}
