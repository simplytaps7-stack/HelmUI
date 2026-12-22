# Real Estate Workflows — Complete Plan (lead → listing → deal → transfer → rental → after-sale)

Status: **PLAN, waiting for the owner's go-ahead.** Nothing in section 3 is built yet.
Branch: `Domain-Plan-04-Real-Estate-AI-Operations-Workspace`. Market: Dubai / UAE (AED).
Source of the workflow list: `Docs/real estate/realestate_planning.md` (Workflows section) + the Small Business workflow catalog on `Domain-Plan-02` (design only, no code merge) + research on the Dubai sale/rental process (sources at the end).

## 1. Rules every workflow follows

1. **Every step does real work** on data in the app (leads, properties, deals, calendar, documents, tasks). A step is never only a to-do, except where the step is a person's job by law (marked **[you]**).
2. **Approval before anything leaves the workspace.** Emails, Telegram/WhatsApp/SMS, portal publishing, reports to clients and invoices stop at a **Approve** step (marked **⛔ Approval**). Approve/Decline works from chat, the approval desk and Telegram/phone push.
3. **Government systems are not faked.** DLD / Dubai REST, Trakheesi, Ejari, goAML and trustee offices have no public API for us. Helm prepares the documents, checks what is missing, tracks the deadline and reminds; **you submit on the official portal**, then Helm records the number (permit no., Ejari no., title deed no.) and the step turns green. Until then the step shows "waiting for you".
4. **Fees, deadlines and thresholds are settings, not code** (DLD fee %, NOC fee, notice days, AML cash threshold, commission %), because sources disagree and rules change.
5. **Every run is visible**: live step card in chat, run history, audit log, the result of each step.
6. Same building blocks as today's A1: playbook runner + registered tools + approval gate + live run card.

## 2. What exists today (built and tested)

### 2.1 Platform pieces we reuse
| Piece | What it does |
|---|---|
| Playbook runner | Runs steps in order, passes outputs between steps, pauses at approval, resumes after Approve |
| Approvals | Approval cards in chat, approval desk, decline/approve, audit |
| Live run card | Shows each step's status live in chat |
| Channels | Email (Gmail via Composio), Telegram (live), WhatsApp + SMS (code ready, needs keys), AI phone call (Twilio, needs keys), LiveKit live voice (needs keys) |
| CRM sync | HubSpot / Salesforce / Zoho / webhook |
| Documents | Upload, OCR/extraction, library |
| Calendar | Events, viewings, Google Calendar via connector |
| Tasks + notifications | Tasks with due dates, in-app + Web Push |
| Reports | Sales dashboard (AI vs human), source ROI, god's-eye map (broker) |
| AI | Main LLM + fallback LLM, token caps, chat tools, computer/browser control |

### 2.2 Data that exists
`re_leads`, `re_properties`, `re_deals`, `re_team_members`, plus shared `tasks`, `actions` (approvals), `calendar_events_cache`, `files`, `notifications`, `playbooks`.

### 2.3 Agent lead workflows (A1–A14) — all steps work today
| Code | Workflow | Steps |
|---|---|---|
| A1 | New Lead Intake | 1 Received: capture + dedupe · 2 Understand: qualify + score · 3 Check: match inventory · 4 Check: assign owner · 5 Prepare: draft first reply · 6 ⛔ Approval (when approval mode is on) · 7 Execute: send reply · 8 Set next action |
| A2 | Qualification Checklist | 1 Find the lead · 2 Required fields + missing-info questions + next action |
| A3 | True-Lead Gate | 1 Find the lead · 2 Score + status rule (qualified / nurture / junk review) · 3 Next action + due date |
| A4 | Property Match | 1 Find the lead · 2 Match, rank, save shortlist |
| A5 | Visit Booking | 1 Find the lead · 2 Top match + free slot, book viewing, confirmation (guardrailed), reminders |
| A6 | Post-Visit Follow-up | 1 Find the lead · 2 Record outcome, follow-up message, next task |
| A7 | No-Response Follow-up | 1 Run due follow-ups (day 1/3/7/14/30/60/90), stop on reply/opt-out |
| A8 | Offer Follow-up | 1 Find the lead · 2 Deal summary + nudge + next action |
| A9 | Lead Nurture | 1 Find the lead · 2 Enroll in nurture check-ins |
| A10 | Lead Recycling | 1 Find the lead · 2 Re-engage dormant/lost (never opted-out) |
| A11 | My Next Actions | 1 Ranked daily plan per lead |
| A12 | Stuck Deal Reminder | 1 Deals idle 14+ days → reminder + notification |
| A13 | Appointment Reminder & Prep | 1 Viewings in next 24 h → prep checklist + reminder |
| A14 | Lost-Lead Close | 1 Find the lead · 2 Close as lost with reason, stop sequences, optional recycle date |

