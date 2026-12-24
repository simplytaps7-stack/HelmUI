# Small Business workflows S1-S12: invoices, proposals, suppliers, contracts, tasks, inbox, summary, report. No provider is contacted.
# Run: python payload_api/sb_ops/test_sb_ops.py [--base-url=http://localhost:8787]
import os, sys, threading, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sb_leads"))
from sbclient import client, done, ok, RUN, sql
a, b = client("olga"), client("pete"); mail = f"acme{RUN}@example.com"
a("PATCH", "/v1/sb/settings", {"currency": "EUR", "maxDraftsPer24h": 10, "sendStartHour": 0, "sendEndHour": 24, "workDays": [0, 1, 2, 3, 4, 5, 6]}); a("POST", "/v1/sb/team", {"name": "Sara Lind"})
cards = lambda run: [x for x in a.actions() if x["data"].get("workflowRunId") == run["id"]]
waiting = lambda r: any(s.get("status") == "waiting_approval" for s in r.get("stepStates") or [])
ok("37 workflows listed", len(a("GET", "/v1/sb/workflows")[1]["workflows"]) == 37)

r = a.run("S1", f"run S1: client: Acme Ltd, email: {mail}, service: Bookkeeping"); ok("S1 prepares the welcome message", waiting(r) and cards(r)[0]["data"]["to"] == [mail], r)
tasks = a.tool("task_overview"); ok("S1 creates the checklist and asks for the missing phone", tasks["open"] >= 6 and any("phone" in t["title"] for t in tasks["next"] + tasks["overdue"]), tasks)
a.tool("client_onboard", text=f"client: Acme Ltd, email: {mail}, service: Bookkeeping"); ok("running it again makes no copies", a.tool("task_overview")["open"] == tasks["open"] and a("GET", "/v1/re/leads")[1]["stats"]["total"] == 1)

i = a.tool("invoice_create", text=f"run S5: client: Acme Ltd, email: {mail}, items: Website x2 @ 1,200.50; Hosting x12 @ 19.99, tax: 5%, due: 14 days")["invoice"]
ok("invoice sums are exact", (i["subtotal"], i["tax"], i["total"]) == (2640.88, 132.04, 2772.92) and i["currency"] == "EUR", i)
nums = []; ts = [threading.Thread(target=lambda: nums.append(a.tool("invoice_create", client="Bulk", items=[{"name": "x", "qty": 1, "price": 1}])["invoice"]["number"])) for _ in range(5)]; [t.start() for t in ts]; [t.join() for t in ts]
ok("invoice numbers never repeat", len(set(nums)) == 5 and i["number"] not in nums, nums)
ok("an invoice needs items", "error" in a.tool("invoice_create", client="Acme Ltd")); ok("a wrong due date is refused", "error" in a.tool("invoice_create", text="client: A, amount: 5, due: 2026-02-31"))
s = a.tool("invoice_send", recordId=i["id"]); ok("sending an invoice needs approval", s["action"]["status"] == "awaiting_review" and "2,772.92" in s["preview"], s)
rid = i["id"]; ok("another account cannot touch it", b("POST", f"/v1/sb/invoices/{rid}/payments", {"reference": "x1"})[0] == 404 and "error" in b.tool("invoice_send", recordId=rid) and not b("GET", "/v1/sb/records")[1]["records"])
sql(f"update sb_records set status = 'sent', due_at = now() - interval '3 days' where id = '{rid}'")
rm = a.tool("invoice_reminders"); ok("a late invoice gets one reminder card", rm["late"] == 1 and rm["invoices"][0]["reminder"] == "awaiting_review", rm); n = len(a.actions()); a.tool("invoice_reminders"); ok("no second reminder in the same week", len(a.actions()) == n)
res = []; ts = [threading.Thread(target=lambda k=k: res.append(a("POST", f"/v1/sb/invoices/{rid}/payments", {"amount": 1000, "reference": f"bank {k}"})[0])) for k in range(4)]; [t.start() for t in ts]; [t.join() for t in ts]
ok("payments at the same time never go over the total", sorted(res) == [200, 200, 400, 400], res)
p = a("POST", f"/v1/sb/invoices/{rid}/payments", {"reference": "bank rest"})[1]; ok("the rest closes the invoice", p["invoice"]["status"] == "paid" and p["open"] == 0, p); ok("paid once", a("POST", f"/v1/sb/invoices/{rid}/payments", {"reference": "again"})[0] == 409)
r = a.run("S5", f"run S5: client: Zeta, email: z{RUN}@example.com, amount: 1500, for: Audit"); ok("S5 waits for approval", waiting(r) and "1,500" in cards(r)[0]["data"]["body"], r)

