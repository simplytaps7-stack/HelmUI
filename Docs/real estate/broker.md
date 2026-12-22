# Broker / Principal Workspace Plan

## Source
- Planning: `Docs/real estate/realestate_planning.md`
- Current design references: `Docs/real estate/helm-broker-principal-complete.html`, `apps/web/src/real-estate/Workspace.tsx` (broker role)

## Role Summary
- **Who:** Brokerage principal / owner / leadership.
- **Duty:** Set direction, own major relationships, approve high-value moves, and monitor business health.
- **Nature of work:** Strategic, decision-heavy, relationship-led. Less daily chasing; more review, delegation, and approval.
- **Bigger picture:** Protect margin and reputation by focusing on the right accounts, mandates, and deals while the team handles day-to-day execution.
- **Workspace lens:** “A principal’s view of the business.” Sees portfolio, institutional relationships, major transactions, and decisions needing leadership.


## Execution Impact (Lead-to-Deal, where affected)

| Section | Impact | Lead execution change |
|---|---|---|
| 1. Overview (My business at a glance) | High | Command KPIs, unassigned/SLA breach/approval-needed attention summary, real-time portfolio map (god's-eye) |
| 2. Leads & Clients (Leads & Organisation / contacts) | Primary | Assignment/ownership, consent, dedupe, org-wide lead view |
| 3. Properties | Medium | Portfolio/inventory readiness for matching and mandates |
| 4. Deals & Sales | High | Pipeline, won verification, revenue attribution tied to lead |
| 5. Marketing | Medium | Campaign/source performance; bulk-send approvals |
| 6. Workflows | Primary | B1-B15 catalog, run/approval controls, pause/resume, policy guardrails |
| 7. Lead Activity (new) | Primary | Org-wide real-time execution timeline, attention/approvals/overdue/failed queue, audit evidence |
| 8. Calendar & Visits | Medium | Team viewing/meeting load and key executive appointments |
| 9. Team & Partners (Leadership & Partners) | High | Agent load/routing rules/permissions and accountability |
| 10. Documents | Medium | Compliance/close evidence and review |
| 11. Reports & Finance | High | Source-to-close, agent/SLA, AI-vs-human, cost/conversion |
| 12. Identity | Low | Brokerage voice/standards for AI drafts; approvals still required |
| 13. Workspace Tools | High | Chat runs workflows, shows live step states, controls approvals/activity |
## Section-by-Section Plan

### 1. Overview (My business at a glance)
- **Duty:** Review business pulse and decide where leadership attention is needed today.
- **Nature of work:** Daily/weekly executive scan; prioritise, delegate, unblock.
- **What the view looks like:** Greeting + executive focus line; KPI cards (enterprise opportunities, managed portfolio, strategic mandates, follow-ups due); portfolio hero ("Build the right relationships. Move the market."); business momentum chart; principal briefing/insight; relationships requiring attention; executive calendar; principal's decision desk with approvals.
- **God's-eye portfolio map (Broker owner only):** Real-time map on dashboard (street/satellite -> area/city god's-eye). Layers: properties, lead hotspots, viewing appointments, deal/value heat, SLA/attention markers; filters synced with dashboard (status, owner, SLA, date). Live updates from backend events (SSE/WebSocket). Agent live-location only with explicit consent; not shown to agents by default.
- **Bigger picture:** Confirms the brokerage is moving in the right direction and surfaces only the decisions that need the principal.

### 2. Leads & Clients (Leads & Organisation / contacts)
- **Duty:** Own strategic accounts and key relationships (institutions, investors, developers, landowners, decision-makers).
- **Nature of work:** Relationship management and qualification at account level; assign follow-up to agents; step in for high-value negotiations.
- **What the view looks like:** “The relationships behind the deals.” Stats (key accounts, new mandates, active accounts, principal attention). Strategic relationship book with search/filters (key accounts/new/qualified/negotiation), table (contact, interest, budget, stage, source), add/edit lead.
- **Bigger picture:** A strong relationship book creates the mandate pipeline and protects long-term revenue.

### 3. Properties
- **Duty:** Oversee portfolio quality, pricing posture, and listing readiness for the agency.
- **Nature of work:** Portfolio review; approve positioning/pricing; ensure the right inventory is market-ready.
- **What the view looks like:** “The property edit.” Search/status filters, property cards (image, status, title, area/beds/baths/size, price/ref, edit/remove), add-property form (details, pricing/status, media/presentation).
- **Bigger picture:** The right portfolio mix supports strategic mandates and credible buyer-property matching.

### 4. Deals & Sales
- **Duty:** Drive high-value mandates from strategy to close; resolve blockers and approve key terms.
- **Nature of work:** Oversight of negotiation/commercial terms, risk, and commission; intervene on strategic deals.
- **What the view looks like:** “Good matches. Great outcomes.” / “High-value mandates, from strategy to close.” Stats (strategic pipeline, at negotiation, under agreement, potential commission). Kanban (Qualified mandate, Proposal & diligence, Negotiation, Agreement & closing) with deal cards; create/edit deal.
- **Bigger picture:** Converts relationships and inventory into closed revenue with controlled risk.

### 5. Marketing
- **Duty:** Set marketing direction and approve campaigns/content that represent the brokerage brand.
- **Nature of work:** Review/approve campaign assets, messaging, and spend priorities; delegate production.
- **What the view looks like:** Marketing studio with featured listing campaign, campaign-at-a-glance metrics (active listings, lead enquiries, deals in progress, saved workflows), AI content studio preview/generate flow. Actions route to properties/campaign setup.
- **Bigger picture:** Builds demand and brand trust while keeping outbound communication accurate and approved.

