# Notice -> reply workflows NR0-NR7 end to end on one notice: intake (pasted text, CA confirms) -> missing-documents link ->
# Tax notice reply (NR3) -> return & redraft -> approve & lock -> submission record -> follow-up; plus NR0 in one run.
# Every CA decision is a workflow approval step; the tools refuse without it. Run against an API (no AI key needed).
import json, os, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:500]}" if detail and not cond else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=120); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a = client(); a("POST", "/v1/auth/dev-session", {"email": f"nr+{ts}@helm.local", "name": "Arjun CA"})
NOTICE = open(os.path.join(os.path.dirname(__file__), "sample_142_notice.txt")).read().replace("ITBA/AST/S/142(1)", f"ITBA/AST/S/142(1)/{ts[-8:]}")
s, b = a("GET", "/v1/playbooks"); pbs = {p["name"]: p["id"] for p in (b or {}).get("playbooks", [])}
codes = {n.split(" ")[0]: i for n, i in pbs.items() if n[:2] in ("NR", "TC")}
ok("NR0-NR7 installed (NR3 = Tax notice reply)", all(f"NR{k}" in codes for k in (0, 1, 2, 4, 5, 6, 7)) and "Tax notice reply" in pbs, sorted(codes))
codes["NR3"] = pbs["Tax notice reply"]

def get(rid): return a("GET", f"/v1/workflow-runs/{rid}")[1]["run"]
def wait(rid, until=("waiting_approval", "succeeded", "failed"), t=90):
    for _ in range(t):
        r = get(rid)
        if r["status"] in until: return r
        time.sleep(1)
    return r
def start(code, prompt, extra=None):
    s, b = a("POST", f"/v1/playbooks/{codes[code]}/runs", {"input": {"prompt": prompt, **(extra or {})}}); return wait(b["run"]["id"])
def step(r, sid): return next(x for x in r["stepStates"] if x["id"] == sid)
def out(r, sid): return (step(r, sid).get("output") or {}).get("output", {})
def approve(r):
    st = next(x for x in r["stepStates"] if x["status"] == "waiting_approval"); sa, ba = a("POST", f"/v1/actions/{st['output']['approvalActionId']}/approve", {})
    for _ in range(90):  # the run resumes asynchronously: wait until the approved step has moved on
        r = get(r["id"])
        if step(r, st["id"])["status"] != "waiting_approval": break
        time.sleep(1)
    return wait(r["id"])

# Workflows page catalog and chat: "run NRx …" starts the playbook (multi-line notice included)
s, b = a("GET", "/v1/tc/workflows"); wl = (b or {}).get("workflows", [])
ok("workflows page lists NR0-NR7 and TC1-TC8 with approval steps marked", [w["code"] for w in wl] == [f"NR{i}" for i in range(8)] + [f"TC{i}" for i in range(1, 9)] and wl[1]["steps"][1]["approval"] is True, [w["code"] for w in wl])
s, b = a("POST", "/v1/chat/runs", {"threadId": "main", "prompt": "run NR1\n" + NOTICE.replace("ITBA/AST", "ITBA/CHT")})
card = next((c["card"] for c in (b or {}).get("message", {}).get("cards", []) if c.get("card", {}).get("kind") == "workflow_run"), {})
ok("chat 'run NR1' + pasted notice starts NR1 and waits for the CA", card.get("runId") and wait(card["runId"])["status"] == "waiting_approval", json.dumps(b)[:300])
if card.get("runId"): a("POST", f"/v1/workflow-runs/{card['runId']}/cancel", {})

# NR1 intake
r = start("NR1", "run NR1 Notice intake\n" + NOTICE)
o = out(r, "read"); ok("NR1 reads the notice, then waits for the CA", r["status"] == "waiting_approval" and o.get("section") == "142(1)" and o.get("ready") and len(o["issues"]) == 3, (r["status"], o))
s, b = a("POST", "/v1/agent/tools/tax_register_notice/execute", {"input": {"text": NOTICE, "approvalActionId": "action_fake"}}); ok("register without the CA confirmation -> 403", s == 403, s)
r = approve(r); reg = out(r, "register"); ref = (reg.get("case") or {}).get("ref")
ok("NR1 after CA confirmation registers the case", r["status"] == "succeeded" and ref and reg["case"]["section"] == "142(1)", (r["status"], step(r, "register")))
n = next(x for x in a("GET", "/v1/tax/notices")[1]["notices"] if x["ref"] == ref)
ok("registered case keeps the intake checkpoint and 3 points", n["intake"]["checkpoint"]["identity"] is True and len(n["issues"]) == 3, n.get("intake"))
r = approve(start("NR1", "run NR1 Notice intake\n" + NOTICE)); ok("same notice (DIN) twice -> the second run stops, no duplicate case", r["status"] == "failed" and "already registered" in json.dumps(r), (r["status"], r.get("error")))

# NR2 missing documents
r = start("NR2", f"run NR2 {ref}"); r = approve(r); q = out(r, "request")
ok("NR2 finds evidence, CA agrees, upload link created (not sent)", r["status"] == "succeeded" and q.get("request", {}).get("path", "").startswith("/r/"), (r["status"], step(r, "request")))

