# Volunteer Agent smoke (Docs/volunteer/test_plan.md V-1..V-6): real API, database and worker, no message providers.
# Needs the API on --base-url with the inline worker and VOL_ADMIN_KEY set to the same value as --admin-key (or the VOL_ADMIN_KEY env var).
import json, os, subprocess, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
from concurrent.futures import ThreadPoolExecutor

BASE = "http://localhost:8787"; KEY = os.environ.get("VOL_ADMIN_KEY", ""); DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
TG = "" # optional --tg-url: a second API on the same database, started like in re_leads/test_re_telegram.py (mock Bot API on :8798)
for a_ in sys.argv[1:]:
    if a_.startswith("--tg-url="): TG = a_.split("=", 1)[1].rstrip("/")
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1].rstrip("/")
    if a_.startswith("--admin-key="): KEY = a_.split("=", 1)[1]
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:500]}" if not cond else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None, headers=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **(headers or {})}, method=method)
        try: resp = opener.open(r, timeout=120); raw = resp.read(); return resp.status, (json.loads(raw) if raw and resp.headers.get("Content-Type", "").startswith("application/json") else raw)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
def sql(q): return subprocess.run(["psql", DB, "-Atc", q], check=True, capture_output=True, text=True).stdout.strip()
def code(o): return ((o or {}).get("error") or {}).get("code")
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
def signup(who):
    c = client(); s, o = c("POST", "/v1/auth/register", {"email": f"{who}+{ts}@example.com", "password": "correct horse 9", "name": who.title()}); assert s == 200, (s, o); c.id = o["user"]["id"]; return c
V = "/v1/vol"

# ---------- accounts ----------
coord, other, leader, viewer, vol1, vol2 = [signup(w) for w in ("coordinator", "outsider", "leader", "viewer", "asha", "bilal")]
s, o = client()("POST", "/v1/auth/register", {"email": f"COORDINATOR+{ts}@example.com", "password": "another pass 1", "name": "X"}); ok("same email cannot sign up twice", s == 409, o)
s, o = client()("POST", "/v1/auth/login", {"email": f"coordinator+{ts}@example.com", "password": "wrong"}); s2, o2 = client()("POST", "/v1/auth/login", {"email": f"nobody+{ts}@example.com", "password": "wrong"})
ok("wrong password and unknown email look the same", s == s2 == 401 and o == o2, (o, o2))
c = client(); s, _ = c("POST", "/v1/auth/login", {"email": f"coordinator+{ts}@example.com", "password": "correct horse 9"}); ok("password sign-in works", s == 200 and c("GET", "/v1/auth/me")[0] == 200)
for _ in range(10): s, _ = client()("POST", "/v1/auth/login", {"email": f"locked+{ts}@example.com", "password": "x"})
s, o = client()("POST", "/v1/auth/login", {"email": f"locked+{ts}@example.com", "password": "x"}); ok("repeated failures are slowed down", s == 429 and code(o) == "too_many_attempts", o)
ok("password is stored hashed", sql(f"select password_hash like 'scrypt$%' from user_credentials where user_id='{coord.id}'") == "t")
ok("signed-out access refused", client()("GET", V + "/workspace")[0] == 401)

# ---------- V-2 organisation, members, isolation ----------
ok("no organisation yet", code(coord("GET", V + "/workspace")[1]) == "no_organisation")
ORG = coord("POST", V + "/organizations", {"name": f"Green Hands {ts}", "timezone": "Asia/Kolkata"})[1]["organization"]["id"]
ok("incomplete profile cannot be submitted", coord("POST", f"{V}/organizations/{ORG}/verification")[0] == 422)
coord("PATCH", f"{V}/organizations/{ORG}", {"description": "Local volunteers", "workTypes": ["Environment"], "locations": ["Bhubaneswar"], "contactEmail": "hello@example.com"})
def join(c_, role, **kw):
    tok = coord("POST", V + "/invites", {"role": role, **kw})[1]["token"]; return tok, c_("POST", V + "/invites/accept", {"token": tok})
