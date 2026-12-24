# Small Business lead agent: capture, scoring, access, drafts, follow-ups, workflows, chat commands, settings. No provider is contacted.
# Run: python payload_api/sb_leads/test_sb_leads.py [--base-url=http://localhost:8787]   (API + worker, ALLOW_DEV_SESSION=true, DATABASE_URL for psql)
import datetime, sys, time
from sbclient import client, done, ok, RUN, sql
a, b, m = client("ann"), client("bob"), client("mia")
wide = {"sendStartHour": 0, "sendEndHour": 24, "workDays": [0, 1, 2, 3, 4, 5, 6]}
st, s = a("PATCH", "/v1/sb/settings", {**wide, "currency": "AED", "timezone": "Asia/Dubai"}); ok("settings saved", st == 200 and s["settings"]["currency"] == "AED", s)
for name, body in {"time zone": {"timezone": "Mars/Base"}, "hours": {"sendStartHour": 20, "sendEndHour": 8}, "unknown key": {"autoSend": True}}.items(): ok(f"bad {name} refused", a("PATCH", "/v1/sb/settings", body)[0] == 400)

# capture and score
c = a.tool("lead_capture", text="New lead: omar khan, omar@acme-studio.com, 050 123 4567, website redesign for my shop, budget 12k, urgent"); L = c["lead"]; lid = L["id"]
ok("lead captured and tidied", L["name"] == "Omar Khan" and L["phone"] == "+971501234567" and "website redesign" in L["interest"], L)
ok("details noted from the phone and email", L["qualification"]["enrichment"]["phoneCountry"] == "United Arab Emirates" and L["qualification"]["enrichment"]["company"] == "Acme Studio", L["qualification"])
d = a.tool("lead_capture", text="Omar K, +971 50 123 4567"); ok("the same phone is not saved twice", d["duplicate"] and d["lead"]["id"] == lid, d)
ok("a lead without details is refused", "error" in a.tool("lead_capture", text="  "))
q = a.tool("lead_qualify", leadId=lid); ok("score with reasons moves a good lead to qualified", q["score"] >= 60 and q["reasons"] and q["lead"]["stage"] == "qualified" and q["qualification"]["budget"] == 12000, q)
ok("the same lead scores the same", a.tool("lead_qualify", leadId=lid)["score"] == q["score"])
ok("a phone number is not a budget", a.tool("lead_qualify", leadId=a.tool("lead_capture", name="Phone Only", phone="+971509998877", message="call 0509998877")["lead"]["id"])["qualification"]["budget"] is None)
a("POST", "/v1/sb/services", {"name": "Website redesign", "price": 9000, "area": "Marina"}); a("POST", "/v1/sb/services", {"name": "Bookkeeping", "price": 500})
mt = a.tool("lead_match_services", leadId=lid)["matches"]; ok("only fitting services are matched", [x["name"] for x in mt] == ["Website redesign"] and "Within budget" in mt[0]["reasons"], mt)

# drafts: always an approval card, never a send
r = a.tool("lead_draft_message", _key="k1", leadId=lid); act = r.get("action") or {}
ok("a draft becomes an approval card", act.get("status") == "awaiting_review" and act["kind"] == "email.send" and "STOP" in r["preview"], r)
ok("the same request makes one card", a.tool("lead_draft_message", _key="k1", leadId=lid)["action"]["id"] == act["id"])
card = next(x for x in a.actions() if x["id"] == act["id"]); ok("the card shows what would be sent", card["data"]["to"] == ["omar@acme-studio.com"] and card["data"]["leadId"] == lid, card)
ok("another account cannot approve it", b("POST", f"/v1/actions/{act['id']}/approve", {})[0] == 404)
x = a("POST", f"/v1/actions/{act['id']}/approve", {})[1]["action"]; ok("approving without a mail account says nothing was sent", x["status"] != "succeeded" and "no email was sent" in x["result"], x)
ok("a channel that is not connected is blocked with the reason", a.tool("lead_draft_message", leadId=lid, channel="sms", body="Hello there")["blockedBy"] == ["channel_ready"])
for i in range(3): r = a.tool("lead_draft_message", leadId=lid, body=f"Hello again {i}")
ok("daily limit per lead", r["blockedBy"] == ["daily_limit"], r)
a("PATCH", f"/v1/re/leads/{lid}", {"consent": "opted_out"}); r = a.tool("lead_draft_message", leadId=lid, body="Hello after stop")
ok("nobody who opted out gets a draft", "consent" in r["blockedBy"], r)
ok("no follow-ups after an opt-out", "error" in a.tool("lead_followup_start", leadId=lid))

