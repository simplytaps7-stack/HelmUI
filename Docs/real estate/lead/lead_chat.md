# Lead Chat — Real-Time Execution (Broker + Agent)

Purpose: show how Broker and Agent run lead-to-deal from chat, what they type, what they see in real time, what runs autonomously (everything, per Autonomy policy v2 2026-12-20), and how assignment/tracking works. Planning/proof-of-concept (not a claim every UI element exists now).

Sources: `Docs/real estate/lead/README.md`, `agent/lead_journey.md`, `agent/workflows.md`, `broker/lead_journey.md`, `broker/workflows.md`, `Lead_Visual_Journey_Agent_and_Broker.doc`, `Helm_Real_Estate_Lead_to_Deal_Implementation_Plan.md`, `Docs/future_plan.md` §13.

## 1. Shared rules (apply to both)

- **Autonomy policy v2 (user decision 2026-12-20, supersedes all earlier "approval required" rules in lead docs):** Helm executes lead work end-to-end without approval buttons, including external sends (WhatsApp/Telegram/email/SMS/call), assignment, follow-up/nurture/recycling campaigns, bookings and deal stage updates. Humans watch, edit, pause or override; they are never a required click.
- **Automatic guardrails (checks, not approvals) before every external action:** consent/opt-out/DNC check (blocked if fails); quiet hours + business hours; per-lead and per-day frequency caps; dedupe/idempotency (no duplicate send); `outcome_unknown` => no auto-resend; AI identity disclosure; human handoff on request/angry/legal/negotiation; kill switch (broker "pause all automation"); every action audited with evidence.
- **Autonomous (background):** capture/log, dedupe check, qualification extraction/scoring suggestion, CRM field updates, draft replies/briefs, next-action/reminder creation, routing suggestion, priority ranking, SLA timers, internal notes, audit/activity logging.
- **Self-improvement (autonomous, governed):** observe runs/failures/edits, diagnose, propose, probe in sandbox (read-only), score, auto-apply draft/candidate (skills/tools/prompts/memory/evals/workflows). No external side effect. Prod publish/permission/policy/destructive changes require human approval.
- **No approval clicks in lead workflows.** Data rules still block bad states automatically: Won needs close evidence (value + date + property/lead link), lost needs reason, merges are soft (reversible) with audit, price/contract/legal commitments are not made by AI (AI hands off to the human owner instead of asking approval).
- **Only remaining human gate (system, not product):** publishing a self-improvement change (Harness 2 draft) to production stays human-published, so an untested change cannot silently alter every workflow.
- **Non-negotiables:** lead owner required; active lead needs next action + due time; lost lead needs reason; every step has evidence (IDs, timestamps, actor, run_id).
- **UI truth rule:** "Done" appears only after verified backend result (not model text).

## 1.1 Lead data model (canonical, implemented M1 2026-12-20)
- **Stages:** `new, contacting, contacted, qualified, nurturing, viewing, offer, closing, won, lost, dormant` (legacy `follow_up`→`contacted`, `negotiation`→`offer`; master-plan "Matching" is an activity inside `qualified`).
- **Priority (separate):** `high` (score >=60), `medium` (30-59), `low` (<30), `unscored`. **Contact state (separate):** `not_attempted, attempted, connected, no_answer, invalid, opted_out` (`opted_out` also sets consent `opted_out`). **Consent:** `unknown, granted, opted_out`.
- **SLA:** first response due 5 min after capture (`slaDueAt`); first non-`not_attempted` contact state stamps `firstResponseAt`.
- **Dedupe:** same owner + same email (case-insensitive) or same phone digits -> `409 duplicate_lead` with `existingId`.
- **Data rules:** `lost` needs `lostReason`; `won` needs a linked deal in stage `won` with value > 0 and close date.
- **Team / roles:** the creating user (broker or solo agent) owns leads. An owner's active team member whose email matches a Helm login can be assigned leads; the assignee sees only leads assigned to them and may update working fields (stage, notes, follow-up, contact state, consent, score, qualification, next action, lost reason) but cannot rename, reassign or delete. Inactive member = no access.