tok, (s, _) = join(leader, "leader"); ok("team leader joins by invitation", s == 200); join(viewer, "viewer")
ok("invitation works once", other("POST", V + "/invites/accept", {"token": tok})[0] == 404)
ok("invitation token is stored hashed", sql(f"select count(*) from vol_invites where token_hash='{tok}'") == "0")
ok("leader cannot invite staff", leader("POST", V + "/invites", {"role": "coordinator"})[0] == 403)
ok("last admin cannot be removed", code(coord("PATCH", f"{V}/members/{sql(f'select id from vol_org_members where user_id=$${coord.id}$$')}", {"role": None})[1]) == "last_admin")

# ---------- V-3 planning from chat text, approval before publishing ----------
s, o = coord("POST", V + "/projects", {"text": "Create a tree plantation drive in Bhubaneswar next Sunday, need 30 volunteers"}); P = o["project"]
ok("chat text becomes a draft", s == 201 and P["name"] == "Tree plantation drive" and P["category"] == "Environment" and P["location"] == "Bhubaneswar" and P["volunteersNeeded"] == 30 and P["status"] == "draft" and not o["missing"], o)
start = datetime.datetime.fromisoformat(P["startsAt"].replace("Z", "+00:00")).astimezone(datetime.timezone(datetime.timedelta(hours=5, minutes=30)))
ok("next Sunday 09:00 in the organisation's time zone", start.weekday() == 6 and start.hour == 9 and start.minute == 0, start)
s, o = coord("POST", V + "/projects", {"text": "Plan a reading circle"}); ok("missing facts are asked for, not invented", len(o["missing"]) == 3 and o["project"]["startsAt"] is None, o); DRAFT = o["project"]["id"]
s, o = coord("POST", f"{V}/projects/{P['id']}/plan"); ok("plan creates tasks and resources", s == 200 and len(o["tasks"]) == 5 and len(o["resources"]) >= 3 and o["project"]["safetyNotes"], o); TASKS = o["tasks"]
ok("planning twice adds nothing", len(coord("POST", f"{V}/projects/{P['id']}/plan")[1]["tasks"]) == 5)
s, o = coord("POST", f"{V}/projects/{P['id']}/publish"); ok("unverified organisation cannot publish", s == 409 and code(o) == "organisation_not_verified", o)
coord("POST", f"{V}/organizations/{ORG}/verification")
ok("review needs the platform key", client()("POST", f"{V}/admin/organizations/{ORG}", {"decision": "verified"})[0] in (401, 503))
s, o = client()("POST", f"{V}/admin/organizations/{ORG}", {"decision": "verified"}, {"x-vol-admin-key": KEY}); ok("platform reviewer verifies the organisation", s == 200 and o["organization"]["verification"] == "verified", o)
ok("incomplete project cannot be published", coord("POST", f"{V}/projects/{DRAFT}/publish")[0] == 422)
def status(pid=None): return sql(f"select status from vol_projects where id='{pid or P['id']}'")
A1 = coord("POST", f"{V}/projects/{P['id']}/publish")[1]["action"]["id"]
ok("publish waits for approval", status() == "awaiting_approval" and not any(x["id"] == P["id"] for x in client()("GET", V + "/public/projects")[1]["projects"]))
ok("another user cannot approve it", other("POST", f"/v1/actions/{A1}/approve", {})[0] == 404)
coord("PATCH", f"{V}/projects/{P['id']}", {"location": "Bhubaneswar, Ward 5"}); s, _ = coord("POST", f"/v1/actions/{A1}/approve", {})
ok("editing after the request voids the approval", s == 409 and status() == "draft", (s, status()))
A2 = coord("POST", f"{V}/projects/{P['id']}/publish")[1]["action"]["id"]; coord("POST", f"/v1/actions/{A2}/deny", {}); coord("GET", V + "/workspace"); ok("denied publish returns to draft", status() == "draft")
with ThreadPoolExecutor(6) as ex: codes = [r[0] for r in ex.map(lambda _: coord("POST", f"{V}/projects/{P['id']}/publish"), range(6))]
ok("double click creates one approval", codes.count(200) == 1, codes)
A3 = sql(f"select action_id from vol_projects where id='{P['id']}'"); s, o = coord("POST", f"/v1/actions/{A3}/approve", {}); ok("approved project is published", s == 200 and o["action"]["status"] == "succeeded" and status() == "published", o)
pub = [x for x in client()("GET", V + "/public/projects")[1]["projects"] if x["id"] == P["id"]]; ok("public listing has no personal data", len(pub) == 1 and "createdBy" not in pub[0] and "instructions" not in pub[0], pub)

