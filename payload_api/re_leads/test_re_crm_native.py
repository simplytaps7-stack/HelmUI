# RE-M26 smoke: native CRM adapters (HubSpot contacts upsert, Salesforce Lead upsert by external id, Zoho Leads upsert) on the queued re.crm_native job.
# Mock CRM APIs on :8793. Needs --wa-url (:8788) and the worker started with HUBSPOT_*/SALESFORCE_*/ZOHO_* pointing at :8793 (see restart-test). Nothing leaves this machine.
import json, os, subprocess, sys, datetime, threading, time, http.cookiejar, urllib.request as ur, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

TW = "http://localhost:8788"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for x in sys.argv[1:]:
    if x.startswith(("--wa-url=", "--tg-url=")): TW = x.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
REQ, PLAN = [], {}  # PLAN[name] = list of status codes to answer in order
class Crm(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle_any(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}"); REQ.append({"method": self.command, "path": self.path, "auth": self.headers.get("Authorization"), "body": body})
        text = json.dumps(body); key = next((k for k in PLAN if k in text), None); code = PLAN[key].pop(0) if key and PLAN[key] else 200
        if "/zoho/" in self.path: out = {"data": [{"status": "error", "message": "required field missing"}]} if "\"Last_Name\": \"Reject\"" in text else {"data": [{"status": "success", "details": {"id": "zoho-1"}}]}
        elif "/sf/" in self.path: out = {"id": "00Q-sf-1", "success": True}; code = 201 if code == 200 else code
        else: out = {"results": [{"id": "hs-1"}]}
        raw = json.dumps(out).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)
    do_POST = do_PATCH = handle_any
srv = HTTPServer(("127.0.0.1", 8793), Crm); threading.Thread(target=srv.serve_forever, daemon=True).start()

opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def a(method, path, body=None):
    r = ur.Request(TW + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
    try: resp = opener.open(r, timeout=60); b = resp.read(); return resp.status, (json.loads(b) if b else None)
    except urllib.error.HTTPError as e: return e.code, None
def sql(q): return subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True).stdout.strip()
def wait(pred, secs=40):
    for _ in range(secs):
        if pred(): return True
        time.sleep(1)
    return pred()
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
me = a("POST", "/v1/auth/dev-session", {"email": f"crmn+{ts}@helm.local", "name": "Nina Broker"})[1]["user"]
s, b = a("GET", "/v1/re/settings"); ok("settings list native CRMs with key status", (b["channels"].get("crm") or {}).get("hubspot") == "configured", json.dumps(b["channels"].get("crm")))
s, _ = a("PATCH", "/v1/re/settings", {"crmProvider": "pipedrive"}); ok("unknown CRM provider rejected", s == 400)

