# RE-M23 smoke: lead voice notes (Telegram voice + WhatsApp audio) -> speech-to-text -> handled like a typed reply.
# Mocks (nothing leaves the machine): Telegram Bot API :8798, WhatsApp Graph API :8799, STT :8795 (openai-compatible /v1/audio/transcriptions).
# Needs --base-url (no STT) and --wa-url started with the mock env (see restart-test: STT_API_KEY=stt-test STT_BASE_URL=http://127.0.0.1:8795/v1).
import json, sys, datetime, threading, hmac, hashlib, http.cookiejar, urllib.request as ur, urllib.error, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer

BASE, WA = "http://localhost:8787", "http://localhost:8788"
for x in sys.argv[1:]:
    if x.startswith("--base-url="): BASE = x.split("=", 1)[1].rstrip("/")
    if x.startswith("--wa-url="): WA = x.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))

TG_SENT, WA_SENT, STT_CALLS = [], [], []
TRANSCRIPTS = {b"AUDIO-PRICE": "What's the price of the Marina one?", b"AUDIO-STOP": "stop", b"AUDIO-VIEW": "Can I see it on Saturday?"}
class Base(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self, code, obj, raw=None, ctype="application/json"):
        raw = raw if raw is not None else json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)
class Tg(Base):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); TG_SENT.append(body)
        self.reply(200, {"ok": True, "result": {"message_id": len(TG_SENT)}})
    def do_GET(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        if "/getFile" in self.path: return self.reply(200, {"ok": True, "result": {"file_path": f"voice/{q['file_id'][0]}.oga"}})
        if "/file/bot" in self.path: return self.reply(200, None, self.path.rsplit("/", 1)[1].split(".")[0].encode(), "audio/ogg")
        self.reply(404, {"ok": False})
class Wa(Base):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); WA_SENT.append(body)
        self.reply(200, {"messages": [{"id": f"wamid.v{len(WA_SENT)}"}]})
    def do_GET(self):
        if self.headers.get("Authorization") != "Bearer test-token": return self.reply(401, {"error": "no token"})
        if self.path.startswith("/media/"): return self.reply(200, None, self.path.split("/")[-1].encode(), "audio/ogg")
        self.reply(200, {"url": f"http://127.0.0.1:8799/media{self.path}", "mime_type": "audio/ogg"})
class Stt(Base):
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"])); STT_CALLS.append({"auth": self.headers.get("Authorization"), "raw": raw})
        key = next((k for k in TRANSCRIPTS if k in raw), None)
        if not key or b"whisper-1" not in raw: return self.reply(500, {"error": {"message": "cannot decode audio"}})
        self.reply(200, {"text": TRANSCRIPTS[key]})
for port, h in ((8798, Tg), (8799, Wa), (8795, Stt)):
    srv = HTTPServer(("127.0.0.1", port), h); threading.Thread(target=srv.serve_forever, daemon=True).start()

def at(base):
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None, headers=None, raw=None):
        data = raw if raw is not None else (None if body is None else json.dumps(body).encode())
        r = ur.Request(base + path, data=data, headers={"Content-Type": "application/json", **(headers or {})}, method=method)
        try: resp = opener.open(r, timeout=90); b = resp.read(); return resp.status, (json.loads(b) if b else None)
        except urllib.error.HTTPError as e:
            b = e.read()
            try: return e.code, json.loads(b) if b else None
            except Exception: return e.code, None
    return req
def tool(c, name, inp):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (b or {}).get("output") or b or {}
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f"); n = int(ts[-9:])
a, u = at(WA), at(BASE)
a("POST", "/v1/auth/dev-session", {"email": f"vn-a+{ts}@helm.local", "name": "Vera Broker"}); u("POST", "/v1/auth/dev-session", {"email": f"vn-u+{ts}@helm.local", "name": "Uma Broker"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})
a("POST", "/v1/re/properties", {"title": f"Marina Gate 2BR {ts}", "area": "Dubai Marina", "priceAed": 2400000, "beds": 2, "kind": "apartment", "status": "available"})
def lead(i): return next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == i)
uid = [n * 10]
def tg(chat, **m):
    uid[0] += 1; return a("POST", "/v1/re/webhooks/telegram", {"update_id": uid[0], "message": {"message_id": uid[0], "date": 0, "chat": {"id": chat, "type": "private"}, "from": {"id": chat, "first_name": "Lina"}, **m}}, {"X-Telegram-Bot-Api-Secret-Token": "tg-secret"})
to = lambda chat: [x for x in TG_SENT if x.get("chat_id") == str(chat)]

# 1) Status is honest per API: STT configured only on the mock-backed API.
ok("settings: voice notes configured where STT key is set", (a("GET", "/v1/re/settings")[1]["channels"].get("voiceNotes") == "configured") and (u("GET", "/v1/re/settings")[1]["channels"].get("voiceNotes") == "not_configured"))

