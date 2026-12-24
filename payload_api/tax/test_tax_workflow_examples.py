# Examples + demo data for every tax workflow, end to end from chat on a fresh account:
# "generate demo data" -> "run NRx" alone returns a filled example -> its Run button prompt runs the playbook -> CA approves -> next stage.
import json, os, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787"); results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:500]}" if detail and not cond else ""))
opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def a(method, path, body=None):
    r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
    try: resp = opener.open(r, timeout=120); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else None
        except Exception: return e.code, None
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a("POST", "/v1/auth/dev-session", {"email": f"ex+{ts}@helm.local", "name": "Demo CA"})
def chat(prompt):
    s, b = a("POST", "/v1/chat/runs", {"threadId": "main", "prompt": prompt}); m = (b or {}).get("message", {})
    cards = [c["card"] for c in m.get("cards", []) if c.get("type") == "ui"]; return m.get("text", ""), cards
def btn(cards, bid): return next((x for c in cards if c["kind"] == "buttons" for x in c["buttons"] if x["id"] == bid), None)
def get(rid): return a("GET", f"/v1/workflow-runs/{rid}")[1]["run"]
def wait(rid, t=90):
    for _ in range(t):
        r = get(rid)
        if r["status"] in ("waiting_approval", "succeeded", "failed"): return r
        time.sleep(1)
    return r
def approve_all(r):
    while r["status"] == "waiting_approval":
        st = next(x for x in r["stepStates"] if x["status"] == "waiting_approval"); a("POST", f"/v1/actions/{st['output']['approvalActionId']}/approve", {})
        for _ in range(90):
            r = get(r["id"])
            if next(x for x in r["stepStates"] if x["id"] == st["id"])["status"] != "waiting_approval": break
            time.sleep(1)
        r = wait(r["id"])
    return r
def run_example(code):
    text, cards = chat(f"run {code}"); b = btn(cards, "ex-run")
    if not b: return None, text
    _, cards = chat(b["prompt"]); card = next((c for c in cards if c["kind"] == "workflow_run"), None)
    return (wait(card["runId"]) if card else None), b["prompt"]
def notice(ref): return next(x for x in a("GET", "/v1/tax/notices")[1]["notices"] if x["ref"] == ref)

text, cards = chat("run NR6"); ok("fresh account: NR6 example says no case at that stage, offers demo data", btn(cards, "ex-demo") and "No case" in text, text)
text, cards = chat("generate demo data"); ref = (btn(cards, "ex-nr2") or {}).get("prompt", "").split()[-1]
ok("'generate demo data' creates a notice and a client with try-it buttons", ref.startswith("NTC-") and "Demo data created" in text, text)
n = notice(ref); ok("demo notice has 3 points and a deadline in 15 days", len(n["issues"]) == 3 and n["deadline"] == (datetime.date.today() + datetime.timedelta(days=15)).isoformat(), (len(n["issues"]), n["deadline"]))
s, b = a("GET", "/v1/tc/clients"); ok("demo client registered", any("Demo Bistro" in c["title"] for c in b["clients"]), b)
s, b = a("GET", "/v1/tc/workflows/NR1/example"); ok("NR1 example is a full notice text", b["text"].startswith("run NR1\n") and "DIN:" in b["text"], b)
s, b = a("GET", "/v1/tc/workflows/NR6/example"); ok("NR6 example waits for an approved reply", b["text"] is None and "NR4" in b["note"], b)

r, p = run_example("NR1"); r = approve_all(r) if r else r; ok("NR1 example (pasted demo notice) registers a case after the CA confirms", r and r["status"] == "succeeded", (p[:80] if p else p, r and r.get("error")))
r, p = run_example("NR3"); ok("NR3 example picks an open notice and stops at the CA review", r and r["status"] == "waiting_approval", (p, r and r["status"]))
r = approve_all(r); ok("NR3 drafts the reply", r["status"] == "succeeded", r.get("error"))
ref3 = p.split()[2]
for _ in range(60):
    if notice(ref3)["draft"] and notice(ref3)["status"] != "Drafting": break
    time.sleep(1)
r, p = run_example("NR5"); r = approve_all(r) if r else r; ok("NR5 example (task: …) returns the draft for a redraft", r and r["status"] == "succeeded" and ref3 in p, (p, r and r.get("error")))
for _ in range(60):
    if notice(ref3)["status"] != "Drafting" and notice(ref3)["draft"]["version"] >= 2: break
    time.sleep(1)
r, p = run_example("NR4"); r = approve_all(r) if r else r; ok("NR4 example approves and locks the reply", r and r["status"] == "succeeded" and notice(ref3)["status"] == "Approved", (p, r and r.get("error"), notice(ref3)["status"]))
r, p = run_example("NR6"); r = approve_all(r) if r else r; ok("NR6 example (demo ack) records the submission", r and r["status"] == "succeeded" and notice(ref3)["status"] == "Submitted", (p, r and r.get("error")))
r, p = run_example("NR7"); r = approve_all(r) if r else r; ok("NR7 example records the hearing and moves the deadline", r and r["status"] == "succeeded" and notice(ref3)["status"] == "Hearing scheduled", (p, r and r.get("error")))
r, p = run_example("NR2"); r = approve_all(r) if r else r; ok("NR2 example creates the upload link", r and r["status"] == "succeeded", (p, r and r.get("error")))
r, p = run_example("NR0"); ok("NR0 example runs and stops at the strategy review", r and r["status"] == "waiting_approval", (p, r and r["status"], r and r.get("error")))
a("POST", f"/v1/workflow-runs/{r['id']}/cancel", {})
for code in ["TC1", "TC2", "TC3", "TC4", "TC6", "TC7"]:  # not approved: TC emails go out after approval
    r, p = run_example(code); ok(f"{code} example runs without missing facts (stops at approval or finishes)", r and r["status"] in ("waiting_approval", "succeeded"), (p, r and r["status"], r and r.get("error")))
    if r and r["status"] == "waiting_approval": a("POST", f"/v1/workflow-runs/{r['id']}/cancel", {})
text, cards = chat("run NR2 " + ref3); ok("a run command with details still runs directly (no example)", any(c["kind"] == "workflow_run" for c in cards), text[:200])
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
