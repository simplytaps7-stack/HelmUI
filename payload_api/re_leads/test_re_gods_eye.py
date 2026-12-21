# RE-M31 smoke: broker god's-eye map API + chat command. Broker-only, own book only, layers (properties, leads/hot,
# viewings, deal value, attention), filters (stage, owner, SLA, viewing days), unplaced records. Needs --base-url (:8787). Nothing external.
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
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
b, agent, b2 = at(), at(), at()
me = b("POST", "/v1/auth/dev-session", {"email": f"m31+{ts}@helm.local", "name": "Gina Broker"})[1]["user"]
agent("POST", "/v1/auth/dev-session", {"email": f"m31-a+{ts}@helm.local", "name": "Ali Agent"})
b2("POST", "/v1/auth/dev-session", {"email": f"m31-b+{ts}@helm.local", "name": "Other Broker"})
b("PATCH", "/v1/me/preferences", {"workspaceRole": "broker"}); b2("PATCH", "/v1/me/preferences", {"workspaceRole": "broker"})

P = {}
for key, t, area, st in (("marina", "Marina Gate 2BR", "Dubai Marina", "available"), ("hills", "Hills Villa", "Dubai Hills Estate", "under_offer"), ("hatta", "Farm plot", "Hatta Farms", "available")):
    P[key] = b("POST", "/v1/re/properties", {"title": f"{t} {ts}", "area": area, "priceAed": 2500000, "beds": 2, "kind": "apartment", "status": st})[1]["property"]
L = {}
for key, name, interest in (("hot", "Hana Hot", "2BR Dubai Marina"), ("cold", "Carl Cold", "Villa Dubai Hills"), ("late", "Lara Late", "Townhouse Arabian Ranches"), ("nowhere", "Nia Nowhere", "Something somewhere")):
    L[key] = b("POST", "/v1/re/leads", {"name": f"{name} {ts}", "email": f"{key}{ts}@example.com", "interest": interest})[1]["lead"]
sql(f"update re_leads set priority='high', score=88, stage='qualified' where id='{L['hot']['id']}'")
sql(f"update re_leads set priority='low', score=20 where id='{L['cold']['id']}'")
sql(f"update re_leads set first_response_at=null, sla_due_at=now() - interval '10 minutes' where id='{L['late']['id']}'")
sql(f"update re_leads set first_response_at=coalesce(first_response_at, now()) where id in ('{L['hot']['id']}','{L['cold']['id']}','{L['nowhere']['id']}')")
b("POST", "/v1/re/deals", {"title": f"Marina deal {ts}", "propertyId": P["marina"]["id"], "leadId": L["hot"]["id"], "stage": "offer", "valueAed": 2400000})
tz = ZoneInfo("Asia/Dubai"); now = datetime.datetime.now(tz)
soon = now + datetime.timedelta(minutes=5); today = soon if soon.date() == now.date() else now - datetime.timedelta(minutes=30)
later = now + datetime.timedelta(days=3)
def viewing(vid, when, prop):
    sql(f"""insert into calendar_events_cache (id, user_id, provider, calendar_id, title, location, start_at, end_at, raw) values ('{vid}', '{me['id']}', 'helm', 'helm', 'Viewing: test {ts}', '{prop['area']}', '{when.isoformat()}', '{(when + datetime.timedelta(minutes=30)).isoformat()}', '{{"kind":"re_viewing","propertyId":"{prop['id']}","leadId":"{L['hot']['id']}"}}'::jsonb)""")
viewing(f"vw_today_{ts}", today, P["marina"]); viewing(f"vw_later_{ts}", later, P["hills"])

