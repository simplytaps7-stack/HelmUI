# Workflows end to end: governance on KDE shell steps, Harness 2 self-improvement of a failed playbook,
# human publish, direct run with live approval pause, full audit record, and the scheduled auto-runner.
import json, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"
for i, a in enumerate(sys.argv[1:]):
    if a.startswith("--base-url="): BASE = a.split("=", 1)[1].rstrip("/")
    if a == "--base-url" and len(sys.argv) > i + 2: BASE = sys.argv[i + 2].rstrip("/")

results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
jar = http.cookiejar.CookieJar(); opener = ur.build_opener(ur.HTTPCookieProcessor(jar))
def req(method, path, body=None):
    r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
    try:
        resp = opener.open(r, timeout=90); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else None
        except Exception: return e.code, {"raw": raw.decode(errors="ignore")}
def create(name, steps):
    s, b = req("POST", "/v1/playbooks", {"name": name, "description": "h2 workflow test", "steps": steps}); return ((b or {}).get("playbook") or {}).get("id")
def start(pid, version=None):
    s, b = req("POST", f"/v1/playbooks/{pid}/runs", {"version": version or 1, "input": {}}); return ((b or {}).get("run") or {}).get("id")
def wait(rid, until=("succeeded", "failed", "cancelled", "waiting_approval"), tries=60):
    run = {}
    for _ in range(tries):
        s, b = req("GET", f"/v1/workflow-runs/{rid}"); run = (b or {}).get("run") or {}
        if run.get("status") in until: break
        time.sleep(0.5)
    return run
def audit(rid): s, b = req("GET", f"/v1/workflow-runs/{rid}/audit"); return (b or {}).get("audit") or {}
def versions(pid): s, b = req("GET", f"/v1/playbooks/{pid}/versions"); return (b or {}).get("versions") or []
def step(run, sid): return next((x for x in run.get("stepStates") or [] if x.get("id") == sid), {})

ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
s, _ = req("POST", "/v1/auth/dev-session", {"email": f"wfh2+{ts}@helm.local", "name": "WFH2"})
ok("dev session", s == 200)

# 1) Governance: a KDE shell step never runs without approval.
pid = create(f"kde shell {ts}", [{"id": "k1", "kind": "desktop", "title": "Shell on KDE", "inputs": {"action": "bash", "command": "echo hi"}}])
run = wait(start(pid))
ok("KDE shell step pauses for approval", run.get("status") == "waiting_approval" and step(run, "k1").get("status") == "waiting_approval", run.get("status"))

# 2) A flawed workflow fails; Harness 2 improves it automatically.
flawed = [
    {"id": "c1", "kind": "condition", "title": "Start", "inputs": {"expression": "true"}},
    {"id": "a1", "kind": "api", "title": "Goals", "inputs": {"tool": "list_goal", "input": {}}, "dependsOn": ["c1"]},
    {"id": "a2", "kind": "api", "title": "Follow-up task", "inputs": {"tool": "create_task", "input": {"title": f"H2 workflow follow-up {ts}"}}, "dependsOn": ["a1"]},
    {"id": "a3", "kind": "api", "title": "Tasks", "inputs": {"tool": "list_tasks", "input": {}}, "dependsOn": ["ghost"]},
]
pid = create(f"weekly review flow {ts}", flawed)
rid = start(pid); run = wait(rid, ("succeeded", "failed", "cancelled"))
ok("flawed run fails at the misspelled tool", run.get("status") == "failed" and step(run, "a1").get("status") == "failed", f"{run.get('status')} {str(run.get('error'))[:60]}")
imp = None
for _ in range(180):
    imp = next((e["data"] for e in audit(rid).get("timeline") or [] if e["event"] == "harness2.improvement"), None)
    if imp: break
    time.sleep(0.5)
if imp:
    print("      baseline", imp["baseline"]["score"], "| probes:", [(c["edit"], c["score"]) for c in imp["candidates"]], "| best:", imp["best"])
ok("failed run triggered Harness 2 automatically", imp and imp.get("trigger") == "failed_run" and imp.get("outcome") == "adopted_pending_review", json.dumps({k: (imp or {}).get(k) for k in ("trigger", "outcome", "adoptedVersion")}))
v2 = next((v for v in versions(pid) if v.get("version") == (imp or {}).get("adoptedVersion")), {})
s, b = req("GET", f"/v1/playbooks/{pid}/versions/{(imp or {}).get('adoptedVersion')}"); v2full = ((b or {}).get("version") or {})
steps2 = {x["id"]: x for x in v2full.get("steps") or []}
print("      v2:", [(x["id"], (x.get("inputs") or {}).get("tool"), x.get("dependsOn"), x.get("requiresApproval")) for x in v2full.get("steps") or []])
ok("v2 fixes: tool name, broken link, approval on change", (steps2.get("a1", {}).get("inputs") or {}).get("tool") == "list_goals" and all(d in steps2 for x in steps2.values() for d in (x.get("dependsOn") or [])) and steps2.get("a2", {}).get("requiresApproval") is True)
ok("v2 is a draft, not live", v2full.get("status") == "draft", v2full.get("status"))

