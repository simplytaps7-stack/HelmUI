# Records every step of the Section 142(1) (MPS Infotecnics, AY 2021-22) workflow on the real notice, with the sample client
# documents in payload_api/tax/mps142_samples/. Writes Docs/ca-tax/Demo/mps142_run_record.json. Needs the API and an AI key.
# Run: python payload_api/tax/mps142_run_record.py [--base-url=http://localhost:8787]
import base64, datetime, json, os, sys, time, urllib.request as ur, http.cookiejar as cj, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
BASE = os.environ.get("API", "http://localhost:8787")
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1]
op = ur.build_opener(ur.HTTPCookieProcessor(cj.CookieJar()))
def a(m, p, b=None):
    r = ur.Request(BASE + p, data=None if b is None else json.dumps(b).encode(), headers={"Content-Type": "application/json"}, method=m)
    try: resp = op.open(r, timeout=240); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else None
        except Exception: return e.code, None
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a("POST", "/v1/auth/dev-session", {"email": f"mps-record+{ts}@helm.local", "name": "Arjun CA"})
NOTICE = open(os.path.join(HERE, "mps_142_notice.txt"), encoding="utf-8").read()
REC = {"disclaimer": "Demo run. The client documents are samples, and the acknowledgement number is a made-up test value: nothing was filed on the income-tax portal.", "generated": datetime.datetime.now().isoformat(timespec="seconds"), "notice": {"file": "Docs/ca-tax/Demo/Disclosure under Reg. 30-Income Tax Notice.pdf", "din": "ITBA/AST/F/142(1)/2026-27/1091283052(1)", "pan": "AAACV4805B", "assessee": "MPS INFOTECNICS LIMITED", "assessmentYear": "2021-22", "deadline": "2026-08-03"}, "steps": [], "uploads": []}
def log(stage, title, inp, out, status, **extra):
    REC["steps"].append({"stage": stage, "title": title, "input": inp, "output": out, "status": status, "seconds": round(time.time() - T0), **extra}); print(f"[{stage}] {title}: {status}", flush=True)
T0 = time.time()
def get(rid): return a("GET", f"/v1/workflow-runs/{rid}")[1]["run"]
def wait(rid, t=900):
    r = None
    for _ in range(t):
        r = get(rid)
        if r["status"] in ("waiting_approval", "succeeded", "failed"): return r
        time.sleep(1)
    return r
def step(r, sid): return next(x for x in r["stepStates"] if x["id"] == sid)
def approve(r):
    st = next(x for x in r["stepStates"] if x["status"] == "waiting_approval")
    a("POST", f"/v1/actions/{st['output']['approvalActionId']}/approve", {})
    for _ in range(900):
        r = get(r["id"])
        if step(r, st["id"])["status"] != "waiting_approval": break
        time.sleep(1)
    return wait(r["id"])
def start(code, prompt, extra=None):
    s, pbs = a("GET", "/v1/playbooks"); want = "Tax notice reply" if code == "NR3" else code
    pid = next(p["id"] for p in pbs["playbooks"] if p["name"] == want or p["name"].split(" ")[0] == want)
    s, b = a("POST", f"/v1/playbooks/{pid}/runs", {"input": {"prompt": prompt, **(extra or {})}}); return wait(b["run"]["id"])
def case(ref): return next(x for x in a("GET", "/v1/tax/notices")[1]["notices"] if x["ref"] == ref)
def settle(ref, t=900):
    for _ in range(t):
        c = case(ref)
        if c["status"] != "Drafting" and not c.get("working"): return c
        time.sleep(1)
    return c

# 1 Intake
s, b = a("POST", "/v1/chat/runs", {"threadId": "main", "prompt": "run NR1\n" + NOTICE})
card = next((c["card"] for c in (b or {}).get("message", {}).get("cards", []) if c.get("card", {}).get("kind") == "workflow_run"), {})
r = wait(card["runId"])
rd = step(r, "read").get("output", {}).get("output", {})
log(1, "Notice intake: the notice is read", {"chat": "run NR1 + the notice text (first 240 characters shown)", "text": NOTICE[:240]},
    {"section": rd.get("section"), "period": rd.get("period"), "deadline": rd.get("deadline"), "din": rd.get("din"),
     "requests": [{"n": k + 1, "ask": (i if isinstance(i, str) else i.get("ask", ""))[:220]} for k, i in enumerate(rd.get("issues", []))], "flags": rd.get("flags")}, "waiting for the CA", )
r = approve(r); reg = step(r, "register").get("output", {}).get("output", {}); ref = reg.get("case", {}).get("ref")
log(1, "CA confirms identity, notice and dates; case registered", {"CA": "confirms the three checks"}, {"case": ref}, r["status"])

# 2 Documents requested from the client
r = approve(start("NR2", f"run NR2 {ref}"))
c = case(ref)
log(2, "Missing documents: upload link created for the client", {"NR2": f"run NR2 {ref}"}, {"documentsRequested": [e["doc"] for e in c.get("evidence", [])], "linkSent": False}, r["status"])

# 3 Client's documents arrive (sample files), then Helm reads and matches them
files = sorted(f for f in os.listdir(os.path.join(HERE, "mps142_samples")) if f.endswith(".txt"))
for f in files:
    s, b = a("POST", "/v1/files/upload", {"name": f, "mimeType": "text/plain", "contentBase64": base64.b64encode(open(os.path.join(HERE, "mps142_samples", f), "rb").read()).decode()})
    REC["uploads"].append({"file": f, "status": s})
