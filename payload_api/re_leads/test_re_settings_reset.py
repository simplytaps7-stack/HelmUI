# RE-M32 smoke: settings overview, reset with preview -> confirm -> audit (session / workspace / full), weekly performance reset run by
# the worker. Reset must never delete leads, deals, approvals, runs or audit, and must skip chats with a run in flight. Needs --base-url (:8787) + worker.
import json, os, subprocess, sys, datetime, time, http.cookiejar, urllib.request as ur, urllib.error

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
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, o = at(), at()
me = a("POST", "/v1/auth/dev-session", {"email": f"m32+{ts}@helm.local", "name": "Rita Reset"})[1]["user"]; U = me["id"]
other = o("POST", "/v1/auth/dev-session", {"email": f"m32-o+{ts}@helm.local", "name": "Olly Other"})[1]["user"]
a("PATCH", "/v1/me/preferences", {"workspaceRole": "broker"})
th = lambda c, n: c("POST", "/v1/threads", {"name": n})[1]["thread"]["id"]
T_old, T_busy, T_keep = th(a, "old chat"), th(a, "busy chat"), th(a, "keep chat"); T_other = th(o, "other chat")
sql(f"insert into chat_runs (id, thread_id, user_id, status) values ('cr_{ts}', '{T_busy}', '{U}', 'running')")
L = a("POST", "/v1/re/leads", {"name": f"Keep Me {ts}", "email": f"k{ts}@example.com", "interest": "2BR Marina"})[1]["lead"]
for i, read in enumerate((True, True, False)): sql(f"insert into notifications (id, user_id, title, read) values ('nt_{ts}_{i}', '{U}', 'n{i}', {str(read).lower()})")
a("PATCH", "/v1/re/settings", {"sendStartHour": 10, "maxSendsPer24h": 5, "crmProvider": "hubspot"})
counts = lambda: sql(f"select (select count(*) from re_leads where user_id='{U}'), (select count(*) from actions where user_id='{U}'), (select count(*) from activity_entries where user_id='{U}' and coalesce(metadata->>'kind','') <> 'workspace_reset')")
before = counts()

s, ov = a("GET", "/v1/workspace/overview")
ok("overview groups", s == 200 and {g["id"] for g in ov["groups"]} >= {"profile", "workspace", "ai", "notifications", "sessions", "retention", "apps"}, s)
flat = {k: v for g in ov["groups"] for k, v in g["items"]}
ok("overview shows real values", flat.get("Workspace role") == "Broker" and "10:00" in flat.get("Send window", "") and flat.get("Weekly performance reset") == "off", flat.get("Send window"))
ok("overview never exposes secrets", not any(len(str(v)) > 30 and str(v).replace("-", "").replace("_", "").isalnum() for v in flat.values()))
s, ov2 = o("GET", "/v1/workspace/overview"); ok("overview is per user", {k: v for g in ov2["groups"] for k, v in g["items"]}.get("Name") == "Olly Other")

s, p = a("POST", "/v1/workspace/reset/preview", {"scope": "session", "keepThreadIds": [T_keep]})
ok("preview: only the idle, not-kept chat would be archived", s == 200 and p["reset"][0]["count"] == 1, p.get("reset"))
ok("preview lists what is kept (leads, approvals, audit)", any("Leads" in k["what"] for k in p["kept"]) and any("Audit" in k["what"] for k in p["kept"]))
ok("preview changes nothing", sql(f"select count(*) from threads where user_id='{U}' and archived") == "0")
s, r = a("POST", "/v1/workspace/reset", {"scope": "session", "keepThreadIds": [T_keep]}); ok("reset without confirmation refused", s == 400, s)
s, r = a("POST", "/v1/workspace/reset", {"scope": "session", "keepThreadIds": [T_keep], "confirm": "reset"}); ok("wrong confirmation word refused", s == 400, s)
s, r = a("POST", "/v1/workspace/reset", {"scope": "session", "keepThreadIds": [T_keep], "confirm": "RESET"})
arch = lambda t: sql(f"select archived from threads where id='{t}'")
ok("session reset archives the idle chat only", s == 200 and r["archived"] == 1 and arch(T_old) == "t" and arch(T_busy) == "f" and arch(T_keep) == "f", r)
ok("main chat untouched", sql(f"select count(*) from threads where user_id='{U}' and is_main and not archived") == "1")
ok("archived, not deleted (messages kept)", sql(f"select count(*) from threads where id='{T_old}'") == "1")
ok("session reset leaves notifications", sql(f"select count(*) from notifications where user_id='{U}'") == "3")
ok("reset logged in the audit trail", sql(f"select count(*) from activity_entries where user_id='{U}' and metadata->>'kind'='workspace_reset' and metadata->>'scope'='session'") == "1")
ok("other user's chats untouched", arch(T_other) == "f")

