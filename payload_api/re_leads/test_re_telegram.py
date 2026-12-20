# RE-M21 smoke: Telegram Bot API channel against a local mock Bot API on :8798 (nothing reaches Telegram).
# Needs --base-url (Telegram NOT configured) and --tg-url started with TELEGRAM_BOT_TOKEN=123456:test-token TELEGRAM_BOT_USERNAME=HelmTestBot
# TELEGRAM_WEBHOOK_SECRET=tg-secret TELEGRAM_API_BASE=http://127.0.0.1:8798 (the WhatsApp test API on :8788 is started with these too).
import json, os, subprocess, sys, datetime, threading, http.cookiejar, urllib.request as ur, urllib.error, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer

BASE, TG = "http://localhost:8787", "http://localhost:8788"
for x in sys.argv[1:]:
    if x.startswith("--base-url="): BASE = x.split("=", 1)[1].rstrip("/")
    if x.startswith("--tg-url=") or x.startswith("--wa-url="): TG = x.split("=", 1)[1].rstrip("/")
TOKEN = "123456:test-token"; API_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "apps", "api")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
SENT, UPDATES = [], []
class Mock(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self, code, obj):
        raw = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(raw)
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        SENT.append({"path": self.path, "body": body})
        if str(body.get("chat_id", "")).endswith("403"): return self.reply(403, {"ok": False, "error_code": 403, "description": "Forbidden: bot was blocked by the user"})
        self.reply(200, {"ok": True, "result": {"message_id": len(SENT), "chat": {"id": body.get("chat_id")}}})
    def do_GET(self):
        if "/getUpdates" in self.path:
            off = int(urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("offset", ["0"])[0])
            return self.reply(200, {"ok": True, "result": [u for u in UPDATES if u["update_id"] >= off]})
        self.reply(404, {"ok": False})
srv = HTTPServer(("127.0.0.1", 8798), Mock); threading.Thread(target=srv.serve_forever, daemon=True).start()

def at(base):
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None, headers=None):
        r = ur.Request(base + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **(headers or {})}, method=method)
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
def tool(c, name, inp):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (b or {}).get("output") or b or {}
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f"); n = int(ts[-9:])
a, u = at(TG), at(BASE)
me = a("POST", "/v1/auth/dev-session", {"email": f"tg-a+{ts}@helm.local", "name": "Tara Broker"})[1]["user"]
u("POST", "/v1/auth/dev-session", {"email": f"tg-u+{ts}@helm.local", "name": "Uma Broker"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})
hook = lambda upd, secret="tg-secret": a("POST", "/v1/re/webhooks/telegram", upd, {"X-Telegram-Bot-Api-Secret-Token": secret} if secret else {})
uid = [n * 10]
def msg(chat, text, first="Lead", last=None):
    uid[0] += 1; return {"update_id": uid[0], "message": {"message_id": uid[0], "date": 0, "chat": {"id": chat, "type": "private"}, "from": {"id": chat, "first_name": first, **({"last_name": last} if last else {})}, "text": text}}
def lead(i): return next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == i)
def to(chat): return [s for s in SENT if s["body"].get("chat_id") == str(chat)]

# 1) Not configured: honest status, no link, no send.
s, b = u("GET", "/v1/re/settings"); ch = (b or {}).get("channels") or {}
ok("unconfigured: Telegram shows not connected", ch.get("telegram") == "not_configured" and ch.get("inboundTelegram") == "not_configured" and b.get("telegramLink") is None, json.dumps({k: ch.get(k) for k in ("telegram", "inboundTelegram")}))
s, r = tool(u, "lead_telegram_link", {}); ok("unconfigured: no opt-in link is invented", r.get("status") == "not_configured" and r.get("url") is None, r.get("note"))
s, b = u("POST", "/v1/re/leads", {"name": "Una Unlinked", "phone": f"+9715{n % 10**8:08d}"}); s, r = tool(u, "lead_send_message", {"leadId": b["lead"]["id"], "channel": "telegram", "body": "hello"})
ok("unconfigured: Telegram send is blocked/not sent", r.get("status") in ("blocked", "not_configured"), r.get("status"))

# 2) Configured: status + public link.
s, b = a("GET", "/v1/re/settings"); ch = (b or {}).get("channels") or {}
ok("configured: Telegram send + webhook replies connected", ch.get("telegram") == "configured" and ch.get("inboundTelegram") == "webhook", json.dumps({k: ch.get(k) for k in ("telegram", "inboundTelegram")}))
ok("public owner link is a signed t.me deep link", str(b.get("telegramLink", "")).startswith(f"https://t.me/HelmTestBot?start=o{me['id']}_"), b.get("telegramLink"))

