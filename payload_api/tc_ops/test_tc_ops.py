# TC1-TC8 tax operations smoke: catalog + agent tools, clients (PAN/GSTIN), compliance calendar, 44AB applicability,
# fee GST, send gated by the run's approval step, [you] UDIN step, audit stages, deadline scan, workload, settings,
# firm sharing and outsider isolation. No real email leaves the box (no mail provider in the test API).
import json, os, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:400]}" if detail and not cond else ""))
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
a, assoc, out, anon = client(), client(), client(), client()
ea, eas = f"tcown+{ts}@helm.local", f"tcassoc+{ts}@helm.local"
a("POST", "/v1/auth/dev-session", {"email": ea, "name": "Arjun CA"})
assoc("POST", "/v1/auth/dev-session", {"email": eas, "name": "Asha Associate"})
out("POST", "/v1/auth/dev-session", {"email": f"tcout+{ts}@helm.local", "name": "Outsider"})
a("POST", "/v1/tax/firm/members", {"email": eas, "role": "associate"})
tool = lambda c, name, inp: c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp})

s, _ = anon("GET", "/v1/tc/cases"); ok("not signed in -> 401", s == 401, s)
s, b = a("GET", "/v1/tc/catalog"); ok("catalog lists TC1-TC8", s == 200 and [w["code"] for w in b["workflows"]] == [f"TC{i}" for i in range(1, 9)], b)
s, b = a("GET", "/v1/agent/tools"); names = {t["name"] for t in b["tools"]}
ok("agent tools include tc_* and no real-estate ops", {"tc_open", "tc_require", "tc_compute", "tc_draft", "tc_send", "tc_set", "tc_task"} <= names and not any(n.startswith(("lead_", "ops_")) for n in names), sorted(n for n in names if n.startswith("tc")))
s, b = a("GET", "/v1/playbooks"); pbs = {p["name"]: p["id"] for p in (b or {}).get("playbooks", [])}
ok("TC playbooks installed next to Tax notice reply", "Tax notice reply" in pbs and all(any(n.startswith(f"TC{i} ") for n in pbs) for i in range(1, 9)), list(pbs))

PAN, GSTIN = "AABCS1234K", "27AABCS1234K1Z5"
s, b = a("POST", "/v1/tc/clients", {"text": f"client: Spice Route Restaurants Pvt Ltd, GSTIN: {GSTIN}, email: accounts+{ts}@spice.example"})
cid = (b or {}).get("clientId"); ok("client added; PAN taken from the GSTIN", s == 201 and b["fields"]["pan"] == PAN and b["fields"]["gstin"] == GSTIN, (s, b))
s, b = a("POST", "/v1/tc/clients", {"text": f"PAN: {PAN}, turnover: 12 crore"}); ok("same PAN finds the same client (no duplicate)", s == 201 and b["clientId"] == cid, b)
s, b = tool(a, "tc_compute", {"calc": "client_check", "recordId": cid}); o = b["output"]
ok("PAN / GSTIN check: company, state 27", s == 200 and o["ok"] and o["entityType"] == "Company" and o["stateCode"] == "27", b)
s, b = tool(a, "tc_open", {"kind": "client", "text": "client: Bad Pan Traders, PAN: ABC123"}); bad_id = b["output"]["recordId"]
s, b = tool(a, "tc_compute", {"calc": "client_check", "recordId": bad_id}); ok("invalid PAN flagged", not b["output"]["ok"] and "format" in b["output"]["issues"][0], b)
s, b = tool(a, "tc_open", {"kind": "audit", "text": "Unknown Co Ltd turnover: 2 crore"}); ok("case for an unknown client refused (no silent client)", s in (400, 404, 422) or not b.get("ok", True), (s, b))

