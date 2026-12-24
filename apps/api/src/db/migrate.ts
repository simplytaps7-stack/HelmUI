import "dotenv/config";
import { readMigrationFiles } from "drizzle-orm/migrator";
import pg from "pg";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.warn("DATABASE_URL not set; skipping migrations");
    return;
  }
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const applied = await applyMissing(pool, readMigrationFiles({ migrationsFolder: path.resolve(__dirname, "migrations") }));
    console.log(applied.length ? `migrations applied: ${applied.join(", ")}` : "migrations applied (nothing new)");
  } finally {
    await pool.end();
  }
}

// Drizzle's own migrate() only runs files dated after the newest recorded one. When one local database is shared by
// branches whose migrations interleave (e.g. Real Estate and Tax), it silently skips older files of this branch.
// So run every file of this branch whose timestamp is not recorded yet, in order, each in its own transaction,
// and record it exactly as drizzle does (same table, hash and created_at), so drizzle-kit stays compatible.
async function applyMissing(pool: pg.Pool, files: ReturnType<typeof readMigrationFiles>, log = true): Promise<number[]> {
  const c = await pool.connect();
  try {
    await c.query('CREATE SCHEMA IF NOT EXISTS "drizzle"');
    await c.query('CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)');
    const done = new Set((await c.query('SELECT created_at FROM "drizzle"."__drizzle_migrations"')).rows.map((r) => Number(r.created_at)));
    const ran: number[] = [];
    for (const m of files) {
      if (done.has(m.folderMillis)) continue;
      if (log && done.size) console.log(`[migrate] applying ${m.folderMillis} (not recorded on this database yet)`);
      await c.query("BEGIN");
      try {
        for (const stmt of m.sql) if (stmt.trim()) await c.query(stmt);
        await c.query('INSERT INTO "drizzle"."__drizzle_migrations" (hash, created_at) VALUES ($1, $2)', [m.hash, m.folderMillis]);
        await c.query("COMMIT");
      } catch (e) { await c.query("ROLLBACK"); throw e; }
      ran.push(m.folderMillis);
    }
    return ran;
  } finally { c.release(); }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