# NR3 Tax notice reply
r = start("NR3", "", {"notice": ref}); ok("NR3 waits for the CA strategy review", r["status"] == "waiting_approval", r["status"])
r = approve(r); ok("NR3 validates the strategy and drafts", r["status"] == "succeeded", (r["status"], r.get("error")))
def case(): return next(x for x in a("GET", "/v1/tax/notices")[1]["notices"] if x["ref"] == ref)
for _ in range(240):
    if case().get("draft") and case()["status"] not in ("Drafting",): break
    time.sleep(1)
v1 = case()["draft"]["version"]; ok("draft v1 exists", v1 == 1, case()["draft"])

# NR5 return & redraft
r = approve(start("NR5", f"run NR5 {ref} task: state the bank deposits are sales receipts"))
ok("NR5 returns the draft with the CA's task", r["status"] == "succeeded", (r["status"], r.get("error")))
for _ in range(240):
    c = case()
    if c["draft"]["version"] > v1 and c["status"] != "Drafting": break
    time.sleep(1)
ok("Helm redrafts as version 2 (round 1)", c["draft"]["version"] == 2 and c.get("rounds") == 1, (c["draft"].get("version"), c.get("rounds")))
r = approve(start("NR5", f"run NR5 {ref}")); ok("NR5 without a task stops with a clear message", r["status"] == "failed" and "task" in json.dumps(r).lower(), r.get("error"))

# NR4 approve & lock (wait for the redraft to finish first)
for _ in range(240):
    if case()["status"] != "Drafting": break
    time.sleep(1)
s, b = a("POST", "/v1/agent/tools/tax_approve_reply/execute", {"input": {"notice": ref, "approvalActionId": "action_fake"}}); ok("approve without the CA step -> 403", s == 403, s)
r = approve(start("NR4", f"run NR4 {ref} exception: remaining documents to be furnished at the hearing"))
ok("NR4 approves and locks (with recorded exception when checks fail)", r["status"] == "succeeded" and case()["status"] == "Approved", (r["status"], r.get("error"), case()["status"]))

# NR6 submission
r = start("NR6", f"run NR6 {ref} ack: ITBA/COM/F/17/2026-27/{ts[-10:]}, date: {datetime.date.today().isoformat()}")
if r["status"] == "failed": ok("NR6 checklist", False, r.get("error"))
else:
    ok("NR6 checklist passes, waits for the CA", r["status"] == "waiting_approval", r["status"])
    r = approve(r); ok("NR6 records the submission with the acknowledgement", r["status"] == "succeeded" and case()["status"] == "Submitted" and case()["submission"]["ackNumber"].endswith(ts[-10:]), (r["status"], r.get("error")))

# Case Workflow tab (route): NR workflows only; a submitted case only takes NR7
s, b = a("GET", f"/v1/tax/notices/{case()['id']}/workflows"); lst = [p["code"] for p in b["playbooks"]]
ok("case lists NR0, NR2-NR7 (no intake, no TC)", lst == ["NR0", "NR2", "NR3", "NR4", "NR5", "NR6", "NR7"], lst)
s, _ = a("POST", f"/v1/tax/notices/{case()['id']}/workflows", {"playbookId": codes["TC2"]}); ok("a TC workflow cannot start on a notice", s == 400, s)
s, _ = a("POST", f"/v1/tax/notices/{case()['id']}/workflows", {"playbookId": codes["NR4"]}); ok("submitted case refuses NR4", s == 409, s)
# NR7 follow-up
nd = (datetime.date.today() + datetime.timedelta(days=30)).isoformat()
s, b = a("POST", f"/v1/tax/notices/{case()['id']}/workflows", {"playbookId": codes["NR7"], "text": f"outcome: Hearing scheduled, next date: {nd}, note: bring bank statements"}); r = approve(wait(b["run"]["id"]))
c = case(); ok("NR7 records the hearing; its date becomes the deadline", r["status"] == "succeeded" and c["status"] == "Hearing scheduled" and c["deadline"] == nd, (r["status"], r.get("error"), c["status"], c["deadline"]))
r = approve(start("NR7", f"run NR7 {ref} outcome: maybe later")); ok("unknown outcome refused", r["status"] == "failed", r["status"])

# NR0 end to end on a second notice
N2 = NOTICE.replace(f"/{ts[-8:]}", f"/9{ts[-7:]}")
r2 = approve(start("NR1", "run NR1 Notice intake\n" + N2)); ref2 = out(r2, "register")["case"]["ref"]
r = start("NR0", f"run NR0 {ref2} exception: documents listed as to be furnished")
ok("NR0 waits for the strategy review", r["status"] == "waiting_approval" and step(r, "ca_review")["status"] == "waiting_approval", r["status"])
r = approve(r); ok("NR0 drafts, then waits for the CA to approve the draft", r["status"] == "waiting_approval" and step(r, "ca_approve")["status"] == "waiting_approval", (r["status"], r.get("error")))
for _ in range(240):
    if next(x for x in a("GET", "/v1/tax/notices")[1]["notices"] if x["ref"] == ref2)["status"] != "Drafting": break
    time.sleep(1)
r = approve(r); c2 = next(x for x in a("GET", "/v1/tax/notices")[1]["notices"] if x["ref"] == ref2)
ok("NR0 ends with the reply approved and locked", r["status"] == "succeeded" and c2["status"] == "Approved", (r["status"], r.get("error"), c2["status"]))

print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
