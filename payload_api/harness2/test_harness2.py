# Harness 2 self-improvement loop, end to end against a running API.
# Shows: practice run (no side effects) -> propose -> probe -> compose -> adopted draft -> human approve/publish,
# lessons carried to the next improvement, and the automatic loop after a failed run.
import json, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error

BASE = "http://localhost:8787"
for i, a in enumerate(sys.argv[1:]):
    if a.startswith("--base-url="): BASE = a.split("=", 1)[1].rstrip("/")
    if a == "--base-url" and len(sys.argv) > i + 2: BASE = sys.argv[i + 2].rstrip("/")

results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
jar = http.cookiejar.CookieJar(); opener = ur.build_opener(ur.HTTPCookieProcessor(jar))
def req(method, path, body=None):
    r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
    try:
        resp = opener.open(r, timeout=90); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else None
        except Exception: return e.code, {"raw": raw.decode(errors="ignore")}
def task_count():
    s, b = req("GET", "/v1/tasks"); return len((b or {}).get("tasks") or [])
def detail(sid):
    s, b = req("GET", f"/v1/procedure-skills/{sid}"); return b or {}
def version(d, n): return next((v for v in d.get("versions") or [] if v.get("version") == n), None)

ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
s, b = req("POST", "/v1/auth/dev-session", {"email": f"h2+{ts}@helm.local", "name": "H2"})
ok("dev session", s == 200, f"status={s}")
tasks_before = task_count()

# A flawed skill: misspelled tool, repeated read, and a data-changing step with no approval.
flawed = [
    {"id": "s1", "kind": "tool", "title": "List tasks", "tool": "list_tasks", "inputs": {}},
    {"id": "s2", "kind": "tool", "title": "List goals", "tool": "list_goal", "inputs": {}},
    {"id": "s3", "kind": "tool", "title": "List tasks again", "tool": "list_tasks", "inputs": {}},
    {"id": "s4", "kind": "tool", "title": "Create follow-up", "tool": "create_task", "inputs": {"title": f"H2 practice must not create this {ts}"}},
]
s, b = req("POST", "/v1/procedure-skills", {"name": f"H2 weekly review {ts}", "description": "Review tasks and goals, then add a follow-up.", "steps": flawed})
skill = (b or {}).get("skill") or {}; sid = skill.get("id")
ok("create flawed skill", s == 201 and sid, f"status={s} id={sid}")

s, b = req("POST", f"/v1/procedure-skills/{sid}/improve", {"k": 4})
imp = (b or {}).get("improvement") or {}
print("      baseline score:", imp.get("baseline", {}).get("score"))
for c in imp.get("candidates") or []: print(f"      probe {c['edit']:<20} score={c['score']:<5} helped={c['helped']}  ({c['reason']})")
if imp.get("composed"): print("      composed from", imp["composed"]["from"], "score", imp["composed"]["score"])
print("      best:", imp.get("best"), "| outcome:", imp.get("outcome"), "| new version:", imp.get("adoptedVersion"))
ok("improve call", s == 200 and imp.get("improvementId"), f"status={s}")
ok("practice run found the faults", any(t["outcome"] == "error" and t["stepId"] == "s2" for t in imp["baseline"]["trace"]) and any(t.get("unguarded") for t in imp["baseline"]["trace"]) and any(t.get("duplicate") for t in imp["baseline"]["trace"]))
ok("data-changing step simulated, not executed", next(t for t in imp["baseline"]["trace"] if t["stepId"] == "s4")["outcome"] == "simulated" and task_count() == tasks_before, f"tasks before={tasks_before} after={task_count()}")
helped = {c["edit"] for c in imp.get("candidates") or [] if c["helped"]}
ok("probes: each proposed edit improved behavior", {"fix_unknown_tool", "guard_side_effects", "dedupe_steps"} <= helped, str(sorted(helped)))
top_single = max(c["score"] for c in imp["candidates"])
ok("compose: combined edits score >= best single edit, best adopted", (imp.get("composed") or {}).get("score", -99) >= top_single and imp["best"]["score"] == max(top_single, imp["composed"]["score"]), f"composed={(imp.get('composed') or {}).get('score')} best_single={top_single} adopted_from={imp['best']['from']}")
ok("adopted as new version 2 awaiting review", imp.get("outcome") == "adopted_pending_review" and imp.get("adoptedVersion") == 2)