# ---------- isolation between organisations and roles ----------
for name, call in {"project": ("GET", f"{V}/projects/{P['id']}"), "edit": ("PATCH", f"{V}/projects/{P['id']}", {"name": "Hacked"}), "task": ("PATCH", f"{V}/tasks/{TASKS[0]['id']}", {"status": "blocked"}), "workspace": ("GET", f"{V}/workspace?orgId={ORG}"), "match": ("POST", V + "/match", {"projectId": P["id"]})}.items():
    s, _ = other(*call); ok(f"outsider cannot reach {name}", s == 404, s)
ok("leader cannot edit the project", leader("PATCH", f"{V}/projects/{P['id']}", {"name": "Other name"})[0] == 403)

# ---------- V-4 registration, matching, assignment ----------
s, o = vol1("POST", V + "/me/register", {"projectId": P["id"], "skills": ["Sorting"], "interests": ["Environment"], "availability": ["Weekends"], "location": "Bhubaneswar", "phone": "+91 99999 11111", "consent": {"email": True}}); ok("volunteer registers with consent", s == 201 and o["registration"]["status"] == "registered", o)
ok("a volunteer cannot use the shared desktop, browser or recorder", [vol1(m, p, b)[0] for m, p, b in (("GET", "/v1/computer/sessions", None), ("POST", "/v1/computer/sessions", {}), ("GET", "/v1/browser/sessions", None), ("GET", "/v1/workflow-recordings", None))] == [403] * 4 and vol1("GET", V + "/me")[1]["computer"] is False)
# script and file steps run on the API server, so an account from open sign-up must never reach them, not even the administrator of a verified organisation
def step_error(c, kind, inputs):
    pb = c("POST", "/v1/playbooks", {"name": f"gate {kind} {ts}", "description": "gate", "steps": [{"id": "s", "kind": kind, "title": "gate", "inputs": inputs}]})[1]["playbook"]; rid = c("POST", f"/v1/playbooks/{pb['id']}/runs", {"version": 1, "input": {}})[1]["run"]["id"]
    for _ in range(40):
        run = c("GET", f"/v1/workflow-runs/{rid}")[1]["run"]
        if run["status"] in ("succeeded", "failed", "waiting_approval"): break
        time.sleep(.5)
    return run["status"], str(run["stepStates"])
