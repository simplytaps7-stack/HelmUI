# Governance smoke: destructive workflow steps (script / file mutation) pause for a human approval
# bound to their exact inputs; deny stops them; approve/deny cannot both win; paths cannot escape the workspace.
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
        resp = opener.open(r, timeout=30); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else None
        except Exception: return e.code, {"raw": raw.decode(errors="ignore")}

def run_playbook(name, steps):
    s, b = req("POST", "/v1/playbooks", {"name": name, "description": "governance", "steps": steps})
    pb = (b or {}).get("playbook") or {}
    s, b = req("POST", f"/v1/playbooks/{pb.get('id')}/runs", {"version": pb.get("latestVersion") or 1, "input": {}})
    return ((b or {}).get("run") or {}).get("id")
def wait(run_id, until=("succeeded", "failed", "cancelled", "waiting_approval"), tries=40):
    run = {}
    for _ in range(tries):
        s, b = req("GET", f"/v1/workflow-runs/{run_id}"); run = (b or {}).get("run") or {}
        if run.get("status") in until: break
        time.sleep(0.5)
    return run
def step(run, sid): return next((x for x in (run.get("stepStates") or []) if x.get("id") == sid), {})

ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
s, b = req("POST", "/v1/auth/dev-session", {"email": f"gov+{ts}@helm.local", "name": "Gov"})
ok("dev session", s == 200, f"status={s}")

# 1) script step pauses; approval is bound to the command; deny fails the run without executing
marker = f"gov_{ts}"
rid = run_playbook(f"gov deny {ts}", [{"id": "s", "kind": "script", "title": "echo", "inputs": {"command": f"echo {marker}"}}])
run = wait(rid); st = step(run, "s"); aid = (st.get("output") or {}).get("approvalActionId")
ok("script waits for approval", run.get("status") == "waiting_approval" and aid, f"status={run.get('status')}")
s, b = req("GET", f"/v1/actions/{aid}"); data = ((b or {}).get("action") or {}).get("data") or {}
ok("approval bound to command", (data.get("stepInputs") or {}).get("command") == f"echo {marker}", json.dumps(data.get("stepInputs")))
s, b = req("POST", f"/v1/actions/{aid}/deny", {})
run = wait(rid, ("succeeded", "failed", "cancelled")); st = step(run, "s")
ok("deny fails run, command not run", run.get("status") == "failed" and marker not in json.dumps(st.get("output") or {}), f"status={run.get('status')}")
s, b = req("POST", f"/v1/actions/{aid}/approve", {})
s2, b2 = req("GET", f"/v1/actions/{aid}")
ok("approve after deny cannot flip it", s in (200, 409) and ((b2 or {}).get("action") or {}).get("status") == "denied", f"http={s} now={((b2 or {}).get('action') or {}).get('status')}")

# 2) approve runs the exact command
rid = run_playbook(f"gov approve {ts}", [{"id": "s", "kind": "script", "title": "echo", "inputs": {"command": f"echo {marker}"}}])
run = wait(rid); aid = (step(run, "s").get("output") or {}).get("approvalActionId")
s, b = req("POST", f"/v1/actions/{aid}/approve", {})
run = wait(rid, ("succeeded", "failed", "cancelled")); out = step(run, "s").get("output") or {}
ok("approved script executes", run.get("status") == "succeeded" and marker in str(out.get("stdout")), f"status={run.get('status')} stdout={str(out.get('stdout')).strip()[:40]}")
s, b = req("POST", f"/v1/actions/{aid}/deny", {})
s2, b2 = req("GET", f"/v1/actions/{aid}")
ok("deny after approve cannot flip it", s in (200, 409) and ((b2 or {}).get("action") or {}).get("status") == "succeeded", f"http={s} now={((b2 or {}).get('action') or {}).get('status')}")

# 3) file reads run freely; file writes pause
rid = run_playbook(f"gov file {ts}", [
    {"id": "r", "kind": "file", "title": "exists", "inputs": {"operation": "exists", "path": "package.json"}},
    {"id": "w", "kind": "file", "title": "write", "inputs": {"operation": "write", "path": f"data/gov_{ts}.txt", "content": "x"}, "dependsOn": ["r"]}])
run = wait(rid)
ok("file read runs without approval", step(run, "r").get("status") == "succeeded", step(run, "r").get("status"))
ok("file write waits for approval", run.get("status") == "waiting_approval" and step(run, "w").get("status") == "waiting_approval", f"status={run.get('status')}")

# 4) workspace escape via sibling-prefix path is blocked
rid = run_playbook(f"gov path {ts}", [{"id": "p", "kind": "file", "title": "escape", "inputs": {"operation": "exists", "path": "../api-evil/x"}}])
run = wait(rid, ("succeeded", "failed", "cancelled"))
ok("sibling-prefix path blocked", run.get("status") == "failed" and "inside workspace" in str(step(run, "p").get("error")), str(step(run, "p").get("error"))[:80])

print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
