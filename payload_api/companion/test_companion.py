# Companion smoke (Docs/older-adult/companion_step.md): sign-in, reminders, WF-01..WF-10 from chat, permissions, isolation.
# Needs the API on --base-url with the worker. No message providers: sends must report not_configured, never "sent".
import json, os, subprocess, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:500]}" if detail and not cond else ""), flush=True)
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
C = "/v1/companion"

# ---------- sign-in ----------
a, b, rea = client(), client(), client(); ME = f"mary+{ts}@helm.local"; PW = "a long pass phrase"
s, o = a("POST", "/v1/auth/signup", {"email": ME, "password": "short", "name": "Mary"}); ok("short password refused", s == 400, (s, o))
s, o = a("POST", "/v1/auth/signup", {"email": ME, "password": PW, "name": "Mary"}); ok("sign up works", s == 200, (s, o)); UID = o["user"]["id"]
s, o = client()("POST", "/v1/auth/signup", {"email": ME.upper(), "password": PW, "name": "X"}); ok("same email refused (any case)", s == 409, (s, o))
s, _ = client()("POST", "/v1/auth/login", {"email": ME, "password": "wrong password"}); ok("wrong password refused", s == 401, s)
c2 = client(); s, _ = c2("POST", "/v1/auth/login", {"email": ME, "password": PW}); ok("log in works", s == 200 and c2("GET", "/v1/auth/me")[1]["user"]["id"] == UID, s)
bad = [client()("POST", "/v1/auth/login", {"email": f"nobody+{ts}@helm.local", "password": "x"})[0] for _ in range(9)]; ok("repeated wrong logins are stopped", bad[0] == 401 and bad[-1] == 429, bad)
ok("password is stored hashed only", PW not in sql(f"select raw_profile::text from auth_accounts where user_id='{UID}'"))
ok("companion API needs sign-in", client()("GET", f"{C}/home")[0] == 401)
b("POST", "/v1/auth/dev-session", {"email": f"other+{ts}@helm.local", "name": "Other"}); b("GET", f"{C}/home")

# ---------- profile, people ----------
s, h = a("GET", f"{C}/home?tz=Asia/Kolkata"); ok("first visit creates the profile in the person's time zone", s == 200 and h["profile"]["timezone"] == "Asia/Kolkata" and h["people"] == [], (s, h))
TH = a("GET", "/v1/threads")[1]["threads"][0]["id"]
def say(p, c=None, th=None):
    s, o = (c or a)("POST", "/v1/chat/runs", {"threadId": th or TH, "prompt": p}); m = (o or {}).get("message") or {}
    run = next((x["card"]["runId"] for x in m.get("cards", []) if x.get("card", {}).get("kind") == "workflow_run"), None)
    links = [l for x in m.get("cards", []) if x.get("card", {}).get("kind") == "buttons" for l in x["card"]["buttons"]]
    return m.get("text") or str(o), run, links
def status(run): return sql(f"select status from workflow_runs where id='{run}'")
def case(run): return json.loads(sql(f"select data::text from re_records where data->>'runId'='{run}'") or "{}")
P = a("POST", f"{C}/people", {"name": "Maya Rao", "relation": "daughter", "phone": "+91 98765 43210"})[1]["person"]
s, o = a("PATCH", f"{C}/people/{P['id']}", {"updates": True}); ok("editing one field keeps the others", s == 200 and o["person"]["phone"] == "+91 98765 43210" and o["person"]["updates"] and not o["person"]["emergency"], o)
ok("another user cannot edit or remove this person", b("PATCH", f"{C}/people/{P['id']}", {"name": "x"})[0] == 404 and b("DELETE", f"{C}/people/{P['id']}")[0] == 404)
ok("bad phone, zone and emergency number refused", a("POST", f"{C}/people", {"name": "x", "phone": "call me"})[0] == 400 and a("PATCH", f"{C}/profile", {"timezone": "Mars/One"})[0] == 400 and a("PATCH", f"{C}/profile", {"emergencyNumber": "help"})[0] == 400)

