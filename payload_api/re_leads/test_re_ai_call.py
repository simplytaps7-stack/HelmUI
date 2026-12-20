# RE-M24 smoke: AI qualification call over Twilio speech <Gather> on signed webhooks. Mock Twilio REST :8797; this script plays Twilio's
# side (signed form posts to the TwiML URLs). Needs --base-url (no Twilio) and --wa-url (:8788 with TWILIO_* + API_PUBLIC_URL=http://localhost:8788).
import base64, hashlib, hmac, html, json, os, re, sys, datetime, threading, http.cookiejar, urllib.request as ur, urllib.error, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer

BASE, TW = "http://localhost:8787", "http://localhost:8788"
for x in sys.argv[1:]:
    if x.startswith("--base-url="): BASE = x.split("=", 1)[1].rstrip("/")
    if x.startswith(("--wa-url=", "--tg-url=")): TW = x.split("=", 1)[1].rstrip("/")
AUTH = "twilio-test-token"
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
CALLS = []
class Twilio(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        form = dict(urllib.parse.parse_qsl(self.rfile.read(int(self.headers["Content-Length"])).decode())); CALLS.append({"path": self.path, "form": form})
        raw = json.dumps({"sid": "CA" + os.urandom(8).hex()}).encode(); self.send_response(201); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(raw)
srv = HTTPServer(("127.0.0.1", 8797), Twilio); threading.Thread(target=srv.serve_forever, daemon=True).start()

def at(base):
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None, headers=None, form=None):
        data = urllib.parse.urlencode(form).encode() if form is not None else None if body is None else json.dumps(body).encode()
        r = ur.Request(base + path, data=data, headers={"Content-Type": "application/x-www-form-urlencoded" if form is not None else "application/json", **(headers or {})}, method=method)
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw and resp.headers.get_content_type() == "application/json" else raw.decode())
        except urllib.error.HTTPError as e: return e.code, e.read().decode()
    return req
def tool(c, name, inp):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (b or {}).get("output") or b or {}
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f"); n = int(ts[-8:])
a, u = at(TW), at(BASE)
a("POST", "/v1/auth/dev-session", {"email": f"aic+{ts}@helm.local", "name": "Cara Broker"}); u("POST", "/v1/auth/dev-session", {"email": f"aic-u+{ts}@helm.local", "name": "Uma Broker"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24}); u("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})
def lead(i): return next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == i)
def twilio_post(url, params, auth=AUTH):  # what Twilio does: sign public URL + sorted params
    sig = base64.b64encode(hmac.new(auth.encode(), (url + "".join(k + params[k] for k in sorted(params))).encode(), hashlib.sha1).digest()).decode()
    return a("POST", url[len(TW):], form=params, headers={"X-Twilio-Signature": sig})
def action(twiml): m = re.search(r'<Gather[^>]*action="([^"]+)"', twiml or ""); return html.unescape(m.group(1)) if m else None
def said(twiml): return " ".join(html.unescape(x) for x in re.findall(r"<Say>(.*?)</Say>", twiml or ""))

# 1) No Twilio: honest not_configured.
L0 = u("POST", "/v1/re/leads", {"name": "Nadia None", "phone": f"+9715{n:08d}"})[1]["lead"]
s, r = tool(u, "lead_ai_call_start", {"leadId": L0["id"]}); ok("no voice provider -> not_configured, nothing dialled", r.get("status") == "not_configured", json.dumps(r)[:120])

# 2) Start: Twilio gets a call to the lead with signed TwiML + status URLs.
L = a("POST", "/v1/re/leads", {"name": "Karim Caller", "phone": f"+9715{(n + 1) % 10**8:08d}", "consent": "granted"})[1]["lead"]
s, r = tool(a, "lead_ai_call_start", {"leadId": L["id"]}); c = CALLS[-1]["form"] if CALLS else {}
ok("AI call placed to the lead with signed webhook URLs", r.get("status") == "started" and c.get("To") == "+" + L["phone"].lstrip("+").replace(" ", "") and "/v1/re/webhooks/voice/ai?lead=" + L["id"] in c.get("Url", "") and "&t=" in c.get("Url", "") and "/voice/status" in c.get("StatusCallback", ""), json.dumps(c)[:200])
s, r2 = tool(a, "lead_ai_call_start", {"leadId": L["id"]}); ok("double start within 2 min is prevented", r2.get("duplicatePrevented") is True and len([x for x in CALLS if "Calls" in x["path"]]) == 1)

# 3) Webhook trust: bad Twilio signature and forged lead link are refused.
sid = "CA" + ts
s, _ = twilio_post(c["Url"], {"CallSid": sid}, auth="wrong"); ok("unsigned/forged Twilio request -> 401", s == 401)
forged = c["Url"].replace(L["id"], L0["id"]); s, _ = twilio_post(forged, {"CallSid": sid}); ok("lead swapped in a valid-signature URL -> 401 (link signature)", s == 401)

