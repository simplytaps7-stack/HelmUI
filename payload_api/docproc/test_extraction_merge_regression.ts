import assert from "node:assert/strict";
import fs from "node:fs";
import { extractDigitalPdfToMarkdown, isUsableDigitalPageText, mergePdfOcrExtraction } from "../../apps/api/src/lib/document-extract.ts";
import { classifyBusinessDocumentText } from "../../apps/api/src/lib/business-document-classifier.ts";

const smallPath = process.env.SCANNED_PDF_FIXTURE_PATH || String.raw`C:\Users\Tapas\AppData\Local\Temp\kilo\scanned_invoice_small.pdf`;
const small = fs.existsSync(smallPath) ? fs.readFileSync(smallPath) : null;

function mkDigitalPdf(text: string) {
  const safe = text.replace(/[()\\]/g, " ");
  const stream = `BT /F1 12 Tf 20 100 Td (${safe}) Tj ET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream,"utf8")} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];
  let pdf = "%PDF-1.4\n"; const offs=[0];
  for (const o of objects){ offs.push(Buffer.byteLength(pdf,"utf8")); pdf+=o; }
  const xref = Buffer.byteLength(pdf,"utf8");
  pdf += `xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for (let i=1;i<offs.length;i++) pdf += `${String(offs[i]).padStart(10,"0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf,"utf8");
}

async function main(){
let pass=0; const t=async(name,fn)=>{ await fn(); pass++; console.log(`PASS ${name}`); };

await t("image-only scanned fixture rejects binary/control digital text", async () => {
  if (!small) { console.log(`SKIP scanned fixture case (missing SCANNED_PDF_FIXTURE_PATH)`); return; }
  const digital = extractDigitalPdfToMarkdown("file_scan", small);
  assert.equal(digital.pageCount, 1);
  assert.equal(digital.pages[0].text, "");
  assert.equal(isUsableDigitalPageText(digital.pages[0].text), false);
  assert.ok(digital.warnings.includes("page_1_digital_text_rejected_binary_or_control") || digital.warnings.includes("some_pages_empty_or_non_text"));
  assert.ok(!digital.markdown.includes("\u0000"));
});

await t("valid digital PDF extraction remains usable", async () => {
  const dig = extractDigitalPdfToMarkdown("file_dig", mkDigitalPdf("INVOICE INV-1 Total Amount Due 100 Payment Terms Net 30 Seller A Buyer B"));
  assert.equal(dig.extractor, "slice2-pdf-text-v1");
  assert.ok(isUsableDigitalPageText(dig.pages[0].text));
  assert.ok(dig.markdown.includes("INVOICE INV-1"));
});

await t("scanned PDF merge selects OCR text and keeps provenance/hash", async () => {
  if (!small) { console.log(`SKIP scanned fixture case (missing SCANNED_PDF_FIXTURE_PATH)`); return; }
  const digital = extractDigitalPdfToMarkdown("file_scan", small);
  const merged = mergePdfOcrExtraction({
    fileId: "file_scan", digitalPages: digital.pages, totalPagesHint: 1, requestedRange: { mode: "all" },
    result: { contractVersion: "helm-ocr-v1", ocrSubmissionId: "sub1", remoteJobId: "job1", status: "succeeded", ocrResultHash: "hash123", model: { name: "PaddleOCR-VL", version: "v1", pipelineVersion: "p1", runtime: "local" }, pages: [{ pageNo: 1, sourceRef: "file:file_scan#page=1", text: "TAX INVOICE\nInvoice Number: INV-2026-0091\nTotal Amount Due: 1050.00 AED", markdown: "TAX INVOICE\n\nInvoice Number: INV-2026-0091\n\nTotal Amount Due: 1050.00 AED", blocks: [] }], warnings: [] },
    submissionId: "sub1", remoteJobId: "job1",
  });
  assert.equal(merged.extractor, "slice3-paddleocr-vl-pdf-v1");
  assert.ok(merged.markdown.includes("INV-2026-0091"));
  assert.ok(merged.markdown.includes("1050.00 AED"));
  assert.equal(Buffer.from(merged.markdown, "utf8").includes(Buffer.from([0])), false);
  assert.equal(merged.ocr?.resultHash, "hash123");
  assert.ok(merged.warnings.includes("page_1_ocr_preferred_over_invalid_digital"));
});

await t("mixed PDF merges digital and OCR pages in order", async () => {
  if (!small) { console.log(`SKIP scanned fixture case (missing SCANNED_PDF_FIXTURE_PATH)`); return; }
  const garbage = extractDigitalPdfToMarkdown("file_scan", small).pages[0];
  const mixed = mergePdfOcrExtraction({
    fileId: "file_mix",
    digitalPages: [
      { pageNumber: 1, sourceRef: "file:file_mix#page=1", text: "Invoice Number INV-MIX-1 Total Amount Due 100 AED", charCount: 48 },
      { pageNumber: 2, sourceRef: "file:file_mix#page=2", text: garbage.text, charCount: garbage.charCount },
    ],
    totalPagesHint: 2,
    requestedRange: { mode: "pages", pages: [2] },
    result: { contractVersion: "helm-ocr-v1", ocrSubmissionId: "sub2", remoteJobId: "job2", status: "succeeded", ocrResultHash: "hash2", model: { name: "PaddleOCR-VL", version: "v1", pipelineVersion: "p1", runtime: "local" }, pages: [{ pageNo: 2, sourceRef: "file:file_mix#page=2", text: "Bank Statement Account 123 Closing Balance 900", markdown: "Bank Statement Account 123 Closing Balance 900", blocks: [] }], warnings: [] },
  });
  assert.equal(mixed.extractor, "slice3-paddleocr-vl-pdf-mixed-v1");
  assert.ok(mixed.markdown.indexOf("INV-MIX-1") < mixed.markdown.indexOf("Bank Statement"));
  assert.ok(mixed.markdown.includes("## Page 1"));
  assert.ok(mixed.markdown.includes("## Page 2"));
  assert.ok(mixed.warnings.includes("page_2_ocr_preferred_over_invalid_digital"));
});

await t("image-only PDF with no readable OCR output fails closed (no invented text)", async () => {
  if (!small) { console.log(`SKIP scanned fixture case (missing SCANNED_PDF_FIXTURE_PATH)`); return; }
  const digital = extractDigitalPdfToMarkdown("file_scan", small);
  const noText = mergePdfOcrExtraction({
    fileId: "file_none", digitalPages: digital.pages, totalPagesHint: 1, requestedRange: { mode: "all" },
    result: { contractVersion: "helm-ocr-v1", ocrSubmissionId: "sub3", status: "succeeded", ocrResultHash: "hash3", model: { name: "PaddleOCR-VL" }, pages: [{ pageNo: 1, sourceRef: "file:file_none#page=1", text: "", markdown: "", blocks: [], warnings:["ocr_no_text_detected"] }], warnings: [] },
  });
  assert.ok(noText.markdown.includes("_(No extractable text on this page.)_"));
  assert.ok(!noText.markdown.includes("TAX INVOICE"));
  assert.ok(noText.warnings.includes("page_1_no_text") || noText.warnings.includes("ocr_no_text_page_1"));
});

await t("semantic classification receives clean merged markdown", async () => {
  if (!small) { console.log(`SKIP scanned fixture case (missing SCANNED_PDF_FIXTURE_PATH)`); return; }
  const digital = extractDigitalPdfToMarkdown("file_scan", small);
  const merged = mergePdfOcrExtraction({
    fileId: "file_scan", digitalPages: digital.pages, totalPagesHint: 1, requestedRange: { mode: "all" },
    result: { contractVersion: "helm-ocr-v1", ocrSubmissionId: "sub1", remoteJobId: "job1", status: "succeeded", ocrResultHash: "hash123", model: { name: "PaddleOCR-VL", version: "v1", pipelineVersion: "p1", runtime: "local" }, pages: [{ pageNo: 1, sourceRef: "file:file_scan#page=1", text: "TAX INVOICE\nInvoice Number: INV-2026-0091\nTotal Amount Due: 1050.00 AED", markdown: "TAX INVOICE\n\nInvoice Number: INV-2026-0091\n\nTotal Amount Due: 1050.00 AED", blocks: [] }], warnings: [] },
  });
  const cls = await classifyBusinessDocumentText(merged.markdown);
  assert.equal(cls.label, "invoice");
});

console.log(`\n${pass} PASS`);
}
main().catch(e=>{ console.error(e); process.exit(1); });
