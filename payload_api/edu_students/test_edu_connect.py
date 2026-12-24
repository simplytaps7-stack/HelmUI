# Channels, webhooks, school system sync, live rooms, campus map, backup AI provider. This script plays every outside service on port 8794.
# Start the API with the settings in connect_env() below (python test_edu_connect.py --env prints them) and the mock model on 8793.
import base64, hashlib, hmac, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlencode, parse_qs, urlparse
from edu_client import *
import edu_client
M = "http://127.0.0.1:8794"
ENV = {"WHATSAPP_TOKEN": "wa-token", "WHATSAPP_PHONE_NUMBER_ID": "777", "WHATSAPP_APP_SECRET": "wa-secret", "WHATSAPP_VERIFY_TOKEN": "wa-verify", "WHATSAPP_API_BASE": M + "/wa", "TELEGRAM_BOT_TOKEN": "tg-token", "TELEGRAM_BOT_USERNAME": "helm_bot", "TELEGRAM_WEBHOOK_SECRET": "tg-secret", "TELEGRAM_API_BASE": M + "/tg", "TELEGRAM_POLL": "true",
  "TWILIO_ACCOUNT_SID": "AC1", "TWILIO_AUTH_TOKEN": "tw-token", "TWILIO_FROM_NUMBER": "+15550001111", "TWILIO_API_BASE": M + "/tw", "STT_API_KEY": "stt", "STT_BASE_URL": M + "/stt", "LIVEKIT_URL": "ws://127.0.0.1:7880", "LIVEKIT_API_KEY": "devkey", "LIVEKIT_API_SECRET": "devsecretdevsecretdevsecretdevsecret", "HUBSPOT_TOKEN": "hs", "HUBSPOT_API_BASE": M + "/hs",
  "LLM_API_KEY": "mock", "LLM_BASE_URL": "http://127.0.0.1:8793/v1", "LLM_MODEL": "fail-main", "LLM_FALLBACK_MODEL": "backup", "LLM_FALLBACK_BASE_URL": "http://127.0.0.1:8793/v1", "LLM_FALLBACK_API_KEY": "mock2", "NET_GUARD_ALLOW_PRIVATE": "true"}
if "--env" in sys.argv: print(" ".join(f"{k}={v}" for k, v in ENV.items())); sys.exit(0)
CALLS, UPDATES, FAIL = [], [], {}
class Mock(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self, code, body, kind="application/json"):
        raw = body if isinstance(body, bytes) else json.dumps(body).encode(); self.send_response(code); self.send_header("Content-Type", kind); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)
    def do_GET(self):
        if "/getUpdates" in self.path:
            off = int(parse_qs(urlparse(self.path).query).get("offset", ["0"])[0]); return self.reply(200, {"ok": True, "result": [u for u in UPDATES if u["update_id"] >= off]})
        if "/getFile" in self.path: return self.reply(200, {"ok": True, "result": {"file_path": "voice/a.ogg"}})
        if self.path == "/wa/audio1": return self.reply(200, {"url": M + "/bytes"})
        self.reply(200, b"OggS-audio", "audio/ogg")
    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length") or 0)); CALLS.append({"path": self.path, "headers": dict(self.headers), "raw": raw}); n = len(CALLS)
        for k, codes in FAIL.items():
            if k in self.path and codes: return self.reply(codes.pop(0), {"error": {"message": "refused"}, "message": "refused", "description": "refused"})
        if self.path.startswith("/wa"): return self.reply(200, {"messages": [{"id": f"wamid.{TS}.{n}"}]})
        if self.path.startswith("/tg"): return self.reply(200, {"ok": True, "result": {"message_id": n}})
        if self.path.startswith("/tw"): return self.reply(201, {"sid": f"SM{TS}{n}"})
        if self.path.startswith("/stt"): return self.reply(200, {"text": "please call me back"})
        self.reply(200, {"results": [{"id": "1"}]})
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8794), Mock).serve_forever, daemon=True).start()
def calls(part): return [c for c in CALLS if part in c["path"]]
def until(f, secs=20):
    end = time.time() + secs
    while time.time() < end:
        r = f()
        if r: return r
        time.sleep(0.3)
    return f()