### 6. Workflows
- **Duty:** Decide which repeatable processes the business standardises and where approvals are required.
- **Nature of work:** Configure/approve workflow templates and controls; monitor approval desk.
- **What the view looks like:** “Let the details take care of themselves.” Workflow cards (new lead handling, buyer-property matching, listing prep, follow-up automation, etc.) with status; approval desk showing pending actions requiring review.
- **Bigger picture:** Scales operations safely—AI executes the work autonomously behind automatic guardrails; leadership monitors and overrides.

### 7. Lead Activity (new — lead-to-deal oversight)
- **Placement:** New nav item after `Workflows` and before `Calendar & Visits` (`◷ Lead Activity`). Keep existing `Chat activity` for chat/action history; Lead Activity is the lead execution/attention system. Overview also shows a needs-attention summary.
- **Duty:** Monitor lead execution across the team; intervene on risk, SLA breaches, and approvals.
- **Nature of work:** Oversight, unblock, reassign, approve/escalate.
- **What the view looks like:** Org-wide real-time lead timeline + attention queue. Filters: `Needs attention`, `Approvals`, `Overdue`, `Unassigned`, `Failed`, `All`; scope by agent/team/lead/source/stage/date.
- **Events shown:** captured/deduped/assigned/reassigned, qualification/score change, draft created, approval needed/approved/declined, external send sent/failed (provider evidence), follow-up overdue/completed, viewing/offer/stage changes, won/lost with reason.
- **Controls:** `Open lead`, `Assign/Reassign`, `Pause workflow`, `Escalate`, `Snooze`, `Mark done` (only with backend evidence). Bulk actions run within caps and opt-out rules; broker can pause or undo.
- **Bigger picture:** Gives leadership real-time control and auditability without micromanaging every step.

### 8. Calendar & Visits
- **Duty:** Manage executive calendar around key meetings, negotiations, and site/partner commitments.
- **Nature of work:** Time protection and prioritisation; delegate routine viewings to agents.
- **What the view looks like:** Week calendar view, upcoming appointments list, new-appointment capture (title/date/time/location), refresh. Executive calendar context from overview.
- **Bigger picture:** Ensures leadership time goes to the highest-value conversations and decisions.

### 9. Team & Partners (Leadership & Partners)
- **Duty:** Define ownership, assign mandates, and manage partner/agent accountability.
- **Nature of work:** Leadership, staffing, delegation, and partner coordination.
- **What the view looks like:** “A strong team. A clear direction.” Team/partner cards (name, role/title, contact, status, notes) with invite/edit/remove; team editor. Emphasis on who leads each area and support.
- **Bigger picture:** Clear ownership prevents dropped follow-ups and makes the brokerage scalable.

### 10. Documents
- **Duty:** Ensure key contracts/proposals/transaction documents are controlled, reviewable, and decision-ready.
- **Nature of work:** Review/approve critical documents; check completeness and risk before signing/closing.
- **What the view looks like:** “The fine print, made simple.” Document stats (documents, needs review, recent uploads, storage), recent documents list with status, upload action.
- **Bigger picture:** Reduces legal/commercial risk and speeds high-value closings.

### 11. Reports & Finance
- **Duty:** Read business performance and make strategic decisions (focus areas, spend, targets, staffing).
- **Nature of work:** Periodic performance review; pipeline, revenue/commission, conversion, and expense oversight.
- **What the view looks like:** “Numbers with a bigger story.” KPI cards (leads, properties, deals, pipeline). Sales performance chart, pipeline-by-stage, property status, deal summary/commission. Real workspace data (no hardcoded metrics).
- **Bigger picture:** Turns activity into business insight for planning and accountability.

### 12. Identity
- **Duty:** Set the assistant’s voice/standards so it represents the brokerage correctly.
- **Nature of work:** Configure and occasionally refine assistant behavior.
- **What the view looks like:** “A strategic partner. A consistent voice.” Identity summary (assistant name, tone, workspace role = Broker/Principal) and editor (name, tone, point of view/instructions). Shared Helm identity, framed for leadership/brand standards.
- **Bigger picture:** Keeps AI-assisted communication consistent, on-brand, and safe for client-facing work.

### 13. Workspace Tools (shared, broker use)
- **AI workspace / Chat activity / Browser & research / Connectors & apps / Workspace management:** Broker uses these for research, drafting, approvals, connected-app actions, and operating controls; sensitive actions remain approval-gated. Day-to-day execution is delegated where possible.
- **Chat (lead execution control):** Broker uses chat to run/inspect lead workflows (`/workflow` picker or natural language). Chat shows Execution Plan and real-time step timeline with evidence. Broker can: run B1-B15 workflows, assign/reassign, edit templates/caps/rules, pause/resume automations, request pipeline/SLA/source summaries, drill into a lead's audit trail. Commands: "show unassigned leads", "run B3 routing", "pause follow-up automation for X", "pause all outreach until 9 AM", "what needs my attention?". Everything runs autonomously (Autonomy policy v2); external actions pass automatic guardrails; broker holds the kill switch.

## 14. Full workflow scope (complete product, added 2026-12-22)
Beyond B1–B15, the broker owns these end-to-end workflows from `Docs/real estate/workflows_plan.md` (status in `realestate_planning.md` §Workflows):
- **Team:** N9 agent scheduling, N23 target tracking, N31 lead distribution (availability, expertise, territory), N25 approval routing policies.
- **Money & compliance:** N24 commission management (invoice, split, payout, reconciliation), N14 KYC/AML oversight (goAML flag), N26 compliance monitoring.
- **Insight:** N27 weekly business report, N22 campaign performance, N32 lost lead analysis, N5/N19 valuation and market research, expenses and revenue forecast.
- Broker approves invoices, reports, exceptions and policies; holds the kill switch for all campaigns.