## 2. Chat surface (where)

- Real-estate workspace chat (embedded chat + "Ask AI" dock). Broker/Agent sees same engine, role-aware data/actions.
- Existing now: sessions, Browser/Computer mode, attachments, send/stop, slash menu (`/help /status /whoami /name /avatar /new /clear /reset /stop`), action cards (`Approve/Review/Decline`) — platform cards; lead workflows do not use them.
- Planned: `/workflow` picker, lead command shortcuts, real-time stepper timeline, per-step live preview with Pause/Edit/Override, lead-activity deep links, audit replay.

## 3. Real-time execution view (how it looks)

```mermaid
flowchart TD
    A[Login -> open chat] --> B[Type command / /workflow]
    B --> C[Helm shows plan + guardrails]
    C --> D[Run]
    D --> E[Live timeline updates in place]
    E --> F{Step type}
    F -->|Autonomous| G[Runs in background -> evidence logged]
    F -->|External action| H[Guardrail check: consent/caps/hours/dedupe]
    H -->|Pass| I[Execute + verify provider ID]
    H -->|Blocked| J[Skipped with reason - no side effect]
    G --> K[Next step]
    I --> K
    K --> L[Result + audit + activity + next action]
```

Status: `[ ] queued` `[..] running` `[GUARD] blocked by guardrail` `[OK] done` `[!] failed` `[SKIP] skipped` `[STOP] cancelled`.

---

## 4. BROKER (owner) — real execution from login

### 4.1 Login to first command

1. Broker logs in (Google/dev session) -> lands in Broker workspace (Overview dashboard).
2. Broker opens chat. Helm can show morning context (planned): unassigned count, SLA breaches, guardrail blocks, high-priority leads.
3. Broker types a command (examples below).

### 4.2 Broker commands (paste in chat)

```text
/workflow morning-brief
Show my lead dashboard: unassigned, SLA breached, high-priority, blocked/failed actions.
Show high-priority leads right now and why they are high priority.
/workflow unassigned-queue
Assign lead Ahmed Khan to Agent Sara for follow-up today 11:00 AM; tell Sara to call first.
/workflow assign-reassign
Route all 4 unassigned leads now.
Pause all external follow-up campaigns until 9:00 AM tomorrow.
Show blocked and failed actions.
Change the WhatsApp message for Omar before the next follow-up.
Stop the re-engagement campaign and keep leads in nurture.
Show audit trail for lead Ahmed Khan.
Open god's-eye portfolio map and show hot leads + today's viewings. (broker dashboard view; owner only)
```

### 4.3 What broker sees in real time (morning brief example)

```text
Broker: /workflow morning-brief

Helm (plan):
  B10 Morning brief (read-only)                             [Run]
  1. Load new leads/overnight enquiries                    [autonomous]
  2. Check SLA breaches + unassigned                       [autonomous]
  3. Rank high-priority leads                              [autonomous]
  4. Build broker briefing + action queue                  [autonomous]
  5. Send/publish briefing notification                    [autonomous]

Broker: Run

LIVE TIMELINE (updates in place)
+------------------------------------------------------------------+
| B10 Morning Lead Brief                           RUNNING 3/5     |
+------------------------------------------------------------------+
| [OK] 1. Load new leads                          09:00:03        |
|      Evidence: 18 new leads (12 WhatsApp, 4 portal, 2 call)     |
| [OK] 2. SLA/unassigned check                    09:00:05        |
|      Evidence: 4 unassigned, 2 SLA breaches (>10 min no reply)  |
| [OK] 3. Priority ranking                        09:00:07        |
|      HIGH: Ahmed Khan (score 92, budget 5M, ready now, Marina)  |
|      HIGH: Omar Ali (score 88, investor, cash, this week)       |
|      MEDIUM: 7 leads   LOW: 7 leads   JUNK: 2 (duplicates/spam) |
| [..] 4. Build action queue                      running...      |
| [ ]  5. Publish briefing                        autonomous      |
+------------------------------------------------------------------+
| Attention: 2 SLA breaches, 4 unassigned, 1 guardrail block       |
| Audit: run_id=wr_9001 actor=broker_owner policy=lead.read.v1     |
+------------------------------------------------------------------+
```

