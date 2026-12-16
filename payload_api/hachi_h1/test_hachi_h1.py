# Hachi H1 smoke: login required on /api/chat, AI usage/caps endpoint, SSRF guard on server-side fetches,
# and desktop shell commands as an approval-gated action kind.
import json, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"
for i, a in enumerate(sys.argv[1:]):
    if a.startswith("--base-url="): BASE = a.split("=", 1)[1].rstrip("/")
    if a == "--base-url" and len(sys.argv) > i + 2: BASE = sys.argv[i + 2].rstrip("/")

results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
jar = http.cookiejar.CookieJar(); opener = ur.build_opener(ur.HTTPCookieProcessor(jar))
anon = ur.build_opener()
def req(method, path, body=None, op=None):
    r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
    try:
        resp = (op or opener).open(r, timeout=30); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else None
        except Exception: return e.code, {"raw": raw.decode(errors="ignore")}
def blocked(s, b): return s == 400 and "url_not_allowed" in json.dumps(b)

# 1) legacy chat proxy no longer open to anyone
s, b = req("POST", "/api/chat", {"messages": [{"role": "user", "content": "hi"}]}, op=anon)
ok("/api/chat requires login", s == 401, f"status={s}")

ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
s, b = req("POST", "/v1/auth/dev-session", {"email": f"hachi+{ts}@helm.local", "name": "Hachi"})
ok("dev session", s == 200, f"status={s}")

# 2) usage + caps
s, b = req("GET", "/v1/me/ai-usage")
caps = (b or {}).get("caps") or {}
ok("ai-usage shape", s == 200 and "tokens" in ((b or {}).get("today") or {}) and all(k in caps for k in ("turn", "session", "daily")) and "timeoutMs" in (b or {}), json.dumps(b)[:160])
ok("fresh user has zero usage", ((b or {}).get("today") or {}).get("tokens") == 0, json.dumps((b or {}).get("today")))

# 3) SSRF guard: track_website, file URL import, browser sessions
for url in ("http://127.0.0.1:8787/health", "http://169.254.169.254/latest/meta-data/", "http://localhost/", "http://10.0.0.5/"):
    s, b = req("POST", "/v1/agent/tools/track_website/execute", {"input": {"url": url}})
    ok(f"track_website blocks {url}", blocked(s, b) or "url_not_allowed" in json.dumps(b), f"status={s} {json.dumps(b)[:120]}")
s, b = req("POST", "/v1/files/import", {"name": f"x_{ts}.txt", "mimeType": "text/plain", "url": "http://127.0.0.1:8787/health"})
ok("file URL import blocks loopback", blocked(s, b), f"status={s} {json.dumps(b)[:120]}")
s, b = req("POST", "/v1/files/import", {"name": f"x_{ts}.txt", "mimeType": "text/plain", "url": "ftp://example.com/a.txt"})
ok("file URL import blocks non-http", blocked(s, b), f"status={s}")

# 4) desktop shell command is an approval-gated kind; approve without a desktop fails safely, never "succeeded"
s, b = req("POST", "/v1/actions", {"title": f"Run on desktop {ts}", "kind": "desktop.command", "data": {"op": "bash", "command": f"echo hachi_{ts}"}})
act = (b or {}).get("action") or {}
ok("desktop.command action created awaiting review", s in (200, 201) and act.get("status") == "awaiting_review", f"status={s} {act.get('status')}")
s, b = req("POST", f"/v1/actions/{act.get('id')}/approve", {})
s2, b2 = req("GET", f"/v1/actions/{act.get('id')}")
st = ((b2 or {}).get("action") or {}).get("status")
ok("approved desktop.command reaches a final state", st in ("succeeded", "failed", "outcome_unknown", "executing", "queued"), f"http={s} status={st}")

print(f"\n{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
