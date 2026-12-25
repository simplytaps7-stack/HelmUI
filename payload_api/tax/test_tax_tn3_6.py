# TN-3..6 smoke: investigation, reconciliation, legal verify (G5), strategy checkpoint, draft + validation, CA approve / return loop,
# submission, follow-up, linked notice, firm roles (G4). Needs API with migrations applied (AI optional: template used without it).
import json, os, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=180); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
NOTICE = open(os.path.join(os.path.dirname(__file__), "sample_142_notice.txt")).read()
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, assoc, ca2, other = client(), client(), client(), client()
ea, eassoc, eca2 = f"own3+{ts}@helm.local", f"assoc3+{ts}@helm.local", f"ca3+{ts}@helm.local"
a("POST", "/v1/auth/dev-session", {"email": ea, "name": "Arjun CA"})
assoc("POST", "/v1/auth/dev-session", {"email": eassoc, "name": "Asha Associate"})
ca2("POST", "/v1/auth/dev-session", {"email": eca2, "name": "Kiran CA"})
other("POST", "/v1/auth/dev-session", {"email": f"other3+{ts}@helm.local", "name": "Other"})
up = lambda name, text: a("POST", "/v1/files/upload", {"name": name, "mimeType": "text/plain", "text": text})[1]["file"]["id"]

# --- G4 firm roles
ok("owner adds associate", a("POST", "/v1/tax/firm/members", {"email": eassoc, "role": "associate"})[0] == 201)
ok("owner adds CA", a("POST", "/v1/tax/firm/members", {"email": eca2, "role": "ca"})[0] == 201)
s, f = assoc("GET", "/v1/tax/firm"); ok("associate sees firm role", s == 200 and f["role"] == "associate" and f["owner"]["email"] == ea, f)
ok("associate cannot manage members", assoc("POST", "/v1/tax/firm/members", {"email": "x@y.in", "role": "ca"})[0] == 403)
ok("member of one firm cannot join another", other("POST", "/v1/tax/firm/members", {"email": eassoc, "role": "ca"})[0] == 409)

# --- case with evidence (as in TN-2)
nf = up("notice.txt", NOTICE); time.sleep(2)
x = a("POST", "/v1/tax/notices/extract", {"fileId": nf})[1]["extraction"]
intake = {"fileId": nf, "fileName": "notice.txt", "extractedAt": x["extractedAt"], "summary": x["summary"], "flags": x["flags"], "fields": x["fields"], "category": x["classification"]["category"], "template": "142(1)",
          "checkpoint": {"identity": True, "authenticity": True, "dates": True, "by": "Arjun CA", "at": x["extractedAt"]}}
issues = [{"ask": i["ask"], "action": "", "status": "Open", "amount": i["amount"], "period": i["period"], "expectedEvidence": i["expectedEvidence"]} for i in x["issues"]]
ref = f"NTC-W-{ts[-8:]}"
s, body = a("POST", "/v1/tax/notices", {"ref": ref, "client": "ABC Technologies Pvt. Ltd.", "dept": "Income Tax", "section": "142(1)", "period": "AY 2025-26", "deadline": "2027-01-23", "priority": "Critical", "din": x["fields"]["din"]["value"], "issues": issues, "intake": intake, "status": "Approved"})
nid = body["notice"]["id"]; ok("create never arrives approved", s == 201 and body["notice"]["status"] == "Needs consultant input", body["notice"]["status"])
ok("create rejects an approval object", a("POST", "/v1/tax/notices", {"ref": ref + "x", "client": "c", "dept": "GST", "section": "73", "period": "2024-25", "deadline": "2027-01-01", "priority": "Normal", "issues": [], "approval": {"by": "x"}})[0] == 400)
up("HDFC bank statement FY24-25.txt", "Statement of account\nABC Technologies Pvt Ltd  PAN AABCA1234K\nPeriod: FY 2024-25\nCash deposit 18,40,000")
up("Expense ledger.txt", "Expense ledger\nABC Technologies Pvt Ltd\nProfessional charges 2,10,000")
time.sleep(4)
ok("associate (firm member) can run evidence match on firm case", assoc("POST", f"/v1/tax/notices/{nid}/evidence/match")[0] == 200)
ok("outsider cannot see the case", other("GET", f"/v1/tax/notices/{nid}")[0] == 404)

