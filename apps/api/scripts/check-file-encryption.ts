// Self-check for file encryption. Run from apps/api: pnpm exec tsx scripts/check-file-encryption.ts
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

process.env.FILE_ENCRYPTION_KEY = "ab".repeat(32);
const dir = process.env.FILES_DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "helm-enc-"));
const { env } = await import("../src/config/env.js");
const { readStoredFile, writeStoredFile } = await import("../src/lib/file-storage.js");
const text = Buffer.from("PAN ABCDE1234F"), at = (k: string) => path.join(dir, k);
await writeStoredFile("u1/a.txt", text);
const raw = await fs.readFile(at("u1/a.txt"));
assert.ok(!raw.includes("ABCDE1234F")); assert.ok((await readStoredFile("u1/a.txt")).equals(text));
await fs.writeFile(at("u1/old.txt"), text); assert.ok((await readStoredFile("u1/old.txt")).equals(text), "older plain files stay readable");
await writeStoredFile("u1/empty", Buffer.alloc(0)); assert.equal((await readStoredFile("u1/empty")).length, 0);
await fs.writeFile(at("u1/moved.txt"), raw); await assert.rejects(readStoredFile("u1/moved.txt"), /cannot be decrypted/);
raw[raw.length - 1] ^= 1; await fs.writeFile(at("u1/a.txt"), raw); await assert.rejects(readStoredFile("u1/a.txt"), /cannot be decrypted/);
env.FILE_ENCRYPTION_KEY = "cd".repeat(32); await assert.rejects(readStoredFile("u1/empty"), /cannot be decrypted/);
env.FILE_ENCRYPTION_KEY = undefined; await assert.rejects(readStoredFile("u1/empty"), /not set/);
await fs.rm(dir, { recursive: true }); console.log("PASS file encryption: unreadable on disk, restored on read, old files readable, changed/moved/wrong-key files refused"); process.exit(0);
