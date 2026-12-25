# CA desk: calculators, notice brief, client replies / rejection on the upload link, alerts by role, reports, CSV export, digest, private guest workspaces.
import base64, csv, io, json, os, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787"); results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if not cond else ""))
def client():
    o = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(m, path, body=None, raw=False):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=m)
        try: resp = o.open(r, timeout=90); d = resp.read(); return resp.status, (d.decode("utf-8-sig") if raw else json.loads(d) if d else None)
        except urllib.error.HTTPError as e:
            d = e.read()
            try: return e.code, json.loads(d) if d else None
            except Exception: return e.code, None
    return req
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, assoc, other, pub = client(), client(), client(), client()
for c, e, n in ((a, "own", "Desk CA"), (assoc, "assoc", "Desk Associate"), (other, "oth", "Other CA")): c("POST", "/v1/auth/dev-session", {"email": f"{e}-desk+{ts}@helm.local", "name": n})
day = lambda d: (datetime.datetime.now(datetime.timezone.utc).date() + datetime.timedelta(days=d)).isoformat()

# --- calculators (hand-worked figures)
calc = lambda **b: a("POST", "/v1/tax/desk/compute", b)[1]["result"]
ok("new regime: salary 12.75 lakh -> nil", calc(payer="individual_new", salary=1275000)["total"] == 0)
r = calc(payer="individual_new", business=1210000); ok("87A marginal relief at 12.10 lakh -> 10,000 + cess", r["total"] == 10400, r)
r = calc(payer="individual_new", business=2400000); ok("new regime 24 lakh -> 3,00,000 + 4%", r["total"] == 312000, r)
r = calc(payer="individual_old", business=1000000); ok("old regime 10 lakh -> 1,12,500 + 4%", r["total"] == 117000, r)
r = calc(payer="individual_new", business=5010000); ok("surcharge marginal relief just above 50 lakh", abs(r["total"] - (1080000 + 10000) * 1.04) < 10, r)
r = calc(payer="company_22", business=10000000, tds=500000); ok("company 22% -> 25.168%, balance after TDS", r["total"] == 2516800 and r["balance"] == 2016800, r)
r = calc(payer="individual_new", business=1500000, deductions=150000); ok("deductions refused in the new regime and said so", r["taxable"] == 1500000 and "not used" in r["notes"][0], r)
ok("negative income refused", a("POST", "/v1/tax/desk/compute", {"payer": "firm", "business": -5})[0] == 400)
r = a("POST", "/v1/tax/desk/advance", {"estimatedTax": 120000, "tds": 20000, "paid": [{"date": "2025-06-10", "amount": 15000}]})[1]["result"]
ok("advance tax 15/45/75/100 of tax after TDS", [x["cumulative"] for x in r["instalments"]] == [15000, 45000, 75000, 100000] and r["instalments"][0]["short"] == 0 and r["remaining"] == 85000, r)
ok("advance tax below 10,000 not due", a("POST", "/v1/tax/desk/advance", {"estimatedTax": 9999})[1]["result"]["applies"] is False)
r = a("POST", "/v1/tax/desk/ids", {"pan": "AAPFU0939F", "gstin": "27AAPFU0939F1ZV"})[1]["checks"]; ok("valid GSTIN check digit + PAN match", len(r) == 3 and all(x["ok"] for x in r), r)
ok("mistyped GSTIN caught", a("POST", "/v1/tax/desk/ids", {"gstin": "27AAPFU0939F1ZW"})[1]["checks"][0]["ok"] is False)

# --- firm + case
a("POST", "/v1/tax/firm/members", {"email": f"assoc-desk+{ts}@helm.local", "role": "associate"})
iss = [{"ask": "Explain cash deposits", "action": "", "status": "Open", "amount": "18,40,000", "period": "FY 2024-25", "expectedEvidence": ["Bank statement"]}]
s, b = a("POST", "/v1/tax/notices", {"ref": f"DK-{ts[-6:]}", "client": "=Spice Route Foods", "dept": "Income Tax", "section": "142(1)", "period": "AY 2025-26", "deadline": day(-1), "priority": "High", "issues": iss,
  "evidence": [{"doc": "Bank statement", "issue": "Issue 01", "availability": "Missing", "verification": "Missing", "auto": True}]}); nid = b["notice"]["id"]
