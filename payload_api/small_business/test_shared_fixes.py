# Fixes shared from the other branches: startup report, "main" thread alias for sessions, push subscription rules, Google callback, live run card, template inputs.
import http.cookiejar, json, sys, urllib.error, urllib.parse, urllib.request as ur
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8787").rstrip("/")
bad = []
def ok(name, cond, detail=""):
    print(("PASS" if cond else "FAIL") + "  " + name + (f" :: {detail}" if detail and not cond else ""))
    if not cond: bad.append(name)
class NoRedirect(ur.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
op = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()), NoRedirect())
def req(method, path, body=None, opener=op):
    r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
    try: res = opener.open(r, timeout=60)
    except urllib.error.HTTPError as e: res = e
    raw = res.read().decode()
    try: return res.status, json.loads(raw), res.headers
    except ValueError: return res.status, raw, res.headers

ok("ready reports missing settings, names only", isinstance(req("GET", "/v1/ready")[1].get("notConfigured"), list))
ok("demo login is not available", req("POST", "/v1/auth/demo-session", {"role": "agent"})[0] == 404)
st, _, h = req("GET", "/v1/auth/google/callback?state=x&code=y")
ok("Google callback without the state cookie is refused and returns to the app", st == 302 and "auth_error=" in h["Location"], f"{st} {h.get('Location')}")
ok("push subscribe needs login", req("POST", "/v1/notifications/push/subscribe", {}, ur.build_opener())[0] == 401)
req("POST", "/v1/auth/dev-session", {"email": "shared-fixes@example.com"})
sub = lambda u: req("POST", "/v1/notifications/push/subscribe", {"endpoint": u, "keys": {"p256dh": "A" * 87, "auth": "B" * 22}})[0]
ok("push refuses a private address", sub("https://169.254.169.254/x") == 400)
ok("push refuses plain http", sub("http://1.1.1.1/x") == 400)
ok("push accepts a public https endpoint", sub("https://1.1.1.1/shared-fixes") == 201)
ok("push unsubscribe", req("POST", "/v1/notifications/push/unsubscribe", {"endpoint": "https://1.1.1.1/shared-fixes"})[0] == 200)
st, b, _ = req("POST", "/v1/computer/sessions", {"threadId": "main", "title": "t"})
ok("computer session accepts the main chat", st != 404, f"{st} {b}")

steps = [{"id": "a", "kind": "api", "title": "A", "inputs": {"tool": "create_task", "input": {"title": "First", "prompt": "p"}}},
         {"id": "b", "kind": "api", "title": "B", "dependsOn": ["a"], "inputs": {"tool": "create_task", "input": {"title": "After {{steps.a.output.output.task.title}}", "prompt": "p"}}},
         {"id": "c", "kind": "approval", "title": "Review", "dependsOn": ["b"], "inputs": {}}]
st, b, _ = req("POST", "/v1/playbooks", {"name": "Shared fixes check", "description": "test", "steps": steps})
pid = b["playbook"]["id"]
st, b, _ = req("POST", "/v1/chat/runs", {"threadId": "main", "prompt": "run Shared fixes check"})
cards = b["message"]["cards"]
run_id = next((c["card"]["runId"] for c in cards if c.get("card", {}).get("kind") == "workflow_run"), None)
ok("chat shows a live run card", bool(run_id), str(cards)[:200])
_, b, _ = req("GET", f"/v1/workflow-runs/{run_id}")
states = {s["id"]: s for s in b["run"]["stepStates"]}
ok("a step can use an earlier step's result", states["b"]["output"]["output"]["task"]["title"] == "After First", str(states["b"])[:200])
ok("the run waits for approval", states["c"]["status"] == "waiting_approval", states["c"]["status"])
sys.exit(1 if bad else 0)
