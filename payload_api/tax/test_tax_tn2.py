# TN-2 smoke: evidence match (WU-04..06) + client upload link (G6). Needs API with migrations applied.
import json, os, sys, time, base64, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
NOTICE = open(os.path.join(os.path.dirname(__file__), "sample_142_notice.txt")).read()
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b, anon = client(), client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"ca-a2+{ts}@helm.local", "name": "Arjun CA"})
b("POST", "/v1/auth/dev-session", {"email": f"ca-b2+{ts}@helm.local", "name": "Other CA"})
up = lambda name, text: a("POST", "/v1/files/upload", {"name": name, "mimeType": "text/plain", "text": text})[1]["file"]["id"]

nf = up("notice.txt", NOTICE); time.sleep(2)
x = a("POST", "/v1/tax/notices/extract", {"fileId": nf})[1]["extraction"]
intake = {"fileId": nf, "fileName": "notice.txt", "extractedAt": x["extractedAt"], "summary": x["summary"], "flags": x["flags"], "fields": x["fields"], "category": x["classification"]["category"], "template": "142(1)",
          "checkpoint": {"identity": True, "authenticity": True, "dates": True, "by": "Arjun CA", "at": x["extractedAt"]}}
issues = [{"ask": i["ask"], "action": "", "status": "Open", "amount": i["amount"], "period": i["period"], "expectedEvidence": i["expectedEvidence"]} for i in x["issues"]]
s, body = a("POST", "/v1/tax/notices", {"ref": f"NTC-E-{ts[-8:]}", "client": "ABC Technologies Pvt. Ltd.", "dept": "Income Tax", "section": "142(1)", "period": "AY 2025-26", "deadline": "2026-12-23", "priority": "Critical", "din": x["fields"]["din"]["value"], "issues": issues, "intake": intake})
nid = body["notice"]["id"]; ok("case registered from intake", s == 201, s)

up("HDFC bank statement FY24-25.txt", "Statement of account\nABC Technologies Pvt Ltd  PAN AABCA1234K\nPeriod: FY 2024-25\nCash deposit 18,40,000")
up("bank statement XYZ.txt", "Statement of account\nXYZ Traders PAN AAACB5678L\nFY 2024-25")
up("copy - HDFC bank statement FY24-25.txt", "Statement of account\nABC Technologies Pvt Ltd  PAN AABCA1234K\nPeriod: FY 2024-25\nCash deposit 18,40,000")
up("Expense ledger.txt", "Expense ledger\nABC Technologies Pvt Ltd\nProfessional charges 2,10,000")
time.sleep(4)
s, body = a("POST", f"/v1/tax/notices/{nid}/evidence/match"); ev = (body or {}).get("notice", {}).get("evidence", []); rep = (body or {}).get("report", {})
row = lambda doc, iss: next((e for e in ev if e["doc"] == doc and e["issue"] == iss), {})
ok("match -> 200", s == 200, s)
ok("WU-04: issue-specific lists (bank / expenditure / 26AS)", [e["doc"] for e in ev if e.get("issue") == "Issue 01"] == ["Bank statements", "Cash book", "Transaction explanations"] and row("Payment proofs", "Issue 02") and row("Form 26AS", "Issue 03"))
bs = row("Bank statements", "Issue 01")
ok("WU-06: right bank statement Verified with amount", bs.get("verification") == "Verified" and "18,40,000" in bs.get("reason", "") and bs.get("fileName") == "HDFC bank statement FY24-25.txt", bs)
ok("WU-06: undated ledger -> Extracted, not verified", row("Expense ledger", "Issue 02").get("verification") == "Extracted, not verified", row("Expense ledger", "Issue 02"))
ok("WU-05: missing docs reported", row("Cash book", "Issue 01").get("verification") == "Missing" and any(m["doc"] == "Cash book" for m in rep.get("missing", [])))
ok("WU-05: other client's file irrelevant", any("AAACB5678L" in i["reason"] for i in rep.get("irrelevant", [])), rep.get("irrelevant"))
ok("WU-05: duplicate found", any(d["fileName"].startswith("copy - HDFC") for d in rep.get("duplicates", [])), rep.get("duplicates"))
ok("notice file not used as evidence + original-notice row kept", not any(e.get("fileId") == nf for e in ev))
ok("timeline: evidence matched", body["notice"]["timeline"][0]["text"].startswith("Evidence matched: 1 verified"), body["notice"]["timeline"][0])

