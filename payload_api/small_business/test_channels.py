# Client channels against a fake provider. Needs the API started with the settings printed by: python test_channels.py --env
# Nothing may leave Helm before approval, a send happens at most once, and webhooks need the provider's signature.
import base64, hashlib, hmac, http.cookiejar, http.server, json, sys, threading, time, urllib.error, urllib.parse, urllib.request as ur
FAKE = "http://127.0.0.1:9998"
ENV = {"CHANNELS_OWNER_EMAIL": "Channels-Owner@example.com", "WHATSAPP_TOKEN": "wt", "WHATSAPP_PHONE_NUMBER_ID": "777", "WHATSAPP_APP_SECRET": "ws", "WHATSAPP_VERIFY_TOKEN": "wv", "WHATSAPP_API_BASE": FAKE + "/wa",
       "TWILIO_ACCOUNT_SID": "AC1", "TWILIO_AUTH_TOKEN": "tt", "TWILIO_FROM_NUMBER": "+15550001111", "TWILIO_API_BASE": FAKE + "/tw", "TELEGRAM_BOT_TOKEN": "tgsecret", "TELEGRAM_BOT_USERNAME": "helm_test_bot", "TELEGRAM_API_BASE": FAKE + "/tg",
       "HUBSPOT_TOKEN": "hs", "HUBSPOT_API_BASE": FAKE + "/hs", "API_PUBLIC_URL": "https://helm.test"}
if "--env" in sys.argv: print(" ".join(f"{k}={v}" for k, v in ENV.items())); sys.exit()
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8787").rstrip("/")
sent, updates, bad, run = [], [], [], str(int(time.time()))
class Fake(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self, code, body): b = json.dumps(body).encode(); self.send_response(code); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        off = int(urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("offset", ["0"])[0])
        self.reply(200, {"ok": True, "result": [u for u in updates if u["update_id"] >= off]})
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"])).decode(); sent.append((self.path, raw, dict(self.headers)))
        if "boom" in raw: return self.reply(503, {"message": "down"})
        if "refuse" in raw: return self.reply(400, {"message": "not allowed"})
        self.reply(200, {"/wa": {"messages": [{"id": "wamid." + run}]}, "/tw": {"sid": "SM" + run}, "/tg": {"ok": True, "result": {"message_id": 5}}, "/hs": {"results": [{"id": "9"}]}}[self.path[:3]])
threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 9998), Fake).serve_forever, daemon=True).start()
def ok(name, cond, detail=""):
    print(("PASS" if cond else "FAIL") + "  " + name + (f" :: {detail}"[:300] if not cond else "")); cond or bad.append(name)
