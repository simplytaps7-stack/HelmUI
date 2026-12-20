# RE-M8 smoke: WhatsApp Cloud API adapter (against a local mock Graph server), signed inbound webhook, STOP opt-out (WhatsApp + synced email), CRM CSV export.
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
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f"); ph = "9715" + ts[-8:]
def at(base):
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(base + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw and resp.headers.get_content_type() == "application/json" else raw.decode())
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
a, u, other = at(WA), at(BASE), at(WA)  # a/other: WhatsApp-configured API, u: unconfigured API
a("POST", "/v1/auth/dev-session", {"email": f"chan-a+{ts}@helm.local", "name": "Chan A"}); other("POST", "/v1/auth/dev-session", {"email": f"chan-b+{ts}@helm.local", "name": "Chan B"})
u("POST", "/v1/auth/dev-session", {"email": f"chan-u+{ts}@helm.local", "name": "Chan U"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24, "maxSendsPer24h": 20})

# Unconfigured instance: webhook refuses, WhatsApp send honest.
ok("unconfigured: webhook POST -> 503", hook("/v1/re/webhooks/whatsapp", wa_msg(ph, "hi"), base=BASE)[0] == 503)
s, _ = u("GET", "/v1/re/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1"); ok("unconfigured: handshake -> 503", s == 503, s)
# Handshake + signature.
s, o = a("GET", "/v1/re/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=12345"); ok("handshake echoes challenge", s == 200 and str(o) == "12345", (s, o))
s, _ = a("GET", "/v1/re/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1"); ok("wrong verify token -> 403", s == 403, s)
ok("unsigned webhook -> 401", hook("/v1/re/webhooks/whatsapp", wa_msg(ph, "STOP"), sig=False)[0] == 401)
ok("wrong-secret signature -> 401", hook("/v1/re/webhooks/whatsapp", wa_msg(ph, "STOP"), secret="nope")[0] == 401)

# Outbound WhatsApp through the adapter.
L = a("POST", "/v1/re/leads", {"name": "Wafa WhatsApp", "phone": "+" + ph[:3] + " " + ph[3:], "stage": "qualified"})[1]["lead"]
n = len(SENT); s, o = tool(a, "lead_send_message", {"leadId": L["id"], "body": "Two Marina 2BRs match your budget."})
ok("cold WhatsApp, no template -> blocked by 24h window, no provider call", o.get("status") == "blocked" and "whatsapp_window" in o.get("blockedBy", []) and len(SENT) == n, o.get("blockedBy"))
s, o = a("PATCH", "/v1/re/settings", {"whatsappTemplate": {"name": "Bad Name!", "language": "en"}}); ok("invalid template name -> 400", s == 400, s)
a("PATCH", "/v1/re/settings", {"whatsappTemplate": {"name": "lead_followup", "language": "en"}})
s, o = tool(a, "lead_send_message", {"leadId": L["id"], "body": "Two Marina 2BRs match your budget."})
m = SENT[-1] if SENT else {}; WAMID = (o.get("result") or "").replace("WhatsApp accepted: ", "")
ok("cold WhatsApp with template -> sent via Cloud API (provider accepted)", o.get("status") == "sent" and o.get("channel") == "whatsapp" and WAMID.startswith("wamid."), o)
tp = m.get("body", {}).get("template", {})
ok("request: bearer token, phone digits, template name/lang, {{1}} = first name", m.get("path") == "/PNID/messages" and m.get("auth") == "Bearer test-token" and m["body"]["to"] == ph and m["body"]["type"] == "template" and tp.get("name") == "lead_followup" and tp["language"]["code"] == "en" and tp["components"][0]["parameters"][0]["text"] == "Wafa", m)
ok("stored action records the template (no fake free-text body)", sql(f"select data->'template'->>'name' from actions where id = '{o.get('actionId')}'") == "lead_followup")
n = len(SENT); s, o = tool(a, "lead_send_message", {"leadId": L["id"], "body": "Two Marina 2BRs match your budget."})
ok("same message again -> duplicate prevented, no second request", o.get("duplicatePrevented") and len(SENT) == n, (o.get("status"), len(SENT), n))
ok("action stored succeeded (whatsapp.send)", sql(f"select kind || ':' || status from actions where id = '{o.get('actionId')}'") == "whatsapp.send:succeeded")
x = next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == L["id"]); ok("lead contact state attempted after send", x["contactState"] == "attempted", x["contactState"])
B = a("POST", "/v1/re/leads", {"name": "Bad Number", "phone": "+97150000" + "0000", "stage": "qualified"})[1]["lead"]
s, o = tool(a, "lead_send_message", {"leadId": B["id"], "body": "hello"}); ok("provider rejection -> failed (honest)", o.get("status") == "failed" and "not on WhatsApp" in (o.get("result") or ""), o.get("result"))

