# Legal audit P3: download my data, delete my account, uploads that cannot run as pages, browser protection headers.
import base64, http.cookiejar, io, json, os, time, datetime, urllib.request as ur, urllib.error, zipfile
BASE = os.environ.get("API", "http://localhost:8787"); results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    op = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def rq(m, p, b=None, raw=False):
        r = ur.Request(BASE + p, data=None if b is None else json.dumps(b).encode(), headers={"Content-Type": "application/json"}, method=m)
        try: x = op.open(r, timeout=60)
        except urllib.error.HTTPError as e: x = e
        d = x.read(); return (x.status, d, x.headers) if raw else (x.status, json.loads(d or b"null"))
    return rq
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%H%M%S%f"); a, other = client(), client()
mail = f"bye+{ts}@helm.local"
a("POST", "/v1/auth/dev-session", {"email": mail, "name": "Bye CA"}); other("POST", "/v1/auth/dev-session", {"email": f"stay+{ts}@helm.local", "name": "Stay CA"})
b64 = lambda s: base64.b64encode(s.encode()).decode()
up = lambda c, name, mime, text: c("POST", "/v1/files/upload", {"name": name, "mimeType": mime, "contentBase64": b64(text)})
fid = up(a, "Kassenbuch ₹ 2025.txt", "text/plain", "Cash book 18,40,000")[1]["file"]["id"]; keep = up(other, "keep.txt", "text/plain", "keep")[1]["file"]["id"]
# uploads
html = up(a, "page.html", "text/html", "<script>alert(1)</script>")[1]["file"]["id"]; s, d, h = a("GET", f"/v1/files/{html}/content", raw=True)
ok("uploaded HTML is shown as text and sandboxed", h["Content-Type"].startswith("text/plain") and h["Content-Security-Policy"] == "sandbox" and h["X-Content-Type-Options"] == "nosniff", dict(h))
ok("mislabelled PDF refused", up(a, "x.pdf", "application/pdf", "<script>")[0] == 415); ok("program refused", up(a, "x.bin", "application/octet-stream", "MZ program")[0] == 415)
pdf = up(a, "x.pdf", "application/pdf", "%PDF-1.4\n%%EOF")[1]["file"]["id"]; s, _, h = a("GET", f"/v1/files/{pdf}/content", raw=True); ok("PDF still opens in the browser", s == 200 and h["Content-Type"] == "application/pdf" and h["Content-Disposition"].startswith("inline") and not h["Content-Security-Policy"])
s, _, h = a("GET", "/v1/health", raw=True); ok("protection headers, framework not named", h["X-Frame-Options"] == "SAMEORIGIN" and h["Referrer-Policy"] and not h["X-Powered-By"])
# example cases give the account records in many tables
a("POST", "/v1/tax/journey/start", {})
for _ in range(60):
    if not a("GET", "/v1/tax/journey")[1].get("preparing"): break
    time.sleep(.5)
cases = a("GET", "/v1/tax/notices")[1]["notices"]; ok("account has cases", len(cases) >= 1, len(cases))
s, d, h = a("GET", "/v1/me/export", raw=True); z = zipfile.ZipFile(io.BytesIO(d)); names = z.namelist(); data = json.loads(z.read("data.json"))
ok("export is a valid ZIP", s == 200 and z.testzip() is None and len(names) > 3, len(names))
ok("export has the file with its name and content", any(n.endswith("Kassenbuch ₹ 2025.txt") and z.read(n).decode() == "Cash book 18,40,000" for n in names), names[:3])
ok("export has cases and account, all files present", len(data["data"]["tax_notices"]) == len(cases) and data["data"]["users"][0]["email"] == mail and not data["filesNotIncluded"], list(data["data"]))
txt = json.dumps(data); ok("export has no tokens, hashes or other people's data", "token_hash" not in txt and "tokenHash" not in txt and "sessions" not in data["data"] and f"stay+{ts}" not in txt)
# delete
ok("signed-out visitor cannot export or delete", client()("GET", "/v1/me/export")[0] == 401 and client()("POST", "/v1/me/delete", {"confirm": "DELETE"})[0] == 401)
ok("delete needs the typed word", a("POST", "/v1/me/delete", {"confirm": "yes"})[0] == 400)
a("POST", "/v1/tax/firm/members", {"email": f"m+{ts}@helm.local", "role": "ca"}); s, b = a("POST", "/v1/me/delete", {"confirm": "DELETE"}); ok("firm with members is not deleted", s == 409 and b["error"]["code"] == "firm_has_members", b)
from urllib.parse import quote
a("DELETE", "/v1/tax/firm/members/" + quote(f"m+{ts}@helm.local"))
s, b = a("POST", "/v1/me/delete", {"confirm": "DELETE"}); ok("account deleted, signed out", s == 200 and a("GET", "/v1/me")[0] == 401, b)
a("POST", "/v1/auth/dev-session", {"email": mail, "name": "Bye CA"}); ok("same email starts empty", a("GET", "/v1/tax/notices")[1]["notices"] == [] and a("GET", f"/v1/files/{fid}/content")[0] == 404)
ok("other account untouched", other("GET", f"/v1/files/{keep}/content", raw=True)[1] == b"keep")
sh = client(); sh("POST", "/v1/auth/dev-session", {}); s, b = sh("POST", "/v1/me/delete", {"confirm": "DELETE"}); ok("shared demo account is protected", s == 409 and b["error"]["code"] == "shared_account", b)
print(f"\n{sum(results)}/{len(results)} passed"); raise SystemExit(0 if all(results) else 1)
