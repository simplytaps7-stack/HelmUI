# HelmUI Status (Real Estate / Lead-to-Deal)

**Updated:** 2026-12-20  
**Branch:** `Domain-Plan-04-Real-Estate-AI-Operations-Workspace` (latest pushed: `c8860ba`)  
**Source:** `Docs/implement.md` + code inspection on this branch + `Docs/future_plan.md` + `Docs/real estate/*` lead plans.  
**Rule:** Percentages are engineering-readiness estimates (not production proof). "Done" means verified/evidenced in code+docs; "Planned" means documented but not implemented.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Backend platform (Steps 4-12 + safety base) | 78% | Auth/DB/routes, chat SSE/tool-calling, actions/approvals/audit, worker, AI runtime, mail/calendar/browser/desktop foundations, Hachi H1 safety | Prod hardening, RBAC, full observability/backups/CI, broader tests |
| Workflow/agent substrate (13-20, AEX partial) | 72% | Playbooks/runs/recording/flow, workflow steps 0-7 + release gate, AEX S1-S4 (S2-S4 live checks pending), browser/desktop basics, Harness 2 self-improvement foundation | AEX S2-S4 live checks + S5-S7, policy/UI polish, full end-user execution proof, autonomous improvement-loop expansion |
| Real-estate workspace base | 70% | Agent/Broker landing+workspace UI, `/v1/re/leads|properties|deals|team` CRUD, schema/migration `0027`, role-aware nav, chat/activity/notifications plumbing (smoke/regression evidence recorded) | RBAC enforcement, richer real flows, hardening, broker god's-eye map |
| Lead-to-deal end-to-end (RE-L2D) | 15% | Planning/docs complete (journeys, A1-A14/B1-B15, chat flow, master plan §15.3, future §13). Basic lead/property/deal records exist | RE-L2D-0..6 execution (data hardening, workflow wiring, channels, matching, nurture/recycling, viewing/offer/close evidence, AI-vs-human analytics) |
| **Overall RE lead-to-deal goal** | **28%** | Foundation + complete plan | Implement slices with evidence/sign-off |

## 2. What is implemented (done/real)

### 2.1 Platform/base
- Express 5 + TS API, Postgres + Drizzle, React 19/Vite/TS web.
- DB session auth, Google OAuth, CSRF, rate limit, owner-scoped routes, health/ready checks.
- Chat: thread/messages, chat runs (SSE), tool-calling, stop/cancel, attachments.
- Actions/approvals: `awaiting_review -> executing -> succeeded/failed/outcome_unknown/denied/expired`; approval policy, action hash/expiry/idempotency/audit.
- Agent runtime + worker jobs (claim/heartbeat/reclaim/retries), activity/notifications, tasks/goals/files/mail/calendar/browser/desktop foundations.
- Workflow/playbooks: playbook/workflow routes + runs, recording, flow view, Step 0-7 workflow engine extension complete (recorded), AEX S1-S4 code done (S2-S4 live checks not yet run).

### 2.2 Real estate (base)
- Agent/Broker role-aware landing + workspace UI.
- RE CRUD APIs: `/v1/re/leads`, `/v1/re/properties`, `/v1/re/deals`, `/v1/re/team` (owner-scoped, Zod validated, activity logging on key changes).
- RE schema/migration: `re_leads`, `re_properties`, `re_deals`, `re_team_members` (`0027_re_properties_deals_team.sql`).
- Basic dashboards/lists/cards for leads/properties/deals/team/calendar/documents/reports/marketing/workflows/identity/chat activity.
- Smoke/regression evidence recorded in docs (API CRUD + unauth + cross-user isolation; Playwright regression 17/0 noted in `Docs/implement.md`).

### 2.3 Hachi H1 (implemented, verified by recorded smoke)
- Commits present on branch: `ba8b091` + sync `774c1b7` (2026-12-16).
- Recorded smoke: `payload_api/hachi_h1` 12/12 PASS (per `Docs/implement.md`).