r = [step_error(c, k, i) for c, k, i in ((coord, "file", {"operation": "read", "path": "package.json"}), (coord, "script", {"command": "id"}), (vol1, "desktop", {"action": "bash", "command": "id"}))]
ok("open accounts cannot run server or desktop steps", [x[0] for x in r][:2] == ["failed"] * 2 and "helm" not in r[0][1] and "uid=" not in str(r) and r[2][0] in ("failed", "waiting_approval"), r)
ok("coordinator of a verified organisation may use the desktop", coord("GET", V + "/me")[1]["computer"] is True and coord("GET", "/v1/computer/sessions")[0] == 200)
ok("shared skills cannot be changed", vol1("POST", "/v1/skills/scan", {})[0] == 403)
ok("registering twice makes one row", vol1("POST", V + "/me/register", {"projectId": P["id"]})[1]["duplicate"] and sql(f"select count(*) from vol_registrations where project_id='{P['id']}'") == "1")
ok("volunteer cannot open the staff workspace", vol1("GET", V + "/workspace")[0] == 404)
V2 = coord("POST", V + "/volunteers", {"name": "Bilal", "skills": ["First aid"], "availability": ["Monday"]})[1]["volunteer"]["id"]; join(vol2, "volunteer", volunteerId=V2)
V1 = sql(f"select id from vol_volunteers where user_id='{vol1.id}'")
s, o = coord("POST", V + "/match", {"projectId": P["id"]}); m = {x["volunteerId"]: x for x in o["matches"]}; ok("matching ranks with reasons and shows gaps", m[V1]["score"] > m[V2]["score"] and "available" in m[V1]["reason"] and len(o["unfilled"]) == 5, o)
ok("staff cannot set consent for someone with an account", code(coord("PATCH", f"{V}/volunteers/{V1}", {"consent": {"sms": True}})[1]) == "consent_is_theirs")
coord("POST", V + "/registrations", {"projectId": P["id"], "volunteerId": V1, "status": "confirmed"})
one = coord("POST", V + "/tasks", {"projectId": P["id"], "title": "Gate keeper", "needed": 1})[1]["task"]["id"]
AS1 = coord("POST", V + "/assignments", {"taskId": one, "volunteerId": V1})[1]["assignment"]; AS2 = coord("POST", V + "/assignments", {"taskId": one, "volunteerId": V2})[1]["assignment"]
ok("assigning twice changes nothing", coord("POST", V + "/assignments", {"taskId": one, "volunteerId": V1})[1]["duplicate"])
ok("assignment waits for the volunteer", AS1["status"] == "proposed" and code(coord("PATCH", f"{V}/assignments/{AS1['id']}", {"status": "accepted"})[1]) == "answer_is_theirs")
ok("a volunteer cannot answer for someone else", vol2("POST", f"{V}/me/assignments/{AS1['id']}", {"status": "accepted"})[0] == 404)
with ThreadPoolExecutor(2) as ex: r = [f.result()[0] for f in [ex.submit(vol1, "POST", f"{V}/me/assignments/{AS1['id']}", {"status": "accepted"}), ex.submit(vol2, "POST", f"{V}/me/assignments/{AS2['id']}", {"status": "accepted"})]]
ok("one place is given to one person", sorted(r) == [200, 409], r)
winner = vol1 if r[0] == 200 else vol2; wid = V1 if r[0] == 200 else V2
sens = coord("POST", V + "/tasks", {"projectId": P["id"], "title": "Work with children", "sensitive": True})[1]["task"]["id"]
def tool(c_, name, body): return c_("POST", f"/v1/agent/tools/{name}/execute", {"input": body})
s, o = tool(coord, "vol_assign", {"taskId": sens, "volunteerId": V1}); ok("agent only suggests people for sensitive roles", s == 200 and o["output"]["assignment"]["status"] == "suggested", o)
ok("volunteer does not see a suggestion", not any(x["assignment"]["taskId"] == sens for x in vol1("GET", V + "/me")[1]["assignments"]))
ok("agent tools follow the user's role", tool(viewer, "vol_project_create", {"text": "Plan a park cleanup"})[0] == 403)

# ---------- V-5 messages: audience, consent, approval, one delivery ----------
def send(body):
    mid = coord("POST", V + "/messages", {"projectId": P["id"], **body})[1]["message"]["id"]; return mid, coord("POST", f"{V}/messages/{mid}/submit")
def wait(mid):
    for _ in range(60):
        st = sql(f"select status from vol_messages where id='{mid}'")
        if st not in ("scheduled", "sending"): return st
        time.sleep(0.5)
    return st
