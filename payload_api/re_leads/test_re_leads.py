# Real Estate leads smoke: CRUD, isolation, plus M1 lead model v2 (SLA, dedupe, score->priority, data rules, contact state, team assignment).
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
sa = a("POST", "/v1/auth/dev-session", {"email": f"lead-a+{ts}@helm.local", "name": "A"}); ok("dev session A", sa[0] == 200)
sb = b("POST", "/v1/auth/dev-session", {"email": f"lead-b+{ts}@helm.local", "name": "B"}); ok("dev session B", sb[0] == 200)
B_ID, B_EMAIL = sb[1]["user"]["id"], f"lead-b+{ts}@helm.local"
s, body = a("GET", "/v1/re/leads"); ok("empty list", s == 200 and body["leads"] == [] and body["stats"]["total"] == 0, s)
s, _ = a("POST", "/v1/re/leads", {"name": ""}); ok("name required -> 400", s == 400, s)
s, _ = a("POST", "/v1/re/leads", {"name": "X", "stage": "bogus"}); ok("bad stage -> 400", s == 400, s)
s, _ = a("POST", "/v1/re/leads", {"name": "X", "email": "not-an-email"}); ok("bad email -> 400", s == 400, s)
s, body = a("POST", "/v1/re/leads", {"name": "Ananya Rao", "phone": "+91 90000 00000", "interest": "3 BHK · Whitefield", "budget": "₹1.8 Cr", "source": "referral"})
lead = (body or {}).get("lead") or {}; ok("create lead", s == 201 and lead.get("stage") == "new" and lead.get("interest") == "3 BHK · Whitefield", s)
a("POST", "/v1/re/leads", {"name": "Siddharth Mehta", "interest": "Villa · Sarjapur", "stage": "contacted"})
s, body = a("GET", "/v1/re/leads"); st = body["stats"]
ok("list + stats", s == 200 and st["total"] == 2 and st["active"] == 2 and st["stages"]["contacted"] == 1, st)
s, body = a("PATCH", f"/v1/re/leads/{lead.get('id')}", {"stage": "viewing"}); ok("stage change", s == 200 and body["lead"]["stage"] == "viewing", s)
s, body = a("GET", "/v1/activity"); text = json.dumps(body)
ok("stage change logged to Activity", "Lead stage" in text and "new" in text and "viewing" in text)
s, body = b("GET", "/v1/re/leads"); ok("user B sees none of A's leads", s == 200 and body["stats"]["total"] == 0)
s, _ = b("PATCH", f"/v1/re/leads/{lead.get('id')}", {"stage": "lost"}); ok("user B cannot edit A's lead -> 404", s == 404, s)
s, _ = b("DELETE", f"/v1/re/leads/{lead.get('id')}"); ok("user B cannot delete A's lead -> 404", s == 404, s)
s, _ = a("DELETE", f"/v1/re/leads/{lead.get('id')}"); ok("owner delete", s == 200, s)
s, body = a("GET", "/v1/re/leads"); ok("deleted lead gone", body["stats"]["total"] == 1)

# ---- M1 lead model v2 ----
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})  # open all day: the business-hours SLA clock (M22) then equals plain 5 minutes
s, body = a("POST", "/v1/re/leads", {"name": "Omar Haddad", "email": f"omar+{ts}@example.com", "phone": "+971 50 123 4567"}); L = (body or {}).get("lead") or {}
sla = (datetime.datetime.fromisoformat(L.get("slaDueAt", "2000-01-01T00:00:00+00:00").replace("Z", "+00:00")) - datetime.datetime.fromisoformat(L.get("createdAt", "2000-01-01T00:00:00+00:00").replace("Z", "+00:00"))).total_seconds()
ok("create sets 5-min SLA, unscored, not_attempted", s == 201 and 290 <= sla <= 310 and L["priority"] == "unscored" and L["contactState"] == "not_attempted" and L["consent"] == "unknown", (s, sla))
s, body = a("POST", "/v1/re/leads", {"name": "Omar dup", "email": f"OMAR+{ts}@example.com"}); ok("duplicate email -> 409 with existingId", s == 409 and json.dumps(body).count(L.get("id", "?")) >= 1, s)
s, body = a("POST", "/v1/re/leads", {"name": "Omar dup2", "phone": "971501234567"}); ok("duplicate phone (other format) -> 409", s == 409, s)
for sc, pr in ((72, "high"), (45, "medium"), (10, "low")):
    s, body = a("PATCH", f"/v1/re/leads/{L.get('id')}", {"score": sc, "scoreReasons": ["test"]}); ok(f"score {sc} -> priority {pr}", s == 200 and body["lead"]["priority"] == pr, s)
