# RE-M13 smoke: automation rules (validation, lead_created / stage_changed / reply_intent events, actions, no cascades, kill switch) on the WhatsApp-configured API.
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
a = at(WA); a("POST", "/v1/auth/dev-session", {"email": f"rules-a+{ts}@helm.local", "name": "Rina Broker"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24, "maxSendsPer24h": 20})
def lead(id_): return next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == id_)
def acts(): return json.dumps(a("GET", "/v1/activity")[1])
def setrules(rules): return a("PATCH", "/v1/re/settings", {"automationRules": rules})
s, _ = setrules([{"event": "lead_created", "action": "set_stage", "value": "won"}]); ok("rule to won -> 400", s == 400, s)
s, _ = setrules([{"event": "stage_changed", "action": "set_next_action", "value": "Call"}]); ok("stage_changed without match.stage -> 400", s == 400, s)
s, _ = setrules([{"event": "lead_created", "action": "assign", "value": "usr_nobody"}]); ok("assign to unknown user -> 400 invalid_assignee", s == 400, s)
s, _ = setrules([{"event": "lead_created", "action": "send_message", "value": "hi"}]); ok("send_message too short -> 400", s == 400, s)
s, o = setrules([
  {"event": "lead_created", "match": {"source": "portal"}, "action": "assign", "value": "me"},
  {"event": "lead_created", "match": {"source": "portal"}, "action": "set_next_action", "value": "Portal lead: call within 1 hour"},
  {"event": "lead_created", "match": {"keyword": "villa"}, "action": "set_stage", "value": "qualified"},
  {"event": "stage_changed", "match": {"stage": "qualified"}, "action": "set_next_action", "value": "Qualified: send 3 matches"},
  {"event": "stage_changed", "match": {"stage": "viewing"}, "action": "send_message", "value": "Hi {first}, looking forward to showing you the property."},
  {"event": "reply_intent", "match": {"intent": "viewing"}, "action": "take_over"},
])
rules = o["settings"]["automationRules"] if s == 200 else []
ok("6 rules saved with ids, 'me' resolved", s == 200 and len(rules) == 6 and all(r["id"].startswith("rule") for r in rules) and rules[0]["value"].startswith("usr_"), (s, [r.get("value") for r in rules][:1]))

s, o = a("POST", "/v1/re/leads", {"name": "Pia Portal", "email": f"pia+{ts}@example.com", "source": "portal"}); P = o["lead"]
ok("lead_created(portal): assigned + next action, visible in the create response", P["assignedUserId"] == rules[0]["value"] and P["nextAction"] == "Portal lead: call within 1 hour", (P["assignedUserId"], P["nextAction"]))
ok("rules logged in Activity", acts().count("Rule applied") >= 2)
s, o = a("POST", "/v1/re/leads", {"name": "Walk In", "email": f"walk+{ts}@example.com", "source": "walk-in"}); ok("non-matching lead untouched", o["lead"]["nextAction"] == "" and o["lead"]["assignedUserId"] is None, o["lead"]["nextAction"])
s, o = a("POST", "/v1/re/leads", {"name": "Vera Villa", "email": f"vera+{ts}@example.com", "interest": "4BR villa Arabian Ranches"}); V = o["lead"]
ok("keyword rule moves stage; its stage change does NOT cascade into the stage_changed rule", V["stage"] == "qualified" and V["nextAction"] != "Qualified: send 3 matches", (V["stage"], V["nextAction"]))
s, o = a("PATCH", f"/v1/re/leads/{P['id']}", {"stage": "qualified"}); ok("human stage change fires stage_changed rule", o["lead"]["nextAction"] == "Qualified: send 3 matches", o["lead"]["nextAction"])
s, o = a("PATCH", f"/v1/re/leads/{P['id']}", {"stage": "viewing"})
ok("stage_changed(viewing) -> send_message attempted, honest result logged (no Gmail here)", "send message Hi {first}, looking forward" in acts() and ("not_configured" in acts() or "outcome_unknown" in acts()))
p = "9715" + ts[-7:] + "3"; W = a("POST", "/v1/re/leads", {"name": "Wes Whatsapp", "phone": "+" + p})[1]["lead"]
r = hook("/v1/re/webhooks/whatsapp", wa_msg(p, "Can I view the apartment tomorrow?"))[1]["results"][0]; x = lead(W["id"])
ok("reply_intent(viewing): AI replies, then rule hands lead to a person", r.get("intent") == "viewing" and r.get("reply") == "sent" and r.get("rules") == 1 and x["cadence"].get("aiPaused") is True, (r, x["cadence"]))
a("PATCH", "/v1/re/settings", {"paused": True})
s, o = a("POST", "/v1/re/leads", {"name": "Paula Paused", "email": f"paula+{ts}@example.com", "source": "portal"}); ok("kill switch: rules do not run", o["lead"]["nextAction"] == "" and o["lead"]["assignedUserId"] is None, o["lead"]["nextAction"])
a("PATCH", "/v1/re/settings", {"paused": False})
s, o = setrules([r for r in rules if r["event"] != "lead_created"]); ok("remove rules", s == 200 and len(o["settings"]["automationRules"]) == 3)
s, o = a("POST", "/v1/re/leads", {"name": "Pete Portal", "email": f"pete+{ts}@example.com", "source": "portal"}); ok("removed rule no longer fires", o["lead"]["nextAction"] == "")
srv.shutdown(); print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
