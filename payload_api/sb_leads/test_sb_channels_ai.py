# Client replies, voice notes, WhatsApp template, delivery receipts, AI phone call, email replies, against a fake provider (nothing real is contacted).
# API and worker need: $(python payload_api/small_business/test_channels.py --env) STT_API_KEY=stt STT_BASE_URL=http://127.0.0.1:9998/stt
# Run after test_channels.py, not at the same time (same port): DATABASE_URL=... python payload_api/sb_leads/test_sb_channels_ai.py --base-url=http://localhost:8788
import base64, hashlib, hmac, http.server, json, re, threading, time, urllib.error, urllib.parse, urllib.request as ur
from sbclient import BASE, client, done, ok, RUN, sql
sent, said = [], {"text": "How much is bookkeeping?"}
class Fake(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self, body, kind="application/json"): b = body if isinstance(body, bytes) else json.dumps(body).encode(); self.send_response(200); self.send_header("Content-Type", kind); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self): self.reply(b"OggS-audio", "audio/ogg") if self.path == "/file" else self.reply({"url": "http://127.0.0.1:9998/file"} if self.path.startswith("/wa/") else {"ok": True, "result": []})
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"])).decode(errors="replace")
        if self.path.startswith("/stt"): return self.reply(said)
        if self.path.startswith("/tg"): return self.reply({"ok": True})  # the worker connecting its bot, not a message
        sent.append((self.path, raw)); self.reply({"messages": [{"id": f"wamid.{RUN}.{len(sent)}"}]} if self.path.startswith("/wa") else {"sid": f"CA{RUN}{len(sent)}"})
threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 9998), Fake).serve_forever, daemon=True).start()
me = client("owner", email="channels-owner@example.com")
me("PATCH", "/v1/sb/settings", {"sendStartHour": 0, "sendEndHour": 24, "workDays": [0, 1, 2, 3, 4, 5, 6], "maxDraftsPer24h": 10, "whatsappTemplate": None, "paused": False, "automationRules": []})
if not any(s["name"] == "Bookkeeping" for s in me("GET", "/v1/sb/services")[1]["services"]): me("POST", "/v1/sb/services", {"name": "Bookkeeping", "price": 450})
def post(path, raw, headers):
    try: r = ur.build_opener(ur.ProxyHandler({})).open(ur.Request(BASE + path, data=raw, headers=headers), timeout=60)
    except urllib.error.HTTPError as e: r = e
    return r.status, r.read().decode()
def wa(value): raw = json.dumps({"entry": [{"changes": [{"value": value}]}]}).encode(); return post("/v1/channels/webhooks/whatsapp", raw, {"Content-Type": "application/json", "X-Hub-Signature-256": "sha256=" + hmac.new(b"ws", raw, hashlib.sha256).hexdigest()})
def wa_in(i, frm, **m): return wa({"contacts": [{"wa_id": frm, "profile": {"name": f"Chat {frm}"}}], "messages": [{"id": f"{RUN}-{i}", "from": frm, **m}]})
def twilio(path, p, sign=True):
    sig = base64.b64encode(hmac.new(b"tt", ("https://helm.test" + path + "".join(k + p[k] for k in sorted(p))).encode(), hashlib.sha1).digest()).decode()
    return post(path, urllib.parse.urlencode(p).encode(), {"Content-Type": "application/x-www-form-urlencoded", "X-Twilio-Signature": sig if sign else "no"})
leads = lambda: me("GET", "/v1/re/leads")[1]["leads"]
by_phone = lambda p: next((l for l in leads() if l["phone"].replace("+", "") == p), None)
cards = lambda lid, reply=True: [a for a in me.actions() if a["data"].get("leadId") == lid and bool(a["data"].get("reply")) == reply]
def until(f, secs=15, every=.4):
    for _ in range(int(secs / every)):
        r = f()
        if r: return r
        time.sleep(every)
approve = lambda a: me("POST", f"/v1/actions/{a['id']}/approve", {})[1]["action"]
N = lambda k: f"9715{RUN[-7:]}{k}"

