# Section 142(1) (MPS Infotecnics, AY 2021-22) end to end on the real notice: intake, missing documents, conflicting evidence,
# investigation and draft, CA rejection and revision, approval, submission acknowledgement, follow-up. Needs the API and an AI key.
# Run: python payload_api/tax/test_tax_mps142_e2e.py [--base-url=http://localhost:8787]
import base64, datetime, json, os, sys, time, urllib.request as ur, http.cookiejar as cj, urllib.error
BASE = os.environ.get("API", "http://localhost:8787")
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1]
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:400]}" if not cond and detail else ""), flush=True)
op = ur.build_opener(ur.HTTPCookieProcessor(cj.CookieJar()))
def a(m, p, b=None):
    r = ur.Request(BASE + p, data=None if b is None else json.dumps(b).encode(), headers={"Content-Type": "application/json"}, method=m)
    try: resp = op.open(r, timeout=180); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else None
        except Exception: return e.code, None
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a("POST", "/v1/auth/dev-session", {"email": f"mps-e2e+{ts}@helm.local", "name": "Arjun CA"})
NOTICE = open(os.path.join(os.path.dirname(__file__), "mps_142_notice.txt"), encoding="utf-8").read()
def get(rid): return a("GET", f"/v1/workflow-runs/{rid}")[1]["run"]
def wait(rid, until=("waiting_approval", "succeeded", "failed"), t=600):
    r = None
    for _ in range(t):
        r = get(rid)
        if r["status"] in until: return r
        time.sleep(1)
    return r
def start(code, prompt, extra=None):
    s, pbs = a("GET", "/v1/playbooks"); want = "Tax notice reply" if code == "NR3" else code
    pid = next(p["id"] for p in pbs["playbooks"] if p["name"] == want or p["name"].split(" ")[0] == want)
    s, b = a("POST", f"/v1/playbooks/{pid}/runs", {"input": {"prompt": prompt, **(extra or {})}}); return wait(b["run"]["id"])
def step(r, sid): return next(x for x in r["stepStates"] if x["id"] == sid)
def approve(r):
    st = next(x for x in r["stepStates"] if x["status"] == "waiting_approval")
    a("POST", f"/v1/actions/{st['output']['approvalActionId']}/approve", {})
    for _ in range(600):
        r = get(r["id"])
        if step(r, st["id"])["status"] != "waiting_approval": break
        time.sleep(1)
    return wait(r["id"])
def case(ref): return next(x for x in a("GET", "/v1/tax/notices")[1]["notices"] if x["ref"] == ref)
def settle(ref, t=600):
    for _ in range(t):
        c = case(ref)
        if c["status"] != "Drafting" and not c.get("working"): return c
        time.sleep(1)
    return c

# 1 Intake: the notice pasted in chat, the CA confirms, the case is registered
s, b = a("POST", "/v1/chat/runs", {"threadId": "main", "prompt": "run NR1\n" + NOTICE})
card = next((c["card"] for c in (b or {}).get("message", {}).get("cards", []) if c.get("card", {}).get("kind") == "workflow_run"), {})
r = wait(card["runId"]) if card.get("runId") else None
ok("1 intake: chat 'run NR1' reads the notice and waits for the CA", r and r["status"] == "waiting_approval", (r or {}).get("status"))
o = step(r, "read").get("output", {}).get("output", {})
ok("1 intake: 11 requests read, section 142(1), AY 2021-22", len(o.get("issues", [])) == 11 and o.get("section") == "142(1)" and o.get("period") == "AY 2021-22", {k: o.get(k) for k in ("section", "period")})
r = approve(r); ref = step(r, "register").get("output", {}).get("output", {}).get("case", {}).get("ref")
ok("1 intake: CA confirms, case registered", r["status"] == "succeeded" and ref, (r["status"], r.get("error")))
c = case(ref); ok("1 intake: case keeps 11 requests and the DIN", len(c["issues"]) == 11 and c.get("din", "").startswith("ITBA/AST/F/142(1)"), (len(c["issues"]), c.get("din")))

# 2 Missing documents: the client's link asks for what is missing
r = approve(start("NR2", f"run NR2 {ref}"))
ok("2 documents: upload link created for the client (not sent)", r["status"] == "succeeded" and step(r, "request").get("output", {}).get("output", {}).get("request", {}).get("path", "").startswith("/r/"), (r["status"], r.get("error")))
req = next(x for x in a("GET", "/v1/tax/notices")[1]["notices"] if x["ref"] == ref)
ok("2 documents: the list covers the 11 requests (more than 10 documents)", len(req.get("evidence", [])) >= 10, len(req.get("evidence", [])))

# 3 Retrieved and verified evidence: the client uploads files; one belongs to another company (conflict); one is for another year
def up(name, text):
    s, b = a("POST", "/v1/files/upload", {"name": name, "mimeType": "text/plain", "contentBase64": base64.b64encode(text.encode()).decode()})
    return s
ok("3 evidence: bank statements FY 2020-21 uploaded (sample)", up("Bank statements FY 2020-21.txt", "SAMPLE — FOR TESTING ONLY\nBank statement, MPS INFOTECNICS LIMITED, PAN AAACV4805B\nPeriod: 01.04.2020 to 31.03.2021\nAccount 1: current account") == 201)
ok("3 evidence: final accounts FY 2020-21 uploaded (sample)", up("Final accounts FY 2020-21.txt", "SAMPLE — FOR TESTING ONLY\nMPS INFOTECNICS LIMITED, PAN AAACV4805B\nProfit & loss account, year ended 31.03.2021") == 201)
ok("3 evidence: TDS summary uploaded (sample)", up("TDS deduction summary FY 2020-21.txt", "SAMPLE — FOR TESTING ONLY\nTDS deduction summary, MPS INFOTECNICS LIMITED, PAN AAACV4805B\nPeriod: 01.04.2020 to 31.03.2021") == 201)
ok("3 conflict: a party-wise receipts file with another company's PAN uploaded", up("Party wise receipts.txt", "SAMPLE — FOR TESTING ONLY\nReceipts register, PAN AAACZ9999Q, period 01.04.2020 to 31.03.2021") == 201)
for _ in range(60):  # the client's files are read in the background; then the case matches them to the requests
    if a("POST", f"/v1/tax/notices/{case(ref)['id']}/evidence/match", {})[0] < 300 and all(e.get("verification") != "Incomplete" for e in case(ref).get("evidence", []) if e.get("fileName")): break
    time.sleep(2)
