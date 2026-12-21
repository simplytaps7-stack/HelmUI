import fs from "node:fs/promises";
import path from "node:path";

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

export async function writeStoredFile(storageKey: string, buf: Buffer): Promise<void> {
  const full = resolveStoragePath(storageKey);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buf);
}

export async function readStoredFile(storageKey: string): Promise<Buffer> {
  return fs.readFile(resolveStoragePath(storageKey));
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
    notice: (meta.notice && typeof meta.notice === "object") ? meta.notice : undefined,
    documentType,
    classification,
    detection,
    processing,
    businessClassification,
    metadata: { ...meta, folder },
  };
}
