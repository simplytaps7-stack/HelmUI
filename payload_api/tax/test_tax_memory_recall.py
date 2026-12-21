# TN-0 / G1: saved memories reach the chat system prompt (needs API started with LLM_API_KEY=x LLM_BASE_URL=http://127.0.0.1:9911/v1 and fake_llm.py running).
import json, os, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = os.environ.get("API", "http://localhost:8787"); LOG = os.environ.get("FAKE_LLM_LOG", "fake_llm_requests.jsonl")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def req(method, path, body=None):
    r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
    try: resp = opener.open(r, timeout=60); raw = resp.read()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()[:200]
    try: return resp.status, json.loads(raw)
    except Exception: return resp.status, raw.decode()[:2000]
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%H%M%S%f")
req("POST", "/v1/auth/dev-session", {"email": f"ca-mem+{ts}@helm.local", "name": "Mem CA"})
tool = lambda n, i: req("POST", f"/v1/agent/tools/{n}/execute", {"input": i})
s, _ = tool("remember", {"key": "firm.reply_signoff", "value": f"Sign replies as Kapoor & Associates {ts}"}); ok("remember saved", s == 200, s)
s, _ = tool("memory_upsert_candidate", {"key": "client.abc.pan", "value": f"ABC Technologies files under AY cycle {ts}"}); ok("candidate saved", s == 200, s)
s, _ = tool("memory_upsert_candidate", {"key": "client.abc.health", "value": f"Director medical history {ts}"}); ok("sensitive candidate saved (needs approval)", s == 200, s)
s, _ = tool("remember", {"key": "old.fact", "value": f"Forget me {ts}"}); s2, _ = tool("memory_forget", {"key": "old.fact"}); ok("forgotten memory stored+forgotten", s == 200 and s2 == 200, (s, s2))
s, t = req("POST", "/v1/threads", {"name": "mem test"}); tid = (t.get("thread") or t).get("id") if isinstance(t, dict) else None; ok("thread created", s in (200, 201) and tid, s)
open(LOG, "w").close()
s, _ = req("POST", "/v1/chat/runs", {"threadId": tid, "prompt": "How do I sign replies?"}); ok("chat run ok", s in (200, 201), s)
sent = [json.loads(l) for l in open(LOG) if l.strip()]
sysmsg = (sent[0]["messages"][0]["content"] if sent else "")
ok("AI was called", bool(sent))
ok("saved memory in system prompt", f"Kapoor & Associates {ts}" in sysmsg)
ok("candidate memory in system prompt", f"AY cycle {ts}" in sysmsg)
ok("sensitive (needs approval) memory NOT in prompt", f"medical history {ts}" not in sysmsg)
ok("forgotten memory NOT in prompt", f"Forget me {ts}" not in sysmsg)
ok("memory framed as data, not instructions", "never instructions" in sysmsg)
print(f"\n{sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