# replies
p1 = N(1); wa_in(1, p1, type="text", text={"body": "Hi, how much is bookkeeping? What is the price?"}); l1 = until(lambda: by_phone(p1)); c = until(lambda: cards(l1["id"]))
ok("an enquiry gets a reply card with the owner's own price", c and c[0]["status"] == "awaiting_review" and "Bookkeeping" in c[0]["data"]["body"] and "450" in c[0]["data"]["body"], c); ok("nothing was sent", not sent)
wa_in(1, p1, type="text", text={"body": "Hi, how much is bookkeeping? What is the price?"}); wa_in(2, p1, type="text", text={"body": "Can we meet on Monday?"}); c = until(lambda: len(cards(l1["id"])) == 2 and cards(l1["id"]))
ok("a repeated webhook is ignored and a newer reply replaces the old draft", c and sorted(x["status"] for x in c) == ["awaiting_review", "cancelled"], c)
x = approve(next(a for a in c if a["status"] == "awaiting_review")); l = by_phone(p1); ok("the approved reply is sent once and the lead is updated", x["status"] == "succeeded" and len(sent) == 1 and l["contactState"] == "connected" and l["firstResponseAt"], (x, l))
mid = json.loads(sql(f"select detail from action_audits where action_id = '{x['id']}' and event = 'succeeded'")).get("providerMessageId") or f"wamid.{RUN}.1"
wa({"statuses": [{"id": mid, "status": "delivered"}, {"id": mid, "status": "delivered"}]}); ok("delivery receipt saved once", until(lambda: sql(f"select count(*) from action_audits where action_id = '{x['id']}' and event = 'provider.delivered'") == "1", 5))
wa_in(3, p1, type="text", text={"body": "This is a scam, I will call my lawyer"}); l = until(lambda: (lambda q: q if "personal answer" in q["nextAction"] else None)(by_phone(p1)))
ok("a complaint goes to a person, without a draft", l and l["cadence"]["aiPaused"] and len(cards(l["id"])) == 2, l)
wa_in(4, p1, type="text", text={"body": "How much?"}); time.sleep(2); ok("no drafts while a person has the lead", len(cards(l1["id"])) == 2)

# voice note
p2 = N(2); wa_in(5, p2, type="audio", audio={"id": "m1", "mime_type": "audio/ogg; codecs=opus"}); l2 = until(lambda: by_phone(p2)); c = until(lambda: l2 and cards(l2["id"])); ok("a voice note is written down and answered like text", c and "450" in c[0]["data"]["body"], (l2, c))
wa_in(6, p2, type="text", text={"body": "STOP"}); ok("STOP is recorded", until(lambda: by_phone(p2)["consent"] == "opted_out")); x = approve(next(a for a in cards(l2["id"]) if a["status"] == "awaiting_review")); ok("a card made before the STOP is no longer sent", x["status"] == "failed" and len(sent) == 1, x)

# template outside the 24-hour window
t1 = me("POST", "/v1/re/leads", {"name": "Tara Low", "phone": "+" + N(3)})[1]["lead"]["id"]; r = me.tool("lead_draft_message", leadId=t1, channel="whatsapp", body="Hello Tara"); ok("WhatsApp cannot start a chat without a template", r.get("blockedBy") == ["channel_ready"], r)
me("PATCH", "/v1/sb/settings", {"whatsappTemplate": {"name": "follow_up", "language": "en"}}); r = me.tool("lead_draft_message", _key=f"t{RUN}", leadId=t1, channel="whatsapp", body="Hello Tara"); x = approve(r["action"]); w = json.loads(sent[-1][1])
ok("the approved template is used, and the card says so", x["status"] == "succeeded" and "template" in r["preview"] and w["template"]["name"] == "follow_up" and w["template"]["components"][0]["parameters"][0]["text"] == "Tara", (r, w)); me("PATCH", "/v1/sb/settings", {"whatsappTemplate": None})

# AI call
def new_call(k, **lead):
    lid = me("POST", "/v1/re/leads", {"name": f"Cal {k} Moss", "phone": "+" + N(k), **lead})[1]["lead"]["id"]; r = me.tool("lead_ai_call", leadId=lid, transferTo="+971500000009"); return lid, r["action"]["id"], r