M0, (s, o) = send({"kind": "reminder", "channel": "whatsapp", "audience": "confirmed"}); ok("no consent, no request to send", s == 422 and code(o) == "no_recipients", o)
M1, (s, o) = send({"kind": "reminder", "channel": "inapp", "audience": "confirmed"}); act = o["action"]
ok("approval card shows channel, text and people", act["data"]["channel"] == "inapp" and act["data"]["recipientNames"] == ["Asha"] and "Bhubaneswar, Ward 5" in act["data"]["body"], act)
def inbox(): return sql(f"select count(*) from notifications where user_id='{vol1.id}' and metadata->>'messageId'='{M1}'")
ok("nothing is sent before approval", inbox() == "0" and sql(f"select count(*) from vol_message_deliveries where message_id='{M1}'") == "0")
with ThreadPoolExecutor(4) as ex: list(ex.map(lambda _: coord("POST", f"/v1/actions/{act['id']}/approve", {}), range(4)))
ok("approved message is delivered once", wait(M1) == "sent" and inbox() == "1", (wait(M1), inbox()))
sql(f"update vol_messages set status='sending' where id='{M1}'"); sql(f"insert into jobs(id,user_id,kind,status,payload,attempts,max_attempts,run_after,created_at,updated_at) values('job_t{ts}','{coord.id}','vol.message_send','queued','{{\"messageId\":\"{M1}\"}}',0,3,now(),now(),now())"); wait(M1)
ok("replaying the send job sends nothing again", inbox() == "1", inbox())
M2, (s, o) = send({"kind": "update", "channel": "email", "audience": "confirmed", "body": "Bring water"}); coord("POST", f"/v1/actions/{o['action']['id']}/approve", {}); st = wait(M2)
ok("email without a connected provider is not reported as sent", st == "not_configured", (st, sql(f"select status, result from vol_message_deliveries where message_id='{M2}'")))
M3, (s, o) = send({"kind": "update", "channel": "email", "audience": "confirmed", "body": "Second"}); vol1("PATCH", f"{V}/me/profiles/{V1}", {"optedOut": True}); coord("POST", f"/v1/actions/{o['action']['id']}/approve", {}); wait(M3)
ok("opt-out after approval still stops the send", sql(f"select status from vol_message_deliveries where message_id='{M3}'") == "blocked")
later = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=5)).isoformat()
M4, (s, o) = send({"kind": "update", "channel": "inapp", "audience": "confirmed", "body": "Later", "sendAt": later}); coord("POST", f"/v1/actions/{o['action']['id']}/approve", {}); time.sleep(3)
ok("scheduled message waits and can be cancelled", sql(f"select status from vol_messages where id='{M4}'") == "scheduled" and coord("POST", f"{V}/messages/{M4}/cancel")[1]["message"]["status"] == "cancelled")
w = viewer("GET", V + "/workspace")[1]; ok("viewer sees work but no contact details or messages", w["projects"] and not w["messages"] and all(not x["phone"] and not x["email"] for x in w["volunteers"]) and "99999 11111" not in json.dumps(w))

