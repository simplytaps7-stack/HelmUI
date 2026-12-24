# Shared by the Small Business tests: a signed-in client, chat, and waiting for a workflow run.
import http.cookiejar, json, os, subprocess, sys, time, urllib.error, urllib.request as ur
BASE = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--base-url=")), "http://localhost:8787").rstrip("/")
RUN = str(int(time.time() * 1000)); bad = []
def ok(name, cond, detail=""):
    print(("PASS" if cond else "FAIL") + "  " + name + (f" :: {detail}"[:700] if not cond else "")); cond or bad.append(name)
def done(): print(f"{len(bad)} failed" if bad else "ALL PASS"); sys.exit(1 if bad else 0)
def client(name, base=None, email=None):
    o = ur.build_opener(ur.ProxyHandler({}), ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def call(m, p, b=None):
        r = ur.Request((base or BASE) + p, data=None if b is None else json.dumps(b).encode(), headers={"Content-Type": "application/json"}, method=m)
        try: res = o.open(r, timeout=90)
        except urllib.error.HTTPError as e: res = e
        t = res.read().decode()
        try: return res.status, json.loads(t)
        except ValueError: return res.status, t
    call.email = email or f"sb-{name}-{RUN}@example.com"
    call.id = call("POST", "/v1/auth/dev-session", {"email": call.email, "name": name.title()})[1]["user"]["id"]
    def tool(_tool, _key=None, **i):
        st, b = call("POST", f"/v1/agent/tools/{_tool}/execute", {"input": i, **({"idempotencyKey": _key} if _key else {})})
        return (b.get("result") or b).get("output", b) if isinstance(b, dict) else {"error": b, "status": st}
    call.tool = tool
    def chat(text):
        th = call("POST", "/v1/threads", {})[1]["thread"]["id"]
        return call("POST", "/v1/chat/runs", {"threadId": th, "prompt": text})[1]
    call.chat = chat
    def run(code, prompt=""):
        st, b = call("POST", f"/v1/sb/workflows/{code}/run", {"prompt": prompt})
        return call.wait(b["runId"]) if st == 201 else b
    call.run = run
    def wait(rid):
        for _ in range(100):
            r = call("GET", f"/v1/workflow-runs/{rid}")[1]["run"]
            if r["status"] in ("succeeded", "failed", "cancelled", "waiting_approval") or any(s.get("status") == "waiting_approval" for s in r.get("stepStates") or []): return r
            time.sleep(.3)
        return r
    call.wait = wait
    call.actions = lambda: call("GET", "/v1/actions")[1]["actions"]
    return call
DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
def sql(q): return subprocess.run(["psql", DB, "-v", "ON_ERROR_STOP=1", "-qAtc", q], capture_output=True, text=True, check=True).stdout.strip()