s, body = a("PATCH", f"/v1/re/leads/{L.get('id')}", {"stage": "lost"}); ok("lost without reason -> 400", s == 400 and "lost_reason_required" in json.dumps(body), s)
s, body = a("PATCH", f"/v1/re/leads/{L.get('id')}", {"stage": "won"}); ok("won without evidence -> 400", s == 400 and "won_evidence_required" in json.dumps(body), s)
s, _ = a("POST", "/v1/re/deals", {"title": "Omar villa", "leadId": L.get("id"), "stage": "won", "valueAed": 2500000, "closedAt": "2026-12-01T00:00:00.000Z"}); ok("create won deal linked to lead", s == 201, s)
s, body = a("PATCH", f"/v1/re/leads/{L.get('id')}", {"stage": "won"}); ok("won with linked won deal -> 200", s == 200 and body["lead"]["stage"] == "won", s)
s, body = a("POST", "/v1/re/leads", {"name": "Lina", "email": f"lina+{ts}@example.com"}); L2 = (body or {}).get("lead") or {}
s, body = a("PATCH", f"/v1/re/leads/{L2.get('id')}", {"stage": "lost", "lostReason": "Bought elsewhere"}); ok("lost with reason -> 200", s == 200 and body["lead"]["lostReason"] == "Bought elsewhere", s)
s, body = a("POST", "/v1/re/leads", {"name": "Karan", "phone": "+44 7700 900123"}); L3 = (body or {}).get("lead") or {}
s, body = a("PATCH", f"/v1/re/leads/{L3.get('id')}", {"contactState": "attempted"}); ok("first contact sets firstResponseAt + lastContactAt", s == 200 and body["lead"]["firstResponseAt"] and body["lead"]["lastContactAt"], s)
s, body = a("PATCH", f"/v1/re/leads/{L3.get('id')}", {"contactState": "opted_out"}); ok("opted_out sets consent opted_out", s == 200 and body["lead"]["consent"] == "opted_out", s)
s, body = a("GET", "/v1/re/leads"); ok("stats include priorities + slaBreached", s == 200 and "priorities" in body["stats"] and body["stats"]["slaBreached"] == 0, body["stats"])
# team assignment: A adds B as active team member (email = B's login)
s, _ = a("PATCH", f"/v1/re/leads/{L3.get('id')}", {"assignedUserId": B_ID}); ok("assign to non-member -> 400", s == 400, s)
s, body = a("POST", "/v1/re/team", {"name": "Agent B", "email": B_EMAIL, "status": "active"}); TM = (body or {}).get("member") or {}; ok("add B to team", s == 201, s)
s, body = a("GET", "/v1/re/leads/assignees"); ok("assignees lists B", s == 200 and any(x["userId"] == B_ID for x in body["assignees"]), s)
s, body = a("PATCH", f"/v1/re/leads/{L3.get('id')}", {"assignedUserId": B_ID}); ok("assign lead to B", s == 200 and body["lead"]["assignedUserId"] == B_ID, s)
s, body = b("GET", "/v1/re/leads"); ok("B sees only the assigned lead as assignee", s == 200 and [l["id"] for l in body["leads"]] == [L3.get("id")] and body["leads"][0]["access"] == "assignee", [l["id"] for l in body["leads"]])
s, body = b("PATCH", f"/v1/re/leads/{L3.get('id')}", {"stage": "contacted", "notes": "Called"}); ok("assignee can update stage/notes", s == 200 and body["lead"]["stage"] == "contacted", s)
s, _ = b("PATCH", f"/v1/re/leads/{L3.get('id')}", {"assignedUserId": None}); ok("assignee cannot reassign -> 403", s == 403, s)
s, _ = b("PATCH", f"/v1/re/leads/{L3.get('id')}", {"name": "Hacked"}); ok("assignee cannot rename -> 403", s == 403, s)
s, _ = b("DELETE", f"/v1/re/leads/{L3.get('id')}"); ok("assignee cannot delete -> 404", s == 404, s)
s, _ = b("PATCH", f"/v1/re/leads/{L2.get('id')}", {"notes": "x"}); ok("B cannot touch unassigned lead -> 404", s == 404, s)
s, _ = a("PATCH", f"/v1/re/team/{TM.get('id')}", {"status": "inactive"})
s, body = b("GET", "/v1/re/leads"); ok("inactive member loses access", s == 200 and body["stats"]["total"] == 0, body["stats"]["total"])
print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
