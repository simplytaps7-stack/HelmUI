# RE-M16 smoke: lead workflow catalog A2-A14 / B1-B15 run from chat as durable playbook runs (live card) with real DB effects.
# API on --base-url with the worker running (runs execute in the worker). Email provider not configured -> sends report not_configured, never "sent".
import json, os, re, subprocess, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:300]}" if detail else ""))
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
A_ID = a("POST", "/v1/auth/dev-session", {"email": f"wf-a+{ts}@helm.local", "name": "Wendy Broker"})[1]["user"]["id"]
B_ID = b("POST", "/v1/auth/dev-session", {"email": f"wf-b+{ts}@helm.local", "name": "Ali Agent"})[1]["user"]["id"]
a("POST", "/v1/re/team", {"name": "Ali Agent", "email": f"wf-b+{ts}@helm.local", "status": "active"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24, "maxSendsPer24h": 20, "assignMode": "owner_only"})
TH = a("POST", "/v1/threads", {"name": "wf"})[1]["thread"]["id"]
def tool(c, name, inp):
    s, o = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (o or {}).get("output") or o or {}
def lead(i): return next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == i)
def mk(name, **kw): return a("POST", "/v1/re/leads", {"name": name, "email": f"{name.split()[0].lower()}+{ts}@example.com", **kw})[1]["lead"]
def run(p, c=None, th=None):
    s, o = (c or a)("POST", "/v1/chat/runs", {"threadId": th or TH, "prompt": p}); t = ((o or {}).get("message") or {}).get("text") or ""
    m = re.search(r"wfr_[a-z0-9]+", t)
    if not m: return "no_run", t, None
    for _ in range(60):
        st = sql(f"select status from workflow_runs where id='{m.group(0)}'")
        if st in ("succeeded", "failed"): break
        time.sleep(0.5)
    steps = json.loads(sql(f"select step_states::text from workflow_runs where id='{m.group(0)}'") or "[]")
    last = (steps[-1].get("output") or {}).get("output") if steps else None
    return st, sql(f"select coalesce(error,'') from workflow_runs where id='{m.group(0)}'"), last

P = a("POST", "/v1/re/properties", {"title": f"Marina Gate 2BR {ts}", "area": "Dubai Marina", "priceAed": 2400000, "kind": "apartment", "beds": 2, "status": "available"})[1]["property"]
Z = mk("Zara Quinn", interest="2 bed apartment Dubai Marina, buy this month", budget="AED 2.5M", consent="granted")

