# RE-M2 smoke: lead agent tools (capture/dedupe, qualify, inventory match, guardrailed send, assign, next action)
# and the A1 New Lead Intake workflow started from chat. No real provider is configured here, so a send must never report "sent".
import json, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error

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
            resp = opener.open(r, timeout=90); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
def tool(c, name, inp, key=None):
    body = {"input": inp}
    if key: body["idempotencyKey"] = key
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", body)
    return s, (b or {}).get("output") or b or {}

ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a = client()
ok("dev session", a("POST", "/v1/auth/dev-session", {"email": f"lead-tools+{ts}@helm.local", "name": "Agent Tools"})[0] == 200)
s, b = a("GET", "/v1/agent/tools"); names = {t["name"] for t in (b or {}).get("tools", [])}
ok("6 lead tools registered", {"lead_capture", "lead_qualify", "lead_match_properties", "lead_send_message", "lead_assign", "lead_set_next_action"} <= names)

s, o = tool(a, "lead_capture", {"text": "New WhatsApp lead: Ahmed Khan, +971 50 111 2233, wants 2BR Marina apartment, budget 2.5M, ready this month"})
L = o.get("lead") or {}
ok("capture from free text", s == 200 and L.get("name") == "Ahmed Khan" and L.get("source") == "whatsapp" and "2BR Marina" in L.get("interest", "") and o.get("duplicate") is False, (s, L.get("name"), L.get("source"), L.get("interest")))
s, o = tool(a, "lead_capture", {"name": "Ahmed again", "phone": "971501112233"}); ok("capture dedupes by phone", s == 200 and o.get("duplicate") is True and o["lead"]["id"] == L.get("id"), s)

s, o = tool(a, "lead_qualify", {"leadId": L.get("id")})
ok("qualify: score >=60, high, qualified", s == 200 and o.get("score", 0) >= 60 and o.get("priority") == "high" and o["lead"]["stage"] == "qualified", (o.get("score"), o.get("reasons")))
ok("qualify: budget 2.5M + timeline now + 2 bed extracted", (o.get("qualification") or {}).get("budgetAed") == 2500000 and o["qualification"]["timeline"] == "now" and o["qualification"]["beds"] == 2, o.get("qualification"))

for p in ({"title": f"Marina 2BR {ts}", "area": "Dubai Marina", "priceAed": 2400000, "beds": 2, "kind": "apartment", "status": "available"},
          {"title": f"Marina 2BR under_offer {ts}", "area": "Dubai Marina", "priceAed": 2300000, "beds": 2, "kind": "apartment", "status": "under_offer"},
          {"title": f"Marina new listing {ts}", "area": "Dubai Marina", "priceAed": 2600000, "beds": 2, "kind": "apartment", "status": "new_listing"},
          {"title": f"Palm villa {ts}", "area": "Palm Jumeirah", "priceAed": 9000000, "beds": 5, "kind": "villa", "status": "available"}):
    a("POST", "/v1/re/properties", p)
s, o = tool(a, "lead_match_properties", {"leadId": L.get("id")}); titles = [m["title"] for m in o.get("matches", [])]
ok("match: available Marina first, new listing included, under_offer + over-budget excluded", s == 200 and titles[:1] == [f"Marina 2BR {ts}"] and f"Marina new listing {ts}" in titles and not any("under_offer" in t or "Palm" in t for t in titles), titles)

s, o = tool(a, "lead_assign", {"leadId": L.get("id")}); ok("assign: no team -> owner keeps lead", s == 200 and o.get("assignedUserId") is None and "owner keeps" in o.get("reason", ""), o.get("reason"))
s, o = tool(a, "lead_set_next_action", {"leadId": L.get("id"), "nextAction": "Call now", "dueInHours": 1}); ok("next action + due time set", s == 200 and o.get("nextAction") == "Call now" and o.get("dueAt"), s)

s, o = tool(a, "lead_send_message", {"leadId": L.get("id")})
ok("send (phone only) -> auto whatsapp, never 'sent', 7 guardrails evaluated (incl. ai_active)", s == 200 and o.get("channel") == "whatsapp" and o.get("status") in ("not_configured", "blocked") and len(o.get("guardrails", [])) == 7, (o.get("status"), o.get("blockedBy")))

s, o = tool(a, "lead_capture", {"name": "Mail Lead", "email": f"mail-lead+{ts}@example.com", "interest": "Villa"}); M = o.get("lead") or {}
s, o = tool(a, "lead_send_message", {"leadId": M.get("id"), "channel": "email"}, key=f"send-{ts}")
ok("email send without Gmail connector -> not_configured/blocked (no fake sent)", s == 200 and o.get("status") in ("not_configured", "blocked"), (o.get("status"), o.get("result") or o.get("blockedBy")))
s2, o2 = tool(a, "lead_send_message", {"leadId": M.get("id"), "channel": "email"}, key=f"send-{ts}")
ok("same idempotency key -> same result, no second attempt", s2 == 200 and o2.get("status") == o.get("status"), o2.get("status"))

ok("pause automation (kill switch)", a("PATCH", "/v1/me/preferences", {"leadAutomationPaused": True})[0] == 200)
s, o = tool(a, "lead_send_message", {"leadId": M.get("id"), "channel": "email", "body": "Checking in"}); ok("kill switch blocks send", o.get("status") == "blocked" and "kill_switch" in o.get("blockedBy", []), o.get("blockedBy"))
a("PATCH", "/v1/me/preferences", {"leadAutomationPaused": False})
a("PATCH", f"/v1/re/leads/{M.get('id')}", {"contactState": "opted_out"})
s, o = tool(a, "lead_send_message", {"leadId": M.get("id"), "channel": "email", "body": "Last note"}); ok("opt-out blocks send", o.get("status") == "blocked" and "consent" in o.get("blockedBy", []), o.get("blockedBy"))
s, b = a("GET", "/v1/activity"); ok("blocked sends logged to Activity", "Lead message blocked" in json.dumps(b))

# A1 workflow from chat (deterministic fast path, real durable run executed by the worker)
s, b = a("POST", "/v1/chat/runs", {"threadId": "main", "prompt": f"run A1 for new WhatsApp lead: Sara Ali {ts[-4:]}, +971 55 765 {ts[-4:]}, 2BR Marina apartment, budget 2.5M, ready this month"})
ok("chat 'run A1 ...' accepted", s in (200, 201), s)
s, b = a("GET", "/v1/playbooks"); pbs = [p for p in (b or {}).get("playbooks", []) if p.get("name") == "A1 New Lead Intake"]
ok("A1 playbook installed once", len(pbs) == 1, len(pbs))
run = None
for _ in range(40):
    s, b = a("GET", f"/v1/playbooks/{pbs[0]['id']}/runs") if pbs else (0, {})
    runs = (b or {}).get("runs", [])
    if runs and runs[0].get("status") in ("succeeded", "failed", "cancelled"): run = runs[0]; break
    time.sleep(1.5)
ok("A1 run succeeded (6 steps)", run and run["status"] == "succeeded", run and (run.get("status"), run.get("error")))
s, b = a("GET", "/v1/re/leads"); sara = next((l for l in b["leads"] if l["name"].startswith("Sara Ali")), {})
ok("A1 created + qualified lead with next action due", sara.get("stage") == "qualified" and sara.get("priority") == "high" and sara.get("nextAction") and sara.get("nextFollowUpAt"), {k: sara.get(k) for k in ("stage", "priority", "nextAction")})
print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