# --- TN-3 investigation / reconciliation / legal
s, body = assoc("POST", f"/v1/tax/notices/{nid}/investigate"); n = body["notice"]
ok("WU-07 investigate -> findings per issue", s == 200 and len(n["findings"]) == len(issues) and all(f["support"] and "caQuestions" in f for f in n["findings"]), s)
ok("WU-10 proposed strategy, not validated", len(n["strategy"]["rows"]) == len(issues) and not n["strategy"]["validatedBy"])
bank = next((r for r in n["reconcile"] if r.get("issue") and "Bank" in r["particular"]), None)
ok("WU-08 bank reconciliation row with figures", bank and bank["amountA"] and bank["result"] in ("Matched",) or (bank and bank["result"].startswith(("Unmatched", "Needs"))), bank)
lg = n["legal"]; ok("WU-09 legal list starts Unverified", lg and all(l["status"] == "Unverified" for l in lg), lg)
ok("G5 associate cannot verify a citation", assoc("POST", f"/v1/tax/notices/{nid}/legal/{lg[0]['id']}/verify", {"url": "https://www.indiacode.nic.in/"})[0] == 403)
ok("G5 unofficial source refused", a("POST", f"/v1/tax/notices/{nid}/legal/{lg[0]['id']}/verify", {"url": "https://example.com/142"})[0] == 400)
s, body = a("POST", f"/v1/tax/notices/{nid}/legal/{lg[0]['id']}/verify", {"url": "https://www.indiacode.nic.in/handle/123456789/2435"})
ok("G5 CA verifies against official source", s == 200 and body["notice"]["legal"][0]["status"] == "Verified" and body["notice"]["legal"][0]["verifiedBy"] == "Arjun CA", s)
patched = [dict(l, status="Verified") for l in body["notice"]["legal"]] + [{"issue": "All", "act": "Income-tax Act, 1961", "provision": "Section 68", "point": "Cash credits", "source": "x", "url": "", "status": "Verified"}]
lg2 = a("PATCH", f"/v1/tax/notices/{nid}", {"legal": patched})[1]["notice"]["legal"]
ok("PATCH cannot self-mark citations Verified", [l["status"] for l in lg2].count("Verified") == 1 and lg2[-1]["status"] == "Unverified" and lg2[-1]["origin"] == "ca", [l["status"] for l in lg2])
if bank:
    rec = a("GET", f"/v1/tax/notices/{nid}")[1]["notice"]["reconcile"]
    rec = [dict(r, amountB="18,00,000", explanation="Sales receipts deposited") if r is not None and r.get("issue") and "Bank" in r["particular"] else r for r in rec]
    r2 = a("PATCH", f"/v1/tax/notices/{nid}", {"reconcile": rec})[1]["notice"]["reconcile"]
    b2 = next(r for r in r2 if r.get("issue") and "Bank" in r["particular"])
    ok("WU-08 CA figure -> server recomputes difference", b2["difference"] == "40,000" and b2["result"] == "Unmatched — ₹40,000", b2)
    a("PATCH", f"/v1/tax/notices/{nid}", {"reconcile": [dict(r, amountB=r["amountA"]) if r.get("issue") and "Bank" in r["particular"] else r for r in r2]})

# --- TN-4 strategy checkpoint, draft, validation
s, body = a("POST", f"/v1/tax/notices/{nid}/draft", {})
ok("WU-10 draft blocked until strategy validated", s == 409 and body["error"]["code"] == "strategy_not_validated", s)
ok("associate cannot validate strategy", assoc("POST", f"/v1/tax/notices/{nid}/strategy/validate")[0] == 403)
s, body = ca2("POST", f"/v1/tax/notices/{nid}/strategy/validate")
ok("firm CA validates strategy", s == 200 and body["notice"]["strategy"]["validatedBy"] == "Kiran CA", s)
s, body = assoc("POST", f"/v1/tax/notices/{nid}/draft", {}); n = body["notice"]; d = n["draft"]
ok("WU-11 draft generated as version 1", s == 200 and d["version"] == 1 and len(n["versions"]) == 1 and "text" not in n["versions"][0], s)
ok("WU-11 structure: preliminary / point-wise / legal / annexures / verification", all(k in d["text"] for k in ["Preliminary submission", "Point-wise reply", "Legal submissions", "Documents enclosed", "Verification"]))
ok("WU-12 annexure index A.. with working paper", n["annexures"] and n["annexures"][0]["letter"] == "A" and any(x.get("generated") for x in n["annexures"]), [x["letter"] for x in n["annexures"]])
ok("WU-09 only verified citation used in draft", "Section 142(1) of the Income-tax Act, 1961:" in d["text"] and "Section 68 of" not in d["text"])
groups = {c["group"] for c in d["validation"]["checks"]}
ok("WU-13 validation report has all groups", groups == {"Notice coverage", "Factual", "Evidence", "Legal", "Submission"}, groups)
ok("draft ready -> Pending approval", n["status"] == "Pending approval" and d["validation"]["ready"], [c for c in d["validation"]["checks"] if not c["ok"]])
if bank:  # WU plan §4: financial mismatch must be explained before approval
    rec = a("GET", f"/v1/tax/notices/{nid}")[1]["notice"]["reconcile"]
    isbank = lambda r: r.get("issue") and "Bank" in r["particular"]
    body = a("PATCH", f"/v1/tax/notices/{nid}", {"reconcile": [dict(r, amountB="18,00,000", explanation="") if isbank(r) else r for r in rec]})[1]
    chk = next(c for c in body["notice"]["draft"]["validation"]["checks"] if c["id"] == "recon-explained")
    ok("unexplained reconciliation difference fails validation", not chk["ok"] and "Unmatched" in chk["detail"] and body["notice"]["status"] == "Needs consultant input", chk)
    ok("approval blocked while the difference is unexplained", a("POST", f"/v1/tax/notices/{nid}/approve", {})[0] == 409)
    ok("assistant points to the Reconciliation tab", "reconciliation difference" in a("POST", f"/v1/tax/notices/{nid}/assistant", {"message": "what next?"})[1]["notice"]["chat"][-1]["text"])
    rec = body["notice"]["reconcile"]
    body = a("PATCH", f"/v1/tax/notices/{nid}", {"reconcile": [dict(r, explanation="Cash sales deposited; balance from opening cash in hand") if isbank(r) else r for r in rec]})[1]
    ok("CA explanation clears the check", next(c for c in body["notice"]["draft"]["validation"]["checks"] if c["id"] == "recon-explained")["ok"])
    rec = body["notice"]["reconcile"]
    a("PATCH", f"/v1/tax/notices/{nid}", {"reconcile": [dict(r, amountB=r["amountA"], explanation="") if isbank(r) else r for r in rec]})
    a("PATCH", f"/v1/tax/notices/{nid}", {"draft": {"text": d["text"]}})
