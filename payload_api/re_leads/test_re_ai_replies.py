# RE-M25 smoke: model-written lead replies with a fact guard. Mock LLM :8794 (openai-compatible), mock Telegram :8798; nothing leaves the machine.
# Needs --wa-url started with LLM_API_KEY=llm-test LLM_BASE_URL=http://127.0.0.1:8794/v1 LLM_MODEL=mock-model AI_MAX_RETRIES=0 (see restart-test).
import json, sys, datetime, threading, http.cookiejar, urllib.request as ur, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

WA = "http://localhost:8788"
for x in sys.argv[1:]:
    if x.startswith("--wa-url="): WA = x.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
TG_SENT, LLM_REQS = [], []
MODE = ["good"]
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f"); n = int(ts[-9:]); TITLE = f"Marina Gate 2BR {ts}"
REPLIES = {
    "good": f"Hi Lina! 🏡 **{TITLE}** in Dubai Marina is AED 2,400,000. Shall I book you a viewing?",
    "bad_price": f"Hi Lina! **{TITLE}** is yours for AED 1,950,000 this week only.",
    "link": "Hi Lina! See everything at https://example.com/listings",
    "other": "Thanks Lina! 🙌 What area and budget do you have in mind?",
}
class Base(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self, code, obj):
        raw = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)
class Tg(Base):
    def do_POST(self):
        TG_SENT.append(json.loads(self.rfile.read(int(self.headers["Content-Length"])))); self.reply(200, {"ok": True, "result": {"message_id": len(TG_SENT)}})
class Llm(Base):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); LLM_REQS.append(body)
        if MODE[0] == "error": return self.reply(500, {"error": {"message": "upstream down"}})
        self.reply(200, {"id": "x", "object": "chat.completion", "model": body.get("model"), "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": REPLIES[MODE[0]]}}], "usage": {"prompt_tokens": 50, "completion_tokens": 20, "total_tokens": 70}})
for port, h in ((8798, Tg), (8794, Llm)):
    srv = HTTPServer(("127.0.0.1", port), h); threading.Thread(target=srv.serve_forever, daemon=True).start()

opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def a(method, path, body=None, headers=None):
    r = ur.Request(WA + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **(headers or {})}, method=method)
    try: resp = opener.open(r, timeout=90); b = resp.read(); return resp.status, (json.loads(b) if b else None)
    except urllib.error.HTTPError as e: return e.code, None
a("POST", "/v1/auth/dev-session", {"email": f"air+{ts}@helm.local", "name": "Aria Broker"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})
a("POST", "/v1/re/properties", {"title": TITLE, "area": "Dubai Marina", "priceAed": 2400000, "beds": 2, "kind": "apartment", "status": "available"})
L = a("POST", "/v1/re/leads", {"name": "Lina Model", "email": f"lm{ts}@example.com", "interest": "2BR Dubai Marina", "budget": "AED 2.5M"})[1]["lead"]
link = a("POST", "/v1/agent/tools/lead_telegram_link/execute", {"input": {"leadId": L["id"]}})[1]["output"]["url"]; chat = 7300000000 + n % 10**6
uid = [n * 10]
def say(text):
    uid[0] += 1
    s, b = a("POST", "/v1/re/webhooks/telegram", {"update_id": uid[0], "message": {"message_id": uid[0], "date": 0, "chat": {"id": chat, "type": "private"}, "from": {"id": chat, "first_name": "Lina"}, "text": text}}, {"X-Telegram-Bot-Api-Secret-Token": "tg-secret"})
    return ((b or {}).get("results") or [{}])[0], (TG_SENT[-1]["text"] if TG_SENT else "")
say("/start " + link.split("start=", 1)[1])

ok("settings report AI-written replies configured", a("GET", "/v1/re/settings")[1]["channels"].get("aiReplies") == "configured")
reqs = len(LLM_REQS); r, last = say("How much is the Marina one?")
req = LLM_REQS[-1] if len(LLM_REQS) > reqs else {}
user = json.loads(req["messages"][1]["content"]) if req else {}
ok("info reply is model-written and keeps the real price", r.get("intent") == "info" and "<b>" + TITLE + "</b>" in last and "AED 2,400,000" in last and "Shall I book" in last, last[:160])
ok("model gets only our stock + lead facts (no contact details)", req.get("model") == "mock-model" and user.get("properties") and user["properties"][0]["price"] == "AED 2,400,000" and "email" not in json.dumps(user.get("lead")) and "lm" + ts not in json.dumps(user), json.dumps(user)[:200])
ok("AI disclosure still appended to model text", "Sent by Helm, an AI assistant" in last)

MODE[0] = "bad_price"; r, last = say("Any discount on the Marina flat price?")
ok("invented price is rejected -> template with the real price", "1,950,000" not in last and "AED 2,400,000" in last and "Homes that match" in last, last[:160])
MODE[0] = "link"; r, last = say("Send me the price list")
ok("links from the model are rejected -> template", "example.com" not in last and "Homes that match" in last, last[:120])
MODE[0] = "error"; r, last = say("price please")
ok("provider error -> template, reply still sent", r.get("reply") == "sent" and "Homes that match" in last, json.dumps(r))
MODE[0] = "other"; r, last = say("Good morning")
ok("general message answered in model words", r.get("intent") == "other" and "What area and budget" in last, last[:120])
reqs = len(LLM_REQS); r, last = say("I want to complain, this is a scam")
ok("escalation never calls the model and sends nothing", r.get("intent") == "escalate" and len(LLM_REQS) == reqs and r.get("reply") is None, json.dumps(r))
print(f"SUMMARY  {sum(results)}/{len(results)} PASS")
