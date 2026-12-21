# Slow AI drafts run in the background: request answers within ~20s with `working`, the case is locked meanwhile, then updates itself.
# Needs API started with LLM_API_KEY=x LLM_BASE_URL=http://127.0.0.1:9911/v1 and fake_llm.py run with FAKE_LLM_DELAY=25.
import json, os, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787"); results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
op = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def rq(m, p, b=None):
    r = ur.Request(BASE + p, data=None if b is None else json.dumps(b).encode(), headers={"Content-Type": "application/json"}, method=m)
    try: x = op.open(r, timeout=60); return x.status, json.loads(x.read() or b"null")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"null")
ts = datetime.datetime.now().strftime("%H%M%S%f")
rq("POST", "/v1/auth/dev-session", {"email": f"bg+{ts}@helm.local", "name": "Arjun CA"})
nid = rq("POST", "/v1/tax/notices", {"ref": f"NTC-BG-{ts}", "client": "Northstar Traders", "dept": "Income Tax", "section": "142(1)", "period": "AY 2025-26", "deadline": "2027-01-20", "priority": "High", "din": "ITBA/1", "issues": []})[1]["notice"]["id"]
t = time.time(); s, b = rq("POST", f"/v1/tax/notices/{nid}/draft", {})
ok("slow draft answers within ~20s and says Helm is working", s == 200 and time.time() - t < 30 and b["notice"]["working"] == "Drafting the reply" and b["notice"]["status"] == "Drafting", (s, round(time.time() - t)))
ok("edits refused while Helm works", rq("PATCH", f"/v1/tax/notices/{nid}", {"priority": "Normal"})[0] == 409)
ok("second draft refused while Helm works", rq("POST", f"/v1/tax/notices/{nid}/draft", {})[0] == 409)
ok("list shows working", any(x["id"] == nid and x["working"] for x in rq("GET", "/v1/tax/notices")[1]["notices"]))
for _ in range(60):
    n = rq("GET", f"/v1/tax/notices/{nid}")[1]["notice"]
    if not n["working"]: break
    time.sleep(5)
ok("case updates itself when the work ends", not n["working"] and n["draft"]["version"] == 1 and n["status"] in ("Pending approval", "Needs consultant input"), n["status"])
ok("AI attempts recorded, then template fallback", [a["source"][:2] for a in n["draft"]["attempts"]][:3] == ["AI"] * 3, [a["source"] for a in n["draft"]["attempts"]])
ok("edits allowed again", rq("PATCH", f"/v1/tax/notices/{nid}", {"priority": "Normal"})[0] == 200)
print(f"\n{sum(results)}/{len(results)} passed"); raise SystemExit(0 if all(results) else 1)
