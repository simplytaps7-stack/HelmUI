"""HelmUI Legal smoke test (stdlib only).
Run the API with ALLOW_DEV_SESSION=true, then: python3 payload_api/legal/test_legal.py [http://127.0.0.1:8787]
AI guards: start a second API with LLM_API_KEY=x LLM_BASE_URL=http://127.0.0.1:8099/v1 PORT=8788 and pass --ai http://127.0.0.1:8788
(this script serves the mock model on :8099, which answers with made-up quotes and citations on purpose)."""
import http.server, json, sys, threading, time, urllib.error, urllib.request, uuid

args = [a for a in sys.argv[1:] if not a.startswith("--")]
BASE = args[0] if args else "http://127.0.0.1:8787"
AI = sys.argv[sys.argv.index("--ai") + 1] if "--ai" in sys.argv else None
if AI in args: args.remove(AI); BASE = args[0] if args else "http://127.0.0.1:8787"
RUN = uuid.uuid4().hex[:8]; n = 0

def check(name, ok, info=""):
    global n
    n += 1
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else f"  -> {str(info)[:600]}"))
    if not ok: sys.exit(1)

class Client:
    def __init__(self, base): self.base, self.cookie = base, ""
    def __call__(self, method, path, body=None, raw=None):
        h = {"Cookie": self.cookie, "Origin": "http://localhost:5173"}; data = raw
        if body is not None: data = json.dumps(body).encode(); h["Content-Type"] = "application/json"
        if raw is not None: h["Content-Type"] = "application/octet-stream"
        try: r = urllib.request.urlopen(urllib.request.Request(self.base + path, data=data, method=method, headers=h), timeout=60)
        except urllib.error.HTTPError as e: r = e
        if r.headers.get("Set-Cookie"): self.cookie = r.headers["Set-Cookie"].split(";")[0]
        t = r.read().decode("utf8", "replace")
        try: return r.status, json.loads(t)
        except ValueError: return r.status, t

def pdf(pages):
    objs, kids = ["", ""], []
    for text in pages:
        lines = "".join(f"({l.replace(chr(92), '').replace('(', chr(92)+'(').replace(')', chr(92)+')')}) Tj T* " for l in text.split("\n"))
        s = f"BT /F1 11 Tf 14 TL 50 780 Td {lines}ET"
        objs.append(f"<< /Length {len(s)} >>\nstream\n{s}\nendstream"); c = len(objs)
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents {c} 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>"); kids.append(f"{len(objs)} 0 R")
    objs[0] = "<< /Type /Catalog /Pages 2 0 R >>"; objs[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>"
    out, off = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1): off.append(len(out)); out += f"{i} 0 obj\n{o}\nendobj\n".encode("latin1")
    x = len(out); out += f"xref\n0 {len(objs)+1}\n0000000000 65535 f \n".encode() + b"".join(f"{o:010d} 00000 n \n".encode() for o in off)
    return out + f"trailer << /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF".encode()

def login(base, who):
    c = Client(base); s, b = c("POST", "/v1/auth/dev-session", {"email": f"{who}-{RUN}@example.com", "name": who}); check(f"session {who}", s == 200, b); return c
def upload(c, name, data):
    s, b = c("POST", f"/v1/legal/files?name={urllib.request.quote(name)}", raw=data); check(f"upload {name}", s == 201, b); return b["file"]["id"]
def wait(c, path, pick, want=("ready", "partial", "failed")):
    for _ in range(60):
        s, b = c("GET", path); row = pick(b)
        if row["status"] in want: return row
        time.sleep(0.5)
    check(f"job finished for {path}", False, b)

CONSTITUTION = pdf(["PART III\nFUNDAMENTAL RIGHTS\n14. Equality before law.-The State shall not deny to any person equality before the law.",
                    "21. Protection of life and personal liberty.-No person shall be deprived of his life or\npersonal liberty except according to procedure established by law."])
