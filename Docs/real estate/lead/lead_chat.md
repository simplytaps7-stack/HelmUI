# Lead Chat Workflows — Visual Flow & Real-Time Execution

Purpose: show how lead workflows can be run from the chat menu and what the user sees while execution happens. Planning/proof-of-concept spec (not a claim that every UI element below already exists).

Sources: `Docs/real estate/lead/README.md`, `agent/lead_journey.md`, `agent/workflows.md`, `broker/lead_journey.md`, `broker/workflows.md`, existing chat UI (`apps/web/src/Chat.tsx`, `apps/web/src/real-estate/Workspace.tsx`).

## 1. Where this happens

- Main surface: real-estate workspace chat (embedded chat + AI dock "Ask AI").
- Existing controls (current UI): session tabs, `+` new session, `Browser` / `Computer` session start, attach file, send/stop, slash-command menu (`/help /status /whoami /name /avatar /new /clear /reset /stop`), suggested prompts, action cards (`Approve` / `Review` / `Decline`), browser/computer session card.
- Planned addition (lead workflows): a `/workflow` (or workflow picker) chat-menu entry that lists lead workflows by role (Agent A1-A14, Broker B1-B15) and runs the selected workflow as a visible step-by-step execution.

## 2. How to run a lead workflow in chat

### Option A — Chat menu / slash command (recommended)
1. User types `/` in chat.
2. Menu shows commands; user picks `/workflow` (planned) or types it.
3. Helm shows a workflow picker (Generative UI card): role + workflow list + short risk label (`Autonomous`, `Approval required`, `Mixed`).
4. User selects a workflow (example: `A2 New lead intake and first response`) and fills required inputs (lead name/source/message, or "use selected lead").
5. Helm renders an Execution Plan card before side effects: steps, what is autonomous, what needs approval.
6. User confirms `Run` (or adjusts). Execution starts.

### Option B — Natural chat
User: "Run new lead intake for Ahmed from WhatsApp: wants 2BR in Marina, budget 2.5M."
Helm maps to `A2`, shows the same Execution Plan card, then runs.

### Option C — Suggested starting point / button
Suggested prompt / quick action opens the same workflow picker pre-filtered (e.g. "Follow up due leads", "Unassigned leads queue").

## 3. Visual flow (end-to-end)

```mermaid
flowchart TD
    U[User in chat] --> M{How triggered?}
    M -->|/workflow menu| P[Workflow picker card]
    M -->|Natural language| N[Helm maps intent to workflow]
    M -->|Quick action| P
    N --> P
    P --> PLAN[Execution Plan card]
    PLAN -->|shows steps + risk| RUN[User clicks Run]
    RUN --> RT[Real-time execution timeline]
    RT --> S1[Step runs: autonomous/internal]
    S1 --> S2{Needs approval?}
    S2 -->|No| S3[Next step runs]
    S2 -->|Yes| A[Approval card: Approve / Edit / Decline]
    A -->|Approve| S3
    A -->|Decline/Edit| STOP[Step paused/cancelled/edited]
    S3 --> DONE[Result card + evidence + audit id]
    DONE --> ACT[Activity log + notification updated]
    ACT --> NEXT[Next action scheduled / waiting]
```

## 4. What "real-time" execution looks like in chat

During execution the chat shows a live timeline (Generative UI). Each step updates in place (no page refresh).

```text
+------------------------------------------------------------------+
| Workflow: A2 New lead intake and first response                  |
| Lead: Ahmed (WhatsApp)                          RUNNING  2/6    |
+------------------------------------------------------------------+
| [OK] 1. Capture enquiry                         autonomous       |
|      Evidence: lead draft created, source=WhatsApp, 09:14:10    |
| [OK] 2. Dedupe check                            autonomous       |
|      Evidence: no duplicate found (checked phone+name)          |
| [OK] 3. Extract requirements                    autonomous       |
|      Evidence: Marina, 2BR, budget 2.5M, buyer, ready           |
| [..] 4. Draft first response                     autonomous       |
|      Live: generating WhatsApp reply draft...                    |
| [WAIT] 5. Send WhatsApp reply                   APPROVAL REQUIRED|
|      Preview: "Hi Ahmed, thanks for reaching out..." [Approve]   |
|      [Edit] [Decline]                                            |
| [ ] 6. Schedule next follow-up                  autonomous       |
+------------------------------------------------------------------+
| Audit: run_id=wr_4821  actor=agent  policy=lead.safe-send.v1    |
| Activity: "Lead intake started for Ahmed" / "Approval needed"   |
+------------------------------------------------------------------+
```

Status icons/states: `[ ]` queued, `[..]` running, `[WAIT]` approval needed, `[OK]` done, `[!]` failed, `[SKIP]` skipped, `[STOP]` cancelled.

## 5. Step states and backend truth

| UI state | Meaning | Backend truth required |
|---|---|---|
| Running | Tool/worker is executing | run step status = `running` with timestamp |
| Waiting approval | External/destructive/bulk/money action prepared | action status = `approval_required`; no side effect executed |
| Done | Step completed | verified result/evidence recorded (message id, record id, calendar id, etc.) |
| Failed | Step failed | error recorded; retry/dead-letter visible; no false "done" |
| Paused | Durable workflow paused | workflow run persisted; can resume |

Rule: UI shows "done" only from verified backend result, not model text.

## 6. Autonomy vs approval (lead rules)

Autonomous (no approval before execution): read/search/summarize, dedupe checks, scoring/qualification extraction, drafting replies/messages/briefs, CRM field updates, task/reminder creation, routing suggestions, next-best-action recommendations, internal notes/audit logging.

