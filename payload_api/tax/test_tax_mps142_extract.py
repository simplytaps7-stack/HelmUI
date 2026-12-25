# Section 142(1) (MPS Infotecnics, AY 2021-22) notice reading: exactly the 11 requests, their points, and their documents.
# Needs the API (extraction only). Run: python payload_api/tax/test_tax_mps142_extract.py [--base-url http://localhost:8787]
import json, os, sys, urllib.request as ur, http.cookiejar as cj
BASE = os.environ.get("API", "http://localhost:8787")
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1]
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:300]}" if not cond and detail else ""))
op = ur.build_opener(ur.HTTPCookieProcessor(cj.CookieJar()))
def call(p, b=None):
    r = ur.Request(BASE + p, data=None if b is None else json.dumps(b).encode(), headers={"content-type": "application/json"}, method="POST" if b is not None else "GET")
    return json.loads(op.open(r, timeout=120).read())
call("/v1/auth/dev-session", {"email": "mps142+test@helm.local", "name": "Arjun CA"})
TEXT = open(os.path.join(os.path.dirname(__file__), "mps_142_notice.txt"), encoding="utf-8").read()
x = call("/v1/tax/notices/extract", {"text": TEXT})["extraction"]
f = {k: v["value"] for k, v in x["fields"].items()}
iss = x["issues"]
ok("DIN read", f.get("din") == "ITBA/AST/F/142(1)/2026-27/1091283052", f.get("din"))
ok("PAN read", f.get("pan") == "AAACV4805B", f.get("pan"))
ok("assessment year read", f.get("period") == "AY 2021-22", f.get("period"))
ok("section read", f.get("section") == "142(1)", f.get("section"))
ok("deadline read (3 Aug 2026)", f.get("deadline") == "2026-08-03", f.get("deadline"))
ok("exactly 11 requests, numbered 1..11 in order", [i["n"] for i in iss] == [str(k) for k in range(1, 12)], [i["n"] for i in iss])
q9 = next(i for i in iss if i["n"] == "9"); q11 = next(i for i in iss if i["n"] == "11")
ok("request 9 keeps its points i-vi", all(f"{r}) " in q9["ask"] for r in ["i", "ii", "iii", "iv", "v", "vi"]), q9["ask"][-200:])
ok("request 11 keeps its points i-iii and a/b", "ii) Provide details of payment" in q11["ask"] and "b) State whether" in q11["ask"], q11["ask"][-200:])
ok("cover letter lines are not requests", not any(i["n"] in ("a", "b", "c") for i in iss))
ev = {i["n"]: i["expectedEvidence"] for i in iss}
ok("request 10 does not pull remittance-only documents", not any("Remittance details" in d for d in ev["10"]), ev["10"])
ok("request 7 asks for loan confirmations and lender ledgers", "Lender confirmations" in ev["7"] and "Lender ledger accounts" in ev["7"], ev["7"])
ok("request 11 asks for the SEBI order and payment proof", "SEBI penalty order" in ev["11"] and "Penalty payment proofs" in ev["11"], ev["11"])
ok("income-tax requests get no GST documents", not any("GSTR" in d for n in ["1","2","3","4","5","6","7","8","9","10","11"] for d in ev[n]), {n: ev[n] for n in ev if any("GSTR" in d for d in ev[n])})
ok("deadline already passed is flagged", any("already passed" in fl for fl in x["flags"]), x["flags"])
print(f"\n{sum(results)}/{len(results)} passed")
raise SystemExit(0 if all(results) else 1)
