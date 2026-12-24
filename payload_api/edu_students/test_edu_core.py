# Education core: roster, classes, sessions, attendance, assignments, submissions, staff access, isolation.
from edu_client import *

anon = client()
for p in ("/v1/edu/classes", "/v1/edu/my/assignments", "/v1/edu/brief", "/v1/edu/records"): ok(f"signed out {p} -> 401", anon("GET", p)[0] == 401)
ok("real estate leads API is gone", client()("GET", "/v1/re/leads")[0] == 404)
t, other, sam, zoe = login("teach", "teacher"), login("other", "teacher"), login("sam", "student"), login("zoe", "student")
co, helper = login("co", "teacher"), login("helper", "teacher")

# roster
s, b = t("POST", "/v1/edu/students", {"name": "Sam", "email": sam.email.upper(), "guardianEmail": "parent@helm.local"}); samId = b["student"]["id"]
ok("add student, email normalised", s == 201 and b["student"]["email"] == sam.email, b)
ok("duplicate email -> 409", code(t("POST", "/v1/edu/students", {"name": "Sam 2", "email": sam.email})[1]) == "duplicate_email")
ok("bad email -> 400", t("POST", "/v1/edu/students", {"name": "X", "email": "nope"})[0] == 400)
ok("student cannot open the roster -> 403", sam("GET", "/v1/edu/students")[0] == 403)
ok("teacher cannot open /my -> 403", t("GET", "/v1/edu/my/assignments")[0] == 403)
ok("other teacher cannot read the student -> 404", other("GET", f"/v1/edu/students/{samId}")[0] == 404)

# class
today = datetime.datetime.now(datetime.timezone.utc)
slots = [{"day": d, "start": "09:00", "end": "10:00"} for d in (1, 3)]
s, b = t("POST", "/v1/edu/classes", {"name": "Physics", "subject": "Science", "room": "12", "schedule": slots}); cid = b["class"]["id"]; ok("create class", s == 201 and b["class"]["access"] == "owner", b)
ok("class ends before it starts -> 400", t("PATCH", f"/v1/edu/classes/{cid}", {"startsOn": "2027-05-01", "endsOn": "2027-04-01"})[0] == 400)
ok("impossible date -> 400", t("PATCH", f"/v1/edu/classes/{cid}", {"startsOn": "2027-02-30"})[0] == 400)
ok("slot ends before start -> 400", t("PATCH", f"/v1/edu/classes/{cid}", {"schedule": [{"day": 1, "start": "10:00", "end": "09:00"}]})[0] == 400)
ok("other teacher cannot see the class -> 404", other("GET", f"/v1/edu/classes/{cid}")[0] == 404 and other("PATCH", f"/v1/edu/classes/{cid}", {"name": "x"})[0] == 404)
ok("other teacher cannot enroll into it -> 404", other("POST", f"/v1/edu/classes/{cid}/enrollments", {"studentIds": [samId]})[0] == 404)
s, b = t("POST", "/v1/edu/students/import", {"classId": cid, "students": [{"name": "Zoe", "email": zoe.email}, {"name": "Sam again", "email": sam.email}, {"name": "No Email"}]})
ok("import: new ones added, existing skipped", s == 201 and b["added"] == 2 and b["skipped"] == 1, b); ids = {x["name"]: x["id"] for x in b["students"]}; zoeId = ids["Zoe"]
ok("enroll", t("POST", f"/v1/edu/classes/{cid}/enrollments", {"studentIds": [samId]})[0] == 201)
s, b = t("POST", f"/v1/edu/classes/{cid}/enrollments", {"studentIds": [samId]}); ok("enroll twice is safe", s == 201 and len(t("GET", f"/v1/edu/classes/{cid}")[1]["students"]) == 3, b)

