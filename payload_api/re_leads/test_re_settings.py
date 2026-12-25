# RE-M4 smoke: broker lead-automation settings (validation, kill switch, send window, assignment mode + keyword routing rules, recent sends).
import json, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error
from zoneinfo import ZoneInfo

BASE = "http://localhost:8787"
for i, a in enumerate(sys.argv[1:]):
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
def tool(c, name, inp):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (b or {}).get("output") or b or {}

ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"broker-cfg+{ts}@helm.local", "name": "Broker Cfg"})
sb = b("POST", "/v1/auth/dev-session", {"email": f"agent-cfg+{ts}@helm.local", "name": "Agent Cfg"}); B_ID = sb[1]["user"]["id"]
s, o = a("GET", "/v1/re/settings"); st = (o or {}).get("settings", {})
ok("defaults", s == 200 and st.get("timezone") == "Asia/Dubai" and st.get("sendStartHour") == 9 and st.get("sendEndHour") == 18 and st.get("maxSendsPer24h") == 3 and st.get("assignMode") == "lowest_load" and st.get("paused") is False, st)
ok("start >= end -> 400", a("PATCH", "/v1/re/settings", {"sendStartHour": 10, "sendEndHour": 9})[0] == 400)
ok("unknown time zone -> 400", a("PATCH", "/v1/re/settings", {"timezone": "Mars/Base"})[0] == 400)
ok("cap 0 -> 400", a("PATCH", "/v1/re/settings", {"maxSendsPer24h": 0})[0] == 400)
ok("rule to non-member -> 400", a("PATCH", "/v1/re/settings", {"assignRules": [{"keyword": "marina", "assignedUserId": B_ID}]})[0] == 400)

s, o = tool(a, "lead_capture", {"name": "Window Lead", "email": f"win+{ts}@example.com", "interest": "2BR Marina apartment"}); L = o.get("lead") or {}
hour = datetime.datetime.now(ZoneInfo("Asia/Dubai")).hour
win = {"sendStartHour": hour + 1, "sendEndHour": 24} if hour < 23 else {"sendStartHour": 0, "sendEndHour": 23}
ok("set window excluding now", a("PATCH", "/v1/re/settings", win)[0] == 200, win)
s, o = tool(a, "lead_send_message", {"leadId": L.get("id"), "body": "Hello"}); ok("send outside window -> blocked send_window", o.get("status") == "blocked" and "send_window" in o.get("blockedBy", []), o.get("blockedBy"))
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})
s, o = tool(a, "lead_send_message", {"leadId": L.get("id"), "body": "Hello again"}); ok("full-day window -> not blocked by window", "send_window" not in (o.get("blockedBy") or []) and o.get("status") in ("not_configured", "blocked", "outcome_unknown", "failed"), (o.get("status"), o.get("blockedBy")))
s, o = a("PATCH", "/v1/re/settings", {"paused": True}); ok("pause via settings", s == 200 and o["settings"]["paused"] is True)
s, o = tool(a, "lead_send_message", {"leadId": L.get("id"), "body": "Paused?"}); ok("paused -> blocked kill_switch", "kill_switch" in (o.get("blockedBy") or []), o.get("blockedBy"))
a("PATCH", "/v1/re/settings", {"paused": False})
s, o = a("GET", "/v1/activity"); ok("pause logged to Activity", "Lead automation paused" in json.dumps(o))
s, o = a("GET", "/v1/re/settings"); ok("recent sends listed", s == 200 and len(o.get("recentSends", [])) >= 3 and o["recentSends"][0]["send"] in ("blocked", "not_configured", "outcome_unknown", "failed"), len(o.get("recentSends", [])))

a("POST", "/v1/re/team", {"name": "Agent Cfg", "email": f"agent-cfg+{ts}@helm.local", "status": "active"})
s, o = a("PATCH", "/v1/re/settings", {"assignRules": [{"keyword": "marina", "assignedUserId": B_ID}, {"keyword": "palm", "assignedUserId": "me"}]})
ok("rules saved (member + me)", s == 200 and [r["keyword"] for r in o["settings"]["assignRules"]] == ["marina", "palm"] and o["settings"]["assignRules"][1]["assignedUserId"] != "me", o and o.get("settings", {}).get("assignRules"))
s, o = tool(a, "lead_assign", {"leadId": L.get("id")}); ok("keyword rule routes Marina lead to member", o.get("assignedUserId") == B_ID and "Routing rule" in o.get("reason", ""), o.get("reason"))
s, o = tool(a, "lead_capture", {"name": "Palm Lead", "phone": f"+971 50 {ts[-7:]}", "interest": "Palm villa"}); P = o.get("lead") or {}
s, o = tool(a, "lead_assign", {"leadId": P.get("id")}); ok("'me' rule keeps Palm lead with owner", o.get("assignedUserId") is None and "palm" in o.get("reason", ""), o.get("reason"))
a("PATCH", "/v1/re/settings", {"assignMode": "owner_only", "assignRules": []})
s, o = tool(a, "lead_capture", {"name": "Other Lead", "email": f"other+{ts}@example.com", "interest": "Townhouse"}); Q = o.get("lead") or {}
s, o = tool(a, "lead_assign", {"leadId": Q.get("id")}); ok("owner_only mode keeps lead", o.get("assignedUserId") is None and "owner_only" in o.get("reason", ""), o.get("reason"))
a("PATCH", "/v1/re/settings", {"assignMode": "lowest_load"})
s, o = tool(a, "lead_assign", {"leadId": Q.get("id")}); ok("lowest_load assigns to the member", o.get("assignedUserId") == B_ID, o.get("reason"))
s, o = b("GET", "/v1/re/settings"); ok("settings are per owner (member sees own defaults)", s == 200 and o["settings"]["assignRules"] == [] and o["settings"]["sendEndHour"] == 18)
print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