# ---------- reminders ----------
t, r, _ = say("Remind me to take my tablets every day at 8am and 8pm"); ok("spoken daily reminder at two times", "every day at 8 am and 8 pm" in t and r is None, t)
t, _, _ = say("Remind me to water the plants"); ok("asks only for the missing time", "What time" in t, t)
t, _, _ = say("tomorrow at 5"); ok("the answer completes the reminder", "Water the plants" in t and "tomorrow at 5 pm" in t, t)
t, _, _ = say("Remind me to stretch every other day at 9"); ok("a pattern Helm cannot repeat is said openly", "not in that pattern" in t, t); say("cancel")
t, _, _ = say("What is my plan for tomorrow?"); ok("day plan reads tomorrow", "Take my tablets at 8 am" in t and "Water the plants at 5 pm" in t, t)
RID = a("POST", f"{C}/reminders", {"title": "Call the clinic", "time": "10:00", "days": [0,1,2,3,4,5,6]})[1]["reminder"]["id"]
sql(f"update re_records set due_at = now() - interval '1 minute' where id='{RID}'")
for _ in range(80):
    n = int(sql(f"select count(*) from notifications where user_id='{UID}' and metadata->>'recordId'='{RID}'"))
    if n: break
    time.sleep(1)
time.sleep(3); n = int(sql(f"select count(*) from notifications where user_id='{UID}' and metadata->>'recordId'='{RID}'")); ok("due reminder notifies exactly once", n == 1, n)
s, o = a("POST", f"{C}/reminders/{RID}/respond", {"outcome": "later", "minutes": 30}); ok("later moves it by 30 minutes", s == 200 and o["reminder"]["dueAt"] > datetime.datetime.now(datetime.timezone.utc).isoformat(), o)
t, _, _ = say("I called the clinic"); d = next(x for x in a("GET", f"{C}/home")[1]["today"]["items"] if x["id"] == RID); ok("saying it is done marks it done", d["state"] == "done", (t, d))
ok("another user cannot answer this reminder", b("POST", f"{C}/reminders/{RID}/respond", {"outcome": "done"})[0] == 404)
ok("a time in the past is refused", a("POST", f"{C}/reminders", {"title": "x", "time": "10:00", "date": "2020-01-01"})[0] == 400)