# sessions, time zone
s, b = t("PATCH", "/v1/edu/settings", {"timezone": "Mars/Base"}); ok("unknown time zone -> 400", s == 400, b)
s, b = t("PATCH", "/v1/edu/settings", {"timezone": "Asia/Kolkata"}); ok("time zone saved, other settings kept", s == 200 and b["settings"]["timezone"] == "Asia/Kolkata" and b["settings"]["maxMessagesPer24h"] == 3, b)
s, b = t("POST", f"/v1/edu/classes/{cid}/sessions/generate", {"days": 28}); n = b["created"]
ok("sessions from the weekly schedule", s == 201 and 7 <= n <= 8 and all(x["startsAt"][11:16] == "03:30" for x in b["sessions"]), b)
ok("generate again adds nothing", t("POST", f"/v1/edu/classes/{cid}/sessions/generate", {"days": 28})[1]["created"] == 0)
future = b["sessions"][-1]["id"]; ok("no attendance before the session starts -> 409", code(t("PUT", f"/v1/edu/sessions/{future}/attendance", {"marks": [{"studentId": samId, "status": "present"}]})[1]) == "session_not_started")
s, b = t("POST", f"/v1/edu/classes/{cid}/sessions", {"startsAt": at(hours=-3), "endsAt": at(hours=-2)}); sid = b["session"]["id"]; ok("extra session", s == 201, b)
s, b = t("GET", "/v1/edu/attention"); ok("attention: attendance not taken", any(i["type"] == "attendance_missing" and i["ref"]["sessionId"] == sid for i in b["items"]), b)
s, b = t("PUT", f"/v1/edu/sessions/{sid}/attendance", {"marks": [{"studentId": samId, "status": "absent"}, {"studentId": zoeId, "status": "present"}]}); ok("take attendance", s == 200 and b["saved"] == 2, b)
ok("attention cleared", not any(i["type"] == "attendance_missing" for i in t("GET", "/v1/edu/attention")[1]["items"]))
ok("changing a mark needs a reason -> 409", code(t("PUT", f"/v1/edu/sessions/{sid}/attendance", {"marks": [{"studentId": samId, "status": "excused"}]})[1]) == "override_reason_required")
s, b = t("PUT", f"/v1/edu/sessions/{sid}/attendance", {"marks": [{"studentId": samId, "status": "late", "note": "bus delay"}]}); ok("change with a reason", s == 200 and b["changed"] == 1, b)
ok("the change is in the audit trail", "bus delay" in json.dumps(tool(t, "audit_event_search", {"q": "Attendance changed"})[1]) or "changed" in json.dumps(tool(t, "audit_event_search", {"q": "Attendance changed"})[1]))
ok("student outside the class -> 404", t("PUT", f"/v1/edu/sessions/{sid}/attendance", {"marks": [{"studentId": "nope", "status": "absent"}]})[0] == 404)

# assignments
s, b = t("POST", f"/v1/edu/classes/{cid}/assignments", {"title": "Optics", "instructions": "Explain lenses", "points": 20, "dueAt": at(days=1)}); aid = b["assignment"]["id"]; ok("draft assignment", s == 201 and b["assignment"]["status"] == "draft", b)
ok("student does not see a draft", sam("GET", "/v1/edu/my/assignments")[1]["assignments"] == [])
s, b = t("POST", f"/v1/edu/assignments/{aid}/publish"); ok("publish to 3 students", s == 200 and b["students"] == 3, b)
ok("publish twice is safe", t("POST", f"/v1/edu/assignments/{aid}/publish")[1]["alreadyPublished"] is True)
s, b = sam("GET", "/v1/edu/my/assignments"); mine = b["assignments"][0]; ok("student sees it", len(b["assignments"]) == 1 and mine["status"] == "assigned" and mine["score"] is None, b)
ok("student is notified", any("Optics" in n["title"] for n in sam("GET", "/v1/notifications")[1]["notifications"]))
ok("student sees the class", [c["name"] for c in sam("GET", "/v1/edu/my/classes")[1]["classes"]] == ["Physics"])
ok("another student cannot hand in Sam's work -> 404", zoe("POST", f"/v1/edu/my/submissions/{mine['submissionId']}/submit", {"content": "x"})[0] == 404)
ok("empty work -> 400", sam("POST", f"/v1/edu/my/submissions/{mine['submissionId']}/submit", {"content": "  "})[0] == 400)
ok("nothing to release before hand-in -> 409", t("POST", f"/v1/edu/submissions/{mine['submissionId']}/release")[0] == 409)
s, b = sam("POST", f"/v1/edu/my/submissions/{mine['submissionId']}/submit", {"content": "Lenses bend light."}); ok("hand in on time", s == 200 and b["assignment"]["status"] == "submitted" and b["assignment"]["late"] is False, b)
sub = mine["submissionId"]
ok("score over the maximum -> 400", t("PATCH", f"/v1/edu/submissions/{sub}", {"score": 21})[0] == 400)
s, b = t("PATCH", f"/v1/edu/submissions/{sub}", {"score": 18, "feedback": "Clear work"}); ok("mark it", s == 200 and b["submission"]["score"] == 18, b)
b = sam("GET", "/v1/edu/my/assignments")[1]["assignments"][0]; ok("score and feedback stay hidden until released", b["score"] is None and b["feedback"] is None and "feedbackDraft" not in b, b)
ok("points cannot go below a given score -> 409", code(t("PATCH", f"/v1/edu/assignments/{aid}", {"points": 10})[1]) == "points_below_score")
ok("release", t("POST", f"/v1/edu/submissions/{sub}/release")[0] == 200)
b = sam("GET", "/v1/edu/my/assignments")[1]["assignments"][0]; ok("student now sees both", b["score"] == 18 and b["feedback"] == "Clear work" and b["status"] == "reviewed", b)
ok("reviewed work cannot be changed by the student -> 409", code(sam("POST", f"/v1/edu/my/submissions/{sub}/submit", {"content": "new"})[1]) == "already_reviewed")
p = sam("GET", "/v1/edu/progress")[1]; ok("student progress", p["averagePct"] == 90 and p["handedIn"] == 1 and p["attendance"][0]["attendancePct"] == 100, p)
s, b = t("POST", f"/v1/edu/submissions/{sub}/return", {"feedback": "Add a diagram"}); ok("send back for changes", s == 200 and b["submission"]["status"] == "needs_revision" and b["submission"]["score"] is None, b)
ok("student can hand in again", sam("POST", f"/v1/edu/my/submissions/{sub}/submit", {"content": "With diagram"})[0] == 200)
ok("close and block hand-in", t("POST", f"/v1/edu/assignments/{aid}/close")[0] == 200 and code(sam("POST", f"/v1/edu/my/submissions/{sub}/submit", {"content": "late"})[1]) == "closed" and t("POST", f"/v1/edu/assignments/{aid}/reopen")[0] == 200)
ok("other teacher cannot read or mark -> 404", other("GET", f"/v1/edu/assignments/{aid}/submissions")[0] == 404 and other("PATCH", f"/v1/edu/submissions/{sub}", {"score": 1})[0] == 404)

