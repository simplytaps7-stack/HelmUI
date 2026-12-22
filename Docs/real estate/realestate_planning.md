# Real Estate AI Operations Workspace - Planning

## Purpose

Manage leads, properties, deals, rentals and daily operations end to end. AI executes work across connected apps with user approvals.

The workspace supports both real estate agents and brokers, with role-based access, shared Helm AI identity, controlled automation, and end-to-end business operations.

---

# 1. Lead-to-Deal Execution (Where to Implement)

**Primary execution plan (lead focus):**

`Docs/real estate/lead/Helm_Real_Estate_Lead_to_Deal_Implementation_Plan.md`

Module execution map, phases and implementation gates.

`Docs/real estate/lead/lead_chat.md`

Chat workflow and real-time execution.

**Roadmap/status:**

`Docs/future_plan.md` §13 (RE-L2D-0..6) and §13.9–13.10 (voice/remaining tech).

### Lead-to-Deal Module Status

Status checked against the code on 2026-12-22. ✅ built and tested · 🟡 partly built · 🔑 built, needs the provider's keys (tested with mocks) · ❌ not built. Workflow codes: A = agent, B = broker (built), N = new (see `workflows_plan.md`).

| Module | Status today | Where it lives / what is left |
|---|---|---|
| AI Speed to Lead | 🔑 | AI qualification call + click-to-call (Twilio), LiveKit live voice agent; needs Twilio/LiveKit keys |
| AI Qualification | ✅ | Chat/voice intake, qualification facts + score (A2, A3, B4) |
| Live Inventory | ✅ | Match + shortlist from `re_properties` (A4); live availability check is N4 |
| WhatsApp AI Agent | 🔑 | Webhook, consent, guardrailed AI replies built; needs WhatsApp Business keys. Telegram is live |
| 90-Day Follow-up | ✅ | Day 1/3/7/14/30/60/90 cadence, stops on reply/opt-out (A7, A9, B6) |
| Lead Enrichment | ✅ | Enrichment with provenance (B1) |
| Cold Outreach | ✅ | Consented segment campaign, 30-day rule, cap, kill switch (B13); importing approved sourced lists is N21 |
| Lead Recycling | ✅ | Dormant/lost reactivation (A10, B8) |
| Intelligent Automation | ✅ | Stage/event rules → next action/cadence; risky = approval |
| CRM Integration | 🔑 | HubSpot / Salesforce / Zoho / webhook adapters; need CRM keys |
| Sales Dashboard (AI vs Human) | ✅ | B11 report + Reports/Overview |
| Lead Deduplication | ✅ | Duplicate scan, merge plans, reversible merge/unmerge (B15) |
| Lead Distribution | 🟡 | Rules + workload routing (B2); availability, expertise and territory are N31 |
| Lead Scoring | ✅ | Explainable score from qualification facts (A3, B4) |
| Lost Lead Recovery | 🟡 | Lost reason required (A14), recycling (B8); loss-pattern analysis is N32 |
| Lead Source Attribution | 🟡 | Source → leads, qualified, wins, revenue (B12); campaign-level attribution is N22 |

---

# 2. Workspace Sections

## Overview

Business overview and priorities for your real estate workspace.