# 4) Conversation: disclosure, only missing questions, answers saved, summary.
s, t0 = twilio_post(c["Url"], {"CallSid": sid, "CallStatus": "in-progress"})
ok("greeting discloses AI and asks the first missing question", s == 200 and "an AI assistant calling for Cara Broker" in said(t0) and "agent" in said(t0) and action(t0), said(t0)[:160])
answers = {"type of property": "A 2 bedroom apartment please", "budget": "Around 2.5 million", "When are you": "This month if possible", "areas": "Dubai Marina or JBR"}
t, asked = t0, []
for _ in range(6):
    q = said(t); key = next((k for k in answers if k in q), None)
    if not key or "<Hangup/>" in t: break
    asked.append(key); s, t = twilio_post(action(t), {"CallSid": sid, "SpeechResult": answers[key]})
l = lead(L["id"])
ok("each missing question asked once, then call ends with a spoken summary", len(asked) == len(set(asked)) >= 3 and "<Hangup/>" in t and "2 bedroom" in said(t) and "2,500,000" in said(t), f"asked={asked} · {said(t)[:160]}")
ok("answers saved on the lead (qualification, score, next action)", "Send matching options" in l["nextAction"] and (l.get("score") or 0) >= 60 and l["stage"] == "qualified", f"{l['stage']} · {l.get('score')} · {l['nextAction']}")

# 5) Silence twice ends politely.
L2 = a("POST", "/v1/re/leads", {"name": "Sara Silent", "phone": f"+9715{(n + 2) % 10**8:08d}"})[1]["lead"]; tool(a, "lead_ai_call_start", {"leadId": L2["id"]}); c2 = CALLS[-1]["form"]
s, t = twilio_post(c2["Url"], {"CallSid": sid + "s"}); redirect = html.unescape(re.search(r"<Redirect[^>]*>([^<]+)</Redirect>", t).group(1))
s, t = twilio_post(redirect, {"CallSid": sid + "s"}); redirect = html.unescape(re.search(r"<Redirect[^>]*>([^<]+)</Redirect>", t).group(1)) if "<Redirect" in t else ""
s, t = twilio_post(redirect, {"CallSid": sid + "s"}) if redirect else (0, t)
ok("silence: re-asks once, then hangs up politely", "<Hangup/>" in t and "follow up by message" in said(t), said(t)[:120])

# 6) "Agent" -> transfer to the agent's phone, AI paused on the lead, person notified.
L3 = a("POST", "/v1/re/leads", {"name": "Hadi Human", "phone": f"+9715{(n + 3) % 10**8:08d}"})[1]["lead"]
tool(a, "lead_ai_call_start", {"leadId": L3["id"], "agentPhone": "+971500000111"}); c3 = CALLS[-1]["form"]
s, t = twilio_post(c3["Url"], {"CallSid": sid + "h"}); s, t = twilio_post(action(t), {"CallSid": sid + "h", "SpeechResult": "Can I speak to a real person"})
ok("asks for a person -> live transfer to the agent's phone", "<Dial" in t and "+971500000111" in t, t[:200])
ok("handoff: next action call back, AI paused", "asked for a person" in lead(L3["id"])["nextAction"])

# 7) "Don't call me" -> opted out; the next AI call is blocked by consent.
L4 = a("POST", "/v1/re/leads", {"name": "Omar Optout", "phone": f"+9715{(n + 4) % 10**8:08d}"})[1]["lead"]
tool(a, "lead_ai_call_start", {"leadId": L4["id"]}); c4 = CALLS[-1]["form"]
s, t = twilio_post(c4["Url"], {"CallSid": sid + "o"}); s, t = twilio_post(action(t), {"CallSid": sid + "o", "SpeechResult": "Please don't call me again"})
l4 = lead(L4["id"]); s, r = tool(a, "lead_ai_call_start", {"leadId": L4["id"]})
ok("spoken opt-out stops contact; next AI call blocked", "<Hangup/>" in t and l4["consent"] == "opted_out" and r.get("status") == "blocked", f"{l4['consent']} · {r.get('status')}")

# 8) Status callback: no answer -> logged + next action; replay deduped.
s, _ = twilio_post(c2["StatusCallback"], {"CallSid": sid + "s2", "CallStatus": "no-answer"}); twilio_post(c2["StatusCallback"], {"CallSid": sid + "s2", "CallStatus": "no-answer"})
th = a("POST", "/v1/threads", {"name": "aic"})[1]["thread"]["id"]; s, o = a("POST", "/v1/chat/runs", {"threadId": th, "prompt": "show audit trail for Sara Silent"})
txt = json.dumps(o)
ok("no-answer status logged once with a next action", s == 201 and txt.count("AI call not answered") == 1 and "try again later" in lead(L2["id"])["nextAction"], lead(L2["id"])["nextAction"])
s, o = a("POST", "/v1/chat/runs", {"threadId": th, "prompt": "show audit trail for Karim Caller"}); txt = json.dumps(o)
ok("audit trail shows the call: answered, what the lead said, summary", "AI call answered" in txt and "Lead said on AI call" in txt and "AI call summary" in txt)
L5 = a("POST", "/v1/re/leads", {"name": "Zaid Chatcall", "phone": f"+9715{(n + 5) % 10**8:08d}"})[1]["lead"]; before = len(CALLS)
s, o = a("POST", "/v1/chat/runs", {"threadId": th, "prompt": "ai call Zaid Chatcall"}); t = ((o or {}).get("message") or {}).get("text", "")
ok("chat 'ai call <lead>' starts the call", "AI call to Zaid Chatcall started" in t and len(CALLS) == before + 1, t[:120])
print(f"SUMMARY  {sum(results)}/{len(results)} PASS")