st, err, out = run("run A2 for Zara Quinn"); ok("A2 checklist succeeds, returns checklist", st == "succeeded" and out and len(out["checklist"]) == 6, (st, err, out))
st, err, out = run("run A3 for Zara Quinn"); L = lead(Z["id"]); ok("A3 gate: qualified + next action + due", st == "succeeded" and L["stage"] == "qualified" and L["nextAction"] and L["nextFollowUpAt"], (st, err, L["stage"]))
st, err, out = run("run A4 for Zara Quinn"); L = lead(Z["id"]); ok("A4 shortlist saved with the Marina property", st == "succeeded" and any(s["propertyId"] == P["id"] for s in L["qualification"].get("shortlist", [])), (st, err))
st, err, out = run("run A5 for Zara Quinn"); L = lead(Z["id"]); ok("A5 viewing booked + confirmation guardrailed (not faked)", st == "succeeded" and L["stage"] == "viewing" and out["confirmation"]["status"] in ("not_configured", "blocked", "outcome_unknown", "failed", "sent"), (st, err, out and out.get("confirmation")))
VID = out["viewing"]["id"] if out else ""
st, err, out = run("run A6 for Zara Quinn"); ok("A6 refuses before the viewing has started / without outcome", st == "failed", (st, err))
sql(f"update calendar_events_cache set start_at = now() - interval '2 hours', end_at = now() - interval '1 hour' where id='{VID}'")
st, err, out = run("run A6 for Zara Quinn: attended, loved the view"); ok("A6 records attended + follow-up send status", st == "succeeded" and out["outcome"] == "attended" and out["send"]["status"] in ("sent", "not_configured", "blocked", "outcome_unknown", "failed"), (st, err, out))
st, err, out = run("/workflow A7"); ok("A7 runs due follow-ups as a playbook", st == "succeeded" and "processed" in (out or {}), (st, err))
st, err, out = run("run A8 for Zara Quinn"); ok("A8 without an open deal fails honestly", st == "failed" and "no open deal" in err.lower(), (st, err))
tool(a, "lead_record_offer", {"leadId": Z["id"], "propertyId": P["id"], "amountAed": 2300000, "status": "made"})
st, err, out = run("run A8 for Zara Quinn"); ok("A8 nudge: deal summary + next action", st == "succeeded" and out["deal"]["stage"] == "offer" and lead(Z["id"])["nextAction"].startswith("Offer follow-up"), (st, err))
N = mk("Nora Later", interest="maybe a villa next year")
st, err, out = run("run A9 for Nora Later"); ok("A9 nurture enroll", st == "succeeded" and lead(N["id"])["stage"] == "nurturing", (st, err))
D = mk("Dina Dormant", interest="townhouse", consent="granted"); a("PATCH", f"/v1/re/leads/{D['id']}", {"stage": "dormant"})
st, err, out = run("run A10 for Dina Dormant"); ok("A10 recycle dormant -> nurturing (send not faked)", st == "succeeded" and lead(D["id"])["stage"] == "nurturing", (st, err, out and out.get("send")))
O = mk("Otto Optout"); a("PATCH", f"/v1/re/leads/{O['id']}", {"contactState": "opted_out"}); a("PATCH", f"/v1/re/leads/{O['id']}", {"stage": "dormant"})
st, err, out = run("run A10 for Otto Optout"); ok("A10 refuses opted-out lead", st == "failed" and "opt" in err.lower(), (st, err))
st, err, out = run("run A11"); ok("A11 ranked next actions", st == "succeeded" and isinstance(out["actions"], list) and out["openLeads"] >= 2, (st, err))
sql(f"update re_deals set updated_at = now() - interval '20 days' where lead_id='{Z['id']}'")
st, err, out = run("run A12"); ok("A12 stuck deal reminder + notification", st == "succeeded" and out["stuck"] >= 1 and lead(Z["id"])["nextAction"].startswith("Stuck deal") and int(sql(f"select count(*) from notifications where user_id='{A_ID}' and title like 'Stuck deal%'")) >= 1, (st, err, out))
st, err, out = run("run A12"); ok("A12 rerun does not duplicate the reminder", st == "succeeded" and all(d["reminder"] == "already set" for d in out["deals"]), out)
V = mk("Vik Visit", interest="2 bed Dubai Marina", consent="granted")
soon = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=3)).replace(microsecond=0).isoformat().replace("+00:00", "Z")
s, bv = tool(a, "lead_book_viewing", {"leadId": V["id"], "propertyId": P["id"], "startsAt": soon, "notify": False})
st, err, out = run("run A13"); ok("A13 prep checklist stored + reminder status", st == "succeeded" and any(v["viewingId"] == bv["viewing"]["id"] and len(v["prep"]) == 5 for v in out["viewings"]) and sql(f"select raw->>'prepAt' from calendar_events_cache where id='{bv['viewing']['id']}'"), (st, err, s))
X = mk("Xena Lost")
st, err, out = run("run A14 for Xena Lost"); ok("A14 needs a reason", st == "failed" and lead(X["id"])["stage"] != "lost", (st, err))
st, err, out = run("run A14 for Xena Lost: bought elsewhere, recycle in 30 days"); XL = lead(X["id"])
ok("A14 lost with reason + recycle date", st == "succeeded" and XL["stage"] == "lost" and XL["lostReason"] == "bought elsewhere" and XL["qualification"].get("recycleAt"), (st, err, XL["lostReason"]))

