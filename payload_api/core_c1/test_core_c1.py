# Core C1 smoke: check engine, findings, documents, run trace, alerts, usage groupBy, batch runs,
# domain packs and the CopilotKit endpoint lock-down. Stdlib only.
import json, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"
for i, a in enumerate(sys.argv[1:]):
    if a.startswith("--base-url="): BASE = a.split("=", 1)[1].rstrip("/")
    if a == "--base-url" and len(sys.argv) > i + 2: BASE = sys.argv[i + 2].rstrip("/")

results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def session():
    return ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def req(op, method, path, body=None, raw=False):
    r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", "Origin": "http://localhost:5173"}, method=method)
    try:
        resp = op.open(r, timeout=60); data = resp.read()
        return resp.status, (data.decode() if raw else (json.loads(data) if data else None))
    except urllib.error.HTTPError as e:
        data = e.read()
        try: return e.code, json.loads(data) if data else None
        except Exception: return e.code, {"raw": data.decode(errors="ignore")}

ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
me = session(); other = session(); anon = session()
s, _ = req(me, "POST", "/v1/auth/dev-session", {"email": f"core+{ts}@helm.local", "name": "Core"}); ok("dev session", s == 200, f"status={s}")
req(other, "POST", "/v1/auth/dev-session", {"email": f"core2+{ts}@helm.local", "name": "Other"})

# 1) domain packs + check list
s, b = req(me, "GET", "/v1/domains")
ok("domain packs load (general)", s == 200 and any(d["id"] == "general" for d in (b or {}).get("domains", [])), json.dumps(b)[:120])
s, b = req(me, "GET", "/v1/checks"); ids = [c["id"] for c in (b or {}).get("checks", [])]
ok("built-in checks listed", all(x in ids for x in ("duplicates", "match", "missing", "outliers")), ",".join(ids))

# 2) upload two tables: register (dup INV-2, amount diff INV-3, INV-5 not invoiced, blank vendor row, weekend round amount)
register = "invoice_no,vendor,date,amount\nINV-1,Acme,01/12/2025,1500.00\nINV-2,Beta,02/12/2025,\"2,000.00\"\nINV-2,Beta,02/12/2025,2000\nINV-3,Gamma,03/12/2025,999.50\nINV-5,,06/12/2025,50000\n"
invoices = "Invoice Number,Supplier,Total\nINV-1,Acme,1500\nINV-2,Beta,2000\nINV-3,Gamma,990.50\nINV-9,Delta,700\n"
def upload(name, text):
    s, b = req(me, "POST", "/v1/files/import", {"name": name, "mimeType": "text/csv", "text": text, "folder": "Core test"})
    return ((b or {}).get("file") or {}).get("id"), s
reg_id, s1 = upload(f"register_{ts}.csv", register); inv_id, s2 = upload(f"invoices_{ts}.csv", invoices)
ok("tables uploaded", reg_id and inv_id, f"{s1}/{s2}")

s, b = req(me, "POST", "/v1/checks/run", {"check": "duplicates", "fileIds": [reg_id], "params": {"columns": ["invoice_no"]}})
ex = (b or {}).get("exceptions", [])
ok("duplicates finds INV-2 twice", s == 200 and len(ex) == 1 and [e["row"] for e in ex[0]["evidence"]] == [3, 4], json.dumps(ex)[:160])
ok("check returns table + chart cards", [c["card"]["kind"] for c in (b or {}).get("cards", [])] == ["table", "chart"])

s, b = req(me, "POST", "/v1/checks/run", {"check": "match", "fileIds": [reg_id, inv_id], "params": {"key": "invoice_no", "rightKey": "invoice number", "amount": "amount", "rightAmount": "total"}, "record": True, "domain": "general"})
titles = [e["title"] for e in (b or {}).get("exceptions", [])]
ok("match: amount diff INV-3", any("Amount differs for INV-3" in t for t in titles), "; ".join(titles)[:200])
ok("match: INV-5 not invoiced, INV-9 not in register", any("not in invoices" in t and "INV-5" in t for t in titles) and any("INV-9" in t for t in titles))
ok("match: '2,000.00' equals 2000 (no false diff)", not any("INV-2" in t and "differs" in t for t in titles))
finding_ids = (b or {}).get("findingIds", [])
ok("record=true saves findings", len(finding_ids) == len(titles) == 3, f"{len(finding_ids)} saved")