NOTICE = pdf([f"The parties signed a supply agreement on 12.03.2023 at Pune. Ref {RUN}.\nThe purchaser paid Rs. 5,00,000 by cheque on 20.03.2023 to the supplier.", "The supplier stopped deliveries on 1 July 2023 without giving reasons."])
ORDER = pdf([f"Order {RUN}. The supplier stopped deliveries on 5 July 2023 without giving reasons.\nThe matter was heard on 10.01.2026 and the respondent denied the claim.\nList the matter on 14.02.2030 for final hearing. The respondent shall file a reply within four weeks."])

def base_suite():
    anon = Client(BASE); s, b = anon("GET", "/v1/legal/matters"); check("LEGAL-01 auth required", s == 401, b)
    a, o = login(BASE, "lawyer-a"), login(BASE, "lawyer-b")
    s, b = a("POST", "/v1/legal/matters", {"title": ""}); check("LEGAL-02 invalid matter 400", s == 400, b)
    s, b = a("POST", "/v1/legal/clients", {"name": "Asha Traders"}); client = b["client"]["id"]
    s, b = a("POST", "/v1/legal/matters", {"title": f"Asha Traders v Blue Supply {RUN}", "court": "District Court, Pune", "caseNumber": f"CS/{RUN}", "clientId": client, "parties": [{"name": "Asha Traders", "role": "plaintiff"}, {"name": "Blue Supply", "role": "defendant"}]})
    check("LEGAL-03 create matter", s == 201, b); m = b["matter"]["id"]; M = f"/v1/legal/matters/{m}"
    s, b = a("GET", "/v1/legal/clients/conflict-check?name=Blue%20Supply"); check("LEGAL-04 conflict check finds opponent", s == 200 and b["matches"][0]["matterId"] == m, b)
    s, b = o("GET", M); check("LEGAL-05 other lawyer cannot read matter", s == 404, b)
    s, b = o("PATCH", M, {"title": "x"}); check("LEGAL-05b nor change it", s == 404, b)
    s, b = a("PATCH", M, {"stage": "Evidence"}); check("LEGAL-06 patch matter", s == 200 and b["matter"]["stage"] == "Evidence", b)

    f = upload(a, "constitution.pdf", CONSTITUTION)
    s, b = a("POST", "/v1/legal/sources", {"title": "Constitution of India", "kind": "constitution", "fileId": f, "edition": "2024"}); check("LEGAL-10 add source", s == 201, b); src = b["source"]["id"]
    row = wait(a, f"/v1/legal/sources/{src}", lambda b: b["source"]); check("LEGAL-11 ingested with pages", row["status"] == "ready" and row["pageCount"] == 2 and row["unitCount"] == 3, row)
    s, b = a("GET", f"/v1/legal/sources/{src}/units"); check("LEGAL-12 hierarchy", [u["refLabel"] for u in b["units"]] == ["Part III", "Article 14", "Article 21"] and b["units"][2]["parentId"] == b["units"][0]["id"], b)
    s, b = a("GET", f"/v1/legal/sources/{src}/pages/2"); check("LEGAL-13 page text + file link", "personal liberty" in b["text"] and b["fileUrl"].endswith("#page=2"), b)
    s, b = a("GET", "/v1/legal/search?q=Article%2021%20personal%20liberty"); r = b["results"][0]; check("LEGAL-14 search traces to article and page", r["ref"] == "Article 21" and r["page"] == 2, b)
    s, b = o("GET", "/v1/legal/search?q=personal%20liberty"); check("LEGAL-15 library is private to its owner", b["results"] == [], b)
    s, b = o("GET", f"/v1/legal/sources/{src}/pages/1"); check("LEGAL-15b page read blocked", s == 404, b)
    s, b = a("POST", "/v1/legal/sources", {"title": "Copy", "kind": "constitution", "fileId": f}); check("LEGAL-16 duplicate file refused", s == 409, b)

    d1 = upload(a, "notice.pdf", NOTICE); s, b = a("POST", M + "/documents", {"fileId": d1, "title": "Notice", "documentType": "notice"}); check("LEGAL-20 link document", s == 201, b); doc1 = b["document"]["id"]
    s, b = o("POST", M + "/documents", {"fileId": d1}); check("LEGAL-21 cannot link into another lawyer's matter", s == 404, b)
    wait(a, M, lambda b: next(d for d in b["documents"] if d["id"] == doc1))
    s, b = a("GET", M + "/timeline/proposed"); ch = b["changes"]
    check("LEGAL-22 events proposed with page and quote", [(c["after"]["eventDate"], c["page"]) for c in ch] == [("2023-03-12", 1), ("2023-03-20", 1), ("2023-07-01", 2)] and all(c["quote"] for c in ch), b)
    s, b = a("GET", M + "/timeline"); check("LEGAL-23 nothing published without approval", b["version"] == 0 and b["events"] == [], b)
    s, b = o("POST", M + "/timeline/approve", {"approve": [{"id": ch[0]["id"]}]}); check("LEGAL-24 other lawyer cannot approve", s == 404, b)
    s, b = a("POST", M + "/timeline/approve", {"approve": [{"id": ch[0]["id"], "event": {"factStatus": "verified"}}, {"id": ch[1]["id"]}, {"id": ch[2]["id"]}], "baseVersion": 0}); check("LEGAL-25 publish version 1", s == 200 and b["version"] == 1, b)
    s, b = a("POST", M + "/timeline/approve", {"approve": [{"id": ch[0]["id"]}]}); check("LEGAL-26 a change is decided once", s == 409, b)
    s, b = a("POST", M + "/extract"); check("LEGAL-27 re-extraction adds nothing twice", b["proposed"] == 0, b)

    d2 = upload(a, "order.pdf", ORDER); s, b = a("POST", M + "/documents", {"fileId": d2, "title": "Order", "documentType": "order", "documentDate": "2026-01-10"}); doc2 = b["document"]["id"]
    wait(a, M, lambda b: next(d for d in b["documents"] if d["id"] == doc2))
    s, b = a("GET", M + "/timeline/proposed"); upd = [c for c in b["changes"] if c["changeType"] == "update"]
    check("LEGAL-30 conflicting date becomes a proposed update, not an overwrite", len(upd) == 1 and upd[0]["before"]["eventDate"] == "2023-07-01" and upd[0]["after"]["eventDate"] == "2023-07-05" and upd[0]["conflicts"], b)
    s, b = a("GET", M + "/evidence"); check("LEGAL-31 conflict is flagged in evidence", any(x["kind"] == "conflict" for x in b["flags"]), b)
    s, b = a("POST", M + "/timeline/approve", {"approve": [{"id": upd[0]["id"]}], "baseVersion": 0}); check("LEGAL-32 stale review refused", s == 409, b)
    s, b = a("POST", M + "/timeline/approve", {"approve": [{"id": upd[0]["id"]}], "baseVersion": 1}); check("LEGAL-33 publish version 2", b.get("version") == 2, b)
    s, b = a("GET", M + "/history/versions"); v = {x["version"]: x for x in b["versions"]}
    old = [e for e in v[1]["snapshot"] if "stopped" in e["title"]][0]; new = [e for e in v[2]["snapshot"] if "stopped" in e["title"]][0]
    check("LEGAL-34 version 1 kept as it was", old["eventDate"] == "2023-07-01" and new["eventDate"] == "2023-07-05", b)
    s, b = a("POST", M + "/timeline/propose", {"changeType": "add", "event": {"title": "Fake", "documentId": doc1, "page": 1, "quote": "words that are not there"}}); check("LEGAL-35 quote must be on the page", s == 400, b)

    s, b = a("GET", M + "/deadlines"); dl = b["deadlines"]; check("LEGAL-40 dates proposed from the order", sorted((d["kind"], d["dueAt"][:10], d["status"]) for d in dl) == [("filing", "2026-02-07", "proposed"), ("hearing", "2030-02-14", "proposed")], b)
    s, b = a("PATCH", f"{M}/deadlines/{dl[0]['id']}", {"status": "open"}); check("LEGAL-41 lawyer confirms a date", b["deadline"]["status"] == "open", b)
    s, b = o("PATCH", f"{M}/deadlines/{dl[0]['id']}", {"status": "done"}); check("LEGAL-42 not by someone else", s == 404, b)

    s, b = a("POST", M + "/evidence/build"); check("LEGAL-50 evidence register built", b["created"] == 3, b)
    s, b = a("POST", M + "/evidence", {"title": "Cheque copy", "documentId": doc1, "page": 1}); check("LEGAL-51 add evidence", s == 201 and b["item"]["status"] == "unverified", b)
    s, b = a("POST", "/v1/legal/matters", {"title": f"Second matter {RUN}"}); m2 = b["matter"]["id"]
    s, b = a("POST", f"/v1/legal/matters/{m2}/evidence", {"title": "x", "documentId": doc1}); check("LEGAL-52 no linking across matters", s == 404, b)
    s, b = a("GET", f"/v1/legal/matters/{m2}/search?q=deliveries"); check("LEGAL-53 matter search is isolated", b["results"] == [], b)
    s, b = a("GET", f"{M}/search?q=deliveries"); check("LEGAL-54 and works inside the matter", len(b["results"]) == 2, b)
    s, b = a("GET", "/v1/legal/search?q=deliveries"); check("LEGAL-55 library search never shows client papers", b["results"] == [], b)

    s, b = a("POST", "/v1/legal/research", {"question": "Can personal liberty be taken away without procedure?", "matterId": m}); check("LEGAL-60 research saved, unverified", s == 201 and b["results"] and all(r["verification"] == "unverified" for r in b["results"]), b)
    rid, res = b["research"]["id"], b["results"][0]
    s, b = a("POST", "/v1/legal/drafts", {"matterId": m, "draftType": "legal_notice"}); check("LEGAL-61 unverified authority kept out of drafts", "AUTHORITIES" not in b["draft"]["content"] and any("not verified" in w for w in b["draft"]["warnings"]), b)
    a("POST", f"/v1/legal/research/{rid}/verify", {"resultId": res["id"], "verification": "verified"})
    s, b = a("POST", "/v1/legal/drafts", {"matterId": m, "draftType": "legal_notice"}); d = b["draft"]; check("LEGAL-62 verified authority used, facts carry pages", "Constitution of India" in d["content"] and "[Notice, p. 1]" in d["content"] and d["historyVersion"] == 2, b)
    D = f"/v1/legal/drafts/{d['id']}"
    s, b = a("PATCH", D, {"content": d["content"] + "\nSee (2099) 1 SCC 999.", "version": 1}); check("LEGAL-63 edit makes version 2 and flags unknown citation", b["draft"]["version"] == 2 and any("(2099) 1 SCC 999" in w for w in b["draft"]["warnings"]), b)
    s, b = a("PATCH", D, {"content": "stale", "version": 1}); check("LEGAL-64 stale edit refused", s == 409, b)
    s, b = a("GET", D + "/export"); check("LEGAL-65 export marked as draft", "NOT APPROVED" in b, b)
    s, b = a("POST", D + "/approve", {"version": 2}); check("LEGAL-66 approve", b["draft"]["status"] == "approved", b)
    s, b = a("PATCH", D, {"content": "changed after approval", "version": 2}); check("LEGAL-67 editing an approved draft reopens review", b["draft"]["status"] == "review" and b["draft"]["revisions"], b)

    f2 = upload(a, "constitution2.pdf", CONSTITUTION + b"\n% new edition"); s, b = a("POST", "/v1/legal/sources", {"title": "Constitution of India", "kind": "constitution", "fileId": f2, "edition": "2026"}); src2 = b["source"]["id"]
    wait(a, f"/v1/legal/sources/{src2}", lambda b: b["source"]); time.sleep(0.5)
    s, b = a("GET", "/v1/legal/updates?status=new"); u = next((x for x in b["updates"] if x["sourceId"] == src2), None); check("LEGAL-70 new edition flags the matter that used the old one", u and u["impact"][0]["matterId"] == m, b)
    s, b = a("POST", f"/v1/legal/updates/{u['id']}/apply"); check("LEGAL-71 applying only proposes", b["proposals"] == 1, b)
    s, b = a("GET", M + "/timeline"); check("LEGAL-72 history still at version 2", b["version"] == 2, b)
    s, b = a("GET", "/v1/legal/dashboard"); check("LEGAL-73 dashboard", b["stats"]["activeMatters"] == 2 and b["stats"]["sources"] == 2 and b["attention"]["history"], b)
    s, b = a("GET", "/v1/activity"); check("LEGAL-74 audit trail", "Case history version 2 published" in json.dumps(b), b)
    f3 = upload(a, "broken.pdf", b"%PDF-1.4 not really"); s, b = a("POST", M + "/documents", {"fileId": f3}); bad = b["document"]["id"]
    row = wait(a, M, lambda b: next(d for d in b["documents"] if d["id"] == bad)); check("LEGAL-75 damaged file fails with a reason", row["status"] == "failed" and row["error"], row)

    s, b = a("GET", "/v1/threads"); t = b["threads"][0]["id"]
    def chat(text): s, b = a("POST", "/v1/chat/runs", {"threadId": t, "prompt": text}); check(f"chat: {text[:40]}", s == 201, b); return b["message"]
    r = chat("show my matters"); check("LEGAL-80 chat lists matters", f"Asha Traders v Blue Supply {RUN}" in json.dumps(r["cards"]), r)
    r = chat(f"timeline of Asha Traders v Blue Supply {RUN}"); check("LEGAL-81 chat timeline", "version 2" in r["text"] and r["cards"], r)
    r = chat("search library for personal liberty"); check("LEGAL-82 chat library search cites page", "Article 21" in r["text"] and "p. 2" in r["text"], r)
    r = chat(f"draft a synopsis for Asha Traders v Blue Supply {RUN}"); check("LEGAL-83 chat draft", "Draft ready" in r["text"], r)
    s, b = a("POST", "/v1/chat/runs", {"threadId": t, "prompt": "timeline: this matter", "matterId": M.split("/")[4]}); check("LEGAL-85 chat knows the open matter", s == 201 and "version 2" in b["message"]["text"], b)
    s, b = a("POST", "/v1/chat/runs", {"threadId": t, "prompt": "timeline: this matter"}); check("LEGAL-86 no open matter, nothing guessed", s == 201 and "version 2" not in b["message"]["text"], b)
    s, b = o("POST", "/v1/chat/runs", {"threadId": o("GET", "/v1/threads")[1]["threads"][0]["id"], "prompt": "timeline: this matter", "matterId": M.split("/")[4]}); check("LEGAL-87 another lawyer's matter id gives nothing", "version 2" not in json.dumps(b), b)
    s, b = a("GET", "/v1/agent/tools"); names = [t["name"] for t in b["tools"]]; check("LEGAL-84 agent has legal tools, no real-estate tools, no approval tool", "legal_library_search" in names and not any(x.startswith(("lead_", "ops_")) for x in names) and not any("approve" in x and x.startswith("legal") for x in names), names)
    s, b = a("GET", "/v1/re/leads"); check("LEGAL-L8 real-estate API is off", s == 404, b)

    p = Client(BASE); mail = f"new-{RUN}@example.com"
    s, b = p("POST", "/v1/auth/password/signup", {"name": "New Lawyer", "email": mail, "password": "short"}); check("AUTH-01 weak password refused", s == 400, b)
    s, b = p("POST", "/v1/auth/password/signup", {"name": "New Lawyer", "email": mail, "password": "correct horse battery"}); check("AUTH-02 sign up", s == 201, b)
    s, b = p("GET", "/v1/legal/dashboard"); check("AUTH-03 signed in", s == 200, b)
    p2 = Client(BASE); s, b = p2("POST", "/v1/auth/password/signup", {"name": "X", "email": f"lawyer-a-{RUN}@example.com", "password": "correct horse battery"}); check("AUTH-04 cannot take over an existing account", s == 409, b)
    s, b = p2("POST", "/v1/auth/password/login", {"email": mail, "password": "wrong password"}); check("AUTH-05 wrong password", s == 401, b)
    s, b = p2("POST", "/v1/auth/password/login", {"email": mail.upper(), "password": "correct horse battery"}); check("AUTH-06 login", s == 200, b)
    for _ in range(8): s, b = Client(BASE)("POST", "/v1/auth/password/login", {"email": f"lock-{RUN}@example.com", "password": "nope"})
    s, b = Client(BASE)("POST", "/v1/auth/password/login", {"email": f"lock-{RUN}@example.com", "password": "nope"}); check("AUTH-07 locked after repeated failures", s == 429, b)