# 3) Webhook trust boundary.
ok("webhook rejects a missing secret", hook(msg(1, "hi"), None)[0] == 401)
ok("webhook rejects a wrong secret", hook(msg(1, "hi"), "nope")[0] == 401)

# 4) Opt-in link for an existing lead; sending before opt-in is blocked.
L = a("POST", "/v1/re/leads", {"name": "Tariq Telegram", "email": f"tariq+{ts}@example.com", "interest": "2BR Dubai Marina", "budget": "AED 2.5M"})[1]["lead"]
s, r = tool(a, "lead_telegram_link", {"leadId": L["id"]}); url = r.get("url") or ""
ok("lead opt-in link", url.startswith(f"https://t.me/HelmTestBot?start=l{L['id']}_") and r.get("linked") is False, url)
s, r = tool(a, "lead_send_message", {"leadId": L["id"], "channel": "telegram", "body": "Hi there"})
ok("send before opt-in is blocked (not reachable)", r.get("status") == "blocked" and "reachable" in (r.get("blockedBy") or []), r.get("blockedBy"))
payload = url.split("start=", 1)[1]; chat = 7000000000 + n % 10**8

# 5) Forged link is refused.
s, b = hook(msg(chat + 1, "/start " + payload[:-1] + ("0" if payload[-1] != "0" else "1")))
ok("forged /start link is refused", s == 200 and b["results"][0]["outcome"] == "invalid_link" and "not valid" in (to(chat + 1)[-1]["body"]["text"] if to(chat + 1) else ""), json.dumps(b)[:120])

# 6) /start links the chat, opts in, and the bot welcomes with the AI disclosure.
before = len(SENT); s, b = hook(msg(chat, "/start " + payload, "Tariq")); r0 = (b or {}).get("results", [{}])[0]
lt = lead(L["id"]); w = to(chat)
ok("/start links the lead", s == 200 and r0.get("outcome") == "linked" and lt.get("telegramLinked") is True and lt.get("consent") == "granted", json.dumps(r0))
ok("welcome message sent to the chat via Bot API", w and w[-1]["path"] == f"/bot{TOKEN}/sendMessage" and "Tariq" in w[-1]["body"]["text"] and "AI" in w[-1]["body"]["text"], (w[-1]["body"]["text"][:90] if w else None))
ok("raw chat id is not exposed in the lead API", str(chat) not in json.dumps(lt))
dup = dict(msg(chat, "/start " + payload)); dup["update_id"] = uid[0] - 1; dup["message"] = dict(dup["message"]); s, b = hook(dup)
ok("replayed update is not processed twice", b["results"][0]["outcome"] == "duplicate", json.dumps(b)[:80])

# 7) A reply is answered on Telegram by the conversational agent.
a("POST", "/v1/re/properties", {"title": f"Marina Gate 2BR {ts[-4:]}", "area": "Dubai Marina", "priceAed": 2400000, "beds": 2, "kind": "apartment", "status": "available"})
before = len(to(chat)); s, b = hook(msg(chat, "Can I view it this weekend?"))
r1 = b["results"][0]; lt = lead(L["id"])
ok("reply classified + answered on Telegram", r1.get("outcome") == "replied" and r1.get("intent") == "viewing" and r1.get("reply") == "sent" and len(to(chat)) == before + 1, json.dumps(r1)[:120])
ok("lead moved on (contacted, viewing next action)", lt["stage"] in ("contacted", "qualified") and "viewing" in lt["nextAction"].lower(), f'{lt["stage"]} · {lt["nextAction"]}')

# 8) Proactive send defaults to Telegram for a linked lead; audited as telegram.send.
s, r = tool(a, "lead_send_message", {"leadId": L["id"], "body": "New 2BR options just listed in the Marina."})
ok("proactive send goes out on Telegram (default channel)", r.get("status") == "sent" and r.get("channel") == "telegram" and (r.get("result") or "").startswith("Telegram accepted"), json.dumps({k: r.get(k) for k in ("status", "channel", "result")}))
ok("bot token never appears in results", TOKEN not in json.dumps(r))
s, r2 = tool(a, "lead_send_message", {"leadId": L["id"], "body": "New 2BR options just listed in the Marina."})
ok("same message is not sent twice", r2.get("duplicatePrevented") is True)

