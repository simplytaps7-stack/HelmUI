import crypto from "node:crypto";
import fs from "node:fs";

const base = process.env.BASE_URL || "http://127.0.0.1:8791";
const out = { ok: true, steps: [] };
function step(name, ok, extra={}) { out.steps.push({ name, ok, ...extra }); if (!ok) out.ok = false; console.log(`${ok?"PASS":"FAIL"}  ${name}`); }
async function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
function cookieFrom(setCookie){ const m = String(setCookie||"").match(/helm_session=[^;]+/); return m?m[0]:""; }
async function api(path, opts={}, cookie="") {
  const headers = { ...(opts.headers||{}) };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(base+path, { ...opts, headers });
  const text = await res.text();
  let json=null; try{ json=JSON.parse(text);}catch{}
  return { status: res.status, json, text, headers: res.headers, setCookie: res.headers.get("set-cookie") || "" };
}
function makeScannedPdf() {
  // Text-bearing scanned-style PDF (image XObject, no digital text layer).
  // Small fixture keeps CPU OCR runtime bounded.
  const b64 = (process.env.SCANNED_PDF_FIXTURE_B64 || "").trim();
  if (b64) return Buffer.from(b64, "base64");
  const p = (process.env.SCANNED_PDF_FIXTURE_PATH || "").trim();
  if (p) return fs.readFileSync(p);
  // fallback: tiny image-only PDF (may yield no OCR text)
  const img = "q 200 0 0 200 72 500 cm /Im1 Do Q";
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 3 >>\nstream\n\xff\x00\x00\nendstream\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(img,"utf8")} >>\nstream\n${img}\nendstream\nendobj\n`,
  ];
  let pdf = "%PDF-1.4\n"; const offs=[0];
  for (const o of objects){ offs.push(Buffer.byteLength(pdf,"binary")); pdf+=o; }
  const xref = Buffer.byteLength(pdf,"binary");
  pdf += `xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for (let i=1;i<offs.length;i++) pdf += `${String(offs[i]).padStart(10,"0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf,"binary");
}
async function uploadFile(cookie, name, mimeType, buf) {
  const contentBase64 = buf.toString("base64");
  return api("/v1/files/upload", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ name, mimeType, contentBase64, folder:"DocE2E" }) }, cookie);
}
async function waitForProcessing(cookie, fileId, timeoutMs=180000){
  const start=Date.now();
  while(Date.now()-start < timeoutMs){
    const r = await api(`/v1/files/${encodeURIComponent(fileId)}`, {}, cookie);
    const st = r.json?.file?.metadata?.processing?.status;
    if (st === "succeeded" || st === "failed" || st === "unsupported") return r;
    await sleep(1000);
  }
  return api(`/v1/files/${encodeURIComponent(fileId)}`, {}, cookie);
}
(async () => {
  const dev = await api("/v1/auth/dev-session", { method:"POST" });
  const cookie = cookieFrom(dev.setCookie);
  step("dev session", dev.status===200 && !!cookie, { status: dev.status });
  const scanBuf = makeScannedPdf();
  const scanHash = crypto.createHash("sha256").update(scanBuf).digest("hex");
  const upScan = await uploadFile(cookie, "scan.pdf", "application/pdf", scanBuf);
  const scanId = upScan.json?.file?.id;
  step("upload scanned PDF accepted (stored)", upScan.status===201 && !!scanId, { status: upScan.status, id: scanId });
  const scanDone = scanId ? await waitForProcessing(cookie, scanId) : null;
  const scanProc = scanDone?.json?.file?.metadata?.processing;
  const scanErr = String(scanProc?.error || scanProc?.reason || "");
  // API-side env determines real OCR availability; this script runs against API.
  const ocrConfigured = scanProc?.status === "succeeded" || !/paddleocr_vl_not_configured|paddleocr_vl_token_missing/.test(scanErr);
  if (ocrConfigured) {
    const markdownPath = scanProc?.markdownStorageKey;
    let markdownText = "";
    // Derivative markdown is local disk; fetch via DB-backed metadata not exposed. Validate through search/evidence endpoint by querying expected tokens when fixture is known.
    const expected = (process.env.SCANNED_PDF_FIXTURE_B64 || "").trim() ? ["TAX INVOICE", "INV-2026-0091", "1050.00 AED"] : [];
    let evidenceText = "";
    if (expected.length) {
      const ev = await api("/v1/agent/tools/search_document_evidence/execute", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ input:{ query:"INV-2026-0091 1050.00 AED TAX INVOICE", limit:5 } }) }, cookie);
      evidenceText = JSON.stringify(ev.json || {});
    }
    const hasExpected = expected.length ? expected.every(t => evidenceText.includes(t)) : true;
    step("scanned PDF OCR processed (PaddleOCR-VL)", upScan.status===201 && scanProc?.status==="succeeded" && scanProc?.markdownGenerated===true, { uploadStatus: upScan.status, procStatus: scanProc?.status, error: scanProc?.error, warnings: scanProc?.warnings, ocr: scanProc?.ocr, markdownStorageKey: markdownPath });
    step("scanned PDF OCR extracted expected invoice tokens", hasExpected, { expected, evidenceContains: expected.filter(t=>evidenceText.includes(t)) });
    const scanBiz = scanDone?.json?.file?.metadata?.businessClassification;
    step("scanned PDF semantic classification recorded (post-OCR)", !!scanBiz && typeof scanBiz.label === "string" && (!expected.length || scanBiz.label === "invoice"), { businessClassification: scanBiz });
  } else {
    step("scanned PDF upload accepted + OCR config missing fails clearly", upScan.status===201 && scanProc?.status==="failed" && /paddleocr_vl_not_configured|paddleocr_vl_token_missing/.test(scanErr), { uploadStatus: upScan.status, procStatus: scanProc?.status, error: scanProc?.error, reason: scanProc?.reason, classification: scanDone?.json?.file?.metadata?.classification });
    const scanBiz = scanDone?.json?.file?.metadata?.businessClassification;
    step("scanned PDF semantic classification unknown fail-closed when OCR unavailable", scanBiz?.label === "unknown", { businessClassification: scanBiz });
  }
  const raw = await fetch(base+`/v1/files/${encodeURIComponent(scanId)}/content`, { headers:{ Cookie: cookie } });
  const rawBuf = Buffer.from(await raw.arrayBuffer());
  const rawHash = crypto.createHash("sha256").update(rawBuf).digest("hex");
  step("original scanned PDF bytes unchanged/downloadable", raw.status===200 && rawHash===scanHash, { httpStatus: raw.status, expected: scanHash, actual: rawHash });
  console.log(JSON.stringify(out, null, 2));
  if (!out.ok) process.exit(1);
})().catch(e=>{ console.error(e); process.exit(1); });