s, b = req(me, "POST", "/v1/checks/run", {"check": "missing", "fileIds": [reg_id], "params": {"columns": ["vendor"]}})
ok("missing: blank vendor on row 6", s == 200 and [e["evidence"][0]["row"] for e in b["exceptions"]] == [6], json.dumps(b.get("exceptions"))[:120] if b else s)
s, b = req(me, "POST", "/v1/checks/run", {"check": "outliers", "fileIds": [reg_id], "params": {"amount": "amount", "date": "date", "threshold": 10000}})
t = " | ".join(e["title"] for e in (b or {}).get("exceptions", []))
ok("outliers: 50000 above threshold, round, Saturday", s == 200 and "50000" in t and "round" in t and "weekend" in t, t[:200])
s, b = req(me, "POST", "/v1/checks/run", {"check": "duplicates", "fileIds": [reg_id], "params": {"columns": ["nope"]}})
ok("bad column -> 400 with column list", s == 400 and "invoice_no" in json.dumps(b), f"status={s}")
s, b = req(other, "POST", "/v1/checks/run", {"check": "duplicates", "fileIds": [reg_id], "params": {"columns": ["invoice_no"]}})
ok("other user cannot read my files", s == 404, f"status={s}")

# 3) findings lifecycle
s, b = req(me, "GET", "/v1/findings?status=open")
ok("findings listed", s == 200 and all(f in [x["id"] for x in b["findings"]] for f in finding_ids))
fid = finding_ids[0] if finding_ids else "none"
s, b = req(me, "PATCH", f"/v1/findings/{fid}", {"status": "accepted", "note": "Checked with client"})
hist = ((b or {}).get("finding") or {}).get("history", [])
ok("accept keeps history", s == 200 and len(hist) == 2 and hist[-1]["note"] == "Checked with client", json.dumps(hist)[:160])
s, _ = req(me, "PATCH", f"/v1/findings/{fid}", {"status": "weird"}); ok("invalid status rejected", s == 400, f"status={s}")
s, _ = req(other, "PATCH", f"/v1/findings/{fid}", {"status": "dismissed"}); ok("other user cannot change my finding", s == 404, f"status={s}")

# 4) document builder
s, b = req(me, "POST", "/v1/documents", {"title": f"Purchase check {ts} <script>", "sections": [{"heading": "Objective", "body": "Match register to invoices."}], "findingIds": finding_ids})
f = (b or {}).get("file") or {}
ok("document built in Files", s == 201 and f.get("mimeType") == "text/html" and b.get("findings") == 3 and b.get("sources", 0) >= 2, json.dumps(b)[:160])
s, u = req(me, "GET", f"/v1/files/{f.get('id')}/signed-url")
s, html = req(me, "GET", (u or {}).get("url", "/"), raw=True)
ok("document lists findings + sources, HTML escaped", s == 200 and "Sources" in html and "Amount differs for INV-3" in html and "<script>" not in html, f"status={s}")

# 5) alerts, usage, trace
s, b = req(me, "GET", "/v1/alerts")
ok("alerts include open high findings", s == 200 and any(i["kind"] == "findings" for i in b["items"]), json.dumps(b)[:160])
s, b = req(me, "GET", "/v1/me/ai-usage?groupBy=purpose")
ok("usage groupBy shape", s == 200 and b.get("groupBy") == "purpose" and isinstance(b.get("groups"), list), json.dumps(b)[:120])
s, _ = req(me, "GET", "/v1/runs/nope/trace"); ok("trace of unknown run -> 404", s == 404)

# 6) batch playbook runs
s, b = req(me, "POST", "/v1/playbooks", {"name": f"core batch {ts}", "description": "batch", "steps": [{"id": "a", "kind": "api", "title": "Goals", "inputs": {"tool": "list_goals", "input": {}}}]})
pb = (b or {}).get("playbook") or {}
s, b = req(me, "POST", f"/v1/playbooks/{pb.get('id')}/run-batch", {"inputs": [{"client": "A"}, {"client": "B"}], "version": pb.get("latestVersion") or 1})
ok("batch starts one run per input", s == 201 and b.get("count") == 2 and len({r["id"] for r in b["runs"]}) == 2, json.dumps(b)[:160])

# 7) CopilotKit endpoint
s, _ = req(anon, "POST", "/api/copilotkit", {"method": "info"}); ok("copilotkit requires login", s == 401, f"status={s}")
s, b = req(me, "POST", "/api/copilotkit", {"method": "info"})
if s == 503: ok("copilotkit info (no AI key configured: 503 is expected)", True)
else: ok("copilotkit runtime answers, telemetry off", s == 200 and "default" in (b or {}).get("agents", {}) and b.get("telemetryDisabled") is True, f"status={s} {json.dumps(b)[:120]}")

print(f"\n{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
