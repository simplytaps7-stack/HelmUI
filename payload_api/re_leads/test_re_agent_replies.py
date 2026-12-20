# RE-M9 smoke: conversational agent on inbound replies (intent -> reply + stage), reply mode vs proactive limits, human takeover, email replies with quoted text.
# Needs two APIs: --base-url (WhatsApp NOT configured) and --wa-url started with WHATSAPP_TOKEN=test-token WHATSAPP_PHONE_NUMBER_ID=PNID WHATSAPP_APP_SECRET=test-secret
# WHATSAPP_VERIFY_TOKEN=verify-me WHATSAPP_API_BASE=http://127.0.0.1:8799 PORT=8788. This script runs the mock on :8799; nothing reaches Meta.
import json, os, subprocess, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for a in sys.argv[1:]:
    if a.startswith("--base-url="): BASE = a.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try:
            resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
import hmac, hashlib, threading, csv, io, uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
WA = "http://localhost:8788"
for x in sys.argv[1:]:
    if x.startswith("--wa-url="): WA = x.split("=", 1)[1].rstrip("/")
SENT = []
class Mock(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        SENT.append({"path": self.path, "auth": self.headers.get("Authorization"), "body": body})
        bad = body.get("to", "").endswith("0000")
        out = {"error": {"message": "Recipient not on WhatsApp"}} if bad else {"messages": [{"id": f"wamid.{uuid.uuid4().hex}"}]}
        raw = json.dumps(out).encode(); self.send_response(400 if bad else 200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(raw)
srv = HTTPServer(("127.0.0.1", 8799), Mock); threading.Thread(target=srv.serve_forever, daemon=True).start()
iso = lambda d: d.isoformat().replace('+00:00', 'Z')
def tool(c, name, inp):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (b or {}).get("output") or b or {}
def sql(q): return subprocess.run(["psql", DB, "-Atc", q], check=True, capture_output=True, text=True).stdout.strip()
def hook(path, payload, secret="test-secret", base=WA, sig=True):
    raw = json.dumps(payload).encode(); h = {"Content-Type": "application/json"}
    if sig: h["X-Hub-Signature-256"] = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    try: r = ur.urlopen(ur.Request(base + path, data=raw, headers=h, method="POST"), timeout=30); return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, None
def wa_msg(frm, text, mid=None): return {"entry": [{"changes": [{"value": {"messages": [{"from": frm, "id": mid or f"wamid.in.{uuid.uuid4().hex}", "type": "text", "text": {"body": text}}]}}]}]}
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
def at(base):
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(base + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
a = at(WA); a("POST", "/v1/auth/dev-session", {"email": f"agent-a+{ts}@helm.local", "name": "Sara Agent"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24, "maxSendsPer24h": 1})
a("POST", "/v1/re/properties", {"title": f"Marina Gate 2BR {ts}", "area": "Dubai Marina", "priceAed": 2400000, "beds": 2, "status": "available"})
n = [0]
def phone(): n[0] += 1; return "9715" + ts[-7:] + str(n[0])
def mklead(name, **kw):
    p = phone(); L = a("POST", "/v1/re/leads", {"name": name, "phone": "+" + p, "interest": "2BR Dubai Marina, budget 2.5m", **kw})[1]["lead"]; return L, p
def lead(id_): return next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == id_)
def inbound(p, text): return hook("/v1/re/webhooks/whatsapp", wa_msg(p, text))[1]["results"][0]
def last_to(p): return next((m["body"]["text"]["body"] for m in reversed(SENT) if m["body"]["to"] == p), None)

L, p = mklead("Ahmed Info")
r = inbound(p, "How much are the 2BR options?"); x = lead(L["id"]); msg = last_to(p) or ""
ok("info request -> options with price sent on WhatsApp", r.get("intent") == "info" and r.get("reply") == "sent" and f"Marina Gate 2BR {ts}" in msg and "AED 2,400,000" in msg and "AI assistant" in msg, (r, msg[:160]))
ok("info: new -> contacted, next action follow up", x["stage"] == "contacted" and "options" in x["nextAction"], (x["stage"], x["nextAction"]))
s, o = tool(a, "lead_send_message", {"leadId": L["id"], "body": "proactive 1"}); s, o2 = tool(a, "lead_send_message", {"leadId": L["id"], "body": "proactive 2"})
ok("proactive cap (1/24h) still applies; replies not counted against it", o.get("status") == "sent" and o2.get("status") == "blocked" and "frequency_cap" in o2.get("blockedBy", []), (o.get("status"), o2.get("blockedBy")))
from zoneinfo import ZoneInfo
hour = datetime.datetime.now(ZoneInfo("Asia/Dubai")).hour
a("PATCH", "/v1/re/settings", {"sendStartHour": hour + 1, "sendEndHour": 24} if hour < 23 else {"sendStartHour": 0, "sendEndHour": 23})
r = inbound(p, "Can I view it on Saturday?"); x = lead(L["id"])
ok("viewing request answered outside send window + over daily cap (reply mode)", r.get("intent") == "viewing" and r.get("reply") == "sent" and "Which day and time" in (last_to(p) or ""), r)
ok("viewing: next action book viewing, due now", x["nextAction"].startswith("Book viewing") and x["nextFollowUpAt"] is not None, x["nextAction"])
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24, "maxSendsPer24h": 20})