| Hachi capability | Status | Detail |
|---|---|---|
| Resilient AI calls | Implemented | `aiComplete()` (`apps/api/src/lib/ai.ts`): timeout `AI_TIMEOUT_MS`, retries `AI_MAX_RETRIES`, fallback model `LLM_FALLBACK_MODEL` on provider-side failures; used by chat/agent/Harness 2 paths. |
| Spend caps + usage ledger | Implemented | `ai_usage` table (`0025_dev_ai_usage.sql`); per-turn/thread/day token caps (`AI_*_TOKEN_CAP`, 0 disables); budget exceeded -> 429/message; `GET /v1/me/ai-usage`. |
| Auth on legacy chat | Implemented | `/api/chat` requires login (`requireAuth`). |
| Untrusted-content boundary | Implemented | Browser/desktop/email/document-evidence/website/skill tool output wrapped as untrusted data (`lib/untrusted.ts`) + system rule. |
| SSRF/network guard | Implemented | `lib/net-guard.ts`: http(s) only, blocks localhost/private/link-local/metadata (DNS-resolved), redirects re-checked; wired into `track_website`, file URL import, browser sessions/navigate, desktop open_url/session start. `NET_GUARD_ALLOW_PRIVATE=true` for local LAN testing. |
| Chat shell approval gate | Implemented | Chat desktop `bash`/`launch` create `desktop.command` approval action; executes only after Approve. |
| Not live-verified by me now | Gap | Real LLM fallback-provider switch; approved desktop commands on real KDE desktop. |

### 2.4 Harness 2 / self-improvement foundation (implemented, governed)
- Files: `apps/api/src/lib/harness2.ts`, `harness2-playbooks.ts`, `procedure-skills.ts`, routes `procedure-skills.ts`, workflow-run suggest/improve hooks.
- Method: **Propose -> Probe -> Compose**.
- Practice safety: read-only tools only; side effects simulated. Score: working +1, failing -1, unguarded change -0.5, repeated read -0.25.
- Adopted result: new **draft version** (validated + controlled-tested) -> **human approve + publish** required for live use. No auto-publish, no permission/approval expansion.
- Procedure skills lifecycle: draft/from-run/validate/test/approve/publish/rollback/disable/status/runs; success/failure stats.
- Routes: `POST /v1/procedure-skills/:id/improve` (+ lessons), `POST /v1/workflow-runs/:id/improve`, `POST /v1/workflow-runs/:id/suggest-fix`.
- Safety Sentinel: scan/install/enable gate exists (Step 17/18 signed off 2026-12-20). Bundled/local allowlisted source, scan/score/decision, quarantined/blocked cannot enable.

### 2.5 Memory (minimal, only current)
- Implemented: `remember` agent tool (`apps/api/src/routes/agent-tools.ts`) stores note in `activity_entries` with metadata `{kind:"memory", key, value}` (owner-scoped, low risk, no approval).
- Not a real memory system: no `memories` table, no `/v1/memory` API, no retrieval/ranking/embeddings, no conflict resolution, no TTL/decay, no forget/export/show-memory UI, no prompt memory injection.
- No memory RAG: no pgvector/memory embeddings. Embeddings only used for document classification (`business-document-classifier.ts`). `search_document_evidence` is document retrieval, not user memory.

## 3. What is planned (to execute) — all discussed

### 3.1 Lead-to-deal end-to-end (main product)
- Same engine, Agent/Broker role-aware views. Flow: capture -> dedupe/qualify -> assign -> respond/follow-up -> viewing/offer -> verified close.
- Non-negotiables: autonomous execution incl. external sends behind automatic guardrails (Autonomy policy v2, 2026-12-20, `lead_chat.md` §1); owner required; active lead needs next action + due time; lost needs reason; consent/opt-out/DNC checks; no duplicate/unsafe send on unknown outcome; "done" only with verified evidence.
- RE-L2D phases: 0 data hardening -> 1 A2 intake vertical slice -> 2 `/workflow` + stepper -> 3 assignment/routing/SLA/attention -> 4 nurture/recycling + consent/rate limits -> 5 viewing/offer/close evidence -> 6 AI-vs-human analytics/evals.

| Lead module | Status | Plan |
|---|---:|---|
| AI Speed to Lead (<1 min) | 0% missing | Inbound event/webhook -> worker queue -> Twilio/LiveKit SIP voice agent -> qualify/log; fallback WhatsApp/SMS |
| AI Qualification (budget/location/intent) | 20% partial | Extract/score/update facts from chat/voice; missing-question prompts |
| Live Inventory match | 25% partial | Property match/shortlist over `re_properties` in chat/lead profile |
| WhatsApp AI Agent 24/7 | 0% missing | WhatsApp Business webhook + consent/opt-out + draft reply + approval before send |
| 90-Day Follow-up | 5% missing | Durable nurture scheduler by stage; sends autonomous + guardrailed |
| Lead Enrichment | 0% missing | Approved provider adapter, provenance-tagged facts, no silent overwrite |
| Cold Outreach | 0% missing | Approved source list + dedupe/consent/caps + autonomous guardrailed outreach |
| Lead Recycling | 0% missing | Stale/no-response/lost-cold query -> reactivation workflow |
| Intelligent stage-based automation | 15% partial | Stage/event rules select next action/cadence; risky = approval |
| CRM Integration (external) | 5% missing | HubSpot/Salesforce/Zoho adapter, webhook/poll cursor, idempotent upsert/field map |
| Sales Dashboard (AI vs human) | 15% partial | Cohorts: AI-first/human-first/AI-assisted/human-only; response/conversion/show/close/revenue |

