# RE-M7 smoke: sales dashboard analytics (funnel, speed-to-lead, AI vs human attribution, sources, team, workflow runs), owner-scoped.
import json, os, subprocess, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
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
def tool(c, name, inp):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (b or {}).get("output") or b or {}
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"an-a+{ts}@helm.local", "name": "An A"}); b("POST", "/v1/auth/dev-session", {"email": f"an-b+{ts}@helm.local", "name": "An B"})
s, o = a("GET", "/v1/re/analytics"); ok("empty account -> zeros, no division errors", s == 200 and o["leads"]["created"] == 0 and o["leads"]["conversionRate"] is None and o["speedToLead"]["medianMinutes"] is None, o and o["leads"])
H = a("POST", "/v1/re/leads", {"name": "Hugo Human", "email": f"hugo+{ts}@example.com", "source": "referral"})[1]["lead"]
a("PATCH", f"/v1/re/leads/{H['id']}", {"stage": "contacted", "contactState": "connected"})
s, o = tool(a, "lead_capture", {"text": f"New WhatsApp lead: Aria Agent, aria+{ts}@example.com, 2BR Marina budget 2.5m"}); AI = o.get("lead") or {}
tool(a, "lead_qualify", {"leadId": AI.get("id")})
L = a("POST", "/v1/re/leads", {"name": "Lena Lost", "email": f"lena+{ts}@example.com", "source": "portal"})[1]["lead"]
a("PATCH", f"/v1/re/leads/{L['id']}", {"stage": "lost", "lostReason": "No budget"})
s, o = a("GET", "/v1/re/analytics?days=30")
ok("created counts all 3 leads", s == 200 and o["leads"]["created"] == 3, o["leads"])
ok("funnel reflects stages", o["funnel"]["contacted"] == 1 and o["funnel"]["lost"] == 1 and sum(o["funnel"].values()) == 3, o["funnel"])
ok("conversion 0 with no wins", o["leads"]["won"] == 0 and o["leads"]["conversionRate"] == 0)
ok("AI and human actions both attributed", o["aiVsHuman"]["aiActions"] >= 2 and o["aiVsHuman"]["humanActions"] >= 4, o["aiVsHuman"])
ok("speed to lead measured from first contact", o["speedToLead"]["responded"] >= 1 and o["speedToLead"]["medianMinutes"] is not None and o["speedToLead"]["medianMinutes"] < 5, o["speedToLead"])
src = {x["source"]: x["leads"] for x in o["sources"]}; ok("sources broken down", src.get("referral") == 1 and src.get("portal") == 1, o["sources"])
me = o["team"][0]; ok("team row for owner", me["name"] == "Me" and me["assigned"] == 3 and me["active"] == 2, o["team"])
ok("workflow stats present", set(o["workflows"]) >= {"runs", "succeeded", "failed"}, o["workflows"])
s, o = b("GET", "/v1/re/analytics"); ok("other owner sees none of A's data", s == 200 and o["leads"]["created"] == 0 and o["aiVsHuman"]["aiActions"] == 0, o["leads"])
s, o = a("GET", "/v1/re/analytics?days=abc"); ok("bad days -> 400 or default", s in (200, 400))
# M14 trends + revenue
s, o = a("GET", "/v1/re/analytics?days=30")
ok("trends: weekly buckets cover the period, sums match created leads", 4 <= len(o["trends"]) <= 6 and sum(w["leads"] for w in o["trends"]) == o["leads"]["created"] and o["trends"][-1]["leads"] == 3, [(w["week"], w["leads"]) for w in o["trends"]])
ok("trends: AI and human actions per week add up", sum(w["aiActions"] for w in o["trends"]) == o["aiVsHuman"]["aiActions"] and sum(w["humanActions"] for w in o["trends"]) == o["aiVsHuman"]["humanActions"])
ok("revenue: no wins yet -> zero, share null", o["revenue"]["wonDeals"] == 0 and o["revenue"]["wonValueAed"] == 0 and o["revenue"]["aiTouchedShare"] is None, o["revenue"])
P = a("POST", "/v1/re/properties", {"title": f"Rev unit {ts}", "area": "JVC", "priceAed": 900000, "status": "available"})[1]["property"]
tool(a, "lead_record_offer", {"leadId": AI["id"], "propertyId": P["id"], "amountAed": 880000, "status": "accepted"})
s, w = tool(a, "lead_close_won", {"leadId": AI["id"], "valueAed": 880000, "evidence": "SPA ref TEST-1", "propertyId": P["id"]})
s, o = a("GET", "/v1/re/analytics?days=30")
ok("revenue: AI-touched won deal counted with value", o["revenue"]["wonDeals"] == 1 and o["revenue"]["wonValueAed"] == 880000 and o["revenue"]["aiTouchedDeals"] == 1 and o["revenue"]["aiTouchedShare"] == 1, (s, o["revenue"]))
ok("trends: win lands in this week", o["trends"][-1]["won"] == 1, o["trends"][-1])
s, o = a("GET", "/v1/re/analytics?days=7"); ok("days=7 -> 1-2 weekly buckets", 1 <= len(o["trends"]) <= 2, len(o["trends"]))
s, o = b("GET", "/v1/re/analytics"); ok("other owner: no revenue", o["revenue"]["wonDeals"] == 0)
print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
