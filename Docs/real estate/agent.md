# Agent Workspace Plan

## Source
- Planning: `Docs/real estate/realestate_planning.md`
- Current design references: `Docs/real estate/helm-agent-workspace-complete.html`, `apps/web/src/real-estate/Workspace.tsx` (agent role)

## Role Summary
- **Who:** Real estate agent (execution role).
- **Duty:** Handle daily client, property, viewing, and deal work; keep follow-ups moving.
- **Nature of work:** Operational, fast-paced, client-facing. Capture leads, match properties, schedule visits, prepare offers/follow-ups, update records.
- **Bigger picture:** Turn enquiries into satisfied clients and closed deals through timely, well-documented follow-through.
- **Workspace lens:** “Your portfolio, at a glance.” Focus on active leads, viewings, next actions, and personal performance.


## Execution Impact (Lead-to-Deal, where affected)

| Section | Impact | Lead execution change |
|---|---|---|
| 1. Overview (My Dashboard) | High | Needs-attention queue, due/overdue follow-ups, SLA/next-action counts, lead KPIs |
| 2. Leads & Clients | Primary | Owner, stage, consent, qualification, next action + due time, timeline/audit links |
| 3. Properties | Medium | Match qualified lead requirements to verified inventory |
| 4. Deals & Sales (My Deals) | High | Offer/negotiation/close evidence tied to lead; no Won without verification |
| 5. Marketing (Listing Marketing) | Medium | Lead-source campaigns; draft/approval before publish/send |
| 6. Workflows (Follow-ups & Tasks) | Primary | Runnable A1-A14 lead workflows (autonomous, guardrailed), blocked-action desk, durable runs |
| 7. Lead Activity (new) | Primary | Real-time execution timeline, attention/approvals/overdue/failed queue, audit evidence |
| 8. Calendar & Visits | High | Viewing/meeting booking outcomes, reminders, no-show/reschedule |
| 9. Team & Support | Low | Handoffs/escalation visibility |
| 10. Documents | Medium | Offer/close/ID docs, evidence attachments |
| 11. Reports & Finance (My Performance) | High | Response time, conversion, follow-up compliance, AI-vs-human |
| 12. Identity | Low | Agent voice used in all AI messages |
| 13. Workspace Tools | High | Chat runs workflows, shows live step states, controls approvals/activity |
## Section-by-Section Plan

### 1. Overview (My Dashboard)
- **Duty:** Start the day knowing what needs action now (leads, follow-ups, viewings, deals).
- **Nature of work:** Daily triage and execution planning.
- **What the view looks like:** Greeting + personal focus line; KPI cards (my active leads, new enquiries, active clients, follow-ups due); portfolio hero ("Match the right client to the right home."); business momentum chart; today's briefing/insight; leads requiring attention; executive calendar (upcoming viewings/meetings); my next actions.
- **Scope:** Personal execution dashboard only. Broker-owner real-time god's-eye portfolio map is broker-only and not implemented for agent.
- **Bigger picture:** Keeps the agent focused on the few actions that move clients toward a decision.

### 2. Leads & Clients
- **Duty:** Capture and manage buyers/sellers/prospects; qualify needs; follow up on time.
- **Nature of work:** Daily CRM work: add/update leads, record preferences/budget, track stage, prepare next contact.
- **What the view looks like:** “Every client starts somewhere.” Stats (my active leads, new enquiries, active clients, follow-ups due). “My lead & client book” with search/filters (my active/new/qualified/negotiation), table (client, interest, budget, stage, source), add/edit lead.
- **Bigger picture:** A clean, current lead book prevents missed opportunities and improves conversion.

### 3. Properties
- **Duty:** Know available inventory and match it to client requirements.
- **Nature of work:** Search/filter listings, review details/photos/docs, build shortlists, update listing info when responsible.
- **What the view looks like:** “Find the right place.” Search/status filters, property cards (image, status, title, area/beds/baths/size, price/ref, edit/remove), add-property form.
- **Bigger picture:** Accurate matching builds client trust and shortens time-to-offer.

### 4. Deals & Sales (My Deals)
- **Duty:** Progress deals through viewing, offer, negotiation, agreement, and closing.
- **Nature of work:** Hands-on deal handling: update stages, prepare offers, coordinate follow-ups, track commission/value.
- **What the view looks like:** “Where relationships become revenue.” Stats (my sales pipeline, at negotiation, under agreement, potential commission). Kanban (Qualified mandate, Proposal & diligence, Negotiation, Agreement & closing) with deal cards; create/edit deal.
- **Bigger picture:** Consistent deal execution turns active clients into closed revenue.

### 5. Marketing (Listing Marketing)
- **Duty:** Prepare listing marketing materials and campaigns for approval before publishing.
- **Nature of work:** Draft listing descriptions/messages/campaign content; attach assets; request approval; share approved content.
- **What the view looks like:** “Stories worth sharing.” Featured listing campaign, campaign-at-a-glance (active listings, lead enquiries, deals in progress, saved workflows), AI content studio for draft generation/preview/copy.
- **Bigger picture:** Good marketing brings better enquiries and supports faster, higher-quality matches.

### 6. Workflows (Follow-ups & Tasks)
- **Duty:** Run repeatable workflows for follow-ups, matching, visit coordination, and deal prep.
- **Nature of work:** Trigger/monitor workflows; complete assigned tasks; review/approve drafts before send/schedule.
- **What the view looks like:** Workflow cards (new lead handling, buyer-property match, listing prep, follow-up automation, etc.) and “Your approval desk” for pending actions; build/refresh via AI workspace.
- **Bigger picture:** Automation saves time but keeps the agent in control of client-facing actions.