### 4.4 Autonomous in background (broker does not click each step)

- New lead capture from WhatsApp/portal/call/webhook (when connected).
- Dedupe + merge suggestion creation.
- Qualification extraction/scoring/ranking.
- SLA timer start/stop, breach detection.
- Routing suggestion (best agent by area/budget/language/load).
- Draft follow-up/nurture messages.
- Activity/audit logging, dashboard counters refresh.
- God's-eye map data refresh (broker dashboard): property/lead/viewing/heat markers from verified records.

### 4.5 Broker controls (optional, never required)

- Pause/resume any automation (kill switch), per lead, per agent or org-wide.
- Edit templates, cadences, caps, quiet hours and routing rules (applies to next actions).
- Override assignment, priority, stage or a sent sequence; undo soft merges.
- Review deal exceptions/commission overrides and confirm close evidence (data rule, not a click gate).
- Inspect any action's evidence (provider IDs, guardrail results).

### 4.6 What is under broker control

- Assignment rules and final owner decision (assign/reassign/override).
- Which workflows/automations are active, paused, or limited.
- Blocked/failed action queue (fix data, retry, or dismiss).
- Lead priority override (mark VIP/high/hold).
- Agent workload limits and escalation rules.
- Broker-only god's-eye map and org-wide dashboard.

### 4.7 High-priority lead (how broker sees it)

```text
HIGH PRIORITY (auto-ranked, broker can override)
Lead: Ahmed Khan | Score 92/100 | Stage: New
Why high: budget AED 5M, ready-now, location match (Marina), full contact, source=WhatsApp, responded <2 min
Risk: SLA breach in 8 min if unassigned
Next action: assign owner + first response draft
Suggested owner: Agent Sara (Marina, Arabic/English, load 6/10)
[Assign to Sara] [Assign other] [Open lead] [Run A1 intake]
```

Priority signals (simple): budget/value, intent timeline (ready now), fit to inventory, complete contact, responsiveness, source quality, SLA risk, deal stage/value.

### 4.8 Broker assigns lead to agent (tracking)

```text
Broker: Assign lead Ahmed Khan to Agent Sara. Task: call in 15 min, send WhatsApp intro, book viewing this week. Priority high.

Helm plan (B2 assign task):
  1. Validate lead owner/fields                     [autonomous]
  2. Create assignment + tasks for Sara             [autonomous]
  3. Notify Sara (in-app)                           [autonomous]
  4. Send WhatsApp assignment notice to Sara        [autonomous]
  5. Start SLA timer + tracking                     [autonomous]
  [Run]

LIVE
[OK] 1. Lead validated (owner none -> Sara pending)
[OK] 2. Tasks created: "Call Ahmed (15 min)" + "Book viewing this week" (due today 11:15)
[OK] 3. In-app notification sent to Sara
[OK] 4. WhatsApp to Sara sent: "New high-priority lead..." (provider id wamid.…) [Edit next] [Pause]
[OK] 5. SLA/tracking started

Tracking (broker sees):
Lead Ahmed -> Owner Sara | Priority HIGH | Next: Call in 15 min | SLA 15:00 | Status: Waiting first response
```

Broker tracking commands:
```text
Show all leads assigned today and their status.
Which agent has overdue follow-ups?
Show Ahmed Khan timeline and audit.
Reassign Omar from Agent A to Agent B (reason: overload).
```

---

## 5. AGENT — real execution from login

### 5.1 Login to first command

1. Agent logs in -> lands in Agent workspace (My Dashboard / My leads).
2. Agent opens chat. Helm shows personal queue (planned): my overdue follow-ups, new assigned leads, blocked actions.
3. Agent runs workflow/command.

### 5.2 Agent commands (paste in chat)