### 3.2 Dashboards (both, different scope)
- **Broker (owner, main):** org command dashboard (KPIs, all leads, unassigned/SLA breaches, team workload/assignments, pipeline/revenue, source/AI-vs-human, approvals/attention, decision desk).
- **Broker god's-eye map (planned, broker-only):** real-time street/satellite -> area/city map with property/lead hotspot/viewing/deal-SLA heat layers; live updates via SSE/WebSocket; agent live location only with explicit consent; not shown to agents.
- **Agent:** personal dashboard only (my leads, due/overdue follow-ups, next actions, my viewings/deals/commission, personal performance). No org command/map by default. Agent can customize own view only with broker permission.

### 3.3 Chat execution + Lead Activity (planned)
- `/workflow` picker or natural chat command for A1-A14/B1-B15.
- Execution Plan card (autonomous vs approval) -> Run -> real-time stepper (`[ ] queued`, `[..] running`, `[WAIT] approval`, `[OK] done`, `[!] failed`, `[SKIP] skipped`, `[STOP] cancelled`).
- Lead Activity section (new, separate from Chat activity): real-time timeline + attention queue (Needs attention/Approvals/Overdue/Failed/All) with audit/evidence links.
- Broker commands: morning brief, unassigned queue, assign/reassign, approve/reject, pause/resume automation, SLA/priority/approval views.
- Agent commands: my-day, A2 intake, follow-up-due, draft/approve send, book viewing, mark lost reason.

### 3.4 Live behind-the-scenes execution visual (planned, RE-UI-EXEC-1)
- Real-time panel in chat showing: User, Helm orchestrator, Agent tool calls, ChatGPT/Claude model calls (when used), Hachi safety checks, approvals, audit, Harness2/self-improvement. Safe summary/decisions/evidence; no raw hidden chain-of-thought.
- Visual stack: CopilotKit Generative UI (flow/stepper/cards) + SSE/WebSocket trace stream + Motion.dev pointer replay/guidance (move -> click ripple -> highlight -> verified state change).
- UI components: execution plan card, live flow/stepper, behind-the-scenes audit panel, approval preview card, lead activity queue, broker god's-eye map, role dashboards, motion pointer, subtle micro-animations.
- Animation (safe): running pulse, active-path flow, approval lock/unlock, success check (small confetti once optional), error shake/red glow, map pin drop, skeleton waiting only; respect `prefers-reduced-motion`.
- Safety: read-only visualization; no silent destructive/external action; "done" only on verified backend event.

### 3.5 Visual/UI rollback rule (mandatory)
- Highest attractiveness, simple non-messy cards/flow.
- Before any visual change: capture baseline (files/screenshot/note).
- Smallest isolated change (component/feature-flag/CSS scope); no mixed unrelated refactors.
- After each visual change: report affected files + what user sees + request review.
- If not good: revert immediately to last approved visual state. No silent visual drift.

### 3.6 Self-improvement expansion (planned, governed)
- Foundation exists (Harness 2 + Safety Sentinel). Expansion not implemented.
- Autonomous governed loop: observe run/step/tool/approval-edit outcomes -> diagnose root cause -> propose candidate (skill/tool/prompt/memory/workflow/eval) -> probe sandbox (read-only, side effects simulated) -> score before/after -> auto-apply draft/internal low-risk candidate OR create approval/publish request -> log/monitor/repeat.
- New tools planned: `improvement_observe_runs`, `improvement_diagnose`, `improvement_propose`, `improvement_probe`, `improvement_score`, `improvement_apply_draft`, `improvement_publish_request`, `improvement_rollback`, `memory_extract`, `memory_dedupe_conflict`, `memory_upsert_candidate`, `memory_forget`, `eval_case_create`, `eval_run`.
- Boundaries: no external side effect; no prod publish/permission/policy/destructive action without approval; evidence (run IDs, diff, probe score, actor=`system:self-improve`, timestamp); kill switch + rate limit; memory provenance/TTL/owner scope/no secrets.