s, b = tool(a, "tc_open", {"kind": "compliance", "text": "Spice Route Restaurants Pvt Ltd, gst: monthly, tds: yes, audit: yes, fy: 2026-27"}); comp = b["output"]["recordId"]
s, b = tool(a, "tc_compute", {"calc": "compliance_calendar", "recordId": comp}); o = b["output"]; items = {x["item"]: x["due"] for x in o["items"]}
ok("calendar: GSTR-1 Apr 2026 due 11 May, 3B 20 May", items.get("GSTR-1 for Apr 2026") == "2026-05-11" and items.get("GSTR-3B for Apr 2026") == "2026-05-20", list(items.items())[:4])
ok("calendar: March TDS due 30 April; advance tax 15 Jun", items.get("TDS deposit for Mar 2027") == "2027-04-30" and items.get("Advance tax instalment (15% cumulative)") == "2026-06-15")
ok("calendar: audit report 30 Sep, ITR 31 Oct (audit case), GSTR-9 31 Dec", items.get("Tax audit report (Form 3CA/3CB + 3CD)") == "2027-09-30" and items.get("Income-tax return AY 2027-28 (audit case)") == "2027-10-31" and items.get("GSTR-9 annual return FY 2026-27") == "2027-12-31", [k for k in items if "return" in k.lower() or "audit" in k.lower()])
made = o["remindersCreated"]; s, b = tool(a, "tc_compute", {"calc": "compliance_calendar", "recordId": comp})
ok("reminder tasks created once (rerun makes no copies)", made > 0 and b["output"]["remindersCreated"] == 0, (made, b["output"]["remindersCreated"]))

for t, cash, want in [("8 crore", "3", False), ("12 crore", "3", True), ("1.2 crore", "20", True), ("80 lakh", "20", False)]:
    s, b = tool(a, "tc_open", {"kind": "audit", "text": f"Spice Route Restaurants Pvt Ltd, turnover: {t}, cash_pct: {cash}"}); aud = b["output"]["recordId"]
    s, b = tool(a, "tc_compute", {"calc": "audit_applicability", "recordId": aud})
    ok(f"44AB: turnover {t}, cash {cash}% -> applies={want}", b["output"]["applies"] is want, b["output"])

s, b = tool(a, "tc_open", {"kind": "invoice", "text": "Spice Route Restaurants Pvt Ltd, fee: 25000, firm_state: 27"}); inv = b["output"]["recordId"]
s, b = tool(a, "tc_compute", {"calc": "fee_invoice", "recordId": inv}); o = b["output"]
ok("fee GST: same state -> CGST + SGST 18%", o["gst"] == "₹4,500" and o["split"].startswith("CGST ₹2,250") and o["total"] == "₹29,500", o)
s, b = tool(a, "tc_draft", {"recordId": inv, "template": "invoice", "to": "client"}); ok("invoice email queued (not sent)", s == 200 and b["output"]["queued"] == 1 and "₹29,500" in b["output"]["body"], b)
s, b = tool(a, "tc_send", {"recordId": inv, "approvalActionId": "action_fake"}); ok("send without the run's approval -> 403", s == 403 or (b or {}).get("error", {}).get("code") == "approval_required", (s, b))

def run_to_wait(pid, prompt):
    s, b = a("POST", f"/v1/playbooks/{pid}/runs", {"input": {"prompt": prompt}}); rid = b["run"]["id"]
    for _ in range(60):
        r = a("GET", f"/v1/workflow-runs/{rid}")[1]["run"]
        if r["status"] in ("waiting_approval", "succeeded", "failed"): return r
        time.sleep(1)
    return r
def waiting_action(r):
    st = next(x for x in r["stepStates"] if x["status"] == "waiting_approval"); return st["id"], st["output"]["approvalActionId"]
pid = next(v for k, v in pbs.items() if k.startswith("TC7 "))
r = run_to_wait(pid, "run TC7 Fee invoice for Spice Route Restaurants Pvt Ltd, fee: 25000, firm_state: 27")
ok("TC7 run pauses at the approval step", r["status"] == "waiting_approval", (r["status"], r.get("error")))
sid, act = waiting_action(r); s, _ = a("POST", f"/v1/actions/{act}/approve", {})
for _ in range(60):
    r = a("GET", f"/v1/workflow-runs/{r['id']}")[1]["run"]
    if r["status"] in ("succeeded", "failed"): break
    time.sleep(1)
send = next(x for x in r["stepStates"] if x["id"] == "send")
res = (send.get("output") or {}).get("output", {})
ok("after approval the send step runs once; no mail provider -> nothing reported as sent", r["status"] == "succeeded" and res.get("processed") == 1 and res.get("sent") == 0, (r["status"], send))

