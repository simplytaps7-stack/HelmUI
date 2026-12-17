const base = process.env.BASE_URL || "http://127.0.0.1:8787";
const out = { ok: true, steps: [] };
function step(name, ok, extra={}) { out.steps.push({ name, ok, ...extra }); if (!ok) out.ok = false; console.log(`${ok?"PASS":"FAIL"}  ${name}`); }
async function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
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
  return api("/v1/files/upload", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ name, mimeType, contentBase64, folder:"WF5" }) }, cookie);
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
  step("dev session", dev.status===200 && !!cookie, { status: dev.status });

  const noAuth = await api("/v1/files/compare", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ leftFileId:"a", rightFileId:"b" }) });
  step("compare requires auth", noAuth.status===401, { status: noAuth.status, code: noAuth.json?.error?.code });

  const a = await uploadFile(cookie, "wf5-a.txt", "text/plain", Buffer.from("Invoice 100\nTotal AED 100\nStatus paid", "utf8"));
  const b = await uploadFile(cookie, "wf5-b.txt", "text/plain", Buffer.from("Invoice 100\nTotal AED 200\nStatus unpaid", "utf8"));
  const aId = a.json?.file?.id; const bId = b.json?.file?.id;
  step("upload both files", a.status===201 && b.status===201 && !!aId && !!bId, { a:a.status, b:b.status });
  const da = await waitForProcessing(cookie, aId);
  const db = await waitForProcessing(cookie, bId);
  step("both processed", da.json?.file?.metadata?.processing?.status==="succeeded" && db.json?.file?.metadata?.processing?.status==="succeeded", { a: da.json?.file?.metadata?.processing?.status, b: db.json?.file?.metadata?.processing?.status });

  const cmp = await api("/v1/files/compare", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ leftFileId:aId, rightFileId:bId, maxChanges:20 }) }, cookie);
  const r = cmp.json || {};
  step("compare returns result", cmp.status===200 && r.left?.fileId===aId && r.right?.fileId===bId, { status: cmp.status, left:r.left?.fileId, right:r.right?.fileId });
  step("compare has summary+provenance", !!r.summary && r.summary.changed===true && r.summary.addedLines>=1 && r.summary.removedLines>=1 && !!r.left?.sourceHash && !!r.right?.sourceHash, { summary:r.summary, leftHash:r.left?.sourceHash?.slice?.(0,12), rightHash:r.right?.sourceHash?.slice?.(0,12) });
  step("compare includes changes", Array.isArray(r.changes) && r.changes.some((c)=>c.type==="del") && r.changes.some((c)=>c.type==="add"), { changes:(r.changes||[]).slice(0,4) });

  const same = await api("/v1/files/compare", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ leftFileId:aId, rightFileId:aId }) }, cookie);
  step("same-file rejected", same.status===400, { status: same.status, code: same.json?.error?.code });

  const missing = await api("/v1/files/compare", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ leftFileId:aId, rightFileId:"file_missing" }) }, cookie);
  step("missing file returns 404", missing.status===404, { status: missing.status, code: missing.json?.error?.code });

  console.log(JSON.stringify(out, null, 2));
  if (!out.ok) process.exit(1);
})().catch(e=>{ console.error(e); process.exit(1); });
