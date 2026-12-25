# TN-0 smoke: /v1/tax/notices storage — create/list/get/patch, timeline events, validation, duplicate ref, owner scope, auth.
# Run: python payload_api/tax/test_tax_tn0.py --base-url=http://localhost:8787  (API started with ALLOW_DEV_SESSION=true)
import json, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error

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
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req

ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b, anon = client(), client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"ca-a+{ts}@helm.local", "name": "Arjun CA"})
b("POST", "/v1/auth/dev-session", {"email": f"ca-b+{ts}@helm.local", "name": "Other CA"})
ref = f"NTC-T-{ts[-8:]}"
base = {"ref": ref, "client": "ABC Technologies Pvt. Ltd.", "dept": "Income Tax", "section": "142(1)", "title": "Information request", "din": "ITBA/AST/S/142(1)/2026-27/1068824511",
        "period": "AY 2025-26", "received": "12 Dec 2026", "deadline": "2026-12-23", "priority": "Critical",
        "issues": [{"ask": "Explain bank deposits", "action": "Traced to sales invoices", "status": "In progress"}],
        "evidence": [{"doc": "Vendor invoices", "issue": "Issue 01", "availability": "Partial", "verification": "2 missing"}]}

s, body = anon("GET", "/v1/tax/notices"); ok("logged out -> 401", s == 401, s)
s, body = a("POST", "/v1/tax/notices", base); n = (body or {}).get("notice", {})
ok("create -> 201 with server id", s == 201 and n.get("id", "").startswith("txn_") and n.get("ref") == ref, s)
ok("create stores issues/evidence + defaults (status, assigned CA = user)", n.get("issues") == base["issues"] and n.get("evidence") == base["evidence"] and n.get("status") == "Investigation" and n.get("assignedCA") == "Arjun CA", n.get("assignedCA"))
ok("create adds 'Notice registered' timeline event", [t["text"] for t in n.get("timeline", [])] == ["Notice registered"])
nid = n.get("id")
s, body = a("POST", "/v1/tax/notices", base); ok("duplicate ref -> 409", s == 409, s)
s, body = a("POST", "/v1/tax/notices", {**base, "ref": ref + "-x", "deadline": "23/12/2026"}); ok("bad deadline format -> 400", s == 400, s)
s, body = a("POST", "/v1/tax/notices", {**base, "ref": ref + "-y", "dept": "Customs"}); ok("unknown department -> 400", s == 400, s)
s, body = a("POST", "/v1/tax/notices", {**base, "ref": ref + "-z", "hack": 1}); ok("unknown field -> 400", s == 400, s)
imp = {**base, "ref": ref + "-imp", "timeline": [{"at": "2026-12-12T10:00:00Z", "text": "Notice uploaded"}, {"at": "2026-12-21T09:52:00Z", "text": "Extraction completed"}]}
s, body = a("POST", "/v1/tax/notices", imp); tl = (body or {}).get("notice", {}).get("timeline", [])
ok("import keeps original timeline (newest first)", s == 201 and [t["text"] for t in tl] == ["Extraction completed", "Notice uploaded"] and tl[1]["at"].startswith("2026-12-12T10:00"), tl)

draft = {"text": "Reply to notice under Section 142(1)...", "checks": [{"id": "din", "label": "Quotes DIN", "ok": True, "fix": ""}], "attempts": [{"n": 1, "at": "2026-12-21T10:00:00Z", "source": "Rule template", "failed": []}]}
s, body = a("PATCH", f"/v1/tax/notices/{nid}", {"status": "Pending approval", "draft": draft, "event": "Draft matches all rules"}); n = (body or {}).get("notice", {})
ok("patch draft + status + event (checks recomputed server-side)", s == 200 and n.get("status") == "Pending approval" and n["draft"]["text"] == draft["text"] and n["draft"]["checks"] != draft["checks"] and n["timeline"][0]["text"] == "Draft matches all rules", s)
ok("patch keeps untouched data (issues)", n.get("issues") == base["issues"])
s, body = a("PATCH", f"/v1/tax/notices/{nid}", {"status": "Approved", "approval": {"by": "Arjun CA", "at": "2026-12-21T11:00:00Z"}})
ok("approval cannot be set by PATCH (TN-5: /approve only)", s == 400, s)
s, body = a("POST", f"/v1/tax/notices/{nid}/approve", {"exception": "Short test draft; approved for the persistence check"})
ok("approve endpoint stores approval", s == 200 and body["notice"]["approval"]["by"] == "Arjun CA", s)
s, body = a("PATCH", f"/v1/tax/notices/{nid}", {"draft": {"text": draft["text"] + " edited"}})
ok("draft edit after approval clears it", s == 200 and body["notice"].get("approval") is None and body["notice"]["status"] == "Needs consultant input")
s, body = a("PATCH", f"/v1/tax/notices/{nid}", {"status": "Closed forever"}); ok("unknown status -> 400", s == 400, s)
s, body = a("PATCH", f"/v1/tax/notices/{nid}", {"ref": ref + "-imp"}); ok("patch to an existing ref -> 409", s == 409, s)

s, body = a("GET", f"/v1/tax/notices/{nid}"); ok("get by id", s == 200 and body["notice"]["id"] == nid and len(body["notice"]["timeline"]) == 4, len((body or {}).get("notice", {}).get("timeline", [])))
s, body = a("GET", "/v1/tax/notices"); ok("list has both of A's notices", s == 200 and {x["ref"] for x in body["notices"]} >= {ref, ref + "-imp"})
s, body = b("GET", "/v1/tax/notices"); ok("other user sees none of A's notices", s == 200 and not any(x["ref"].startswith(ref) for x in body["notices"]))
s, body = b("GET", f"/v1/tax/notices/{nid}"); ok("other user GET -> 404", s == 404, s)
s, body = b("PATCH", f"/v1/tax/notices/{nid}", {"status": "Drafting"}); ok("other user PATCH -> 404", s == 404, s)
s, body = a("GET", f"/v1/tax/notices/{nid}"); ok("A's notice unchanged after B's attempt", body["notice"]["status"] == "Needs consultant input")
s, body = b("POST", "/v1/tax/notices", base); ok("same ref allowed for a different user", s == 201, s)

# G3: workspace reset keeps tax cases and says so
s, body = a("POST", "/v1/workspace/reset/preview", {"scope": "full"}); tax = [k for k in (body or {}).get("kept", []) if k["what"].startswith("Tax notice")]
ok("reset preview lists tax cases as kept (count 2)", s == 200 and tax and tax[0]["count"] == 2, tax)
s, body = a("POST", "/v1/workspace/reset", {"scope": "full", "confirm": "RESET"}); ok("full reset runs", s == 200, s)
s, body = a("GET", "/v1/tax/notices"); ok("tax cases + timelines survive full reset", s == 200 and len(body["notices"]) == 2 and len(next(x for x in body["notices"] if x["id"] == nid)["timeline"]) == 4)

print(f"\n{sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
