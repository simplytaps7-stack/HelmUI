// Exact page text for PDFs, Word files and text files. Scans come back as empty pages (OCR is handled by the ingest job).
import path from "node:path";
import { createRequire } from "node:module";
import { inflateRawSync } from "node:zlib";
import type { PageText } from "./legal-text.js";

export type PageExtraction = { pages: PageText[]; method: "digital" | "docx" | "text"; warnings: string[] };
const MAX_PAGES = 5000;

async function pdfPages(buf: Buffer): Promise<PageText[]> {
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const root = path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
  const task = pdfjs.getDocument({ data: new Uint8Array(buf), disableFontFace: true, isEvalSupported: false, useSystemFonts: false, verbosity: 0, cMapUrl: `${root}/cmaps/`, cMapPacked: true, standardFontDataUrl: `${root}/standard_fonts/` });
  try {
    const doc = await task.promise;
    if (doc.numPages > MAX_PAGES) throw Object.assign(new Error(`This file has ${doc.numPages} pages; the limit is ${MAX_PAGES}. Split it and upload the parts.`), { retryable: false });
    const pages: PageText[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n); const content = await page.getTextContent(); let text = "", lastY: number | null = null, lastH = 10;
      for (const it of content.items as any[]) {
        if (typeof it.str !== "string") continue;
        const y = it.transform?.[5] ?? 0;
        if (it.str && lastY !== null && Math.abs(lastY - y) > lastH * 1.9 && !text.endsWith("\n\n")) text = `${text.trimEnd()}\n\n`; // paragraph gap
        text += it.str + (it.hasEOL ? "\n" : "");
        if (it.str.trim()) { lastY = y; lastH = it.height || lastH; }
      }
      pages.push({ page: n, text: clean(text) }); page.cleanup();
    }
    return pages;
  } catch (e: any) {
    if (e?.name === "PasswordException") throw Object.assign(new Error("This PDF is password protected. Remove the password and upload it again."), { retryable: false });
    if (e?.name === "InvalidPDFException") throw Object.assign(new Error("This PDF is damaged and could not be read."), { retryable: false });
    throw e;
  } finally { await task.destroy(); }
}
const clean = (t: string) => t.replace(/\u0000/g, "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim(); // NUL is not valid in Postgres text

function zipEntry(buf: Buffer, name: string): Buffer | null {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); if (eocd < 0) return null;
  let p = buf.readUInt32LE(eocd + 16); const count = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < count && p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50; i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    if (buf.toString("utf8", p + 46, p + 46 + nl) === name) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28); const data = buf.subarray(start, start + size);
      return method === 0 ? data : inflateRawSync(data, { maxOutputLength: 100 * 1024 * 1024 });
    }
    p += 46 + nl + el + cl;
  }
  return null;
}
const unxml = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
function docxPages(buf: Buffer): PageText[] {
  const xml = zipEntry(buf, "word/document.xml")?.toString("utf8");
  if (!xml) throw Object.assign(new Error("This Word file could not be read. Save it again as .docx or PDF."), { retryable: false });
  const text = unxml(xml.replace(/<w:(?:instrText|delText)\b[^>]*>[\s\S]*?<\/w:(?:instrText|delText)>/g, "").replace(/<w:lastRenderedPageBreak\/>|<w:br\s+w:type="page"\s*\/>/g, "\f").replace(/<w:tab\/>/g, " ").replace(/<w:br\/>/g, "\n").replace(/<\/w:p>/g, "\n\n"));
  return text.split("\f").map(clean).filter((t, i, all) => t || all.length === 1).map((t, i) => ({ page: i + 1, text: t }));
}
function textPages(raw: string): PageText[] {
  const parts: string[] = [];
  for (const block of raw.replace(/\r\n?/g, "\n").split("\f")) {
    let cur = "";
    for (const line of block.split("\n")) { if (cur.length + line.length > 3500 && cur) { parts.push(cur); cur = ""; } cur += `${line}\n`; }
    parts.push(cur);
  }
  return parts.map(clean).filter((t, i, all) => t || all.length === 1).map((t, i) => ({ page: i + 1, text: t }));
}

export async function extractPages(buf: Buffer, name: string, mime: string): Promise<PageExtraction> {
  if (buf.subarray(0, 1024).includes("%PDF-")) {
    const pages = await pdfPages(buf);
    const empty = pages.filter((p) => p.text.length < 3).map((p) => p.page);
    return { pages, method: "digital", warnings: empty.length ? [`No readable text on page${empty.length > 1 ? "s" : ""} ${empty.slice(0, 40).join(", ")}${empty.length > 40 ? "…" : ""} (scanned?)`] : [] };
  }
  if (/\.docx$/i.test(name) || mime.includes("wordprocessingml")) return { pages: docxPages(buf), method: "docx", warnings: ["Word files have no fixed pages: page numbers follow the page breaks saved in the file."] };
  if (/^text\//.test(mime) || /\.(txt|md|csv)$/i.test(name)) return { pages: textPages(buf.toString("utf8")), method: "text", warnings: ["Text files have no pages: numbers refer to parts of the file."] };
  if (/^image\//.test(mime)) return { pages: [{ page: 1, text: "" }], method: "digital", warnings: ["This is an image: its text needs OCR."] };
  throw Object.assign(new Error("This file type cannot be read. Upload a PDF, a Word .docx or a text file."), { retryable: false });
}