d = detail(sid); v2 = version(d, 2) or {}
steps2 = v2.get("steps") or []
print("      v2 steps:", [(x.get("tool"), x.get("requiresApproval")) for x in steps2])
ok("v2 fixed: right tool, no repeat, approval on change", [x.get("tool") for x in steps2] == ["list_tasks", "list_goals", "create_task"] and steps2[-1].get("requiresApproval") is True)
ok("v2 validated + practice-tested, NOT live", v2.get("status") == "tested" and (d.get("skill") or {}).get("activeVersion") is None, f"v2={v2.get('status')} active={(d.get('skill') or {}).get('activeVersion')}")
ok("improvement recorded with evidence", any(r.get("status") == "harness2" and (r.get("metadata") or {}).get("improvementId") == imp.get("improvementId") for r in d.get("runs") or []))

# Human gate: approve + publish v2.
s1, _ = req("POST", f"/v1/procedure-skills/{sid}/versions/2/approve", {})
s2, _ = req("POST", f"/v1/procedure-skills/{sid}/versions/2/publish", {})
ok("human approves and publishes v2", s1 == 200 and s2 == 200 and (detail(sid).get("skill") or {}).get("activeVersion") == 2, f"approve={s1} publish={s2}")

# Already good: nothing to adopt.
s, b = req("POST", f"/v1/procedure-skills/{sid}/improve", {})
imp2 = (b or {}).get("improvement") or {}
ok("good skill: no change adopted", imp2.get("outcome") == "no_improvement" and version(detail(sid), 3) is None, imp2.get("outcome"))

# Lessons carried across tasks.
s, b = req("GET", "/v1/procedure-skills/harness2/lessons")
lessons = b or {}
print("      lessons:", json.dumps(lessons.get("stats")), "order:", lessons.get("order"))
ok("lessons record what helped", (lessons.get("stats") or {}).get("fix_unknown_tool", {}).get("helped", 0) >= 1 and lessons.get("order", [""])[0] in helped)

# Automatic loop: a failed run on another flawed skill triggers improvement in the background.
s, b = req("POST", "/v1/procedure-skills", {"name": f"H2 inbox check {ts}", "description": "Check drafts and goals.", "steps": [
    {"id": "a1", "kind": "tool", "title": "Drafts", "tool": "list_draft", "inputs": {}},
    {"id": "a2", "kind": "tool", "title": "Goals", "tool": "list_goals", "inputs": {}}]})
sid2 = ((b or {}).get("skill") or {}).get("id")
s, b = req("POST", f"/v1/procedure-skills/{sid2}/runs", {"status": "failed", "skillVersion": 1, "error": "tool list_draft not found"})
auto = None
for _ in range(180):
    auto = next((r.get("metadata") for r in detail(sid2).get("runs") or [] if r.get("status") == "harness2"), None)
    if auto: break
    time.sleep(0.5)
ok("failed run triggers improvement automatically", auto and auto.get("trigger") == "failed_run" and auto.get("outcome") == "adopted_pending_review", json.dumps({k: (auto or {}).get(k) for k in ("trigger", "outcome", "adoptedVersion")}))
ok("loop used earlier lessons to order edits", auto and auto.get("editOrderUsed", [""])[0] in helped, str((auto or {}).get("editOrderUsed")))
s, b = req("POST", f"/v1/procedure-skills/{sid2}/runs", {"status": "failed", "skillVersion": 1, "error": "again"})
time.sleep(5)
ok("no pile-up while a draft awaits review", sum(1 for r in detail(sid2).get("runs") or [] if r.get("status") == "harness2") == 1)

print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
