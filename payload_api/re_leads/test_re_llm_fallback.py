"""M30: LLM fallback chain — primary provider fails (500) -> separate fallback provider answers; ledger marks 'fallback'.
Runs aiComplete in a tsx subprocess against two local mock providers. Needs Postgres (DATABASE_URL)."""
import http.server, json, os, subprocess, threading, sys
API = os.path.join(os.path.dirname(__file__), "../../apps/api")
hits = {"p": 0, "f": 0}
def mock(tag, ok):
    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def do_POST(self):
            n = int(self.headers.get("content-length") or 0); body = json.loads(self.rfile.read(n) or b"{}")
            hits[tag] += 1; hits[tag + "_model"] = body.get("model"); hits[tag + "_auth"] = self.headers.get("authorization")
            if not ok: self.send_response(500); self.end_headers(); self.wfile.write(b'{"error":{"message":"down"}}'); return
            out = {"id": "x", "object": "chat.completion", "created": 0, "model": body.get("model"),
                   "choices": [{"index": 0, "message": {"role": "assistant", "content": "from-" + tag}, "finish_reason": "stop"}],
                   "usage": {"prompt_tokens": 7, "completion_tokens": 3, "total_tokens": 10}}
            b = json.dumps(out).encode(); self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(b)
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=s.serve_forever, daemon=True).start(); return s.server_address[1]
pp, fp = mock("p", False), mock("f", True)
script = """
import { aiComplete, aiChain } from './src/lib/ai.ts'; import { isFreeModelRoute, missingConfig } from './src/config/env.ts';
import { getDb } from './src/db/client.ts'; import { sql } from 'drizzle-orm';
const u = (await getDb().execute(sql`select id from users limit 1`) as any).rows?.[0]?.id ?? (await getDb().execute(sql`select id from users limit 1`) as any)[0]?.id;
const r = await aiComplete({ messages: [{ role: 'user', content: 'hi' }] }, { userId: u, purpose: 'm30_test' });
const led = await getDb().execute(sql`select model, outcome, total_tokens from ai_usage where purpose='m30_test' order by created_at desc limit 2`) as any;
const free = ['kilo-auto/free', 'meta-llama/llama-3.3-70b-instruct:free', 'x/free-tier', 'openai/gpt-oss-120b', 'freedom-7b', 'main-model'].map(isFreeModelRoute);
console.log(JSON.stringify({ free, freeWarn: missingConfig().some((m) => /free AI route/.test(m.effect)), text: r.choices[0].message.content, modelUsed: r.modelUsed, chain: aiChain(), ledger: led.rows ?? led }));
process.exit(0);
"""
env = dict(os.environ, LLM_API_KEY="primary-test", LLM_BASE_URL=f"http://127.0.0.1:{pp}/v1", LLM_MODEL="main-model",
           LLM_FALLBACK_MODEL="backup-model", LLM_FALLBACK_API_KEY="fallback-test", LLM_FALLBACK_BASE_URL=f"http://127.0.0.1:{fp}/v1",
           AI_MAX_RETRIES="0", NODE_USE_ENV_PROXY="", NO_PROXY="127.0.0.1,localhost", no_proxy="127.0.0.1,localhost")
# A temporary .mts file (not `tsx --input-type=module -e`, which newer tsx versions refuse).
tmp = os.path.join(API, f".llm-fallback-check-{os.getpid()}.mts")
with open(tmp, "w") as fh: fh.write(script)
try: out = subprocess.run(["npx", "tsx", tmp], cwd=API, env=env, capture_output=True, text=True, timeout=120)
finally: os.remove(tmp)
line = [l for l in out.stdout.splitlines() if l.startswith("{")]
if not line: print(out.stdout[-2000:], out.stderr[-2000:]); sys.exit(1)
d = json.loads(line[-1]); ok = 0; checks = [
 ("free-route detector: free routes flagged, paid/plain names not", d["free"] == [True, True, True, False, False, False]),
 ("no free-route warning for a paid model", d["freeWarn"] is False),
 ("primary tried with main model", hits["p"] >= 1 and hits.get("p_model") == "main-model"),
 ("primary got primary key", hits.get("p_auth") == "Bearer primary-test"),
 ("fallback provider answered", d["text"] == "from-f" and hits["f"] == 1),
 ("fallback got its own key", hits.get("f_auth") == "Bearer fallback-test"),
 ("modelUsed = fallback model", d["modelUsed"] == "backup-model"),
 ("chain reports separate fallback", d["chain"]["fallback"] == {"model": "backup-model", "provider": "separate"}),
 ("ledger: fallback row with tokens", any(r["outcome"] == "fallback" and r["total_tokens"] == 10 for r in d["ledger"])),
 ("ledger: primary error row", any(r["outcome"] == "error" and r["model"] == "main-model" for r in d["ledger"])),
 ("chain never exposes keys", "test" not in json.dumps(d["chain"])),
]
for n, c in checks: print(("PASS" if c else "FAIL"), n); ok += c
print(f"SUMMARY  {ok}/{len(checks)} {'PASS' if ok == len(checks) else 'FAIL'}"); sys.exit(0 if ok == len(checks) else 1)
