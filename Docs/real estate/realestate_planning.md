# Real Estate AI Operations Workspace - Planning

## Purpose
Manage leads, properties, deals, and daily operations. AI executes work across connected apps with user approvals.

## Lead-to-Deal Execution (where to implement)

Primary execution plan (lead focus): `Docs/real estate/lead/Helm_Real_Estate_Lead_to_Deal_Implementation_Plan.md` (module execution map + phases/gates) and `Docs/real estate/lead/lead_chat.md` (chat workflow/real-time execution).
Roadmap/status: `Docs/future_plan.md` §13 (RE-L2D-0..6) and §13.9–13.10 (voice/remaining tech).

| Module | Status | Execute in |
|---|---|---|
| AI Speed to Lead | Missing | Inbound lead event -> worker -> telephony/LiveKit voice agent -> lead timeline (P5/P6) |
| AI Qualification | Partial | Chat/voice intake + qualification facts/score in lead profile (P3/P7) |
| Live Inventory | Partial | Property match/shortlist from `re_properties` in chat + lead profile (P8) |
| WhatsApp AI Agent | Missing | WhatsApp Business webhook + consent + autonomous guardrailed replies (P6) |
| 90-Day Follow-up | Missing | Durable nurture workflow/scheduler + approved sends (P4/P10) |
| Lead Enrichment | Missing | Approved enrichment adapter with provenance (P7/P13) |
| Cold Outreach | Missing | Approved sourced list + dedupe/consent + capped outreach (P13/P10) |
| Lead Recycling | Missing | Stale-lead query -> reactivation workflow (P10) |
| Intelligent Automation | Partial | Stage/event rules -> next action/cadence; risky=approval (P4/P10) |
| CRM Integration | Missing | External CRM adapter sync (idempotent mapping) (P5/P13) |
| Sales Dashboard (AI vs human) | Partial | Cohort metrics in Reports/Overview (P12) |

## Workspace Sections

### Overview
Business overview and priorities for your real estate workspace.
- New leads and active prospects
- Available properties
- Upcoming property visits
- Pending follow-ups
- Active deals
- AI-generated business insights
- Tasks requiring your attention
- Broker/Owner only: real-time portfolio map (street/satellite to god's-eye) for properties/leads/viewings/SLA heat; not for agent workspace

### Leads & Clients
Manage buyers, sellers, and prospects in one place.
- Capture leads from connected sources
- Understand buyer budgets and preferences
- Match buyers with properties
- Track communication history
- Prepare personalized follow-ups
- Identify leads that need attention

### Properties
Track listings and inventory with the context your team needs.
- Property inventory and listings
- Location, pricing, size, and amenities
- Owner and agent information
- Property photographs and documents
- Availability and listing status
- Buyer-property matching

### Deals & Sales
Track opportunities from negotiation to close.
- Deal pipeline
- Buyer and seller negotiations
- Offer preparation
- Deal status tracking
- Commission calculations
- Transaction follow-ups

### Marketing
Create and manage property marketing with approval before publishing.
- Property listing descriptions
- Social media content
- Marketing campaigns
- Email and WhatsApp message drafts
- Lead-generation campaigns
- Campaign performance

### Workflows
Reusable AI workflows that execute real work with approvals and control.
- New lead handling — capture, qualify, and organize leads
- Buyer-property matching — find suitable properties
- Property listing — prepare content and publish after approval
- Follow-up automation — prepare and schedule follow-ups
- Property visit — coordinate availability and appointments
- Market research — collect and summarize market information
- Deal documentation — prepare document checklists and drafts
- Weekly business report — compile activity and sales performance

### Calendar & Visits
Coordinate meetings and property visits.
- Property viewing appointments
- Client meetings
- Follow-up reminders
- Agent availability
- Appointment confirmations

### Team & Partners
Manage people, responsibilities, and collaboration.
- Agents and employees
- Property owners
- Developers and brokers
- Assigned responsibilities
- Collaboration and approvals
- Role-based access

### Documents
Keep property and transaction documents organized and reviewable.
- Property documents
- Agreements and contracts
- Client documents
- Marketing assets
- Document extraction and summaries
- Expiry and missing-document alerts

### Reports & Finance
Understand performance across sales, marketing, and operations.
- Lead conversion
- Sales pipeline
- Revenue and commission
- Marketing expenditure
- Agent performance
- Business expenses

### Identity
Identity, personality, and what your agent remembers (shared Helm identity).