# missing work + risk; late joiner
for name in ("A1", "A2"):
    a = t("POST", f"/v1/edu/classes/{cid}/assignments", {"title": name, "dueAt": at(days=-1)})[1]["assignment"]["id"]; t("POST", f"/v1/edu/assignments/{a}/publish")
ok("overdue work counts as missing", sorted(x["status"] for x in zoe("GET", "/v1/edu/my/assignments")[1]["assignments"]) == ["assigned", "missing", "missing"])
b = t("GET", "/v1/edu/attention")[1]["items"]; ok("student with missing work is flagged with the reason", any(i["type"] == "student_risk" and i["title"].startswith("Zoe") and "2 missing" in i["detail"] for i in b), b)
b = t("GET", f"/v1/edu/analytics?classId={cid}")[1]; ok("analytics", b["classes"][0]["students"] == 3 and b["classes"][0]["assignments"] == 3 and b["classes"][0]["atRisk"] >= 2, b["classes"])
late = t("POST", "/v1/edu/students", {"name": "Late Joiner"})[1]["student"]["id"]; t("POST", f"/v1/edu/classes/{cid}/enrollments", {"studentIds": [late]})
ok("a late joiner gets the open assignments", len([x for x in t("GET", f"/v1/edu/assignments/{aid}/submissions")[1]["submissions"] if x["studentId"] == late]) == 1)
enr = {x["name"]: x["enrollmentId"] for x in t("GET", f"/v1/edu/classes/{cid}")[1]["students"]}
ok("pause an enrollment", t("PATCH", f"/v1/edu/enrollments/{enr['Zoe']}", {"status": "paused", "reason": "travel"})[0] == 200 and zoe("GET", "/v1/edu/my/assignments")[1]["assignments"] == [])

# staff
s, b = t("POST", "/v1/edu/staff", {"name": "Co", "email": co.email, "access": "manager"}); ok("add manager", s == 201, b); coStaff = b["staff"]["id"]
hs = t("POST", "/v1/edu/staff", {"name": "Helper", "email": helper.email})[1]["staff"]["id"]
ok("assistant without an assigned class sees nothing", helper("GET", "/v1/edu/classes")[1]["classes"] == [])
ok("assign the assistant", t("PATCH", f"/v1/edu/classes/{cid}", {"staffId": hs})[0] == 200)
ok("assistant can read and take attendance", helper("GET", "/v1/edu/classes")[1]["classes"][0]["access"] == "assistant" and helper("PUT", f"/v1/edu/sessions/{sid}/attendance", {"marks": [{"studentId": samId, "status": "late"}]})[0] == 200)
ok("assistant cannot edit, publish or mark -> 403", helper("PATCH", f"/v1/edu/classes/{cid}", {"name": "x"})[0] == 403 and helper("PATCH", f"/v1/edu/submissions/{sub}", {"score": 1})[0] == 403)
ok("manager can mark, but not see the owner's roster", co("PATCH", f"/v1/edu/submissions/{sub}", {"score": 15})[0] == 200 and co("GET", f"/v1/edu/students/{samId}")[0] == 404)
ok("removing access works at once", t("PATCH", f"/v1/edu/staff/{coStaff}", {"status": "inactive"})[0] == 200 and co("GET", f"/v1/edu/classes/{cid}")[0] == 404)

# records
s, b = sam("POST", "/v1/edu/records", {"kind": "exam", "title": "Maths final", "dueAt": at(days=1)}); rid = b["record"]["id"]; ok("personal record", s == 201, b)
ok("records are private", zoe("GET", "/v1/edu/records")[1]["records"] == [] and zoe("PATCH", f"/v1/edu/records/{rid}", {"status": "done"})[0] == 404 and t("GET", "/v1/edu/records")[1]["records"] == [])
ok("brief shows the exam", any(i["title"] == "Maths final" for i in sam("GET", "/v1/edu/brief")[1]["attention"]))
finish()