# 3) Human publishes; run directly (no chat, no model calls); approval pause is live; then it completes.
s, _ = req("POST", f"/v1/playbooks/{pid}/versions/{imp['adoptedVersion']}/publish", {})
ok("human publishes v2", s == 200, f"status={s}")
rid2 = start(pid, imp["adoptedVersion"]); run2 = wait(rid2)
aid = (step(run2, "a2").get("output") or {}).get("approvalActionId")
ok("v2 run pauses before the data-changing step", run2.get("status") == "waiting_approval" and aid, run2.get("status"))
req("POST", f"/v1/actions/{aid}/approve", {})
run2 = wait(rid2, ("succeeded", "failed", "cancelled"))
ok("v2 completes after approval", run2.get("status") == "succeeded", f"{run2.get('status')} {run2.get('error')}")

# 4) Audit record of the run.
a = audit(rid2); ev = [e["event"] for e in a.get("timeline") or []]
print("      audit timeline:", ev)
ok("audit: who/how/version", a.get("run", {}).get("trigger") == "manual" and a["run"].get("playbookVersion") == imp["adoptedVersion"] and a["run"].get("requestedBy"))
ok("audit: run + step + approval events in order", all(x in ev for x in ["run.queued", "step.waiting_approval", "created", "approved", "step.succeeded", "run.succeeded"]) and ev.index("approved") < ev.index("run.succeeded"))
ok("audit: zero model tokens for the deterministic run", a.get("modelUsage", {}).get("tokens") == 0 and len(a.get("approvals") or []) == 1)

# 5) Desktop step that failed in a real run gets a wait step (marked as needing a real run).
pid3 = create(f"kde click {ts}", [{"id": "d1", "kind": "desktop", "title": "Click Save", "inputs": {"action": "click", "x": 100, "y": 200}}])
rid3 = start(pid3); run3 = wait(rid3, ("succeeded", "failed", "cancelled"))
imp3 = None
for _ in range(180):
    imp3 = next((e["data"] for e in audit(rid3).get("timeline") or [] if e["event"] == "harness2.improvement"), None)
    if imp3: break
    time.sleep(0.5)
s, b = req("GET", f"/v1/playbooks/{pid3}/versions/2"); st3 = [(x["id"], (x.get("inputs") or {}).get("action")) for x in ((b or {}).get("version") or {}).get("steps") or []]
ok("failed KDE click -> wait inserted, flagged needs real run", run3.get("status") == "failed" and st3 == [("d1_wait", "wait"), ("d1", "click")] and (imp3 or {}).get("best", {}).get("needsRealRun") is True, f"run={run3.get('status')} v2={st3}")

# 6) Manual improve on a healthy run changes nothing.
s, b = req("POST", f"/v1/workflow-runs/{rid2}/improve", {})
ok("healthy run: no change adopted", s == 200 and ((b or {}).get("improvement") or {}).get("outcome") == "no_improvement", ((b or {}).get("improvement") or {}).get("outcome"))

# 7) Scheduled auto-runner: published playbook runs by itself; unpublished one is skipped.
pid4 = create(f"every minute {ts}", [{"id": "c", "kind": "condition", "title": "ok", "inputs": {"expression": "true"}}])
req("POST", f"/v1/playbooks/{pid4}/versions/1/publish", {})
pid5 = create(f"unpublished {ts}", [{"id": "c", "kind": "condition", "title": "ok", "inputs": {"expression": "true"}}])
s, b = req("PUT", f"/v1/playbooks/{pid4}/schedule", {"everyMinutes": 1}); req("PUT", f"/v1/playbooks/{pid5}/schedule", {"everyMinutes": 1})
ok("schedule saved", s == 200 and ((b or {}).get("schedule") or {}).get("everyMinutes") == 1)
sched = None
for _ in range(90):
    s, b = req("GET", f"/v1/playbooks/{pid4}/runs")
    sched = next((r for r in (b or {}).get("runs") or [] if r.get("trigger") == "schedule"), None)
    if sched and sched.get("status") == "succeeded": break
    time.sleep(1)
ok("auto-runner ran the published playbook", sched and sched.get("status") == "succeeded", json.dumps({k: (sched or {}).get(k) for k in ("trigger", "status")}))
s, b = req("GET", f"/v1/playbooks/{pid5}"); m5 = (((b or {}).get("playbook") or {}).get("metadata") or {}).get("schedule") or {}
s, b = req("GET", f"/v1/playbooks/{pid5}/runs")
ok("unpublished playbook is not auto-run", not ((b or {}).get("runs")) and m5.get("lastSkipReason") == "no_published_version", json.dumps(m5)[:120])
req("PUT", f"/v1/playbooks/{pid4}/schedule", {"everyMinutes": None}); req("PUT", f"/v1/playbooks/{pid5}/schedule", {"everyMinutes": None})

s, b = req("GET", "/v1/procedure-skills/harness2/lessons")
ok("workflow lessons join the shared pool", ((b or {}).get("stats") or {}).get("fix_broken_dependency", {}).get("helped", 0) >= 1, json.dumps((b or {}).get("stats"))[:160])

print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