# 9) Chat command gives the link.
TH = a("POST", "/v1/threads", {"name": "tg"})[1]["thread"]["id"]
s, o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": "telegram link for Tariq Telegram"}); t = ((o or {}).get("message") or {}).get("text") or ""
ok("chat: 'telegram link for <lead>'", "https://t.me/HelmTestBot?start=l" in t, t[:90])

# 10) Public link creates a new lead (once).
own = b0 = None; s, st = a("GET", "/v1/re/settings"); opay = st["telegramLink"].split("start=", 1)[1]; nc = chat + 50
s, b = hook(msg(nc, "/start " + opay, "Noura", "Haddad")); r3 = b["results"][0]
nl = lead(r3["leadId"]) if r3.get("leadId") else {}
ok("public link creates a Telegram lead", r3.get("outcome") == "lead_created" and nl.get("name") == "Noura Haddad" and nl.get("source") == "telegram" and nl.get("telegramLinked"), json.dumps(r3))
ok("new lead gets the welcome + budget question", to(nc) and "budget" in to(nc)[-1]["body"]["text"].lower())
s, b = hook(msg(nc, "/start " + opay, "Noura", "Haddad"))
ok("pressing Start again does not duplicate the lead", b["results"][0].get("outcome") == "linked" and b["results"][0].get("leadId") == r3.get("leadId"))

# 11) Unknown chat gets guidance, no lead.
s, b = hook(msg(chat + 99, "hello?")); ok("unknown chat: guided to the agent's link", b["results"][0]["outcome"] == "unknown_chat" and "link" in to(chat + 99)[-1]["body"]["text"])

# 12) /stop opts out; nothing more is sent.
s, b = hook(msg(nc, "/stop")); s, r = tool(a, "lead_send_message", {"leadId": r3["leadId"], "body": "Still interested?"})
ok("/stop opts out and blocks later sends", b["results"][0]["outcome"] == "opted_out" and r.get("status") == "blocked" and "consent" in r.get("blockedBy", []), json.dumps(b)[:80])

# 13) Bot blocked by the user: failed, unlinked, no fallback.
bc = int(str(chat)[:-3] + "403"); L2 = a("POST", "/v1/re/leads", {"name": "Bilal Blocked", "email": f"bilal+{ts}@example.com"})[1]["lead"]
s, r = tool(a, "lead_telegram_link", {"leadId": L2["id"]}); hook(msg(bc, "/start " + r["url"].split("start=", 1)[1], "Bilal"))
s, r = tool(a, "lead_send_message", {"leadId": L2["id"], "channel": "telegram", "body": "Quick update for you"}); l2 = lead(L2["id"])
# the welcome itself is refused (403): Telegram send failed, chat unlinked at once, so the next send is blocked instead of retried elsewhere
ok("blocked bot: chat unlinked, person asked to act, no other channel used", l2["telegramLinked"] is False and "blocked" in l2["nextAction"].lower() and r.get("status") == "blocked" and "reachable" in r.get("blockedBy", []), f'{r.get("status")} · {l2["nextAction"]}')

# 14) Polling mode (no webhook): the worker's getUpdates loop handles replies, replays are deduped.
UPDATES.append(msg(chat, "What's the price of the Marina one?"))
env = {**os.environ, "TELEGRAM_BOT_TOKEN": TOKEN, "TELEGRAM_API_BASE": "http://127.0.0.1:8798", "TELEGRAM_WEBHOOK_SECRET": "", "COMPOSIO_API_KEY": ""}
code = "import('./src/lib/re-lead-tools.ts').then(async m=>{const a=await m.pollTelegram();await new Promise(r=>setTimeout(r,5100));const b=await m.pollTelegram();console.log(JSON.stringify([a.length,b.length]));process.exit(0)})"
before = len(to(chat)); p = subprocess.run(["pnpm", "exec", "tsx", "-e", code], cwd=API_DIR, env=env, capture_output=True, text=True, timeout=120)
got = (p.stdout.strip().splitlines() or [""])[-1]
ok("polling: update fetched and answered once", got == "[1,0]" and len(to(chat)) == before + 1 and "AED" in to(chat)[-1]["body"]["text"], f"{got} sent={len(to(chat)) - before} last={to(chat)[-1]['body']['text'][:120]!r}" if to(chat) else got or p.stderr[-200:])

print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); srv.shutdown()
