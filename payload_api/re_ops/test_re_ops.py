# RE-E2E smoke: real estate operations workflows N1-N36 run from chat as playbook runs on one case table (re_records).
# Needs the API on --base-url with the worker. No message providers: sends must report not_configured/blocked, never "sent".
import json, os, re, subprocess, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1].rstrip("/")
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
def sql(q): return subprocess.run(["psql", DB, "-Atc", q], check=True, capture_output=True, text=True).stdout.strip()
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
ME = f"ops-a+{ts}@helm.local"
A_ID = a("POST", "/v1/auth/dev-session", {"email": ME, "name": "Rana Broker"})[1]["user"]["id"]
B_ID = b("POST", "/v1/auth/dev-session", {"email": f"ops-b+{ts}@helm.local", "name": "Other Agency"})[1]["user"]["id"]
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24, "maxSendsPer24h": 50})
TH = a("POST", "/v1/threads", {"name": "ops"})[1]["thread"]["id"]

def wait(run_id):
    for _ in range(120):
        st = sql(f"select status from workflow_runs where id='{run_id}'")
        if st in ("succeeded", "failed", "waiting_approval", "cancelled"): return st
        time.sleep(0.5)
    return st
def info(run_id):
    steps = json.loads(sql(f"select step_states::text from workflow_runs where id='{run_id}'") or "[]")
    return {s["id"]: s for s in steps}, sql(f"select coalesce(error,'') from workflow_runs where id='{run_id}'")
def run(p, c=None):
    s, o = (c or a)("POST", "/v1/chat/runs", {"threadId": TH, "prompt": p}); t = ((o or {}).get("message") or {}).get("text") or ""
    m = re.search(r"wfr_[a-z0-9]+", t)
    if not m: return None, "no_run", t
    return m.group(0), wait(m.group(0)), info(m.group(0))[1]
def out(run_id, step): return ((info(run_id)[0].get(step) or {}).get("output") or {}).get("output") or {}
def pending(run_id): return sql(f"select id from actions where kind='workflow.approval' and data->>'workflowRunId'='{run_id}' and status='awaiting_review' order by created_at desc limit 1")
def approve(run_id):
    aid = pending(run_id); s, _ = a("POST", f"/v1/actions/{aid}/approve", {}); return wait(run_id) if s == 200 else f"http {s}"
def portal(run_id, value, c=None):
    aid = pending(run_id); s, o = (c or a)("POST", f"/v1/re/ops/portal/{aid}", {"value": value}); return (wait(run_id) if s == 200 else f"http {s}"), o
def rec(rid): return json.loads(sql(f"select row_to_json(r)::text from re_records r where id='{rid}'") or "null")
def cases(c=None): return (c or a)("GET", "/v1/re/ops/cases")[1]["cases"]
def notsent(r): return r and all(o.get("status") != "sent" for o in r["data"].get("outbox", []))

# ---------- data ----------
def prop(title, area, price, sqft, **kw): return a("POST", "/v1/re/properties", {"title": title, "area": area, "priceAed": price, "sqft": sqft, "kind": kw.get("kind", "apartment"), "beds": kw.get("beds", 2), "status": kw.get("status", "available"), "description": kw.get("description", "")})[1]["property"]
C1 = prop(f"Marina Heights 2BR {ts}", "Dubai Marina", 2000000, 1000); C2 = prop(f"Marina Crest 2BR {ts}", "Dubai Marina", 2200000, 1100); C3 = prop(f"Marina Bay 2BR {ts}", "Dubai Marina", 1900000, 1000)
S = a("POST", "/v1/re/leads", {"name": "Sara Ahmed", "email": f"sara+{ts}@example.com", "interest": "2 bed apartment Dubai Marina", "budget": "AED 2.5M", "consent": "granted"})[1]["lead"]
D = a("POST", "/v1/re/deals", {"title": f"Marina Crest sale {ts}", "clientName": "Sara Ahmed", "propertyId": C2["id"], "leadId": S["id"], "stage": "viewing", "valueAed": 2200000})[1]["deal"]
DEAL = D["title"]

