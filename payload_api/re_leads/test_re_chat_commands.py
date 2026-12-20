# RE-M15 smoke: deterministic chat lead commands (lead_chat.md command list) via POST /v1/chat/runs, no LLM needed.
import json, sys, datetime, http.cookiejar, urllib.request as ur, urllib.error
BASE = "http://localhost:8787"
for a_ in sys.argv[1:]:
    if a_.startswith("--base-url="): BASE = a_.split("=", 1)[1].rstrip("/")
results = []
def ok(name, cond, detail=""):
    results.append(bool(cond)); print(("PASS" if cond else "FAIL") + f"  {name}" + (f" :: {detail}" if detail else ""))
def client():
    opener = ur.build_opener(ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(method, path, body=None):
        r = ur.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method)
        try: resp = opener.open(r, timeout=60); raw = resp.read(); return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw) if raw else None
            except Exception: return e.code, None
    return req
ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S%f")
a, b = client(), client()
a("POST", "/v1/auth/dev-session", {"email": f"chat-a+{ts}@helm.local", "name": "Chat Broker"})
B_ID = b("POST", "/v1/auth/dev-session", {"email": f"chat-b+{ts}@helm.local", "name": "Sara Agent"})[1]["user"]["id"]
a("POST", "/v1/re/team", {"name": "Sara Agent", "email": f"chat-b+{ts}@helm.local", "status": "active"})
TH = a("POST", "/v1/threads", {"name": "chat cmds"})[1]["thread"]["id"]
def chat(p):
    s, o = a("POST", "/v1/chat/runs", {"threadId": TH, "prompt": p}); m = (o or {}).get("message") or {}
    return s, m.get("text") or "", [(c.get("card") or {}).get("title") for c in m.get("cards") or []]
def lead(i): return next(l for l in a("GET", "/v1/re/leads")[1]["leads"] if l["id"] == i)
H = a("POST", "/v1/re/leads", {"name": "Hana Hot", "email": f"hana+{ts}@example.com", "interest": "2BR Marina", "budget": "AED 3M"})[1]["lead"]
K1 = a("POST", "/v1/re/leads", {"name": "Omar Khan", "email": f"o1+{ts}@example.com"})[1]["lead"]
K2 = a("POST", "/v1/re/leads", {"name": "Omar Khanji", "email": f"o2+{ts}@example.com"})[1]["lead"]
L = a("POST", "/v1/re/leads", {"name": "Lina Lost", "email": f"lina+{ts}@example.com"})[1]["lead"]

s, t, c = chat("/workflow morning-brief"); ok("morning brief counts + card (incl. missing next action)", s == 201 and "4 open leads" in t and "4 unassigned" in t and "missing a next action" in t and "Morning brief" in c, t)
s, t, c = chat("Show high-priority leads right now and why they are high priority."); ok("high-priority card", "High-priority leads" in c, t)
s, t, c = chat("Assign lead Hana Hot to Agent Nobody for follow-up today"); ok("assign to non-member refused", "not an active team member" in t and lead(H["id"])["assignedUserId"] != B_ID, t)
s, t, c = chat("Assign lead Omar to Agent Sara Agent"); ok("ambiguous lead name not guessed", ("Omar Khan" in t and "Omar Khanji" in t) and not lead(K1["id"]).get("assignedUserId") == B_ID, t)
s, t, c = chat("Assign lead Hana Hot to Agent Sara Agent for follow-up today (reason: Marina specialist)"); ok("assign to member", lead(H["id"])["assignedUserId"] == B_ID, t)
s, t, c = chat("Show audit trail for lead Hana Hot."); ok("timeline card", any("Timeline" in (x or "") for x in c), (t, c))
s, t, c = chat("Show audit trail for lead Zed Nobody"); ok("not found reported", "No" in t or "not found" in t.lower() or "couldn't" in t.lower(), t)
s, t, c = chat("Mark lead Lina Lost as lost"); ok("lost needs a reason", lead(L["id"])["stage"] != "lost", t)
s, t, c = chat("Mark lead Lina Lost as lost reason: bought elsewhere"); ok("mark lost with reason", lead(L["id"])["stage"] == "lost" and "bought elsewhere" in t, t)
s, t, c = chat("Take over Omar Khanji"); ok("take over pauses AI", lead(K2["id"]).get("cadence", {}).get("aiPaused") is True, t)
s, t, c = chat("Hand Omar Khanji back to AI"); ok("hand back resumes AI", lead(K2["id"]).get("cadence", {}).get("aiPaused") is False, t)
s, t, c = chat("Pause all external follow-up campaigns until 9:00 AM tomorrow."); ok("pause sets kill switch + says no timed resume", a("GET", "/v1/re/settings")[1]["settings"]["paused"] is True and "resume" in t.lower(), t)
s, t, c = chat("/workflow morning-brief"); ok("brief shows PAUSED", "PAUSED" in t, t)
s, t, c = chat("Resume follow-ups"); ok("resume clears kill switch", a("GET", "/v1/re/settings")[1]["settings"]["paused"] is False, t)
s, t, c = chat("Show blocked and failed actions."); ok("blocked/failed card", "Blocked and failed (7 days)" in c, t)
s, t, c = chat("/workflow my-day"); ok("my day card", "My day" in c, t)
s, t, c = chat("/workflow follow-up-due"); ok("follow-up-due card", "Due follow-ups" in c, t)
s, t, c = chat("run B2"); ok("unassigned queue routed", "Unassigned queue routed" in c, t)
s, t, c = chat("lead commands help"); ok("help lists commands", "morning brief" in t.lower(), t)
s, t, c = chat("Hello, how are you?"); ok("free text falls through to the normal chat path (LLM or provider error, no lead card)", s == 201 and not any("Morning brief" == x for x in c), t[:80])
print(f"\n{sum(results)}/{len(results)} passed"); sys.exit(0 if all(results) else 1)
