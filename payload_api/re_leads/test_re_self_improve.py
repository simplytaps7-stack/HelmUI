# RE-M18 smoke: lead_chat.md §10 self-improvement tools: observe, diagnose, propose/probe/score (practice only), draft save,
# publish/rollback requests (never auto-publish), memory candidates (no secrets, sensitive needs approval, forget), eval cases + run,
# kill switch and owner scope. API on --base-url with the worker running.
import json, os, re, subprocess, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"; DB = os.environ.get("DATABASE_URL", "postgres://helm:helm@localhost:5432/helm")
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {str(detail)[:300]}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=120); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
def sql(q): return subprocess.run(["psql", DB, "-Atc", q], check=True, capture_output=True, text=True).stdout.strip()
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
A_ID = a("POST", "/v1/auth/dev-session", {"email": f"si-a+{ts}@helm.local", "name": "Sia Broker"})[1]["user"]["id"]
b("POST", "/v1/auth/dev-session", {"email": f"si-b+{ts}@helm.local", "name": "Other User"})
def tool(c, name, inp):
    s, o = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, ((o or {}).get("output") if s == 200 else o) or {}
TH = a("POST", "/v1/threads", {"name": "si"})[1]["thread"]["id"]
s, o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": "run A2 for Nobody Here"}); RUN = re.search(r"wfr_[a-z0-9]+", o["message"]["text"]).group(0)
for _ in range(60):
    if sql(f"select status from workflow_runs where id='{RUN}'") in ("failed", "succeeded"): break
    time.sleep(0.5)
PB = sql(f"select playbook_id from workflow_runs where id='{RUN}'")
ok("setup: a failed lead workflow run exists", sql(f"select status from workflow_runs where id='{RUN}'") == "failed", RUN)

s, o = tool(a, "improvement_observe_runs", {"days": 1}); ok("observe counts the failed run", s == 200 and o["failedRuns"] >= 1 and any(x["runId"] == RUN for x in o["samples"]), o)
s, o = tool(a, "improvement_diagnose", {"days": 1}); ok("diagnose classifies 'No lead named' as data", s == 200 and any(g["cause"] == "data" and g["count"] >= 1 for g in o["diagnosis"]), o)
before = sql(f"select count(*) from playbook_versions where playbook_id='{PB}'")
s, o = tool(a, "improvement_propose", {"runId": RUN}); ok("propose: practice scores, nothing saved", s == 200 and "baseline" in o and o["saved"] is False and sql(f"select count(*) from playbook_versions where playbook_id='{PB}'") == before, o)
s, o = tool(b, "improvement_propose", {"runId": RUN}); ok("other user cannot propose on my run", s == 404, s)
s, o = tool(a, "improvement_probe", {"playbookId": PB, "version": 1}); ok("probe v1: score + trace, practice note", s == 200 and isinstance(o["score"], (int, float)) and o["trace"], o)
s, o = tool(a, "improvement_score", {"playbookId": PB, "baseVersion": 1, "candidateVersion": 1}); ok("score same version: delta 0, keep baseline", s == 200 and o["delta"] == 0 and o["verdict"] == "keep baseline", o)
s, o = tool(a, "improvement_apply_draft", {"runId": RUN}); DRAFT = o.get("draftVersion")
ok("apply_draft never publishes", s == 200 and (DRAFT is None or sql(f"select status from playbook_versions where playbook_id='{PB}' and version={DRAFT}") == "draft") and sql(f"select status from playbook_versions where playbook_id='{PB}' and version=1") == "published", o)
# A draft to exercise publish request + rollback (made directly so the check does not depend on Harness finding an edit)
if not DRAFT:
    DRAFT = int(sql(f"select max(version) from playbook_versions where playbook_id='{PB}'")) + 1
    sql(f"insert into playbook_versions (id, playbook_id, user_id, version, name, description, status, steps, metadata, created_at) select 'pbv_t{ts}', playbook_id, user_id, {DRAFT}, name, description, 'draft', steps, '{{\"origin\":\"harness2\"}}'::jsonb, now() from playbook_versions where playbook_id='{PB}' and version=1")
