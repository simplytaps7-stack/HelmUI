# Real Estate leads smoke: create, validate, list+stats, stage change (logged to Activity), user isolation, delete.
import json, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"
for i, a in enumerate(sys.argv[1:]):
    if a.startswith("--base-url="): BASE = a.split("=", 1)[1].rstrip("/")
    if a == "--base-url" and len(sys.argv) > i + 2: BASE = sys.argv[i + 2].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try:
            resp = opener.open(r, timeout=30); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
ok("dev session A", a("POST", "/v1/auth/dev-session", {"email": f"lead-a+{ts}@helm.local", "name": "A"})[0] == 200)
ok("dev session B", b("POST", "/v1/auth/dev-session", {"email": f"lead-b+{ts}@helm.local", "name": "B"})[0] == 200)
s, body = a("GET", "/v1/re/leads"); ok("empty list", s == 200 and body["leads"] == [] and body["stats"]["total"] == 0, s)
s, _ = a("POST", "/v1/re/leads", {"name": ""}); ok("name required -> 400", s == 400, s)
s, _ = a("POST", "/v1/re/leads", {"name": "X", "stage": "bogus"}); ok("bad stage -> 400", s == 400, s)
s, _ = a("POST", "/v1/re/leads", {"name": "X", "email": "not-an-email"}); ok("bad email -> 400", s == 400, s)
s, body = a("POST", "/v1/re/leads", {"name": "Ananya Rao", "phone": "+91 90000 00000", "interest": "3 BHK · Whitefield", "budget": "₹1.8 Cr", "source": "referral"})
lead = (body or {}).get("lead") or {}; ok("create lead", s == 201 and lead.get("stage") == "new" and lead.get("interest") == "3 BHK · Whitefield", s)
a("POST", "/v1/re/leads", {"name": "Siddharth Mehta", "interest": "Villa · Sarjapur", "stage": "follow_up"})
s, body = a("GET", "/v1/re/leads"); st = body["stats"]
ok("list + stats", s == 200 and st["total"] == 2 and st["active"] == 2 and st["stages"]["follow_up"] == 1, st)
s, body = a("PATCH", f"/v1/re/leads/{lead.get('id')}", {"stage": "viewing"}); ok("stage change", s == 200 and body["lead"]["stage"] == "viewing", s)
s, body = a("GET", "/v1/activity"); text = json.dumps(body)
ok("stage change logged to Activity", "Lead stage" in text and "new" in text and "viewing" in text)
s, body = b("GET", "/v1/re/leads"); ok("user B sees none of A's leads", s == 200 and body["stats"]["total"] == 0)
s, _ = b("PATCH", f"/v1/re/leads/{lead.get('id')}", {"stage": "lost"}); ok("user B cannot edit A's lead -> 404", s == 404, s)
s, _ = b("DELETE", f"/v1/re/leads/{lead.get('id')}"); ok("user B cannot delete A's lead -> 404", s == 404, s)
s, _ = a("DELETE", f"/v1/re/leads/{lead.get('id')}"); ok("owner delete", s == 200, s)
s, body = a("GET", "/v1/re/leads"); ok("deleted lead gone", body["stats"]["total"] == 1)
print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
