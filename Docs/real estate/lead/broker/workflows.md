# Broker / Principal — Workflows (Lead-focused)

> Lead catalog only. The complete product adds N1–N36 (properties, deals, rentals, compliance, commission, marketing, retention): `Docs/real estate/workflows_plan.md`.

## Summary
- **Total workflows designed:** 15 (broker view).
- **Prebuilt (ready templates):** 8
- **Autonomous nature (auto-run, low-risk/internal):** 9 workflows have autonomous steps/modes
- **Permission/approval required before execution:** 0 (Autonomy policy v2); B14 remains a broker business decision record. Previously 8 workflows required approval for side-effect actions (send/message/delete/bulk/external)

> A workflow can be **prebuilt** and still have an **autonomous** mode for internal steps, with **approval gates** for external side effects. This keeps it simple and robust.

## Execution modes (simple rules)

| Mode | Meaning | Example | Human action |
|---|---|---|---|
| Prebuilt | Template shipped in Helm; broker enables/configures | "Speed-to-lead SLA" template | Configure once |
| Autonomous | Runs automatically, including external sends (guardrailed) | Score lead, create task, tag, route, notify in-app | None (monitor) |
| Guardrailed | Every external action passes consent/opt-out, hours, caps, dedupe checks; blocked actions are logged, not sent | WhatsApp/email/SMS, outreach, invites | Pause / edit / take over (optional) |

**Safety default:** internal updates = autonomous. External communication / destructive / bulk / money-impact actions = approval-required.

## Workflow catalog

| # | Workflow | Type | Nature | Permission |
|---|---|---|---|---|
| B1 | New Lead Capture & Dedup | Prebuilt | Autonomous | No (internal) |
| B2 | Lead Assignment & Routing | Prebuilt | Autonomous | No, unless manual override is required |
| B3 | Speed-to-Lead SLA Escalation | Prebuilt | Autonomous | No (internal alerts/tasks) |
| B4 | Lead Qualification & True-Lead Gate | Prebuilt | Autonomous | No (internal scoring/status) |
| B5 | High-Value Lead Escalation | Prebuilt | Autonomous | Autonomous (guardrailed) |
| B6 | Follow-up Sequence Engine | Prebuilt | Autonomous | Autonomous (guardrailed) |
| B7 | Visit No-Show Recovery | Prebuilt | Autonomous | Autonomous (guardrailed) |
| B8 | Lead Recycling (90-day / inactive) | Prebuilt | Autonomous | Autonomous (guardrailed) |
| B9 | Stale Deal Rescue | Prebuilt | Autonomous | Autonomous (guardrailed) |
| B10 | Daily Broker Lead Digest | Prebuilt | Autonomous | No (in-app/report) |
| B11 | AI vs Human Performance Report | Prebuilt | Autonomous | No (report only) |
| B12 | Lead Source ROI Report | Prebuilt | Autonomous | No (report only) |
| B13 | Bulk Re-engagement Campaign | Prebuilt | Autonomous | Caps + opt-out guardrails; broker can pause |
| B14 | Deal/Commission Exception Approval | Prebuilt | Approval-required | Yes (broker/owner approval) |
| B15 | Lead Data Cleanup & Merge | Prebuilt | Autonomous | Soft merge (reversible) + audit |

---

## B1. New Lead Capture & Dedup
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** New lead from form/portal/WhatsApp/manual import/API.
- **Steps:** capture source+timestamp -> normalize phone/email -> dedupe check -> create/merge lead -> set status `new` -> create activity log.
- **Output:** Clean lead record, dedupe note.
- **Dashboard:** New leads, duplicates prevented, missing fields.

## B2. Lead Assignment & Routing
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None for rule-based routing
- **Trigger:** Lead created or qualified.
- **Steps:** evaluate rules (area, budget, language, property type, availability, round-robin) -> assign owner -> create "first response" task -> notify agent in-app.
- **Output:** Lead owner + SLA timer.
- **Approval gate:** only if broker manually overrides assignment with external handoff message.
- **Dashboard:** Unassigned, assigned by agent, load balance.

## B3. Speed-to-Lead SLA Escalation
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Lead uncontacted for X minutes.
- **Steps:** detect SLA breach -> notify agent -> escalate to broker -> create urgent task -> mark "needs attention".
- **Output:** SLA alert + escalation task.
- **Dashboard:** Median response time, breached leads, after-hours queue.

## B4. Lead Qualification & True-Lead Gate
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Lead contacted / qualification fields updated.
- **Steps:** check required fields (contact, intent, budget, area, timeline) -> compute score -> set status (`qualified`/`nurture`/`lost-junk`) -> prompt missing fields.
- **Output:** True-lead status + score + reason.
- **Dashboard:** Qualified rate, junk rate, missing-info leads.

