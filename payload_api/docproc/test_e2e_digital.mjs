import crypto from "node:crypto";

const base = process.env.BASE_URL || "http://127.0.0.1:8788";
const out = { ok: true, steps: [] };
function step(name, ok, extra={}) { out.steps.push({ name, ok, ...extra }); if (!ok) out.ok = false; console.log(`${ok?"PASS":"FAIL"}  ${name}`); }
async function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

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

async function api(path, opts={}, cookie="") {
  const headers = { ...(opts.headers||{}) };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(base+path, { ...opts, headers });
  const text = await res.text();
  let json=null; try{ json=JSON.parse(text);}catch{}
  return { status: res.status, json, text, headers: res.headers, setCookie: res.headers.get("set-cookie") || "" };
}
function cookieFrom(setCookie){ const m = String(setCookie||"").match(/helm_session=[^;]+/); return m?m[0]:""; }

async function uploadFile(cookie, name, mimeType, buf) {
  const contentBase64 = buf.toString("base64");
  return api("/v1/files/upload", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ name, mimeType, contentBase64, folder:"DocE2E" }) }, cookie);
}

async function waitForProcessing(cookie, fileId, timeoutMs=15000){
  const start=Date.now();
  while(Date.now()-start < timeoutMs){
    const r = await api(`/v1/files/${encodeURIComponent(fileId)}`, {}, cookie);
    const st = r.json?.file?.metadata?.processing?.status;
    if (st === "succeeded" || st === "failed" || st === "unsupported") return r;
    await sleep(500);
  }
  return api(`/v1/files/${encodeURIComponent(fileId)}`, {}, cookie);
}

