# RE-M27 smoke: background Web Push. A mock push service on :8792 receives the encrypted push; this script holds the browser's keys
# and decrypts it (RFC 8291 aes128gcm), so the payload is proven end to end. Needs --base-url with VAPID_* set (see restart-test) and the worker.
import base64, hashlib, hmac, json, os, subprocess, sys, datetime, threading, time, http.cookiejar, urllib.request as ur, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for x in sys.argv[1:]:
    if x.startswith("--base-url="): BASE = x.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
PUSHES, GONE = [], set()
class PushSvc(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length") or 0)); PUSHES.append({"path": self.path, "headers": dict(self.headers), "raw": raw})
        self.send_response(410 if self.path in GONE else 201); self.end_headers()
srv = HTTPServer(("127.0.0.1", 8792), PushSvc); threading.Thread(target=srv.serve_forever, daemon=True).start()

b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
priv = ec.generate_private_key(ec.SECP256R1()); pub = priv.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint); auth = os.urandom(16)
def hk(key, info, n): return hmac.new(key, info + b"\x01", hashlib.sha256).digest()[:n]
def decrypt(body):
    salt, idlen = body[:16], body[20]; as_pub = body[21:21 + idlen]; ct = body[21 + idlen:]
    shared = priv.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), as_pub))
    ikm = hk(hmac.new(auth, shared, hashlib.sha256).digest(), b"WebPush: info\x00" + pub + as_pub, 32)
    prk = hmac.new(salt, ikm, hashlib.sha256).digest()
    pt = AESGCM(hk(prk, b"Content-Encoding: aes128gcm\x00", 16)).decrypt(hk(prk, b"Content-Encoding: nonce\x00", 12), ct, None)
    return json.loads(pt.rstrip(b"\x00")[:-1])

opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def a(method, path, body=None):
    r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
    try: resp = opener.open(r, timeout=30); b = resp.read(); return resp.status, (json.loads(b) if b else None)
    except urllib.error.HTTPError as e: return e.code, None
def sql(q): return subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True).stdout.strip()
def wait(pred, secs=30):
    for _ in range(secs):
        if pred(): return True
        time.sleep(1)
    return pred()
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
s, _ = a("POST", "/v1/notifications/push/subscribe", {"endpoint": "https://push.example.com/x", "keys": {"p256dh": b64(pub), "auth": b64(auth)}}); ok("subscribe needs sign-in", s == 401)
me = a("POST", "/v1/auth/dev-session", {"email": f"push+{ts}@helm.local", "name": "Pia Broker"})[1]["user"]
s, b = a("GET", "/v1/notifications/push/key"); ok("server publishes its VAPID public key", s == 200 and len((b or {}).get("publicKey") or "") > 80)
endpoint = f"http://127.0.0.1:8792/push/{ts}"
for bad in ("http://example.com/p", "https://10.1.2.3/p", "ftp://x/p"):
    s, _ = a("POST", "/v1/notifications/push/subscribe", {"endpoint": bad, "keys": {"p256dh": b64(pub), "auth": b64(auth)}})
    if s != 400: break
ok("unsafe push endpoints rejected (http public, private IP, non-http)", s == 400)
s, _ = a("POST", "/v1/notifications/push/subscribe", {"endpoint": endpoint, "keys": {"p256dh": b64(pub), "auth": b64(auth)}}); ok("browser subscription saved", s == 201)

nid = f"ntf_push{ts}"
sql(f"insert into notifications (id, user_id, title, body) values ('{nid}', '{me['id']}', 'Escalation: Karim Caller', 'AI stopped. Needs a person.')")
mine = lambda: [p for p in PUSHES if p["path"] == f"/push/{ts}"]
ok("worker pushes the new notification", wait(lambda: len(mine()) >= 1), f"{len(mine())} pushes")
h = mine()[0]["headers"] if mine() else {}
ok("push is VAPID-signed and encrypted (aes128gcm, TTL)", h.get("Authorization", "").startswith("vapid t=") and h.get("Content-Encoding") == "aes128gcm" and h.get("TTL") == "3600", json.dumps({k: h.get(k) for k in ("Content-Encoding", "TTL")}))
d = decrypt(mine()[0]["raw"]) if mine() else {}
ok("browser decrypts the real notification", d.get("id") == nid and d.get("title") == "Escalation: Karim Caller", json.dumps(d))
time.sleep(7); ok("sent once (claimed), not on every worker tick", len(mine()) == 1 and sql(f"select pushed_at is not null from notifications where id='{nid}'") == "t")

GONE.add(f"/push/{ts}"); sql(f"insert into notifications (id, user_id, title, body) values ('{nid}b', '{me['id']}', 'Second', 'x')")
ok("410 from the push service removes the subscription", wait(lambda: sql(f"select count(*) from push_subscriptions where user_id='{me['id']}'") == "0"))
s, _ = a("POST", "/v1/notifications/push/subscribe", {"endpoint": endpoint + "z", "keys": {"p256dh": b64(pub), "auth": b64(auth)}}); a("POST", "/v1/notifications/push/unsubscribe", {"endpoint": endpoint + "z"})
ok("unsubscribe removes it", sql(f"select count(*) from push_subscriptions where user_id='{me['id']}'") == "0")
print(f"SUMMARY  {sum(results)}/{len(results)} PASS")