s, o = tool(a, "improvement_publish_request", {"playbookId": PB, "version": DRAFT}); ok("publish request: pending + notification, still draft", s == 200 and o["status"] == "pending" and o["autoPublished"] is False and sql(f"select status from playbook_versions where playbook_id='{PB}' and version={DRAFT}") == "draft" and int(sql(f"select count(*) from notifications where user_id='{A_ID}' and metadata->>'requestId'='{o['requestId']}'")) == 1, o)
s, o = tool(a, "improvement_rollback", {"playbookId": PB, "version": 1}); ok("rollback of published v1 only files a request", s == 200 and o["rolledBack"] is False and sql(f"select status from playbook_versions where playbook_id='{PB}' and version=1") == "published", o)
s, o = tool(a, "improvement_rollback", {"playbookId": PB, "version": DRAFT}); ok("rollback of the draft archives it", s == 200 and o["rolledBack"] and sql(f"select status from playbook_versions where playbook_id='{PB}' and version={DRAFT}") == "archived", o)
s, o = tool(a, "improvement_publish_request", {"playbookId": PB, "version": 1}); ok("publish request for a published version -> 409", s == 409, s)

a("PATCH", "/v1/re/settings", {"paused": True})
s, o = tool(a, "improvement_propose", {"runId": RUN}); ok("kill switch pauses self-improvement", s == 409 and "paused" in json.dumps(o), (s, o))
a("PATCH", "/v1/re/settings", {"paused": False})

s, o = tool(a, "memory_upsert_candidate", {"key": "crm.api", "value": "api key sk-abcdef1234567890"}); ok("memory rejects secrets", s == 400 and "secret" in json.dumps(o), (s, o))
s, o = tool(a, "memory_upsert_candidate", {"key": "pref.channel", "value": "Clients reply faster on email before 10am", "provenance": ["lead_x"], "confidence": 0.7}); MEM = o.get("memoryId")
ok("memory candidate stored with provenance", s == 200 and o["status"] == "candidate", o)
s, o = tool(a, "memory_upsert_candidate", {"key": "pref.channel", "value": "Clients reply faster on email before 10am"}); ok("same memory -> duplicate, not stored twice", o.get("duplicate") is True, o)
s, o = tool(a, "memory_upsert_candidate", {"key": "pref.channel", "value": "Clients prefer WhatsApp"}); ok("different value -> conflict flagged", o.get("conflictsWith") == MEM, o)
s, o = tool(a, "memory_upsert_candidate", {"key": "client.passport", "value": "Ahmed passport is held by the agency"}); ok("sensitive class needs approval", o.get("status") == "needs_approval", o)
s, o = tool(a, "memory_dedupe_conflict", {}); ok("dedupe/conflict report lists pref.channel conflict", any(c["key"] == "pref.channel" for c in o["conflicts"]), o)
s, o = tool(a, "memory_forget", {"key": "pref.channel", "reason": "wrong"}); ok("forget erases values, keeps tombstone", o.get("forgotten") == 2 and sql(f"select detail from activity_entries where id='{MEM}'") == "[forgotten]", o)
s, o = tool(a, "memory_extract", {"days": 30}); ok("memory_extract runs on verified outcomes", s == 200 and "extracted" in o, o)

s, o = tool(a, "eval_case_create", {"name": "AED 12M budget (incident 2026-12-20)", "fn": "parseBudgetAed", "input": "AED 12M", "expect": 12000000, "source": "RE-M16 parser fix"}); ok("eval case from incident passes now", o.get("currentlyPasses") is True, o)
s, o = tool(a, "eval_case_create", {"name": "deliberately wrong", "fn": "classifyError", "input": "fetch failed", "expect": "data"}); ok("wrong expectation is reported as failing", o.get("currentlyPasses") is False and o["got"] == "provider", o)
s, o = tool(a, "eval_run", {}); ok("eval_run: 1 pass, 1 fail", o.get("total") == 2 and o["passed"] == 1, o)
s, o = tool(b, "eval_run", {}); ok("eval cases are owner-scoped", o.get("total") == 0, o)
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