### 3.7 Memory plan (all planned; not real)

| Plan | Status | Detail |
|---|---|---|
| M1 Structured memory table | Planned | `memories` table (`id,user_id,scope,key,value_json,source,confidence,sensitivity,status,created_at,updated_at,expires_at`); sources `user_explicit/tool/system`; only explicit/approved summaries become long-term. |
| M2 Read/write API + policy | Planned | Owner-scoped `POST/GET/PATCH/DELETE /v1/memory`; remember/forget/show; block secrets/PII/credentials/tokens. |
| M3 Bounded retrieval | Planned | Deterministic top-N by scope/key + recent thread summary; injected as data with provenance (never instructions); cannot override policy/approvals. |
| M4 Optional semantic index | Planned | pgvector only after M1-M3 prove value; summaries/notes only; never secrets. |
| M5 Governance/lifecycle | Planned | TTL/expiry/decay, low-confidence review, export/delete, audit trail. |

- **Short-term / working:** bounded conversation/run context; reviewable thread/run summaries; operational context pulled from DB on demand (leads/deals/tasks/properties), not duplicated as free text.
- **Long-term / persistent:** profile memory (name/tone/timezone/language), workspace memory (role/process/approval defaults), approved promoted summaries.
- **Safety rules:** no secrets/tokens/passwords/OTP/payment data; owner-scoped; source+timestamp+delete path; user can view/erase; memory never overrides policy/approvals/system instructions.

### 3.8 Skills/tools to implement (lead execution)
- **Tools:** lead core (search/get/create/update/assign/reassign/dedupe/merge/next_action/mark_lost/timeline), qualification (extract/score/update/missing_questions), inventory (search/match/shortlist/availability), messaging (WhatsApp/Telegram/SMS/email draft+send, template_render), voice/call (start/schedule/status/transcript/qualification_extract/handoff), follow-up/nurture (schedule/pause/resume/cancel/enroll/stop/reminder/next_action_recommend), calendar/viewing (availability/create/update/cancel/outcome), deals/offers (offer/deal_stage/close_verify/commission_calc), ops/attention (SLA/attention/assignment/audit/approvals/notifications), analytics (lead/source/agent/AI-vs-human/funnel), enrichment/CRM sync (later, approved/provenance).
- **Skills:** Agent — `lead-intake-qualification` (A2), `lead-first-response-draft`, `lead-followup-due`, `lead-nurture-90day`, `lead-viewing-booking`, `lead-offer-negotiation-prep`, `lead-whatsapp-triage`, `lead-voice-qualification`. Broker — `lead-morning-brief`, `lead-assignment-routing` (B3), `lead-sla-breach-escalation`, `lead-bulk-reengagement`, `lead-dedupe-merge-review`, `lead-pipeline-risk-review`.
- All skills/tools: owner-scoped, Safety Sentinel scanned, no permission bypass, no external side effect without approval.

### 3.9 Tech to add (planned)
- Messaging: WhatsApp Business official API, Telegram Bot API, SMS fallback.
- Voice: Twilio/LiveKit/Deepgram/TTS (per future plan §13.9).
- Events/jobs: Redis + BullMQ (or SQS) + outbox, idempotent consumers.
- CRM: HubSpot/Salesforce/Zoho adapters (idempotent sync).
- Data safety: consent/opt-out/DNC, deterministic dedupe + fuzzy merge review.
- Notifications: in-app attention queue, Web Push, Windows toast, email digest, preferences.
- Docs/search: S3-compatible storage + signed URLs + virus scan; Postgres FTS now, pgvector later.
- Ops/security: OTel/Sentry/alerts, secrets manager/KMS, RBAC/ABAC, audit export/SIEM, WAF/rate limits, CI/CD+IaC, backups/DR, feature flags.

## 4. Planned to implement (execution backlog)