```text
/workflow my-day
Show my leads due today and overdue.
Run A1 for new WhatsApp lead: Ahmed Khan, +9715..., wants 2BR Marina, budget 2.5M, ready this month.
/workflow follow-up-due
Draft follow-up for Sara, polite WhatsApp, ask if she wants Saturday viewing.
Show what Helm sent to Ahmed and his reply.
Book viewing for Ahmed on Saturday 3:00 PM, Marina Gate (draft invite).
Mark lead Sara as lost reason: bought with another agency.
Show my lead activity and blocked actions.
```

### 5.3 What agent sees in real time (A1 intake)

```text
Agent: /workflow A1 new lead intake (Ahmed Khan, WhatsApp, 2BR Marina 2.5M)

+------------------------------------------------------------------+
| A1 New Lead Intake + First Response             RUNNING 3/6      |
+------------------------------------------------------------------+
| [OK] 1. Capture enquiry                         autonomous       |
|      Evidence: lead_id=lead_221 source=WhatsApp                 |
| [OK] 2. Dedupe check                            autonomous       |
|      Evidence: no duplicate (phone+name checked)                |
| [OK] 3. Extract/qualify                         autonomous       |
|      Evidence: buyer, Marina, 2BR, 2.5M, ready this month, 72/100|
| [..] 4. Draft first response                    autonomous       |
| [..] 5. Send WhatsApp reply                     autonomous       |
|      Guardrails OK (consent, hours, cap). "Hi Ahmed, thanks..." [Pause]
| [ ] 6. Create next action + reminder            autonomous       |
+------------------------------------------------------------------+
| Send -> verify message id -> log -> next task (no click needed)  |
+------------------------------------------------------------------+
```

### 5.4 Agent: autonomous vs control

| Autonomous (background) | Agent control (optional) |
|---|---|
| Capture, dedupe, extract, score, reply/send on WhatsApp/email/SMS, book viewings, follow-ups, tasks/reminders, activity logs, next actions | Edit templates/next message, choose channel, set next action/time, mark lost reason, ask broker reassign/help, pause own sequences, take over a conversation (AI stops) |

### 5.5 Agent priority view (personal)

```text
My priority now:
1. HIGH Ahmed Khan (new, SLA 8 min left) - first response draft ready [Review]
2. OVERDUE Sara (2 days) - follow-up sent 09:02, no reply yet [Open]
3. TODAY Viewing prep - Omar 4:00 PM [Open checklist]
```

Agent sees only assigned/permitted leads (not broker org-wide command view).

---

## 6. Chat commands summary

| Role | Command | Purpose |
|---|---|---|
| Broker | `/workflow morning-brief` | Daily command-center summary |
| Broker | `/workflow unassigned-queue` / `run B2` | Route/assign leads |
| Broker | `Assign <lead> to <agent> ...` | Direct assignment + task |
| Broker | `Show high-priority leads` | Priority queue + reasons |
| Broker | `Show SLA breaches / blocked actions` | Attention |
| Broker | `Pause/resume automation ...` | Control automations |
| Agent | `/workflow my-day` / `show my due follow-ups` | Personal queue |
| Agent | `/workflow A1 ...` | New lead intake |
| Agent | `/workflow follow-up-due` | Draft follow-ups |
| Agent | `Pause/Edit/Take over ...` | Control automation |
| Agent | `Mark lost reason ...` | Close with required reason |

## 7. Missing points to include in implementation (important)

- **Consent/opt-out/DNC:** check before every outreach; stop sequence on opt-out.
- **Identity/dedupe merge:** fuzzy merge needs review; avoid wrong merge.
- **SLA clock:** start/stop rules (business hours, after-hours, first qualified response).
- **Channel fallback rules:** if WhatsApp fails, fall back only per configured channel policy (consent per channel), never blindly.
- **Lead owner required:** no active lead without owner (or explicit unassigned queue with SLA).
- **Next action + due time:** required for active leads; system blocks/flags missing.
- **Lost reason required:** no silent close.
- **Audit replay:** every run step has evidence and replay timeline.
- **Notifications:** in-app + Windows/push (user-enabled), rate-limited.
- **Broker god's-eye map:** broker-only, real-time, consent-gated live location; not for agent.
- **RBAC:** agent cannot access org-wide broker controls unless granted.
- **Failure handling:** provider timeout/unknown outcome -> no duplicate send; mark `outcome_unknown`/retry safely.
- **Human handoff:** AI stops on angry/legal/complex cases and escalates.

