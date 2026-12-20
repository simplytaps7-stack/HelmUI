# Broker / Principal — Lead Journey (End-to-End)

## Purpose
Design a **true lead-to-close** journey for the Broker/Principal in HelmUI Real Estate workspace. Focus: get real leads, respond fast, qualify honestly, route to the right agent, nurture until decision, close, and measure AI vs human revenue impact.

This is the **broker-side picture** (control, routing, quality, ROI). The agent-side execution journey is in `../agent/lead_journey.md`.

## MVP scope (build first, validate with real brokerages/developers)
1. **AI lead response + qualification** (speed-to-lead, structured qualification).
2. **Automated follow-up + lead recycling** (90-day nurture, inactive re-engage).
3. **Sales pipeline + AI vs human performance** (measurable conversion/revenue).

Do **not** build all 10 automation modules first. Add WhatsApp/voice/outreach/inventory enrichment only after MVP proves conversion lift.

## What a “true lead” means (broker definition)
A record becomes a **true lead** only when minimum truth is captured and verified:
- **Identity:** name + one reachable channel (phone/email/WhatsApp) with consent/source.
- **Intent:** buy/rent/sell/invest + property type + area/location preference.
- **Fit:** budget range + timeline.
- **Ownership:** assigned owner (agent/team) + next action + due time.
- **Source/proof:** source captured (portal, website, walk-in, referral, campaign, WhatsApp, call) and deduped.

**Lead quality states**
- `new` — captured, not contacted.
- `contacted` — response sent/call attempted, no qualification yet.
- `qualified` (true lead) — intent/budget/timeline/location known, real opportunity.
- `nurture` — real but not now (future timeline / not ready).
- `visit_booked` / `offer` / `negotiation` / `won` — pipeline progression.
- `lost` — invalid, duplicate, unreachable, no fit, or closed elsewhere (reason required).
- `recycled` — old/inactive lead re-entered into nurture sequence.

## Bigger picture (broker)
- **Duty:** Make sure every enquiry becomes a measured outcome (qualified, nurtured, won, or cleanly closed) with no silent drops.
- **Nature of work:** Set rules, monitor funnel health, intervene on high-value deals, coach team, protect brand/compliance.
- **Business outcome:** higher speed-to-lead, higher visit rate, higher booking conversion, lower wasted agent time, recovered lost leads.

## Both sides of the picture

| Stage | Lead / prospect sees | Agent does (execution) | Broker sees / controls |
|---|---|---|---|
| Capture | Submits enquiry, gets instant acknowledgement | Gets assigned lead with context | Source, volume, cost, duplicates, routing rule |
| First response | Gets response within minutes (human/AI-assisted) | Calls/messages, confirms need | Speed-to-lead SLA, missed-lead alerts |
| Qualification | Answers simple questions | Captures budget/location/timeline/intent | Qualification rate, junk-lead rate, script quality |
| Routing/assignment | Talks to right person | Accepts/works lead | Routing by area/budget/language/availability; reassignment |
| Visit/meeting | Receives options and booking confirmation | Matches property, schedules visit | Visit rate, no-show rate, agent load |
| Offer/negotiation | Gets clear proposal/follow-up | Updates deal stage, logs objections | Pipeline value, stuck deals, approvals for key terms |
| Follow-up/nurture | Helpful check-ins, not spam | Uses approved templates/tasks | Sequence performance, opt-out/complaints, compliance |
| Close/lost | Clear next step or respectful close | Marks won/lost with reason | Win/loss reasons, revenue, commission, AI-vs-human ROI |

## End-to-end journey (broker view)

### 1. Lead capture (get leads)
- **Inputs:** website/form, portal listing enquiry, WhatsApp/call, walk-in, referral, campaign import, manual entry.
- **System:** create lead record (source, timestamp, contact, raw message), dedupe by phone/email, auto-acknowledge.
- **Tech (now/simple):** `POST /v1/leads` (exists), lead source field, activity entry; import via CSV later.
- **Tech (next):** webhook/import adapters per source; dedupe rules; consent flag.
- **Dashboard:** New leads today, by source, duplicates merged, missing contact info.
- **Broker control:** which sources are active, required fields, assignment rules.

### 2. Speed-to-lead (first response SLA)
- **Goal:** first meaningful response within 1–5 minutes during business hours.
- **System:** create “first response” task/SLA timer on new lead; notify assigned agent; escalate to broker if breached.
- **AI role (safe):** draft first response / qualification questions; auto-send only for approved templates/channels.
- **Human-in-loop:** AI sends autonomously behind guardrails (Autonomy policy v2); humans monitor/take over. Former note: start with human send + AI draft.
- **Dashboard:** median/95p response time, SLA breached count, after-hours queue.
- **Both sides:** lead gets quick acknowledgement; agent gets clear next step; broker sees misses.

### 3. Qualification (make it a true lead)
- **Agent/AI collects:** name, buy/rent, budget, area, property type, bedrooms, timeline, financing/cash, decision maker, contact preference.
- **System:** qualification checklist + score; move `new/contacted` -> `qualified` only when required fields met.
- **True-lead gate (simple score):**
  - Reachable contact (must)
  - Clear intent (must)
  - Budget range (must)
  - Timeline (must)
  - Location/type (must)
  - Score 0–100; >=60 = qualified, 30–59 = nurture, <30 = unqualified/junk (reason).