(async () => {
  const dev = await api("/v1/auth/dev-session", { method:"POST" });
  const cookie = cookieFrom(dev.setCookie);
  step("dev session", dev.status===200 && !!cookie, { status: dev.status, userId: dev.json?.user?.id });

  const pdfBuf = makeTextPdf("Invoice Total AED 1250.50 due 2026-12-31");
  const pdfHash = crypto.createHash("sha256").update(pdfBuf).digest("hex");
  const upPdf = await uploadFile(cookie, "invoice.pdf", "application/pdf", pdfBuf);
  const pdfId = upPdf.json?.file?.id;
  step("upload digital PDF", upPdf.status===201 && !!pdfId, { status: upPdf.status, id: pdfId });
  const pdfDone = await waitForProcessing(cookie, pdfId);
  const pdfProc = pdfDone.json?.file?.metadata?.processing;
  step("digital PDF processed", pdfProc?.status==="succeeded" && pdfProc?.markdownGenerated===true, { status: pdfProc?.status, error: pdfProc?.error, pageCount: pdfProc?.pageCount });

  const pdfRaw = await fetch(base+`/v1/files/${encodeURIComponent(pdfId)}/content`, { headers:{ Cookie: cookie } });
  const pdfRawBuf = Buffer.from(await pdfRaw.arrayBuffer());
  const pdfRawHash = crypto.createHash("sha256").update(pdfRawBuf).digest("hex");
  step("original PDF hash unchanged", pdfRawHash===pdfHash, { expected: pdfHash, actual: pdfRawHash });

  const txt = Buffer.from("Payment note: vendor Alpha, amount AED 300", "utf8");
  const md = Buffer.from("# Meeting\n- Action: approve budget\n- Ref: M-22", "utf8");
  const jsonBuf = Buffer.from(JSON.stringify({ customer:"Beta LLC", total: 99.5, currency:"AED" }), "utf8");
  for (const [name,mime,buf] of [["note.txt","text/plain",txt],["memo.md","text/markdown",md],["data.json","application/json",jsonBuf]]) {
    const up = await uploadFile(cookie,name,mime,buf);
    const id = up.json?.file?.id;
    const done = id ? await waitForProcessing(cookie,id) : null;
    const st = done?.json?.file?.metadata?.processing?.status;
    step(`process ${name}`, up.status===201 && st==="succeeded", { status: up.status, procStatus: st, id, error: done?.json?.file?.metadata?.processing?.error });
  }

  const scanBuf = makeScannedPdf();
  const upScan = await uploadFile(cookie, "scan.pdf", "application/pdf", scanBuf);
  const scanId = upScan.json?.file?.id;
  const scanDone = scanId ? await waitForProcessing(cookie, scanId) : null;
  const scanProc = scanDone?.json?.file?.metadata?.processing;
  const ocrConfigured = Boolean(process.env.PADDLEOCR_VL_URL && process.env.PADDLEOCR_VL_SERVICE_TOKEN);
  if (ocrConfigured) {
    step("scanned PDF processed via PaddleOCR-VL", upScan.status===201 && scanProc?.status==="succeeded" && scanProc?.markdownGenerated===true, { status: upScan.status, procStatus: scanProc?.status, error: scanProc?.error, ocr: scanProc?.ocr, warnings: scanProc?.warnings });
  } else {
    step("scanned PDF fails clearly when PaddleOCR-VL not configured", upScan.status===201 && scanProc?.status==="failed" && /paddleocr_vl_not_configured|paddleocr_vl_token_missing/.test(String(scanProc?.error||"")), { status: upScan.status, procStatus: scanProc?.status, error: scanProc?.error, reason: scanProc?.reason, classification: scanDone?.json?.file?.metadata?.classification });
  }

  // genuine processing exception must still fail (not unsupported)
  const badJson = Buffer.from("{\"broken\":", "utf8");
  const upBad = await uploadFile(cookie, "broken.json", "application/json", badJson);
  const badId = upBad.json?.file?.id;
  const badDone = badId ? await waitForProcessing(cookie, badId) : null;
  const badProc = badDone?.json?.file?.metadata?.processing;
  step("genuine processing exception => failed (not unsupported)", upBad.status===201 && badProc?.status==="failed" && !!badProc?.error && badProc?.status!=="unsupported", { status: upBad.status, procStatus: badProc?.status, error: badProc?.error });

  const ev = await api("/v1/agent/tools/search_document_evidence/execute", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ input:{ query:"Invoice Total AED 1250.50", limit:3 } }) }, cookie);
  const evOut = ev.json?.output || ev.json?.result?.output || {};
  const evidence = evOut.evidence || [];
  const found = evOut.found === true;
  const match = evidence.find(e=>e.fileId===pdfId && typeof e.sourceRef==="string" && e.sourceRef.includes("#page=") && typeof e.sourceHash==="string" && e.sourceHash.length>10 && typeof e.snippet==="string" && e.snippet.toLowerCase().includes("aed")) || evidence.find(e=>typeof e.sourceRef==="string" && e.sourceRef.includes("#page=") && typeof e.sourceHash==="string" && String(e.snippet||"").toLowerCase().includes("1250.50"));
  const hasRef = !!match;
  step("evidence search found with source refs", ev.status===200 && found && hasRef, { status: ev.status, found, count: evidence.length, sample: evidence[0] });

  const evNo = await api("/v1/agent/tools/search_document_evidence/execute", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ input:{ query:"zzzz-no-such-token-991122", limit:3 } }) }, cookie);
  const evNoOut = evNo.json?.output || evNo.json?.result?.output || {};
  const noFound = evNoOut.found === false;
  const noEvidence = Array.isArray(evNoOut.evidence) && evNoOut.evidence.length===0;
  step("evidence search explicit not-found", evNo.status===200 && noFound && noEvidence, { status: evNo.status, found: evNoOut.found, count: evNoOut.evidence?.length, note: evNoOut.note });

  const picked = match || evidence[0];
  const answer = found && picked ? `Invoice evidence: ${picked.snippet} (source: ${picked.filename} ${picked.sourceRef})` : null;
  step("agent can compose answer from evidence", typeof answer==="string" && answer.includes("source:"), { answer });

  const action = await api("/v1/actions", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ kind:"email.send", title:"Send invoice summary (approval required)", data:{ to:["finance@example.com"], subject:"Invoice evidence", body: answer || "no evidence", evidence:[{fileId: picked?.fileId, sourceRef:picked?.sourceRef, sourceHash:picked?.sourceHash}] } }) }, cookie);
  const actionId = action.json?.action?.id;
  const actionStatus = action.json?.action?.status;
  step("follow-up action created awaiting approval", action.status===201 && actionStatus==="awaiting_review" && !!actionId, { status: action.status, actionId, actionStatus, body: action.json });

  const actionGet = await api(`/v1/actions/${encodeURIComponent(actionId || "")}`, {}, cookie);
  const st2 = actionGet.json?.action?.status;
  const exec = actionGet.json?.action?.execution;
  step("action remains pending (no side effect)", actionGet.status===200 && st2==="awaiting_review" && !exec, { status: actionGet.status, actionStatus: st2, execution: exec ?? null });

  const audits = await api(`/v1/actions/${encodeURIComponent(actionId || "")}/audit`, {}, cookie);
  const auditEvents = (audits.json?.audits||[]).map((a)=>a.eventType);
  const noSend = !auditEvents.includes("execution.succeeded") && !auditEvents.includes("delivery.sent") && !auditEvents.includes("side_effect.executed");
  step("no send/delivery audit events", audits.status===200 && noSend, { status: audits.status, events: auditEvents });

  console.log(JSON.stringify(out, null, 2));
  if (!out.ok) process.exit(1);
})().catch(e=>{ console.error(e); process.exit(1); });