## B5. High-Value Lead Escalation
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Budget/intent score above threshold or strategic account detected.
- **Steps:** tag high-value -> notify broker -> prepare briefing summary -> suggest owner (senior agent/broker) -> draft intro message.
- **Auto:** tagging, summary, in-app alert. **Guardrailed autonomous:** send intro message, client-facing reassignment.
- **Dashboard:** High-value queue, response time, conversion.

## B6. Follow-up Sequence Engine
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Lead qualified/nurture/visit done/no response/offer sent.
- **Steps:** pick sequence by stage -> schedule next action -> create tasks/reminders -> draft message -> guardrail check -> send/log -> pause on reply/opt-out.
- **Auto:** scheduling, task creation, drafting. **Guardrailed autonomous:** email/WhatsApp/SMS send.
- **Dashboard:** Due/overdue follow-ups, sequence completion, reply rate.

## B7. Visit No-Show Recovery
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Visit status = no-show.
- **Steps:** create recovery task -> draft reschedule message -> guardrail check -> send -> update status.
- **Auto:** task + draft. **Guardrailed autonomous:** client message.
- **Dashboard:** No-show rate, recovered visits.

## B8. Lead Recycling (90-day / Inactive)
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Lead inactive/lost-no-response/not-now for configured days.
- **Steps:** detect eligible leads -> check opt-out/consent -> move to `recycled` -> assign owner -> draft re-engagement message -> guardrail check -> send/log.
- **Auto:** eligibility, queue, assignment. **Guardrailed autonomous:** outbound message.
- **Dashboard:** Recycled leads, reactivated, recycled-to-won revenue.

## B9. Stale Deal Rescue
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Deal stuck in stage > X days.
- **Steps:** flag stale deal -> create broker review task -> summarize blockers -> draft check-in -> guardrail check -> send.
- **Auto:** detection, summary, task. **Guardrailed autonomous:** external message.
- **Dashboard:** Stuck deals, rescued deals, lost reasons.

## B10. Daily Broker Lead Digest
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Daily schedule (e.g. 8:00 AM).
- **Steps:** collect new leads, SLA breaches, hot leads, overdue follow-ups, visits today -> generate digest -> in-app notification.
- **Output:** Daily briefing.
- **Dashboard/Delivery:** In-app digest card + notification.

## B11. AI vs Human Performance Report
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Weekly schedule or on-demand.
- **Steps:** aggregate tagged leads (AI-assisted vs manual) -> compute response/qualification/visit/close/revenue metrics -> generate report.
- **Output:** Performance comparison report.
- **Dashboard:** Charts/table in Reports & Finance.

## B12. Lead Source ROI Report
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Weekly/monthly schedule or on-demand.
- **Steps:** group by source -> compute volume, qualified rate, cost (if provided), conversion, revenue -> rank sources.
- **Output:** Source ROI report.
- **Dashboard:** Source table + funnel by source.

## B13. Bulk Re-engagement Campaign
- **Type:** Prebuilt | **Nature:** Approval-required | **Permission:** Yes (mandatory)
- **Trigger:** Broker selects audience (old leads/cold leads/area segment).
- **Steps:** build audience -> dedupe/opt-out check -> draft campaign message -> show preview/count -> **launch (caps + opt-out check)** -> execute in batches -> log outcomes.
- **Auto:** audience build, checks. **Guardrailed autonomous:** campaign launch, message content, audience.
- **Dashboard:** Sent, delivered, replies, reactivated, opted-out.

## B14. Deal / Commission Exception Approval
- **Type:** Prebuilt | **Nature:** Approval-required | **Permission:** Yes
- **Trigger:** Agent proposes discount/commission split/exception.
- **Steps:** create approval request -> show deal context -> broker approves/rejects -> system records decision -> notify agent.
- **Output:** Approved/rejected decision with audit.
- **Dashboard:** Pending approvals, decision history.

## B15. Lead Data Cleanup & Merge
- **Type:** Prebuilt | **Nature:** Approval-required for destructive action | **Permission:** Yes for merge/delete
- **Trigger:** Duplicate detected or broker runs cleanup.
- **Steps:** detect duplicates -> propose merge plan -> preview surviving record -> **approval** -> merge/delete -> audit log.
- **Auto:** detection/suggestion. **Guardrailed autonomous:** merge/delete.
- **Dashboard:** Duplicate queue, merged records audit.

## Suggested rollout (broker)
1. **Phase 1 (MVP):** B1, B2, B3, B4, B6, B10.
2. **Phase 2:** B7, B8, B9, B11.
3. **Phase 3:** B12, B13, B14, B15, B5.

## Audit & safety (applies to all)
- Every run creates activity/audit record.
- External sends are autonomous, guardrailed and logged.
- No lead without owner; no active lead without next action.
- Templates are editable; broker/agent can pause or take over any time.