- **Dashboard:** qualified rate, junk rate, top disqualification reasons, qualification by source.
- **Broker control:** qualification questions/script, score threshold, required fields.

### 4. Assignment & ownership
- **System:** assign by rule (area, budget band, language, round-robin, availability) or broker manual assign.
- **SLA:** agent must accept/contact within X minutes; unaccepted leads auto-reassign.
- **Dashboard:** unassigned leads, reassigned leads, load per agent.
- **Broker action:** reassign high-value leads, balance workload.

### 5. Property match & visit booking
- **System:** match qualified lead to properties (`/v1/properties`) by budget/area/type; log suggested shortlist.
- **Agent action:** confirm shortlist, schedule viewing (calendar), capture visit outcome.
- **Human-in-loop:** booking confirmation message draft by AI, approved/sent by human per policy.
- **Dashboard:** qualified-to-visit rate, visit no-show rate, time-to-visit.

### 6. Offer, negotiation, close
- **System:** create/link deal (`/v1/deals`) when offer/negotiation starts; track stage, value, expected commission, blockers.
- **Broker role:** approve pricing/commission exceptions, join strategic negotiation, resolve blockers.
- **Dashboard:** pipeline by stage, stuck deals, win rate, forecast.
- **Close rule:** won requires deal value + close date + property/lead link; lost requires reason.

### 7. Follow-up & nurture (no lead dropped)
- **Triggers:** no response, visit done, offer sent, not-now timeline, inactive 7/14/30/90 days.
- **System:** create next follow-up task + due date; schedule reminders/notifications; sequence pauses on reply/opt-out.
- **AI role:** suggest next message, summarize conversation, propose next best action.
- **Human-in-loop:** no spam/blast; approved templates; opt-out respected.
- **Dashboard:** due/overdue follow-ups, nurture pool, recovery rate.

### 8. Lead recycling (recover lost opportunities)
- **When:** old leads marked inactive/lost-no-response/not-now after cooldown.
- **System:** re-open as `recycled` with reason and new owner/SLA; start short re-engagement sequence.
- **Dashboard:** recycled leads, reactivated rate, recycled-to-won revenue.

### 9. Reporting (AI vs human performance)
- **Core KPIs:** new leads, response time, qualified rate, visit rate, win rate, time-to-close, revenue, recovered revenue.
- **AI vs human:** compare leads handled with AI assist vs manual only (response time, qualification rate, visits, closes) — only when data is tagged.
- **Broker view:** business-level; drill down by source, agent, campaign, property type.

## Dashboard (broker) — how it looks

### A. Lead Command Center (top)
- KPI cards: New leads (today/7d), Avg first response, Qualified rate, Visits booked, Deals won, Recovered revenue.
- Alert strip: “12 leads missed SLA”, “8 unassigned”, “15 follow-ups overdue”.

### B. Funnel (left/main)
- Funnel: New -> Contacting -> Contacted -> Qualified -> Viewing -> Offer -> Closing -> Won/Lost (Nurturing/Dormant side states; canonical list `lead_chat.md` §1.1).
- Conversion % per step + drop-off count.

### C. Lead queue (main table)
- Columns: lead, source, score, status, owner, last touch, next action, SLA timer, value.
- Filters: new/unassigned/needs attention/qualified/nurture/recycled/overdue.
- Actions: assign, call/message draft, mark qualified, schedule visit, recycle, close lost.

### D. AI vs Human performance (right/below)
- Chart/table: AI-assisted vs human-only for response time, qualification, visit, close, revenue.
- Note: “assist”, not “replace human”.

### E. Follow-up & recycling panel
- Due today/overdue, sequences active, recycled opportunities, opt-outs.

## Tech plan (simple, maps to current Helm)

| Need | Current Helm capability | MVP implementation |
|---|---|---|
| Lead records | `re_leads` + `/v1/leads` + workspace UI | extend fields: score, next_action_at, last_contact_at, lost_reason, owner, consent |
| True-lead gate | manual status | add qualification checklist/score in lead detail + status rules |
| SLA/follow-up | tasks/notifications/activity exist | create tasks/reminders on lead events; overdue views |
| Assignment | basic owner field | broker assign/reassign + simple round-robin rule |
| Communication | Composio Gmail/Calendar, actions/approvals | AI drafts; human/approved send; log touchpoints |
| Pipeline | `re_deals` + kanban | link lead->deal; won/lost reasons |
| Dashboard | reports + real-estate workspace | lead funnel cards/charts from real data |
| Audit/safety | action approvals/audit, net-guard, untrusted rules | keep all external sends guardrailed (consent/caps/hours/dedupe) and audit-logged |
| AI | `aiComplete`, agent tools/runs, worker | use for summarise/score suggestion/draft next action, not blind auto-send |

## Safety & trust (broker)
- No auto-send to external channels without approved path/policy.
- Every AI draft is reviewable; human owns final client communication.
- Dedupe/consent/opt-out required for nurture.
- Full audit: who contacted, what was sent, status changes, approvals.
- “Outcome unknown” handled safely (no duplicate resend).

## Success metrics (MVP)
- Speed-to-lead median < 5 min.
- 100% new leads have owner + next action.
- Qualified-rate and visit-rate visible by source.
- Follow-up overdue rate down week-over-week.
- Recycled leads produce measurable recovered pipeline/revenue.