### 2.4 Broker workflows (B1–B15) — work today
B1 capture + dedupe + enrich · B2 route unassigned leads · B3 first-response SLA escalation · B4 bulk score/gate · B5 high-value lead brief · B6 run due follow-ups · B7 no-show reschedule · B8 recycle dormant/lost · B9 stale deal review · B10 daily broker digest · B11 AI-vs-human report · B12 source ROI · B13 re-engagement campaign (consent, 30-day rule, kill switch) · B14 discount/commission exception (broker decides) · B15 duplicate scan + merge/unmerge.

### 2.5 Gaps
- No **workflow catalog page** (steps, approval step, "Run with assistant", "Save as playbook"). The Workflows page shows 4 cards marked "Not configured".
- From `realestate_planning.md` not built: **Property listing**, **Market research**, **Deal documentation**, **Weekly business report**.
- Nothing yet for: seller/landlord side, sale transaction after the offer, rentals, compliance (KYC/AML), commission invoicing, document expiry.

## 3. What we will build

### 3.0 Workflow catalog page (Stage 1)
- One page listing all workflows (A1–A14, B1–B15 and the 17 new ones), grouped by stage of the client journey: **Leads · Listings · Sale · Rentals · Compliance & money · Insight & marketing**.
- Each card: name, short description, number of steps, who uses it (agent / broker), external-send badge.
- Opening a card: numbered steps with the approval step highlighted and **[you]** steps marked; buttons **Run now** (starts the playbook, live card in chat), **Run with assistant** (chat walks through it), **Save as playbook** (one copy only, no duplicates).
- Same look as the existing real-estate pages (no redesign).

### 3.1 Listings (seller / landlord side)

**N1 Seller / Landlord Onboarding** (agent)
1. Capture owner and property (from chat, form or lead).
2. Create/update the owner contact and the property record.
3. Collect documents: owner Emirates ID / passport, title deed; flag what is missing.
4. Price estimate: comparable listings and past deals in the app for the same area/type/size (range + reasoning).
5. Prepare the listing agreement pack (**Form A** details pre-filled, commission %, term).
6. ⛔ Approval: you review the pack and price.
7. Send the pack to the owner (email/Telegram).
8. **[you]** Sign Form A on Dubai REST → enter the Form A number; property status becomes "Mandate signed".
Done when: property has owner, documents, price range and Form A number.

**N2 Listing Launch** (agent; covers "Property listing" in the planning doc)
1. Pick the property with a signed mandate.
2. Check readiness: photos, size, price, Form A, documents.
3. Write the listing: title, description (EN, optional AR), highlights, amenities.
4. **[you]** Apply for the **Trakheesi advertising permit** → enter permit number (Helm blocks publishing without it).
5. ⛔ Approval: you review the listing text, photos and price.
6. Publish: portal API when partner keys exist (Property Finder / Bayut); otherwise export file + copy-ready text for upload.
7. Mark property "Listed", start enquiry tracking, set a 14-day review.
Done when: permit number stored, listing approved, published or exported.

**N3 Stale Listing Review** (agent; scheduled weekly)
1. Find listings with few enquiries/viewings in N days.
2. Compare price with similar listings and recent deals.
3. Suggest: price change, new photos, better description or new channel.
4. Draft the message to the owner with the suggestion.
5. ⛔ Approval.
6. Send to the owner; record the owner's answer; update price/listing if agreed (new permit reminder if needed).

### 3.2 Sale transaction

**N4 Offer & Negotiation** (agent + broker)
1. Record the buyer's offer on the deal (price, terms, cheque/mortgage, dates).
2. Check against asking price and broker rules (discount/commission exception → B14 if needed).
3. Draft the offer summary for the seller.
4. ⛔ Approval.
5. Send to the seller; record accept / counter / reject; loop counter-offers on the deal timeline.
6. On acceptance: deal stage "Offer accepted", start N5.

**N5 Deal Documentation: Form F (MOU) → Transfer** (agent; covers "Deal documentation")
1. Build the deal checklist: buyer and seller IDs, title deed, Form F, 10% deposit cheque, developer NOC, mortgage letters (if any), DLD fee (setting, default 4%), trustee fee, agency fee.
2. Prepare the Form F (MOU) details from the deal.
3. ⛔ Approval: you check the terms.
4. **[you]** Create/sign Form F on Dubai REST → enter MOU number; record deposit cheque.
5. Request developer **NOC**: draft the request, track status, remind every N days.
6. Mortgage branch (if any): hand over to N6.
7. Calculate the money at transfer (DLD fee, trustee fee, commission, balance) and draft a cost sheet for both parties.
8. ⛔ Approval of the cost sheet, then send.
9. **[you]** Book the trustee office appointment → enter date; reminders to all parties with the document list.
10. **[you]** Transfer completed → enter title deed number; deal "Closed won"; start N7 and N12.