# access
ok("another account cannot see the lead", b("PATCH", f"/v1/re/leads/{lid}", {"stage": "lost"})[0] == 404 and "error" in b.tool("lead_get", leadId=lid) and not b("GET", "/v1/re/leads")[1]["leads"])
team = a("POST", "/v1/sb/team", {"name": "Bob Stone", "email": b.email})[1]["member"]; a("POST", "/v1/sb/team", {"name": "Mia Vale", "email": m.email, "access": "manager"})
ok("assigning to a stranger is refused", a("PATCH", f"/v1/re/leads/{lid}", {"assignedUserId": client("eve").id})[0] == 400)
n = a.tool("lead_capture", name="Nora Bell", email=f"nora{RUN}@example.com", interest="Bookkeeping"); nid = n["lead"]["id"]
t = a.chat("assign Nora Bell to Bob")["message"]["text"]; ok("assign by chat", "Bob Stone" in t, t)
ok("the assignee sees only that lead", [x["id"] for x in b("GET", "/v1/re/leads")[1]["leads"]] == [nid])
ok("the assignee can work it but not change its contact details", b("PATCH", f"/v1/re/leads/{nid}", {"notes": "called"})[0] == 200 and b("PATCH", f"/v1/re/leads/{nid}", {"email": "x@example.com"})[0] == 403)
r = b.tool("lead_draft_message", leadId=nid, body="Hello from Bob"); ok("an assignee's draft goes to the owner for approval", r.get("sentToOwner") and "action" not in r and any(x["id"] == r["sentToOwner"] for x in a.actions()) and not b.actions(), r)
ok("only the owner deletes", b("DELETE", f"/v1/re/leads/{nid}")[0] == 403)
ok("a manager sees all leads", len(m("GET", "/v1/re/leads")[1]["leads"]) >= 3)
a("PATCH", f"/v1/sb/team/{team['id']}", {"status": "inactive"}); ok("an inactive member loses access", not b("GET", "/v1/re/leads")[1]["leads"])
x = b("POST", "/v1/sb/deals", {"title": "Steal", "leadId": lid}); ok("a deal cannot point at someone else's lead", x[0] == 404, x)
ok("services, deals and team are private", all(not b("GET", f"/v1/sb/{p}")[1][p] for p in ("services", "deals", "team")) and b("DELETE", f"/v1/sb/team/{team['id']}")[0] == 404)

# follow-ups
f = a.tool("lead_capture", name="Fay Lane", email=f"fay{RUN}@example.com", interest="Bookkeeping")["lead"]["id"]; a.tool("lead_followup_start", leadId=f)
ok("nothing is prepared before the date", not a.tool("lead_followups_run")["results"])
sql(f"update re_leads set next_follow_up_at = now() - interval '1 minute' where id = '{f}'")
def results():  # the worker may get there first
    a.tool("lead_followups_run"); time.sleep(.3); return [x for x in a.actions() if x["data"].get("leadId") == f]
cards = results(); ok("a due follow-up becomes one card", len(cards) == 1 and cards[0]["status"] == "awaiting_review", cards)
sql(f"update re_leads set next_follow_up_at = now() - interval '1 minute' where id = '{f}'"); ok("no second card while one waits", len(results()) == 1)
own = a.tool("lead_capture", name="Own Date", email=f"own{RUN}@example.com")["lead"]["id"]; past = "2026-01-05T09:00:00.000Z"; a("PATCH", f"/v1/re/leads/{own}", {"nextFollowUpAt": past}); a.tool("lead_followups_run")
ok("a date the user set by hand is left alone", next(x for x in a("GET", "/v1/re/leads")[1]["leads"] if x["id"] == own)["nextFollowUpAt"] == past)
a.chat("pause follow-ups"); ok("the pause stops every draft", "automation_on" in a.tool("lead_draft_message", leadId=f, body="Paused?")["blockedBy"]); a.chat("resume follow-ups")
t = a.chat("pause Helm for Fay Lane for 2 hours")["message"]["text"]; ok("one lead can be paused for a time", "until" in t and "helm_handles_lead" in a.tool("lead_draft_message", leadId=f, body="x y")["blockedBy"], t)
a.tool("lead_followup_resume", leadId=f)