s, body = a("POST", f"/v1/tax/notices/{nid}/requests", {}); r = (body or {}).get("request", {}); tok = r.get("token")
ok("G6: request link for missing docs", s == 201 and tok and r["path"] == f"/r/{tok}" and any(d["doc"] == "Cash book" for d in r["docs"]) and "1. " in r["message"], s)
s, pub = anon("GET", f"/v1/tax/requests/{tok}")
ok("G6: client opens link without login", s == 200 and pub["request"]["client"] == "ABC Technologies Pvt. Ltd." and "userId" not in json.dumps(pub), s)
ci = next(i for i, d in enumerate(pub["request"]["docs"]) if d["doc"] == "Cash book")
s, u = anon("POST", f"/v1/tax/requests/{tok}/upload", {"consent": "2026-12-25", "index": ci, "name": "IMG_2041.txt", "mimeType": "text/plain", "contentBase64": base64.b64encode(b"Cash book\nABC Technologies Pvt Ltd AABCA1234K\nFY 2024-25").decode()})
ok("G6: client upload accepted", s == 201 and u["received"] == 1, (s, u))
s, _ = anon("POST", f"/v1/tax/requests/{tok}/upload", {"index": ci, "name": "x.txt", "mimeType": "text/plain", "contentBase64": "eA=="}); ok("upload without accepting the privacy notice -> 400", s == 400, s)
big = base64.b64encode(b"Cash book ABC Technologies FY 2024-25\n" + b"x" * 3_000_000).decode()
s, _ = anon("POST", f"/v1/tax/requests/{tok}/upload", {"consent": "2026-12-25", "index": ci, "name": "big.txt", "mimeType": "text/plain", "contentBase64": big}); ok("G6: 3MB upload fits the 15MB body limit", s == 201, s)
s, _ = anon("POST", f"/v1/tax/requests/{tok}/upload", {"consent": "2026-12-25", "index": 29, "name": "x.txt", "contentBase64": "eA=="}); ok("unknown document index -> 400", s == 400, s)
s, _ = anon("POST", f"/v1/tax/requests/{tok}/upload", {"consent": "2026-12-25", "index": ci, "name": "x.exe", "mimeType": "application/x-msdownload", "contentBase64": "eA=="}); ok("disallowed file type -> 415", s == 415, s)
s, n = a("GET", f"/v1/tax/notices/{nid}"); cb = next(e for e in n["notice"]["evidence"] if e["doc"] == "Cash book")
ok("case row shows the client's file", cb["fileName"] in ("IMG_2041.txt", "big.txt") and "received from the client" in cb["reason"], cb)
ok("timeline: client upload logged", any(t["text"].startswith('Client uploaded "IMG_2041.txt" for Cash book') for t in n["notice"]["timeline"]))
time.sleep(3)
s, body = a("POST", f"/v1/tax/notices/{nid}/evidence/match"); cb = next(e for e in body["notice"]["evidence"] if e["doc"] == "Cash book" and e["issue"] == "Issue 01")
ok("re-match uses the client upload for Cash book (Verified)", cb["verification"] == "Verified" and cb["fileName"] in ("IMG_2041.txt", "big.txt"), cb)

s, _ = b("POST", f"/v1/tax/notices/{nid}/evidence/match"); ok("other user cannot match A's case -> 404", s == 404, s)
s, _ = b("GET", f"/v1/tax/notices/{nid}/requests"); ok("other user cannot list A's links -> 404", s == 404, s)
s, body = a("GET", f"/v1/tax/notices/{nid}/requests"); ok("CA sees links + counts, never the token", s == 200 and body["requests"][0]["docs"][ci]["received"] == 2 and tok not in json.dumps(body), s)
s, _ = a("POST", f"/v1/tax/notices/{nid}/requests/{r['id']}/revoke"); s2, _ = anon("GET", f"/v1/tax/requests/{tok}")
ok("revoked link -> 410", s == 200 and s2 == 410, (s, s2))
s, _ = anon("GET", "/v1/tax/requests/not-a-real-token"); ok("bad token -> 404", s == 404, s)
print(f"\n{sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