bad = d["text"] + "\nA further Rs. 7,77,777 was received."
s, body = assoc("PATCH", f"/v1/tax/notices/{nid}", {"draft": {"text": bad}})
ok("WU-13 edited draft re-validated server-side (invented amount)", s == 200 and not next(c for c in body["notice"]["draft"]["validation"]["checks"] if c["id"] == "amounts")["ok"] and body["notice"]["status"] == "Needs consultant input", s)
ok("approve blocked while validation fails", a("POST", f"/v1/tax/notices/{nid}/approve", {})[0] == 409)
assoc("PATCH", f"/v1/tax/notices/{nid}", {"draft": {"text": d["text"]}})

# --- TN-5 CA loop
ok("associate cannot approve", assoc("POST", f"/v1/tax/notices/{nid}/approve", {})[0] == 403)
ok("approval cannot be PATCHed", a("PATCH", f"/v1/tax/notices/{nid}", {"approval": {"by": "x"}})[0] == 400)
ok("status Approved cannot be PATCHed", a("PATCH", f"/v1/tax/notices/{nid}", {"status": "Approved"})[0] == 400)
for k in (1, 2, 3):
    s, body = a("POST", f"/v1/tax/notices/{nid}/return", {"kind": "re-verify" if k == 1 else "redraft", "task": f"Round {k}: add the deposit explanation"})
    n = body["notice"] if s == 200 else {}
    ok(f"return round {k} -> new version + AI chat reply", s == 200 and n["draft"]["version"] == k + 1 and n["chat"][-1]["who"] == "AI" and n["chat"][-2]["who"] == "CA" and n["rounds"] == k, s)
ok("re-verify logged evidence re-match in chat", any("re-matched evidence" in m["text"] for m in a("GET", f"/v1/tax/notices/{nid}")[1]["notice"]["chat"] if m["who"] == "AI"))
ok("3 rounds -> loop flag", n.get("loopFlag") and n["loopFlag"]["rounds"] == 3)
s, body = a("POST", f"/v1/tax/notices/{nid}/return", {"kind": "redraft", "task": "Round 4 please"})
ok("4th return -> manual takeover", s == 409 and body["error"]["code"] == "manual_takeover", s)
ok("version history keeps returned decisions", [v.get("decision", {}).get("kind") for v in n["versions"][:3]] == ["returned"] * 3)
s, body = a("POST", f"/v1/tax/notices/{nid}/approve", {}); n = body["notice"]
ok("CA approves -> locked version, loop reset", s == 200 and n["status"] == "Approved" and n["approval"]["version"] == 4 and n["rounds"] == 0 and not n["loopFlag"], s)
ok("approved version cannot be regenerated", a("POST", f"/v1/tax/notices/{nid}/draft", {})[0] == 409)
s, body = assoc("PATCH", f"/v1/tax/notices/{nid}", {"draft": {"text": n["draft"]["text"] + "\nExtra line."}})
ok("edit after approval withdraws approval", s == 200 and "approval" not in body["notice"] or body["notice"].get("approval") is None and body["notice"]["status"] == "Needs consultant input", body["notice"]["status"])
assoc("PATCH", f"/v1/tax/notices/{nid}", {"draft": {"text": n["draft"]["text"]}})
s, body = a("POST", f"/v1/tax/notices/{nid}/approve", {})
ok("re-approve same text reuses version 4", s == 200 and body["notice"]["approval"]["version"] == 4, s)

