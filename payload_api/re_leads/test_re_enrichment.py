# RE-M11 smoke: derived lead enrichment (phone normalisation by owner country, phone country, email type/company, tidy name), dedupe across phone formats, logged changes, owner isolation.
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
def tool(c, name, inp):
    s, b = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, (b or {}).get("output") or b or {}
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f"); t7 = ts[-7:]
a, b, uk = client(), client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"enr-a+{ts}@helm.local", "name": "Enr A"}); b("POST", "/v1/auth/dev-session", {"email": f"enr-b+{ts}@helm.local", "name": "Enr B"})
uk("POST", "/v1/auth/dev-session", {"email": f"enr-uk+{ts}@helm.local", "name": "Enr UK"}); uk("PATCH", "/v1/re/settings", {"timezone": "Europe/London"})

s, o = tool(a, "lead_capture", {"text": f"New WhatsApp lead: Rami Local, 050 {t7[:3]} {t7[3:]}, 2BR Marina budget 2m"}); L = o.get("lead") or {}
e = L.get("qualification", {}).get("enrichment", {})
ok("capture: local 05x phone -> +9715x, country UAE", L.get("phone") == f"+97150{t7}" and e.get("phoneCountry") == "United Arab Emirates" and e.get("source") == "derived", (L.get("phone"), e))
s, o = tool(a, "lead_capture", {"text": f"New lead: Rami Again, +971 50 {t7}"}); ok("capture: same number in international format -> duplicate", o.get("duplicate") is True and o["lead"]["id"] == L.get("id"), o.get("duplicate"))
J = a("POST", "/v1/re/leads", {"name": "JOHN SMITH", "phone": "0044 7700 9" + t7[-5:], "email": f"john{ts}@acme-homes.co.uk"})[1]["lead"]
s, o = tool(a, "lead_enrich", {"leadId": J["id"]}); x = o.get("lead") or {}; e = o.get("enrichment") or {}
ok("enrich: 00 prefix -> +44, UK, name tidied", x.get("phone") == "+4477009" + t7[-5:] and e.get("phoneCountry") == "United Kingdom" and x.get("name") == "John Smith", (x.get("phone"), e.get("phoneCountry"), x.get("name")))
ok("enrich: business email -> company Acme Homes + domain", e.get("emailType") == "business" and e.get("company") == "Acme Homes" and e.get("companyDomain") == "acme-homes.co.uk", e)
ok("enrich: changes returned for phone + name", sorted(c["field"] for c in o.get("changes", [])) == ["name", "phone"], o.get("changes"))
s, act = a("GET", "/v1/activity"); ok("enrich: changes logged to Activity (not silent)", "Lead enriched" in json.dumps(act) and "John Smith" in json.dumps(act))
G = a("POST", "/v1/re/leads", {"name": "Maria McDonald", "email": f"maria{ts}@gmail.com", "phone": "12345"})[1]["lead"]
s, o = tool(a, "lead_enrich", {"leadId": G["id"]}); e = o.get("enrichment") or {}
ok("enrich: gmail personal, mixed-case name and unknown phone left alone", e.get("emailType") == "personal" and e.get("company") is None and o["lead"]["name"] == "Maria McDonald" and o["lead"]["phone"] == "12345" and o.get("changes") == [], (e, o.get("changes")))
A1 = a("POST", "/v1/re/leads", {"name": "Dup One", "phone": f"+97155{t7}"})[1]["lead"]
B1 = a("POST", "/v1/re/leads", {"name": "Dup Two", "phone": f"055{t7}"})[1]["lead"]
s, o = tool(a, "lead_enrich", {"leadId": B1["id"]})
ok("enrich: normalising would duplicate -> flagged, phone unchanged", o["enrichment"].get("possibleDuplicateOf") == A1["id"] and o["lead"]["phone"] == f"055{t7}", (o["enrichment"], o["lead"]["phone"]))
s, o = a("POST", "/v1/re/leads/import", {"csv": f"name,phone\nImported Local,056{t7}\nImported Dup,+971 56 {t7}\n"})
imp = next((l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["name"] == "Imported Local"), {})
ok("import: phone normalised + enriched, second format caught as duplicate", o["created"] == 1 and len(o["duplicates"]) == 1 and imp.get("phone") == f"+97156{t7}" and imp.get("qualification", {}).get("enrichment", {}).get("phoneCountry") == "United Arab Emirates", (o, imp.get("phone")))
s, o = tool(uk, "lead_capture", {"text": f"New lead: Olivia Brown, 07700 9{t7[-5:]}"}); ok("owner in London: local 07 -> +44", (o.get("lead") or {}).get("phone") == "+4477009" + t7[-5:], (o.get("lead") or {}).get("phone"))
s, o = tool(b, "lead_enrich", {"leadId": J["id"]}); ok("enrich another owner's lead -> 404", s == 404, s)
print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
