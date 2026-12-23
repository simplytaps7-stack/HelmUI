# Companion OA-2 smoke (Docs/older-adult/companion_step.md): alerts that repeat, answers, daily family update, scam reporting, password reset.
# Starts its own mock text and mail provider. Run the API (with the worker) with:
#   TWILIO_ACCOUNT_SID=ACtest TWILIO_AUTH_TOKEN=tw-test TWILIO_FROM_NUMBER=+15550001111 TWILIO_API_BASE=http://127.0.0.1:8799
#   RESEND_API_KEY=re-test MAIL_FROM="Helm <hello@helm.local>" RESEND_API_BASE=http://127.0.0.1:8799 and no Composio key
import base64, datetime, hashlib, hmac, http.cookiejar, json, os, re, subprocess, sys, threading, time, urllib.error, urllib.parse, urllib.request as ur
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1].rstrip("/")
sms, mail = [], []
class Mock(BaseHTTPRequestHandler):
    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode()
        if self.path.endswith("/emails"): mail.append(json.loads(raw)); out = {"id": f"m{len(mail)}"}
        else: q = dict(urllib.parse.parse_qsl(raw)); sms.append(q); out = {"sid": f"SM{len(sms)}", "status": "queued"}
        b = json.dumps(out).encode(); self.send_response(201 if "sid" in out else 200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8799), Mock).serve_forever, daemon=True).start()

