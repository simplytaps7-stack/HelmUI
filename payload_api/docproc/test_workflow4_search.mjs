import crypto from "node:crypto";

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
  return api("/v1/files/upload", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ name, mimeType, contentBase64, folder:"WF4" }) }, cookie);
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

  const noAuth = await api("/v1/files/search?q=invoice");
  step("search requires auth", noAuth.status===401, { status: noAuth.status, code: noAuth.json?.error?.code });

  const token = `WF4-ALPHA-${Date.now()}`;
  const up = await uploadFile(cookie, "wf4-note.txt", "text/plain", Buffer.from(`Payment evidence ${token} amount AED 300`, "utf8"));
  const fileId = up.json?.file?.id;
  step("upload txt", up.status===201 && !!fileId, { status: up.status, id: fileId });
  const done = await waitForProcessing(cookie, fileId);
  const proc = done.json?.file?.metadata?.processing;
  step("processing succeeded", proc?.status==="succeeded", { status: proc?.status, error: proc?.error });

  const search = await api(`/v1/files/search?q=${encodeURIComponent(token)}&limit=5`, {}, cookie);
  const hit = (search.json?.evidence||[]).find((e)=>e.fileId===fileId);
  step("search finds uploaded doc", search.status===200 && search.json?.found===true && !!hit, { status: search.status, found: search.json?.found, hit: hit ? { fileId: hit.fileId, sourceRef: hit.sourceRef, hasHash: !!hit.sourceHash, score: hit.score } : null });
  step("evidence has sourceRef+sourceHash+snippet", !!hit?.sourceRef && !!hit?.sourceHash && String(hit?.snippet||"").includes(token), { sourceRef: hit?.sourceRef, sourceHash: hit?.sourceHash?.slice?.(0,12), snippetHasToken: String(hit?.snippet||"").includes(token) });

  const miss = await api(`/v1/files/search?q=zzzz-no-such-token-991122&limit=5`, {}, cookie);
  step("no-match returns empty", miss.status===200 && miss.json?.found===false && Array.isArray(miss.json?.evidence) && miss.json.evidence.length===0, { status: miss.status, found: miss.json?.found, count: miss.json?.evidence?.length });

  const byFile = await api(`/v1/files/search?q=${encodeURIComponent(token)}&fileId=${encodeURIComponent(fileId)}&limit=5`, {}, cookie);
  step("fileId filter works", byFile.status===200 && (byFile.json?.evidence||[]).every((e)=>e.fileId===fileId) && (byFile.json?.evidence||[]).length>=1, { status: byFile.status, count: byFile.json?.evidence?.length });

  const other = await api(`/v1/files/search?q=${encodeURIComponent(token)}&fileId=file_does_not_exist&limit=5`, {}, cookie);
  step("unknown fileId filter returns empty (no leak/crash)", other.status===200 && other.json?.found===false, { status: other.status, found: other.json?.found });

  console.log(JSON.stringify(out, null, 2));
  if (!out.ok) process.exit(1);
})().catch(e=>{ console.error(e); process.exit(1); });