s, r = a("POST", "/v1/workspace/reset", {"scope": "workspace", "confirm": "RESET"})
ok("workspace reset removes read notifications, keeps unread", s == 200 and r["removedNotifications"] == 2 and sql(f"select count(*) from notifications where user_id='{U}' and not read") == "1", r.get("detail"))
a("PATCH", "/v1/me/preferences", {"theme": "midnight"})
s, r = a("POST", "/v1/workspace/reset", {"scope": "full", "confirm": "RESET"}); st = a("GET", "/v1/re/settings")[1]["settings"]
ok("full reset: lead automation back to defaults", s == 200 and st["sendStartHour"] != 10 and st["maxSendsPer24h"] != 5, (st["sendStartHour"], st["maxSendsPer24h"]))
ok("full reset keeps CRM connection setting and workspace role", st.get("crmProvider") == "hubspot" and sql(f"select workspace_role from user_preferences where user_id='{U}'") == "broker")
ok("full reset: theme back to default", sql(f"select theme from user_preferences where user_id='{U}'") == "paper")
ok("busy chat still not archived after all resets", arch(T_busy) == "f")
ok("leads, approvals and audit untouched by every reset", counts() == before, (before, counts()))
s, ov = a("GET", "/v1/workspace/overview"); ok("overview shows last manual reset", "full" in {k: v for g in ov["groups"] for k, v in g["items"]}.get("Last manual reset", ""))

# Weekly performance reset (off by default; first run a week after switching on; worker runs it).
s, m = a("PATCH", "/v1/workspace/maintenance", {"performanceReset": True}); ok("weekly reset switched on, first run in a week", s == 200 and m["maintenance"]["performanceReset"] and m["maintenance"]["lastPerformanceResetAt"])
T_idle, T_fresh = th(a, "idle chat"), th(a, "fresh chat")
sql(f"update threads set updated_at = now() - interval '8 days' where id='{T_idle}'")
sql(f"insert into notifications (id, user_id, title, read, created_at) values ('nt_{ts}_old', '{U}', 'old', true, now() - interval '9 days'), ('nt_{ts}_new', '{U}', 'new', true, now())")
time.sleep(70); ok("not due yet: worker leaves it alone", arch(T_idle) == "f")
sql(f"update user_preferences set maintenance = jsonb_set(maintenance, '{{lastPerformanceResetAt}}', to_jsonb((now() - interval '8 days')::text)) where user_id='{U}'")
for _ in range(80):
    if arch(T_idle) == "t": break
    time.sleep(1)
ok("worker archives chats idle 7+ days", arch(T_idle) == "t" and arch(T_fresh) == "f")
ok("worker removes only read notifications older than 7 days", sql(f"select count(*) from notifications where id='nt_{ts}_old'") == "0" and sql(f"select count(*) from notifications where id='nt_{ts}_new'") == "1")
time.sleep(65)
ok("runs once per week (logged once)", sql(f"select count(*) from activity_entries where user_id='{U}' and title='Weekly performance reset ran'") == "1")
s, m = a("PATCH", "/v1/workspace/maintenance", {"performanceReset": False}); ok("switched off", s == 200 and not m["maintenance"]["performanceReset"])
s, r = a("POST", "/v1/workspace/reset", {"scope": "everything", "confirm": "RESET"}); ok("unknown scope refused", s == 400, s)

print(f"SUMMARY  {sum(results)}/{len(results)} {'PASS' if all(results) else 'FAIL'}"); sys.exit(0 if all(results) else 1)
