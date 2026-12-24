# Preliminary feedback: judges sign in without an account (demo session), send testimonials/issues/ideas with an optional
# screenshot; the owner reads results with FEEDBACK_ADMIN_KEY. Run against an API started with FEEDBACK_ADMIN_KEY=--key value.
import base64, json, sys, http.cookiejar, urllib.request as ur, urllib.error
BASE = "http://localhost:8787"; KEY = "test-feedback-key-123"
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1].rstrip("/")
    if a_.startswith("--key="): KEY = a_.split("=", 1)[1]
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:300]}" if detail and not cond else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None, headers=None, raw=False):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **(headers or {})}, method=method)
        try:
            resp = opener.open(r, timeout=60); data = resp.read()
            return resp.status, (data if raw else (json.loads(data) if data else None)), resp.headers
        except urllib.error.HTTPError as e:
            data = e.read()
            try: return e.code, json.loads(data) if data else None, e.headers
            except Exception: return e.code, None, e.headers
    return req
PNG = base64.b64encode(bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1f6c8a30000000049454e44ae426082")).decode()
anon, judge = client(), client()
base = {"kind": "testimonial", "name": "Judge One", "email": "Judge.One@Example.com", "rating": 5, "message": "Very clear workflow cards, I understood it in 2 minutes.", "page": "workflows", "mayPublish": True}

s, o, _ = anon("POST", "/v1/feedback", base); ok("not signed in -> 401", s == 401, s)
s, o, _ = judge("POST", "/v1/auth/demo-session", {"role": "broker"}); ok("judge signs in without an account (demo)", s == 200 and o["user"]["id"] == "usr_demo_broker", (s, o))
s, o, _ = judge("POST", "/v1/feedback", base); T = (o or {}).get("feedback", {})
ok("testimonial saved with rating, role, lowercased email", s == 201 and T["rating"] == 5 and T["role"] == "broker" and T["email"] == "judge.one@example.com" and T["mayPublish"] is True, (s, o))
s, o, _ = judge("POST", "/v1/feedback", {**base, "kind": "issue", "rating": 4, "mayPublish": True, "message": "Map did not load on the dashboard", "image": f"data:image/png;base64,{PNG}"}); I = (o or {}).get("feedback", {})
ok("issue with screenshot saved; rating/publish ignored for issues", s == 201 and I["hasImage"] and I["rating"] is None and I["mayPublish"] is False, (s, o))
s, o, _ = judge("POST", "/v1/feedback", {**base, "kind": "idea", "rating": None, "phone": "+971 50 123 4567", "message": "Add Arabic listing text"}); ok("idea with phone", s == 201 and o["feedback"]["phone"] == "+971 50 123 4567", (s, o))
s, _, _ = judge("POST", "/v1/feedback", {**base, "email": "not-an-email"}); ok("invalid email -> 400", s == 400, s)
s, _, _ = judge("POST", "/v1/feedback", {**base, "name": " "}); ok("missing name -> 400", s == 400, s)
s, _, _ = judge("POST", "/v1/feedback", {**base, "message": "x"}); ok("empty message -> 400", s == 400, s)
s, _, _ = judge("POST", "/v1/feedback", {**base, "phone": "<script>"}); ok("bad phone -> 400", s == 400, s)
s, o, _ = judge("POST", "/v1/feedback", {**base, "image": "data:image/png;base64," + base64.b64encode(b"<html>not an image</html>").decode()}); ok("fake image refused", s == 400 and o["error"]["code"] == "image_invalid", (s, o))
s, o, _ = judge("POST", "/v1/feedback", {**base, "image": f"data:image/jpeg;base64,{PNG}"}); ok("type mismatch refused", s == 400, (s, o))
s, o, _ = judge("POST", "/v1/feedback", {**base, "image": "data:image/svg+xml;base64,PHN2Zz4="}); ok("SVG refused", s == 400, (s, o))
s, o, _ = judge("POST", "/v1/feedback", {**base, "extra": 1}); ok("unknown field refused", s == 400, s)
s, o, _ = judge("GET", "/v1/feedback/mine?email=judge.one@example.com"); ok("judge sees own feedback", s == 200 and len(o["feedback"]) >= 3, (s, o))

s, o, _ = judge("POST", "/v1/feedback", {**base, "audience": "judge"}); ok("judge cannot send a testimonial", s == 400 and o["error"]["code"] == "testimonial_users_only", (s, o))
s, o, _ = judge("POST", "/v1/feedback", {**base, "audience": "judge", "kind": "idea", "mayPublish": True, "message": "Show the AML step earlier in the demo"}); J = (o or {}).get("feedback", {})
ok("judge idea saved as judge, private", s == 201 and J["audience"] == "judge" and J["mayPublish"] is False, (s, o))
ok("users are the default audience", T["audience"] == "user")
s, o, _ = judge("POST", "/v1/feedback", {**base, "audience": "admin"}); ok("unknown audience refused", s == 400, s)
s, o, _ = anon("GET", "/v1/feedback/admin"); ok("results without key -> 401", s == 401, (s, o))
s, o, _ = anon("GET", "/v1/feedback/admin", headers={"X-Feedback-Key": "wrong-key-wrong-key"}); ok("wrong key -> 401", s == 401, s)
s, o, _ = judge("GET", "/v1/feedback/admin"); ok("a signed-in judge cannot read results", s == 401, s)
s, o, _ = anon("GET", "/v1/feedback/admin", headers={"X-Feedback-Key": KEY}); ids = [f["id"] for f in (o or {}).get("feedback", [])]
ok("owner reads results + summary with key", s == 200 and T["id"] in ids and I["id"] in ids and o["summary"]["byKind"]["issue"] >= 1 and o["summary"]["averageRating"] is not None, (s, o and o.get("summary")))
ok("results never include raw image data", s == 200 and all("image" not in f for f in o["feedback"]))
s, o, _ = anon("GET", "/v1/feedback/admin?audience=judge", headers={"X-Feedback-Key": KEY}); ok("filter judges only; summary counts both groups", s == 200 and o["feedback"] and all(f["audience"] == "judge" for f in o["feedback"]) and o["summary"]["judges"] >= 1 and o["summary"]["users"] >= 1, (s, o and o.get("summary")))
s, o, _ = anon("GET", "/v1/feedback/admin?kind=testimonial", headers={"X-Feedback-Key": KEY}); ok("every testimonial comes from a user", s == 200 and all(f["audience"] == "user" for f in o["feedback"]), s)
s, o, _ = anon("GET", "/v1/feedback/admin?kind=testimonial", headers={"X-Feedback-Key": KEY}); ok("filter by type", s == 200 and all(f["kind"] == "testimonial" for f in o["feedback"]), s)
s, body, h = anon("GET", f"/v1/feedback/admin/{I['id']}/image", headers={"X-Feedback-Key": KEY}, raw=True)
ok("screenshot served as real PNG with nosniff", s == 200 and body[:8] == bytes.fromhex("89504e470d0a1a0a") and h.get("Content-Type") == "image/png" and h.get("X-Content-Type-Options") == "nosniff", (s, h and h.get("Content-Type")))
s, _, _ = anon("GET", f"/v1/feedback/admin/{I['id']}/image"); ok("screenshot needs the key", s == 401, s)
s, o, _ = anon("PATCH", f"/v1/feedback/admin/{I['id']}", {"status": "planned"}, headers={"X-Feedback-Key": KEY}); ok("owner marks status", s == 200 and o["feedback"]["status"] == "planned", (s, o))
s, o, _ = anon("PATCH", f"/v1/feedback/admin/{I['id']}", {"status": "deleted"}, headers={"X-Feedback-Key": KEY}); ok("unknown status refused", s == 400, s)
s, _, _ = judge("POST", "/v1/feedback", {**base, "kind": "issue", "message": '=HYPERLINK("http://evil","x") and "quotes", commas'})
s, body, h = anon("GET", "/v1/feedback/admin/export.csv", headers={"X-Feedback-Key": KEY}, raw=True); txt = body.decode("utf-8-sig") if s == 200 else ""
ok("CSV export: header, all rows, download name", s == 200 and txt.startswith("createdAt,audience,kind,rating") and "judge.one@example.com" in txt and "helmui-feedback-" in (h.get("Content-Disposition") or ""), (s, h and h.get("Content-Disposition")))
ok("CSV export: formulas neutralised, quotes escaped", "\"'=HYPERLINK(\"\"http://evil\"\"" in txt, txt[-300:])
s, _, _ = anon("GET", "/v1/feedback/admin/export.csv"); ok("CSV export needs the key", s == 401, s)
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