results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:500]}" if detail and not cond else ""), flush=True)
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None, headers=None):
        data = None if body is None else body.encode() if isinstance(body, str) else json.dumps(body).encode()
        r = ur.Request(BASE + path, data=data, headers=headers or {"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=120); raw = resp.read(); code = resp.status
        except urllib.error.HTTPError as e: raw = e.read(); code = e.code
        try: return code, json.loads(raw)
        except Exception: return code, None
    return req
def sql(q): return subprocess.run(["psql", DB, "-Atc", q], check=True, capture_output=True, text=True).stdout.strip()
def wait(fn, secs=40):
    end = time.time() + secs
    while time.time() < end:
        if fn(): return True
        time.sleep(.5)
    return False
N = str(time.time_ns())[-9:]; C = "/v1/companion"; ME, PW = f"rose+{N}@helm.local", "a long pass phrase"
MAYA, RAVI = f"+91 7{N}", f"+91 8{N}"; digits = lambda p: re.sub(r"\D", "", p)
to = lambda p, box=sms: [m for m in box if digits(m.get("To", "")) == digits(p)]
a = client(); s, o = a("POST", "/v1/auth/signup", {"email": ME, "password": PW, "name": "Rose"}); UID = o["user"]["id"]; a("GET", f"{C}/home?tz=Asia/Kolkata")
def say(p):
    s, o = a("POST", "/v1/chat/runs", {"threadId": a("GET", "/v1/threads")[1]["threads"][0]["id"], "prompt": p}); m = (o or {}).get("message") or {}
    return m.get("text") or json.dumps(o)
def reply(frm, text, sid):
    f = {"From": frm, "Body": text, "MessageSid": sid}; path = "/v1/re/webhooks/sms"
    sig = base64.b64encode(hmac.new(b"tw-test", (BASE + path + "".join(k + f[k] for k in sorted(f))).encode(), hashlib.sha1).digest()).decode()
    return client()("POST", path, urllib.parse.urlencode(f), {"Content-Type": "application/x-www-form-urlencoded", "X-Twilio-Signature": sig})[0]
P = f"kind='oa_profile' and user_id='{UID}'"; CASE = f"kind='oa_case' and user_id='{UID}' and data->'alert'->>'state'='open'"
due = lambda: sql(f"update re_records set due_at=now() where {CASE}")
alert = lambda: a("GET", f"{C}/home")[1]["alert"]
notes = lambda: sql(f"select string_agg(title,' | ') from notifications where user_id='{UID}'")

# ---------- urgent help ----------
m = a("POST", f"{C}/people", {"name": "Maya", "relation": "daughter", "type": "person", "phone": MAYA, "email": f"maya+{N}@helm.local", "updates": True, "emergency": True})[1]
r = a("POST", f"{C}/people", {"name": "Ravi", "relation": "neighbour", "type": "person", "phone": RAVI, "emergency": True})[1]
t = say("This is an emergency"); ok("the yes says that alerts repeat", "after 5 and 10 minutes" in t and not sms, t)
t = say("yes"); ok("after a yes both contacts are alerted", len(to(MAYA)) == 1 and len(to(RAVI)) == 1 and "again in 5 minutes" in t, (t, sms))
tok = [re.search(r"\?help#([\w-]{32})", to(p)[0]["Body"]) for p in (MAYA, RAVI)]; ok("each contact gets their own private link", all(tok) and tok[0][1] != tok[1][1], sms); TM, TR = tok[0][1], tok[1][1]
v = client(); s, h = v("POST", f"{C}/help", {"token": TM}); ok("the link works without an account, and opening it is not an answer", s == 200 and h["name"] == "Rose" and h["state"] == "open" and h["location"] is None and alert()["state"] == "open", (s, h))
ok("a wrong link shows nothing", v("POST", f"{C}/help", {"token": "x" * 32})[0] == 404 and v("POST", f"{C}/help", {"token": "x"})[0] == 400)
A = alert()["id"]; s, _ = a("POST", f"{C}/alerts/{A}/location", {"lat": 12.97, "lng": 77.59}); ok("no location while the setting is off", s == 403, s)
a("PATCH", f"{C}/profile", {"shareLocation": True}); s, _ = a("POST", f"{C}/alerts/{A}/location", {"lat": 12.97, "lng": 77.59}); ok("with permission the contact sees the place", s == 200 and v("POST", f"{C}/help", {"token": TM})[1]["location"]["lat"] == 12.97, s)
b = client(); b("POST", "/v1/auth/signup", {"email": f"else+{N}@helm.local", "password": PW, "name": "Else"}); ok("nobody else can change the alert", b("POST", f"{C}/alerts/{A}/ok", {})[0] == 404)
due(); ok("no answer: Maya by email, Ravi by text again", wait(lambda: len(to(RAVI)) == 2 and any("alert 2 of 3" in x["text"] for x in mail)) and len(to(MAYA)) == 1, (sms, mail))
due(); ok("and a third time", wait(lambda: len(to(MAYA)) == 2 and len(to(RAVI)) == 3), sms)
due(); ok("then the person is told to call", wait(lambda: "Nobody has answered. Call 112" in notes()) and alert()["state"] == "unanswered", notes())
time.sleep(17); ok("and the alerts stop", len(to(RAVI)) == 3, sms)
s, h = v("POST", f"{C}/help/answer", {"token": TR}); ok("a late answer still reaches the person", h["state"] == "answered" and h["by"] == "Ravi" and "Ravi has answered" in notes(), h)
t = say("I'm OK now"); ok("saying I am OK ends it and tells the contacts", "Maya" in t and "OK now" in to(RAVI)[-1]["Body"] and alert() is None and v("POST", f"{C}/help", {"token": TM})[1]["location"] is None, t)
a("PATCH", f"{C}/profile", {"emergencyPreauth": True}); n = len(to(MAYA)); say("This is an emergency"); ok("agreed beforehand: alerted at once", len(to(MAYA)) == n + 1)
reply(MAYA, "Who is this?", f"SMa{N}"); ok("a question is passed on, not taken as an answer", alert()["state"] == "open" and "Maya replied" in notes(), notes())
code = [reply(MAYA, "Yes, coming!", f"SMb{N}") for _ in range(2)]; ok("a text saying yes is an answer, once", code == [200, 200] and alert()["state"] == "answered" and notes().count("Maya has answered") == 1, (code, notes()))
n = len(to(RAVI)); sql(f"update re_records set due_at=now() where kind='oa_case' and user_id='{UID}'"); time.sleep(17); ok("nobody is alerted again after an answer", len(to(RAVI)) == n, sms)
q = notes(); reply(f"+4477{N}", "hello", f"SMc{N}"); ok("texts from strangers are not passed on", notes() == q)

# ---------- daily family update ----------
local = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=5, minutes=30); n = [len(to(MAYA)), len(to(RAVI))]
a("PATCH", f"{C}/profile", {"familyUpdateTime": "00:00"}); time.sleep(17); ok("switched on after the time: starts tomorrow", len(to(MAYA)) == n[0])
sql(f"update re_records set data=data-'lastFamilyUpdate' where {P}"); ok("the update goes out", wait(lambda: len(to(MAYA)) == n[0] + 1) and "An update" not in to(MAYA)[-1]["Body"] and "Today Rose" in to(MAYA)[-1]["Body"], to(MAYA)[-1:])
time.sleep(17); ok("once a day, and only to people who may get it", len(to(MAYA)) == n[0] + 1 and len(to(RAVI)) == n[1], sms[-3:])
ok("a wrong time is refused", a("PATCH", f"{C}/profile", {"familyUpdateTime": "25:00"})[0] == 400)

# ---------- scam reporting ----------
t = say("Is this message a scam? Your bank account is suspended, click here and send your OTP immediately"); say("no"); h = a("GET", f"{C}/home")[1]
ok("a risky message comes with where to report it and a saved note", h["notes"] and "1930" in h["notes"][0]["text"] and "send your OTP" in h["notes"][0]["text"], (t, h["notes"][:1]))
n = len(h["notes"]); say("Is this message a scam? See you at the library on Tuesday"); ok("a harmless one does not", len(a("GET", f"{C}/home")[1]["notes"]) == n)

# ---------- password reset ----------
x = client(); box = lambda: [m_ for m_ in mail if m_["to"] == [ME] and "page=reset#" in m_["text"]]
r1, r2 = x("POST", "/v1/auth/forgot", {"email": f"nobody+{N}@helm.local"}), x("POST", "/v1/auth/forgot", {"email": ME}); ok("the answer is the same with and without an account", r1 == r2 == (200, {"ok": True}), (r1, r2))
ok("only the real account gets a link", wait(lambda: len(box()) == 1, 5) and not any(m_["to"] == [f"nobody+{N}@helm.local"] for m_ in mail), mail[-2:]); T = box()[0]["text"].split("#")[1].split()[0]
ok("the link is stored hashed", sql(f"select count(*) from oauth_states where state='{T}'") == "0")
ok("a short password is refused and does not use up the link", x("POST", "/v1/auth/reset", {"token": T, "password": "short"})[0] == 400)
s, _ = x("POST", "/v1/auth/reset", {"token": T, "password": "another pass phrase"}); ok("the link sets the password and signs in", s == 200 and x("GET", "/v1/auth/me")[0] == 200, s)
ok("every older session has ended", a("GET", "/v1/auth/me")[0] == 401)
ok("the link works once", client()("POST", "/v1/auth/reset", {"token": T, "password": "third pass phrase"})[0] == 400)
ok("old password out, new one in", client()("POST", "/v1/auth/login", {"email": ME, "password": PW})[0] == 401 and client()("POST", "/v1/auth/login", {"email": ME, "password": "another pass phrase"})[0] == 200)
[x("POST", "/v1/auth/forgot", {"email": ME}) for _ in range(5)]; time.sleep(1); ok("at most three mails per address", len(box()) == 3, len(box()))
sql(f"update oauth_states set expires_at=now()-interval '1 minute' where provider='reset' and code_verifier='{UID}'"); ok("an old link has ended", client()("POST", "/v1/auth/reset", {"token": box()[-1]["text"].split("#")[1].split()[0], "password": "third pass phrase"})[0] == 400)
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