def client(email):
    o = ur.build_opener(ur.ProxyHandler({}), ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def call(m, p, b=None, headers=None, raw=None):
        r = ur.Request(BASE + p, data=raw if raw is not None else None if b is None else json.dumps(b).encode(), headers=headers or {"Content-Type": "application/json"}, method=m)
        try: res = o.open(r, timeout=40)
        except urllib.error.HTTPError as e: res = e
        t = res.read().decode()
        try: return res.status, json.loads(t)
        except ValueError: return res.status, t
    if email: call("POST", "/v1/auth/dev-session", {"email": email})
    return call
me, other, anon = client("channels-owner@example.com"), client("channels-other@example.com"), client(None)
phone = "+9715" + run[-8:]
def add(c, **k): return c("POST", "/v1/re/leads", {"name": f"Client {run}", **k})[1]["lead"]["id"]
lead = add(me, phone=phone, email=f"c{run}@example.com")
contact = lambda c, **k: c("POST", "/v1/channels/contact", k)
def approve(a, c=me): return c("POST", f"/v1/actions/{a['id']}/approve", {})[1].get("action")  # a second click while sending gets an error
msgs = lambda c=me: c("GET", "/v1/channels")[1]["messages"]
def wa(value, secret="ws"):
    raw = json.dumps({"entry": [{"changes": [{"value": value}]}]}).encode()
    return anon("POST", "/v1/channels/webhooks/whatsapp", raw=raw, headers={"Content-Type": "application/json", "X-Hub-Signature-256": "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()})
wa_in = lambda i, text, frm=phone[1:]: wa({"contacts": [{"wa_id": frm, "profile": {"name": f"New {run}"}}], "messages": [{"id": f"{run}-{i}", "from": frm, "type": "text", "text": {"body": text}}]})

st, b = contact(me, client=lead, via="sms", body="Hello"); a = b["action"]
ok("a message becomes an approval card", st == 201 and a["status"] == "awaiting_review", b)
ok("nothing is sent before approval", not sent)
ok("another account cannot approve it", other("POST", f"/v1/actions/{a['id']}/approve", {})[0] == 404 and not sent)
rs = []; ts = [threading.Thread(target=lambda: rs.append(approve(a))) for _ in range(5)]; [t.start() for t in ts]; [t.join() for t in ts]; time.sleep(3)
ok("approving five times at once sends one SMS", len(sent) == 1 and urllib.parse.parse_qs(sent[0][1])["To"] == [phone], sent)
d = contact(me, client=lead, via="sms", body="No")[1]["action"]; me("POST", f"/v1/actions/{d['id']}/deny", {})
ok("a declined message is not sent", len(sent) == 1)
x = approve(contact(me, client=lead, via="sms", body="boom")[1]["action"]); n = len(sent); approve(x); time.sleep(2)
ok("a provider crash is reported as unknown and not resent", x["status"] == "outcome_unknown" and len(sent) == n, x)
ok("a refusal is reported as failed", approve(contact(me, client=lead, via="sms", body="refuse")[1]["action"])["status"] == "failed")
ok("other accounts cannot use the channels", contact(other, client=add(other, phone=phone), via="sms", body="x")[0] == 409)
forged = other("POST", "/v1/actions", {"title": "x", "kind": "message.send", "data": {"channel": "sms", "to": phone, "body": "x", "leadId": lead}})[1]["action"]; n = len(sent)
ok("a hand-made action cannot go around the checks", approve(forged, other)["status"] == "failed" and len(sent) == n)
ok("a number without country code is refused", contact(me, client=add(me, name=f"Local {run}", phone="0501234567"), via="sms", body="x")[0] == 400)
x = approve(contact(me, client=lead, via="call", ring="+971500000001")[1]["action"]); q = urllib.parse.parse_qs(sent[-1][1])
ok("a call rings the owner first, then the client", x["status"] == "succeeded" and q["To"] == ["+971500000001"] and phone in q["Twiml"][0], sent[-1])
x = approve(contact(me, client=lead, via="crm")[1]["action"])
ok("CRM update", x["status"] == "succeeded" and sent[-1][0].startswith("/hs/crm/v3") and f"c{run}@example.com" in sent[-1][1], x)

ok("WhatsApp cannot start a chat outside 24 hours", contact(me, client=lead, via="whatsapp", body="x")[0] == 409)
ok("a WhatsApp webhook with a wrong signature is refused", wa({"messages": []}, "wrong")[0] == 401)
n = len(sent); wa_in(1, "Hi, can we meet?"); wa_in(1, "Hi, can we meet?")
got = [m for m in msgs() if m["direction"] == "in" and m["leadId"] == lead]
ok("a WhatsApp reply is stored once under the client", len(got) == 1 and got[0]["body"] == "Hi, can we meet?", got)
ok("Helm does not answer by itself", len(sent) == n)
ok("other accounts do not see it", not [m for m in msgs(other) if "can we meet" in m["body"]])
ok("the owner is notified", any(run in x["title"] and x["body"] == "Hi, can we meet?" for x in me("GET", "/v1/notifications")[1]["notifications"]))
w = approve(contact(me, client=phone, via="whatsapp", body="Yes, Monday")[1]["action"])
ok("WhatsApp reply inside 24 hours", w["status"] == "succeeded" and json.loads(sent[-1][1])["text"]["body"] == "Yes, Monday", w)
wa({"statuses": [{"id": "wamid." + run, "status": "failed", "errors": [{"title": "Undeliverable"}]}]})
ok("a late WhatsApp failure is shown", me("GET", f"/v1/actions/{w['id']}")[1]["action"]["status"] == "failed")
wa_in(2, "Do you have a price list?", "4477" + run[-8:])
ok("an unknown sender becomes a new client", any(l["name"] == f"New {run}" and l["source"] == "whatsapp" for l in me("GET", "/v1/re/leads")[1]["leads"]))
held = contact(me, client=lead, via="sms", body="Later")[1]["action"]
def sms(body, sid, token=b"tt"):
    f = {"From": phone, "Body": body, "MessageSid": sid + run}; url = "https://helm.test/v1/channels/webhooks/sms"
    sig = base64.b64encode(hmac.new(token, (url + "".join(k + f[k] for k in sorted(f))).encode(), hashlib.sha1).digest()).decode()
    return anon("POST", "/v1/channels/webhooks/sms", raw=urllib.parse.urlencode(f).encode(), headers={"Content-Type": "application/x-www-form-urlencoded", "X-Twilio-Signature": sig})
ok("an SMS webhook with a wrong signature is refused", sms("x", "S0", b"no")[0] == 401)
ok("SMS webhook accepted", sms("STOP", "S1")[0] == 200); n = len(sent)
ok("STOP blocks new messages and ones already waiting", contact(me, client=lead, via="sms", body="x")[0] == 409 and approve(held)["status"] == "failed" and len(sent) == n)
sms("START", "S2"); ok("START allows messages again", contact(me, client=lead, via="sms", body="x")[0] == 201)

url = me("GET", f"/v1/channels/telegram-link/{lead}")[1]["url"]; chat = int(run); uid = int(run)
say = lambda i, text: updates.append({"update_id": uid + i, "message": {"chat": {"id": chat, "type": "private"}, "from": {"first_name": "Tg"}, "text": text}})
say(1, "/start " + url.split("start=")[1]); say(2, "Hello from Telegram \x00")
for _ in range(20):
    time.sleep(1)
    if any(m["channel"] == "telegram" and m["leadId"] == lead and "Hello" in m["body"] for m in msgs()): break
else: ok("Telegram message arrives under the linked client", False, msgs()[:3])
x = approve(contact(me, client=lead, via="telegram", body="Hi there")[1]["action"])
ok("Telegram link and approved reply", x["status"] == "succeeded" and json.loads(sent[-1][1]) == {"chat_id": str(chat), "text": "Hi there"}, x)
st, b = me("POST", "/v1/agent/tools/contact_client/execute", {"input": {"client": lead, "via": "sms", "body": "From the assistant"}}); n = len(sent)
ok("the assistant can only prepare a message", st in (200, 201) and "awaiting_review" in json.dumps(b) and len(sent) == n, f"{st} {b}")
sys.exit(1 if bad else 0)
