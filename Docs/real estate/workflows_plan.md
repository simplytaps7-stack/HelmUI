# Real Estate Workflows — Complete Product Plan (end to end)

Status: **PLAN.** N1–N36 are not built yet. Scope = `Docs/real estate/realestate_planning.md` (merged with `New_planning_additions.md`) + rentals, so the whole business runs in Helm: lead → listing → offer → transaction → handover → rental → retention → reporting.
Branch: `Domain-Plan-04-Real-Estate-AI-Operations-Workspace`. Market: Dubai / UAE (AED). Design reference for the catalog: Small Business workflow catalog on `Domain-Plan-02` (design only, no code merge).

Legend: ⛔ = approval step (nothing leaves the workspace before Approve) · **[you]** = a person does it on a government/official portal, Helm records the result · ✅ built · 🟡 partly · 🔑 needs keys · ❌ not built.

## 1. Rules every workflow follows (from planning §3)
1. **Every step does real work** on app data; only legally personal steps are **[you]**.
2. **Execution levels:** read-only → prepare & approve → controlled execution → restricted (money, legal, sensitive data, publishing need authorization).
3. **Government systems are never faked.** Dubai REST (Form A, Form F), Trakheesi, Ejari, DLD transfer, goAML have no public API: Helm prepares, checks, reminds, then **you** submit and enter the number (permit, MOU, Ejari, title deed, goAML ref). Until then the step shows "waiting for you".
4. **Operational requirements:** trigger + expected outcome per workflow; execution record per external action; idempotency (no double sends); approve/reject recorded; failed steps retry and can be resumed; consent and preferences respected; provenance for AI decisions and outside data; agent vs broker vs owner permissions; audit history.
5. **Fees, deadlines, thresholds are settings** (DLD %, NOC fee, notice days, AML cash threshold, commission %, VAT, retention years).
6. **One Helm agent** — no separate agents per module. Same runner for manual playbooks, chat-generated and automated workflows.

## 2. What exists today

