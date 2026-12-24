# Shared helpers for the education smokes (standard library only).
import json, sys, datetime, time, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"
for i, a in enumerate(sys.argv[1:]):
    if a.startswith("--base-url="): BASE = a.split("=", 1)[1].rstrip("/")
    if a == "--base-url" and len(sys.argv) > i + 2: BASE = sys.argv[i + 2].rstrip("/")
results = []
TS = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + ("" if cond or detail == "" else f" :: {str(detail)[:600]}"))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None, headers=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **(headers or {})}, method=method)
        try:
            resp = opener.open(r, timeout=90); raw = resp.read(); code = resp.status
        except urllib.error.HTTPError as e: raw = e.read(); code = e.code
        try: return code, json.loads(raw) if raw else None
        except Exception: return code, raw.decode("utf-8", "replace")
    return req
def login(name, role):
    c = client(); email = f"{name}+{TS}@helm.local"
    s, b = c("POST", "/v1/auth/dev-session", {"email": email, "name": name.title(), "role": role})
    ok(f"dev session: {name} ({role})", s == 200, b)
    c.email = email; return c
def at(**delta): return (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(**delta)).strftime("%Y-%m-%dT%H:%M:%SZ")
def code(b): return ((b or {}).get("error") or {}).get("code") if isinstance(b, dict) else None
def tool(c, name, inp=None, key=None):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp or {}, **({"idempotencyKey": key} if key else {})}); return s, (b or {}).get("output", b) if s == 200 else b
def finish():
    print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if results and all(results) else 1)
