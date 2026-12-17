import crypto from "node:crypto";

const base = process.env.BASE_URL || "http://127.0.0.1:8787";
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
function makeTextPdf(text) {
  const safe = String(text).replace(/[()\\]/g, " ");
  const stream = `BT /F1 24 Tf 72 720 Td (${safe}) Tj ET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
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
function makeScannedPdf() {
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
async function upload(cookie, name, mimeType, buf) {
  return api("/v1/files/upload", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ name, mimeType, contentBase64: buf.toString("base64"), folder:"WF2" }) }, cookie);
}
async function waitFor(cookie, id, timeoutMs=15000) {
  const start=Date.now();
  while(Date.now()-start<timeoutMs){ const r=await api(`/v1/files/${encodeURIComponent(id)}`,{},cookie); const s=r.json?.file?.metadata?.processing?.status; if(s==="succeeded"||s==="failed"||s==="unsupported") return r; await sleep(400); }
  return api(`/v1/files/${encodeURIComponent(id)}`,{},cookie);
}
function hasDetection(f, expectedClass) {
  const d = f?.metadata?.detection || f?.detection;
  return !!d && typeof d === 'object' && typeof d.confidence === 'string' && Array.isArray(d.reasons) && d.reasons.length>0 && (!expectedClass || d.classification===expectedClass || f?.classification===expectedClass);
}

(async () => {
  const dev = await api("/v1/auth/dev-session", { method:"POST" });
  const cookie = cookieFrom(dev.setCookie);
  step("dev session", dev.status===200 && !!cookie, { status: dev.status, userId: dev.json?.user?.id });
  const dev2 = await api("/v1/auth/dev-session", { method:"POST" });
  const cookie2 = cookieFrom(dev2.setCookie);
  const sameUser = dev.json?.user?.id && dev2.json?.user?.id && dev.json.user.id === dev2.json.user.id;
  step("dev-session identity noted", !!dev2.json?.user?.id, { sameUser, note: sameUser ? "same local dev user; cross-user isolation not provable via dev-session" : "distinct users" });

  const pdf = await upload(cookie, "invoice.pdf", "application/pdf", makeTextPdf("Invoice Total AED 10"));
  const pdfId = pdf.json?.file?.id;
  const pdfDone = await waitFor(cookie, pdfId);
  const pdfFile = pdfDone.json?.file;
  step("digital PDF classified", pdf.status===201 && pdfFile?.classification==="digital_pdf" && hasDetection(pdfFile,'digital_pdf'), { status:pdf.status, classification:pdfFile?.classification, confidence:pdfFile?.metadata?.detection?.confidence, reasons:pdfFile?.metadata?.detection?.reasons?.slice(0,4) });
  step("digital PDF processing preserved", pdfFile?.metadata?.processing?.status==="succeeded", { procStatus:pdfFile?.metadata?.processing?.status });

  for (const [name,mime,buf,cls] of [
    ["note.txt","text/plain",Buffer.from("hello txt","utf8"),"text"],
    ["memo.md","text/markdown",Buffer.from("# hi","utf8"),"markdown"],
    ["data.json","application/json",Buffer.from('{"a":1}',"utf8"),"json"],
  ]) {
    const up = await upload(cookie,name,mime,buf);
    const done = await waitFor(cookie, up.json?.file?.id);
    const f = done.json?.file;
    step(`${name} classified as ${cls}`, up.status===201 && f?.classification===cls && hasDetection(f,cls) && f?.metadata?.processing?.status==="succeeded", { status:up.status, classification:f?.classification, confidence:f?.metadata?.detection?.confidence, proc:f?.metadata?.processing?.status });
  }

  const scan = await upload(cookie, "scan.pdf", "application/pdf", makeScannedPdf());
  const scanDone = await waitFor(cookie, scan.json?.file?.id);
  const scanFile = scanDone.json?.file;
  const ocrConfigured = Boolean(process.env.PADDLEOCR_VL_URL && process.env.PADDLEOCR_VL_SERVICE_TOKEN);
  if (ocrConfigured) {
    step("scanned PDF classified and OCR processed (PaddleOCR-VL)", scan.status===201 && scanFile?.classification==="scanned_pdf" && hasDetection(scanFile,'scanned_pdf') && scanFile?.metadata?.processing?.status==="succeeded", { classification:scanFile?.classification, confidence:scanFile?.metadata?.detection?.confidence, proc:scanFile?.metadata?.processing?.status, err:scanFile?.metadata?.processing?.error, ocr:scanFile?.metadata?.processing?.ocr });
  } else {
    step("scanned PDF classified; OCR missing-config fails clearly", scan.status===201 && scanFile?.classification==="scanned_pdf" && hasDetection(scanFile,'scanned_pdf') && scanFile?.metadata?.processing?.status==="failed" && /paddleocr_vl_not_configured|paddleocr_vl_token_missing/.test(String(scanFile?.metadata?.processing?.error||"")), { classification:scanFile?.classification, confidence:scanFile?.metadata?.detection?.confidence, proc:scanFile?.metadata?.processing?.status, err:scanFile?.metadata?.processing?.error });
  }

  const unk = await upload(cookie, "blob.bin", "application/octet-stream", Buffer.from([0,1,2,3,4,5,6,7,8,9,10,255,0,5]));
  const unkDone = await waitFor(cookie, unk.json?.file?.id);
  const unkFile = unkDone.json?.file;
  step("unsupported binary classified + unsupported safely", unk.status===201 && (unkFile?.classification==="unsupported" || unkFile?.classification) && hasDetection(unkFile) && unkFile?.metadata?.processing?.status==="unsupported" && String(unkFile?.metadata?.processing?.error||"").includes('unsupported_file_type'), { status:unk.status, classification:unkFile?.classification, confidence:unkFile?.metadata?.detection?.confidence, proc:unkFile?.metadata?.processing?.status, err:unkFile?.metadata?.processing?.error });

  // owner isolation checks possible without second user
  const noAuth = await api(`/v1/files/${encodeURIComponent(pdfId)}`, {});
  step("file GET without auth rejected", noAuth.status===401 || noAuth.status===403, { status:noAuth.status });
  const badId = await api(`/v1/files/file_does_not_exist`, {}, cookie);
  step("unknown file not exposed", badId.status===404, { status:badId.status });
  const list = await api('/v1/files?limit=200', {}, cookie);
  const ids = (list.json?.files||[]).map(f=>f.id);
  step("list is owner-scoped (contains own file)", list.status===200 && ids.includes(pdfId), { status:list.status, count:ids.length });
  // cannot prove cross-user isolation via dev-session (same user) - recorded in evidence

  console.log(JSON.stringify(out, null, 2));
  if (!out.ok) process.exit(1);
})().catch(e=>{ console.error(e); process.exit(1); });