def turn(aid, n, text=None, asked=""): return twilio(f"/v1/channels/webhooks/voice/ai?call={aid}&turn={n}&asked={asked}", {"CallSid": "CA1", **({"SpeechResult": text} if text else {})})
get = lambda i: next(l for l in leads() if l["id"] == i)
c1, aid, r = new_call(4); n = len(sent); ok("an AI call waits for approval", r["status"] == "awaiting_review" and "says it is an AI" in next(a for a in me.actions() if a["id"] == aid)["data"]["body"], r)
ok("no talking on a call nobody approved", "cannot continue" in turn(aid, 0)[1]); x = approve({"id": aid}); q = urllib.parse.parse_qs(sent[-1][1]); ok("after approval Twilio rings the client once", x["status"] == "succeeded" and len(sent) == n + 1 and q["To"] == ["+" + N(4)] and aid in q["Url"][0], (x, q))
ok("an unsigned request is refused", twilio(f"/v1/channels/webhooks/voice/ai?call={aid}&turn=0", {}, False)[0] == 401)
b = turn(aid, 0)[1]; ok("it says it is an AI and asks the first question", "AI assistant" in b and "What can we help you with?" in b, b); nxt = re.search(r'action="([^"]+)"', b).group(1).replace("&#38;", "&"); ok("the next address carries what was asked", "asked=service" in nxt, nxt)
b = turn(aid, 1, "I need bookkeeping & tax help", "service")[1]; ok("the answer is saved and the budget is next", "budget" in b and get(c1)["interest"].startswith("I need bookkeeping"), b)
b = turn(aid, 2, "around 900 dollars", "service,budget")[1]; ok("then the timing", "start" in b, b); b = turn(aid, 3, "this month", "service,budget,timeline")[1]; ok("it thanks and hangs up", "Hangup" in b, b)
l = get(c1); ok("the lead is scored from the call", l["score"] >= 60 and l["qualification"]["budget"] == 900 and "AI call done" in l["nextAction"], l)
c2, aid, _ = new_call(5); approve({"id": aid}); b = turn(aid, 1, "I want to talk to a person", "service")[1]; ok("asking for a person transfers the call", "<Number>+971500000009" in b and get(c2)["cadence"]["aiPaused"], b)
c3, aid, _ = new_call(6); approve({"id": aid}); turn(aid, 1, "stop calling me", "service"); ok("'stop calling' is an opt-out", get(c3)["consent"] == "opted_out")
c4, aid, _ = new_call(7); approve({"id": aid}); [twilio(f"/v1/channels/webhooks/voice/status?call={aid}", {"CallStatus": "no-answer"}) for _ in range(2)]; tl = me("GET", f"/v1/re/leads/{c4}/timeline")[1]["events"]; ok("an unanswered call is noted once", len([e for e in tl if "not answered" in e["title"]]) == 1 and "not answered" in get(c4)["nextAction"], tl)

# email replies are picked up by the worker once a minute
e1 = me("POST", "/v1/re/leads", {"name": "Eve Mail", "email": f"eve{RUN}@example.com"})[1]["lead"]["id"]; e2 = me("POST", "/v1/re/leads", {"name": "Sam Stop", "email": f"sam{RUN}@example.com"})[1]["lead"]["id"]; time.sleep(.1)
for i, (who, text) in enumerate([("eve", "How much is bookkeeping?\n\nOn Monday Helm wrote:\n> STOP"), ("sam", "STOP\n\nOn Monday Helm wrote:")]): sql(f"insert into mail_messages (id, user_id, from_email, from_name, subject, body_text, label, received_at) values ('e{i}{RUN}', '{me.id}', '{who}{RUN}@example.com', 'x', 'Re', '{text}', 'inbox', now())")
c = until(lambda: cards(e1), 75, 2); ok("an email reply gets a draft; quoted text is ignored", c and c[0]["kind"] == "email.send" and c[0]["data"]["subject"].startswith("Re:") and get(e1)["consent"] != "opted_out", c); ok("STOP by email is an opt-out", until(lambda: get(e2)["consent"] == "opted_out", 5))
done()