class Mock(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        q = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); sysm = q["messages"][0]["content"]; user = q["messages"][-1]["content"]
        if sysm.startswith("Extract"): out = json.dumps({"events": [{"date": "2023-03-12", "title": "Supply agreement signed", "type": "agreement", "status": "admitted", "page": 1, "quote": "The parties signed a supply agreement on 12.03.2023 at Pune."}, {"date": "2024-01-01", "title": "Invented", "type": "order", "page": 1, "quote": "The court ordered payment of ten crore rupees."}]})
        elif "own library" in sysm: out = "Liberty is protected [1]." if "honest" in user else "Liberty is protected [1]. See (2099) 1 SCC 999."
        elif sysm.startswith("Draft a"): out = "NOTICE\n\nRelying on AIR 2099 SC 1."
        else: out = "ok"
        b = json.dumps({"id": "x", "object": "chat.completion", "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": out}}], "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2}}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

def ai_suite():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8099), Mock); threading.Thread(target=srv.serve_forever, daemon=True).start()
    a = login(AI, "lawyer-ai"); s, b = a("POST", "/v1/legal/matters", {"title": f"AI matter {RUN}"}); m = b["matter"]["id"]; M = f"/v1/legal/matters/{m}"
    f = upload(a, "n.pdf", NOTICE + RUN.encode()); s, b = a("POST", M + "/documents", {"fileId": f, "title": "Notice"}); wait(a, M, lambda b: b["documents"][0])
    s, b = a("GET", M + "/timeline/proposed"); check("LEGAL-AI-01 invented event dropped, quoted event kept", [c["after"]["title"] for c in b["changes"]] == ["Supply agreement signed"], b)
    a("POST", M + "/timeline/approve", {"approve": [{"id": b["changes"][0]["id"]}]})
    f = upload(a, "c.pdf", CONSTITUTION); s, b = a("POST", "/v1/legal/sources", {"title": "Constitution", "kind": "constitution", "fileId": f}); wait(a, f"/v1/legal/sources/{b['source']['id']}", lambda b: b["source"])
    s, b = a("POST", "/v1/legal/research", {"question": "personal liberty protection"}); check("LEGAL-AI-02 summary with a made-up citation is withheld", b["research"]["answer"] == "" and "withheld" in b["research"]["answerNote"], b)
    s, b = a("POST", "/v1/legal/research", {"question": "honest personal liberty protection"}); check("LEGAL-AI-03 grounded summary kept", b["research"]["answerSource"] == "ai", b)
    s, b = a("POST", "/v1/legal/drafts", {"matterId": m, "draftType": "legal_notice"}); check("LEGAL-AI-04 draft with a made-up citation discarded", b["draft"]["generatedBy"] == "template" and any("discarded" in w for w in b["draft"]["warnings"]) and "AIR 2099" not in b["draft"]["content"], b)

if AI: ai_suite()
else: base_suite()
print(f"\nall {n} checks passed")