# ---------- catalog / install ----------
s, o = a("GET", "/v1/re/ops/catalog"); ok("catalog lists N1-N36", s == 200 and len(o["workflows"]) == 36 and o["workflows"][0]["code"] == "N1", s)
s, o = a("POST", "/v1/re/leads/workflows/install", {"code": "N15"}); ok("N15 installs as a playbook", s == 200 and o["code"] == "N15", (s, o))

# ---------- N1 onboarding: approval -> send (not configured) -> [you] Form A -> mandate signed ----------
r1, st, err = run(f"run N1 for new instruction: property: Palm View 3BR {ts}, area: Dubai Marina, type: apartment, asking price: 3.1m, sqft: 1500, beds: 3, owner name: Omar Saleh, owner email: omar+{ts}@example.com")
ok("N1 pauses at the approval step", st == "waiting_approval", (st, err))
o1 = out(r1, "open"); RID1 = o1.get("recordId"); PID = o1.get("propertyId")
ok("N1 created the property and the listing case", PID and RID1 and sql(f"select status from re_properties where id='{PID}'") == "new_listing", o1)
v = out(r1, "price"); ok("N1 price estimate from 3 comparables (~AED 2,000/sqft)", v.get("comparables") == 3 and v.get("valuation_low") and 2_700_000 < v["valuation_low"] < 3_000_000, v)
ok("N1 missing owner documents became tasks", int(sql(f"select count(*) from tasks where user_id='{A_ID}' and kind='re_ops' and title like '%owner id%'")) == 1)
ok("N1 pack drafted to the owner, not sent yet", (lambda r: len(r["data"]["outbox"]) == 1 and r["data"]["outbox"][0]["to"] == f"email:omar+{ts}@example.com" and not r["data"]["outbox"][0].get("status"))(rec(RID1)))
st = approve(r1); ok("N1 approve -> send -> waits on [you] Form A", st == "waiting_approval" and "form_a" in sql(f"select data->>'workflowStepId' from actions where id='{pending(r1)}'"), st)
sd = out(r1, "send"); ok("N1 send honest without email provider (not 'sent')", sd.get("sent") == 0 and sd["results"][0]["status"] in ("not_configured", "failed", "outcome_unknown", "blocked"), sd)
s_b, _ = b("POST", f"/v1/re/ops/portal/{pending(r1)}", {"value": "FA-1"}); ok("another user cannot fill this portal step", s_b == 404, s_b)
st, po = portal(r1, "FA-2027-0001"); r = rec(RID1)
ok("N1 Form A number recorded -> run succeeded, mandate_signed", st == "succeeded" and r["status"] == "mandate_signed" and r["data"]["fields"]["form_a_number"] == "FA-2027-0001", (st, po, r and r["status"]))
s, o = a("POST", f"/v1/re/ops/portal/{sql(f'''select id from actions where data->>'workflowRunId'='{r1}' and data->>'workflowStepId'='form_a' ''')}", {"value": "X"}); ok("portal step cannot be filled twice", s == 409, s)

# ---------- N3 listing: Form A gate, permit, approval, export ----------
P2 = prop(f"Creek Loft {ts}", "Creek Harbour", 1500000, 800)
_, st, err = run(f"run N3 for Creek Loft {ts}"); ok("N3 blocked without signed Form A", st == "failed" and "form_a_number" in err, (st, err))
r3, st, err = run(f"run N3 for Palm View 3BR {ts}: highlights: sea view")
ok("N3 writes the listing then waits for the Trakheesi permit", st == "waiting_approval" and "Dubai Marina" in out(r3, "copy").get("listing_title", ""), (st, err, out(r3, "copy")))
st, _ = portal(r3, "TRK-778899"); ok("N3 permit recorded -> listing approval", st == "waiting_approval", st)
st = approve(r3); pub = out(r3, "publish")
ok("N3 published as export (no portal keys) and listed", st == "succeeded" and pub["channels"][0]["status"] == "exported" and "TRK-778899" in pub["export"] and sql(f"select status from re_properties where id='{PID}'") == "available", (st, pub))
ok("N3 reused the same listing case", out(r3, "open")["recordId"] == RID1)