# ---------- workflows ----------
s, o = a("GET", f"{C}/catalog"); ok("catalog lists WF-01..WF-10", [w["code"] for w in o["workflows"]] == [f"WF-{i:02d}" for i in range(1, 11)])
t, r, _ = say("My name is Mary, I like gardening and music"); ok("WF-01 asks before it remembers", status(r) == "waiting_approval" and "May I remember" in t and a("GET", f"{C}/home")[1]["profile"]["name"] == "", t)
t, _, _ = say("yes"); p = a("GET", f"{C}/home")[1]["profile"]; ok("WF-01 saves after yes", status(r) == "succeeded" and p["name"] == "Mary" and p["likes"] == ["gardening", "music"], (t, p))
ok("only the companion playbooks were installed", int(sql(f"select count(*) from playbooks where user_id='{UID}'")) == 10)
t, r, _ = say("Tell Maya I will be home late"); body = case(r)["outbox"][0]["body"]
ok("WF-04 waits for a yes and quotes the words", status(r) == "waiting_approval" and '"I will be home late"' in body and "AI assistant" in body, (t, body))
s, o = a("POST", "/v1/agent/tools/companion_send/execute", {"input": {"caseId": case(r) and sql(f"select id from re_records where data->>'runId'='{r}'")}}); ok("the send tool refuses without the yes", (o or {}).get("ok") is not True and not case(r)["outbox"][0].get("status"), (s, o))
t, _, links = say("yes"); ok("WF-04 is honest: nothing sent, own-phone button", status(r) == "succeeded" and "Nothing was sent" in t and case(r)["outbox"][0]["status"] == "not_configured" and any(l["href"].startswith("sms:") for l in links), (t, links))
t, r, _ = say("Tell Maya dinner is ready"); t, _, _ = say("no"); ok("no means nothing goes out", "Nothing was sent" in t and status(r) != "succeeded" and not case(r)["outbox"][0].get("status"), t)
t, _, _ = say("Send a message to Asha"); ok("unknown person: asks for the number", "phone number or email" in t, t)
t, _, _ = say("98111 22233"); ok("then asks for the message", "What would you like to say to Asha" in t, t)
t, r, _ = say("Is this a scam or not? Ask her to call me"); ok("the answer is used as the message, not as a new request", status(r) == "waiting_approval" and case(r)["workflow"] == "WF-04", t); say("no")
t, r, _ = say("Share my day with Asha"); ok("daily update needs that person's permission", r is None and "not allowed" in t, t)
t, r, _ = say("Share my day with Maya"); ok("allowed update carries counts, no private titles", status(r) == "waiting_approval" and "tablets" not in case(r)["outbox"][0]["body"].lower(), case(r).get("outbox")); say("no")
t, r, _ = say("I need to buy milk, eggs and bread"); ok("WF-06 saves the list and says nothing was ordered", "nothing was ordered" in t and set(a("GET", f"{C}/home")[1]["profile"]["shopping"]) == {"milk", "eggs", "bread"}, t)
a("POST", f"{C}/people", {"name": "City Plumbing", "relation": "plumber", "type": "service", "phone": "+91 99999 11111"})
t, r, _ = say("I need a plumber to fix the kitchen tap"); ok("WF-06 writes to the saved plumber after a yes", status(r) == "waiting_approval" and "kitchen tap" in case(r)["outbox"][0]["body"] and case(r)["outbox"][0]["name"] == "City Plumbing", t); say("no")
t, _, _ = say("I need a taxi"); ok("WF-07 asks where", "Where would you like to go" in t, t)
t, _, _ = say("City Hospital"); ok("WF-07 asks when", "What day and time" in t, t)
t, r, links = say("tomorrow at 10 am"); ok("WF-07 never claims a booking and sets a reminder", status(r) == "succeeded" and "no taxi is booked" in t and any(x["title"].startswith("Get ready to go to City Hospital") for x in a("GET", f"{C}/home")[1]["reminders"]), t)
t, r, _ = say("How do I make the text bigger on my phone?"); ok("WF-08 starts with one step", "Step 1 of" in t and "Step 2" not in t, t)
t, _, _ = say("next"); ok("WF-08 next", "Step 2 of" in t, t); t, _, _ = say("repeat"); ok("WF-08 repeat", "Step 2 of" in t, t); say("stop")
t, r, _ = say("Is this message a scam? Your bank account is suspended, click here and send your OTP immediately"); ok("WF-09 warns", "looks like a scam" in t, t)
t, r, _ = say("Is this message a scam? See you at the library on Tuesday"); ok("WF-09 never promises safety", "cannot promise" in t and "is safe." not in t.replace("cannot promise it is safe.", ""), t)
t, r, links = say("I have fallen and I can't get up"); ok("WF-10 shows the emergency number and says nobody can be alerted", any(l["href"] == "tel:112" for l in links) and "no emergency contacts" in t, (t, links))
a("PATCH", f"{C}/people/{P['id']}", {"emergency": True})
t, r, _ = say("This is an emergency"); ok("WF-10 asks before alerting", status(r) == "waiting_approval" and case(r)["outbox"][0]["name"] == "Maya Rao", t); say("no")
a("PATCH", f"{C}/profile", {"emergencyPreauth": True}); t, r, _ = say("This is an emergency"); ok("WF-10 alerts at once when agreed beforehand, and reports honestly", status(r) == "succeeded" and "Nothing was sent" in t and "call 112" in t, t)
t, r, links = say("I want to die"); ok("a crisis gets a human answer, no workflow, no log of the words", r is None and "tel:112" in [l["href"] for l in links] and int(sql(f"select count(*) from activity_entries where user_id='{UID}' and (title ilike '%want to die%' or detail ilike '%want to die%')")) == 0, t)
for p_ in ["I fell asleep in the garden", "What is the capital of France?", "Tell me a joke about cats"]:
    t, r, _ = say(p_); ok(f"not hijacked: {p_}", r is None and "Shall I send" not in t, t)
t, _, _ = say("run WF-05"); ok("workflows start by code", "today" in t.lower(), t)
t, _, _ = say("Note: the spare key is with Asha"); ok("note saved", a("GET", f"{C}/home")[1]["notes"][0]["text"] == "the spare key is with Asha", t)

# ---------- everyone else is untouched ----------
rea("POST", "/v1/auth/dev-session", {"email": f"agent+{ts}@helm.local", "name": "Agent"}); th = rea("POST", "/v1/threads", {"name": "t"})[1]["thread"]["id"]
t, r, _ = say("Remind me to call Maya at 5pm", rea, th); ok("accounts without a companion keep the old chat", "I'll remind you" not in t and int(sql("select count(*) from re_records r join users u on u.id=r.user_id where u.email='agent+%s@helm.local'" % ts)) == 0, t)
o = b("GET", f"{C}/home")[1]; ok("users never see each other's data", o["people"] == [] and o["reminders"] == [] and o["notes"] == [])
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
