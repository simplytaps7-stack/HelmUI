# RE-M10 smoke: CRM CSV import (quoting, BOM, dedupe, validation) and cold outreach (consent granted only, 30-day skip, idempotent campaign, cadence enrolment) via the WhatsApp mock.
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
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, ((json.loads(raw) if resp.headers.get_content_type() == 'application/json' else raw.decode()) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
a = at(WA); a("POST", "/v1/auth/dev-session", {"email": f"out-a+{ts}@helm.local", "name": "Omar Broker"})
b = at(WA); b("POST", "/v1/auth/dev-session", {"email": f"out-b+{ts}@helm.local", "name": "B"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24, "maxSendsPer24h": 20})
p1, p2, p3, p4 = ("9715" + ts[-7:] + str(i) for i in range(4))
csv_text = "\ufeffName,Phone,Email,Interest,Consent,Notes\r\n" + \
  f'"Khan, Ahmed",+{p1},,"2BR Marina, sea view",granted,"said ""yes"" at expo"\r\n' + \
  f"Layla Granted,+{p2},,Villa,GRANTED,\r\n" + \
  f"Unknown Consent,+{p3},,Townhouse,,\r\n" + \
  f"Bad Email,,not-an-email,,,\r\n" + \
  f"Dup Phone,+{p1},,,granted,\r\n" + \
  f"Opted Person,+{p4},,,opted_out,\r\n"
s, o = a("POST", "/v1/re/leads/import", {"csv": csv_text})
ok("import: 4 created, 1 duplicate (row 6), 1 error (row 5)", s == 200 and o["created"] == 4 and [d["row"] for d in o["duplicates"]] == [6] and [e["row"] for e in o["errors"]] == [5], o)
leads = {l["name"]: l for l in a("GET", "/v1/re/leads")[1]["leads"]}
k = leads.get("Khan, Ahmed", {})
ok("import: quoted comma/escaped quotes, consent lower-cased, source import", k.get("interest") == "2BR Marina, sea view" and 'said "yes"' in k.get("notes", "") and leads["Layla Granted"]["consent"] == "granted" and k.get("source") == "import", (k.get("interest"), k.get("notes"), k.get("source")))
s, o = a("POST", "/v1/re/leads/import", {"csv": "Phone,Email\n+97150,a@b.co\n"}); ok("import without name column -> 400", s == 400, s)
s, exp = a("GET", "/v1/re/leads/export.csv")
s2, o = a("POST", "/v1/re/leads/import", {"csv": exp if isinstance(exp, str) else ""}); ok("export -> re-import: all duplicates, nothing created", s2 == 200 and o["created"] == 0 and len(o["duplicates"]) == 4, o if s2 != 200 else (o["created"], len(o["duplicates"])))

R = a("POST", "/v1/re/leads", {"name": "Recent Contact", "phone": "+9715" + ts[-7:] + "9", "consent": "granted", "contactState": "attempted"})[1]["lead"]
ids = [leads["Khan, Ahmed"]["id"], leads["Layla Granted"]["id"], leads["Unknown Consent"]["id"], leads["Opted Person"]["id"], R["id"]]
msg = "Hi {first}, two new Marina listings fit your search. Want details?"
s, o = a("POST", "/v1/re/leads/outreach", {"leadIds": ids[:1], "message": msg}); ok("cold WhatsApp outreach without template -> blocked (24h window), nothing sent", o["sent"] == 0 and o["blocked"] == 1 and "whatsapp_window" in o["results"][0]["detail"], o)
a("PATCH", "/v1/re/settings", {"whatsappTemplate": {"name": "new_listings", "language": "en"}})
msg = msg + " "  # new campaign id (the blocked attempt above is recorded per campaign)
n0 = len(SENT); s, o = a("POST", "/v1/re/leads/outreach", {"leadIds": ids, "message": msg})
by = {x["name"]: x for x in o.get("results", [])}
ok("outreach: 2 consented sent, unknown/opted-out skipped (consent), recent contact skipped", s == 200 and o["sent"] == 2 and by["Unknown Consent"]["detail"] == "consent not granted" and by["Opted Person"]["detail"] == "consent not granted" and by["Recent Contact"]["detail"] == "contacted in last 30 days", o)
firsts = sorted(m["body"]["template"]["components"][0]["parameters"][0]["text"] for m in SENT[n0:] if m["body"]["type"] == "template")
ok("outreach outside 24h uses the approved template, {{1}} = first name, 2 provider calls", len(SENT) - n0 == 2 and firsts == ["Khan", "Layla"], firsts)
L = next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == leads["Layla Granted"]["id"])
days = (datetime.datetime.fromisoformat(L["nextFollowUpAt"].replace("Z", "+00:00")) - datetime.datetime.now(datetime.timezone.utc)).total_seconds() / 86400
ok("outreach: sent lead -> contacting, cadence step 1, next touch ~3 days", L["stage"] == "contacting" and L["cadence"].get("step") == 1 and 2.9 < days < 3.1, (L["stage"], L["cadence"], round(days, 2)))
n1 = len(SENT); s, o = a("POST", "/v1/re/leads/outreach", {"leadIds": ids, "message": msg})
ok("same campaign re-run: no new provider calls", s == 200 and len(SENT) == n1 and o["sent"] == 0, (len(SENT) - n1, o.get("sent"), [x.get("detail") for x in o.get("results", [])]))
s, o = a("POST", "/v1/re/leads/outreach", {"leadIds": ids, "message": "short"}); ok("message too short -> 400", s == 400, s)
s, o = a("POST", "/v1/re/leads/outreach", {"message": "Hi {first}, anything new?"}); ok("neither leadIds nor stage -> 400", s == 400, s)
s, o = b("POST", "/v1/re/leads/outreach", {"leadIds": ids[:1], "message": msg}); ok("other owner's leads -> 404, nothing sent", s == 404, s)
N = a("POST", "/v1/re/leads", {"name": "Nadia Nurture", "phone": "+9715" + ts[-7:] + "8", "consent": "granted", "stage": "nurturing"})[1]["lead"]
s, o = tool(a, "lead_outreach", {"stage": "nurturing", "message": "Hi {first}, prices in your area moved this month. Want an update?"})
ok("agent tool by stage reaches the nurturing lead", s == 200 and any(x["leadId"] == N["id"] and x["outcome"] == "sent" for x in o.get("results", [])), o)
srv.shutdown(); print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