pid = next(v for k, v in pbs.items() if k.startswith("TC3 "))
r = run_to_wait(pid, "run TC3 Tax audit for Spice Route Restaurants Pvt Ltd, turnover: 12 crore, cash_pct: 20")
sid, act = waiting_action(r); a("POST", f"/v1/actions/{act}/approve", {})
for _ in range(60):
    r = a("GET", f"/v1/workflow-runs/{r['id']}")[1]["run"]
    if r["status"] == "waiting_approval" and waiting_action(r)[0] == "udin": break
    time.sleep(1)
sid, act = waiting_action(r); ok("TC3 waits at the [you] UDIN step", sid == "udin", sid)
s, _ = a("POST", f"/v1/tc/portal/{act}", {"value": "123"}); ok("malformed UDIN refused", s == 400, s)
s, _ = assoc("POST", f"/v1/tc/portal/{act}", {"value": "26123456ABCDEFGHIJ"}); ok("associate cannot enter the UDIN", s == 403, s)
s, b = a("POST", f"/v1/tc/portal/{act}", {"value": "26123456ABCDEFGHIJ"}); ok("CA enters the UDIN", s == 200 and b["field"] == "udin", (s, b))
for _ in range(60):
    r = a("GET", f"/v1/workflow-runs/{r['id']}")[1]["run"]
    if r["status"] in ("succeeded", "failed"): break
    time.sleep(1)
ok("TC3 finishes; audit marked signed", r["status"] == "succeeded", (r["status"], r.get("error")))
s, b = a("GET", "/v1/tc/audits"); signed = [x for x in b["audits"] if x["status"] == "signed"]
ok("audit list shows signed audit with its UDIN", s == 200 and signed and signed[0]["numbers"].get("udin") == "26123456ABCDEFGHIJ", b["audits"][:2])
nu = tool(a, "tc_open", {"kind": "audit", "text": "Bad Pan Traders, turnover: 3 crore"})[1]["output"]["recordId"]
s, _ = a("PATCH", f"/v1/tc/audits/{nu}", {"stage": "signed"}); ok("audit cannot be signed without a UDIN", s == 409, s)
s, b = a("PATCH", f"/v1/tc/audits/{signed[0]['id']}", {"stage": "filed"}); ok("audit moves to filed", s == 200 and b["status"] == "filed", (s, b))
s, _ = assoc("PATCH", f"/v1/tc/audits/{signed[0]['id']}", {"stage": "review"}); ok("associate cannot move audit stages", s == 403, s)

a("POST", "/v1/tax/notices", {"ref": f"NTC-TC-{ts[-6:]}", "client": "Spice Route Restaurants Pvt Ltd", "dept": "Income Tax", "section": "142(1)", "period": "AY 2025-26", "deadline": (datetime.date.today() + datetime.timedelta(days=3)).isoformat(), "priority": "High", "status": "New", "assignedCA": "Arjun CA", "issues": [], "evidence": [], "reconcile": [], "intake": None})
s, b = tool(a, "tc_compute", {"calc": "deadline_scan"}); o = b["output"]
ok("deadline scan finds the notice due in 3 days", s == 200 and any(f"NTC-TC-{ts[-6:]}" in x["item"] for x in o["items"]), o)
s, b = tool(a, "tc_compute", {"calc": "workload"}); ok("workload per CA", s == 200 and any(x["who"] == "Arjun CA" and x["notices"] >= 1 for x in b["output"]["staff"]), b["output"])

s, b = assoc("GET", "/v1/tc/clients"); ok("firm associate sees the firm's clients", s == 200 and any(c["id"] == cid for c in b["clients"]), s)
s, b = out("GET", "/v1/tc/clients"); ok("outsider sees none of them", s == 200 and not any(c["id"] == cid for c in b["clients"]), s)
s, b = tool(out, "tc_compute", {"calc": "client_check", "recordId": cid}); ok("outsider cannot use a firm case through the agent", s == 404 or (b or {}).get("error", {}).get("code") == "case_not_found", (s, b))
s, b = a("PUT", "/v1/tc/settings", {"reminderDaysBefore": 10}); ok("CA changes a setting", s == 200 and b["settings"]["reminderDaysBefore"] == 10, (s, b))
s, _ = assoc("PUT", "/v1/tc/settings", {"reminderDaysBefore": 3}); ok("associate cannot change settings", s == 403, s)
s, _ = a("PUT", "/v1/tc/settings", {"unknownKey": 1}); ok("unknown setting refused (400)", s == 400, s)

print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
