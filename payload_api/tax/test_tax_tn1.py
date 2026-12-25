# TN-1 smoke: POST /v1/tax/notices/extract (uploaded file or pasted text) + intake stored only with the CA checkpoint.
import json, os, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
NOTICE = open(os.path.join(os.path.dirname(__file__), "sample_142_notice.txt")).read()
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"ca-a1+{ts}@helm.local", "name": "Arjun CA"})
b("POST", "/v1/auth/dev-session", {"email": f"ca-b1+{ts}@helm.local", "name": "Other CA"})

s, body = a("POST", "/v1/tax/notices/extract", {"text": NOTICE}); x = (body or {}).get("extraction", {})
ok("pasted text -> fields", s == 200 and x["fields"]["din"]["value"].startswith("ITBA/AST/S/142(1)") and x["fields"]["pan"]["value"] == "AABCA1234K" and x["fields"]["section"]["value"] == "142(1)", s)
ok("pasted text -> classification + 3 issues with evidence", x.get("dept") == "Income Tax" and x["classification"]["template"] == "142(1)" and len(x["issues"]) == 3 and "Bank statements" in x["issues"][0]["expectedEvidence"])
ok("field carries its source line", x["fields"]["din"]["line"] == 6 and "DIN" in x["fields"]["din"]["text"])
s, _ = a("POST", "/v1/tax/notices/extract", {}); ok("neither file nor text -> 400", s == 400, s)
s, _ = a("POST", "/v1/tax/notices/extract", {"text": "x", "fileId": "file_x"}); ok("both file and text -> 400", s == 400, s)

s, up = a("POST", "/v1/files/upload", {"name": "notice-142.txt", "mimeType": "text/plain", "text": NOTICE}); fid = (up or {}).get("file", {}).get("id")
ok("notice file uploaded", s == 201 and fid, s)
for _ in range(30):
    s, body = a("POST", "/v1/tax/notices/extract", {"fileId": fid})
    if s != 409: break
    time.sleep(1)
x = (body or {}).get("extraction", {})
ok("uploaded file -> same extraction + source", s == 200 and x["fields"]["din"]["value"].startswith("ITBA/") and x["source"]["fileId"] == fid and x["source"]["fileName"] == "notice-142.txt", (s, body if s != 200 else ""))
ok("uploaded file refs are page + line of the original (markers skipped)", x.get("fields", {}).get("din", {}).get("page") == 1 and x["fields"]["din"]["line"] == 6 and x["issues"][0]["line"] == 17, x.get("fields", {}).get("din"))
s, _ = b("POST", "/v1/tax/notices/extract", {"fileId": fid}); ok("other user's file -> 404", s == 404, s)
s, _ = a("POST", "/v1/tax/notices/extract", {"text": "   "}); ok("blank text -> 400/422", s in (400, 422), s)

ref = f"NTC-I-{ts[-8:]}"
f = x["fields"]
intake = {"fileId": fid, "fileName": "notice-142.txt", "extractedAt": x["extractedAt"], "summary": x["summary"], "flags": x["flags"], "fields": f, "category": x["classification"]["category"], "template": x["classification"]["template"],
          "checkpoint": {"identity": True, "authenticity": True, "dates": True, "by": "Arjun CA", "at": x["extractedAt"]}}
case = {"ref": ref, "client": f["taxpayer"]["value"], "dept": "Income Tax", "section": "142(1)", "title": x["classification"]["category"], "din": f["din"]["value"], "period": f["period"]["value"],
        "received": f["noticeDate"]["value"], "deadline": f["deadline"]["value"], "priority": x["classification"]["urgency"], "issues": [{"ask": i["ask"], "action": "", "status": "Open"} for i in x["issues"]], "intake": intake}
bad = json.loads(json.dumps(case)); bad["intake"]["checkpoint"]["dates"] = False
s, _ = a("POST", "/v1/tax/notices", bad); ok("intake without all 3 confirmations -> 400", s == 400, s)
s, _ = b("POST", "/v1/tax/notices", {**case, "ref": ref + "-b"}); ok("intake pointing at another user's file -> 404", s == 404, s)
s, body = a("POST", "/v1/tax/notices", case); n = (body or {}).get("notice", {})
ok("register from intake -> 201, intake stored", s == 201 and n["intake"]["fileId"] == fid and n["intake"]["checkpoint"]["by"] == "Arjun CA" and len(n["issues"]) == 3, s)
ok("timeline records the checkpoint", "confirmed by Arjun CA" in n["timeline"][0]["text"] and "notice-142.txt" in n["timeline"][0]["text"], n.get("timeline"))
s, body = a("PATCH", f"/v1/tax/notices/{n['id']}", {"intake": {**intake, "checkpoint": {**intake["checkpoint"], "identity": False}}}); ok("patch cannot store an unconfirmed intake", s == 400, s)
print(f"\n{sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
