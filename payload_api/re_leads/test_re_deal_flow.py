# RE-M6 smoke: viewing booking (available stock, no overlap, future only), viewing outcomes, offers on the lead's deal, close verification.
# Uses psql once to move a viewing into the past so "attended" can be recorded (DATABASE_URL or the dev default).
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
iso = lambda d: d.isoformat().replace("+00:00", "Z")
now = datetime.datetime.now(datetime.timezone.utc); ts = now.strftime("%Y%m%d%H%M%S%f")
a = client(); a("POST", "/v1/auth/dev-session", {"email": f"deal-flow+{ts}@helm.local", "name": "Deal Flow"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})
P = a("POST", "/v1/re/properties", {"title": f"Marina Gate 2BR {ts}", "area": "Dubai Marina", "priceAed": 2400000, "beds": 2, "kind": "apartment", "status": "available"})[1]["property"]
R = a("POST", "/v1/re/properties", {"title": f"Under-offer unit {ts}", "area": "JBR", "priceAed": 2000000, "status": "under_offer"})[1]["property"]
L = a("POST", "/v1/re/leads", {"name": "Hana Viewing", "email": f"hana+{ts}@example.com", "interest": "2BR Marina", "stage": "qualified"})[1]["lead"]
t1 = (now + datetime.timedelta(days=1)).replace(hour=10, minute=0, second=0, microsecond=0)

s, o = tool(a, "lead_book_viewing", {"leadId": L["id"], "propertyId": R["id"], "startsAt": iso(t1)}); ok("under_offer property -> 400", s == 400 and "property_unavailable" in json.dumps(o), s)
s, o = tool(a, "lead_book_viewing", {"leadId": L["id"], "propertyId": P["id"], "startsAt": iso(now - datetime.timedelta(hours=1))}); ok("past time -> 400", s == 400 and "viewing_in_past" in json.dumps(o), s)
s, o = tool(a, "lead_book_viewing", {"leadId": L["id"], "propertyId": P["id"], "startsAt": iso(t1)}); V = o.get("viewing") or {}
lead = o.get("lead") or {}; fu = lead.get("nextFollowUpAt", "")
ok("viewing booked: lead -> viewing, follow-up 2h after end, confirmation honest", s == 200 and lead.get("stage") == "viewing" and fu.startswith(iso(t1 + datetime.timedelta(minutes=45 + 120))[:16]) and o["confirmation"]["status"] != "sent", (s, lead.get("stage"), fu, o.get("confirmation")))
s, o = tool(a, "lead_book_viewing", {"leadId": L["id"], "propertyId": P["id"], "startsAt": iso(t1 + datetime.timedelta(minutes=30))}); ok("overlapping viewing -> 409", s == 409 and "viewing_conflict" in json.dumps(o), s)
s, o = a("GET", "/v1/calendar/events"); ok("viewing shows in calendar", any(e.get("id") == V.get("id") for e in (o or {}).get("events", [])))
s, o = tool(a, "lead_viewing_outcome", {"viewingId": V.get("id"), "outcome": "attended"}); ok("attended before start -> 400", s == 400 and "viewing_not_started" in json.dumps(o), s)
subprocess.run(["psql", DB, "-qc", f"update calendar_events_cache set start_at = now() - interval '2 hours', end_at = now() - interval '75 minutes' where id = '{V.get('id')}'"], check=True)
s, o = tool(a, "lead_viewing_outcome", {"viewingId": V.get("id"), "outcome": "attended", "feedback": "Loved the view, wants to offer"}); ok("attended recorded with feedback -> next step", s == 200 and "Viewing done" in o["lead"]["nextAction"], o.get("lead", {}).get("nextAction"))
s, o = tool(a, "lead_book_viewing", {"leadId": L["id"], "propertyId": P["id"], "startsAt": iso(t1 + datetime.timedelta(days=1)), "notify": False}); V2 = o.get("viewing") or {}
s, o = tool(a, "lead_viewing_outcome", {"viewingId": V2.get("id"), "outcome": "cancelled"}); ok("cancel allowed before start", s == 200 and "rebook" in o["lead"]["nextAction"], s)

s, o = tool(a, "lead_record_offer", {"leadId": L["id"], "propertyId": P["id"], "amountAed": 2300000, "status": "made"}); D = o.get("deal") or {}
ok("offer made -> deal created (offer), lead offer", s == 200 and D.get("stage") == "offer" and D.get("valueAed") == 2300000 and o["lead"]["stage"] == "offer", (s, D.get("stage")))
s, o = tool(a, "lead_record_offer", {"leadId": L["id"], "amountAed": 2350000, "status": "countered", "note": "seller counter"}); ok("counter -> same deal, negotiation", o["deal"]["id"] == D.get("id") and o["deal"]["stage"] == "negotiation" and "seller counter" in o["deal"]["notes"], o["deal"]["stage"])
s, o = tool(a, "lead_record_offer", {"leadId": L["id"], "amountAed": 2350000, "status": "accepted"}); ok("accepted -> deal agreement, lead closing", o["deal"]["stage"] == "agreement" and o["lead"]["stage"] == "closing", (o["deal"]["stage"], o["lead"]["stage"]))
s, o = tool(a, "lead_close_won", {"leadId": L["id"], "valueAed": 2350000}); ok("close without evidence -> 400", s == 400, s)
s, o = tool(a, "lead_close_won", {"leadId": L["id"], "valueAed": 2350000, "evidence": "SPA-2026-118", "closedAt": iso(now + datetime.timedelta(days=3))}); ok("close in future -> 400", s == 400 and "close_in_future" in json.dumps(o), s)
s, o = tool(a, "lead_close_won", {"leadId": L["id"], "valueAed": 2350000, "evidence": "SPA-2026-118"})
ok("close verified: deal won with value/date, lead won", s == 200 and o["deal"]["stage"] == "won" and o["deal"]["closedAt"] and o["lead"]["stage"] == "won" and o["lead"]["nextFollowUpAt"] is None, (s, o.get("deal")))
s, o = a("GET", "/v1/re/properties"); prop = next((p for p in o.get("properties", []) if p["id"] == P["id"]), {}); ok("property marked sold", prop.get("status") == "sold", prop.get("status"))
s, o = tool(a, "lead_send_message", {"leadId": L["id"], "body": "Any more?"}); ok("won lead -> sends blocked (lead_open)", o.get("status") == "blocked" and "lead_open" in o.get("blockedBy", []), o.get("blockedBy"))
s, o = a("GET", "/v1/activity"); t = json.dumps(o); ok("viewing/offer/won logged to Activity", all(k in t for k in ("Viewing booked", "Offer accepted", "Deal won")))
print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
