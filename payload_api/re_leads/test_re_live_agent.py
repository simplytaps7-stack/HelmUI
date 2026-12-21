# RE-M33 smoke: live voice agent settings (defaults, partial merge, validation) + LiveKit session token (explicit dispatch with owner/lead,
# foreign lead refused). Needs --base-url (:8787) running with LIVEKIT_* set (the local dev server keys are fine). Nothing external.
import json, os, subprocess, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error
from zoneinfo import ZoneInfo

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for x in sys.argv[1:]:
    if x.startswith("--base-url="): BASE = x.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def at():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=60); b = resp.read(); return resp.status, (json.loads(b) if b else None)
        except urllib.error.HTTPError as e:
            b = e.read()
            try: return e.code, json.loads(b) if b else None
            except Exception: return e.code, None
    return req
def sql(q): return subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True).stdout.strip()
import base64
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
def claims(jwt): p = jwt.split(".")[1]; return json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)))
u, other = at(), at()
me = u("POST", "/v1/auth/dev-session", {"email": f"m33+{ts}@helm.local", "name": "Lina Broker"})[1]["user"]
other("POST", "/v1/auth/dev-session", {"email": f"m33-o+{ts}@helm.local", "name": "Other"})
s, cfg = u("GET", "/v1/re/settings")
la = cfg["settings"]["liveAgent"]
ok("defaults present", la["name"] == "Sara" and la["interruptions"] is True and la["maxMinutes"] == 10 and "AI" in la["greeting"], la)
ok("channel status reported", cfg["channels"].get("liveAgent") in ("configured", "not_configured"), cfg["channels"].get("liveAgent"))
s, cfg = u("PATCH", "/v1/re/settings", {"liveAgent": {"name": "Omar", "voice": "troy", "interruptions": False}})
la = cfg["settings"]["liveAgent"]
ok("partial update merges", s == 200 and la["name"] == "Omar" and la["voice"] == "troy" and la["interruptions"] is False and la["maxMinutes"] == 10, la)
ok("too-long call rejected", u("PATCH", "/v1/re/settings", {"liveAgent": {"maxMinutes": 99}})[0] == 400)
ok("unknown field rejected", u("PATCH", "/v1/re/settings", {"liveAgent": {"record": True}})[0] == 400)
ok("other users unaffected", other("GET", "/v1/re/settings")[1]["settings"]["liveAgent"]["name"] == "Sara")
s, lead = u("POST", "/v1/re/leads", {"name": "Live Test Lead", "phone": "+971500000333", "interest": "2BR Marina"})
lead_id = (lead.get("lead") or lead)["id"]
if cfg["channels"]["liveAgent"] == "configured":
    s, sess = u("POST", "/v1/re/settings/live-session", {"leadId": lead_id})
    c = claims(sess["token"]) if s == 200 else {}
    disp = (c.get("roomConfig") or {}).get("agents") or [{}]
    ok("session token issued", s == 200 and sess["url"] and sess["room"].startswith("helm-live-") and c.get("video", {}).get("room") == sess["room"], s)
    ok("explicit dispatch to helm-live with owner + lead", disp[0].get("agentName") == "helm-live" and json.loads(disp[0].get("metadata", "{}")) == {"ownerId": me["id"], "leadId": lead_id}, disp)
    ok("caller can publish mic, not admin", c["video"].get("canPublish") is True and not c["video"].get("roomAdmin"), c.get("video"))
    ok("foreign lead refused", other("POST", "/v1/re/settings/live-session", {"leadId": lead_id})[0] == 404)
else:
    ok("not configured -> 503", u("POST", "/v1/re/settings/live-session", {})[0] == 503)
ok("needs login", at()("POST", "/v1/re/settings/live-session", {})[0] == 401)
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