# ---------- V-6 field work, verification, report ----------
s, o = winner("POST", f"{V}/me/projects/{P['id']}/check-in"); ok("check-in is closed days before the event", code(o) == "too_early", o)
sql(f"update vol_projects set starts_at=now()-interval '3 hours' where id='{P['id']}'"); leader("POST", f"{V}/projects/{P['id']}/status", {"status": "in_progress"})
winner("POST", f"{V}/me/projects/{P['id']}/check-in"); sql(f"update vol_attendance set checked_in_at=now()-interval '2 hours' where project_id='{P['id']}'"); s, o = winner("POST", f"{V}/me/projects/{P['id']}/check-out"); ok("own check-in and check-out give hours", s == 200 and 119 <= o["attendance"]["minutes"] <= 121 and not o["attendance"]["confirmedBy"], o)
def facts(): return coord("GET", f"{V}/projects/{P['id']}")[1]["facts"]
f = facts(); ok("own hours are reported, not verified", f["reported"]["hours"] == 2 and f["verified"]["hours"] == 0, f)
leader("POST", V + "/attendance", {"projectId": P["id"], "volunteerId": wid}); ok("leader confirms attendance", facts()["verified"]["hours"] == 2)
F1 = winner("POST", "/v1/files/upload", {"name": "proof.png", "mimeType": "image/png", "contentBase64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="})[1]; F1 = (F1.get("file") or F1)["id"]
ok("someone else's file cannot be attached", other("POST", V + "/me/evidence", {"projectId": P["id"], "fileId": F1, "note": "x"})[0] == 404)
s, o = winner("POST", V + "/me/evidence", {"projectId": P["id"], "taskId": one, "kind": "quantity", "note": "Gate done", "quantity": 40, "unit": "visitors", "fileId": F1}); E1 = o["evidence"]["id"]
ok("volunteer's report is reported, not verified", s == 201 and sql(f"select status from vol_project_tasks where id='{one}'") == "reported_complete" and facts()["verified"]["quantities"] == {}, o)
ok("evidence photo opens for staff only", leader("GET", f"{V}/evidence/{E1}/file")[0] == 200 and other("GET", f"{V}/evidence/{E1}/file")[0] == 404 and viewer("GET", f"{V}/evidence/{E1}/file")[0] == 404)
E2 = leader("POST", V + "/evidence", {"projectId": P["id"], "taskId": TASKS[0]["id"], "note": "Permit received"})[1]["evidence"]["id"]
ok("leader cannot verify own evidence", code(leader("POST", f"{V}/evidence/{E2}/review", {"decision": "verified"})[1]) == "self_verify")
ok("volunteer cannot verify", winner("POST", f"{V}/evidence/{E1}/review", {"decision": "verified"})[0] == 404)
leader("POST", f"{V}/evidence/{E1}/review", {"decision": "verified"}); f = facts(); ok("a person verifies the result", f["verified"]["quantities"] == {"visitors": 40} and f["verified"]["tasks"] == 1, f)
s, o = winner("POST", V + "/me/updates", {"projectId": P["id"], "kind": "safety", "body": "Loose cable near the gate"}); U1 = o["update"]["id"]
ok("safety report alerts the responsible people and stays open", o["update"]["status"] == "open" and sql(f"select count(*) from notifications where user_id='{coord.id}' and title like 'Safety report%'") == "1")
ok("leader cannot close a safety report", leader("POST", f"{V}/updates/{U1}/resolve", {"resolution": "ok"})[0] == 403)
s, o = coord("POST", f"{V}/projects/{P['id']}/status", {"status": "completed"}); ok("project cannot close with open work", s == 409 and code(o) == "not_verified", o)
coord("POST", f"{V}/updates/{U1}/resolve", {"resolution": "Cable removed"})
for t in coord("GET", f"{V}/projects/{P['id']}")[1]["tasks"]:
    if t["status"] != "verified":
        e = E2 if t["id"] == TASKS[0]["id"] else leader("POST", V + "/evidence", {"projectId": P["id"], "taskId": t["id"], "note": "Done"})[1]["evidence"]["id"]
        coord("POST", f"{V}/evidence/{e}/review", {"decision": "verified"})
s, o = coord("POST", f"{V}/projects/{P['id']}/status", {"status": "completed"}); ok("verified project closes", s == 200 and o["project"]["status"] == "completed", o)
ok("feedback after the project", winner("POST", V + "/me/feedback", {"projectId": P["id"], "rating": 4, "comment": "Clear"})[0] == 200)
s, o = coord("POST", f"{V}/projects/{P['id']}/report"); ok("impact report separates planned, reported and verified", s == 201 and o["report"]["data"]["planned"]["volunteers"] == 30 and o["report"]["data"]["verified"]["attended"] == 1 and "40 visitors" in o["report"]["summary"], o)
ok("closed project cannot be edited", coord("PATCH", f"{V}/projects/{P['id']}", {"name": "New"})[0] == 409)

# ---------- chat and workflows (existing engine, no AI key needed) ----------
TH = coord("POST", "/v1/threads", {"name": "vol"})[1]["thread"]["id"]
def chat(p): return coord("POST", "/v1/chat/runs", {"threadId": TH, "prompt": p})[1]["message"]
wf = chat("run V1 Create a beach cleanup in Puri next Saturday, need 12 volunteers"); rid = next((c_["card"]["runId"] for c_ in wf["cards"] if c_.get("card", {}).get("kind") == "workflow_run"), None)
aid = sql(f"select id from actions where kind='vol.project_publish' and data->>'workflowRunId'='{rid}'"); ok("V1 stops at the publish approval", aid and sql(f"select status from workflow_runs where id='{rid}'") == "waiting_approval", wf)
coord("POST", f"/v1/actions/{aid}/approve", {})
for _ in range(40):
    if sql(f"select status from workflow_runs where id='{rid}'") in ("succeeded", "failed"): break
    time.sleep(0.5)