# M12 delivery receipts.
def status(wamid, st, err=None): return {"entry": [{"changes": [{"value": {"statuses": [{"id": wamid, "status": st, "recipient_id": ph, **({"errors": [{"code": 131026, "title": err}]} if err else {})}]}}]}]}
s, o = hook("/v1/re/webhooks/whatsapp", status(WAMID, "delivered")); ok("receipt delivered -> audited", s == 200 and o["results"][0]["outcome"] == "delivered", o)
s, o = hook("/v1/re/webhooks/whatsapp", status(WAMID, "delivered")); ok("same receipt again -> duplicate", o["results"][0]["outcome"] == "duplicate", o)
hook("/v1/re/webhooks/whatsapp", status(WAMID, "read"))
ok("delivered + read audits stored once each", sql(f"select string_agg(event, ',' order by event) from action_audits where action_id = (select id from actions where result = 'WhatsApp accepted: {WAMID}') and event like 'provider.%'") == "provider.delivered,provider.read")
s, o = hook("/v1/re/webhooks/whatsapp", status("wamid.unknown." + ts, "read")); ok("receipt for unknown message -> ignored safely", o["results"][0]["outcome"] == "unknown_message", o)
F = a("POST", "/v1/re/leads", {"name": "Fadi Failed", "phone": "+9715" + ts[-7:] + "7", "stage": "qualified"})[1]["lead"]
s, o = tool(a, "lead_send_message", {"leadId": F["id"], "body": "hello"}); FW = (o.get("result") or "").replace("WhatsApp accepted: ", "")
s, o = hook("/v1/re/webhooks/whatsapp", status(FW, "failed", "Message undeliverable")); x = next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == F["id"])
ok("receipt failed -> lead next action asks for another channel", o["results"][0]["outcome"] == "failed" and x["nextAction"].startswith("WhatsApp not delivered (Message undeliverable)"), x["nextAction"])
s, o = a("GET", "/v1/re/analytics"); ok("dashboard counts receipts", o["delivery"].get("delivered") == 1 and o["delivery"].get("read") == 1 and o["delivery"].get("failed") == 1, o.get("delivery"))

# Inbound reply, retry dedupe, STOP.
mid = f"wamid.in.{uuid.uuid4().hex}"
s, o = hook("/v1/re/webhooks/whatsapp", wa_msg(ph, "Yes, can I view Saturday?", mid)); x = next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == L["id"])
ok("inbound reply -> connected + next action quotes message", s == 200 and x["contactState"] == "connected" and "Saturday" in x["nextAction"], (s, x["contactState"], x["nextAction"]))
s, o = tool(a, "lead_send_message", {"leadId": L["id"], "body": "Saturday 11am works for the viewing."}); m = SENT[-1]
ok("inside 24h window -> free text with AI disclosure + STOP", o.get("status") == "sent" and m["body"]["type"] == "text" and "AI assistant" in m["body"]["text"]["body"] and "STOP" in m["body"]["text"]["body"], (o.get("status"), m["body"].get("type")))
s, o = hook("/v1/re/webhooks/whatsapp", wa_msg(ph, "Yes, can I view Saturday?", mid)); ok("provider retry -> duplicate, logged once", o["results"][0]["outcome"] == "duplicate" and sql(f"select count(*) from activity_entries where metadata->>'inboundRef' = 'wa:{mid}'") == "1", o)
s, o = hook("/v1/re/webhooks/whatsapp", wa_msg(ph, "STOP please")); x = next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == L["id"])
ok("STOP -> opted out, consent opted_out, cadence cleared", x["contactState"] == "opted_out" and x["consent"] == "opted_out" and x["nextFollowUpAt"] is None, (x["contactState"], x["consent"], x["nextFollowUpAt"]))
n = len(SENT); s, o = tool(a, "lead_send_message", {"leadId": L["id"], "body": "One more option"}); ok("after STOP: send blocked, nothing hits provider", o.get("status") == "blocked" and "consent" in o.get("blockedBy", []) and len(SENT) == n, o.get("blockedBy"))
s, o = hook("/v1/re/webhooks/whatsapp", wa_msg("971500000001", "hello")); ok("unknown sender -> 200, nothing changed", s == 200 and o["results"] == [], o)

# Email STOP via synced mail.
E = a("POST", "/v1/re/leads", {"name": "Emma Email", "email": f"emma+{ts}@example.com", "stage": "nurturing", "nextFollowUpAt": iso(datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=2))})[1]["lead"]
uid = sql(f"select user_id from re_leads where id = '{E['id']}'")
sql(f"insert into mail_messages (id, user_id, from_email, subject, body_text, received_at) values ('mm_{ts}', '{uid}', 'Emma+{ts}@example.com', 'Re: Your property enquiry', 'STOP\n\nOn Mon Helm wrote: ...', now())")
s, o = a("POST", "/v1/re/settings/run-follow-ups"); x = next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == E["id"])
ok("email STOP reply -> opted out on next run", o.get("optedOut") == 1 and x["consent"] == "opted_out" and x["nextFollowUpAt"] is None, (o.get("optedOut"), x["consent"]))
s, o = a("POST", "/v1/re/settings/run-follow-ups"); ok("email STOP processed once", o.get("optedOut") == 0, o.get("optedOut"))

# CRM export.
a("POST", "/v1/re/leads", {"name": "=HYPERLINK(\"http://evil.test\")", "email": f"inj+{ts}@example.com"})
other("POST", "/v1/re/leads", {"name": "Not Mine", "email": f"notmine+{ts}@example.com"})
s, text = a("GET", "/v1/re/leads/export.csv"); rows = list(csv.DictReader(io.StringIO(text if isinstance(text, str) else "")))
ok("CSV export has header + my leads", s == 200 and rows and {"id", "name", "phone", "stage", "consent"} <= set(rows[0]) and any(r["id"] == L["id"] for r in rows), (s, len(rows)))
ok("formula injection neutralised, phone intact", any(r["name"].startswith("'=HYPERLINK") for r in rows) and any(r["phone"].startswith("+971") for r in rows))
ok("other owner's leads not exported", not any(r["name"] == "Not Mine" for r in rows))
srv.shutdown(); print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