# --- WU-15 submission
s, cl = a("GET", f"/v1/tax/notices/{nid}/submission/checklist")
ok("checklist all blocking items pass + package", s == 200 and all(c["ok"] for c in cl["checklist"] if c["blocking"]) and cl["package"]["version"] == 4, [c for c in cl["checklist"] if not c["ok"]])
ok("associate cannot record submission", assoc("POST", f"/v1/tax/notices/{nid}/submission", {"ackNumber": "ACK1", "submittedOn": "2026-12-21", "portal": "e-filing"})[0] == 403)
ok("submission needs ack number", a("POST", f"/v1/tax/notices/{nid}/submission", {"submittedOn": "2026-12-21", "portal": "e-filing"})[0] == 400)
s, body = a("POST", f"/v1/tax/notices/{nid}/submission", {"ackNumber": "ITBA/EPR/2026/778899", "submittedOn": "2026-12-21", "portal": "Income-tax e-filing"}); n = body["notice"]
ok("submitted: ack + version + annexure hashes", s == 200 and n["status"] == "Submitted" and n["submission"]["ackNumber"] == "ITBA/EPR/2026/778899" and n["submission"]["version"] == 4 and any(x["sha256"] for x in n["submission"]["annexures"]), s)
ok("after submission draft is frozen", a("PATCH", f"/v1/tax/notices/{nid}", {"draft": {"text": "x"}})[0] == 409)
ok("after submission investigate is frozen", a("POST", f"/v1/tax/notices/{nid}/investigate")[0] == 409)

# --- WU-16 follow-up + linked notice
ok("hearing needs a date", a("POST", f"/v1/tax/notices/{nid}/followups", {"outcome": "Hearing scheduled", "note": "AO hearing"})[0] == 400)
s, body = a("POST", f"/v1/tax/notices/{nid}/followups", {"outcome": "Hearing scheduled", "note": "Personal hearing", "deadline": "2027-01-15"})
ok("follow-up updates status + deadline", s == 200 and body["notice"]["status"] == "Hearing scheduled" and body["notice"]["deadline"] == "2027-01-15", s)
s, body = a("POST", "/v1/tax/notices", {"ref": ref + "-F", "client": "ABC Technologies Pvt. Ltd.", "dept": "Income Tax", "section": "142(1)", "period": "AY 2025-26", "deadline": "2027-02-01", "priority": "High", "issues": [], "linkedTo": nid})
ok("follow-up notice linked to original", s == 201 and body["notice"]["linkedTo"]["id"] == nid, s)
p = a("GET", f"/v1/tax/notices/{nid}")[1]["notice"]
ok("original lists related notice", p["related"] and p["related"][0]["ref"] == ref + "-F")
# --- CA-11 closure rules + CA-12 alerts
ok("closing needs a note", a("POST", f"/v1/tax/notices/{nid}/followups", {"outcome": "Closed", "note": ""})[0] == 400)
ok("associate cannot close", assoc("POST", f"/v1/tax/notices/{nid}/followups", {"outcome": "Closed", "note": "done"})[0] == 403)
al = [x for x in a("GET", "/v1/notifications")[1]["notifications"] if x.get("noticeId") == nid]
ok("alerts for approval, submission and hearing", all(any(w in x["title"] for x in al) for w in ["approved", "Reply submitted", "Hearing scheduled"]), [x["title"] for x in al])
ok("other firm gets none of these alerts", not any(x.get("noticeId") == nid for x in other("GET", "/v1/notifications")[1]["notifications"]))
s, body = a("POST", f"/v1/tax/notices/{nid}/followups", {"outcome": "Closed", "note": "Assessment completed, no addition"})
ok("case closed", s == 200 and body["notice"]["status"] == "Closed" and len(body["notice"]["followups"]) == 2)
ok("timeline records approval, return, submission", all(any(w in t["text"] for t in body["notice"]["timeline"]) for w in ["approved and locked", "returned v", "acknowledgement ITBA/EPR/2026/778899", "Closed"]))
ok("owner removes member", a("DELETE", f"/v1/tax/firm/members/{eassoc}")[0] == 200 and assoc("GET", f"/v1/tax/notices/{nid}")[0] == 404)
print(f"\n{sum(results)}/{len(results)} passed"); raise SystemExit(0 if all(results) else 1)