### 7. Lead Activity (new — lead-to-deal execution)
- **Placement:** New nav item after `Follow-ups & Tasks` and before `Visits & Calendar` (`◷ Lead Activity`). Keep existing `Chat activity` for chat/action history; Lead Activity is the lead execution/attention system.
- **Duty:** See every lead-moving action in real time and act on what needs attention.
- **Nature of work:** Monitor execution, review approvals, clear blockers, confirm outcomes.
- **What the view looks like:** Real-time lead timeline + attention queue. Filters: `Needs attention`, `Approvals`, `Overdue`, `Failed`, `All`; scope by lead/owner/stage/date. Each item shows actor, step, status, timestamp, run/audit ID, evidence.
- **Events shown:** lead captured/deduped/assigned, qualification/score change, draft created, guardrail blocked/passed, message sent/failed (provider evidence), follow-up due/overdue/completed, viewing/offer/stage changes, won/lost with reason.
- **Controls:** `Open lead`, `Review/Approve`, `Edit draft`, `Snooze`, `Mark done` (only when backend evidence exists), `Retry` (safe/internal only). External sends never auto-execute.
- **Bigger picture:** Makes lead execution visible and provable; nothing is "done" without evidence.

### 8. Calendar & Visits
- **Duty:** Schedule and manage property viewings, client meetings, and follow-up reminders.
- **Nature of work:** Daily coordination: confirm availability, book appointments, show up prepared, log outcomes.
- **What the view looks like:** Week calendar, upcoming list, new-appointment form (title/date/time/location), refresh. Overview shows next viewing/meeting.
- **Bigger picture:** Reliable scheduling and follow-through are the core of client experience.

### 9. Team & Partners (Team & Support)
- **Duty:** Coordinate with team leader/colleagues/support for listings, documents, and deal help.
- **Nature of work:** Collaboration and handoffs; know who to contact; keep own contact details current.
- **What the view looks like:** Team/support contact cards (name, role, contact, status, notes) with invite/edit/remove as permitted.
- **Bigger picture:** Fast collaboration removes blockers for clients and deals.

### 10. Documents
- **Duty:** Collect, upload, and retrieve property/client/transaction documents for active work.
- **Nature of work:** Document handling: upload, check status, find the right file for a viewing/offer/close.
- **What the view looks like:** “Documents, in good order.” Stats (documents, needs review, recent uploads, storage), recent documents list with status, upload.
- **Bigger picture:** Complete, accessible documents prevent delays and mistakes at offer/closing.

### 11. Reports & Finance (My Performance)
- **Duty:** Track personal activity and results to improve focus and hit targets.
- **Nature of work:** Self-review: lead pipeline, deal progress, conversion, commission/value.
- **What the view looks like:** “Know where you stand. Then go further.” KPI cards (leads, properties, deals, pipeline). Sales performance chart, pipeline-by-stage, property status, deal summary/commission. Real workspace data.
- **Bigger picture:** Shows what is working and where to focus effort for better closings.

### 12. Identity
- **Duty:** Set assistant name/tone/instructions to match personal client-communication style.
- **Nature of work:** Light configuration; adjust as needed.
- **What the view looks like:** “A helpful partner. Every step of the way.” Identity summary (assistant name, tone, workspace role = Agent) and editor (name, tone, point of view/instructions). Shared Helm identity, framed for day-to-day sales support.
- **Bigger picture:** Makes AI drafts/follow-ups sound like the agent and stay consistent.

### 13. Workspace Tools (shared, agent use)
- **AI workspace / Chat activity / Browser & research / Connectors & apps / Workspace management:** Agent uses these to draft messages, research listings/market info, run workflows, and manage connected tools/files; lead actions run autonomously behind guardrails.
- **Chat (lead execution control):** Agent runs lead workflows from chat (`/workflow` picker or natural language). Chat shows Execution Plan (steps + guardrails), then a real-time step timeline (`queued/running/blocked/done/failed/skipped`). Agent can: start workflow, provide inputs, edit next message, take over a conversation, pause/cancel, retry safe step, open linked lead/audit evidence. Chat commands control activity: "show my due follow-ups", "run A2 intake for this lead", "prepare replies", "what got blocked?", "snooze follow-up 2 days", "mark step done" (only with verified evidence). Everything runs autonomously (Autonomy policy v2); external actions pass automatic guardrails.

## 14. Full workflow scope (complete product, added 2026-12-22)
Beyond leads (A1–A14), the agent runs the end-to-end workflows in `Docs/real estate/workflows_plan.md` (status per workflow in `realestate_planning.md` §Workflows):
- **Properties:** N1 property onboarding, N2 listing verification, N3 property listing (Trakheesi permit required), N4 availability, N5 valuation, N6 listing distribution, N7 listing expiry, N8 property performance.
- **Viewings:** N33 viewing feedback → buyer preferences.
- **Deals:** N10 offer preparation, N11 negotiation, N12 reservation, N13 deal documentation (Form F/MOU), N14 KYC (AML flag), N15 transaction closing (NOC, trustee, title deed), N16 payment tracking, N17 handover, N18 failed deal recovery.
- **Rentals:** N34 new tenancy (Ejari), N35 renewal (90-day notice), N36 maintenance.
- **Marketing & retention:** N19 market research, N20 campaigns, N28 post-sale follow-up, N29 referrals, N30 repeat business.
- Agent approves own client messages; government portal steps are marked **[you]** and Helm records the number.
