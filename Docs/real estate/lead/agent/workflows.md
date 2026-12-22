# Agent — Workflows (Lead-focused)

> Lead catalog only. The complete product adds N1–N36 (properties, deals, rentals, compliance, commission, marketing, retention): `Docs/real estate/workflows_plan.md`.

## Summary
- **Total workflows designed:** 14 (agent view).
- **Prebuilt (ready templates):** 8
- **Autonomous nature (auto-run, low-risk/internal):** 9 workflows have autonomous steps/modes
- **Permission/approval required before execution:** 0 (Autonomy policy v2). Previously 7 workflows required approval for side-effect actions (send/message/external/share)

> Agent workflows are execution-focused. Helm prepares, sends, reminds and organizes on its own; the agent monitors and can pause, edit or take over.

## Execution modes

| Mode | Meaning | Agent action |
|---|---|---|
| Prebuilt | Template available in workspace; agent can enable/use | Use/configure |
| Autonomous | Runs automatically for internal/safe steps | Monitor |
| Guardrailed | External actions auto-checked (consent, hours, caps, dedupe) | Pause / edit / take over (optional) |

**Safety default:** everything autonomous; external sends/invites/bulk actions pass automatic guardrails first.

## Workflow catalog

| # | Workflow | Type | Nature | Permission |
|---|---|---|---|---|
| A1 | New Lead Instant Response Pack | Prebuilt | Autonomous | Autonomous (guardrailed) |
| A2 | Lead Qualification Checklist | Prebuilt | Autonomous | No (internal) |
| A3 | True-Lead Gate & Status Update | Prebuilt | Autonomous | No (internal) |
| A4 | Property Match Suggestion | Prebuilt | Autonomous | No (internal suggestion) |
| A5 | Visit Booking Workflow | Prebuilt | Autonomous | Autonomous (guardrailed) |
| A6 | Post-Visit Follow-up | Prebuilt | Autonomous | Autonomous (guardrailed) |
| A7 | No-Response Follow-up Sequence | Prebuilt | Autonomous | Autonomous (guardrailed) |
| A8 | Offer/Negotiation Follow-up | Prebuilt | Autonomous | Autonomous (guardrailed) |
| A9 | Lead Nurture (Not Ready Now) | Prebuilt | Autonomous | Autonomous (guardrailed) |
| A10 | Lead Recycling Re-engagement | Prebuilt | Autonomous | Autonomous (guardrailed) |
| A11 | Daily "My Next Actions" Planner | Prebuilt | Autonomous | No (in-app) |
| A12 | Stuck Deal Reminder | Prebuilt | Autonomous reminder | No (internal reminder) |
| A13 | Appointment Reminder & Prep | Prebuilt | Autonomous | Autonomous (guardrailed) |
| A14 | Lost-Lead Close & Reason Capture | Prebuilt | Autonomous | No (internal record) |

---

## A1. New Lead Instant Response Pack
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** New lead assigned to agent.
- **Steps:** pull lead context -> generate first-response draft + qualification questions -> create SLA task -> **send (guardrail check)** -> log touch.
- **Auto:** context, draft, task. **Guardrailed:** send message.
- **Output:** First response sent/logged, timer started.
- **Dashboard:** Needs response queue.

## A2. Lead Qualification Checklist
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Agent opens lead or marks contacted.
- **Steps:** show checklist (contact, intent, budget, area, timeline, property type) -> highlight missing fields -> save answers -> update lead record.
- **Output:** Completed qualification data.
- **Dashboard:** Missing-info list.

## A3. True-Lead Gate & Status Update
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Qualification fields saved.
- **Steps:** calculate score -> suggest status (`qualified`/`nurture`/`lost`) -> apply status rule -> require next action/due date -> log activity.
- **Output:** True-lead status + next action.
- **Dashboard:** Qualified/nurture/lost counts.

## A4. Property Match Suggestion
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Lead becomes qualified or criteria updated.
- **Steps:** match properties by budget/area/type/bedrooms -> rank options -> create shortlist -> suggest visit.
- **Output:** Property shortlist.
- **Dashboard:** Leads ready for matching/visit.