# meetings, proposals, closing
soon = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=2)).strftime("%Y-%m-%dT10:00:00.000Z")
bk = a.tool("lead_book_meeting", leadId=f, startsAt=soon); mid = bk["meeting"]["id"]; ok("a meeting is booked with a confirmation card", bk["confirmation"]["status"] == "awaiting_review", bk)
ok("no double booking", "error" in a.tool("lead_book_meeting", leadId=own, startsAt=soon)); ok("the outcome waits for the meeting", "error" in a.tool("lead_meeting_outcome", meetingId=mid, outcome="attended"))
p = a.tool("lead_record_proposal", leadId=f, amount=5000, status="sent"); ok("proposal opens a deal", p["deal"]["value"] == 5000 and p["lead"]["stage"] == "negotiation", p)
ok("won needs proof", "error" in a.tool("lead_close_won", leadId=f, value=5000)); w = a.tool("lead_close_won", leadId=f, value=4800, evidence="signed contract 12"); ok("won closes the same deal", w["deal"]["id"] == p["deal"]["id"] and w["lead"]["stage"] == "won", w)
ok("lost needs a reason", "error" in a.tool("lead_mark_lost", leadId=own)); ok("lost with a reason", a.tool("lead_mark_lost", leadId=own, reason="chose another company")["lead"]["stage"] == "lost")

# rules, outreach, duplicates, exceptions
a("PATCH", "/v1/sb/settings", {"automationRules": [{"event": "lead_created", "match": {"keyword": "wedding"}, "action": "set_next_action", "value": "Send the wedding package"}]})
w1 = a("POST", "/v1/re/leads", {"name": "Wed Couple", "interest": "Wedding photos", "phone": "+15550102030"})[1]["lead"]; ok("the owner's rule runs", w1["nextAction"] == "Send the wedding package", w1)
g = a("POST", "/v1/re/leads", {"name": "Gina Yes", "email": f"gina{RUN}@example.com", "consent": "granted"})[1]["lead"]
o = a.tool("lead_outreach", leadIds=[g["id"], w1["id"]], message="Hi {first}, we have a new offer."); ok("outreach only to people who agreed", o["readyForApproval"] == 1 and o["skipped"] == 1, o)
ok("the same outreach makes no copies", a.tool("lead_outreach", leadIds=[g["id"]], message="Hi {first}, we have a new offer.") and len([x for x in a.actions() if x["data"].get("leadId") == g["id"]]) == 1)
g2 = a("POST", "/v1/re/leads", {"name": "Gina Yes", "phone": "+15550107777"})[1]["lead"]; ok("duplicates are found", any(gr["match"] == "same name" for gr in a.tool("lead_duplicates_scan")["plans"]))
t = a.chat(f"merge {g2['id']} into {g['id']}")["message"]["text"]; got = a.tool("lead_get", leadId=g["id"])["lead"]; ok("merge fills gaps", got["phone"] == "+15550107777", (t, got))
a.chat(f"unmerge {g2['id']}"); ok("merge can be undone", a.tool("lead_get", leadId=g["id"])["lead"]["phone"] == "" and a.tool("lead_get", leadId=g2["id"])["lead"]["stage"] == "new")
e = m.tool("exception_request", leadId=g["id"], text="10% discount, pays the full year")["exceptionId"]; ok("only the owner decides an exception", "No pending" in m.chat(f"approve exception {e}")["message"]["text"] and "approved" in a.chat(f"approve exception {e}")["message"]["text"])

