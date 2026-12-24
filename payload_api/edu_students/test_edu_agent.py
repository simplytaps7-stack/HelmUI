# Ask AI end to end: the real agent loop with education tools, the KDE desktop and the browser worker. The model is mock_llm.py.
# Needs the API started with the mock model plus KDE_CONTROL_URL/KDE_CONTROL_TOKEN (docker compose "desktop") and BROWSER_WORKER_URL/WORKER_TOKEN. --page sets a public page the browser can reach.
import json, sys, time
from edu_client import *
page = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--page=")), "https://github.com/")
t = login("agent-teacher", "teacher"); sam = login("agent-student", "student")
def ask(c, *calls, mode="browser"):
    s, b = c("POST", "/v1/chat/runs", {"threadId": "main", "computeMode": mode, "prompt": f"please help {time.time()}\n" + "\n".join(f"CALL {n} {json.dumps(a)}" for n, a in calls)})
    m = (b or {}).get("message") or {}; return m.get("text", str(b)), m.get("cards") or []
def act(kind, **a): return ("desktop_action", {"sessionId": "$SESSION", "type": kind, **a})

# education tools
cid = t("POST", "/v1/edu/classes", {"name": "Chemistry", "subject": "Science"})[1]["class"]["id"]
x, _ = ask(t, ("edu_lesson_plan_draft", {"classId": cid, "text": "Acids"})); ok("teacher: lesson plan from chat", "Acids" in x and any("Acids" in r["title"] for r in t("GET", "/v1/edu/records")[1]["records"]), x)
x, _ = ask(t, ("edu_attention", {}), ("edu_timetable_check", {})); ok("teacher: several tools in one answer", "sessions" in x and "conflicts" in x, x)
ok("student is not offered teacher tools", "was not offered" in ask(sam, ("edu_at_risk", {}))[0])
x, _ = ask(sam, ("edu_record_add", {"kind": "project", "text": "Robot arm in 3 weeks"}), ("edu_study_plan", {})); ok("student: project added and planned", "Robot arm" in x, x)

# computer
s, b = t("POST", "/v1/computer/sessions", {"title": "Desk"}); sid = b["session"]["id"]; ok("desktop session is live", s == 201 and b["session"]["status"] == "active", b)
x, _ = ask(t, act("observe"), act("clipboard_set", text="hello class"), act("clipboard_get"), mode="desktop"); ok("agent reads and changes the desktop", "hello class" in x, x)
s, b = t("GET", f"/v1/computer/sessions/{sid}/screenshot"); ok("desktop screenshot", s == 200)
mark = f"/tmp/helm-{int(time.time())}"; x, cards = ask(t, act("bash", command=f"touch {mark}"), mode="desktop"); aid = next((c.get("actionId") for c in cards if c.get("type") == "review"), None)
def there(p): return t("POST", f"/v1/computer/sessions/{sid}/action", {"type": "bash", "command": f"test -e {p} && echo YES || echo NO", "actor": "human"})[1]
ok("a desktop command waits for approval", aid and "NO" in json.dumps(there(mark)), (x, cards))
s, b = t("POST", f"/v1/actions/{aid}/approve", {}, {"Idempotency-Key": f"desk{time.time()}"}); ok("it runs after approval", s == 200 and "YES" in json.dumps(there(mark)), b)
t("POST", f"/v1/computer/sessions/{sid}/action", {"type": "open_url", "url": f"https://example.com/$(touch${{IFS}}{mark}-x)"}); time.sleep(1); ok("an address cannot run a command", "NO" in json.dumps(there(mark + "-x")))
t("POST", f"/v1/computer/sessions/{sid}/control", {"action": "take_control"}); x, _ = ask(t, act("observe"), mode="desktop"); ok("the agent stops while a person has control", "human control" in x, x)
t("POST", f"/v1/computer/sessions/{sid}/control", {"action": "return_to_agent"}); x, _ = ask(t, act("windows"), mode="desktop"); ok("and continues afterwards", '"ok":true' in x.replace(" ", ""), x)
ok("another user cannot use the desktop session", sam("GET", f"/v1/computer/sessions/{sid}")[0] == 404)

# browser
x, cards = ask(t, ("open_browser_session", {"url": page})); bid = next((c.get("browserId") for c in cards if c.get("type") == "browser"), None); ok("agent opens the browser", bid, x)
x, _ = ask(t, ("browser_action", {"sessionId": "$SESSION", "type": "read"})); ok("agent reads the page", page.split("/")[2] in x and '"ok":true' in x.replace(" ", ""), x)
ask(t, ("open_browser_session", {"url": "http://127.0.0.1:5432/"})); row = next((r for r in t("GET", "/v1/browser/sessions")[1]["sessions"] if "127.0.0.1" in r["url"]), None); ok("private addresses are refused", row is None or (row["status"] == "error" and row.get("lastError")), row)
finish()
