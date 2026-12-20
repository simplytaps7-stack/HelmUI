# Agent — Lead Journey (End-to-End)

## Purpose
Design a **true lead-to-close** journey for the Agent in HelmUI Real Estate workspace. Focus: respond fast, qualify properly, manage follow-ups, book visits, move deals forward, and never lose a real opportunity.

This is the **agent-side picture** (daily execution). The broker control/ROI view is in `../broker/lead_journey.md`.

## MVP scope (what agent gets first)
1. **Lead response + qualification** workspace (SLA timer, checklist, next action).
2. **Follow-up + recycling tasks** (due today, overdue, nurture, re-engage).
3. **Personal pipeline + performance** (my funnel, my conversion, AI-assisted vs manual).

## Agent duty (simple)
- **Who:** front-line sales agent.
- **Duty:** turn enquiries into qualified visits and closed deals.
- **Nature of work:** fast response, honest qualification, consistent follow-up, clean records.
- **Bigger picture:** every real lead gets a next step; every lost lead gets a reason.

## What makes a lead “true” (agent checklist)
Mark **Qualified (true lead)** only when all are known:
- [ ] Reachable contact (phone/email/WhatsApp)
- [ ] Intent (buy/rent/invest) and property type
- [ ] Budget range
- [ ] Preferred area/location
- [ ] Timeline (now / 1-3 months / 3-6 months / later)
- [ ] Next action scheduled (call/visit/send options/follow-up date)

If not ready now but real -> **Nurture**. If invalid/duplicate/unreachable -> **Lost** (reason).

## Both sides of the picture

| Stage | Lead / prospect expects | Agent action | Broker sees |
|---|---|---|---|
| New enquiry | Quick acknowledgement | Respond first, log touch | SLA met/missed |
| Qualification | Relevant questions | Fill checklist, score, set status | Qualified/junk rate |
| Match | Right options | Shortlist properties, share options | Visit pipeline |
| Visit | Smooth scheduling | Book calendar slot, confirm, record outcome | Visit/no-show rate |
| Offer/negotiation | Clear follow-through | Update deal, next step, docs | Pipeline value/risk |
| Nurture | Helpful reminders | Follow sequence, pause on reply/opt-out | Recovery/conversion |
| Close | Confidence and clarity | Mark won/lost with reason | Revenue + learnings |

## End-to-end agent journey

### Step 1 — New lead arrives (0–5 min)
- **Trigger:** lead assigned (portal/website/referral/manual).
- **Agent sees:** name, contact, source, enquiry message, SLA countdown, suggested first message.
- **Do:** open lead, send/call first response, log outcome (`contacted`, `no answer`, `invalid`).
- **Tech:** `/v1/leads` record + activity entry + task “First response”.
- **Exit:** status = contacted or next attempt scheduled.

### Step 2 — Qualify (same day)
- **Do:** ask qualification questions; capture budget/area/timeline/intent/type.
- **AI assist:** summarize enquiry, suggest questions, send WhatsApp/email autonomously (guardrailed; agent can take over).
- **System:** qualification score + missing fields.
- **Exit:** `qualified` (true lead), `nurture`, or `lost` with reason.

### Step 3 — Match property / propose options
- **Do:** filter properties by budget/area/type; shortlist 2–5 options; share with lead.
- **Tech:** `/v1/properties` search/filter; save shortlist note in lead/deal context.
- **Exit:** visit proposed or follow-up scheduled.

### Step 4 — Book visit / meeting
- **Do:** create appointment, confirm details, attach property/lead context.
- **Tech:** calendar event + task reminder; appointment visible in Calendar & Visits.
- **Human-in-loop:** confirmation message reviewed before send.
- **Exit:** visit booked / completed / no-show (reschedule).

### Step 5 — Offer & negotiation
- **Do:** when lead is serious, create deal; update stage (qualified/proposal/negotiation/agreement).
- **Tech:** `/v1/deals` linked to lead/property; commission/value tracked.
- **Exit:** won/lost/active negotiation with next action.

### Step 6 — Follow-up engine (daily)
- **Do:** work “My follow-ups due” list: call, WhatsApp, email draft, reschedule, send options.
- **Rules:** every active lead has a next action + due date; overdue = red.
- **AI assist:** “what happened + what next” summary; draft follow-up.
- **Exit:** next touch completed and next action set.

### Step 7 — Recycle / close
- **Recycle:** if no response after sequence, mark for recycle (broker rule) or nurture date.
- **Close won:** deal closed, commission/value recorded.
- **Close lost:** reason required (budget, location, no response, bought elsewhere, not ready, invalid).

## Agent dashboard (how it looks)

### Top: My day
- KPI cards: My new leads, SLA breaches, Qualified this week, Visits today, Deals in negotiation, Follow-ups overdue.
- “Start day” CTA: opens next best action.

### Main: My lead queue
- Tabs: Needs response / Qualified / Nurture / Visits / Recycled / All.
- Table: lead name, source, score, status, last contact, next action, due, property interest.
- Row actions: Call, Draft message, Qualify, Book visit, Create deal, Set follow-up, Mark lost.

### Right panel: Lead detail (true-lead workspace)
- Contact + consent/source.
- Qualification checklist (budget/area/timeline/intent).
- Timeline: calls/messages/notes/visits.
- Property shortlist.
- Next action box (required).
- AI suggestions (draft, summary, next step) — review before send.

### Pipeline strip
- My deals by stage + value; stuck deals highlighted.

### Performance (personal)
- My response time, qualified rate, visit rate, close rate.
- AI-assisted vs my manual outcomes (simple comparison).

## Tech (maps to current Helm)

| Agent need | Current | MVP addition |
|---|---|---|
| Lead capture/list | `/v1/leads`, Leads page | add score/next-action/last-contact/lost-reason fields |
| Qualification checklist | notes only | structured qualification fields + status gate |
| Follow-ups | tasks/notifications | auto-create task on new lead / missed SLA / no response |
| Visit booking | calendar | “Book visit” action from lead detail |
| Property match | `/v1/properties` | shortlist UI + filters by lead criteria |
| Deal progression | `/v1/deals` | create/link deal from qualified lead |
| AI assist | chat + agent tools + approvals | draft reply, summarize lead, suggest next action |
| Safety | approvals/audit/untrusted rules | no external send without approved path |

## Simple rules (robust)
- No lead without owner.
- No active lead without next action + due date.
- No qualified lead without budget/area/timeline/intent.
- No close-lost without reason.
- External sends autonomous behind guardrails (consent, hours, caps, dedupe).
- AI drafts; human decides.