s, m = b("GET", "/v1/re/analytics/map")
ok("broker gets the map", s == 200 and m.get("layers"), s)
lay = m["layers"]; ids = lambda xs: {x["id"] for x in xs}
ok("properties layer: known areas placed, status kept", {P["marina"]["id"], P["hills"]["id"]} <= ids(lay["properties"]) and next(p for p in lay["properties"] if p["id"] == P["marina"]["id"])["status"] == "available")
ok("unknown area not placed but counted", P["hatta"]["id"] not in ids(lay["properties"]) and m["unplaced"]["properties"] >= 1 and m["unplaced"]["leads"] >= 1, m["unplaced"])
hot = next((l for l in lay["leads"] if l["id"] == L["hot"]["id"]), None)
ok("hot lead marked hot with score, placed near Dubai Marina", hot and hot["hot"] and hot["score"] == 88 and abs(hot["lat"] - 25.0805) < 0.01 and abs(hot["lng"] - 55.1403) < 0.01, hot)
cold = next((l for l in lay["leads"] if l["id"] == L["cold"]["id"]), {})
ok("cold lead shown but not hot", cold and not cold["hot"])
late = next((l for l in lay["leads"] if l["id"] == L["late"]["id"]), {})
ok("SLA breach shows as attention", late.get("attention") == "sla_breached" and m["counts"]["attention"] >= 1, late.get("attention"))
ok("today's viewing on the map, later one not", f"vw_today_{ts}" in ids(lay["viewings"]) and f"vw_later_{ts}" not in ids(lay["viewings"]))
ok("deal value layer carries value", any(d["valueAed"] == 2400000 for d in lay["deals"]) and m["counts"]["dealValueAed"] >= 2400000)
ok("area labels for listing areas", {"Dubai Marina", "Dubai Hills Estate"} <= {a["area"] for a in m["areas"]})
ok("same record keeps the same pin between refreshes", next(l for l in b("GET", "/v1/re/analytics/map")[1]["layers"]["leads"] if l["id"] == L["hot"]["id"])["lat"] == hot["lat"])
ok("tile settings exposed (none by default)", m["map"]["tileUrl"] is None and m["map"]["satelliteUrl"] is None)

s, m7 = b("GET", "/v1/re/analytics/map?days=7"); ok("viewings filter: next 7 days includes the later viewing", f"vw_later_{ts}" in ids(m7["layers"]["viewings"]))
s, mb = b("GET", "/v1/re/analytics/map?sla=breached"); ok("SLA filter: breached only", ids(mb["layers"]["leads"]) == {L["late"]["id"]}, len(mb["layers"]["leads"]))
s, mq = b("GET", "/v1/re/analytics/map?stage=qualified"); ok("stage filter", ids(mq["layers"]["leads"]) == {L["hot"]["id"]})
s, mo = b("GET", f"/v1/re/analytics/map?owner={me['id']}"); ok("owner filter: me", L["hot"]["id"] in ids(mo["layers"]["leads"]))
s, mu = b("GET", "/v1/re/analytics/map?owner=nobody_xyz"); ok("owner filter: unknown owner shows nothing", not mu["layers"]["leads"])
s, bad = b("GET", "/v1/re/analytics/map?days=99"); ok("invalid filter refused", s == 400, s)

s, r = agent("GET", "/v1/re/analytics/map"); ok("agent workspace is refused (broker only)", s == 403 and (r or {}).get("error", {}).get("code") == "broker_only", s)
s, r = b2("GET", "/v1/re/analytics/map"); ok("another broker sees none of this book", s == 200 and not r["layers"]["leads"] and not r["layers"]["properties"])

TH = b("POST", "/v1/threads", {"name": "m31"})[1]["thread"]["id"]
s, cr = b("POST", "/v1/chat/runs", {"threadId": TH, "prompt": "open god's eye map"}); msg = (cr or {}).get("message") or {}
ok("chat: open god's eye map summarises the map", "God's-eye map" in (msg.get("text") or "") and "hot" in msg.get("text", ""), (msg.get("text") or "")[:160])
card = json.dumps(msg.get("cards") or msg.get("card") or cr)
ok("chat card lists the hot lead, attention and today's viewing", f"Hana Hot {ts}" in card and f"Lara Late {ts}" in card and "Viewing today" in card)
TA = agent("POST", "/v1/threads", {"name": "m31a"})[1]["thread"]["id"]
t = ((agent("POST", "/v1/chat/runs", {"threadId": TA, "prompt": "open god's eye map"})[1] or {}).get("message") or {}).get("text") or ""
ok("chat: agent is told it's broker-only", "broker workspace" in t, t[:120])

print(f"SUMMARY  {sum(results)}/{len(results)} {'PASS' if all(results) else 'FAIL'}"); sys.exit(0 if all(results) else 1)