## 8. Current vs planned

| Area | Current | Planned |
|---|---|---|
| Chat commands/UI | `/help /status /whoami /name /avatar /new /clear /reset /stop`, Browser/Computer, approval cards | `/workflow` lead catalog, stepper, per-step approve/edit, queue commands |
| Lead workflows A1-A14/B1-B15 | Docs only | Runnable from chat with durable runs |
| Real-time timeline | No | SSE/event-driven step updates with evidence |
| Priority/assignment engine | Basic fields | Score + SLA + routing + broker override + tracking |
| Notifications/attention | Basic routes/store | Attention queue, Windows/push, SLA breach popups |
| Broker god's-eye map | Not implemented | Broker-owner real-time map overlay on dashboard |

Build first vertical slice: **A1 lead intake** (capture -> dedupe -> qualify -> reply -> guardrail check -> send/log -> next follow-up), then B2 assignment queue.

## 9. Skills & tools to implement (lead execution)

### A. Existing now (reuse)
- **Agent tools (registry):** `read_email/search_email/list_mail/list_drafts/get_draft/update_draft/triage_email`, `draft_email` (no send), `send_email` (approval-gated action), `propose_event` (approval-gated), `create/list goals/tasks`, `search_document_evidence`, `remember`, `track_website` (deferred/limited), `skills_list/skill_view`, `procedure_skills_list/procedure_skill_view`, `open_screen`.
- **Systems:** action approvals/audit (`/v1/actions`), workflow/playbook runs (`/v1/workflow-runs`, `/v1/playbooks`), agent runs, activity/notifications, RE CRUD (`/v1/re/leads|properties|deals|team`), browser/computer sessions.
- **Self-improvement foundation (exists, governed):** Harness 2 (`harness2.ts`, `harness2-playbooks.ts`) Propose->Probe->Compose. Practice uses read-only tools only; side effects simulated. Adopted result = **draft version** (validated + controlled-tested) requiring human approve + publish. Procedure-skill lifecycle: draft/from-run/validate/test/approve/publish/rollback/disable + success/failure stats. Safety Sentinel scan/install/enable gate exists (Step 17/18; sign-off on hold).

### B. Lead tools to implement (new, same registry + audit model; autonomous with guardrails)
| Area | Tools to implement | Mode |
|---|---|---|
| Lead core | `lead_search`, `lead_get`, `lead_create`, `lead_update`, `lead_assign`, `lead_reassign`, `lead_dedupe_check`, `lead_merge_review`, `lead_merge_apply`, `lead_set_next_action`, `lead_mark_lost`, `lead_timeline_get` | autonomous; merge is soft/reversible with audit |
| Qualification | `lead_extract_requirements`, `lead_score_explain`, `lead_qualification_update`, `lead_missing_questions` | autonomous |
| Inventory | `property_search`, `property_match`, `property_shortlist_create`, `property_availability_check` | autonomous/read |
| Messaging | `whatsapp_draft`, `whatsapp_send`, `telegram_draft`, `telegram_send`, `sms_draft`, `sms_send`, `template_render` (+ existing email tools) | autonomous; guardrails (consent/caps/hours/dedupe) |
| Voice/call | `call_start`, `call_schedule`, `call_status_get`, `call_transcript_get`, `voice_qualification_extract`, `call_handoff_create` | autonomous; guardrails (consent, calling hours, AI disclosure, handoff) |
| Follow-up/nurture | `followup_schedule`, `followup_pause`, `followup_resume`, `followup_cancel`, `nurture_enroll`, `nurture_stop`, `reminder_create`, `next_action_recommend` | autonomous; stops on reply/opt-out/booked/closed |
| Calendar/viewing | `calendar_availability`, `meeting_create`, `meeting_update`, `meeting_cancel`, `viewing_schedule`, `viewing_outcome_log` | autonomous; only real availability |
| Deals/offers | `offer_create`, `offer_update`, `deal_stage_update`, `deal_close_verify`, `commission_calc` | autonomous records; Won blocked without close evidence; AI makes no price/legal commitment |
| Ops/attention | `sla_breach_list`, `attention_queue_list`, `assignment_suggest`, `assignment_apply`, `audit_search`, `approval_request_list`, `notification_send_internal` | autonomous |
| Analytics | `lead_metrics`, `source_performance`, `agent_performance`, `ai_vs_human_report`, `funnel_report` | read-only |
| Enrichment/CRM (later) | `lead_enrich`, `crm_sync_push`, `crm_sync_pull`, `crm_field_map_validate` | approved provider only; provenance; no silent overwrite |