H, hp = mklead("Hana Handoff")
r = inbound(hp, "Can someone call me please?"); x = lead(H["id"])
ok("handoff: ack sent, lead marked human-owned", r.get("intent") == "handoff" and r.get("reply") == "sent" and x["cadence"].get("aiPaused") is True and x["nextAction"].startswith("Call Hana"), (r, x["cadence"], x["nextAction"]))
k = len(SENT); r = inbound(hp, "hello? still there"); x = lead(H["id"])
ok("after handoff: AI stays silent, human gets the message", r.get("intent") == "human_owned" and len(SENT) == k and '"hello? still there"' in x["nextAction"], (r, x["nextAction"]))
s, o = tool(a, "lead_send_message", {"leadId": H["id"], "body": "x"}); ok("after handoff: direct AI send blocked (ai_active)", "ai_active" in o.get("blockedBy", []), o.get("blockedBy"))
E, ep = mklead("Eli Escalate")
k = len(SENT); r = inbound(ep, "This is unacceptable, I will talk to my lawyer about the deposit"); x = lead(E["id"])
ok("escalation (legal/angry): no AI reply, AI paused, owner notified", r.get("intent") == "escalate" and r.get("reply") is None and len(SENT) == k and x["cadence"].get("aiPaused") is True and x["nextAction"].startswith("ESCALATED") and int(sql(f"select count(*) from notifications where metadata->>'leadId'='{E['id']}' and metadata->>'escalation'='true'")) == 1, (r, x["nextAction"]))
a("PATCH", f"/v1/re/leads/{H['id']}", {"nextFollowUpAt": iso(datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=5))})
s, o = a("POST", "/v1/re/settings/run-follow-ups"); ok("after handoff: cadence skips the lead", any(e["leadId"] == H["id"] and e["detail"] == "human took over" for e in o["results"]), o["results"])
s, o = a("POST", f"/v1/re/leads/{H['id']}/takeover", {"aiPaused": False}); s2, o2 = tool(a, "lead_send_message", {"leadId": H["id"], "body": "Back with options"})
ok("hand back to AI -> sends allowed again", s == 200 and o["lead"]["cadence"].get("aiPaused") is False and o2.get("status") == "sent", (s, o2.get("status")))
s, o = a("POST", f"/v1/re/leads/{H['id']}/takeover", {"aiPaused": True}); ok("manual takeover via API", s == 200 and o["lead"]["cadence"]["aiPaused"] is True)
other = at(WA); other("POST", "/v1/auth/dev-session", {"email": f"agent-b+{ts}@helm.local", "name": "B"})
s, _ = other("POST", f"/v1/re/leads/{H['id']}/takeover", {"aiPaused": False}); ok("takeover on another owner's lead -> 404", s == 404, s)

B, bp = mklead("Bilal Bought", stage="qualified")
r = inbound(bp, "We already bought a villa, thanks"); x = lead(B["id"])
ok("bought elsewhere: polite reply sent, then lead lost with reason", r.get("reply") == "sent" and "congratulations" in (last_to(bp) or "") and x["stage"] == "lost" and "elsewhere" in x["lostReason"] and x["nextFollowUpAt"] is None, (r, x["stage"], x["lostReason"]))
N, np_ = mklead("Nina Notnow", stage="qualified")
r = inbound(np_, "Not interested right now"); x = lead(N["id"]); days = (datetime.datetime.fromisoformat(x["nextFollowUpAt"].replace("Z", "+00:00")) - datetime.datetime.now(datetime.timezone.utc)).days
ok("not interested: nurturing, AI check-in in ~60 days", r.get("intent") == "not_interested" and x["stage"] == "nurturing" and 58 <= days <= 60, (x["stage"], days))

C, cp = mklead("Cap Loop")
for i in range(10): inbound(cp, f"ok {i}")
r = inbound(cp, "ok again"); ok("reply loop cap: 11th AI reply in 24h blocked", r.get("reply") == "blocked", r)

E = a("POST", "/v1/re/leads", {"name": "Emma Email", "email": f"emma+{ts}@example.com", "interest": "2BR Dubai Marina, budget 2.5m"})[1]["lead"]
uid = sql(f"select user_id from re_leads where id = '{E['id']}'")
sql(f"insert into mail_messages (id, user_id, from_email, subject, body_text, received_at) values ('mm9_{ts}', '{uid}', 'emma+{ts}@example.com', 'Re: enquiry', E'Is it still available?\\n\\nOn Mon, 1 Jan, Helm wrote:\\n> If you would like a person to call me back, reply', now())")
s, o = a("POST", "/v1/re/settings/run-follow-ups"); x = lead(E["id"])
ok("email reply processed (quoted text ignored: info, not handoff)", o.get("replied") == 1 and not x["cadence"].get("aiPaused") and "options" in x["nextAction"], (o.get("replied"), x["cadence"], x["nextAction"]))
ok("email reply attempt is honest (no Gmail here -> not sent)", sql(f"select status from actions where data->>'leadId' = '{E['id']}' limit 1") in ("outcome_unknown", "failed", ""), sql(f"select status from actions where data->>'leadId' = '{E['id']}' limit 1"))
s, o = a("POST", "/v1/re/settings/run-follow-ups"); ok("email reply processed once", o.get("replied") == 0)
srv.shutdown(); print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