c = case(ref); ev = c.get("evidence", [])
state = {e["doc"]: (e.get("availability"), e.get("verification")) for e in ev}
ok("3 evidence: bank statements matched and verified", any(d.startswith("Bank statements") and v[1] == "Verified" for d, v in state.items()), state)
ok("3 evidence: TDS summary matched and verified (short words such as TDS keep their s)", state.get("TDS deduction summary", ("", ""))[1] == "Verified", state)
rep = a("POST", f"/v1/tax/notices/{c['id']}/evidence/match", {})[1]["report"]
ok("3 conflict: the other company's receipts file is named as another taxpayer's and not used", any(x["fileName"] == "Party wise receipts.txt" and "another taxpayer" in x["reason"] for x in rep["irrelevant"]) and not any(e.get("fileName") == "Party wise receipts.txt" for e in ev), rep["irrelevant"])
ok("3 missing: documents not yet received stay listed as missing", any(v[0] == "Missing" for v in state.values()), state)

# 4 Investigation and draft: CA reviews the strategy, the reply is drafted and checked
r = approve(start("NR3", "", {"notice": ref}))
ok("4 investigation: CA strategy review approved, draft written", r["status"] == "succeeded", (r["status"], r.get("error")))
c = settle(ref); d = c.get("draft") or {}
ok("4 draft: v1 exists", d.get("version") == 1, d.get("version"))
ok("4 draft: letter names the notice DIN and the taxpayer", "ITBA/AST/F/142(1)/2026-27/1091283052" in d.get("text", "") and "MPS INFOTECNICS" in d.get("text", "").upper(), d.get("text", "")[:200])
ok("4 draft: letter does not show internal CA wording", "Request the missing documents from the client" not in d.get("text", "") and "via Helm agent" not in d.get("text", ""), "")

# 5 CA rejects the draft and sends it back with a task; Helm revises it
r = approve(start("NR5", f"run NR5 {ref} task: answer request 10 with the foreign customer ledger only; re-verify evidence"))
ok("5 revision: CA's task returns the draft; Helm redrafts (v2)", r["status"] == "succeeded", (r["status"], r.get("error")))
c = settle(ref); ok("5 revision: draft is now version 2 with the CA task kept", (c.get("draft") or {}).get("version") == 2 and any(v.get("task") for v in c.get("versions", [])), (c.get("draft") or {}).get("version"))

# 6 Approval: the CA approves the revised reply with a recorded exception for the missing documents
r = start("NR4", f"run NR4 {ref} exception: documents not yet received from the client are listed as to be furnished")
if r["status"] == "waiting_approval": r = approve(r)
c = settle(ref)
ok("6 approval: CA approves and the reply is locked", r["status"] == "succeeded" and c["status"] == "Approved", (r["status"], r.get("error"), c["status"]))

# 7 Material edit after approval: the CA sends it back, so the approval no longer holds
r = approve(start("NR5", f"run NR5 {ref} task: add the bank statement reference to request 3"))
c = settle(ref)
ok("7 edit after approval clears the approval", not c.get("approval") and c["status"] != "Approved", (c["status"], c.get("approval")))
r = start("NR4", f"run NR4 {ref} exception: documents not yet received from the client are listed as to be furnished")
if r["status"] == "waiting_approval": r = approve(r)
c = settle(ref); ok("7 re-approval after the edit", c["status"] == "Approved", (r["status"], c["status"]))

# 8 Submission: no record without an acknowledgement, then the actual acknowledgement is recorded
r = start("NR6", f"run NR6 {ref}")
if r["status"] == "waiting_approval": r = approve(r)  # even with the CA's approval, no acknowledgement means no record
c = settle(ref); ok("8 submission: refused without an acknowledgement number, case not submitted", r["status"] == "failed" and c["status"] == "Approved" and not c.get("submission"), (r["status"], r.get("error"), c["status"]))
ack = f"ITBA/COM/F/17/2026-27/{ts[-10:]}"
r = start("NR6", f"run NR6 {ref} ack: {ack}, date: {datetime.date.today().isoformat()}")
if r["status"] == "waiting_approval": r = approve(r)
c = settle(ref)
ok("8 submission: recorded with the acknowledgement; status Submitted", r["status"] == "succeeded" and c["status"] == "Submitted" and (c.get("submission") or {}).get("ackNumber") == ack, (r["status"], r.get("error"), c["status"]))

# 9 Follow-up: the department's next step is recorded
due = (datetime.date.today() + datetime.timedelta(days=30)).isoformat()
r = start("NR7", f"run NR7 {ref} outcome: Hearing scheduled, next date: {due}, note: demo follow-up")
if r["status"] == "waiting_approval": r = approve(r)
c = settle(ref); ok("9 follow-up: outcome recorded, next date set", r["status"] == "succeeded" and c["status"] == "Hearing scheduled", (r["status"], c["status"]))
print(f"\n{sum(results)}/{len(results)} passed", flush=True)
raise SystemExit(0 if all(results) else 1)