### C. Skills to implement (SKILL.md / procedure-skill packs)
| Skill | Used by | Purpose |
|---|---|---|
| `lead-intake-qualification` (A1) | Agent | Capture -> dedupe -> extract/score -> next action |
| `lead-first-response-draft` (A1) | Agent | Draft channel-safe first response from lead context |
| `lead-followup-due` (A7) | Agent | Prioritize due/overdue leads and draft follow-ups |
| `lead-nurture-90day` (A9) | Agent/system | Stage-aware nurture steps (autonomous sends, guardrailed) |
| `lead-viewing-booking` (A5) | Agent | Propose slots, prepare confirmation, log outcome |
| `lead-offer-negotiation-prep` (A8) | Agent | Offer checklist, draft, evidence collection |
| `lead-whatsapp-triage` | Agent | Inbound WhatsApp classify/reply draft/escalate |
| `lead-voice-qualification` | Agent/voice | Call script, qualification capture, handoff summary |
| `lead-morning-brief` (B10) | Broker | Overnight summary, SLA/unassigned/priority queue |
| `lead-assignment-routing` (B2) | Broker | Suggest owner by rule/load/fit; prepare assignment |
| `lead-sla-breach-escalation` (B3/B5) | Broker | Detect breach, propose escalate/reassign |
| `lead-bulk-reengagement` (B13) | Broker | Segment stale leads, run campaign (caps + opt-out guardrails) |
| `lead-dedupe-merge-review` (B15) | Broker | Merge suggestions with evidence/review |
| `lead-pipeline-risk-review` (B9) | Broker | Stalled deals, missing next action, risk actions |

All skills: Safety Sentinel scanned, owner-scoped, versioned, no permission bypass, external actions only through guardrailed tools.

## 10. Self-improvement execution (autonomous, governed)

Goal: system continuously improves skills, tools, memory, prompts/routing, and workflows from real execution evidence.

### A. Autonomous improvement loop (always-on/scheduled)
```mermaid
flowchart TD
    O[Observe execution evidence] --> D[Diagnose failure/gap]
    D --> P[Propose improvement candidate]
    P --> T[Probe/Test in sandbox]
    T --> S[Score before vs after]
    S --> G{Safe to auto-apply?}
    G -->|Yes, internal| A[Auto-apply draft/internal update]
    G -->|No, risky/prod| R[Create approval/publish request]
    A --> L[Log evidence + monitor]
    R --> L
    L --> O
```

**Triggers:** failed run, approval edited by human, repeated SLA miss, tool error, unknown outcome, duplicate-prevention event, low conversion signal, user feedback, scheduled daily review.

### B. What it improves (everything in execution)
| Object | Autonomous actions | Needs human approval |
|---|---|---|
| Skills / procedure skills | detect weak steps, propose edit, practice-run, score, create draft version, add eval case | approve/publish/rollback to prod |
| Tools (registry) | detect schema/description failures, propose better input schema/examples/defaults, generate tests | changing prod tool contract/permissions/side-effect policy |
| Prompts/routing | A/B prompt candidate in sandbox, rank by score, store candidate | activating prod prompt/routing policy |
| Memory | extract durable facts from verified outcomes, dedupe/conflict-check, decay stale memory, attach provenance | deleting sensitive memory, broad memory-policy changes |
| Workflows/playbooks | suggest fix from failed run, create new draft version, simulate path | publish/version activation |
| Evals/guardrails | auto-create regression case from incident | changing approval/safety policy |

