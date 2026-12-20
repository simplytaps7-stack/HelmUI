# RE-M5 smoke: 90-day follow-up/nurture cadence, dormant + recycling, stop/defer/pause behaviour, settings reset.
# No provider is configured here, so touches report not_configured (never "sent"); the cadence still advances and says so.
import json, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error
from zoneinfo import ZoneInfo

BASE = "http://localhost:8787"
for a in sys.argv[1:]:
    if a.startswith("--base-url="): BASE = a.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try:
            resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
now = lambda: datetime.datetime.now(datetime.timezone.utc)
iso = lambda d: d.isoformat().replace("+00:00", "Z")
PAST = iso(now() - datetime.timedelta(minutes=5))
ts = now().strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"cad-a+{ts}@helm.local", "name": "Cad A"}); b("POST", "/v1/auth/dev-session", {"email": f"cad-b+{ts}@helm.local", "name": "Cad B"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})
def lead(id_): return next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == id_)
def due(id_, **extra): a("PATCH", f"/v1/re/leads/{id_}", {"nextFollowUpAt": PAST, **extra})
def run(c=a): return c("POST", "/v1/re/settings/run-follow-ups")

s, o = a("POST", "/v1/re/leads", {"name": "Nadia Cadence", "email": f"nadia+{ts}@example.com", "interest": "2BR Marina", "stage": "qualified"}); L = o["lead"]
due(L["id"]); s, r = run(); x = lead(L["id"])
nxt = datetime.datetime.fromisoformat(x["nextFollowUpAt"].replace("Z", "+00:00")); days = (nxt - datetime.datetime.fromisoformat(x["createdAt"].replace("Z", "+00:00"))).total_seconds() / 86400
ok("touch 1 runs, honest status, next touch at day 3", s == 200 and x["cadence"].get("step") == 1 and 2.9 < days < 3.1 and "Follow-up 2/7" in x["nextAction"] and "not_configured" in x["nextAction"], (x["cadence"], round(days, 2), x["nextAction"]))
s, r = run(); ok("not due -> untouched", lead(L["id"])["cadence"].get("step") == 1)
for _ in range(6): due(L["id"]); run()
x = lead(L["id"]); far = (datetime.datetime.fromisoformat(x["nextFollowUpAt"].replace("Z", "+00:00")) - now()).days
ok("after 7 touches -> dormant, recycle in ~90 days", x["stage"] == "dormant" and x["cadence"].get("step") == 7 and 88 <= far <= 90 and "recycle" in x["nextAction"].lower(), (x["stage"], x["cadence"], far))
due(L["id"]); run(); x = lead(L["id"])
ok("dormant due -> recycled to nurturing, cadence restarted", x["stage"] == "nurturing" and x["cadence"].get("recycled") == 1 and x["cadence"].get("step") == 1 and "Recycled" in x["nextAction"], (x["stage"], x["cadence"]))
s, o = a("GET", "/v1/activity"); ok("touches + recycle logged to Activity", json.dumps(o).count("Nadia Cadence") >= 8 and "Lead stage" in json.dumps(o))

s, o = a("POST", "/v1/re/leads", {"name": "Omar Optout", "email": f"omar+{ts}@example.com", "contactState": "opted_out"}); O = o["lead"]
due(O["id"]); run(); x = lead(O["id"]); ok("opted-out lead -> cadence stopped, no next follow-up", x["nextFollowUpAt"] is None and "stopped" in x["nextAction"] and x["cadence"].get("stoppedReason") == "consent", (x["nextAction"], x["cadence"]))

s, o = a("POST", "/v1/re/leads", {"name": "Wendy Window", "email": f"wendy+{ts}@example.com"}); W = o["lead"]
hour = datetime.datetime.now(ZoneInfo("Asia/Dubai")).hour
a("PATCH", "/v1/re/settings", {"sendStartHour": hour + 1, "sendEndHour": 24} if hour < 23 else {"sendStartHour": 0, "sendEndHour": 23})
due(W["id"]); run(); x = lead(W["id"]); mins = (datetime.datetime.fromisoformat(x["nextFollowUpAt"].replace("Z", "+00:00")) - now()).total_seconds() / 60
ok("outside send window -> deferred ~1h, step unchanged", 50 < mins < 61 and not x["cadence"].get("step"), (round(mins), x["cadence"]))
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24, "paused": True})
due(W["id"]); s, r = run(); x = lead(W["id"]); ok("paused -> skipped, schedule untouched", any(e["leadId"] == W["id"] and e["outcome"] == "skipped" for e in r["results"]) and x["nextFollowUpAt"] == PAST.replace("Z", ".000Z") or x["nextFollowUpAt"].startswith(PAST[:16]), (x["nextFollowUpAt"], PAST))
s, r = run(b); ok("other owner's run never touches A's leads", s == 200 and all(e["leadId"] not in (L["id"], O["id"], W["id"]) for e in r["results"]))
s, o = a("POST", "/v1/re/settings/reset"); st = o["settings"]
ok("reset -> defaults and resumed", s == 200 and st["paused"] is False and st["sendStartHour"] == 8 and st["sendEndHour"] == 21 and st["assignRules"] == [], st)
print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