alerts = lambda c: [x for x in c("GET", "/v1/notifications")[1]["notifications"] if x.get("noticeId") == nid]
ok("new notice alerts the CA, not the associate", any("New notice" in x["title"] for x in alerts(a)) and not alerts(assoc))
a("POST", "/v1/tax/notices/deadline-scan"); ok("overdue is escalated to the whole firm", any("Escalated" in x["title"] for x in alerts(a)) and any("Escalated" in x["title"] for x in alerts(assoc)))
ok("other firm gets nothing", not alerts(other))

# --- brief
s, b = assoc("POST", f"/v1/tax/notices/{nid}/explain", {}); br = b["notice"]["brief"]
ok("brief: plain + professional + exact references, provisional", s == 200 and "142(1)" in br["simple"] and br["refs"][0]["amount"] == "18,40,000" and not br.get("acceptedBy"), br)
rq = a("POST", f"/v1/tax/notices/{nid}/requests", {"docs": [{"doc": "Bank statement", "issue": "Issue 01"}]})[1]["request"]; tok, rid = rq["token"], rq["id"]
ok("client does not see an unaccepted explanation", pub("GET", f"/v1/tax/requests/{tok}")[1]["request"]["explanation"] is None)
ok("associate cannot accept it", assoc("POST", f"/v1/tax/notices/{nid}/explain/accept", {"simple": "x", "professional": "y"})[0] == 403)
a("POST", f"/v1/tax/notices/{nid}/explain/accept", {"simple": "Please send your bank statement.", "professional": "s.142(1) enquiry"})
ok("client sees the accepted wording", pub("GET", f"/v1/tax/requests/{tok}")[1]["request"]["explanation"] == "Please send your bank statement.")

# --- client replies, CA rejects, client uploads again
doc = lambda: pub("GET", f"/v1/tax/requests/{tok}")[1]["request"]["docs"][0]
ok("client asks a question", pub("POST", f"/v1/tax/requests/{tok}/reply", {"index": 0, "kind": "question", "text": "Which account?"})[0] == 201)
ok("firm is alerted", any("Client question" in x["title"] for x in alerts(assoc)))
ok("reject needs a received file", a("POST", f"/v1/tax/notices/{nid}/requests/{rid}/docs/0", {"action": "reject", "text": "wrong year"})[0] == 409)
ok("CA replies on the link", a("POST", f"/v1/tax/notices/{nid}/requests/{rid}/docs/0", {"action": "reply", "text": "HDFC current account"})[0] == 200 and doc()["thread"][-1]["text"] == "HDFC current account")
pub("POST", f"/v1/tax/requests/{tok}/reply", {"index": 0, "kind": "unavailable", "text": "bank branch closed"}); ok("client marks it unavailable", doc()["unavailable"] is True)
up = lambda n: pub("POST", f"/v1/tax/requests/{tok}/upload", {"consent": "2026-12-25", "index": 0, "name": n, "mimeType": "text/plain", "contentBase64": base64.b64encode(b"HDFC statement").decode()})[0]
ok("upload clears unavailable", up("hdfc.txt") == 201 and doc()["unavailable"] is False and doc()["received"] == 1)
ok("other firm cannot act on the request", other("POST", f"/v1/tax/notices/{nid}/requests/{rid}/docs/0", {"action": "reject", "text": "x"})[0] == 404)
a("POST", f"/v1/tax/notices/{nid}/requests/{rid}/docs/0", {"action": "reject", "text": "Wrong year, need FY 2024-25"}); ok("client sees why it was rejected", doc()["rejected"] == "Wrong year, need FY 2024-25")
ok("evidence goes back to missing", a("GET", f"/v1/tax/notices/{nid}")[1]["notice"]["evidence"][0]["verification"] == "Missing")
ok("a new upload clears the rejection", up("hdfc2.txt") == 201 and doc()["rejected"] is None and doc()["received"] == 2)
ok("reply needs a valid link", pub("POST", "/v1/tax/requests/nope/reply", {"index": 0, "kind": "question", "text": "hi"})[0] == 404)
ok("failed submission only on an approved reply", a("POST", f"/v1/tax/notices/{nid}/submission/failed", {"reason": "portal down"})[0] == 409)

