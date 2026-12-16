import { detectDocument } from "../../apps/api/src/lib/document-detection.ts";
import { isSupportedForMarkdownFoundation } from "../../apps/api/src/lib/document-processing.ts";
import { classifyBusinessDocumentText } from "../../apps/api/src/lib/business-document-classifier.ts";

function pdfBuf(text, opts={}) {
  const parts = ["%PDF-1.4\n"];
  if (opts.encrypted) parts.push("1 0 obj\n<< /Encrypt << /Filter /Standard >> >>\nendobj\n");
  parts.push("2 0 obj\n<< /Type /Catalog /Pages 3 0 R >>\nendobj\n");
  parts.push("3 0 obj\n<< /Type /Pages /Kids [4 0 R] /Count 1 >>\nendobj\n");
  parts.push("4 0 obj\n<< /Type /Page /Parent 3 0 R /MediaBox [0 0 300 144] /Contents 5 0 R /Resources << /Font << /F1 6 0 R >> ");
  if (opts.image) parts.push("/XObject << /Im0 7 0 R >> ");
  parts.push(">> >>\nendobj\n");
  const stream = `BT /F1 12 Tf 20 100 Td (${text}) Tj ET`;
  parts.push(`5 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`);
  parts.push("6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
  if (opts.image) parts.push("7 0 obj\n<< /Type /XObject /Subtype /Image /Width 1 /Height 1 >>\nstream\nx\nendstream\nendobj\n");
  parts.push("%%EOF");
  return Buffer.from(parts.join(""), "latin1");
}
function scannedPdfBuf() {
  return Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n4 0 obj\n<< /Type /XObject /Subtype /Image /Width 10 /Height 10 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 20 >>\nstream\n01234567890123456789\nendstream\nendobj\n5 0 obj\n<< /Length 20 >>\nstream\nq 100 0 0 100 0 0 cm\nendstream\nendobj\n%%EOF","latin1");
}
const cases = [
  ["digital_pdf", "a.pdf", "application/pdf", pdfBuf("Invoice INV-1 Total 100")],
  ["mixed_pdf", "a.pdf", "application/pdf", pdfBuf("Invoice INV-1 Total 100", {image:true})],
  ["encrypted_pdf_detected_as_digital", "a.pdf", "application/pdf", pdfBuf("Invoice INV-1 Total 100", {encrypted:true})],
  ["scanned_pdf", "scan.pdf", "application/pdf", scannedPdfBuf()],
  ["image_png", "a.png", "image/png", Buffer.from([0x89,0x50,0x4e,0x47,0,0,0,0,0,0])],
  ["txt", "a.txt", "text/plain", Buffer.from("Invoice INV-1 total amount due 100", "utf8")],
  ["md", "a.md", "text/markdown", Buffer.from("# Invoice\nTotal amount due 100","utf8")],
  ["json", "a.json", "application/json", Buffer.from("{\"document\":\"invoice\",\"total\":100}","utf8")],
  ["docx", "a.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Buffer.concat([Buffer.from([0x50,0x4b,0x03,0x04]), Buffer.from("word/document.xml")])],
  ["xlsx", "a.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", Buffer.concat([Buffer.from([0x50,0x4b,0x03,0x04]), Buffer.from("xl/workbook.xml")])],
  ["unsupported_bin", "a.bin", "application/octet-stream", Buffer.from([1,2,3,4,5])],
];
for (const [name, filename, mime, buf] of cases) {
  const det = detectDocument({name: filename, mimeType: mime, buffer: buf});
  const supported = isSupportedForMarkdownFoundation(det);
  console.log(JSON.stringify({case:name, fileType:det.documentType, wf2Technical:det.classification, confidence:det.confidence, markdownExtractionSupported:supported}));
}
const r = await classifyBusinessDocumentText("TAX INVOICE Invoice Number INV-1 Total Amount Due 100 Payment terms net 30");
console.log("semantic_pdf_digital_text_sample=" + JSON.stringify({label:r.label,score:r.confidenceScore,reason:r.fallbackReason}));