### C. Self-improvement tools to implement
| Tool | Purpose | Auto / approval |
|---|---|---|
| `improvement_observe_runs` | collect run/step/tool failures, edits, latency, outcomes | autonomous |
| `improvement_diagnose` | classify root cause (skill/tool/prompt/memory/data/policy) | autonomous |
| `improvement_propose` | generate candidate diff (skill/tool/prompt/memory/workflow) | autonomous |
| `improvement_probe` | sandbox/practice replay with read-only tools; side effects simulated | autonomous |
| `improvement_score` | compute before/after score + risk | autonomous |
| `improvement_apply_draft` | save draft version/candidate (no prod effect) | autonomous |
| `improvement_publish_request` | request human approval to publish/activate | approval required |
| `improvement_rollback` | rollback to last known good version | auto for draft; approval for prod rollback policy if risky |
| `memory_extract` | extract candidate memory from verified events | autonomous |
| `memory_dedupe_conflict` | detect duplicate/conflicting memory | autonomous |
| `memory_upsert_candidate` | store memory candidate with provenance/confidence/TTL | autonomous (low-risk); approval for sensitive classes |
| `memory_forget` | remove/expire memory by rule/request | policy-gated |
| `eval_case_create` | create regression eval from incident | autonomous |
| `eval_run` | run eval suite for candidate vs baseline | autonomous |

### D. Safety boundaries (non-negotiable)
- Autonomous = observe/propose/test/score/create draft/update internal candidate memory/evals. No external side effect.
- External send, prod publish, permission/policy/approval-rule change, destructive merge/delete, sensitive memory deletion/export => human approval.
- Every improvement has evidence: source run IDs, diff, probe results, score, actor=`system:self-improve`, timestamp.
- Kill switch + rate limit: max N improvement runs/hour; pause on anomaly.
- Memory rules: no secrets/tokens/passwords/OTP; provenance + TTL + owner scope; user can view/forget.

## 11. Live behind-the-scenes execution (real-time, in chat)

When a user gives a command, chat shows a **Live Execution / Audit** panel below the reply (same run). It shows what is happening now, who/what is acting, and evidence. (Reasoning is shown as safe status/summary + decisions; raw hidden chain-of-thought is not exposed.)

**Visual stack (planned):** CopilotKit Generative UI renders the live flow/stepper/cards in chat; execution events stream via SSE/WebSocket; Motion (motion.dev, Motion for React) animates an on-screen pointer for guided/replay (pointer moves -> clicks target -> ripple/highlight -> verified state change). Visualization is read-only; real external actions still require approval.

```text
User command: "Run A1 for new WhatsApp lead Ahmed, Marina 2BR, 2.5M"

+--------------------------- LIVE EXECUTION (run_id=wr_4821) ---------------------------+
| Time     Actor/System      What is happening                          Status/Evidence |
| 09:14:10 User              Command received                           queued          |
| 09:14:10 Helm orchestrator Intent=A1 intake; plan 6 steps; policy=lead.safe-send.v1  planned |
| 09:14:11 Hachi safety      Budget/token cap check (turn/thread/day)  OK (usage logged)|
| 09:14:11 Hachi safety      Untrusted-content rule armed for tool/web inputs        OK     |
| 09:14:12 Agent (Helm)      Tool: lead_dedupe_check(phone,name)       running         |
| 09:14:13 Agent (Helm)      Tool result: no duplicate                  OK evidence:db  |
| 09:14:13 Hachi safety      Net-guard/URL check (if external fetch)    OK / blocked    |
| 09:14:14 Model: ChatGPT    aiComplete(gpt-4o-mini) extract/qualify   OK 1.2s 820tok  |
| 09:14:16 Model: Claude     fallback/alt model (only if configured)    fallback used   |
| 09:14:17 Agent (Helm)      Draft reply generated                      OK draft_id=... |
| 09:14:17 Hachi safety      Guardrails: consent/hours/cap/dedupe       OK              |
| 09:14:26 Agent (Helm)      Send via WhatsApp tool/provider            running         |
| 09:14:27 Audit             action_id=act_77 hash/idem verified        OK              |
| 09:14:27 Activity/Notify   Lead Activity + notification written       OK              |
| 09:14:28 Harness2          (if failure) suggest-fix draft created     draft (no prod) |
+---------------------------------------------------------------------------------------+
| Tabs: [Timeline] [Tool calls] [Model calls] [Approvals] [Audit] [Self-improvement]   |
+---------------------------------------------------------------------------------------+
```

