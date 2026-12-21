# RE approval mode ("Ask me before messaging a client"): A1 runs Received -> Understand -> Check -> Prepare -> Ask -> Execute,
# pauses at Ask with the exact draft, sends only after Approve, sends nothing on Decline, and holds any other send meanwhile.
import json, sys, time, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = "http://localhost:8787"
for x in sys.argv[1:]:
    if x.startswith("--base-url="): BASE = x.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + ("" if cond or not detail else f" :: {detail}"))
opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def a(method, path, body=None):
    r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", "Origin": "http://localhost:5173"}, method=method)
    try: resp = opener.open(r, timeout=90); b = resp.read(); return resp.status, (json.loads(b) if b else None)
    except urllib.error.HTTPError as e:
        b = e.read()
        try: return e.code, json.loads(b) if b else None
        except Exception: return e.code, None
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%H%M%S%f")
a("POST", "/v1/auth/dev-session", {"email": f"ask+{ts}@helm.local", "name": "Lina Broker"})
ok("approval mode is off by default", a("GET", "/v1/re/settings")[1]["settings"].get("askBeforeSend") is False)
s, b = a("PATCH", "/v1/re/settings", {"askBeforeSend": True})
ok("owner turns approval mode on", s == 200 and b["settings"]["askBeforeSend"] is True, (s, b))

def a1(name, phone):
    try: a("POST", "/v1/chat/runs", {"threadId": "main", "prompt": f"run A1 for new WhatsApp lead: {name}, {phone}, 2BR Marina apartment, budget 2.5M, ready this month"})
    except Exception: pass  # the chat reply may stream past our timeout; the run itself is durable
    for _ in range(60):
        pbs = [p for p in (a("GET", "/v1/playbooks")[1] or {}).get("playbooks", []) if p.get("name") == "A1 New Lead Intake"]
        runs = (a("GET", f"/v1/playbooks/{pbs[0]['id']}/runs")[1] or {}).get("runs", []) if pbs else []
        r = next((x for x in runs if name in json.dumps(x.get("input", {}))), None)
        if r:
            full = a("GET", f"/v1/workflow-runs/{r['id']}")[1]["run"]
            if any(st["status"] == "waiting_approval" for st in full["stepStates"]) or full["status"] in ("succeeded", "failed"): return full
        time.sleep(1)
    return None
def wait_done(run_id):
    for _ in range(60):
        r = a("GET", f"/v1/workflow-runs/{run_id}")[1]["run"]
        if r["status"] in ("succeeded", "failed", "cancelled"): return r
        time.sleep(1)
    return r
def step(run, sid): return next((s for s in run["stepStates"] if s["id"] == sid), {})
def lead_named(n): return next((l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["name"].startswith(n)), {})
def sends(lead_id): return [x for x in a("GET", "/v1/re/settings")[1]["recentSends"] if x.get("leadId") == lead_id]

run = a1(f"Maya Approve {ts[-4:]}", f"+971 55 811 {ts[-4:]}")
ok("A1 reaches Ask and waits", run and step(run, "ask").get("status") == "waiting_approval", run and [(s["id"], s["status"]) for s in run["stepStates"]])
titles = " | ".join(s.get("title", "") for s in run["stepStates"]) if run else ""
ok("six phases visible in order", all(p in titles for p in ["Received", "Understand", "Check", "Prepare", "Ask", "Execute"]), titles)
draft = (step(run, "prepare").get("output") or {}).get("output") or {}
ok("Prepare shows the exact draft with AI disclosure", "Maya" in draft.get("preview", "") and "AI" in draft.get("preview", "") and draft.get("channel"), draft)
lead = lead_named("Maya Approve")
ok("nothing sent while waiting", lead and not sends(lead["id"]), lead and sends(lead["id"]))
held = a("POST", "/v1/agent/tools/lead_send_message/execute", {"input": {"leadId": lead["id"], "body": "Sneaky direct message"}})[1]
out = (held or {}).get("output") or {}
ok("a direct send is held for approval", out.get("status") == "blocked" and "owner_approval" in out.get("blockedBy", []), out)
aid = step(run, "ask").get("actionId") or (step(run, "ask").get("output") or {}).get("approvalActionId")
s, _ = a("POST", f"/v1/actions/{aid}/approve", {"idempotencyKey": f"t:{aid}"})
done = wait_done(run["id"])
resp = (step(done, "respond").get("output") or {}).get("output") or {}
g = {x["check"]: x["pass"] for x in resp.get("guardrails", [])}
ok("Approve: run finishes and the send records the owner's approval", s == 200 and done["status"] == "succeeded" and g.get("owner_approval") is True, (s, done["status"], done.get("error"), resp))
ok("Execute used the approved draft", resp.get("channel") == draft.get("channel"), (resp.get("channel"), draft.get("channel")))

run2 = a1(f"Omar Decline {ts[-4:]}", f"+971 55 822 {ts[-4:]}")
aid2 = step(run2, "ask").get("actionId") or (step(run2, "ask").get("output") or {}).get("approvalActionId")
a("POST", f"/v1/actions/{aid2}/deny", {"idempotencyKey": f"t:{aid2}"})
done2 = wait_done(run2["id"])
lead2 = lead_named("Omar Decline")
ok("Decline: run stops, respond never ran, nothing sent", done2["status"] == "failed" and step(done2, "respond").get("status") in ("pending", None, "skipped", "cancelled") and not sends(lead2["id"]), (done2["status"], step(done2, "respond").get("status"), sends(lead2["id"])))

a("PATCH", "/v1/re/settings", {"askBeforeSend": False})
run3 = a1(f"Rami Auto {ts[-4:]}", f"+971 55 833 {ts[-4:]}")
run3 = wait_done(run3["id"]) if run3 else None
ok("approval mode off: runs straight through (guardrails only)", run3 and run3["status"] == "succeeded" and (step(run3, "ask").get("output") or {}).get("output", {}).get("mode") == "auto", run3 and (run3["status"], run3.get("error")))
print(f"SUMMARY  {sum(results)}/{len(results)} PASS"); sys.exit(0 if all(results) else 1)