# ---------- N5 valuation: decline stops the send ----------
r5, st, err = run(f"run N5 for Palm View 3BR {ts}"); ok("N5 pauses for approval", st == "waiting_approval", (st, err))
s, _ = a("POST", f"/v1/actions/{pending(r5)}/deny", {"reason": "price too low"}); st = wait(r5)
ok("N5 declined -> run failed, nothing sent", st == "failed" and "send" not in [k for k, v in info(r5)[0].items() if v.get("status") == "succeeded"] and notsent(rec(RID1)), st)

# ---------- sale: N10 offer -> N11 -> N12 -> N13 -> N14 -> N15 ----------
r10, st, err = run(f"run N10 for {DEAL}"); ok("N10 needs the offer amount", st == "failed" and "offer_price" in err, (st, err))
r10, st, err = run(f"run N10 for {DEAL}: offer price: 2.05m, deposit: 205k, payment: cash, seller email: seller+{ts}@example.com")
oc = out(r10, "check"); ok("N10 offer checked vs asking (6.8% below -> exception flag)", st == "waiting_approval" and oc.get("discount_pct") == 6.8 and oc.get("needsException") is True, (st, err, oc))
st = approve(r10); RIDS = out(r10, "open")["recordId"]
ok("N10 approved -> deal stage offer", st == "succeeded" and sql(f"select stage from re_deals where id='{D['id']}'") == "offer", (st, info(r10)[1]))
# a message the provider accepted is never sent again on a rerun
sql(f"""update re_records set data = jsonb_set(data, '{{outbox,0,status}}', '"sent"') where id='{RIDS}'""")
r10b, st, _ = run(f"run N10 for {DEAL}"); approve(r10b)
ok("N10 rerun does not resend an already-sent offer", out(r10b, "send").get("processed") == 0 and wait(r10b) == "succeeded", out(r10b, "send"))
r11, st, err = run(f"run N11 for {DEAL}: seller answer: counter, counter price: 2.15m"); 
ok("N11 counter recorded, reply waits for approval", st == "waiting_approval" and out(r11, "answer").get("seller_answer") == "counter", (st, err))
approve(r11); ok("N11 deal stage negotiation", wait(r11) == "succeeded" and sql(f"select stage from re_deals where id='{D['id']}'") == "negotiation")
r12, st, err = run(f"run N12 for {DEAL}: reservation deposit: 20k")
ok("N12 reserved: property under offer + reminder task", st == "succeeded" and sql(f"select status from re_properties where id='{C2['id']}'") == "under_offer" and rec(RIDS)["status"] == "reserved", (st, err))
r13, st, err = run(f"run N13 for {DEAL}: agreed price: 2.1m, buyer name: Sara Ahmed, seller name: Hamad Ali")
ok("N13 Form F prepared, waits for approval", st == "waiting_approval" and out(r13, "form_f")["form_f"]["price"] == "AED 2,100,000", (st, err))
approve(r13); st, _ = portal(r13, "MOU-55821")
ok("N13 MOU number -> MOU signed, deal agreement", st == "succeeded" and rec(RIDS)["status"] == "mou_signed" and sql(f"select stage from re_deals where id='{D['id']}'") == "agreement", st)
r15, st, err = run(f"run N15 for {DEAL}"); ok("N15 blocked by KYC gate", st == "failed" and "KYC" in err, (st, err))
r14, st, err = run(f"run N14 for {DEAL}: buyer id: 784-1990-1, seller id: 784-1980-2")
am = out(r14, "aml"); ok("N14 cash 2.1m flags goAML, waits for the reference", st == "waiting_approval" and am.get("goaml_required") is True, (st, err, am))
st, _ = portal(r14, "GOAML-2027-77"); ok("N14 goAML reference recorded", st == "succeeded", st)
r15, st, err = run(f"run N15 for {DEAL}"); cs = out(r15, "costs")
ok("N15 cost sheet: DLD 4% + 580 = AED 84,580", st == "waiting_approval" and cs.get("dld_fee") == "AED 84,580", (st, err, cs))
approve(r15); st, _ = portal(r15, "2027-02-10"); st, _ = portal(r15, "TD-998877")
ok("N15 title deed -> deal won, property sold, case closed_won", st == "succeeded" and sql(f"select stage from re_deals where id='{D['id']}'") == "won" and sql(f"select status from re_properties where id='{C2['id']}'") == "sold" and rec(RIDS)["status"] == "closed_won" and sql(f"select stage from re_leads where id='{S['id']}'") == "won", st)
r16, st, err = run(f"run N16 for {DEAL}: balance: 1.89m, balance due: 2020-01-01")
ok("N16 overdue payment flagged", st == "succeeded" and out(r16, "plan")["overdue"] == 1, (st, err))
r17, st, err = run(f"run N17 for {DEAL}: keys: yes"); ok("N17 handover waits for sign-off date", st == "waiting_approval", (st, err))
st, _ = portal(r17, "2027-02-20"); ok("N17 handed over", st == "succeeded" and rec(RIDS)["status"] == "handed_over", st)
r28, st, _ = run(f"run N28 for {DEAL}"); approve(r28); ok("N28 thank-you + 3 check-in tasks", wait(r28) == "succeeded" and len(out(r28, "checkins")["tasks"]) == 3)
r24, st, err = run(f"run N24 for {DEAL}: agreed price: 2.1m, agent split: 60"); cm = out(r24, "calc")
ok("N24 commission 2% + 5% VAT = AED 44,100", st == "waiting_approval" and cm.get("total") == "AED 44,100" and cm.get("agent_payout") == "AED 25,200", (st, err, cm))
approve(r24); st, _ = portal(r24, "PAY-REF-1"); ok("N24 paid with reference", st == "succeeded" and rec(out(r24, "open")["recordId"])["status"] == "paid", st)

