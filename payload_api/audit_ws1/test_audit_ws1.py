"""Tax & Auditing WS-1 smoke tests: audit clients, engagements, findings + record_audit_finding agent tool.

Usage:
  python payload_api/audit_ws1/test_audit_ws1.py --base-url http://localhost:8787
"""
from __future__ import annotations
import argparse, json, time, urllib.error, urllib.request
from dataclasses import dataclass

@dataclass
class Result:
    name: str
    ok: bool
    detail: str

class Client:
    def __init__(self, base_url: str):
        self.base_url = base_url.rstrip("/")
        self.cookie = ""
    def request(self, method: str, path: str, body=None):
        hdrs = {"Accept": "application/json"}
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            hdrs["Content-Type"] = "application/json"
        if self.cookie:
            hdrs["Cookie"] = self.cookie
        req = urllib.request.Request(self.base_url + path, data=data, headers=hdrs, method=method)
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = resp.read()
                sc = resp.headers.get("Set-Cookie")
                if sc: self.cookie = sc.split(";")[0]
                text = raw.decode("utf-8", errors="replace")
                ctype = resp.headers.get("Content-Type", "")
                parsed = json.loads(text) if "application/json" in ctype and text else text
                return resp.status, parsed
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", errors="replace")
            try: parsed = json.loads(raw)
            except Exception: parsed = raw
            return e.code, parsed

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://localhost:8787")
    args = ap.parse_args()
    a, b, anon = Client(args.base_url), Client(args.base_url), Client(args.base_url)
    results = []
    def check(name, fn):
        try:
            ok, detail = fn()
            results.append(Result(name, bool(ok), str(detail)))
        except Exception as e:
            results.append(Result(name, False, f"exception: {e}"))

    suffix = str(int(time.time()*1000))
    users = {}
    def dev(client, n):
        s, body = client.request("POST", "/v1/auth/dev-session", {"email": f"auditws1{n}+{suffix}@example.com", "name": f"Audit {n}"})
        users[n] = (body or {}).get("user", {}).get("id") if isinstance(body, dict) else None
        return s == 200 and bool(users[n]), f"status={s} user={users[n]}"
    check("dev session A", lambda: dev(a, "a"))
    check("dev session B (different user)", lambda: (lambda r: (r[0] and users["b"] != users["a"], r[1]))(dev(b, "b")))

    check("unauthenticated list 401", lambda: (lambda s, _: (s == 401, f"status={s}"))(*anon.request("GET", "/v1/audit/clients")))

    ids = {}
    def create_client():
        s, body = a.request("POST", "/v1/audit/clients", {"name": "Riverview Steel Pvt. Ltd.", "industry": "Manufacturing", "taxId": "aabcr4821k"})
        c = (body or {}).get("client", {})
        ids["client"] = c.get("id")
        return s == 201 and c.get("taxId") == "AABCR4821K" and c.get("status") == "active", f"status={s} client={c}"
    check("create client (taxId uppercased)", create_client)
    check("client validation 400", lambda: (lambda s, b: (s == 400, f"status={s}"))(*a.request("POST", "/v1/audit/clients", {"name": ""})))
    check("client unknown field 400", lambda: (lambda s, b: (s == 400, f"status={s}"))(*a.request("POST", "/v1/audit/clients", {"name": "X", "bogus": 1})))

    def create_engagement():
        s, body = a.request("POST", "/v1/audit/engagements", {"clientId": ids["client"], "name": "Statutory Audit", "period": "FY 2025-26", "assignedTo": "Arjun Mehta", "progress": 40})
        e = (body or {}).get("engagement", {})
        ids["eng"] = e.get("id")
        return s == 201 and e.get("clientName") == "Riverview Steel Pvt. Ltd." and e.get("progress") == 40, f"status={s} eng={e}"
    check("create engagement", create_engagement)
    check("engagement progress >100 400", lambda: (lambda s, b: (s == 400, f"status={s}"))(*a.request("POST", "/v1/audit/engagements", {"clientId": ids["client"], "name": "X", "progress": 101})))
    check("engagement with foreign client 404", lambda: (lambda s, b: (s == 404, f"status={s}"))(*b.request("POST", "/v1/audit/engagements", {"clientId": ids["client"], "name": "Steal"})))
    def patch_engagement():
        s, body = a.request("PATCH", f"/v1/audit/engagements/{ids['eng']}", {"progress": 78, "status": "on_track"})
        e = (body or {}).get("engagement", {})
        return s == 200 and e.get("progress") == 78 and e.get("status") == "on_track", f"status={s}"
    check("patch engagement", patch_engagement)
    def list_clients_count():
        s, body = a.request("GET", "/v1/audit/clients")
        cl = (body or {}).get("clients", [])
        return s == 200 and len(cl) == 1 and cl[0].get("engagements") == 1, f"status={s} clients={cl}"
    check("list clients with active engagement count", list_clients_count)

    def create_finding():
        s, body = a.request("POST", "/v1/audit/findings", {"title": "Possible duplicate invoice - INV-2025-184", "severity": "high", "engagementId": ids["eng"], "meta": {"vendor": "Apex Industrial Supplies", "amount": "84500", "evidence": "Invoice PDF p4"}})
        f = (body or {}).get("finding", {})
        ids["finding"] = f.get("id")
        return s == 201 and f.get("status") == "awaiting" and f.get("clientId") == ids["client"] and f.get("source") == "user", f"status={s} finding={f}"
    check("create finding (client inferred from engagement)", create_finding)
    def accept_finding():
        s, body = a.request("PATCH", f"/v1/audit/findings/{ids['finding']}", {"status": "accepted"})
        return s == 200 and (body or {}).get("finding", {}).get("status") == "accepted", f"status={s}"
    check("accept finding", accept_finding)
    check("bad finding status 400", lambda: (lambda s, b: (s == 400, f"status={s}"))(*a.request("PATCH", f"/v1/audit/findings/{ids['finding']}", {"status": "closed"})))
    check("foreign user patch finding 404", lambda: (lambda s, b: (s == 404, f"status={s}"))(*b.request("PATCH", f"/v1/audit/findings/{ids['finding']}", {"status": "awaiting"})))
    check("missing finding 404", lambda: (lambda s, b: (s == 404, f"status={s}"))(*a.request("PATCH", "/v1/audit/findings/fnd_missing", {"status": "accepted"})))
    check("foreign user list is empty", lambda: (lambda s, b: (s == 200 and b.get("findings") == [] and b.get("clients") is None, f"status={s}"))(*b.request("GET", "/v1/audit/findings")))

    def agent_tool():
        s, body = a.request("POST", "/v1/agent/tools/record_audit_finding/execute", {"input": {"title": "Supporting invoice not located", "severity": "med", "clientId": ids["client"], "meta": {"evidence": "Purchase register row 418"}}})
        s2, lst = a.request("GET", "/v1/audit/findings")
        ai = [f for f in (lst or {}).get("findings", []) if f.get("source") == "ai"]
        return s == 200 and len(ai) == 1 and ai[0].get("status") == "awaiting", f"status={s} body={str(body)[:200]}"
    check("agent tool record_audit_finding", agent_tool)

    passed = sum(1 for r in results if r.ok)
    for r in results:
        print(("PASS" if r.ok else "FAIL") + f"  {r.name}: {r.detail}")
    print(f"\n{passed}/{len(results)} PASS")
    return 0 if passed == len(results) else 1

if __name__ == "__main__":
    raise SystemExit(main())