# HubSpot: upsert by email, retried after 503, stage mapped.
a("PATCH", "/v1/re/settings", {"crmProvider": "hubspot"})
PLAN[f"hana{ts}"] = [503]
L = a("POST", "/v1/re/leads", {"name": "Hana Hub Spot", "email": f"hana{ts}@example.com", "phone": "+971501112233", "interest": "2BR Marina"})[1]["lead"]
hs = lambda: [r for r in REQ if "contacts/batch/upsert" in r["path"] and f"hana{ts}" in json.dumps(r["body"])]
wait(lambda: len(hs()) >= 2)
ok("HubSpot: contact upserted by email (503 retried)", len(hs()) >= 2 and hs()[-1]["auth"] == "Bearer hs-test" and hs()[-1]["body"]["inputs"][0]["idProperty"] == "email", f"{len(hs())} calls")
p = hs()[-1]["body"]["inputs"][0]["properties"] if hs() else {}
ok("HubSpot: name split + phone + lead status mapped", p.get("firstname") == "Hana" and p.get("lastname") == "Hub Spot" and p.get("phone") == "+971501112233" and p.get("hs_lead_status") == "NEW", json.dumps(p))
n = len(hs()); a("PATCH", f"/v1/re/leads/{L['id']}", {"stage": "qualified"})
ok("HubSpot: update synced with new status", wait(lambda: len(hs()) > n and hs()[-1]["body"]["inputs"][0]["properties"]["hs_lead_status"] == "OPEN"))
N = a("POST", "/v1/re/leads", {"name": f"Pat Phoneonly {ts}", "phone": "+971501110000"})[1]["lead"]
ok("HubSpot: lead without email skipped and logged (not guessed)", wait(lambda: sql(f"select count(*) from activity_entries where metadata->>'leadId'='{N['id']}' and metadata->>'crmSync'='skipped'") == "1"))
PLAN[f"rex{ts}"] = [401]
R = a("POST", "/v1/re/leads", {"name": "Rex Rejected", "email": f"rex{ts}@example.com"})[1]["lead"]
ok("HubSpot: 401 -> blocked activity, not retried", wait(lambda: sql(f"select status from activity_entries where metadata->>'leadId'='{R['id']}' and metadata->>'crmSync'='rejected'") == "blocked") and len([r for r in REQ if f"rex{ts}" in json.dumps(r["body"])]) == 1)
before = len(REQ); a("DELETE", f"/v1/re/leads/{L['id']}")
ok("delete in Helm keeps the CRM record (logged, no API call)", wait(lambda: sql(f"select count(*) from activity_entries where metadata->>'leadId'='{L['id']}' and metadata->>'crmSync'='delete_kept'") == "1") and not [r for r in REQ[before:] if f"hana{ts}" in json.dumps(r["body"])])

# Salesforce: upsert by external id.
a("PATCH", "/v1/re/settings", {"crmProvider": "salesforce"})
S = a("POST", "/v1/re/leads", {"name": "Sam Force", "email": f"sam{ts}@example.com", "source": "website"})[1]["lead"]
sf = lambda: [r for r in REQ if f"/Helm_Lead_Id__c/{S['id']}" in r["path"]]
ok("Salesforce: PATCH Lead by Helm_Lead_Id__c with required fields", wait(lambda: len(sf()) >= 1) and sf()[-1]["method"] == "PATCH" and sf()[-1]["auth"] == "Bearer sf-test" and sf()[-1]["body"]["LastName"] == "Force" and sf()[-1]["body"]["Company"] == "Individual", json.dumps(sf()[-1]["body"]) if sf() else "")

# Zoho: upsert with duplicate check; per-record error is a rejection.
a("PATCH", "/v1/re/settings", {"crmProvider": "zoho"})
Z = a("POST", "/v1/re/leads", {"name": "Zara Zoho", "phone": "+971509998877"})[1]["lead"]
zo = lambda: [r for r in REQ if "/zoho/crm/v6/Leads/upsert" in r["path"] and "Zara Zoho" in json.dumps(r["body"]) or ("/zoho/" in r["path"] and r["body"].get("data", [{}])[0].get("Last_Name") == "Zoho" and r["body"]["data"][0].get("Phone") == "+971509998877")]
ok("Zoho: Leads upsert, duplicate check on phone when no email", wait(lambda: len(zo()) >= 1) and zo()[-1]["auth"] == "Zoho-oauthtoken zo-test" and zo()[-1]["body"]["duplicate_check_fields"] == ["Phone"], json.dumps(zo()[-1]["body"]) if zo() else "")
X = a("POST", "/v1/re/leads", {"name": "Zed Reject", "email": f"zed{ts}@example.com"})[1]["lead"]
ok("Zoho: record-level error -> blocked activity", wait(lambda: sql(f"select count(*) from activity_entries where metadata->>'leadId'='{X['id']}' and metadata->>'crmSync'='rejected'") == "1"))
a("PATCH", "/v1/re/settings", {"crmProvider": None}); before = len(REQ)
a("POST", "/v1/re/leads", {"name": "Off Lead", "email": f"off{ts}@example.com"}); time.sleep(6)
ok("provider off -> nothing sent", len(REQ) == before)
print(f"SUMMARY  {sum(results)}/{len(results)} PASS")