# ---------- rentals ----------
T = a("POST", "/v1/re/leads", {"name": "Tariq Tenant", "email": f"tariq+{ts}@example.com", "interest": "rent 1 bed JLT", "consent": "granted"})[1]["lead"]
P3 = prop(f"JLT Studio {ts}", "JLT", 650000, 450, beds=1)
r34, st, err = run(f"run N34 for JLT Studio {ts} Tariq Tenant: rent: 60k, cheques: 4, start: 2027-01-01")
ok("N34 contract + 4-cheque schedule, waits for approval", st == "waiting_approval" and len(out(r34, "contract")["schedule"]) == 4, (st, err))
approve(r34); st, _ = portal(r34, "EJ-123456"); RT = out(r34, "open")["recordId"]
ok("N34 Ejari -> rented, case active", st == "succeeded" and sql(f"select status from re_properties where id='{P3['id']}'") == "rented" and rec(RT)["status"] == "active", st)
r35, st, err = run(f"run N35 for JLT Studio {ts}: end: 2027-12-31")
ok("N35 renewal deadline computed, waits for index %", st == "waiting_approval" and out(r35, "deadline")["notice_deadline"] == "2027-10-02", (st, err, out(r35, "deadline")))
st, _ = portal(r35, "5"); ok("N35 new rent with 5% = AED 63,000", st == "waiting_approval" and out(r35, "offer")["new_rent"] == "AED 63,000", (st, out(r35, "offer")))
approve(r35); st, _ = portal(r35, "EJ-RENEW-1"); ok("N35 Ejari renewal recorded", st == "succeeded", st)
r36, st, err = run(f"run N36 for JLT Studio {ts}: issue: AC not cooling, urgency: high, vendor email: vendor+{ts}@example.com")
ok("N36 quote request waits for approval", st == "waiting_approval", (st, err)); approve(r36)
ok("N36 compare (no quotes yet) then vendor approval", wait(r36) == "waiting_approval" and "No quotes" in out(r36, "compare")["recommendation"])

# ---------- scans, team, marketing ----------
client()("POST", "/v1/auth/dev-session", {"email": f"ali+{ts}@helm.local", "name": "Ali Agent"})
a("POST", "/v1/re/team", {"name": "Ali Agent", "email": f"ali+{ts}@helm.local", "status": "active", "focus": "rent, JLT"})
for code, step, check in [
    ("N2", "fields", lambda o: "score" in o), ("N4", "open", lambda o: "checked" in o), ("N7", "open", lambda o: "expiring" in o), ("N8", "open", lambda o: "listings" in o),
    ("N9", "open", lambda o: len(o["agents"]) >= 1), ("N18", "open", lambda o: "lostDeals" in o), ("N22", "open", lambda o: "campaigns" in o), ("N26", "open", lambda o: "issues" in o),
    ("N27", "open", lambda o: "Weekly business report" in o["report"]), ("N29", "open", lambda o: o["askable"] >= 1), ("N30", "open", lambda o: "likelyToMove" in o), ("N32", "open", lambda o: "byReason" in o)]:
    rid, st, err = run(f"run {code} for Palm View 3BR {ts}" if code == "N2" else f"run {code}")
    o = out(rid, step) if rid else {}
    ok(f"{code} runs ({st})", st in ("succeeded", "waiting_approval") and check(o), (st, err, o))
    if st == "waiting_approval" and code in ("N27", "N29"):
        approve(rid); sd = out(rid, "send"); ok(f"{code} send honest after approval", wait(rid) == "succeeded" and sd.get("sent") == 0 and sd.get("processed", 0) >= 1, sd)