# workflows and chat
r = a.run("L1", "run L1: Zed Park, zed%s@example.com, bookkeeping, budget 700 usd" % RUN); ok("L1 stops at the approval", any(s["status"] == "waiting_approval" for s in r["stepStates"]), r)
aid = next(x["id"] for x in a.actions() if x["data"].get("workflowRunId") == r["id"]); a("POST", f"/v1/actions/{aid}/deny", {}); time.sleep(1); r = a("GET", f"/v1/workflow-runs/{r['id']}")[1]["run"]
ok("a refused card ends the run without a send", r["status"] in ("failed", "cancelled"), r["status"])
r = a.run("L11"); ok("L11 ranks the next actions", r["status"] == "succeeded", r.get("error"))
t = a.chat("run L2 for Zed Park")["message"]["text"]; ok("run a workflow by its code in chat", "Final status: succeeded" in t or "succeeded" in t, t)
r = a.run("L2", "run L2 for Nobody Known"); ok("an unknown name is reported", r["status"] == "failed" and "No lead named" in str(r), r.get("error"))
pbs = [x for x in a("GET", "/v1/playbooks")[1]["playbooks"] if x["name"].startswith("L2 ")]; ok("a workflow is saved once", len(pbs) == 1, pbs)
br = a.chat("morning brief")["message"]; ok("morning brief from the data", "open leads" in br["text"] and br["cards"], br)
ok("an unclear name is not guessed", "More than one" in a.chat("take over Gina Yes")["message"]["text"])
ok("history by chat", "Zed Park" in a.chat("show history for Zed Park")["message"]["text"])
a("PATCH", "/v1/sb/settings", {"serviceAreas": [{"name": "Marina", "lat": 25.08, "lng": 55.14}]}); mp = a("GET", "/v1/sb/map")[1]; ok("map places by service area", mp["layers"]["services"] and mp["unplaced"]["leads"] > 0, mp)
an = a("GET", "/v1/sb/analytics?days=30"); ok("report", an[0] == 200 and "error" not in an[1], an)

# import, export, improvement, reset
st, im = a("POST", "/v1/sb/leads/import", {"csv": f"Full name,E-mail,Mobile,Service\n=SUM(A1),i1{RUN}@example.com,,Tax\nDup,{g['email']},,x\n,bad,,\n"}); ok("import counts new, repeated and wrong rows", im["created"] == 1 and im["duplicates"] == 1 and len(im["errors"]) == 1, im)
st, csv = a("GET", "/v1/sb/leads/export.csv"); ok("export cannot run formulas", st == 200 and "\"'=SUM(A1)\"" in csv, csv[:300])
ob, dg = a.tool("improvement_observe_runs"), a.tool("improvement_diagnose"); ok("failures are observed and explained", ob["failedRuns"] >= 1 and any(x["cause"] == "data" for x in dg["diagnosis"]), (ob, dg))
ok("memory refuses secrets", "error" in a.tool("memory_upsert_candidate", key="api key", value="sk-abcdef123456")); ev = a.tool("eval_case_create", name="budget k", fn="parseBudget", input="about 12k", expect=12000); ok("eval cases run", ev["currentlyPasses"] and a.tool("eval_run")["failed"] == 0, ev)
sf = a.tool("safety_log_get"); ok("safety log shows what was stopped", sf["blockedByCheck"].get("consent"), sf)
ok("reset needs the typed word", a("POST", "/v1/workspace/reset", {"scope": "full", "confirm": "yes"})[0] == 400); before = len(a("GET", "/v1/re/leads")[1]["leads"])
st, rs = a("POST", "/v1/workspace/reset", {"scope": "full", "confirm": "RESET"}); cfg = a("GET", "/v1/sb/settings")[1]["settings"]; ok("full reset keeps leads, time zone and currency", st == 200 and len(a("GET", "/v1/re/leads")[1]["leads"]) == before and not cfg["automationRules"] and cfg["currency"] == "AED", (rs, cfg))
ok("overview", a("GET", "/v1/workspace/overview")[0] == 200); ok("live calls say what is missing", a("POST", "/v1/sb/live-session", {})[0] == 503)
done()
