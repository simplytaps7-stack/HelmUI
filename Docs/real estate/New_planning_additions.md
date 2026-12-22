> **Merged on 2026-12-22 into `realestate_planning.md`** (source of truth, with today's status per module and workflow). This file is kept as the original proposal; its module table is corrected below.

# Real Estate AI Operations Workspace - Planning

## Purpose

Manage leads, properties, deals, and daily operations. AI executes work across connected apps with user approvals.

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

Reusable AI workflows that execute real work with approvals and control.

### Lead Acquisition & Management
- New lead handling — capture, qualify, and organize leads
- Lead deduplication — identify and resolve duplicate records
- Lead enrichment — collect approved additional prospect information
- Lead distribution — assign leads to suitable agents
- Lead scoring — rank prospects based on intent and qualification
- Cold outreach — prepare and execute approved prospecting campaigns
- Lead recycling — identify and reactivate inactive prospects
- Lost lead recovery — identify recoverable opportunities

### Buyer Engagement & Conversion
- AI speed-to-lead — respond to inbound inquiries through voice or messaging
- AI qualification — understand buyer budget, location, intent and requirements
- WhatsApp AI agent — manage approved customer conversations
- Buyer-property matching — find suitable properties
- Personalized recommendations — prepare property shortlists
- Follow-up automation — prepare and schedule follow-ups
- 90-day nurture — execute controlled long-term follow-up sequences
- Intelligent stage automation — trigger actions based on lead stage and events

### Property Operations
- Property onboarding — collect owner, property and listing information
- Listing verification — check information and required documents
- Property listing — prepare content and publish after approval
- Inventory availability — verify current property status
- Property valuation — research comparable properties and suggest pricing
- Listing distribution — publish approved listings across connected channels
- Listing expiry monitoring — alert agents about expiring agreements
- Property performance — monitor listing engagement and inquiries

### Viewing & Appointment Operations
- Property visit — coordinate availability and appointments
- Viewing confirmation — confirm appointments with clients and agents
- Viewing rescheduling — coordinate changes and availability
- Viewing feedback — collect feedback and update buyer preferences
- Agent scheduling — coordinate agent availability and workload

### Deal & Transaction Operations
- Offer preparation — prepare buyer offers and supporting information
- Negotiation assistance — organize counteroffers and negotiation history
- Reservation management — track reservations and required actions
- Deal documentation — prepare document checklists and drafts
- KYC collection — organize required buyer and seller documentation
- Transaction closing — track outstanding requirements and milestones
- Payment tracking — monitor deposits and transaction payment milestones
- Handover coordination — manage property handover requirements
- Failed deal recovery — analyze and identify recovery opportunities

### Marketing & Growth Operations
- Market research — collect and summarize market information
- Marketing campaign — prepare and manage approved campaigns
- Lead generation — discover potential customers through approved sources
- Listing distribution — coordinate approved property promotion
- Campaign performance — evaluate engagement, expenditure and conversion

### Brokerage & Team Operations
- Agent assignment — distribute leads and responsibilities
- Agent performance — analyze individual agent results
- Team target tracking — monitor brokerage sales targets
- Commission management — calculate and reconcile commissions
- Approval routing — send sensitive activities to authorized users
- Compliance monitoring — track required documents and regulatory deadlines
- Weekly business report — compile activity and sales performance
- Daily business summary — highlight priorities and operational bottlenecks

### Customer Retention
- Post-sale follow-up — maintain relationships after completion
- Referral management — identify and organize referral opportunities
- Customer re-engagement — reconnect with previous clients
- Repeat business identification — identify potential future property requirements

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

### Phase 1 — Lead-to-Deal Foundation
- Lead capture and deduplication
- AI speed-to-lead
- AI qualification and scoring
- Lead assignment
- WhatsApp AI conversations
- Live inventory matching
- Follow-up and 90-day nurturing
- Lead recycling
- Viewing coordination
- Offer and deal tracking
- Sales dashboard

### Phase 2 — Property & Transaction Operations
- Property onboarding and verification
- Inventory availability management
- Listing marketing and distribution
- KYC and transaction documents
- Reservation and payment tracking
- Deal closing and handover
- Commission management

### Phase 3 — Brokerage Intelligence
- Agent performance and workload
- Team target tracking
- Lead source attribution
- AI versus human performance analytics
- Market research and valuation
- Compliance and expiry monitoring
- Campaign optimization
- Customer retention and referrals

**Important:** The existing Lead-to-Deal implementation plan, `lead_chat.md` and `future_plan.md` remain the source of truth for implementation sequencing and status. This workspace planning document defines the complete intended business scope; adding a workflow here does not mean it has already been implemented or approved for development.