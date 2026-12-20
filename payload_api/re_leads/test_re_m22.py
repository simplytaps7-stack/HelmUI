# RE-M22 smoke: team manager access (RBAC), business-hours SLA clock, CRM sync webhook (signed, retried), Twilio SMS + inbound + click-to-call,
# broker area view. Uses --base-url (no providers) and --tg-url/--wa-url (the :8788 API started with TWILIO_* -> mock :8797, API_PUBLIC_URL=http://localhost:8788).
# Mocks: Twilio REST on :8797, CRM receiver on :8796. Nothing leaves this machine. The worker must be running (CRM sync is a queued job).
import base64, hashlib, hmac, json, os, subprocess, sys, datetime, threading, time, http.cookiejar, urllib.request as ur, urllib.error, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer

BASE, TW = "http://localhost:8787", "http://localhost:8788"
for x in sys.argv[1:]:
    if x.startswith("--base-url="): BASE = x.split("=", 1)[1].rstrip("/")
    if x.startswith(("--tg-url=", "--wa-url=")): TW = x.split("=", 1)[1].rstrip("/")
API_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "apps", "api")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
TWILIO, CRM = [], []
CRM_FAIL = {"n": 1}  # first delivery answers 503 -> must be retried
class Twilio(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        form = dict(urllib.parse.parse_qsl(self.rfile.read(int(self.headers["Content-Length"])).decode()))
        TWILIO.append({"path": self.path, "auth": self.headers.get("Authorization"), "form": form})
        bad = form.get("To", "").endswith("0000")
        raw = json.dumps({"code": 21211, "message": "Invalid 'To' Phone Number"} if bad else {"sid": ("CA" if "Calls" in self.path else "SM") + os.urandom(8).hex()}).encode()
        self.send_response(400 if bad else 201); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(raw)
class Crm(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        CRM.append({"raw": raw, "sig": self.headers.get("X-Helm-Signature"), "event": self.headers.get("X-Helm-Event"), "key": self.headers.get("Idempotency-Key")})
        code = 503 if CRM_FAIL["n"] > 0 else 200; CRM_FAIL["n"] -= 1
        self.send_response(code); self.end_headers(); self.wfile.write(b"{}")
for port, h in ((8797, Twilio), (8796, Crm)):
    srv = HTTPServer(("127.0.0.1", port), h); threading.Thread(target=srv.serve_forever, daemon=True).start()

def at(base):
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None, headers=None, form=None):
        data = urllib.parse.urlencode(form).encode() if form is not None else None if body is None else json.dumps(body).encode()
        r = ur.Request(base + path, data=data, headers={"Content-Type": "application/x-www-form-urlencoded" if form is not None else "application/json", **(headers or {})}, method=method)
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw and resp.headers.get_content_type() == "application/json" else raw.decode())
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
def tool(c, name, inp):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (b or {}).get("output") or b or {}
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f"); n = int(ts[-8:])
owner, mgr, agent, u = at(TW), at(TW), at(TW), at(BASE)
O = owner("POST", "/v1/auth/dev-session", {"email": f"m22-o+{ts}@helm.local", "name": "Omar Owner"})[1]["user"]
M = mgr("POST", "/v1/auth/dev-session", {"email": f"m22-m+{ts}@helm.local", "name": "Maya Manager"})[1]["user"]
A = agent("POST", "/v1/auth/dev-session", {"email": f"m22-a+{ts}@helm.local", "name": "Adil Agent"})[1]["user"]
u("POST", "/v1/auth/dev-session", {"email": f"m22-u+{ts}@helm.local", "name": "Uma"})
owner("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})
lead = lambda c, i: next((l for l in c("GET", "/v1/re/leads")[1]["leads"] if l["id"] == i), None)

# 1) RBAC: manager sees every lead of the broker and may reassign; agent sees only assigned; nobody else changes contact details.
s, tm = owner("POST", "/v1/re/team", {"name": "Maya Manager", "email": f"m22-m+{ts}@helm.local", "status": "active", "access": "manager"})
ok("team member saved with manager access", s == 201 and tm["member"]["access"] == "manager", tm["member"].get("access"))
owner("POST", "/v1/re/team", {"name": "Adil Agent", "email": f"m22-a+{ts}@helm.local", "status": "active"})
L1 = owner("POST", "/v1/re/leads", {"name": "Rana Rbac", "email": f"rana+{ts}@example.com", "phone": f"+9715{n:08d}", "interest": "Villa in Arabian Ranches"})[1]["lead"]
L2 = owner("POST", "/v1/re/leads", {"name": "Sami Second", "email": f"sami+{ts}@example.com", "interest": "Studio JVC"})[1]["lead"]
owner("PATCH", f"/v1/re/leads/{L2['id']}", {"assignedUserId": A["id"]})
ok("manager sees all of the broker's leads", lead(mgr, L1["id"]) is not None and lead(mgr, L2["id"]) is not None)
ok("agent sees only assigned leads", lead(agent, L2["id"]) is not None and lead(agent, L1["id"]) is None)
s, b = mgr("PATCH", f"/v1/re/leads/{L1['id']}", {"assignedUserId": A["id"]})
ok("manager can reassign", s == 200 and b["lead"]["assignedUserId"] == A["id"], s)
s, b = mgr("PATCH", f"/v1/re/leads/{L1['id']}", {"email": f"x+{ts}@example.com"}); ok("manager cannot change contact details", s == 403, s)
s, b = agent("PATCH", f"/v1/re/leads/{L2['id']}", {"assignedUserId": M["id"]}); ok("agent cannot reassign", s == 403, s)
s, r = tool(mgr, "lead_assign", {"leadId": L2["id"]}); ok("manager runs auto-assign within the broker's team", s == 200 and r.get("assignedUserId") in (A["id"], M["id"]), r.get("reason"))
owner("PATCH", "/v1/re/team/" + tm["member"]["id"], {"access": "agent"})
ok("downgraded to agent: manager view is gone", lead(mgr, L2["id"]) is None or lead(mgr, L2["id"])["assignedUserId"] == M["id"])

# 2) Business-hours SLA clock (pure function self-check + API wiring).
code = """import('./src/routes/re-leads.ts').then(({slaDueFrom:f})=>{const c={timezone:'Asia/Dubai',sendStartHour:8,sendEndHour:21,workDays:[1,2,3,4,5]};
const t=(a,w)=>f(new Date(a),c).toISOString()===w;console.log(JSON.stringify([t('2026-12-21T06:00:00Z','2026-12-21T06:05:00.000Z'),t('2026-12-21T19:30:00Z','2026-12-22T04:05:00.000Z'),t('2026-12-19T10:00:00Z','2026-12-21T04:05:00.000Z'),f(new Date('2026-12-19T10:00:00Z'),{...c,workDays:undefined}).toISOString()==='2026-12-19T10:05:00.000Z']));process.exit(0)})"""
p = subprocess.run(["pnpm", "exec", "tsx", "-e", code], cwd=API_DIR, capture_output=True, text=True, timeout=120)
ok("SLA: open hours +5 min, night -> next opening, weekend -> Monday, default all days", (p.stdout.strip().splitlines() or [""])[-1] == "[true,true,true,true]", p.stdout.strip()[-80:] or p.stderr[-200:])
owner("PATCH", "/v1/re/settings", {"sendStartHour": 3, "sendEndHour": 4, "workDays": [(datetime.datetime.now(datetime.timezone.utc).weekday() + 3) % 7]})
Lz = owner("POST", "/v1/re/leads", {"name": "Zed Night", "email": f"zed+{ts}@example.com"})[1]["lead"]
gap = (datetime.datetime.fromisoformat(Lz["slaDueAt"].replace("Z", "+00:00")) - datetime.datetime.fromisoformat(Lz["createdAt"].replace("Z", "+00:00"))).total_seconds()
ok("SLA: lead created outside business hours is due after the next opening", gap > 3600, f"{gap/3600:.1f}h")
s, b = owner("PATCH", "/v1/re/settings", {"workDays": []}); ok("SLA: empty work-day list rejected", s == 400, s)
owner("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24, "workDays": [0, 1, 2, 3, 4, 5, 6]})

# 3) CRM sync: URL rules, signed delivery, retry after 503, latest state, delete event.
s, b = owner("PATCH", "/v1/re/settings", {"crmWebhookUrl": "http://example.com/hook"}); ok("CRM: plain http to a public host rejected", s == 400, (b or {}).get("error", {}).get("message"))
s, b = owner("PATCH", "/v1/re/settings", {"crmWebhookUrl": "https://10.0.0.5/hook"}); ok("CRM: private address rejected", s == 400)
s, b = owner("PATCH", "/v1/re/settings", {"crmWebhookUrl": "http://localhost:8796/hook"}); sec = (b or {}).get("settings", {}).get("crmWebhookSecret") or ""
ok("CRM: URL saved and a signing secret issued", s == 200 and sec.startswith("whsec_"), s)
Lc = owner("POST", "/v1/re/leads", {"name": "Carla Crm", "email": f"carla+{ts}@example.com", "interest": "Townhouse in Damac Hills"})[1]["lead"]
mine = lambda: [x for x in CRM if Lc["id"] in x["raw"].decode()]
for _ in range(60):
    if len(mine()) >= 2: break
    time.sleep(1)
d = mine()
ok("CRM: first delivery got 503 and was retried", len(d) >= 2 and d[0]["key"] == d[1]["key"], f"{len(d)} deliveries")
good = d[-1] if d else {"raw": b"{}", "sig": ""}
ok("CRM: HMAC signature verifies with the secret", good["sig"] == "sha256=" + hmac.new(sec.encode(), good["raw"], hashlib.sha256).hexdigest())
body = json.loads(good["raw"]); ok("CRM: payload is the lead (no raw Telegram chat id)", body.get("event") == "lead.created" and body["lead"]["name"] == "Carla Crm" and "telegramChatId" not in body["lead"], body.get("event"))
owner("PATCH", f"/v1/re/leads/{Lc['id']}", {"stage": "contacted"}); owner("DELETE", f"/v1/re/leads/{Lc['id']}")
for _ in range(60):
    evs = [x["event"] for x in mine()]
    if "lead.updated" in evs and "lead.deleted" in evs: break
    time.sleep(1)
evs = [x["event"] for x in mine()]; ok("CRM: update and delete are synced", "lead.updated" in evs and "lead.deleted" in evs, evs)
owner("PATCH", "/v1/re/settings", {"crmWebhookUrl": None}); before = len(CRM)
owner("POST", "/v1/re/leads", {"name": "No Sync", "email": f"nosync+{ts}@example.com"}); time.sleep(4)
ok("CRM: turned off -> nothing is sent", len(CRM) == before and owner("GET", "/v1/re/settings")[1]["settings"]["crmWebhookSecret"] is None)

# 4) SMS (Twilio): honest not_configured, guarded send, signed inbound, STOP.
s, b = u("GET", "/v1/re/settings"); ok("no Twilio: SMS + voice show not connected", b["channels"]["sms"] == "not_configured" and b["channels"]["voice"] == "not_configured")
s, b = owner("GET", "/v1/re/settings"); ok("Twilio set: SMS + voice connected", b["channels"]["sms"] == "configured" and b["channels"]["voice"] == "configured")
ph = f"+9715{(n + 7) % 10**8:08d}"; Ls = owner("POST", "/v1/re/leads", {"name": "Sara Sms", "phone": ph, "interest": "2BR Dubai Marina"})[1]["lead"]
s, r = tool(owner, "lead_send_message", {"leadId": Ls["id"], "channel": "sms", "body": "Hi Sara, new Marina listings today."})
t = TWILIO[-1] if TWILIO else {"form": {}, "path": "", "auth": ""}
ok("SMS sent through Twilio Messages API", r.get("status") == "sent" and t["path"] == "/Accounts/ACtest/Messages.json" and t["form"].get("To") == "+" + ph.lstrip("+") and "AI" in t["form"].get("Body", ""), json.dumps({k: r.get(k) for k in ("status", "result")}))
ok("Twilio basic auth used", t["auth"] == "Basic " + base64.b64encode(b"ACtest:twilio-test-token").decode())
def sms_in(frm, text, sig=True):
    form = {"From": frm, "To": "+15005550006", "Body": text, "MessageSid": "SM" + os.urandom(8).hex()}
    url = "http://localhost:8788/v1/re/webhooks/sms"
    h = {"X-Twilio-Signature": base64.b64encode(hmac.new(b"twilio-test-token", (url + "".join(k + form[k] for k in sorted(form))).encode(), hashlib.sha1).digest()).decode()} if sig else {}
    return owner("POST", "/v1/re/webhooks/sms", headers=h, form=form)
ok("SMS webhook rejects unsigned requests", sms_in(ph, "hi", sig=False)[0] == 401)
before = len(TWILIO); s, b = sms_in(ph, "Can I view the Marina one on Saturday?")
ls = lead(owner, Ls["id"]); ok("inbound SMS answered by SMS + lead moved on", s == 200 and "<Response" in str(b) and len(TWILIO) == before + 1 and "viewing" in ls["nextAction"].lower(), ls["nextAction"])
s, b = sms_in(ph, "STOP"); ls = lead(owner, Ls["id"]); s2, r = tool(owner, "lead_send_message", {"leadId": Ls["id"], "channel": "sms", "body": "One more thing for you"})
ok("SMS STOP opts out; later sends blocked", ls["consent"] == "opted_out" and r.get("status") == "blocked", r.get("blockedBy"))

# 5) Click-to-call.
Lv = owner("POST", "/v1/re/leads", {"name": "Vic Voice", "phone": f"+9715{(n + 9) % 10**8:08d}"})[1]["lead"]
s, r = tool(owner, "lead_call_start", {"leadId": Lv["id"], "agentPhone": "+971 50 999 8877"}); c = TWILIO[-1]
ok("call rings the agent then dials the lead", r.get("status") == "started" and c["path"].endswith("/Calls.json") and c["form"]["To"] == "+971509998877" and "<Dial" in c["form"]["Twiml"] and Lv["phone"].replace(" ", "")[-8:] in c["form"]["Twiml"], json.dumps({k: r.get(k) for k in ("status", "callSid")}))
s, r2 = tool(owner, "lead_call_start", {"leadId": Lv["id"], "agentPhone": "+971 50 999 8877"}); ok("double-click does not dial twice", r2.get("duplicatePrevented") is True)
ok("call counts as a contact attempt", lead(owner, Lv["id"])["contactState"] == "attempted")
s, r = tool(owner, "lead_call_start", {"leadId": Ls["id"], "agentPhone": "+971509998877"}); ok("call to an opted-out lead is blocked", r.get("status") == "blocked" and "consent" in r.get("blockedBy", []))
s, r = tool(u, "lead_call_start", {"leadId": u("POST", "/v1/re/leads", {"name": "Una", "phone": "+971501112233"})[1]["lead"]["id"], "agentPhone": "+971509998877"})
ok("no voice provider: nothing is dialled", r.get("status") in ("not_configured", "blocked"), r.get("status"))

# 6) Broker area view.
for t_, area, st in (("Ranches Villa", "Arabian Ranches", "available"), ("Ranches Villa 2", "Arabian Ranches", "sold"), ("JVC Studio", "JVC", "available")):
    owner("POST", "/v1/re/properties", {"title": t_, "area": area, "priceAed": 3000000, "beds": 3, "kind": "villa", "status": st})
s, an = owner("GET", "/v1/re/analytics?days=30"); ar = {x["area"]: x for x in (an or {}).get("areas", [])}
ok("area view: listings, availability and demand per area", ar.get("Arabian Ranches", {}).get("listings") == 2 and ar["Arabian Ranches"]["available"] == 1 and ar["Arabian Ranches"]["activeLeads"] >= 1, json.dumps(ar.get("Arabian Ranches")))

print(f"SUMMARY  {sum(results)}/{len(results)} PASS")