PB = sql(f"select id from vol_projects where org_id='{ORG}' and name ilike 'beach cleanup'"); ok("approval publishes and finishes V1", sql(f"select status from workflow_runs where id='{rid}'") == "succeeded" and status(PB) == "published" and sql(f"select count(*) from vol_projects where org_id='{ORG}' and name ilike 'beach cleanup'") == "1", (rid, PB, sql(f"select error from workflow_runs where id='{rid}'")))
if sql("select 1") and coord("GET", "/v1/vol/workspace")[0] == 200 and "--no-ai" in sys.argv: # only meaningful when the API runs without an AI key
    m = chat("Create a food distribution drive in Cuttack on Friday, need 10 volunteers"); ok("chat creates a planned draft and an approval card", any(c_["type"] == "review" for c_ in m["cards"]) and "not published" in m["text"], m)
    ok("chat answers blocked tasks from data", "No tasks are blocked" in chat("Which tasks are blocked?")["text"])
    ok("chat asks which project instead of guessing", "Which project" in chat("Who has not confirmed?")["text"])
    ok("chat drafts and asks for approval", "Nothing is sent" in chat("Prepare a recruitment announcement for Beach cleanup")["text"])

# ---------- demo accounts ----------
d = client(); s, o = d("POST", "/v1/auth/demo-session", {"role": "coordinator"}); ok("demo coordinator has a sample organisation", s == 200 and len(d("GET", V + "/workspace")[1]["projects"]) >= 4, o)
d = client(); d("POST", "/v1/auth/demo-session", {"role": "volunteer"}); s, o = d("GET", V + "/me"); ok("demo volunteer has tasks and registrations", s == 200 and o["registrations"] and o["assignments"], o)
# ---------- Telegram: link by deep link, STOP opts out ----------
if TG:
    import threading; from http.server import BaseHTTPRequestHandler, HTTPServer
    said = []
    class Mock(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def do_POST(self): said.append(json.loads(self.rfile.read(int(self.headers["Content-Length"])))); raw = json.dumps({"ok": True, "result": {"message_id": len(said)}}).encode(); self.send_response(200); self.end_headers(); self.wfile.write(raw)
    srv = HTTPServer(("127.0.0.1", 8798), Mock); threading.Thread(target=srv.serve_forever, daemon=True).start()
    b0, BASE = BASE, TG; t1 = client(); t1("POST", "/v1/auth/login", {"email": f"bilal+{ts}@example.com", "password": "correct horse 9"}); link = next(p for p in t1("GET", V + "/me")[1]["profiles"])["telegramLink"]; chat_id = int(ts[-9:]) + 10**9
    def hook(n, text): return client()("POST", "/v1/re/webhooks/telegram", {"update_id": chat_id + n, "message": {"chat": {"id": chat_id, "type": "private"}, "from": {"first_name": "B"}, "text": text}}, {"X-Telegram-Bot-Api-Secret-Token": "tg-secret"})[0]
    def row(): return sql(f"select telegram_chat_id, consent->>'telegram', opted_out from vol_volunteers where id='{V2}'")
    hook(1, "/start " + link.split("start=")[1][:-1] + "0"); forged = row(); hook(2, "/start " + link.split("start=")[1]); time.sleep(1)
    ok("only the signed link connects the chat", forged.startswith("|") and row() == f"{chat_id}|true|f", (forged, row()))
    hook(3, "STOP"); time.sleep(1); ok("STOP opts the volunteer out and is confirmed", row().endswith("|t") and "not get any more" in said[-1]["text"], (row(), said[-1:])); BASE = b0; srv.shutdown()
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