### 2.1 Platform pieces reused
Playbook runner (steps, outputs passed on, pause at approval, resume) · approvals (chat, desk, Telegram, push) · live run card in chat · channels: email (Gmail), Telegram ✅, WhatsApp/SMS/AI call 🔑, LiveKit voice 🔑 · CRM sync 🔑 · documents (upload, extraction) · calendar · tasks + notifications + Web Push · reports (AI vs human, source ROI, god's-eye map) · main + fallback LLM with token caps · computer/browser control.

### 2.2 Data that exists
`re_leads`, `re_properties`, `re_deals`, `re_team_members`, shared `tasks`, `actions`, `calendar_events_cache`, `files`, `notifications`, `playbooks`.

### 2.3 Agent workflows A1–A14 ✅
| Code | Workflow | Steps |
|---|---|---|
| A1 | New Lead Intake | capture + dedupe → qualify + score → match inventory → assign owner → draft first reply → ⛔ (when approval mode on) → send → set next action |
| A2 | Qualification Checklist | find lead → required fields + missing-info questions + next action |
| A3 | True-Lead Gate | find lead → score + status rule → next action + due |
| A4 | Property Match | find lead → match, rank, save shortlist |
| A5 | Visit Booking | find lead → top match + free slot → book → confirmation → reminders |
| A6 | Post-Visit Follow-up | find lead → outcome → follow-up → next task |
| A7 | No-Response Follow-up | due follow-ups day 1/3/7/14/30/60/90, stop on reply/opt-out |
| A8 | Offer Follow-up | find lead → deal summary + nudge + next action |
| A9 | Lead Nurture | find lead → enroll in nurture |
| A10 | Lead Recycling | find lead → re-engage (never opted-out) |
| A11 | My Next Actions | ranked daily plan |
| A12 | Stuck Deal Reminder | deals idle 14+ days → reminder |
| A13 | Appointment Reminder & Prep | viewings next 24 h → prep + reminder |
| A14 | Lost-Lead Close | find lead → close with reason, stop sequences, recycle date |

### 2.4 Broker workflows B1–B15 ✅
B1 capture + dedupe + enrich · B2 route unassigned (rules + load) · B3 SLA escalation · B4 bulk score/gate · B5 high-value brief · B6 due follow-ups · B7 no-show reschedule · B8 recycle dormant/lost · B9 stale deal review · B10 daily digest · B11 AI-vs-human report · B12 source ROI · B13 re-engagement campaign · B14 discount/commission exception · B15 duplicates merge/unmerge.

### 2.5 Status of the full scope
56 workflows in `realestate_planning.md`: ✅ 18 · 🟡 7 · 🔑 2 · ❌ 29. The 🟡/❌ ones are N1–N36 below (🔑 need only keys).

## 3. What we will build

### 3.0 Workflow catalog page (Stage 0)
One page with every workflow (A, B, N) grouped like the planning doc: Lead acquisition · Buyer engagement · Property operations · Viewings · Deals & transactions · Rentals · Marketing · Brokerage & team · Retention. Card = name, description, step count, role, "sends outside" badge, status. Open a card = numbered steps with ⛔ and **[you]** highlighted; buttons **Run now** (live card in chat), **Run with assistant**, **Save as playbook** (one copy, no duplicates). Same look as existing pages.

### 3.1 Property operations
| Code | Workflow | Steps |
|---|---|---|
| N1 | Property onboarding | capture owner + property → create owner contact + property → collect owner ID, title deed (flag missing) → listing agreement pack (Form A details, commission %, term) → ⛔ → send to owner → **[you]** Form A on Dubai REST, enter number → status "Mandate signed" |
| N2 | Listing verification | check required fields (price, size, location, photos, amenities) → check documents (title deed, Form A, owner ID, NOC if needed) → completeness score + missing list → tasks to the agent → mark "Verified" |
| N3 | Property listing | pick verified property → write title + description (EN, optional AR) + highlights → **[you]** Trakheesi permit, enter number (publishing blocked without it) → ⛔ text/photos/price → publish (N6) → status "Listed", 14-day review |
| N4 | Inventory availability | daily: listings older than N days or with an offer/reservation → ask owner/agent to confirm still available (⛔ before owner message) → update status (available / reserved / sold / rented / off-market) → unmatch from shortlists if gone |
| N5 | Property valuation | area/type/size → comparable listings and closed deals in the app + web research with sources (browser tool) → price per sq ft, range, reasoning → save report to Documents → ⛔ → share with owner |
| N6 | Listing distribution | approved listing → portal API when Property Finder / Bayut keys exist 🔑, else export file + copy-ready text → website/social posts drafts → ⛔ → publish/export → store portal ids + permit/QR per channel |
| N7 | Listing expiry monitoring | daily scan Form A end, Trakheesi permit end, exclusivity end → alert agent 30/14/7 days before → renewal pack (N1 steps) → ⛔ → send to owner |
| N8 | Property performance | weekly: enquiries, viewings, offers per listing vs similar → flag stale + price-change suggestion → owner update draft → ⛔ → send → record owner answer, update price (new permit reminder) |

### 3.2 Viewing & appointment operations
| Code | Workflow | Steps |
|---|---|---|
| N9 | Agent scheduling | agent working hours + calendar + open viewings → workload per agent → suggest best agent/slot for new viewings → rebalance overloaded days (broker ⛔) → notify agents |
| N33 | Viewing feedback (upgrade A6) | after viewing: ask buyer for feedback (⛔ when approval mode on) → extract likes/dislikes, budget change → update lead preferences → re-run matching (A4) → next action |

### 3.3 Deal & transaction operations (sale)
| Code | Workflow | Steps |
|---|---|---|
| N10 | Offer preparation | buyer offer details (price, cash/mortgage, deposit, dates, conditions) → check vs asking price + broker rules (B14 if exception) → offer summary with comparables → ⛔ → send to seller → deal stage "Offer made" |
| N11 | Negotiation assistance | record seller answer (accept / counter / reject) → offer history timeline → draft counter reply → ⛔ → send → loop until accepted or closed → on accept start N12/N13 |
| N12 | Reservation management | reserve property (status "Reserved", removed from matching) → reservation deposit + expiry date → reminders before expiry → release or convert to MOU |
| N13 | Deal documentation | checklist: IDs, title deed, Form F, 10% deposit cheque, NOC, mortgage letters, fees → Form F (MOU) details from the deal → ⛔ → **[you]** sign Form F on Dubai REST, enter MOU number → drafts saved to Documents with versions |
| N14 | KYC collection | ID for every party (person or company) → expiry/name checks, missing list → cash payments ≥ threshold (default AED 55,000) or virtual assets → flag "goAML report" → **[you]** file on goAML, enter reference → retention date (default 5 years) → deal cannot close while KYC incomplete (broker override with logged reason) |
| N15 | Transaction closing | milestones: MOU → NOC requested/issued (reminders) → mortgage stages → cost sheet (DLD fee, trustee fee, commission, balance) → ⛔ → send to parties → **[you]** book trustee office, enter date → reminders with document list → **[you]** title deed number → deal "Closed won" (evidence required), start N17, N24 |
| N16 | Payment tracking | payment plan per deal (deposit, mortgage release, balance, commission) → due dates + reminders → record evidence (cheque/transfer) → overdue alerts → shows in Reports |
| N17 | Handover coordination | checklist: keys, access cards, utilities, service charges, snags → schedule handover (calendar) → reminders → sign-off → start N28 |
| N18 | Failed deal recovery | deals closed lost/fallen through → reason analysis → still-active buyer/seller → alternative properties/buyers (matching) → recovery message ⛔ → send → new deal or close |

### 3.4 Rental operations
| Code | Workflow | Steps |
|---|---|---|
| N34 | New tenancy | tenant offer (rent, cheques, start, deposit) → tenant documents (ID, visa, passport) → tenancy contract details → ⛔ (agent + landlord) → send → record signatures + cheques → **[you]** Ejari, enter number → move-in checklist → property "Rented" with lease end |
| N35 | Tenancy renewal | daily: leases ending → alert before the 90-day notice deadline → **[you]** enter allowed increase from DLD rental index (evidence kept) → renewal/notice draft → ⛔ → send → record answer → renew (**[you]** Ejari renewal) or vacating checklist + relist (N3) |
| N36 | Maintenance request | capture request + photos (chat/Telegram/email) → urgency + task → vendor quote requests ⛔ → record quotes → compare + recommend → ⛔ landlord → book vendor → track to done → cost on property record |

### 3.5 Marketing & growth
| Code | Workflow | Steps |
|---|---|---|
| N19 | Market research | what to research (area, type, sale/rent, budget) → app data + web research with sources → comparables, price/sq ft, trend → summary saved to Documents → optional ⛔ → send to client |
| N20 | Marketing campaign (upgrade B13) | audience (consented leads/clients/owners) + property/area → creatives + message per channel with opt-out → consent, 30-day rule, cap → budget entry → ⛔ → send in batches (kill switch) → track replies |
| N21 | Lead generation | import approved sourced list (CSV/portal/website form) with source + consent basis → dedupe (B15) → enrich (B1) → only consented contacts enter outreach (N20) |
| N22 | Campaign performance | per campaign: spend, reach, replies, leads, viewings, deals, revenue → cost per lead/deal → attribution to leads → recommendations → in Reports |

### 3.6 Brokerage & team
| Code | Workflow | Steps |
|---|---|---|
| N23 | Team target tracking | broker sets monthly/quarterly targets (deals, revenue, listings) per agent/team → progress daily → at-risk alerts → forecast from pipeline |
| N24 | Commission management | on close/rent signed: commission (sale %/rent %, VAT) + agent split + co-broker share → invoice → ⛔ broker → send → reminders due/+7/+14 → record payment → agent payout + reconciliation (expected vs received) |
| N25 | Approval routing | broker policies: which action types/amounts need whose approval (agent, broker, owner) → route approval cards → escalate if no answer in N hours → audit |
| N26 | Compliance monitoring | scan required documents per deal/listing/tenancy stage, expiring IDs/permits/contracts, KYC gaps, deadlines (NOC, notice, Ejari) → tasks + alerts → client reminders after ⛔ |
| N27 | Weekly business report | pull leads, conversion, pipeline, closes, commission (expected vs received), spend, expenses, agent performance, SLA → completeness check → vs last period, flag changes → draft → ⛔ → share (email/Telegram/PDF) |
| N31 | Lead distribution (upgrade B2) | add agent availability (calendar/leave), expertise (area, type, language), territory → assignment with reason → broker override → audit |
| N32 | Lost lead analysis (upgrade A14/B8) | lost reasons by source/agent/stage → recoverable list (budget changed, timing) → feeds recycling (A10/B8) |

### 3.7 Customer retention
| Code | Workflow | Steps |
|---|---|---|
| N28 | Post-sale follow-up | thank-you + review request draft → ⛔ → send → 30/90-day check-ins (approval mode respected) → yearly anniversary + market value update |
| N29 | Referral management | ask satisfied clients for referrals (⛔) → referred leads tagged with referrer → referral status + thank-you/reward tracking |
| N30 | Repeat business identification | past buyers/landlords/tenants → signals (lease ending, investment interest, value growth) → "likely to move/sell/invest" list → re-engagement draft ⛔ |

### 3.8 Finance additions (from Reports & Finance)
Expenses and marketing spend entry (category, amount, date, property/campaign) → used by N22, N27; revenue forecast from pipeline × stage probability; SLA and pending-task report.

## 4. New data (all additive, owner-scoped migrations)
**Built as one table, not 14.** Migration `0036_re_records.sql` adds `re_records`: one row per workflow case, with `kind` (listing, sale, tenancy, maintenance, research, campaign, import, target, policy, assignment, feedback, commission, scan, report, settings), `status`, `due_at`, links to lead / property / deal, and `data` (jsonb) holding:
- `fields`: facts given as `key: value` in chat or the workflow sheet (offer price, owner email, rent, end date, ...);
- `numbers`: official numbers you enter on [you] steps (Form A, Trakheesi permit, MOU, goAML, Ejari, title deed, payment reference), with time and person;
- `computed`: each calculation's result (valuation, AML check, cost sheet, commission, cheque schedule, ...);
- `outbox`: drafted messages and their real send status (never repeated once sent, failed or unknown);
- `history`, `missing`, `offers`.

Settings (fees, notice days, AML threshold, commission %, VAT, retention) are one `settings` row; defaults in `apps/api/src/lib/re-ops.ts` (`OPS_DEFAULTS`), changed with `PUT /v1/re/ops/settings`. The tables planned earlier (`re_listings`, `re_offers`, `re_kyc`, `re_tenancies`, ...) were not created; split one out only if a case kind needs its own reporting or indexes.

**Engine:** 7 step tools (`ops_open`, `ops_require`, `ops_compute`, `ops_draft`, `ops_send`, `ops_set`, `ops_task`) and 36 playbooks (`OPS_PLAYBOOKS`). `ops_send` only runs after the approval step of the same run. A [you] step is an approval step that you complete with `POST /v1/re/ops/portal/:actionId {value}` (or the chat card's "Save and continue"); a strict check right after it stops the run if no number was saved. Endpoints: `GET /v1/re/ops/catalog`, `GET /v1/re/ops/cases`, `GET|PUT /v1/re/ops/settings`, `POST /v1/re/ops/portal/:actionId`.

Documents get version history + audit (Documents section).

## 5. Build stages (each: build → API test per workflow → UI check → typecheck/build → full regression → `Docs/test.md` → your review)
| Stage | Builds | Planning phase | Status |
|---|---|---|---|
| 0 | Workflow catalog page (all A/B/N, status, Run now / with assistant / Save as playbook) | all | Built · verified (RE-WF-CAT-01) |
| 1 | Finish Phase 1: N10 offers, N11 negotiation, N31 distribution, N33 viewing feedback | Phase 1 | Built · verified (RE-OPS-01) |
| 2 | Property operations: N1–N8 + contacts, listings | Phase 2 | Built · verified (RE-OPS-01) |
| 3 | Sale transaction: N12–N17 + reservations, milestones, payments, KYC | Phase 2 | Built · verified (RE-OPS-01) |
| 4 | Commission N24 + rentals N34–N36 | Phase 2 | Built · verified (RE-OPS-01) |
| 5 | Brokerage: N9, N23, N25, N26, N27, N32 + expenses, targets, policies | Phase 3 | Built · verified (RE-OPS-01) |
| 6 | Marketing & retention: N18, N19–N22, N28–N30 | Phase 3 | Built · verified (RE-OPS-01) |
| 7 | End-to-end proof: one sale and one rental from first enquiry to after-sale, agent + broker, screenshots, demo + deck update | all | Partly: N1 sale-side shown in browser; full sale + rental walk-through by API test; demo/deck update not done |

Tests per workflow: every step, approval pause/resume, decline path, missing-data path, idempotency (rerun sends nothing twice), owner isolation, [you] steps stay "waiting" until a number is entered.

## 6. Limits (honest)
- Government steps stay **[you]** (Dubai REST, Trakheesi, Ejari, DLD transfer, goAML).
- Portal publishing needs Property Finder / Bayut partner keys; otherwise export for upload.
- WhatsApp, SMS, AI calls, LiveKit, CRM need their keys (code exists, mock-tested).
- Legal amounts/rules are settings with defaults — confirm with your broker/legal team.
- Valuation/market research uses app data + public web pages; not an official DLD valuation.

## 7. Defaults I will use unless you say otherwise
Sale and rental both · off-plan (Oqood, payment plans) as a later add-on · commission 2% sale / 5% rent + 5% VAT (settings) · agent approves own client messages, broker approves invoices, reports, exceptions, policies · English listings with optional Arabic.

## Sources
- Bayut – selling property in Dubai: https://www.bayut.com/mybayut/sell-property-dubai-guide/
- Engel & Völkers – property transfer: https://www.engelvoelkers.com/ae/en/resources/property-transfer-in-dubai-understanding-the-legal-process
- Bayut – contracts and documents: https://www.bayut.com/mybayut/contracts-documentation-buying-properties-dubai/
- DLD – Real Estate Ad Permit: https://dubailand.gov.ae/en/eservices/real-estate-permit-application/
- DLD brokerage practice guide: https://dubailand.gov.ae/media/i31iv1n0/real-estate-brokerage-practice-guide_en.pdf
- Bayut – Trakheesi: https://www.bayut.com/mybayut/trakheesi
- Gulf News – 90-day notice: https://gulfnews.com/business/property/dubai-tenants-get-more-clarity-on-rent-increases-along-with-90-day-notice-1.500038641
- Mondaq – tenancy renewal: https://www.mondaq.com/landlord-tenant-leases/1821204/how-to-renew-a-tenancy-contract-in-dubai-%7c-rules-fees-timeline
- MoE circular – AML report AED 55,000: https://sedd.ae/documents/35529/89238/Circular+No.+5-2022+MOE_REAR+final+clean.pdf/4beba33c-019b-ed77-26bb-ec5b19819e1f
- MoE – 5-year records: https://www.moet.gov.ae/en/-/ministry-of-economy-obligates-real-estate-brokers-agents-in-the-country-to-maintain-records-transactions-data-for-at-least-five-years
