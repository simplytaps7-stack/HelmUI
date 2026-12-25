// Encrypts files that were saved before FILE_ENCRYPTION_KEY was set. Safe to run again. Stop the API and take a backup first.
// Run from apps/api: pnpm exec tsx scripts/encrypt-files.ts
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../src/config/env.js";
import { ensureFilesDir, isSealed, openFile, sealFile } from "../src/lib/file-storage.js";

if (!env.FILE_ENCRYPTION_KEY) { console.error("Set FILE_ENCRYPTION_KEY first."); process.exit(1); }
const root = await ensureFilesDir(); let done = 0, already = 0;
for (const e of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
  if (!e.isFile() || e.name.endsWith(".sealing")) continue;
  const full = path.join(e.parentPath, e.name), key = path.relative(root, full), raw = await fs.readFile(full);
  if (isSealed(raw)) { already++; continue; }
  const sealed = sealFile(key, raw);
  if (!openFile(key, sealed).equals(raw)) throw new Error(`Check failed for ${key}`);
  await fs.writeFile(`${full}.sealing`, sealed); await fs.rename(`${full}.sealing`, full); done++; // the original is replaced only by a complete copy
}
console.log(`Encrypted ${done} file(s); ${already} already encrypted.`); process.exit(0);