**N6 Mortgage Tracking** (agent)
1. Record bank, amount, broker/bank contact.
2. Track: pre-approval → valuation → final offer letter → release letter (seller's mortgage, if any).
3. Remind before each deadline; notify agent when a stage is late.
4. Missing-document requests to the buyer (draft → ⛔ approval → send).

**N7 Handover & After-sale** (agent)
1. Handover checklist: keys, access cards, utilities (DEWA), service charges, snag list.
2. Draft thank-you + review request.
3. ⛔ Approval, then send.
4. Ask for referrals after 30 days (approval first).
5. Add the client to anniversary check-ins (yearly, opt-out respected).

### 3.3 Rentals

**N8 New Tenancy** (agent)
1. Record tenant offer: rent, number of cheques, start date, deposit.
2. Collect tenant documents (ID, visa, passport); flag missing.
3. Prepare tenancy contract details.
4. ⛔ Approval (you and landlord).
5. Send to both parties; record signatures and cheques.
6. **[you]** Register **Ejari** → enter Ejari number.
7. Move-in checklist and reminders; property becomes "Rented" with lease end date.

**N9 Tenancy Renewal** (agent; scheduled daily)
1. Find leases ending soon; alert **before the 90-day notice deadline** (setting).
2. Check rent against the DLD rental index (**[you]** enter the allowed increase from the DLD calculator, Helm keeps the evidence).
3. Draft the renewal offer / notice for the landlord to approve.
4. ⛔ Approval.
5. Send to the tenant; record the answer.
6. Renew: new contract details, cheques, **[you]** Ejari renewal number; or start vacating checklist.

**N10 Maintenance Request** (agent / property manager)
1. Capture the request from the tenant (chat/Telegram/email) with photos.
2. Classify urgency; create a task.
3. Ask vendors for quotes (draft → ⛔ approval → send); record quotes.
4. Compare quotes; recommend one.
5. ⛔ Approval by the landlord.
6. Book the vendor; track to done; close with cost on the property's record.

### 3.4 Compliance & money

**N11 Client KYC / AML Check** (agent; runs inside N4/N5/N8)
1. Collect ID for every party (individual or company documents).
2. Check names, expiry dates, missing documents.
3. Flag when cash payments (single or linked) reach the threshold (setting, default AED 55,000) or any virtual-asset payment → "goAML report needed".
4. **[you]** File the report on goAML → enter reference number.
5. Keep records for 5 years (retention setting); deal cannot close while KYC is incomplete (broker can override with a reason, logged).

**N12 Commission Invoice & Collection** (agent + broker)
1. On deal close/rent signed: calculate commission (sale % or rent %, setting) and agent split.
2. Prepare the invoice (VAT setting, due date, bank details).
3. ⛔ Approval.
4. Send the invoice; mark "Sent".
5. Payment reminders at due date and +7/+14 days (approval mode respected).
6. Record payment; agent payout line; shows in Reports & Finance.

**N13 Document Expiry & Missing Documents** (scheduled daily)
1. Scan documents and records for expiry dates: IDs, permits (Trakheesi), Form A, tenancy contracts, Ejari.
2. Flag missing signatures / missing required documents per deal stage.
3. Notify the owner of the record; create tasks; client reminder only after ⛔ approval.

### 3.5 Insight & marketing

**N14 Market Research** (agent/broker; covers "Market research")
1. Ask what to research (area, type, budget, sale/rent).
2. Collect data: listings and deals in the app + web research through the browser tool (sources saved).
3. Comparable sales and rents, price per sq ft, trend.
4. Summary with sources; save to Documents.
5. Optional: ⛔ approval, then send to the client.

**N15 Weekly Business Report** (broker; scheduled weekly; covers "Weekly business report")
1. Pull leads, conversion, pipeline, deals closed, commission, marketing spend, agent performance.
2. Check the period and data completeness.
3. Compare with last week / month; flag unusual changes.
4. Draft the report.
5. ⛔ Approval.
6. Share (email/Telegram/PDF) to the chosen people.

**N16 Marketing Campaign** (agent/broker)
1. Choose audience (consented leads/clients only) and property/area.
2. Draft message per channel (email, Telegram, WhatsApp), with opt-out line.
3. Check consent, 30-day rule, send cap.
4. ⛔ Approval.
5. Send in batches; kill switch available.
6. Track replies/enquiries; campaign result into Reports (spend vs leads vs deals).

**N17 Daily Briefing** (agent and broker; scheduled every morning)
1. Today's viewings, meetings and deadlines (NOC, mortgage, Ejari, renewal notices).
2. Follow-ups due and leads waiting for a reply.
3. Approvals waiting for you; overdue invoices.
4. One short summary in chat + push.

## 4. New data needed
| Table | For |
|---|---|
| `re_contacts` (owners, landlords, tenants, developers, vendors) | N1, N8, N10 |
| `re_listings` (permit no., Form A no., status, portal ids, review date) | N1–N3 |
| `re_deal_steps` / deal checklist (MOU no., NOC, mortgage stage, trustee date, title deed no.) | N4–N7 |
| `re_offers` (offer / counter history) | N4 |
| `re_tenancies` (rent, cheques, start/end, Ejari no., notice date) | N8, N9 |
| `re_maintenance` + vendor quotes | N10 |
| `re_kyc` (party, documents, cash flags, goAML ref, retention date) | N11 |
| `re_invoices` + payments + agent payouts | N12 |
| `re_settings` additions (fees, notice days, AML threshold, commission %, VAT) | all |
All additive (new tables/columns, migrations), scoped by owner like today.

## 5. Stages (each: build → tests → screenshots → `Docs/test.md` evidence → your review)
| Stage | Builds | Size |
|---|---|---|
| 1 | Workflow catalog page + A1–A14 / B1–B15 in it + Save as playbook (no duplicates) + Run now / Run with assistant | Small |
| 2 | Listings: N1, N2, N3 + `re_contacts`, `re_listings` | Medium |
| 3 | Sale: N4, N5, N6, N7 + offers, deal checklist | Large |
| 4 | Rentals: N8, N9, N10 + tenancies, maintenance | Medium |
| 5 | Compliance & money: N11, N12, N13 + KYC, invoices | Medium |
| 6 | Insight & marketing: N14, N15, N16, N17 | Medium |
| 7 | End-to-end test: one sale and one rental from first enquiry to after-sale, as agent and broker; updated demo + deck | Small |

Tests per stage: API test suite per workflow (every step, approval pause/resume, decline path, missing-data path, owner isolation), UI check of the catalog and run card, typechecks/builds, full regression.

## 6. Limits (honest)
- Government steps stay **[you]**: Dubai REST (Form A, Form F), Trakheesi, Ejari, DLD transfer, goAML. Helm prepares, checks, reminds and records; it never claims they are done.
- Portal publishing needs Property Finder / Bayut partner keys; without them Helm exports for upload.
- WhatsApp / SMS / calls need their provider keys (code exists).
- Legal amounts and rules are settings with defaults; please confirm them with your broker/legal team.
- Market research uses the app's data plus public web pages; it is not an official DLD valuation.

## 7. Questions for you before Stage 1
1. Sale **and** rental both needed, or sale first?
2. Off-plan (developer projects, Oqood, payment plans) — add as a later stage or skip?
3. Commission defaults: sale % and rent % you use; VAT on invoices yes/no.
4. Who approves what: agent approves own sends, broker approves invoices/reports/exceptions — correct?
5. Arabic listing text needed?

## Sources
- Bayut – selling property in Dubai: https://www.bayut.com/mybayut/sell-property-dubai-guide/
- Engel & Völkers – property transfer process: https://www.engelvoelkers.com/ae/en/resources/property-transfer-in-dubai-understanding-the-legal-process
- Bayut – contracts and documents: https://www.bayut.com/mybayut/contracts-documentation-buying-properties-dubai/
- DLD – Real Estate Ad Permit: https://dubailand.gov.ae/en/eservices/real-estate-permit-application/
- DLD brokerage practice guide: https://dubailand.gov.ae/media/i31iv1n0/real-estate-brokerage-practice-guide_en.pdf
- Bayut – Trakheesi: https://www.bayut.com/mybayut/trakheesi
- Gulf News – 90-day notice: https://gulfnews.com/business/property/dubai-tenants-get-more-clarity-on-rent-increases-along-with-90-day-notice-1.500038641
- Mondaq – tenancy renewal: https://www.mondaq.com/landlord-tenant-leases/1821204/how-to-renew-a-tenancy-contract-in-dubai-%7c-rules-fees-timeline
- MoE circular – real estate AML report (AED 55,000): https://sedd.ae/documents/35529/89238/Circular+No.+5-2022+MOE_REAR+final+clean.pdf/4beba33c-019b-ed77-26bb-ec5b19819e1f
- MoE – 5-year record keeping: https://www.moet.gov.ae/en/-/ministry-of-economy-obligates-real-estate-brokers-agents-in-the-country-to-maintain-records-transactions-data-for-at-least-five-years
