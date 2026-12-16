import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { files, findings } from "../db/schema.js";
import { newId } from "./ids.js";
import { ensureFilesDir, fileStorageKey, toPublicFile, writeStoredFile } from "./file-storage.js";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const para = (s: string) => esc(s).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");

export type DocInput = { title: string; sections?: { heading: string; body: string }[]; findingIds?: string[]; sources?: { label: string; ref?: string }[]; note?: string };

/** Builds a printable HTML document (working paper, report, summary) and stores it in Files. */
export async function buildDocument(userId: string, d: DocInput) {
  const fnd = d.findingIds?.length ? await getDb().select().from(findings).where(and(eq(findings.userId, userId), inArray(findings.id, d.findingIds))) : [];
  const evidenceSources = fnd.flatMap((f) => (f.evidence || []).map((e: any) => ({ label: `${e.file ?? e.fileId ?? "record"}${e.row ? ` row ${e.row}` : ""}`, ref: String(e.fileId ?? "") })));
  const sources = [...(d.sources || []), ...evidenceSources].filter((s, i, a) => a.findIndex((x) => x.label === s.label) === i).slice(0, 300);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>
body{font:14px/1.6 Arial,sans-serif;max-width:800px;margin:40px auto;color:#222}h1{font-size:22px}h2{font-size:16px;margin-top:28px}
table{border-collapse:collapse;width:100%;font-size:12px}td,th{border:1px solid #ccc;padding:6px;text-align:left;vertical-align:top}.muted{color:#777;font-size:11px}
</style></head><body><h1>${esc(d.title)}</h1><div class="muted">Prepared ${esc(new Date().toISOString().slice(0, 10))} with AI assistance. Review before relying on it.</div>
${(d.sections || []).map((s) => `<h2>${esc(s.heading)}</h2>${para(s.body)}`).join("")}
${fnd.length ? `<h2>Findings</h2><table><tr><th>Severity</th><th>Finding</th><th>Status</th><th>Detail</th></tr>${fnd.map((f) => `<tr><td>${esc(f.severity)}</td><td>${esc(f.title)}</td><td>${esc(f.status)}</td><td>${esc(f.detail)}</td></tr>`).join("")}</table>` : ""}
${sources.length ? `<h2>Sources</h2><ol>${sources.map((s) => `<li>${esc(s.label)}${s.ref ? ` <span class="muted">(${esc(s.ref)})</span>` : ""}</li>`).join("")}</ol>` : ""}
${d.note ? `<p class="muted">${esc(d.note)}</p>` : ""}</body></html>`;
  const id = newId("file");
  const name = `${d.title.replace(/[^\w .-]+/g, "").trim().slice(0, 80) || "Document"}.html`;
  const storageKey = fileStorageKey(userId, id, name);
  await ensureFilesDir();
  const buf = Buffer.from(html, "utf8");
  await writeStoredFile(storageKey, buf);
  const now = new Date();
  const [row] = await getDb().insert(files).values({ id, userId, name, mimeType: "text/html", sizeBytes: buf.length, storageKey, source: "document_builder", status: "ready", metadata: { folder: "Documents", findingIds: d.findingIds || [], sourceCount: sources.length }, createdAt: now, updatedAt: now }).returning();
  return { file: toPublicFile(row), findings: fnd.length, sources: sources.length };
}
