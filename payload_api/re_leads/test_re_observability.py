# RE-M19 smoke: lead_chat.md §11 read-only observability tools over a real lead workflow run.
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
a("POST", "/v1/auth/dev-session", {"email": f"ob-a+{ts}@helm.local", "name": "Obi Broker"}); b("POST", "/v1/auth/dev-session", {"email": f"ob-b+{ts}@helm.local", "name": "Other"})
a("PATCH", "/v1/re/settings", {"sendStartHour": 0, "sendEndHour": 24})
def tool(c, name, inp):
    s, o = c("POST", f"/v1/agent/tools/{name}/execute", {"input": inp}); return s, ((o or {}).get("output") if s == 200 else o) or {}
L = a("POST", "/v1/re/leads", {"name": "Olga Obs", "email": f"olga+{ts}@example.com", "interest": "villa", "consent": "opted_out"})[1]["lead"]
TH = a("POST", "/v1/threads", {"name": "ob"})[1]["thread"]["id"]
def run(p):
    o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": p})[1]; rid = re.search(r"wfr_[a-z0-9]+", o["message"]["text"]).group(0)
    for _ in range(60):
        if sql(f"select status from workflow_runs where id='{rid}'") in ("failed", "succeeded"): break
        time.sleep(0.5)
    return rid
RUN = run("run A2 for Olga Obs")
s, o = tool(a, "run_timeline_get", {"runId": RUN}); ok("run_timeline_get: events + steps + honest model note", s == 200 and any(e["event"] == "run.succeeded" for e in o["timeline"]) and "no model calls" in o["modelUsage"]["note"], s)
s, o = tool(b, "run_timeline_get", {"runId": RUN}); ok("timeline is owner-scoped", s == 404, s)
s, o = tool(a, "tool_call_log_get", {"runId": RUN}); ok("tool_call_log_get for the run lists resolve + checklist", s == 200 and {c["tool"] for c in o["calls"]} >= {"lead_resolve", "lead_missing_questions"}, o)
s, o = tool(a, "audit_event_search", {"leadId": L["id"]}); ok("audit_event_search by lead finds the checklist entry", s == 200 and any("Qualification checklist" in x["title"] for x in o["activity"]), o)
s, o = tool(a, "audit_event_search", {"runId": RUN}); ok("audit_event_search by run returns run events", len(o["runEvents"]) >= 3, len(o.get("runEvents", [])))
tool(a, "lead_send_message", {"leadId": L["id"], "body": "Hello there, quick update on villas."})
s, o = tool(a, "hachi_safety_log_get", {"days": 1}); ok("hachi_safety_log_get counts the consent block", s == 200 and o["blocked"] >= 1 and o["blockedByCheck"].get("consent", 0) >= 1, o)
s, o = tool(a, "model_call_log_get", {"days": 1}); ok("model_call_log_get returns totals (no calls for this user)", s == 200 and o["calls"] == 0 and o["tokens"] == 0, o)
tool(a, "improvement_observe_runs", {"days": 1})
s, o = tool(a, "improvement_event_get", {"days": 1}); ok("improvement_event_get shows the observe step", s == 200 and any(e["step"] == "observe" for e in o["events"]), o)
s, o = a("GET", f"/v1/workflow-runs/{RUN}/audit"); ok("audit route unchanged after refactor", s == 200 and o["audit"]["run"]["id"] == RUN, s)
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