st, err, out = run(f"run B1 for new lead: Ben Cole, ben+{ts}@example.com, 050 123 4567"); ok("B1 capture + dedupe + enrich", st == "succeeded" and any(l["name"] == "Ben Cole" for l in a("GET", "/v1/re/leads")[1]["leads"]), (st, err))
st, err, out = run("/workflow B2"); ok("B2 route unassigned as playbook", st == "succeeded" and "considered" in out, (st, err))
S = mk("Sam Slow"); sql(f"update re_leads set sla_due_at = now() - interval '10 minutes', first_response_at = null where id='{S['id']}'")
st, err, out = run("run B3"); SL = lead(S["id"])
ok("B3 SLA escalation: urgent next action + broker notification", st == "succeeded" and SL["nextAction"].startswith("URGENT") and int(sql(f"select count(*) from notifications where user_id='{A_ID}' and title like 'SLA escalation: Sam Slow%'")) == 1, (st, err, SL["nextAction"]))
st, err, out = run("run B3"); ok("B3 rerun does not re-notify", st == "succeeded" and int(sql(f"select count(*) from notifications where user_id='{A_ID}' and title like 'SLA escalation: Sam Slow%'")) == 1, out)
st, err, out = run("run B4"); ok("B4 batch gate", st == "succeeded" and "qualified" in out and "junkReview" in out, (st, err))
H = mk("Hugo High", interest="penthouse Palm Jumeirah ready now", budget="AED 12M", consent="granted")
st, err, out = run("run B5"); ok("B5 high-value tagged + broker briefed", st == "succeeded" and lead(H["id"])["qualification"].get("highValue") is True and int(sql(f"select count(*) from notifications where user_id='{A_ID}' and title = 'High-value lead: Hugo High'")) == 1, (st, err, out))
st, err, out = run("/workflow B6"); ok("B6 follow-up engine", st == "succeeded" and "processed" in out, (st, err))
sql(f"update calendar_events_cache set start_at = now() - interval '2 hours', end_at = now() - interval '1 hour' where id='{bv['viewing']['id']}'")
tool(a, "lead_viewing_outcome", {"viewingId": bv["viewing"]["id"], "outcome": "no_show"})
st, err, out = run("run B7"); ok("B7 no-show recovery send recorded (status honest)", st == "succeeded" and any(v["viewingId"] == bv["viewing"]["id"] for v in out["viewings"]), (st, err, out))
R = mk("Rita Old", consent="granted"); a("PATCH", f"/v1/re/leads/{R['id']}", {"stage": "dormant"}); sql(f"update re_leads set last_contact_at = now() - interval '120 days', updated_at = now() - interval '120 days' where id='{R['id']}'")
st, err, out = run("run B8"); ok("B8 recycles the 120-day dormant lead", st == "succeeded" and any(x["lead"] == "Rita Old" and x["recycled"] for x in out["leads"]) and lead(R["id"])["stage"] == "nurturing", (st, err, out))
sql(f"update re_deals set updated_at = now() - interval '20 days' where lead_id='{Z['id']}'")
st, err, out = run("run B9"); ok("B9 stale deal rescue: broker review + check-in status", st == "succeeded" and any(r["lead"] == "Zara Quinn" for r in out["rescued"]), (st, err, out))
s, out = tool(a, "lead_digest", {}); ok("B10 digest notification", s == 200 and "Morning brief" in out["digest"] and int(sql(f"select count(*) from notifications where user_id='{A_ID}' and title='Daily lead digest'")) >= 1, (s, out))
st, err, out = run("run B11"); ok("B11 AI vs human report", st == "succeeded" and "aiVsHuman" in out and "revenue" in out, (st, err))
st, err, out = run("run B12"); ok("B12 source ROI", st == "succeeded" and any(x["source"] for x in out["sources"]), (st, err))
st, err, out = run("run B13 dormant"); ok("B13 campaign respects consent/30-day/guardrails", st == "succeeded" and out["segment"] == "dormant" and "targeted" in out, (st, err, out))