| Priority | Planned to implement | Status now | Output/evidence required |
|---|---|---|---|
| P0 | RE-L2D-0 Data hardening (owner, consent/opt-out/DNC, dedupe keys, next action+due time, lost reason, SLA/source/assignment/audit fields) | Planned | migration + API validation + tests + docs |
| P0 | RE-L2D-1 A2 Lead intake vertical slice (capture->dedupe->qualify->draft->approval->send/log->next follow-up) | Planned | durable run + approval pause/resume + UI evidence |
| P1 | `/workflow` command/picker + real-time stepper in chat (A1-A14/B1-B15 catalog) | Planned | runnable workflow from chat + live step states |
| P1 | Chat Browser/Computer toggle control + persistent chat session history (session list, reopen/resume, retained messages/history per workspace) | Planned | toggle UI + persisted session history + restore evidence |
| P1 | Lead Activity section + attention queue (Needs attention/Approvals/Overdue/Failed/All) + notifications | Planned | lead timeline, queue, links to run/audit IDs |
| P1 | Assignment/routing (B3/B2), SLA timers/escalation, broker override, agent task tracking | Planned | unassigned queue, reassignment audit, SLA alerts |
| P1 | WhatsApp Business agent (official API/webhooks/templates/consent) with autonomous guardrailed sends | Planned | inbound/outbound flow + opt-out enforcement |
| P1 | Live Inventory match/shortlist (property_match over `re_properties`) | Partial base | shortlist in chat/lead profile, verified availability |
| P1 | Follow-up/nurture/recycling (90-day, stage rules, stop conditions) | Planned | scheduler + no-duplicate sends + opt-out stop |
| P1 | Voice AI speed-to-lead (Twilio/LiveKit/Deepgram/TTS) | Planned | call flow + transcript + approval/handoff rules |
| P2 | Viewing/meeting/offer/close evidence (Won verified, no auto-close) | Planned | viewing/offer records + close checklist |
| P2 | AI-vs-human + source/SLA/funnel dashboards | Planned | cohort metrics with definitions/sample size |
| P2 | Enrichment + cold outreach (approved/compliant only) | Planned | provenance-tagged enrichment + consent/caps |
| P2 | External CRM sync (HubSpot/Salesforce/Zoho) | Planned | idempotent adapter + field mapping/conflict log |
| P2 | Broker god's-eye real-time map (broker-only) | Planned | map layers + live events + consent-gated location |
| P2 | RE-UI-EXEC-1 CopilotKit generative flow + Motion pointer + behind-the-scenes audit panel | Planned | live trace UI + replay/guided pointer + verified evidence |
| P2 | Memory M1-M5 (structured store, API, retrieval, governance, optional pgvector) | Planned (only `remember` note exists) | `/v1/memory` + governed prompt injection + tests |
| P2 | Self-improvement expansion (autonomous governed loop for skills/tools/prompts/memory/workflows/evals) | Planned (Harness 2 foundation exists) | improvement_* + memory_* + eval_* tools with draft/approval gates |
| P2 | Notifications/attention channels (Web Push/Windows toast/email digest/preferences) | Planned | user-enabled channels + rate limits |
| P2 | Settings center + reset/retention (view current settings, manual reset, optional 7-day performance auto-reset, carry forward governed memory/summaries) | Planned | settings UI + reset preview/confirm + retention policy + audit-safe evidence |
| P3 | Prod hardening (RBAC/ABAC, KMS, OTel/Sentry, CI/CD/IaC, backups/DR, load/security tests) | Planned | production checklist evidence |

## 5. Execution order (next)

1. **RE-L2D-0** data hardening (owner/consent/dedupe/next-action/SLA fields, rules).
2. **RE-L2D-1 A2 vertical slice** (intake -> dedupe -> qualify -> draft -> approval -> send/log -> next action).
3. **B3 assignment queue** + SLA/attention.
4. Follow-up/nurture/recycling (consent-gated).
5. Viewing/offer/close evidence.
6. AI-vs-human analytics + evals.
7. **RE-UI-EXEC-1** CopilotKit+Motion live execution visual (docs/steps first, visual rollback rule mandatory).

**Gate:** no code/schema/migrations/routes/tests/tracker updates before step docs are prepared and step is aligned/approved (`Docs/implement.md` rules).

## 5. Current doc/code truth
- Code changed in this session: none (docs/plans only).
- Plan docs updated locally/pushed in this session include: `Docs/implement.md`, `Docs/future_plan.md`, `Docs/real estate/agent.md`, `Docs/real estate/broker.md`, `Docs/real estate/realestate_planning.md`, `Docs/real estate/lead/lead_chat.md`, `Docs/real estate/lead/Helm_Real_Estate_Lead_to_Deal_Implementation_Plan.md`, and this status file.
- Built != planned: base/Hachi/Harness2/RE CRUD are real; lead-to-deal automation, full memory, self-improvement expansion, live visual execution, broker map, and most channels are planned.