### What is shown per actor

| Actor | Live events shown |
|---|---|
| User | command, edits, approve/decline, cancel |
| Helm orchestrator | intent, workflow selected, plan steps, policy, routing, final state |
| Agent (Helm AI agent) | current step, tool selected, tool input/output summary, draft/result, errors/retries |
| ChatGPT (OpenAI model) | model name, purpose (extract/draft/score), latency, token usage, success/fail |
| Claude (Anthropic model) | same as above when configured/selected/fallback; shown only when used |
| Hachi (safety layer) | aiComplete timeout/retry/fallback, token budget/cap check, untrusted-content wrapping, net-guard allow/block, approval gate decision |
| Harness 2 / self-improvement | observe failure/edit, diagnose, propose, probe (sandbox), score, draft created, publish-request (approval needed) |
| Audit system | run_id/step_id/action_id, hash/idempotency, before/after, evidence IDs, timestamps, immutable event log |

### Real-time audit (must exist)

- Every step emits append-only events: `run.started/step.started/step.running/tool.called/tool.result/model.called/model.result/approval.requested/approval.decided/side_effect.executed/step.completed/step.failed/run.completed`.
- Evidence: DB IDs, provider message/call IDs, timestamps, actor, policy, payload hash/idempotency key.
- UI rule: live status can stream; "done" only after verified backend evidence.
- Filters: All / Tools / Models / Approvals / Safety (Hachi) / Self-improvement / Errors.

### Tools/skills to implement for this view

| Tool/skill | Purpose | Auto / approval |
|---|---|---|
| `execution_trace_stream` (SSE/WebSocket) | Stream run/step/tool/model/audit events to chat UI | read-only |
| `run_timeline_get` | Fetch run timeline/audit replay by run_id | read-only |
| `model_call_log_get` | Model/provider, latency, tokens, fallback, budget result | read-only |
| `tool_call_log_get` | Tool name/input summary/output summary/error | read-only |
| `audit_event_search` | Search audit/action events by lead/run/action | read-only |
| `hachi_safety_log_get` | Net-guard/budget/untrusted/approval-gate decisions | read-only |
| `improvement_event_get` | Harness/self-improvement proposals/probes/scores/drafts | read-only |
| `live_activity_panel` (UI skill/component) | Render Timeline/Tools/Models/Approvals/Audit/Self-improvement tabs | UI only |
| `copilotkit_flow_renderer` (UI) | Generative flow diagram/stepper from run events (CopilotKit) | UI only |
| `motion_pointer_replay` (UI) | Motion.dev pointer animation for guided click/replay | UI only; no silent side effect |

No external side effect. Read-only observability only.

**Motion/visual behavior (planned):** pointer move + click ripple + target highlight; step-node pulse while running; active-path edge animation; approval lock/unlock; success check draw (small confetti optional, once); error shake/red glow; map pin drop for new high-priority lead (Broker map); respect `prefers-reduced-motion`.

**Presentation rule (mandatory):** highest attractiveness, simple/clean cards and flow. For every visual change: record baseline first, make smallest isolated change, show/report affected files + what changed, get review. If not good, revert immediately to last approved visual state. No messy/noisy UI, no unrelated visual refactors.

## 12. Safe implementation note

Build as a vertical slice: one lead workflow end-to-end (A1 lead intake -> reply -> guardrail check -> send/log -> next follow-up) before catalog-wide rollout. External sends run autonomously behind automatic guardrails (consent, caps, hours, dedupe, kill switch) with audit evidence. Self-improvement runs in practice/draft mode until human publishes.