Approval required (human confirms before execution): any external send (WhatsApp/Telegram/email/SMS/call-outreach), bulk campaigns/broadcasts, destructive delete/overwrite, contract/offer/legal commitment steps, price/discount/money-impact changes, meeting booking that commits external calendar/invite (if configured as external side effect), stage change to Won/Closed without evidence.

Lead-specific non-negotiables: no external auto-send without approval; lead owner required; next action + due time for active leads; lost reason required.

## 7. Example: "Follow-up due leads" (Agent A4)

Chat command: `/workflow follow-up-due` (or "show my due follow-ups and prepare messages")

```text
User: /workflow follow-up-due
Helm: Found 6 due follow-ups (2 overdue). Plan:
      1. List due/overdue leads                          [autonomous]
      2. Prioritize by urgency + value                   [autonomous]
      3. Draft follow-up messages (per lead)             [autonomous]
      4. Send approved messages                          [approval each/batch]
      5. Update next action + due time                   [autonomous]
      6. Log activity + notify                           [autonomous]
      [Run] [Edit scope]

User: Run
Helm (live):
      [OK] 1. Listed 6 leads (2 overdue: Ahmed, Sara)
      [OK] 2. Priority: Ahmed (overdue 2d), Sara (overdue 1d), ...
      [OK] 3. Drafts ready (6)
      [WAIT] 4. Send messages? (0/6 approved)
            - Ahmed (WhatsApp): "Hi Ahmed..." [Approve] [Edit] [Skip]
            - Sara (WhatsApp):  "Hi Sara..."  [Approve] [Edit] [Skip]
            [Approve all 6] [Review one by one]
      [ ] 5. Update next actions
      [ ] 6. Log activity
```

## 8. Example: "Broker unassigned lead queue" (Broker B3)

```text
User: /workflow unassigned-queue
Helm: 4 unassigned leads. Draft routing:
      Ahmed -> Agent A (Marina specialist, low load)     confidence 0.82
      Sara  -> Agent B (Downtown specialist)             confidence 0.79
      ...
      [Apply routing] (approval required)  [Change assignees]  [Cancel]
Audit preview: assignment reason, actor, before/after owner.
```

## 9. Agent chat controls for Lead Activity (how chatting controls execution)

The agent uses normal chat to control lead workflows and the Lead Activity queue (same thread, no hidden state).

| Agent chat message | System behavior | Activity effect |
|---|---|---|
| `/workflow` or "run A2 intake for this WhatsApp lead..." | Opens workflow picker / maps intent to workflow; shows Execution Plan (autonomous vs approval) | Creates `workflow started` + planned-step activity |
| "What needs attention?" / "show overdue follow-ups" | Queries attention queue | Shows queue; no mutation |
| "Prepare replies for overdue leads" | Runs autonomous draft steps only | Logs drafts prepared; items move to `Needs approval` if send is pending |
| "Approve Ahmed's WhatsApp draft" / "Edit and approve" | Opens/updates approval card; sends only after explicit approval | Logs approval decision + send result + evidence |
| "Pause / resume this workflow" | Pauses or resumes durable run | Logs paused/resumed with run_id |
| "Snooze follow-up for Sara 2 days" | Updates next action/due time (policy-checked) | Logs snooze + new due time |
| "Mark step done" | Allowed only when backend evidence exists; otherwise refused with reason | Logs verified completion or blocked attempt |
| "Show audit for run wr_4821" | Opens run timeline/evidence panel | Read-only |

Chat UI controls (agent): workflow picker, Run/Cancel, Approve/Edit/Decline, Pause/Resume, Retry safe step, Open lead, Open audit, Snooze. "Needs attention" badge/count mirrors Lead Activity.

## 10. Activity, notifications, and audit (must be visible)

- Lead Activity (new section): real-time lead execution timeline + attention queue (separate from Chat activity). Filters: `Needs attention`, `Approvals`, `Overdue`, `Failed`, `All`.
- Activity: every run/step creates an activity entry (title, detail, time, status, actor, run_id, step_id, evidence refs). Visible in Lead Activity + Chat activity/workspace activity.
- Notifications: approval needed, failed step, overdue follow-up, lead assigned, external send completed/blocked. Needs-attention count surfaces in dashboard.
- Attention popups (planned): "needs attention" items can open as dashboard popup and/or Windows notification (user-enabled; channel/permission controlled).
- Audit/proof: each step shows evidence (IDs, timestamps, payload summary, actor, policy). CopilotKit Generative UI renders the stepper/cards; backend emits the real step states/events (proof-of-concept: record/replay run timeline).

## 11. Current vs planned (honest)

| Capability | Current | Planned/proof-of-concept |
|---|---|---|
| Chat sessions, send/stop, attachments | Yes | - |
| Slash command menu | Yes (`/help`, `/new`, `/name` etc.) | Add `/workflow` lead commands |
| Browser/Computer session from chat | Yes | - |
| Action approval cards (Approve/Review/Decline) | Yes (action card) | Add per-step workflow approval with preview/edit |
| Activity/notifications routes + store | Yes (basic) | Attention queue, popups, Windows notification option, richer audit links |
| Live workflow stepper in chat (Generative UI) | No | Proof-of-concept: render run steps from backend run events |
| Lead workflow catalog runnable from chat | No | Map A1-A14/B1-B15 to chat commands/picker |
| Durable run timeline/audit replay | Partial (runs/actions exist) | Lead workflow run timeline with evidence per step |

## 12. Safe implementation note

Build as a vertical slice: one lead workflow end-to-end (A2 intake -> draft -> approval -> send/log) before catalog-wide rollout. Do not auto-send external messages; keep approval gate and audit evidence.