# 2) Linked Telegram lead sends a voice note -> transcript drives the normal AI reply.
s, b = a("POST", "/v1/re/leads", {"name": "Lina Voice", "email": f"lina{ts}@example.com", "interest": "2BR Dubai Marina"}); L = b["lead"]
link = tool(a, "lead_telegram_link", {"leadId": L["id"]})[1]["url"]; chat = 7200000000 + n % 10**6
tg(chat, text="/start " + link.split("start=", 1)[1])
s, b = tg(chat, voice={"file_id": "AUDIO-PRICE", "file_size": 2000, "mime_type": "audio/ogg", "duration": 3}); r = (b or {}).get("results", [{}])[0]
last = to(chat)[-1]["text"] if to(chat) else ""
ok("voice note transcribed and answered like a typed question", r.get("outcome") == "replied" and r.get("intent") == "info" and "Marina Gate 2BR" in last and "AED 2,400,000" in last, f"{r} · {last[:120]!r}")
ok("STT got the real audio bytes, model and key", STT_CALLS and STT_CALLS[-1]["auth"] == "Bearer stt-test" and b"AUDIO-PRICE" in STT_CALLS[-1]["raw"] and b"whisper-1" in STT_CALLS[-1]["raw"])
th = a("POST", "/v1/threads", {"name": "voice"})[1]
s, chatr = a("POST", "/v1/chat/runs", {"threadId": (th.get("thread") or th).get("id"), "prompt": "show audit trail for Lina Voice"})
txt = json.dumps(chatr or {})
ok("audit trail shows the voice note with its transcript", "voice note on telegram" in txt and "Transcript: What's the price of the Marina one?" in txt, txt[:200])

# 3) Telegram retries the same update: no second transcription, no second reply.
calls, sent = len(STT_CALLS), len(to(chat)); uid[0] -= 1
s, b = tg(chat, voice={"file_id": "AUDIO-PRICE", "file_size": 2000})
ok("replayed voice update is a duplicate (no STT call, no reply)", (b or {}).get("results", [{}])[0].get("outcome") == "duplicate" and len(STT_CALLS) == calls and len(to(chat)) == sent, json.dumps(b))

# 4) STT cannot decode -> never guess: lead asked to type, a person flagged.
s, b = tg(chat, voice={"file_id": "GARBLED", "file_size": 2000}); r = (b or {}).get("results", [{}])[0]; l = lead(L["id"])
ok("untranscribable audio -> lead asked to type, person flagged", r.get("outcome") == "voice_untranscribed" and "type your message" in to(chat)[-1]["text"] and "voice note" in l["nextAction"].lower(), f"{r} · {l['nextAction']}")

# 5) Over-size audio is not downloaded or sent to STT.
calls = len(STT_CALLS); s, b = tg(chat, voice={"file_id": "AUDIO-VIEW", "file_size": 50 * 1024 * 1024}); r = (b or {}).get("results", [{}])[0]
ok("over-size voice note: no STT call, lead asked to type", r.get("outcome") == "voice_untranscribed" and len(STT_CALLS) == calls, json.dumps(r))

# 6) Unknown chat: nothing downloaded or transcribed, guided to the agent's link.
calls = len(STT_CALLS); stranger = chat + 1; s, b = tg(stranger, voice={"file_id": "AUDIO-PRICE", "file_size": 2000})
ok("stranger's voice note: no STT spend, told to open the agent's link", (b or {}).get("results", [{}])[0].get("outcome") == "unknown_chat" and len(STT_CALLS) == calls and "open the Telegram link" in (to(stranger)[-1]["text"] if to(stranger) else ""))

# 7) A spoken STOP opts out like a typed one.
s, b = tg(chat, voice={"file_id": "AUDIO-STOP", "file_size": 900}); l = lead(L["id"])
ok("spoken 'stop' opts the lead out", (b or {}).get("results", [{}])[0].get("outcome") == "opted_out" and l["consent"] == "opted_out", l["consent"])

# 8) WhatsApp audio: media id -> URL -> bytes with the token -> transcript -> viewing reply on WhatsApp.
phone = f"9715{n % 10**8:08d}"
s, b = a("POST", "/v1/re/leads", {"name": "Omar Audio", "phone": "+" + phone, "interest": "2BR Dubai Marina"}); W = b["lead"]
body = {"entry": [{"changes": [{"value": {"messages": [{"from": phone, "id": f"wamid.in{ts}", "type": "audio", "audio": {"id": "AUDIO-VIEW", "mime_type": "audio/ogg; codecs=opus"}}]}}]}]}
raw = json.dumps(body).encode(); sig = "sha256=" + hmac.new(b"test-secret", raw, hashlib.sha256).hexdigest()
s, b = a("POST", "/v1/re/webhooks/whatsapp", raw=raw, headers={"X-Hub-Signature-256": sig}); r = ((b or {}).get("results") or [{}])[0]
wa_last = WA_SENT[-1] if WA_SENT else {}
ok("WhatsApp voice note transcribed -> viewing reply on WhatsApp", r.get("outcome") == "replied" and r.get("intent") == "viewing" and wa_last.get("to") == phone and "viewing" in json.dumps(wa_last), f"{r} · {json.dumps(wa_last)[:160]}")

print(f"SUMMARY  {sum(results)}/{len(results)} PASS")