log(3, "Client documents received (sample files)", {"files": files}, {"uploaded": len(files)}, "succeeded")
last = None  # files are read in the background: match until two rounds give the same table with nothing still being read
for _ in range(60):
    m = a("POST", f"/v1/tax/notices/{case(ref)['id']}/evidence/match", {})[1]; c = case(ref)
    now = [(e["doc"], e.get("verification"), e.get("fileName")) for e in c.get("evidence", [])]
    if now == last and all(v != "Incomplete" for _, v, _ in now): break
    last = now; time.sleep(3)
log(4, "Evidence verified: each file matched to a request, checked for PAN and period", {"matching": "by file name and content, PAN, period"},
    {"rows": [{"doc": e["doc"], "availability": e.get("availability"), "verification": e.get("verification"), "file": e.get("fileName"), "reason": e.get("reason", "")} for e in c.get("evidence", [])], "matchResponse": {k: v for k, v in (m or {}).items() if k != "notice"}}, "succeeded")

# 5 Investigation and strategy (CA review), then the draft v1
r = approve(start("NR3", "", {"notice": ref}))
c = settle(ref)
log(5, "Investigation per request, CA reviews the response strategy", {"CA": "approves the review"},
    {"strategy": c.get("strategy", {}).get("rows", []), "findings": [{"issue": f.get("issue"), "support": f.get("support"), "missing": f.get("missing"), "caQuestions": f.get("caQuestions")} for f in c.get("findings", [])]}, r["status"])
d1 = c.get("draft") or {}
log(6, "Draft v1: point-wise reply written and checked against the rules", {"input": "the 11 requests, the evidence table, the verified law and the annexures"},
    {"version": d1.get("version"), "checks": [{"label": x["label"], "ok": x["ok"]} for x in d1.get("checks", [])], "validation": [{"label": x["label"], "ok": x["ok"]} for x in (d1.get("validation") or {}).get("checks", [])], "text": d1.get("text"), "attempts": [{"source": x.get("source"), "failed": x.get("failed")} for x in d1.get("attempts", [])]}, "waiting for the CA")

# 7 CA rejects the draft and sends a task; Helm revises
r = approve(start("NR5", f"run NR5 {ref} task: request 10 needs the foreign customer ledger only; request 11 must state the payment position"))
c = settle(ref); d2 = c.get("draft") or {}
log(7, "CA rejects the draft with a task; Helm writes version 2", {"CA task": "request 10 needs the foreign customer ledger only; request 11 must state the payment position"},
    {"version": d2.get("version"), "text": d2.get("text"), "checks": [{"label": x["label"], "ok": x["ok"]} for x in d2.get("checks", [])]}, r["status"])

# 8 Approval and lock
r = start("NR4", f"run NR4 {ref} exception: documents not yet received from the client are listed as to be furnished")
if r["status"] == "waiting_approval": r = approve(r)
c = settle(ref)
log(8, "CA approves the exact text; the reply is locked", {"CA": "approves version " + str((c.get("approval") or {}).get("version"))}, {"approval": c.get("approval"), "status": c["status"]}, r["status"])

# 9 A change after approval removes the approval
r = approve(start("NR5", f"run NR5 {ref} task: add the bank statement reference to request 3"))
c = settle(ref)
log(9, "A change after approval removes the approval", {"CA task": "add the bank statement reference to request 3"}, {"approvalStillValid": bool(c.get("approval")), "status": c["status"]}, r["status"])
r = start("NR4", f"run NR4 {ref} exception: documents not yet received from the client are listed as to be furnished")
if r["status"] == "waiting_approval": r = approve(r)
c = settle(ref)
log(9, "CA approves the changed text again", {}, {"status": c["status"], "approval": c.get("approval")}, r["status"])

# 10 Submission: refused without the acknowledgement, recorded with it
r = start("NR6", f"run NR6 {ref}")
if r["status"] == "waiting_approval": r = approve(r)
c = settle(ref)
log(10, "Submission without an acknowledgement number", {"NR6": f"run NR6 {ref} (no ack)"}, {"error": r.get("error"), "status": c["status"], "submissionRecorded": bool(c.get("submission"))}, r["status"])
ack = f"DEMO-ACK-{ts[-10:]}"
r = start("NR6", f"run NR6 {ref} ack: {ack}, date: {datetime.date.today().isoformat()}")
if r["status"] == "waiting_approval": r = approve(r)
c = settle(ref)
log(10, "Submission recorded with the acknowledgement", {"ack": ack}, {"status": c["status"], "submission": c.get("submission")}, r["status"])

# 11 Follow-up
due = (datetime.date.today() + datetime.timedelta(days=30)).isoformat()
r = start("NR7", f"run NR7 {ref} outcome: Hearing scheduled, next date: {due}, note: demo follow-up")
if r["status"] == "waiting_approval": r = approve(r)
c = settle(ref)
log(11, "Follow-up: the department's next step recorded", {"outcome": f"Hearing scheduled, next date {due}"}, {"status": c["status"], "deadline": c.get("deadline")}, r["status"])
REC["ai"] = sorted({x.get("source") for v in [c.get("draft") or {}] + c.get("versions", []) for x in (v.get("attempts") or [])} - {None})
REC["final"] = {"case": ref, "status": c["status"], "versions": len(c.get("versions", []))}
out = os.environ.get("RECORD_OUT") or os.path.join(ROOT, "Docs", "ca-tax", "Demo", "mps142_run_record.json")
os.makedirs(os.path.dirname(out), exist_ok=True); json.dump(REC, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("RECORD", out, REC["final"], flush=True)