- New leads and active prospects
- Available properties
- Upcoming property visits
- Pending follow-ups
- Active deals
- AI-generated business insights
- Tasks requiring your attention
- Broker/Owner only: real-time portfolio map (street/satellite to god's-eye) for properties/leads/viewings/SLA heat; not for agent workspace
- Lead acquisition and conversion trends
- Agent performance and workload overview
- Deal closing forecasts and pipeline bottlenecks
- Inventory performance and expiring listings
- Outstanding commissions and financial alerts
- Daily AI-versus-human activity summary

## Leads & Clients

Manage buyers, sellers, and prospects in one place.

- Capture leads from connected sources
- Understand buyer budgets and preferences
- Match buyers with properties
- Track communication history
- Prepare personalized follow-ups
- Identify leads that need attention
- Lead deduplication across connected channels
- Lead enrichment with source provenance
- AI lead qualification and scoring
- Automatic or broker-controlled lead distribution
- Buyer, seller and investor segmentation
- Lead source and campaign attribution
- Cold outreach with approved contact lists and consent controls
- Lead recycling and inactive prospect reactivation
- Lost lead analysis and recovery opportunities
- Long-term relationship nurturing
- Complete lead interaction and conversion timeline

## Properties

Track listings and inventory with the context your team needs.

- Property inventory and listings
- Location, pricing, size, and amenities
- Owner and agent information
- Property photographs and documents
- Availability and listing status
- Buyer-property matching
- Property onboarding and owner information collection
- Listing verification and completeness checks
- Property valuation and comparable market research
- Inventory availability verification
- Property reservation and status tracking
- Listing agreement and expiry monitoring
- Property price change monitoring
- Owner follow-up and relationship management
- Listing performance and inquiry analytics
- Property portfolio and inventory insights

## Deals & Sales

Track opportunities from negotiation to close.

- Deal pipeline
- Buyer and seller negotiations
- Offer preparation
- Deal status tracking
- Commission calculations
- Transaction follow-ups
- Offer and counteroffer management
- Negotiation history and approval tracking
- Reservation and booking management
- Deal milestone and closing checklist
- Buyer and seller KYC/document collection
- Payment and deposit milestone tracking
- Contract preparation and review
- Transaction completion tracking
- Failed deal analysis and recovery
- Handover coordination
- Post-sale follow-up and customer retention
- Commission reconciliation and payment status

## Marketing

Create and manage property marketing with approval before publishing.

- Property listing descriptions
- Social media content
- Marketing campaigns
- Email and WhatsApp message drafts
- Lead-generation campaigns
- Campaign performance
- Multi-channel listing distribution
- Property-specific advertising creatives
- Audience segmentation and targeting
- Approved cold outreach campaigns
- Campaign lead attribution
- Listing engagement and conversion analysis
- Campaign budget and expenditure tracking
- Marketing performance recommendations
- Listing content updates when inventory or pricing changes

## Workflows

Reusable AI workflows that execute real work with approvals and control. Every workflow's steps, approval point and data are in `Docs/real estate/workflows_plan.md`. Status as of 2026-12-22 (✅ built · 🟡 partly · 🔑 needs keys · ❌ not built).

### Lead Acquisition & Management
| Workflow | Code | Today |
|---|---|---|
| New lead handling — capture, qualify, and organize leads | A1, B1 | ✅ |
| Lead deduplication — identify and resolve duplicate records | B15 | ✅ |
| Lead enrichment — collect approved additional prospect information | B1 | ✅ |
| Lead distribution — assign leads to suitable agents | B2 → N31 | ✅ runnable playbook (government portal steps done by you) |
| Lead scoring — rank prospects based on intent and qualification | A3, B4 | ✅ |
| Cold outreach — prepare and execute approved prospecting campaigns | B13 | ✅ |
| Lead recycling — identify and reactivate inactive prospects | A10, B8 | ✅ |
| Lost lead recovery — identify recoverable opportunities | A14, B8 → N32 | ✅ runnable playbook (government portal steps done by you) |

### Buyer Engagement & Conversion
| Workflow | Code | Today |
|---|---|---|
| AI speed-to-lead — respond to inbound inquiries through voice or messaging | A1 + AI call | 🔑 Twilio/LiveKit keys |
| AI qualification — understand buyer budget, location, intent and requirements | A2, A3 | ✅ |
| WhatsApp AI agent — manage approved customer conversations | channel | 🔑 WhatsApp keys (Telegram live) |
| Buyer-property matching — find suitable properties | A4 | ✅ |
| Personalized recommendations — prepare property shortlists | A4 | ✅ |
| Follow-up automation — prepare and schedule follow-ups | A6, A7 | ✅ |
| 90-day nurture — execute controlled long-term follow-up sequences | A7, A9 | ✅ |
| Intelligent stage automation — trigger actions based on lead stage and events | rules | ✅ |

### Property Operations
| Workflow | Code | Today |
|---|---|---|
| Property onboarding — collect owner, property and listing information | N1 | ✅ runnable playbook (government portal steps done by you) |
| Listing verification — check information and required documents | N2 | ✅ runnable playbook (government portal steps done by you) |
| Property listing — prepare content and publish after approval | N3 | ✅ runnable playbook (government portal steps done by you) |
| Inventory availability — verify current property status | N4 | ✅ runnable playbook (government portal steps done by you) |
| Property valuation — research comparable properties and suggest pricing | N5 | ✅ runnable playbook (government portal steps done by you) |
| Listing distribution — publish approved listings across connected channels | N6 | 🔑 runnable; auto-publish needs portal partner keys (export today) |
| Listing expiry monitoring — alert agents about expiring agreements | N7 | ✅ runnable playbook (government portal steps done by you) |
| Property performance — monitor listing engagement and inquiries | N8 | ✅ runnable playbook (government portal steps done by you) |

### Viewing & Appointment Operations
| Workflow | Code | Today |
|---|---|---|
| Property visit — coordinate availability and appointments | A5 | ✅ |
| Viewing confirmation — confirm appointments with clients and agents | A5, A13 | ✅ |
| Viewing rescheduling — coordinate changes and availability | B7 | ✅ |
| Viewing feedback — collect feedback and update buyer preferences | A6 → N33 | ✅ runnable playbook (government portal steps done by you) |
| Agent scheduling — coordinate agent availability and workload | N9 | ✅ runnable playbook (government portal steps done by you) |

### Deal & Transaction Operations
| Workflow | Code | Today |
|---|---|---|
| Offer preparation — prepare buyer offers and supporting information | N10 | ✅ runnable playbook (government portal steps done by you) |
| Negotiation assistance — organize counteroffers and negotiation history | N11 | ✅ runnable playbook (government portal steps done by you) |
| Reservation management — track reservations and required actions | N12 | ✅ runnable playbook (government portal steps done by you) |
| Deal documentation — prepare document checklists and drafts | N13 | ✅ runnable playbook (government portal steps done by you) |
| KYC collection — organize required buyer and seller documentation | N14 | ✅ runnable playbook (government portal steps done by you) |
| Transaction closing — track outstanding requirements and milestones | N15 | ✅ runnable playbook (government portal steps done by you) |
| Payment tracking — monitor deposits and transaction payment milestones | N16 | ✅ runnable playbook (government portal steps done by you) |
| Handover coordination — manage property handover requirements | N17 | ✅ runnable playbook (government portal steps done by you) |
| Failed deal recovery — analyze and identify recovery opportunities | N18 | ✅ runnable playbook (government portal steps done by you) |

### Rental Operations (added for the complete product)
| Workflow | Code | Today |
|---|---|---|
| New tenancy — offer, contract, cheques, Ejari, move-in | N34 | ✅ runnable playbook (government portal steps done by you) |
| Tenancy renewal — 90-day notice, rental index check, renewal or vacating | N35 | ✅ runnable playbook (government portal steps done by you) |
| Maintenance request — quotes, landlord approval, job tracking | N36 | ✅ runnable playbook (government portal steps done by you) |

### Marketing & Growth Operations
| Workflow | Code | Today |
|---|---|---|
| Market research — collect and summarize market information | N19 | ✅ runnable playbook (government portal steps done by you) |
| Marketing campaign — prepare and manage approved campaigns | B13 → N20 | ✅ runnable playbook (government portal steps done by you) |
| Lead generation — discover potential customers through approved sources | N21 | ✅ runnable playbook (government portal steps done by you) |
| Listing distribution — coordinate approved property promotion | N6 | 🔑 runnable; auto-publish needs portal partner keys (export today) |
| Campaign performance — evaluate engagement, expenditure and conversion | N22 | ✅ runnable playbook (government portal steps done by you) |

### Brokerage & Team Operations
| Workflow | Code | Today |
|---|---|---|
| Agent assignment — distribute leads and responsibilities | B2 | ✅ |
| Agent performance — analyze individual agent results | B11 | ✅ |
| Team target tracking — monitor brokerage sales targets | N23 | ✅ runnable playbook (government portal steps done by you) |
| Commission management — calculate and reconcile commissions | N24 | ✅ runnable playbook (government portal steps done by you) |
| Approval routing — send sensitive activities to authorized users | N25 | ✅ runnable playbook (government portal steps done by you) |
| Compliance monitoring — track required documents and regulatory deadlines | N26 | ✅ runnable playbook (government portal steps done by you) |
| Weekly business report — compile activity and sales performance | N27 | ✅ runnable playbook (government portal steps done by you) |
| Daily business summary — highlight priorities and operational bottlenecks | B10, A11 | ✅ |

### Customer Retention
| Workflow | Code | Today |
|---|---|---|
| Post-sale follow-up — maintain relationships after completion | N28 | ✅ runnable playbook (government portal steps done by you) |
| Referral management — identify and organize referral opportunities | N29 | ✅ runnable playbook (government portal steps done by you) |
| Customer re-engagement — reconnect with previous clients | B13 | ✅ |
| Repeat business identification — identify potential future property requirements | N30 | ✅ runnable playbook (government portal steps done by you) |

**Totals:** 58 entries (54 in the planning list + 3 rental + feedback split); listing distribution appears twice. Built and runnable ✅ 54 · needs keys 🔑 4 (AI call: Twilio/LiveKit; WhatsApp; listing distribution ×2: portal partner keys, export works today) · not built ❌ 0. N1–N36 were built as runnable playbooks on one case table (`re_records`); test suite `payload_api/re_ops/test_re_ops.py`. Government portal steps (Dubai REST, Trakheesi, Ejari, DLD, goAML) stay with you: the workflow waits for the official number. Built = implemented and verified by tests, user review pending.

## Calendar & Visits

Coordinate meetings and property visits.

- Property viewing appointments
- Client meetings
- Follow-up reminders
- Agent availability
- Appointment confirmations
- Viewing rescheduling and cancellations
- Automated appointment reminders
- Agent workload and calendar coordination
- Meeting preparation and client requirement summaries
- Viewing feedback collection
- Deal milestone and closing reminders

## Team & Partners

Manage people, responsibilities, and collaboration.

- Agents and employees
- Property owners
- Developers and brokers
- Assigned responsibilities
- Collaboration and approvals
- Role-based access
- Lead distribution and agent assignment
- Agent availability and workload
- Agent performance and targets
- Commission-sharing arrangements
- Partner and developer relationship tracking
- Team activity and accountability
- Broker-controlled approval policies

## Documents

Keep property and transaction documents organized and reviewable.

- Property documents
- Agreements and contracts
- Client documents
- Marketing assets
- Document extraction and summaries
- Expiry and missing-document alerts
- Buyer and seller KYC documents
- Property ownership and listing authorization documents
- Transaction and reservation documents
- Offer and counteroffer records
- Payment and deposit evidence
- Contract review and approval history
- Document completeness verification
- Document version history and audit trail
- Compliance checklist and deadline tracking

## Reports & Finance

Understand performance across sales, marketing, and operations.

- Lead conversion
- Sales pipeline
- Revenue and commission
- Marketing expenditure
- Agent performance
- Business expenses
- Lead source and campaign attribution
- Lead response time and speed-to-lead performance
- AI versus human sales performance
- Lead qualification and conversion rates
- Lead recycling and recovery performance
- Property inventory and listing performance
- Viewing-to-offer conversion
- Offer-to-deal conversion
- Deal closing time and failure analysis
- Commission expected versus received
- Agent workload and productivity
- Brokerage targets and revenue forecasts
- Daily, weekly and monthly business reports
- Operational SLA and pending-task analysis

## Identity

Identity, personality, and what your agent remembers (shared Helm identity).

- Shared Helm agent identity and personality
- Agent communication preferences
- Business context and workspace knowledge
- User preferences and instructions
- Persistent business memory with appropriate retention
- Workspace-specific context without creating separate AI identities
- Permission-aware memory and execution boundaries

---

# 3. Execution & Approval Principles

All workflows use the shared Helm agent and reusable execution infrastructure.

### Execution levels

1. **Read-only:** Analyze leads, inventory, market information and reports.
2. **Prepare and approve:** Draft customer messages, offers, agreements, listings and campaigns.
3. **Controlled execution:** Execute permitted follow-ups, reminders, CRM updates, scheduling and other approved operations.
4. **Restricted actions:** Financial commitments, legally consequential actions, sensitive customer data operations and external publication require appropriate authorization.

### Operational requirements

- Every workflow must have an identifiable trigger and expected outcome.
- Every external action must have an execution record.
- Idempotency must prevent duplicate operations.
- Approval and rejection must be recorded.
- Failed operations must support retries and recovery.
- Customer consent and communication preferences must be respected.
- AI decisions and external data must retain provenance.
- Role-based permissions must distinguish agents from brokers and owners.
- Critical activities must maintain an auditable history.

### Architecture principle

Do not create separate AI agents for individual workspace modules. Helm is the single shared AI agent, using domain-specific skills, reusable workflows, connected applications and permission-controlled execution.

The same workflow infrastructure should support manual playbooks, chat-generated workflows and reusable automated workflows.

---

# 4. Implementation Priority

Goal: the **complete product end to end** — lead → listing → offer → transaction → handover → rental → retention → reporting. Build order, steps and tests per stage: `Docs/real estate/workflows_plan.md` §5.

### Phase 1 — Lead-to-Deal Foundation (about 90% built)
- ✅ Lead capture and deduplication
- 🔑 AI speed-to-lead (needs Twilio/LiveKit keys)
- ✅ AI qualification and scoring
- 🟡 Lead assignment (N31: availability, expertise, territory)
- 🔑 WhatsApp AI conversations (needs keys; Telegram live)
- ✅ Live inventory matching
- ✅ Follow-up and 90-day nurturing
- ✅ Lead recycling
- ✅ Viewing coordination · 🟡 viewing feedback (N33)
- ❌ Offer and deal tracking (N10, N11)
- ✅ Sales dashboard

### Phase 2 — Property & Transaction Operations (about 10% built)
- ❌ Property onboarding and verification (N1, N2)
- 🟡 Inventory availability management (N4)
- ❌ Listing marketing and distribution (N3, N6, N7, N8)
- ❌ KYC and transaction documents (N13, N14)
- ❌ Reservation and payment tracking (N12, N16)
- ❌ Deal closing and handover (N15, N17)
- 🟡 Commission management (N24)
- ❌ Rentals: tenancy, renewal, maintenance (N34–N36)

### Phase 3 — Brokerage Intelligence (about 40% built)
- 🟡 Agent performance (✅ B11) and workload (N9)
- ❌ Team target tracking (N23)
- 🟡 Lead source attribution (✅ B12; campaign level N22)
- ✅ AI versus human performance analytics
- ❌ Market research and valuation (N19, N5)
- ❌ Compliance and expiry monitoring (N26, N7)
- ❌ Campaign optimization (N20, N22)
- ❌ Customer retention and referrals (N28–N30), failed deal recovery (N18), lost lead analysis (N32)
- ❌ Approval routing policies (N25), weekly report (N27), lead generation (N21)

**Important:** The existing Lead-to-Deal implementation plan, `lead_chat.md` and `future_plan.md` remain the source of truth for implementation sequencing and status of A1–A14/B1–B15. `workflows_plan.md` is the execution plan for N1–N36. This workspace planning document defines the complete intended business scope; adding a workflow here does not mean it has already been implemented.
