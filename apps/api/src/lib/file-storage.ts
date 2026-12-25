import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";

const DATA_DIR = process.env.FILES_DATA_DIR?.trim() || path.resolve(process.cwd(), "data", "files");

function safeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "file.bin";
}

export async function ensureFilesDir(): Promise<string> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  return DATA_DIR;
}

export function fileStorageKey(userId: string, fileId: string, name: string): string {
  return path.join(userId, `${fileId}-${safeName(name)}`);
}

export function resolveStoragePath(storageKey: string): string {
  const root = path.resolve(DATA_DIR);
  const full = path.resolve(root, storageKey);
  if (!full.startsWith(root + path.sep) && full !== root) throw new Error("Invalid storage key");
  return full;
}

// At rest: "HELMENC1" + 12-byte IV + 16-byte tag + AES-256-GCM data, bound to its storage key. Files saved before a key was set stay readable.
const MAGIC = Buffer.from("HELMENC1");
const boundTo = (storageKey: string) => Buffer.from(storageKey.replace(/\\/g, "/"));
export const isSealed = (raw: Buffer) => raw.subarray(0, MAGIC.length).equals(MAGIC);
export function sealFile(storageKey: string, buf: Buffer): Buffer {
  if (!env.FILE_ENCRYPTION_KEY) return buf;
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", Buffer.from(env.FILE_ENCRYPTION_KEY, "hex"), iv).setAAD(boundTo(storageKey));
  const body = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
export function openFile(storageKey: string, raw: Buffer): Buffer {
  if (!isSealed(raw)) return raw;
  if (!env.FILE_ENCRYPTION_KEY) throw new Error("This file is encrypted and FILE_ENCRYPTION_KEY is not set");
  try {
    const d = createDecipheriv("aes-256-gcm", Buffer.from(env.FILE_ENCRYPTION_KEY, "hex"), raw.subarray(8, 20)).setAAD(boundTo(storageKey)).setAuthTag(raw.subarray(20, 36));
    return Buffer.concat([d.update(raw.subarray(36)), d.final()]);
  } catch { throw new Error("This file cannot be decrypted: FILE_ENCRYPTION_KEY is not the key it was saved with, or the file was changed"); }
}

export async function writeStoredFile(storageKey: string, buf: Buffer): Promise<void> {
  const full = resolveStoragePath(storageKey);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, sealFile(storageKey, buf));
}

export async function readStoredFile(storageKey: string): Promise<Buffer> {
  return openFile(storageKey, await fs.readFile(resolveStoragePath(storageKey)));
}

export async function deleteStoredFile(storageKey: string): Promise<void> {
  try { await fs.unlink(resolveStoragePath(storageKey)); } catch (e: any) { if (e?.code !== "ENOENT") throw e; }
}

export function toPublicFile(f: any) {
  const meta = (f.metadata ?? {}) as Record<string, unknown>;
  const fields = Array.isArray(meta.fields) ? meta.fields : [];
  const folder = typeof meta.folder === "string" && meta.folder.trim() ? meta.folder.trim() : "Unsorted";
  const processing = (meta.processing && typeof meta.processing === "object") ? meta.processing as Record<string, unknown> : undefined;
  const documentType = typeof meta.documentType === "string" ? meta.documentType : undefined;
  const classification = typeof meta.classification === "string" ? meta.classification : undefined;
  const detection = (meta.detection && typeof meta.detection === "object") ? meta.detection as Record<string, unknown> : undefined;
  const businessClassification = (meta.businessClassification && typeof meta.businessClassification === "object") ? meta.businessClassification as Record<string, unknown> : undefined;
  return {
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    size: f.sizeBytes,
    url: `/v1/files/${encodeURIComponent(f.id)}/content`,
    source: f.source,
    status: f.status,
    createdAt: f.createdAt?.toISOString?.() ?? f.createdAt,
    updatedAt: f.updatedAt?.toISOString?.() ?? f.updatedAt,
    pageCount: typeof meta.pageCount === "number" ? meta.pageCount : undefined,
    fields,
    parentId: typeof meta.parentId === "string" ? meta.parentId : undefined,
    folder,
    documentType,
    classification,
    detection,
    processing,
    businessClassification,
    metadata: { ...meta, folder },
  };
}
