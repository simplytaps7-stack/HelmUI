# Start-here guide: finished example, 12 practice steps in order, reset / remove, isolation, and no effect on the person's own cases.
import os, json, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787"); results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:900]}" if not cond else ""))
def client():
    o = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(m, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=m)
        try: resp = o.open(r, timeout=90); d = resp.read(); return resp.status, json.loads(d) if d else None
        except urllib.error.HTTPError as e:
            d = e.read()
            try: return e.code, json.loads(d)
            except Exception: return e.code, None
    return req
ts = datetime.datetime.now().strftime("%Y%m%d%H%M%S%f"); J = "/v1/tax/journey"
a, b = client(), client()
for c, n in ((a, "a"), (b, "b")): c("POST", "/v1/auth/demo-session", {"role": "agent", "guestKey": f"journey-{ts}-{n*8}"})
day = datetime.date.today().isoformat()
own = a("POST", "/v1/tax/notices", {"ref": "MINE-1", "client": "My real client", "dept": "GST", "section": "73", "period": "2023-24", "deadline": day, "priority": "Normal", "issues": []})[1]["notice"]["id"]
ok("starts empty, step 1 is next", a("GET", J)[1] == {"finished": None, "practice": None, "next": 1, "link": None, "preparing": False}, a("GET", J))
t = time.time(); s, st = a("POST", J + "/start", {}); print(f"      example ready in {time.time()-t:.1f}s")
ok("finished example built", s == 201 and st["finished"], st)
case = lambda i, c=a: c("GET", f"/v1/tax/notices/{i}")[1]["notice"]
f = case(st["finished"])
ok("every step has data: explanation, documents, comparison, law, draft, approval, submission, outcome", f["brief"]["acceptedBy"] and len(f["evidence"]) == 6 and all(e["verification"] == "Verified" for e in f["evidence"]) and all(r["explanation"] for r in f["reconcile"]) and f["strategy"]["validatedBy"] and all(l["status"] == "Verified" for l in f["legal"]) and all(c["ok"] for c in f["draft"]["checks"]) and f["draft"]["validation"]["ready"] and not f["approval"].get("exception") and f["submission"]["ackNumber"] == "SAMPLE-ACK-0001" and f["status"] == "Closed", {k: f.get(k) for k in ("status", "evidence", "reconcile", "approval", "legal")})
days = sorted({e["at"][:10] for e in f["timeline"]}); ok("its timeline reads like a real month", len(days) >= 8 and f["submission"]["submittedOn"] < f["deadline"], days)
ok("no alert noise from it", not [n for n in a("GET", "/v1/notifications")[1]["notifications"] if n.get("noticeId") == f["id"] and not n["read"]])
ok("start again changes nothing", a("POST", J + "/start", {})[1]["finished"] == st["finished"])
ok("steps go in order", a("POST", J + "/step", {"step": 5})[0] == 409)
for k in range(1, 13):
    s, st = a("POST", J + "/step", {"step": k}); ok(f"practice step {k}", s == 200 and st["next"] == k + 1, (s, st))
    if k == 5: ok("client page opens from the guide", client()("GET", "/v1/tax/requests/" + st["link"].split("/")[-1])[1]["request"]["explanation"])
    if k == 8: ok("draft waits for approval", case(st["practice"])["status"] == "Pending approval", [c for c in case(st["practice"])["draft"]["validation"]["checks"] if not c["ok"]])
ok("no step 13", a("POST", J + "/step", {"step": 12})[0] == 409)
ok("other guest sees none of it", b("GET", J)[1]["finished"] is None and not b("GET", "/v1/tax/notices")[1]["notices"])
st = a("POST", J + "/start", {"reset": True})[1]; ok("reset: practice starts over, example back", st["next"] == 1 and st["finished"] and st["practice"] is None, st)
# a step done by hand on the case screens moves the guide on
p = a("POST", J + "/step", {"step": 1})[1]["practice"]; a("POST", f"/v1/tax/notices/{p}/explain", {}); a("POST", f"/v1/tax/notices/{p}/explain/accept", {"simple": "x", "professional": "y"})
ok("work done by hand counts", a("GET", J)[1]["next"] == 3, a("GET", J)[1])
st = a("DELETE", J)[1]; left = a("GET", "/v1/tax/notices")[1]["notices"]
ok("remove leaves only the person's own case", st["finished"] is None and [n["id"] for n in left] == [own] and not a("GET", "/v1/files")[1]["files"], (st, len(left), a("GET", "/v1/files")[1]))
ok("needs sign-in", client()("GET", J)[0] == 401)
print(f"\n{sum(results)}/{len(results)} passed"); raise SystemExit(0 if all(results) else 1)
