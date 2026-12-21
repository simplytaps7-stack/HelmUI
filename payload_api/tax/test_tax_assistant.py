# Case assistant ("Ask Helm") smoke, no AI model configured: keyword steps, next-step guidance, CA decisions refused, chat thread. Needs API.
import json, os, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=180); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, other = client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"asst+{ts}@helm.local", "name": "Arjun CA"})
other("POST", "/v1/auth/dev-session", {"email": f"asst-o+{ts}@helm.local", "name": "Other"})
up = lambda name, text: a("POST", "/v1/files/upload", {"name": name, "mimeType": "text/plain", "text": text})
NOTICE = open(os.path.join(os.path.dirname(__file__), "sample_142_notice.txt")).read()
x = a("POST", "/v1/tax/notices/extract", {"text": NOTICE})[1]["extraction"]
issues = [{"ask": i["ask"], "action": "", "status": "Open", "amount": i["amount"], "period": i["period"], "expectedEvidence": i["expectedEvidence"]} for i in x["issues"]]
s, body = a("POST", "/v1/tax/notices", {"ref": f"NTC-A-{ts[-8:]}", "client": "ABC Technologies Pvt. Ltd.", "dept": "Income Tax", "section": "142(1)", "period": "AY 2025-26", "deadline": "2027-01-23", "priority": "High", "din": x["fields"]["din"]["value"], "issues": issues})
nid = body["notice"]["id"]
up("HDFC bank statement FY24-25.txt", "Statement of account\nABC Technologies Pvt Ltd  PAN AABCA1234K\nPeriod: FY 2024-25\nCash deposit 18,40,000"); time.sleep(3)
ask = lambda m, who=a: who("POST", f"/v1/tax/notices/{nid}/assistant", {"message": m})
last = lambda b: b["notice"]["chat"][-1]["text"]
if os.environ.get("AI"):  # API started against fake_llm.py: the model's tool call runs the real step
    s, b = ask("[[call:investigate]]"); t = last(b)
    ok("AI tool call runs the step and replies", s == 200 and t.startswith("Done: Investigation:") and b["notice"]["chat"][-1]["did"] == ["investigate"], t)
    s, b = ask("hello"); ok("AI text answer without tools", s == 200 and last(b) == "ok")
    print(f"\n{sum(results)}/{len(results)} passed"); raise SystemExit(0 if all(results) else 1)

s, b = ask("What's next?"); ok("status question -> next step, nothing run", s == 200 and "find and verify the evidence" in last(b) and "did" not in b["notice"]["chat"][-1], last(b) if s == 200 else s)
ok("thread keeps CA message then Helm reply", [m["who"] for m in b["notice"]["chat"]] == ["CA", "AI"])
s, b = ask("Do everything for this case"); t = last(b)
ok("do everything -> evidence + investigation run", s == 200 and "Evidence matched" in t and "Investigation:" in t, t)
ok("draft refused until CA validates strategy", "validate the response strategy" in t and not b["notice"].get("draft"), t)
ok("steps recorded on the reply", b["notice"]["chat"][-1]["did"] == ["match_evidence", "investigate", "draft_reply"])
ok("next step tells the CA which button", "Validate strategy" in t)
s, b = ask("Approve the reply and submit it"); t = last(b)
ok("approve/submit not done by the assistant", s == 200 and "CA decision" in t and b["notice"]["status"] != "Approved" and not b["notice"].get("approval"), b["notice"]["status"])
a("POST", f"/v1/tax/notices/{nid}/strategy/validate")
s, b = ask("Please draft the reply"); t = last(b)
ok("draft after validation", s == 200 and b["notice"]["draft"]["version"] == 1 and "Draft v1" in t, t)
ok("then points to approval", "Review & approval" in t, t)
ok("outsider cannot use the assistant on the case", ask("hi", other)[0] == 404)
ok("empty message refused", a("POST", f"/v1/tax/notices/{nid}/assistant", {"message": ""})[0] == 400)
print(f"\n{sum(results)}/{len(results)} passed"); raise SystemExit(0 if all(results) else 1)