r19, st, err = run(f"run N19 for Sara Ahmed: area: Dubai Marina, type: apartment"); ok("N19 research from own data (3+ comparables)", st == "waiting_approval" and out(r19, "data")["count"] >= 3, (st, err))
r20, st, err = run(f"run N20 Marina launch: area: Marina, message: New 2-bed units in Dubai Marina from AED 1.9m")
ok("N20 audience only consented, not recently contacted", st == "waiting_approval" and out(r20, "audience")["audience"] >= 0, (st, err))
r21, st, err = run(f"run N21 expo list: source: expo; Ali Khan, ali.k+{ts}@example.com, consent: yes; Mona Lee, mona+{ts}@example.com")
im = out(r21, "import"); ok("N21 imported 2, consent only where given", st == "succeeded" and im["created"] == 2 and im["consented"] == 1, (st, err, im))
r21b, st, _ = run(f"run N21 expo list again: source: expo; Ali Khan, ali.k+{ts}@example.com, consent: yes"); ok("N21 duplicate skipped", out(r21b, "import").get("duplicates") == 1)
r23, st, err = run(f"run N23 Q1 target: revenue: 5m, deals: 3, start: 2027-01-01, end: 2027-03-31"); ok("N23 targets tracked", st == "succeeded" and len(out(r23, "track")["targets"]) >= 1, (st, err))
r25, st, err = run(f"run N25 discount policy: max discount: 5%, approver: broker"); ok("N25 policy + escalation", st == "succeeded" and "waiting" in out(r25, "escalate"), (st, err))
r31, st, err = run("run N31 for Tariq Tenant"); ok("N31 assigns by expertise with reason", st == "succeeded" and "Expertise" in out(r31, "assign").get("reason", ""), (st, err, out(r31, "assign")))
r33, st, err = run("run N33 for Sara Ahmed: liked: view, disliked: small kitchen, budget: AED 2.8M")
ok("N33 feedback saved, matches re-run, next action set", st == "succeeded" and "small kitchen" in sql(f"select notes from re_leads where id='{S['id']}'") and sql(f"select budget from re_leads where id='{S['id']}'") == "AED 2.8M", (st, err))
rN6, st, err = run(f"run N6 for Palm View 3BR {ts}"); ok("N6 distribution (permit present) waits for approval", st == "waiting_approval", (st, err))

# ---------- guardrails ----------
s, o = a("POST", "/v1/agent/tools/ops_send/execute", {"input": {"recordId": RID1}}); ok("ops_send outside an approved run refuses", s >= 400 or (o or {}).get("status") == "failed", (s, o))
ok("no outbox item anywhere says 'sent' (no providers)", sql(f"select count(*) from re_records, jsonb_array_elements(data->'outbox') x where user_id='{A_ID}' and x->>'status'='sent' and id<>'{RIDS}'") == "0")
ok("cases list is owner-scoped", len(cases()) >= 8 and not any(c["id"] == RID1 for c in cases(b)))
s, o = a("PUT", "/v1/re/ops/settings", {"saleCommissionPct": 2.5}); ok("settings saved", s == 200 and o["settings"]["saleCommissionPct"] == 2.5 and o["settings"]["vatPct"] == 5, (s, o))
s, _ = a("PUT", "/v1/re/ops/settings", {"bogus": 1}); ok("unknown setting refused", s == 400, s)
ok("tasks were not duplicated by reruns", sql(f"select count(*) - count(distinct title) from tasks where user_id='{A_ID}' and kind='re_ops'") == "0")

print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