a("POST", "/v1/sb/services", {"name": "Bookkeeping", "price": 450}); r = a.run("S4", "run S4: client: Acme Ltd"); ok("S4 uses the owner's own prices", waiting(r) and "450" in cards(r)[0]["data"]["body"], r)
r = a.run("S4", "run S4: client: Nobody"); ok("S4 needs a saved client", r["status"] == "failed", r)

t = a.tool("task_capture", text="- Call the printer by Friday, Sara, urgent\n2) Send tax papers due 2027-01-31\nSend tax papers due 2027-01-31"); T = t["tasks"]
ok("notes become tasks", t["created"] == 2 and T[0]["owner"] == "Sara Lind" and T[0]["priority"] == "high" and T[1]["dueAt"].startswith("2027-01-31") and t["alreadyThere"] == 1, t)
r = a.run("S8", "run S8: Order paper by tomorrow; Clean desk"); ok("S8", r["status"] == "succeeded", r)

r = a.run("S9", "run S9: vendor: PrintCo, item: 500 flyers, price: 120, delivery: 5 days, email: p@printco.com\nvendor: FastInk, item: 500 flyers, price: 95, email: f@fastink.com"); ok("S9 recommends the lower price and waits", waiting(r) and cards(r)[0]["data"]["to"] == ["f@fastink.com"], r)
cmp = a.tool("vendor_compare", item="500 flyers"); ok("missing details are named", "delivery time" in cmp["quotes"][0]["missing"] and "25" in cmp["recommendation"]["why"], cmp)
ok("no order without a price", "error" in a.tool("purchase_request", recordId=""))

r = a.run("S11", "run S11: contract: Office lease, party: Tower Co, expires: 2027-01-20, signed: no"); ok("S11", r["status"] == "succeeded", r)
c = a.tool("contracts_expiring", days=60); ok("end date and missing signature are flagged", c["expiring"][0]["title"] == "Office lease" and c["incomplete"][0]["missing"] == ["signature"], c)

sql(f"insert into mail_messages (id, user_id, from_email, from_name, subject, body_text, label, received_at) values ('m1{RUN}', '{a.id}', 'new@buyer.com', 'New Buyer', 'Price?', 'How much is bookkeeping?', 'inbox', now()), ('m2{RUN}', '{a.id}', 'noreply@shop.com', 'Shop', 'Sale', 'unsubscribe here', 'inbox', now()), ('m3{RUN}', '{a.id}', 'x@bank.com', 'Bank', 'Final notice', 'Payment overdue', 'inbox', now())")
x = a.tool("inbox_triage"); K = {q["from"]: q for q in x["messages"]}; ok("inbox is sorted, enquiries get a draft", (K["New Buyer"]["kind"], K["Shop"]["kind"], K["Bank"]["kind"]) == ("new enquiry", "other", "urgent") and K["New Buyer"]["draft"] == "awaiting_review" and not K["Shop"]["draft"], x)
r = a.run("S7"); ok("S7", r["status"] == "succeeded", r); r = a.run("S10"); ok("S10", r["status"] == "succeeded", r); d = a("GET", "/v1/sb/summary")[1]; ok("the summary counts real records", d["approvals"] > 3 and d["leads"]["open"] == 1, d)
rp = a.tool("business_report", days=7); M = {q["metric"]: q["now"] for q in rp["metrics"]}; ok("report numbers match", M["New leads"] == 1 and M["Paid"] == 2772.92 and M["Invoiced"] == 2772.92, M)
r = a.run("S12"); ok("S12 waits before it is emailed", waiting(r) and cards(r)[0]["data"]["to"] == [a.email], r)
r = a.run("S6", "run S6 for Acme Ltd"); ok("S6 books and waits", waiting(r), r); ok("S2 and S3", a.run("S2")["status"] == "succeeded" and waiting(a.run("S3", f"run S3: Lia Moss, lia{RUN}@example.com, bookkeeping")))
done()