hook = client(); hs = lambda key, raw, h=hashlib.sha256: hmac.new(key.encode(), raw, h)
def raw_post(path, raw, headers):
    r = ur.Request(edu_client.BASE + path, data=raw, headers=headers, method="POST")
    try: x = ur.urlopen(r, timeout=60); b = x.read(); c = x.status
    except urllib.error.HTTPError as e: b = e.read(); c = e.code
    try: return c, json.loads(b)
    except Exception: return c, b.decode()
def wa(value, secret="wa-secret"): raw = json.dumps({"entry": [{"changes": [{"value": value}]}]}).encode(); return raw_post("/v1/webhooks/edu/whatsapp", raw, {"Content-Type": "application/json", "X-Hub-Signature-256": "sha256=" + hs(secret, raw).hexdigest()})
def wa_text(frm, text, mid): return wa({"messages": [{"id": f"{mid}{TS}", "from": frm, "type": "text", "text": {"body": text}}]})
def tw(path, form, token="tw-token"): sig = base64.b64encode(hs(token, (edu_client.BASE + path + "".join(k + form[k] for k in sorted(form))).encode(), hashlib.sha1).digest()).decode(); return raw_post(path, urlencode(form).encode(), {"Content-Type": "application/x-www-form-urlencoded", "X-Twilio-Signature": sig})
def tg(u, secret="tg-secret"): return raw_post("/v1/webhooks/edu/telegram", json.dumps(u).encode(), {"Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret})
num = lambda k: "4477" + TS[-9:-1][:7].rjust(7, "0") + str(k)

t, other, sam, out = login("teach", "teacher"), login("other", "teacher"), login("sam", "student"), login("outsider", "student")
s, b = t("POST", "/v1/edu/students", {"name": "Sam Lee", "email": sam.email, "phone": "+" + num(1), "guardianName": "Kim Lee", "guardianPhone": "+" + num(2)}); samId = b["student"]["id"]; ok("guardian phone saved", s == 201 and b["student"]["guardianPhone"] == "+" + num(2), b)
bo = t("POST", "/v1/edu/students", {"name": "Bo Chan", "phone": "07700 900123"})[1]["student"]["id"]
def get(i=samId): return t("GET", f"/v1/edu/students/{i}")[1]["student"]
def pend(): return [a for a in t("GET", "/v1/actions")[1]["actions"] if a["status"] == "awaiting_review"]
def msg(ch, ids=None, aud="student", body="Bring a hat"): return tool(t, "edu_message", {"studentIds": ids or [samId], "audience": aud, "channel": ch, "subject": "Trip", "body": body})
def approve(aid): return t("POST", f"/v1/actions/{aid}/approve", {}, {"Idempotency-Key": f"k{aid}"})[1]["action"]
t("PATCH", "/v1/edu/settings", {"maxMessagesPer24h": 20})

# WhatsApp
ok("webhook check answers the challenge", ur.urlopen(edu_client.BASE + "/v1/webhooks/edu/whatsapp?hub.mode=subscribe&hub.verify_token=wa-verify&hub.challenge=42").read() == b"42" and hook("GET", "/v1/webhooks/edu/whatsapp?hub.mode=subscribe&hub.verify_token=bad&hub.challenge=42")[0] == 403)
s, b = msg("whatsapp"); ok("WhatsApp outside 24 hours without a template -> blocked", s == 409 and "24 hours" in json.dumps(b), b)
s, b = msg("sms", [bo]); ok("phone without a country code -> blocked", s == 409 and "country code" in json.dumps(b), b)
ok("wrong signature -> 401", wa({}, "bad")[0] == 401); ok("unknown sender is ignored", wa_text("4499999999999", "hi", "x")[1]["results"] == [])
s, b = wa_text(num(1), "When is the trip?", "m1"); ok("incoming WhatsApp: logged and a reply drafted", s == 200 and b["results"] == [{"studentId": samId, "outcome": "reply_drafted"}], b)
ok("the same webhook again is ignored", wa_text(num(1), "When is the trip?", "m1")[1]["results"][0]["outcome"] == "duplicate")
ok("teacher is notified", any(n["title"] == "Sam Lee wrote on whatsapp" for n in t("GET", "/v1/notifications")[1]["notifications"]))
a = next(x for x in pend() if x["kind"] == "message.send"); ok("the reply is a draft: nothing went out", calls("/wa/") == [] and a["data"]["channel"] == "whatsapp" and a["data"]["body"].startswith("Mock reply"), a); ok("the backup AI provider wrote it (main one fails)", "[backup]" in a["data"]["body"], a["data"]["body"])
r = approve(a["id"]); c = calls("/wa/777/messages"); ok("approved reply is sent once as text", r["status"] == "succeeded" and len(c) == 1 and json.loads(c[0]["raw"])["to"] == num(1) and json.loads(c[0]["raw"])["type"] == "text" and c[0]["headers"]["Authorization"] == "Bearer wa-token", r)
approve(a["id"]); ok("approving again does not send again", len(calls("/wa/777/messages")) == 1)
mid = f"wamid.{TS}.{CALLS.index(c[0]) + 1}"; ok("failed delivery is reported to the teacher", wa({"statuses": [{"id": mid, "status": "failed", "errors": [{"title": "Number not on WhatsApp"}]}]})[1]["results"] == [{"delivery": "failed"}] and any("Number not on WhatsApp" in (n.get("body") or "") for n in t("GET", "/v1/notifications")[1]["notifications"]))
ok("bad template name -> 400", t("PATCH", "/v1/edu/integrations", {"whatsappTemplate": {"name": "Bad Name", "language": "en"}})[0] == 400); t("PATCH", "/v1/edu/integrations", {"whatsappTemplate": {"name": "school_note", "language": "en"}})
s, b = msg("whatsapp", aud="guardian"); r = approve(b["action"]["id"]); x = json.loads(calls("/wa/777/messages")[-1]["raw"]); ok("guardian outside 24 hours gets the approved template", r["status"] == "succeeded" and x["to"] == num(2) and x["template"]["name"] == "school_note" and x["template"]["components"][0]["parameters"][0]["text"] == "Bring a hat", x)
s, b = wa({"messages": [{"id": f"v1{TS}", "from": num(2), "type": "audio", "audio": {"id": "audio1", "mime_type": "audio/ogg; codecs=opus"}}]}); ok("voice note is turned into text", b["results"][0]["outcome"] == "reply_drafted" and "please call me back" in json.dumps(t("GET", "/v1/notifications")[1]), b)
FAIL["/wa/"] = [400]; s, b = msg("whatsapp"); r = approve(b["action"]["id"]); ok("provider refuses -> failed", r["status"] == "failed" and "refused" in r["result"], r)
FAIL["/wa/"] = [503]; s, b = msg("whatsapp"); r = approve(b["action"]["id"]); n = len(calls("/wa/777/messages")); approve(b["action"]["id"]); ok("provider error -> unknown, never sent again", r["status"] == "outcome_unknown" and len(calls("/wa/777/messages")) == n, r)

# SMS and calls
s, b = msg("sms"); s2, b2 = msg("sms", body="second"); r = approve(b["action"]["id"]); f = parse_qs(calls("/tw/Accounts/AC1/Messages")[-1]["raw"].decode()); ok("SMS after approval", r["status"] == "succeeded" and f["To"] == ["+" + num(1)] and f["Body"] == ["Bring a hat"], f)
s, b = msg("call", aud="guardian"); r = approve(b["action"]["id"]); f = parse_qs(calls("/tw/Accounts/AC1/Calls")[-1]["raw"].decode()); tm = f["Twiml"][0]; ok("call reads the approved text and says it is automated", r["status"] == "succeeded" and "automated call for Teach" in tm and "Bring a hat" in tm, tm)
v = tm.split('action="')[1].split('"')[0].replace("&amp;", "&").replace(edu_client.BASE, "").split("8787")[-1].split("8791")[-1]; form = {"CallSid": "CA" + TS, "From": "+15550001111", "To": "+" + num(2), "SpeechResult": "We will be late"}
s, b = tw(v, form); ok("spoken reply reaches the teacher", s == 200 and "passed on" in b and any("on call" in n["title"] for n in t("GET", "/v1/notifications")[1]["notifications"]), (s, b)); ok("changed call link -> 401", tw(v[:-2] + "zz", form)[0] == 401); ok("wrong Twilio signature -> 401", tw(v, form, "bad")[0] == 401)
draft2 = b2["action"]["id"]; s, b = tw("/v1/webhooks/edu/twilio/sms", {"MessageSid": "SMin" + TS, "From": "+" + num(1), "Body": "STOP"}); ok("STOP opts out", s == 200 and get()["contactConsent"] == "opted_out", b)
n = len(calls("/Messages")); r = approve(draft2); ok("a message approved after STOP is not sent", r["status"] == "failed" and "opted out" in r["result"] and len(calls("/Messages")) == n, r); ok("new messages are blocked", msg("sms")[0] == 409); t("PATCH", f"/v1/edu/students/{samId}", {"contactConsent": "granted"})

# Telegram (webhook and polling)
link = t("GET", f"/v1/edu/students/{samId}/telegram")[1]["student"]; p = link.split("start=")[1]; up = lambda i, chat, **m: {"update_id": int(TS[-9:]) * 10 + i, "message": {"chat": {"id": chat, "type": "private"}, **m}}; chat = int(TS[-10:])
ok("other teacher cannot get the link", other("GET", f"/v1/edu/students/{samId}/telegram")[0] == 404); ok("wrong secret -> 401", tg(up(1, chat, text="hi"), "bad")[0] == 401)
ok("forged link refused", tg(up(1, chat, text="/start " + p[:-1] + ("0" if p[-1] != "0" else "1")))[1]["results"] == [{"outcome": "bad_link"}]); ok("link connects the student", tg(up(2, chat, text="/start " + p))[1]["results"][0]["outcome"] == "connected" and get()["telegram"]["student"])
ok("a forwarded link cannot take over", tg(up(3, chat + 1, text="/start " + p))[1]["results"] == [{"outcome": "bad_link"}])
s, b = msg("telegram"); r = approve(b["action"]["id"]); x = json.loads(calls("/tg/bottg-token/sendMessage")[-1]["raw"]); ok("Telegram message after approval", r["status"] == "succeeded" and x == {"chat_id": str(chat), "text": "Bring a hat"}, x)
UPDATES.append(up(9, chat, text="polled hello")); ok("polling reads new messages", until(lambda: "polled hello" in json.dumps(t("GET", "/v1/notifications")[1])))

# T9 with a channel, start to end
t("GET", "/v1/edu/workflows"); pb = next(x for x in t("GET", "/v1/playbooks")[1]["playbooks"] if x["name"].startswith("T9 ")); run = t("POST", f"/v1/playbooks/{pb['id']}/runs", {"input": {"prompt": "run T9 tell Sam Lee about the science fair on Telegram"}})[1]; rid = (run.get("run") or run)["id"]
a = until(lambda: next((x for x in pend() if x["data"].get("workflowRunId") == rid), None)); ok("T9 drafts a Telegram message and waits", bool(a) and a["data"]["channel"] == "telegram", a); approve(a["id"])
r = until(lambda: (lambda q: q if q["status"] in ("succeeded", "failed") else None)((lambda q: q.get("run", q))(t("GET", f"/v1/workflow-runs/{rid}")[1]))); ok("T9 finishes after sending exactly one", r and r["status"] == "succeeded" and len([x for x in t("GET", "/v1/actions")[1]["actions"] if x["data"].get("workflowRunId") == rid]) == 1, r and r.get("error"))

# school system
cid = t("POST", "/v1/edu/classes", {"name": "Physics", "room": "Science Block 204"})[1]["class"]["id"]; asg = t("POST", f"/v1/edu/classes/{cid}/assignments", {"title": "Lab"})[1]["assignment"]["id"]; t("POST", f"/v1/edu/assignments/{asg}/publish")
ok("students cannot see connections", sam("GET", "/v1/edu/integrations")[0] == 403); secret = t("POST", "/v1/edu/integrations/secret")[1]["secret"]; s, b = t("PATCH", "/v1/edu/integrations", {"syncUrl": M + "/sis", "crmProvider": "hubspot"}); ok("connection saved, secret not shown again", s == 200 and b["hasSyncSecret"] and secret not in json.dumps(b), b); me = b["rosterUrl"].split("/")[-1]
ok("provider without server keys -> 409", t("PATCH", "/v1/edu/integrations", {"crmProvider": "zoho"})[0] == 409); FAIL["/sis"] = [503]
t("PATCH", f"/v1/edu/students/{samId}", {"guardianName": "Kim L"}); c = until(lambda: calls("/sis"), 15); ok("change is sent signed", bool(c) and c[0]["headers"].get("X-Helm-Signature", c[0]["headers"].get("X-helm-signature")) == "sha256=" + hs(secret, c[0]["raw"]).hexdigest() and json.loads(c[0]["raw"])["students"][0]["guardianName"] == "Kim L", c)
ok("retried after a server error", bool(until(lambda: len(calls("/sis")) >= 2, 30))); c = until(lambda: calls("/hs/"), 10); ok("HubSpot contact upsert", bool(c) and json.loads(c[0]["raw"])["inputs"][0]["id"] == sam.email)
now = lambda **d: at(**d); roster = lambda body, sec=secret, who=me: (lambda raw: raw_post(f"/v1/webhooks/edu/roster/{who}", raw, {"Content-Type": "application/json", "X-Helm-Signature": "sha256=" + hs(sec, raw).hexdigest()}))(json.dumps(body).encode())
new = {"email": f"new+{TS}@helm.local", "name": "New Kid", "classes": ["physics", "Chess"]}; s, b = roster({"sentAt": now(), "students": [new, {"email": sam.email, "name": "Sam L. Lee"}]}); ok("roster comes in", s == 200 and (b["added"], b["updated"], b["enrolled"], b["unknownClasses"]) == (1, 1, 1, ["Chess"]), b)
ok("new student gets the open assignment", len(t("GET", f"/v1/edu/assignments/{asg}/submissions")[1]["submissions"]) == 1); ok("consent is kept", get()["contactConsent"] == "granted" and get()["name"] == "Sam L. Lee")
ok("wrong secret, old copy, unknown owner -> 401", roster({"sentAt": now(), "students": [new]}, "bad")[0] == 401 and roster({"sentAt": now(minutes=-9), "students": [new]})[0] == 401 and roster({"sentAt": now(), "students": [new]}, secret, "nobody")[0] == 401)

# live
t("POST", f"/v1/edu/classes/{cid}/enrollments", {"studentIds": [samId]}); ses = t("POST", f"/v1/edu/classes/{cid}/sessions", {"startsAt": at(minutes=10), "endsAt": at(minutes=70)})[1]["session"]["id"]; far = t("POST", f"/v1/edu/classes/{cid}/sessions", {"startsAt": at(days=2), "endsAt": at(days=2, hours=1)})[1]["session"]["id"]
claims = lambda j: json.loads(base64.urlsafe_b64decode(j.split(".")[1] + "=" * (-len(j.split(".")[1]) % 4)))
s, b = t("POST", f"/v1/edu/sessions/{ses}/live"); s2, b2 = sam("POST", f"/v1/edu/sessions/{ses}/live"); g, g2 = claims(b["token"])["video"], claims(b2["token"])["video"]; ok("teacher and student join the same room; only the teacher moderates", s == s2 == 200 and g["room"] == g2["room"] == f"edu-class-{ses}" and g.get("roomAdmin") is True and not g2.get("roomAdmin"), (g, g2))
ok("outsiders cannot join", out("POST", f"/v1/edu/sessions/{ses}/live")[0] == 404 and other("POST", f"/v1/edu/sessions/{ses}/live")[0] == 404); ok("room opens 30 minutes before", code(t("POST", f"/v1/edu/sessions/{far}/live")[1]) == "session_not_open")
s, b = sam("POST", "/v1/edu/live/assistant"); d = claims(b["token"])["roomConfig"]["agents"][0]; ok("voice assistant is called for this user only", s == 200 and d["agentName"] == "helm-edu-live" and list(json.loads(d["metadata"])) == ["userId"], d)

# campus map
s, b = t("PATCH", "/v1/edu/integrations", {"campusAreas": [{"name": "Science Block", "lat": 51.5, "lng": -0.1, "rooms": ["Lab 2"]}, {"name": "science block", "lat": 1, "lng": 1}]}); ok("same area twice -> 400", s == 400)
t("PATCH", "/v1/edu/integrations", {"campusAreas": [{"name": "Science Block", "lat": 51.5, "lng": -0.1, "rooms": ["Lab 2"]}]}); t("POST", "/v1/edu/classes", {"name": "Chem", "room": "lab 2"}); t("POST", "/v1/edu/classes", {"name": "Art", "room": "Annex"})
b = t("GET", "/v1/edu/campus-map")[1]; ok("classes are placed by room", sorted(c["name"] for c in b["areas"][0]["classes"]) == ["Chem", "Physics"] and [c["name"] for c in b["unplaced"]] == ["Art"], b); ok("student has no campus map", sam("GET", "/v1/edu/campus-map")[0] == 403)
finish()