## A5. Visit Booking Workflow
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Agent selects "Book visit".
- **Steps:** propose slots -> create calendar appointment -> draft confirmation message -> **send (guardrail check)** -> set reminder tasks.
- **Auto:** slot suggestion, calendar draft/task. **Guardrailed:** client confirmation send.
- **Output:** Visit booked + reminders.
- **Dashboard:** Upcoming visits.

## A6. Post-Visit Follow-up
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Visit completed.
- **Steps:** capture visit outcome -> draft follow-up (feedback/next options/offer) -> **send (guardrail check)** -> create next task.
- **Auto:** outcome form, draft, task. **Guardrailed:** send.
- **Output:** Follow-up logged, next action set.

## A7. No-Response Follow-up Sequence
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** No response after contact/visit/offer.
- **Steps:** schedule day-1/day-3/day-7/day-14 reminders -> draft message per step -> **send (guardrail check)** -> pause on reply/opt-out.
- **Auto:** schedule/reminders/drafts. **Guardrailed:** each external send.
- **Output:** Follow-up sequence progress.
- **Dashboard:** Overdue follow-ups.

## A8. Offer/Negotiation Follow-up
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Deal stage = offer/negotiation or no activity.
- **Steps:** summarize deal status -> suggest next nudge -> draft message -> **send (guardrail check)** -> update deal next action.
- **Auto:** summary/task. **Guardrailed:** client-facing message.
- **Output:** Deal moved forward or next step scheduled.

## A9. Lead Nurture (Not Ready Now)
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Status = nurture or timeline > 30/90 days.
- **Steps:** set nurture cadence -> create periodic check-in tasks -> draft helpful check-in -> **send (guardrail check)** -> reactivate when ready.
- **Auto:** cadence/tasks. **Guardrailed:** send.
- **Output:** Warm lead maintained.

## A10. Lead Recycling Re-engagement
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Lead marked recycled by broker rule or manual recycle.
- **Steps:** show context/history -> draft re-engagement message -> **send (guardrail check)** -> update status to contacted/recycled.
- **Auto:** context/draft. **Guardrailed:** send.
- **Output:** Recycled lead reactivated or closed.

## A11. Daily "My Next Actions" Planner
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Agent opens workspace / daily schedule.
- **Steps:** rank leads by SLA, deal value, due follow-up, visit today -> generate action list -> show "next best action".
- **Output:** Prioritized daily plan.
- **Dashboard:** My day / next actions panel.

## A12. Stuck Deal Reminder
- **Type:** Prebuilt | **Nature:** Autonomous reminder | **Permission:** None
- **Trigger:** Deal idle > X days.
- **Steps:** detect stale deal -> create reminder/task -> notify agent -> suggest escalation to broker if needed.
- **Output:** Stale-deal task.
- **Dashboard:** Stuck deals.

## A13. Appointment Reminder & Prep
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None (autonomous, guardrailed)
- **Trigger:** Upcoming visit/meeting.
- **Steps:** create prep checklist -> gather lead/property summary -> draft reminder message -> **send (guardrail check)** -> post-meeting outcome task.
- **Auto:** prep/checklist/task. **Guardrailed:** client reminder send.
- **Output:** Prepared visit.

## A14. Lost-Lead Close & Reason Capture
- **Type:** Prebuilt | **Nature:** Autonomous | **Permission:** None
- **Trigger:** Agent marks lead lost.
- **Steps:** require reason -> update status -> stop active sequences -> log activity -> optionally schedule recycle date.
- **Output:** Clean lost reason for reporting.

## Suggested rollout (agent)
1. **Phase 1 (MVP):** A1, A2, A3, A6, A7, A11.
2. **Phase 2:** A4, A5, A8, A13.
3. **Phase 3:** A9, A10, A12, A14.

## Audit & safety (applies to all)
- External sends run autonomously behind guardrails; agent can pause/edit/take over.
- Every action/message/status change is logged.
- Every active lead must have next action + due date.
- Templates and next messages are editable; agent can take over any conversation.
