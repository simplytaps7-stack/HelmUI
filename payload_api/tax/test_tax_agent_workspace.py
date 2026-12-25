# T-B1/T-B2/T-B3 + §9 smoke: tax agent tools, case activity, case workflows, restaurant notice intake, 40A(3), question N/A.
import json, os, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=120); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"ca-ws+{ts}@helm.local", "name": "Arjun CA"})
b("POST", "/v1/auth/dev-session", {"email": f"ca-wsb+{ts}@helm.local", "name": "Other CA"})

s, t = a("GET", "/v1/agent/tools"); names = [x["name"] for x in (t or {}).get("tools", [])]
ok("agent tools: tax tools present, no real-estate tools", {"tax_list_notices", "tax_case_status", "tax_find_evidence", "tax_investigate", "tax_draft_reply", "tax_validate_strategy"} <= set(names) and not any(n.startswith(("lead_", "deal_", "viewing_")) for n in names), len(names))

POINTS = ["Explain all sources of income and restaurant business activities.", "Submit P&L, Balance Sheet and applicable audit reports.",
  "Explain the PetPooja turnover of Rs. 24,76,018 not disclosed in the ITR.", "Explain the business reasons for cash payments.",
  "Declare whether any legal proceedings or stay orders exist.", 'Mark non-applicable questions as "Not Applicable".']
text = "Notice under section 142(1) of the Income-tax Act, 1961\nPAN: AABCS1234K\nAssessment Year 2025-26\n" + "\n".join(f"{i+1}\t{p}" for i, p in enumerate(POINTS))
s, body = a("POST", "/v1/tax/notices/extract", {"text": text}); x = (body or {}).get("extraction", {}); iss = x.get("issues", [])
ok("tab-numbered points are read; the 'mark not applicable' instruction is skipped", s == 200 and len(iss) == 5, (s, len(iss)))
docs = [d for i in iss for d in i["expectedEvidence"]]
ok("restaurant / POS documents suggested", all(d in docs for d in ["Note on all income sources", "Profit & loss account", "Balance sheet", "Tax audit report (Form 3CA/3CB + 3CD)", "POS (PetPooja) sales export", "Declaration of legal proceedings / stay orders (or nil)"]), docs)
ok("PetPooja amount captured", any(i.get("amount") == "24,76,018" for i in iss))

case = {"ref": f"NTC-WS-{ts[-8:]}", "client": "Spice Route Restaurants Pvt Ltd", "dept": "Income Tax", "section": "142(1)", "period": "AY 2025-26", "deadline": "2027-01-05", "priority": "High", "status": "New",
        "issues": [{"ask": i["ask"], "action": "", "status": "Evidence gap", "amount": i.get("amount"), "expectedEvidence": i["expectedEvidence"]} for i in iss], "evidence": [], "reconcile": [], "intake": None}
s, body = a("POST", "/v1/tax/notices", case); n = (body or {}).get("notice", {}); nid = n.get("id")
ok("case registered", s == 201 and nid, s)
s, body = a("POST", f"/v1/tax/notices/{nid}/evidence/match", {}); ok("evidence matched", s == 200, s)
n = body["notice"]; iss2 = [dict(i, status="Not applicable") if k == 4 else i for k, i in enumerate(n["issues"])]
ev = [dict(e, availability="Available", verification="Not applicable") if e.get("issue") == "Issue 05" and e.get("auto") else e for e in n["evidence"]]
s, body = a("PATCH", f"/v1/tax/notices/{nid}", {"issues": iss2, "evidence": ev, "event": "Question 5 marked not applicable"}); ok("question 5 marked not applicable", s == 200, s)
s, body = a("POST", f"/v1/tax/notices/{nid}/investigate", {}); n = (body or {}).get("notice", {})
f5 = [f for f in n.get("findings", []) if f["issue"] == "Issue 05"]
ok("N/A question -> support 'Not applicable'", s == 200 and f5 and f5[0]["support"] == "Not applicable", f5)
ok("Section 40A(3) pointer added (Unverified) for the cash-payment question", any(l["provision"] == "Section 40A(3)" and l["status"] == "Unverified" for l in n.get("legal", [])), [l["provision"] for l in n.get("legal", [])])
parts = [r["particular"] for r in n.get("reconcile", []) if r.get("issue")]
ok("reconciliation rows: POS vs ITR and 40A(3) cash limit", any("PetPooja" in p for p in parts) and any("40A(3)" in p for p in parts), parts)

s, body = a("POST", f"/v1/tax/notices/{nid}/activity", {"text": "Client will send the PetPooja export on Monday"}); ok("note added", s == 201, s)
s, body = a("GET", f"/v1/tax/notices/{nid}/activity"); evs = (body or {}).get("events", [])
ok("activity lists people's events with kind", s == 200 and any(e["kind"] == "person" and "PetPooja export" in e["text"] for e in evs), s)
s, _ = b("GET", f"/v1/tax/notices/{nid}/activity"); ok("other firm cannot read the activity", s == 404, s)
s, body = a("GET", "/v1/tax/activity"); ok("firm-wide activity feed", s == 200 and any(e.get("noticeId") == nid for e in body.get("events", [])), s)

s, body = a("GET", f"/v1/tax/notices/{nid}/workflows"); ok("case workflows list 'Tax notice reply'", s == 200 and any(p["name"] == "Tax notice reply" for p in body["playbooks"]), s)
s, body = a("POST", f"/v1/tax/notices/{nid}/workflows", {}); run = (body or {}).get("run", {})
ok("workflow started from the case", s == 201 and run.get("id"), s)
s, body = a("POST", f"/v1/tax/notices/{nid}/workflows", {}); ok("second start while running -> 409", s == 409 and body["error"]["code"] == "workflow_running", s)
st = None
for _ in range(60):
    s, body = a("GET", f"/v1/tax/notices/{nid}/workflows"); st = body["runs"][0]["status"]
    if st == "waiting_approval": break
    time.sleep(1)
ok("run pauses at the CA approval step", st == "waiting_approval", st)
s, body = a("POST", "/v1/agent/tools/tax_validate_strategy/execute", {"input": {"notice": nid, "approvalActionId": "action_fake"}})
ok("validate strategy without an approved workflow step -> 403", s == 403, s)
s, _ = b("POST", f"/v1/tax/notices/{nid}/workflows", {}); ok("other firm cannot start a workflow on the case", s == 404, s)

print(f"\n{sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
