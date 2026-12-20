# Agent — Workflows (Lead-focused)

## Summary
- **Total workflows designed:** 14 (agent view).
- **Prebuilt (ready templates):** 8
- **Autonomous nature (auto-run, low-risk/internal):** 9 workflows have autonomous steps/modes
- **Permission/approval required before execution:** 7 workflows require approval for side-effect actions (send/message/external/share)

> Agent workflows are execution-focused. The system can auto-prepare, remind, and organize; the agent reviews and approves any external client-facing action.

## Execution modes

| Mode | Meaning | Agent action |
|---|---|---|
| Prebuilt | Template available in workspace; agent can enable/use | Use/configure |
| Autonomous | Runs automatically for internal/safe steps | Monitor |
| Approval-required | External side effect waits for confirmation | Approve / Edit / Reject |

**Safety default:** internal notes/tasks/status/routing suggestions = autonomous. Any external send (WhatsApp/email/SMS), calendar invite to client, or bulk action = approval-required.

## Workflow catalog

| # | Workflow | Type | Nature | Permission |
|---|---|---|---|---|
| A1 | New Lead Instant Response Pack | Prebuilt | Semi-autonomous | Approval required before external send |
| A2 | Lead Qualification Checklist | Prebuilt | Autonomous | No (internal) |
| A3 | True-Lead Gate & Status Update | Prebuilt | Autonomous | No (internal) |
| A4 | Property Match Suggestion | Prebuilt | Autonomous | No (internal suggestion) |
| A5 | Visit Booking Workflow | Prebuilt | Semi-autonomous | Approval required before client confirmation send |
| A6 | Post-Visit Follow-up | Prebuilt | Semi-autonomous | Approval required before external send |
| A7 | No-Response Follow-up Sequence | Prebuilt | Semi-autonomous | Approval required before external send |
| A8 | Offer/Negotiation Follow-up | Prebuilt | Semi-autonomous | Approval required before external send |
| A9 | Lead Nurture (Not Ready Now) | Prebuilt | Semi-autonomous | Approval required before external send |
| A10 | Lead Recycling Re-engagement | Prebuilt | Semi-autonomous | Approval required before external send |
| A11 | Daily "My Next Actions" Planner | Prebuilt | Autonomous | No (in-app) |
| A12 | Stuck Deal Reminder | Prebuilt | Autonomous reminder | No (internal reminder) |
| A13 | Appointment Reminder & Prep | Prebuilt | Semi-autonomous | Approval required before external send |
| A14 | Lost-Lead Close & Reason Capture | Prebuilt | Autonomous | No (internal record) |

---

## A1. New Lead Instant Response Pack
- **Type:** Prebuilt | **Nature:** Semi-autonomous | **Permission:** External send requires approval
- **Trigger:** New lead assigned to agent.
- **Steps:** pull lead context -> generate first-response draft + qualification questions -> create SLA task -> agent reviews/edits -> **approve to send** -> log touch.
- **Auto:** context, draft, task. **Approval:** send message.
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
- **Type:** Prebuilt | **Nature:** Semi-autonomous | **Permission:** External confirmation requires approval
- **Trigger:** Agent selects "Book visit".
- **Steps:** propose slots -> create calendar appointment -> draft confirmation message -> **approve to send** -> set reminder tasks.
- **Auto:** slot suggestion, calendar draft/task. **Approval:** client confirmation send.
- **Output:** Visit booked + reminders.
- **Dashboard:** Upcoming visits.

## A6. Post-Visit Follow-up
- **Type:** Prebuilt | **Nature:** Semi-autonomous | **Permission:** External send requires approval
- **Trigger:** Visit completed.
- **Steps:** capture visit outcome -> draft follow-up (feedback/next options/offer) -> **approve to send** -> create next task.
- **Auto:** outcome form, draft, task. **Approval:** send.
- **Output:** Follow-up logged, next action set.

## A7. No-Response Follow-up Sequence
- **Type:** Prebuilt | **Nature:** Semi-autonomous | **Permission:** External send requires approval
- **Trigger:** No response after contact/visit/offer.
- **Steps:** schedule day-1/day-3/day-7/day-14 reminders -> draft message per step -> **approve each send** -> pause on reply/opt-out.
- **Auto:** schedule/reminders/drafts. **Approval:** each external send.
- **Output:** Follow-up sequence progress.
- **Dashboard:** Overdue follow-ups.

## A8. Offer/Negotiation Follow-up
- **Type:** Prebuilt | **Nature:** Semi-autonomous | **Permission:** External send requires approval
- **Trigger:** Deal stage = offer/negotiation or no activity.
- **Steps:** summarize deal status -> suggest next nudge -> draft message -> **approve send** -> update deal next action.
- **Auto:** summary/task. **Approval:** client-facing message.
- **Output:** Deal moved forward or next step scheduled.

## A9. Lead Nurture (Not Ready Now)
- **Type:** Prebuilt | **Nature:** Semi-autonomous | **Permission:** External send requires approval
- **Trigger:** Status = nurture or timeline > 30/90 days.
- **Steps:** set nurture cadence -> create periodic check-in tasks -> draft helpful check-in -> **approve send** -> reactivate when ready.
- **Auto:** cadence/tasks. **Approval:** send.
- **Output:** Warm lead maintained.

## A10. Lead Recycling Re-engagement
- **Type:** Prebuilt | **Nature:** Semi-autonomous | **Permission:** External send requires approval
- **Trigger:** Lead marked recycled by broker rule or manual recycle.
- **Steps:** show context/history -> draft re-engagement message -> **approve send** -> update status to contacted/recycled.
- **Auto:** context/draft. **Approval:** send.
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
- **Type:** Prebuilt | **Nature:** Semi-autonomous | **Permission:** External send requires approval
- **Trigger:** Upcoming visit/meeting.
- **Steps:** create prep checklist -> gather lead/property summary -> draft reminder message -> **approve send** -> post-meeting outcome task.
- **Auto:** prep/checklist/task. **Approval:** client reminder send.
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
- No external send without agent approval.
- Every action/message/status change is logged.
- Every active lead must have next action + due date.
- AI drafts are editable; agent owns final response.