# --- reports, export, digest
r = a("GET", "/v1/tax/desk/reports")[1]["report"]; ok("report counts the overdue case", r["total"] == 1 and r["overdue"][0]["id"] == nid and r["workload"][0]["overdue"] == 1, r)
ok("other firm's report is empty", other("GET", "/v1/tax/desk/reports")[1]["report"]["total"] == 0)
s, t = a("GET", "/v1/tax/desk/export/register.csv", raw=True); rows = list(csv.reader(io.StringIO(t))); ok("register CSV, formulas made safe", s == 200 and rows[1][1] == "'=Spice Route Foods", rows[1:])
s, t = a("GET", "/v1/tax/desk/export/audit.csv", raw=True); ok("audit CSV has the rejection", s == 200 and "Rejected the client's Bank statement" in t)
ok("associate cannot export the audit trail", assoc("GET", "/v1/tax/desk/export/audit.csv")[0] == 403)
ok("digest off by default, previews content", a("GET", "/v1/tax/desk/digest")[1]["frequency"] == "off" and "Overdue (1)" in a("GET", "/v1/tax/desk/digest")[1]["preview"]["body"])
a("PUT", "/v1/tax/desk/digest", {"frequency": "daily"}); ok("digest setting is per person", a("GET", "/v1/tax/desk/digest")[1]["frequency"] == "daily" and assoc("GET", "/v1/tax/desk/digest")[1]["frequency"] == "off")
ok("digest setting is not listed as a case", all(x["kind"] != "digest" for x in a("GET", "/v1/tc/cases")[1]["cases"]))
ok("no email to an account without a real address", a("POST", "/v1/tax/desk/digest/email", {})[0] == 400)
real = client(); real("POST", "/v1/auth/dev-session", {"email": f"desk-{ts}@example.com", "name": "Real"}); s, b = real("POST", "/v1/tax/desk/digest/email", {})
ok("email digest waits for approval, nothing sent", s == 201 and b["status"] == "awaiting_review", (s, b))
ok("needs sign-in", client()("GET", "/v1/tax/desk/reports")[0] == 401)

# --- private guest workspaces
g1, g2, g1b = client(), client(), client(); k1, k2 = f"guest-{ts}-aaaaaaaaaaaa", f"guest-{ts}-bbbbbbbbbbbb"
u1 = g1("POST", "/v1/auth/demo-session", {"role": "agent", "guestKey": k1})[1]["user"]["id"]; u2 = g2("POST", "/v1/auth/demo-session", {"role": "agent", "guestKey": k2})[1]["user"]["id"]
g1("POST", "/v1/tax/notices", {"ref": "G1", "client": "Private", "dept": "GST", "section": "73", "period": "2023-24", "deadline": day(9), "priority": "Normal", "issues": []})
ok("two guests never share cases", u1 != u2 and not g2("GET", "/v1/tax/notices")[1]["notices"])
g1b("POST", "/v1/auth/demo-session", {"role": "agent", "guestKey": k1}); ok("same browser key returns to its own cases", len(g1b("GET", "/v1/tax/notices")[1]["notices"]) == 1)
print(f"\n{sum(results)}/{len(results)} passed"); raise SystemExit(0 if all(results) else 1)