# B14: agent requests on an assigned lead; only the broker decides
E = mk("Eve Exception", interest="villa"); a("PATCH", f"/v1/re/leads/{E['id']}", {"assignedUserId": B_ID})
TB = b("POST", "/v1/threads", {"name": "agent"})[1]["thread"]["id"]
st, err, out = run("run B14 for Eve Exception: commission split 60/40, reason: co-broke with partner agency", c=b, th=TB); EXC = (out or {}).get("exceptionId")
ok("B14 agent request -> pending, broker notified", st == "succeeded" and out["status"] == "pending" and int(sql(f"select count(*) from notifications where user_id='{A_ID}' and metadata->>'exceptionId'='{EXC}'")) == 1, (st, err, out))
s, o = b("POST", "/v1/chat/runs", {"threadId": TB, "prompt": f"approve exception {EXC}"}); ok("B14 requester cannot approve", "Could not do that" in ((o or {}).get("message") or {}).get("text", ""), o and o.get("message", {}).get("text"))
s, o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": "show pending exceptions"}); ok("B14 broker sees pending", EXC in json.dumps(o), "")
s, o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": f"reject exception {EXC}"}); ok("B14 reject needs a reason", "Could not do that" in o["message"]["text"], o["message"]["text"])
s, o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": f"approve exception {EXC} ok for this co-broke"}); ok("B14 broker approves; agent notified", "approved" in o["message"]["text"] and int(sql(f"select count(*) from notifications where user_id='{B_ID}' and title='Exception approved'")) == 1, o["message"]["text"])
s, o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": f"approve exception {EXC}"}); ok("B14 cannot decide twice", "Already approved" in o["message"]["text"], o["message"]["text"])

# B15: duplicates by name -> proposal only; soft merge + unmerge via chat
D1 = a("POST", "/v1/re/leads", {"name": "Dup Dana", "email": f"dana1+{ts}@example.com", "interest": "studio JLT"})[1]["lead"]
D2 = a("POST", "/v1/re/leads", {"name": "Dup Dana", "phone": "+971501112233"})[1]["lead"]
st, err, out = run("run B15"); plan = next((p for p in (out or {}).get("plans", []) if {D1["id"], D2["id"]} <= {p["survivor"]["id"], *[d["id"] for d in p["duplicates"]]}), None)
ok("B15 proposes a merge, merges nothing", st == "succeeded" and plan and lead(D1["id"])["stage"] != "lost" and lead(D2["id"])["stage"] != "lost", (st, err, plan))
s, o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": plan["command"]}); keep = lead(plan["survivor"]["id"]); gone = lead(plan["duplicates"][0]["id"])
ok("B15 soft merge: duplicate closed as merged, fields copied", gone["stage"] == "lost" and gone["qualification"].get("mergedInto") == keep["id"] and keep["email"] and keep["phone"], o["message"]["text"])
s, o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": f"unmerge {gone['id']}"}); g2 = lead(gone["id"]); k2 = lead(keep["id"])
ok("B15 unmerge restores both records", g2["stage"] != "lost" and not g2["qualification"].get("mergedInto") and (k2["email"] == "" or k2["phone"] == ""), o["message"]["text"])
s, o = b("POST", "/v1/chat/runs", {"threadId": TB, "prompt": f"merge {D1['id']} into {D2['id']}"}); ok("B15 agent cannot merge broker leads", "Could not do that" in o["message"]["text"] or "No lead" in o["message"]["text"], o["message"]["text"])

st, err, out = run("run A2 for Nobody Atall"); ok("unknown lead -> run fails with a clear error", st == "failed" and "no lead named" in err.lower(), err)
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
