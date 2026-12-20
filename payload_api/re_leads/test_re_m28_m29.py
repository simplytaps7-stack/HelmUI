# RE-M28/M29 smoke: broker map data (area points), lead_search/get/timeline tools, per-lead and workspace timed pauses (auto-resume by the worker),
# pauseUntil parsing. Needs --base-url (:8787) and the worker running. Nothing external.
import json, os, subprocess, sys, datetime, time, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for x in sys.argv[1:]:
    if x.startswith("--base-url="): BASE = x.split("=", 1)[1].rstrip("/")
API_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "apps", "api")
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
def tool(c, name, inp):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (b or {}).get("output") or b or {}
def sql(q): return subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True).stdout.strip()
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, other = at(), at()
me = a("POST", "/v1/auth/dev-session", {"email": f"m29+{ts}@helm.local", "name": "Mira Broker"})[1]["user"]
other("POST", "/v1/auth/dev-session", {"email": f"m29-x+{ts}@helm.local", "name": "Xavi Other"})
a("PATCH", "/v1/me/preferences", {"workspaceRole": "broker"})
TH = a("POST", "/v1/threads", {"name": "m29"})[1]["thread"]["id"]
chat = lambda p: (((a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": p})[1] or {}).get("message") or {}).get("text") or "")

# M28 map data: known areas get a point, unknown ones don't (listed as "not on the map").
for t, area in (("Marina Gate 2BR", "Dubai Marina"), ("Hills villa", "Dubai Hills Estate"), ("Farm plot", "Hatta Farms")):
    a("POST", "/v1/re/properties", {"title": f"{t} {ts}", "area": area, "priceAed": 2000000, "beds": 2, "kind": "apartment", "status": "available"})
a("POST", "/v1/re/leads", {"name": "Mapped Lead", "email": f"map{ts}@example.com", "interest": "2BR Dubai Marina"})
s, b = a("GET", "/v1/re/analytics"); areas = {x["area"]: x for x in (b or {}).get("areas", [])}
ok("map: known areas carry a point, demand counted", (areas.get("Dubai Marina") or {}).get("point", {}).get("lat") and areas["Dubai Marina"]["activeLeads"] >= 1 and areas.get("Dubai Hills Estate", {}).get("point"), json.dumps(areas.get("Dubai Marina")))
ok("map: unknown area has no invented point", "Hatta Farms" in areas and areas["Hatta Farms"]["point"] is None)
ok("map: tile settings exposed (none by default)", (b or {}).get("map", {}).get("tileUrl") is None and "OpenStreetMap" in b["map"]["attribution"])

# M29 tools.
L = a("POST", "/v1/re/leads", {"name": "Tara Toolcheck", "email": f"tara{ts}@example.com", "phone": "+971 50 123 4567", "interest": "Villa Arabian Ranches"})[1]["lead"]
s, r = tool(a, "lead_search", {"query": "arabian ranches"}); ok("lead_search by interest", any(l["id"] == L["id"] for l in r.get("leads", [])), r.get("count"))
s, r = tool(a, "lead_search", {"query": "501234567"}); ok("lead_search by phone digits", any(l["id"] == L["id"] for l in r.get("leads", [])))
s, r = tool(other, "lead_search", {"query": "Toolcheck"}); ok("lead_search never shows another user's leads", r.get("count") == 0)
s, r = tool(a, "lead_get", {"leadId": L["id"]}); ok("lead_get returns the lead", (r.get("lead") or {}).get("name") == "Tara Toolcheck")
s, r = tool(other, "lead_get", {"leadId": L["id"]}); ok("lead_get refuses another user's lead", s >= 400 or not r.get("lead"), s)
s, r = tool(a, "lead_timeline", {"leadId": L["id"]}); ok("lead_timeline lists audit events", any("New lead" in e["title"] for e in r.get("events", [])), len(r.get("events", [])))

# Per-lead timed pause + automatic resume.
t = chat("pause AI for Tara Toolcheck until 9 AM"); l = next(x for x in a("GET", "/v1/re/leads")[1]["leads"] if x["id"] == L["id"])
ok("chat: per-lead pause with a time", "until" in t and "resumes automatically" in t and sql(f"select cadence->>'pausedUntil' is not null and (cadence->>'aiPaused')::boolean from re_leads where id='{L['id']}'") == "t", t)
s, r = tool(a, "lead_followup_pause", {"leadId": L["id"], "until": "whenever"}); ok("unreadable time is refused, not guessed", s == 400, s)
sql(f"update re_leads set cadence = jsonb_set(cadence, '{{pausedUntil}}', to_jsonb((now() - interval '1 minute')::text)) where id='{L['id']}'")
def resumed(): return sql(f"select coalesce((cadence->>'aiPaused')::boolean, false) from re_leads where id='{L['id']}'") == "f"
for _ in range(75):
    if resumed(): break
    time.sleep(1)
ok("worker resumes the lead when the time comes (logged)", resumed() and sql(f"select count(*) from activity_entries where metadata->>'leadId'='{L['id']}' and title like 'AI resumed%'") == "1")
t = chat("pause AI for Tara Toolcheck"); t2 = chat("resume AI for Tara Toolcheck")
ok("chat: open-ended pause and resume", "Paused AI for Tara Toolcheck." in t and "back on" in t2 and resumed(), f"{t} | {t2}")

# Workspace timed pause ("pause follow-ups until 9 AM") + auto-resume.
t = chat("pause follow-ups until 9 AM")
ok("chat: workspace pause with a resume time", "resumes automatically" in t and sql(f"select lead_automation_paused and lead_settings ? 'pausedUntil' from user_preferences where user_id='{me['id']}'") == "t", t)
t = chat("pause follow-ups for 2 hours"); ok("'for 2 hours' is a duration, not a lead name", "resumes automatically" in t, t)
sql(f"update user_preferences set lead_settings = lead_settings || jsonb_build_object('pausedUntil', (now() - interval '1 minute')::text) where user_id='{me['id']}'")
def wresumed(): return sql(f"select lead_automation_paused from user_preferences where user_id='{me['id']}'") == "f"
for _ in range(75):
    if wresumed(): break
    time.sleep(1)
ok("worker ends the workspace pause on time", wresumed() and sql(f"select lead_settings ? 'pausedUntil' from user_preferences where user_id='{me['id']}'") == "f")

# pauseUntil parsing in the owner's time zone (fixed clock: 00:00 Dubai on 21 Dec).
code = """import('./src/lib/re-lead-workflows.ts').then(m=>{const now=new Date('2026-12-20T20:00:00Z');
const c=(t)=>{const d=m.pauseUntil(t,'Asia/Dubai',now);return d?d.toISOString():null};
console.log(JSON.stringify(['until 9 am','until 14:30','for 2 hours','until tomorrow 8am','until 9 pm','until whenever','until 25:00'].map(c)));process.exit(0)})"""
p = subprocess.run(["pnpm", "exec", "tsx", "-e", code], cwd=API_DIR, capture_output=True, text=True, timeout=120)
got = json.loads((p.stdout.strip().splitlines() or ["[]"])[-1])
ok("pauseUntil: times, durations, tomorrow, invalid", got == ["2026-12-21T05:00:00.000Z", "2026-12-21T10:30:00.000Z", "2026-12-20T22:00:00.000Z", "2026-12-22T04:00:00.000Z", "2026-12-21T17:00:00.000Z", None, None], json.dumps(got))
print(f"SUMMARY  {sum(results)}/{len(results)} PASS")
