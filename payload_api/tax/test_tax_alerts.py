# CA-12 core rule: deadline reminders for open tax notices (once per notice per day, firm-scoped) + case alert links.
import json, os, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787"); results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    o = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(m, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=m)
        try: resp = o.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"al+{ts}@helm.local", "name": "Alert CA"}); b("POST", "/v1/auth/dev-session", {"email": f"al2+{ts}@helm.local", "name": "Other CA"})
day = lambda d: (datetime.date.today() + datetime.timedelta(days=d)).isoformat()
mk = lambda c, ref, dl: c("POST", "/v1/tax/notices", {"ref": ref, "client": "Spice Route Foods", "dept": "GST", "section": "73", "period": "2023-24", "deadline": dl, "priority": "High", "issues": []})[1]["notice"]["id"]
soon, late, far = mk(a, f"AL-S-{ts[-6:]}", day(1)), mk(a, f"AL-L-{ts[-6:]}", day(-2)), mk(a, f"AL-F-{ts[-6:]}", day(30))
other = mk(b, f"AL-O-{ts[-6:]}", day(1))
s, r = a("POST", "/v1/tax/notices/deadline-scan"); ok("scan alerts due-soon and overdue only", s == 200 and r["sent"] == 2, r)
al = {x.get("noticeId"): x for x in a("GET", "/v1/notifications")[1]["notifications"] if "New notice" not in x["title"]}
ok("due-soon alert links its case", soon in al and "Due" in al[soon]["title"], al.get(soon))
ok("overdue alert says overdue", late in al and "overdue since" in al[late]["title"], al.get(late))
ok("far deadline not alerted", far not in al)
ok("other firm's notice not in my alerts", other not in al)
ok("second scan the same day sends nothing", a("POST", "/v1/tax/notices/deadline-scan")[1]["sent"] == 0)
tl = a("GET", f"/v1/tax/notices/{soon}")[1]["notice"]["timeline"]
ok("reminder recorded on the case timeline", any("Reminder: deadline" in t["text"] for t in tl))
ok("needs sign-in", client()("POST", "/v1/tax/notices/deadline-scan")[0] == 401)
print(f"\n{sum(results)}/{len(results)} passed"); raise SystemExit(0 if all(results) else 1)
