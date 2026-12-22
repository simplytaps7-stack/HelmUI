# HelmUI Future Plan — Readiness, Safety, Memory, Governance

**Date:** 2026-12-20  
**Scope:** Study of current frontend, backend, AI/backend agent technology, design, security, scalability, and production readiness. Planning document only (no code changes).  
**Goal:** Keep the platform **simple and robust** while closing production gaps.

## 1) Executive Readiness (estimate)

Percentages are engineering-readiness estimates based on code/config inspected in this repo (not a penetration test, load test, or production audit).

| Area | Readiness | Status | Notes |
|---|---:|---|---|
| Frontend product/UI | 68% | Partial | React/Vite/TS workspaces exist (real-estate, education, chat, agent/desktop). Real flows mixed with mock/static sections; design system not fully standardized. |
| Frontend engineering quality | 60% | Partial | Typed app, central store/API client, streaming chat; but large store/components, limited automated UI tests, no bundle/perf budget. |
| Backend/API | 72% | Good base | Express+TS, modular routes, Zod validation in key areas, Drizzle/Postgres, auth/csrf/rate-limit, health endpoint. |
| Data model & migrations | 66% | Partial | Core tables + migrations (0027). Some domains (real-estate) modeled; education workflow mostly planning/UI, not end-to-end DB-backed. |
| AI agent runtime | 74% | Good base | Central AI client, tool-calling chat runs, agent runs, workflow/playbook runtime, worker jobs, usage ledger/caps. Needs evals, stronger policy controls, observability. |
| Human-in-loop / approvals | 78% | Strong base | Approval-gated side effects, action hash/expiry/idempotency/audit, reconciliation for ambiguous email send. Needs policy UI, RBAC, more action classes. |
| Security | 64% | Partial | Session auth, Google OAuth, CSRF, rate limit, helmet/CORS, SSRF net-guard, untrusted-content prompt rule, owner-scoped queries. Missing prod hardening controls. |
| Reliability / observability | 52% | Lacking | Pino logs, health checks, job heartbeat/reclaim, retries/timeouts. Missing metrics/traces/alerts/SLOs/backups/DR runbooks. |
| Scalability / performance | 48% | Lacking | Works for small scale; single-process assumptions, in-memory run buffers, limited caching, no load testing, no horizontal worker strategy proven. |
| DevOps / production readiness | 45% | Lacking | Docker Compose for local/dev; env config. Missing CI/CD, IaC, staged environments, secrets management, backup/restore, migration rollout policy. |
| Testing / QA | 42% | Lacking | Typechecks/builds and project smoke-test discipline; limited automated unit/integration/e2e/security tests visible. |
| Documentation / operational runbooks | 58% | Partial | Strong project docs/plans; missing production runbooks (incident, rollback, key rotation, backup restore, approval operations). |

**Overall production-readiness (simple, robust target): ~61%.**  
Ready for controlled internal/pilot use after hardening; **not fully production-ready** for high-trust multi-tenant scale.

## 2) Current Technology (what exists)

### Frontend
- **Stack:** React 19, Vite 5, TypeScript, React Router, Framer Motion, Radix Scroll Area, Lucide icons, marked + DOMPurify, Socket.IO client.
- **App structure:** `apps/web/src` with `store.tsx` (central context store), `api.ts` API client/streaming, `Chat.tsx`, `AgentScreens.tsx`, `DesktopConsole.tsx`, `PlaybooksScreen.tsx`, real-estate workspace/landing, education teacher workspace.
- **State/data:** React context store + localStorage for selected UI state; server-backed threads/messages/actions/tasks/goals/files/notifications/browser sessions.
- **Chat UX:** thread/session tabs, Browser/Computer mode switch, streaming run events, cards, attachments, stop/retry behavior.

### Backend
- **Stack:** Node.js, Express 5, TypeScript (`tsx` dev), Zod, Pino, Helmet, CORS, cookie-parser.
- **Data:** PostgreSQL + Drizzle ORM (`apps/api/src/db/schema.ts`, migrations up to `0027_re_properties_deals_team.sql`).
- **Auth/session:** DB sessions (`sessions.token_hash`), cookie `helm_session`, Google OAuth routes, optional dev-session flag (non-prod), `/v1/me`.
- **Security middleware:** `requireAuth`, CSRF, rate limit, request id, error handling, env validation (`zod`).
- **Services:** browser worker (Playwright), optional KDE desktop control, optional PaddleOCR-VL, Composio connectors (Gmail/Calendar).

### AI / Agent (backend)
- **LLM client (`apps/api/src/lib/ai.ts`):** OpenAI SDK; provider = OpenAI or OpenAI-compatible (Kilo gateway). Central `aiComplete()` with timeout, SDK retries, fallback model, turn/session/daily token caps, usage ledger (`ai_usage`), budget errors.
- **Chat runtime (`routes/chat-v1.ts`):** creates chat runs/messages, streams SSE events, tool-calling loop, abort support, response cache, untrusted-content system rule.
- **Tool system (`routes/agent-tools.ts`):** manifest-driven tools (mail/document/goal/task/memory-note/skills/playbook-related), owner-scoped execution, idempotency/request hash, tool-run audit records.
- **Action/approval system:** `approval-policy.ts` + `routes/actions.ts` + `executors.ts` for side effects (email/calendar/desktop command/workflow approval).
- **Agent runtime (`lib/agent-runtime.ts`):** queued autonomous/hybrid runs with max cycles/tool calls/duration, safe-tool allowlist, workflow wait/resume, event/cycle audit.
- **Worker (`worker.ts`, `lib/worker.ts`):** job claim/heartbeat/reclaim; handlers for action execute (email.send disabled in worker), sync, ideas, workflow runs, agent runs, document processing, harness improvements.
- **Workflow/playbooks:** playbook/workflow routes and run services, schedules, cache, harness2 playbook improvement.
- **Safety utilities:** SSRF `net-guard` (`assertPublicUrl`/`guardedFetch`), untrusted tool result wrapping (`UNTRUSTED_TOOLS`, `toolResultForModel`), provenance helpers.

## 3) What Is Implemented Well (simple/robust foundations)

1. **Central AI call path** — one `aiComplete()` path with timeout/retry/fallback/budget/usage logging.
2. **Approval-gated side effects** — sensitive actions require review; action hash/expiry/idempotency/audit exist.
3. **Email-send safety** — attempt marker, provider receipt, lease/heartbeat, stale reconciliation, no automatic resend on ambiguity, `outcome_unknown` state.
4. **Owner scoping** — key routes/tools query by `userId`; thread ownership checks.
5. **Auth baseline** — DB-backed hashed session tokens, cookie auth, CSRF, rate limits, Google OAuth.
6. **SSRF guard** — public-http(s)-only URL checks with DNS/private-IP blocking and redirect re-check.
7. **Prompt-injection boundary (basic)** — untrusted tool outputs are labeled; system rule instructs model not to follow embedded instructions.
8. **Auditability** — action audits, agent tool runs, chat/agent/workflow/task/browser events, activity entries.
9. **Background job resilience basics** — idempotency keys, job claim, heartbeat, stale reclaim.
10. **Local deployability** — Docker Compose for core services; env schema validates config.

## 4) Gaps / Not Ready (detailed)

### Design / UX
- No single design-system/token source across education + real-estate + agent screens (CSS duplication/drift risk).
- Some screens are static/mock-like while others are live; users need clearer “real vs demo vs pending” states.
- Approval/review UX needs stronger risk explanation, payload diff, and “exactly what will happen” preview.
- Accessibility pass incomplete (keyboard/focus/contrast/ARIA/RTL readiness not systematically verified).
- Error states are inconsistent (some raw errors, some friendly messages).

### Frontend engineering
- `store.tsx` is large and multi-domain (harder to test/change safely).
- Limited automated tests (unit/component/e2e) for critical flows: login, chat run, approval, file upload, desktop/browser session.
- No performance budget (bundle size, render profiling, list virtualization standards).
- No offline/reconnect strategy beyond basic behavior.

### Backend / architecture
- Some business logic is concentrated in large route/lib files (`chat-v1.ts`, `actions.ts`, `agent-tools.ts`, `executors.ts`) — workable now, but needs module boundaries.
- In-memory SSE/run buffers (`activeRuns`, `runEventBuffers`) are process-local; horizontal scaling needs shared state/strategy.
- No formal API versioning/deprecation policy beyond `/v1` prefix.
- No idempotency standard for every mutating endpoint (present in important paths, not universal).

### Data / scalability
- No proven load/perf baseline (concurrent chat runs, worker throughput, DB query plans).
- No partition/archival policy for high-growth tables (events, audits, messages, tool runs, usage).
- No read-replica/caching strategy defined; only small in-memory caches.
- Backup/restore and migration rollback drills not documented/tested.
- Multi-tenant isolation is effectively user-scoped; no organization/workspace RBAC model.

### Security (production gaps)
- **Secrets/config:** `.env` style local config; no managed secrets rotation/KMS workflow.
- **Auth:** no MFA, no enterprise SSO/SAML/OIDC beyond Google flow, no device/session management UI, no suspicious-login alerts.
- **Authorization:** role is mostly workspace preference (`agent/broker`), not enforced RBAC/ABAC policy.
- **CSRF/rate limit:** present but needs production tuning, per-route policies, and bot/abuse protection.
- **SSRF TOCTOU:** noted in code comment (DNS check then fetch resolves again); acceptable for basic guard, improve for hostile DNS.
- **Supply chain:** no dependency audit/lockfile policy enforcement/CI scanning shown.
- **Data protection:** no field-level encryption/key management policy for stored OAuth tokens/sensitive data; no retention/purge guarantees by class.
- **Audit export/compliance:** audit logs exist in DB but no immutable export/SIEM integration.
- **Desktop/browser isolation:** powerful surfaces exist; need strict allowlists, environment isolation, and admin policy.

### AI safety / quality
- No automated eval suite (prompt injection, tool misuse, hallucination, approval bypass, data leakage, refusal/accuracy).
- Tool permissions are static in code; no per-tenant/per-role/per-environment policy config.
- Memory is minimal (activity note), not governed retrieval memory.
- No model-output safety filters for PII/secrets leakage or policy-violating actions beyond current checks.
- No cost/latency SLOs per feature; only token caps.

### DevOps / production
- No CI/CD pipeline visible (lint/typecheck/test/build/migrate/deploy gates).
- No IaC (Terraform/Helm/K8s) or environment promotion flow.
- No centralized logs/metrics/traces/alerts (Grafana/Prometheus/OTel/ELK equivalent).
- No runbooks for incident response, rollback, key compromise, stuck jobs, or email outcome_unknown reconciliation.
- Container images/runtime hardening not fully documented (non-root, image scanning, patch cadence).

## 5) Human-in-the-Loop (HITL) & Approval Concept (current)

### Current model (as implemented)
1. **AI/tool proposes, system classifies risk.**  
   High/critical side effects are modeled as action kinds in `approval-policy.ts`:
   - `email.send` (high, approval required, side effect)
   - `calendar.create/update` (high, approval required, side effect)
   - `calendar.delete` (critical, approval required, side effect)
   - `desktop.command` (high, approval required, side effect)
   - `workflow.approval` (medium, approval required)

2. **Action is created as `awaiting_review`.**  
   System stores: owner `userId`, title/kind/data, canonical SHA-256 hash, expiry (default 24h), status.

3. **Human reviews in UI/API.**  
   `GET /v1/actions`, `GET /v1/actions/:id`, audit trail available. User decides approve/deny.

4. **Decision safety checks.**  
   Before execution: action must be reviewable, not expired, hash must match canonical payload (tamper/review mismatch detection), idempotency key handled.

5. **Deny path.**  
   Marks denied, writes audit/activity, resumes linked workflow as denied when applicable.

6. **Approve path.**  
   - `workflow.approval`: marks succeeded and resumes workflow.
   - Side-effect actions: atomically claim `executing`, execute, persist result/audit/activity.
   - `email.send` special safety: **no worker resend**, attempt-start ownership marker, provider timeout, provider receipt lookup, lease heartbeat, stale reconciliation to `succeeded` (only with receipt) or `outcome_unknown` (ambiguous, no receipt) — never silent duplicate send.

7. **Audit & transparency.**  
   Action audits record created/executing/accepted_by_provider/succeeded/failed/outcome_unknown/expired/denied/hash_mismatch. Activity feed records user-visible status.

8. **Additional HITL boundaries already present.**  
   - Agent runtime autonomous mode uses safe read-oriented tool allowlist by default; hybrid can invoke playbook/workflow.
   - Harness2 practice mode simulates side effects and only runs read-only tools; adopted skill improvements remain draft until human approve/publish.
   - Desktop/browser/connector actions are explicit tool paths; destructive external actions are routed through approvals.

### What HITL means here (simple rule)
**The model can suggest and prepare; humans approve state-changing external actions.** If outcome is ambiguous (especially email), system must prefer **safe unknown + reconciliation** over duplicate side effects.

## 6) Safety Features to Add (simple, robust)

### P0 (must-have before production)
- **RBAC:** enforce roles (owner/admin/agent/broker/viewer) server-side; remove “role as UI preference” for permissions.
- **Policy engine (small):** central allow/deny rules per action/tool/data domain/environment.
- **Approval UX upgrade:** show exact payload, recipient/domain, diff, risk reason, expiry, “what will happen”.
- **Two-step confirmation for critical actions:** `calendar.delete`, bulk sends, desktop commands, data export/delete.
- **Secrets management:** managed secrets/KMS, rotation, no default tokens in prod, startup fail-fast checks.
- **Session hardening:** MFA option, session list/revoke, short-lived sessions for privileged roles, secure cookie/proxy config enforced.
- **Audit immutability/export:** append-only audit export to SIEM/object storage; tamper-evident hash chain (simple).
- **Backups + restore drills:** automated Postgres backups, tested restore, migration rollback plan.
- **Monitoring:** metrics/logs/traces + alerts for failed approvals, stuck jobs, outcome_unknown emails, AI budget spikes, 5xx/auth failures.

### P1 (strong safety)
- **PII/secret redaction:** redact prompts/logs/tool traces/exports by rule; block secrets in outbound prompts where possible.
- **Data classification & retention:** label data (public/internal/confidential/restricted), TTL/purge jobs, legal hold.
- **Egress controls:** allowlist destinations for browser/worker/connectors; tighten SSRF resolver pinning.
- **Prompt/tool firewall:** enforce schema-validated tool args, deny dangerous shell/browser commands by policy.
- **Kill switch:** global/per-tenant disable for autonomous runs, external sends, desktop control.
- **Rate/abuse limits per user/tenant/tool:** especially chat runs, tool calls, and connectors.

### P2 (maturity)
- **Human approval queues by risk/SLA**, escalation, dual approval for critical org actions.
- **Eval harness in CI:** regression tests for tool safety, prompt injection, and approval bypass.
- **Signed provenance:** attach evidence/source IDs to AI outputs and action drafts.

## 7) Memory System — Current State and Plan

### Current state (today)
- **What exists:** `remember` agent tool (`routes/agent-tools.ts`) stores a note as an `activity_entries` row with metadata `{ kind: "memory", key, value }`.
- **How it works now:** when agent/user flow calls `remember`, server inserts activity entry (`Memory saved: <key>`). No dedicated memory table, no retrieval ranking, no embedding index, no conflict resolution, no TTL, no user “forget/export memory” API.
- **Other related state:** chat messages, tasks/goals, files, action audits, run events are persisted; these are operational records, not a governed user memory system.
- **Risk/gap:** memory is not reliable/retrievable enough for consistent personalization, and not governed enough for production privacy.

### Target (simple, robust memory)
Use **structured memory first**, vector search second.

#### Memory types
- **Profile memory:** user preferences (name, tone, timezone, language) — explicit/user-approved.
- **Workspace memory:** role/process defaults (broker/agent, approval preferences) — explicit.
- **Operational memory:** recent entities (active deals/leads/classes) — derived from DB, not duplicated as free text.
- **Conversation summary memory:** short summaries per thread/run — system-generated, reviewable.

#### Proposed design (phaseable)
1. **M1 — Structured memory table (no embeddings).**
   - Table: `memories` (id, user_id, scope, key, value_json, source, confidence, sensitivity, status, created_at, updated_at, expires_at).
   - Sources: `user_explicit`, `tool`, `system`.
   - Only `user_explicit` or approved system summaries become long-term.
2. **M2 — Read/write API + policy.**
   - `POST/GET/PATCH/DELETE /v1/memory` owner-scoped.
   - “Remember this” requires explicit user intent; “forget this” supported.
   - Redact secrets/PII by rule; block storing credentials/tokens.
3. **M3 — Retrieval for AI (bounded).**
   - Deterministic fetch: top N relevant structured memories by scope/key + recent thread summary.
   - Inject into prompt as **data**, not instructions; include provenance/source.
4. **M4 — Optional semantic index (only if needed).**
   - Add pgvector or equivalent after M1-M3 prove value.
   - Store embeddings for summaries/notes only; never store raw secrets.
5. **M5 — Governance & lifecycle.**
   - TTL/expiry, review queue for low-confidence memories, export/delete, audit trail.

#### Memory safety rules
- Never auto-store secrets, OTPs, tokens, passwords, payment data.
- Memory cannot override policy/approvals/system instructions.
- Every memory item has source + timestamp + delete path.
- User can view and erase memory.

## 8) Governance System — Current State and Plan

### Current state (today)
- **Approval policy:** central action classification (`approval-policy.ts`) with risk, approval requirement, side-effect flag, expiry.
- **Action lifecycle:** awaiting_review → executing → succeeded/failed/outcome_unknown/denied/expired; hash/idempotency/expiry checks.
- **Audit trail:** `action_audits`, `agent_tool_runs`, `chat_runs/chat_run_events`, `agent_runs/events`, `task_events`, activity entries.
- **Execution controls:** owner scoping, CSRF, auth, rate limits, SSRF guard, untrusted content labeling, safe tool allowlist in agent runtime, practice-mode simulation in harness2.
- **Gaps:** no full RBAC/ABAC, no tenant policy config, no approval dashboards/SLA, no data retention/legal hold controls, no immutable external audit log.

### Governance plan (simple, robust)
1. **G0 — Policy catalog (code + config).**
   - Single registry: action/tool, risk, data class, approval mode, allowed roles, environments.
2. **G1 — Enforced RBAC.**
   - Server-side permissions for view/propose/approve/execute/admin.
   - Separate “can draft” from “can approve” from “can execute”.
3. **G2 — Approval workflows.**
   - Standard: single approver. Critical: dual approval / admin approval.
   - Escalation + expiry + reason + comment + evidence snapshot.
4. **G3 — Immutable audit & evidence.**
   - Append-only audit export; include who/what/when/payload hash/model/tool/result.
   - Reconciliation workflow for `outcome_unknown`.
5. **G4 — Data governance.**
   - Retention by table/class, purge jobs, export/delete requests, connector token lifecycle.
6. **G5 — Runtime guardrails.**
   - Kill switches, environment gates, spend caps per tenant, tool/domain allowlists.

## 9) How to Achieve Present & Future Output (implementation path)

### Present (next 30–60 days) — make current system robust
- Stabilize existing real flows: auth, chat, actions/approvals, files/docs, browser/desktop sessions, real-estate core.
- Add CI gates: typecheck/build/unit/integration/smoke.
- Add observability and backups.
- Add RBAC and policy config for existing action kinds.
- Formalize memory as structured, explicit, auditable (M1-M2).

### Future (60–180 days) — scale safely
- Introduce org/tenant model, per-tenant policies, quotas, and audit exports.
- Add eval harness and regression safety tests for agent behavior.
- Add semantic memory retrieval only after structured memory quality is proven.
- Harden multi-worker deployment (shared queues/state, idempotent consumers, job metrics).
- Add domain workflows (real-estate/education) on top of the same approval/audit/memory/governance primitives.

### Principle
**Do not add complexity first.** Reuse one action system, one audit system, one job system, one AI call path, one policy model.

## 10) Phased Roadmap

### Phase P0 (1–2 weeks) — Production hardening baseline
- CI/CD: typecheck, build, tests, migration check, image build.
- Secrets/env hardening; remove insecure prod defaults.
- Backup/restore runbook + automated backup.
- Basic metrics/alerts (API 5xx, job failures, action outcome_unknown).

### Phase P1 (2–4 weeks) — Governance v1
- RBAC enforcement.
- Approval UI improvements (risk, payload, diff, expiry).
- Action policy registry + per-tool allow/deny.
- Audit export and admin review page.

### Phase P2 (3–6 weeks) — Memory v1
- Structured memory table + CRUD APIs.
- Explicit “remember/forget/show memory” UX.
- Prompt injection of bounded structured memory with provenance.

### Phase P3 (4–8 weeks) — Reliability/scale
- Shared rate limiting/idempotency for distributed workers.
- Queue/worker observability, dead-letter handling.
- Load tests and DB/index review.

### Phase P4 (ongoing) — AI quality & domain depth
- Eval suite, red-team prompts, safety regression.
- Domain-specific playbooks (real-estate/education) using same approval/governance rails.

## 11) Production-Readiness Checklist (minimum)

- [ ] CI gates pass on every PR (web/api typecheck, build, tests).
- [ ] Staging environment with production-like config.
- [ ] Managed secrets + rotation; no dev secrets/default tokens.
- [ ] Postgres backups automated; restore drill passed.
- [ ] Migration forward/rollback procedure documented.
- [ ] Metrics/logs/alerts dashboards and on-call runbook.
- [ ] RBAC enforced server-side.
- [ ] Approval audit export verified.
- [ ] SSRF/egress allowlist reviewed; desktop/browser isolation reviewed.
- [ ] Rate limits and abuse protections tuned.
- [ ] Data retention/purge policy implemented.
- [ ] Security review: dependency scan, auth/session review, prompt-injection eval.
- [ ] Load test for chat runs + workers + DB.
- [ ] Incident runbooks: stuck job, provider outage, outcome_unknown email, token compromise.

## 12) Key Evidence (code/config inspected)

- Frontend: `apps/web/src/store.tsx`, `apps/web/src/Chat.tsx`, `apps/web/src/real-estate/*`, `apps/web/src/education/*`, `apps/web/src/api.ts`, `apps/web/package.json`
- Backend: `apps/api/src/app.ts`, `apps/api/src/config/env.ts`, `apps/api/src/db/schema.ts`, `apps/api/src/db/bootstrap.ts`, migrations `apps/api/src/db/migrations/*`
- Auth/security: `routes/google-auth.ts`, `middleware/auth.ts`, `middleware/csrf.ts`, `middleware/rate-limit.ts`, `lib/net-guard.ts`, `lib/untrusted.ts`
- AI/agent: `lib/ai.ts`, `routes/chat-v1.ts`, `routes/agent-tools.ts`, `lib/agent-runtime.ts`, `lib/worker.ts`, `worker.ts`, `lib/harness2.ts`
- HITL/approvals: `lib/approval-policy.ts`, `routes/actions.ts`, `lib/executors.ts`
- Infra: `docker-compose.yml`, `.env.example`, `apps/api/package.json`, `apps/web/package.json`, root `package.json`

**Known unknowns (not verified here):** production cloud topology, real CI/CD, secret manager, backup jobs, monitoring stack, penetration/load test results, legal/compliance requirements.

## 13) Real Estate Lead-to-Deal — current state and end-to-end execution plan

**Lens:** Dubai real-estate Agent/Broker workspace. Goal = one chat-first lead engine from enquiry to verified close, with role-aware views, human approval for risky/external actions, and auditable execution. Source docs: `Docs/real estate/realestate_planning.md`, `Docs/real estate/lead/README.md`, `Docs/real estate/lead/agent/*`, `Docs/real estate/lead/broker/*`, `Docs/real estate/lead/Helm_Real_Estate_Lead_to_Deal_Implementation_Plan.md/.docx`, `Docs/real estate/lead/Lead_Visual_Journey_Agent_and_Broker.doc`, `Docs/real estate/lead/lead_chat.md`.

### 13.1 What is implemented now (actual)

| Area | Implemented | Evidence (code/docs) |
|---|---|---|
| Role-aware RE workspace | Landing/login + Agent/Broker workspace, role stored in preferences (`workspaceRole`), shared Helm shell | `apps/web/src/real-estate/*`, `apps/web/src/store.tsx`, `apps/api/src/routes/me.ts` |
| RE core records | Per-user CRUD APIs for leads/properties/deals/team; activity logging on create/stage change/delete | `apps/api/src/routes/re-leads.ts`, `re-properties.ts`, `re-deals.ts`, `re-team.ts`, `db/schema.ts` (`re_leads/re_properties/re_deals/re_team_members`), migration `0027_re_properties_deals_team.sql` |
| Leads (current shape) | name/email/phone/interest/budget/source/stage/notes/nextFollowUpAt/lastActivityAt; stages `new,qualified,follow_up,viewing,negotiation,won,lost`; basic stats | `re-leads.ts` |
| Deals/properties/team (current shape) | Deal stage/value/commission/close dates; property status/kind/price/specs; team member role/status/contact | `re-deals.ts`, `re-properties.ts`, `re-team.ts` |
| UI sections | Overview, Leads, Properties, Deals, Marketing, Workflows (playbooks/placeholders), Calendar, Team, Documents, Reports, Identity/AI workspace, Chat activity, Browser, Apps/Management | `apps/web/src/real-estate/Workspace.tsx` |
| Chat execution surface | Embedded chat + AI dock; session tabs/new session; Browser/Computer session start; attachments; send/stop; slash commands (`/help /status /whoami /name /avatar /new /clear /reset /stop`); action cards (Approve/Review/Decline) | `apps/web/src/Chat.tsx`, `apps/web/src/real-estate/Workspace.tsx` |
| Agent/action foundation | AI tool-calling chat, approvals/action lifecycle, agent runtime, workflow/playbook routes+runs, worker jobs, audit/activity/notifications plumbing | `apps/api/src/routes/chat-v1.ts`, `routes/actions.ts`, `routes/agent-tools.ts`, `routes/workflow-runs.ts`, `routes/playbooks.ts`, `lib/agent-runtime.ts`, `lib/worker.ts` |
| Docs/planning | Real-estate workspace plan, lead-to-deal plan (md+docx), agent/broker journeys + workflow catalogs (A1-A14, B1-B15), visual journey docs, chat workflow visual (`lead_chat.md`) | `Docs/real estate/*` |

### 13.2 Gaps for true lead-to-deal end-to-end

| Gap | Why it matters |
|---|---|
| Lead data model is thin | Missing owner/assignment, consent/opt-out evidence, qualification facts, score explanation, dedupe/identity resolution, source attribution detail, lost reason (required), SLA/response timers, conversation linkage, next-action enforcement for active leads |
| No lead workflow catalog wired to chat | A1-A14/B1-B15 exist as docs only; no `/workflow` picker/command, no role-filtered runnable lead workflows |
| No real-time workflow stepper UX | No Generative UI timeline showing queued/running/waiting-approval/done/failed/skipped with evidence; current actions are generic cards |
| No end-to-end lead execution chain | Capture -> dedupe -> qualify -> assign -> respond -> follow-up -> viewing -> offer -> close not orchestrated as verified state machine/workflow |
| Channel gaps | Composio mail/calendar exist; WhatsApp/Telegram/voice/call/SMS/provider webhooks, templates, consent checks, delivery/status tracking not implemented for lead outreach |
| Meeting/viewing/offer entities missing | No first-class viewing/offer/negotiation records; deal close lacks evidence checklist/audit-proof workflow |
| Activity/notification UX incomplete | Routes/store exist, but no attention queue, no "needs attention" popups, no Windows notification channel option, no per-step run timeline links |
| Dashboard intelligence limited | Broker/agent dashboards show basic counts/lists; no SLA breaches, unassigned queue, source-to-close attribution, AI-vs-human outcome tracking, stale-lead radar |
| Routing/assignment engine missing | No policy-based assignment, load balancing, reason/audit for reassignment |
| Compliance/consent enforcement incomplete | Consent/opt-out/suppression not enforced across outreach tools; approval matrix not mapped per lead action type |
| Proof/evals missing | No replayable proof-of-concept run log for lead workflow steps; no safety/e2e evals for "no auto-send", approval bypass, dedupe, wrong-stage updates |

### 13.3 End-to-end lead-to-deal execution model (target)

**Single flow (same engine, role-aware views):** Capture -> Dedupe/merge -> Qualify/score (transparent) -> Assign owner -> First response (draft) -> Approval (if external) -> Send/log -> Follow-up/nurture -> Match property -> Viewing/meeting -> Offer/negotiation -> Close (verified) -> Post-close/reporting.

**Non-negotiables (carry into implementation):**
- Autonomous execution including external sends, behind automatic guardrails (Autonomy policy v2, 2026-12-20; `lead_chat.md` §1).
- Lead owner required; active lead requires next action + due time; lost requires reason.
- Every step emits evidence (record IDs, message/provider IDs, timestamps, actor, policy, run_id/step_id).
- UI shows done only from verified backend state (never model text alone).
- All steps run autonomously; external steps pass guardrails (consent/opt-out/DNC, hours, caps, dedupe, no resend on unknown outcome, kill switch). AI makes no price/contract/legal commitment; it hands off to the human owner.

### 13.4 Chat-menu workflow execution (how it works)

Visual spec: `Docs/real estate/lead/lead_chat.md`.

1. User opens chat (main/dock) and types `/workflow` (planned) or natural language.
2. Workflow picker card (Generative UI/CopilotKit-style proof of concept) lists role workflows (Agent A1-A14 / Broker B1-B15) with risk labels: `Autonomous`, `Approval required`, `Mixed`.
3. User selects workflow + inputs (lead/filters). Helm shows Execution Plan (steps, autonomous vs approval).
4. User clicks Run. Backend creates durable workflow run + step records/events.
5. Chat renders real-time step timeline from backend events: `[ ] queued`, `[..] running`, `[WAIT] approval`, `[OK] done`, `[!] failed`, `[SKIP] skipped`, `[STOP] cancelled`.
6. External steps pass automatic guardrails, then execute; blocked steps are logged with reason (no approval pause).
7. Completion posts result card + evidence + audit IDs; creates activity entries and notifications; schedules next action.

**Proof-of-concept acceptance:** one vertical slice (A2 "New lead intake and first response") runs end-to-end in chat with real persisted run/step states, approval pause/resume, and visible audit trail.

### 13.5 Autonomy / guardrail matrix (lead workflows, policy v2 2026-12-20)

| Action class | Default | Examples |
|---|---|---|
| Autonomous/internal | Auto | read/search, dedupe check, extract requirements, score/explain, draft reply/brief, CRM field update, create task/reminder, routing suggestion, internal note/log |
| Guardrailed autonomous | Auto after guardrail check (blocked => logged, not sent) | WhatsApp/Telegram/email/SMS/call outreach send, bulk campaign/broadcast, destructive delete/overwrite, offer/contract/legal commitment, price/discount/money-impact change, external calendar invite/booking commit (policy-controlled), stage change to Won/Closed without evidence |

### 13.6 Activity / notification / attention system (required)

- **Activity log:** every run/step/approval/side-effect writes activity (`title, detail, status, actor, run_id, step_id, entity refs`); visible in Chat activity + entity timelines.
- **Notifications:** in-app notifications for approval needed, failed step, overdue follow-up, lead assigned, send completed/blocked; mark-read/snooze.
- **Needs attention:** dashboard queue (overdue SLA, no owner, approval pending, failed send, stale lead, missing next action/lost reason).
- **Windows notifications (planned, user-enabled):** OS-level alerts for high-priority attention items; permission-controlled; deep-link to exact lead/action.
- **Popups:** dashboard/AI workspace attention popup for urgent items only (rate-limited, dismiss/snooze, no spam).
- **Audit/proof:** run timeline replay from persisted events; evidence panel per step.

### 13.7 Dashboards by role

- **Broker (command):** all leads, unassigned queue, SLA breaches, team workload, source performance, AI-vs-human outcomes, approvals/attention, pipeline/revenue; can reassign/override/pause automations.
- **Agent (execution):** my leads, due/overdue follow-ups, next best action, draft/send approvals, viewing prep, deal tasks, personal performance; can create own focused views only with broker-permitted scope.
- **Shared rule:** broker sets guardrails; agent executes and documents every lead step; both use same records/audit.

### 13.8 Implementation phases (real-estate lead-to-deal)

| Phase | Deliverable | Exit evidence |
|---|---|---|
| RE-L2D-0 | Data model hardening: owner, consent, qualification facts, dedupe keys, lost reason, next-action enforcement, source attribution, audit refs | migration + API validation + tests |
| RE-L2D-1 | Lead intake vertical slice (A2): capture -> dedupe -> qualify -> draft response -> approval -> send/log -> next follow-up | durable run + approval pause/resume + evidence in UI |
| RE-L2D-2 | Chat `/workflow` picker + real-time stepper (Generative UI) + audit/activity links | `/workflow` runs A2 from chat; timeline updates from backend events |
| RE-L2D-3 | Assignment/routing + broker queue (B3/B2) + SLA/attention notifications | unassigned queue, reassignment audit, overdue alerts |
| RE-L2D-4 | Follow-up/nurture engine (A4/A5/B8) with consent/rate limits + Windows/attention options | scheduled runs, no duplicate sends, opt-out enforced |
| RE-L2D-5 | Viewing/offer/close records (A9-A12/B11-B14) with evidence-based Won | viewing/offer entities + close checklist + verified outcome |
| RE-L2D-6 | Analytics + AI-vs-human reporting + evals/safety regression | source/agent/SLA dashboards; no-auto-send/approval-bypass tests |

### 13.8.1 Module execution map (add to lead-to-deal plan)

Execution location for requested modules (lead focus): implement in `Docs/real estate/lead/*` flow (lead_chat/workflows/journeys) using existing Helm action/approval/workflow/audit/job systems.

| Module | Status | Where to execute | Plan phase |
|---|---|---|---|
| AI Speed to Lead (call <1 min) | Missing | Inbound lead event/webhook -> worker queue -> Twilio/LiveKit SIP voice agent -> qualify + log timeline; fallback WhatsApp/SMS | RE-L2D-1/4 + voice §13.9 |
| AI Qualification (budget/location/intent) | Partial | Chat/voice intake + `qualification.extract/update/score.explain`; save facts/provenance in `re_leads` | RE-L2D-0/1 |
| Live Inventory (match properties) | Partial | `inventory.search/property.match/shortlist.create` over `re_properties`; shortlist in chat/lead profile | RE-L2D-1/5 |
| WhatsApp AI Agent (24/7) | Missing | WhatsApp Business webhook + consent/opt-out check -> draft reply -> approval before external send -> audit | RE-L2D-1/4 |
| 90-Day Follow-up | Missing | Durable nurture scheduler by stage; drafts autonomous, sends approval-gated; stop on reply/opt-out/booked/closed | RE-L2D-4 |
| Lead Enrichment | Missing | Approved enrichment adapter -> provenance-tagged facts; no silent overwrite of verified data | RE-L2D-0/4 |
| Cold Outreach | Missing | Approved sourced list -> dedupe/consent/caps -> outreach workflow; approval-gated sends | RE-L2D-4 (after consent gates) |
| Lead Recycling | Missing | Stale/no-response/lost-cold query -> reactivation workflow -> draft nudge -> approval -> outcome tracking | RE-L2D-4 |
| Intelligent Automation (by buyer stage) | Partial | Stage/event rules select next action/cadence; safe auto, risky approval-gated | RE-L2D-1/4/5 |
| CRM Integration (existing CRM) | Missing | External CRM adapter (HubSpot/Salesforce/Zoho) with webhook/poll cursor + idempotent upsert + field mapping | RE-L2D-0/6 |
| Sales Dashboard (AI vs human) | Partial | Cohort metrics: AI-first/human-first/AI-assisted/human-only; response/conversion/show/close/revenue | RE-L2D-6 |

**Build order rule:** one vertical slice at a time; reuse existing action/approval/workflow/audit/job systems. No channel expansion before consent/approval/audit gates pass.

### 13.9 Voice/phone agent (real-person conversation) — tech plan

Goal: real-estate agent can call/receive calls and speak naturally, while Helm executes lead workflow steps safely.

| Layer | Recommended tech (simple/robust first) | Purpose |
|---|---|---|
| Telephony (PSTN/SIP) | Twilio Voice (default) or Telnyx/Vonage; SIP trunk; LiveKit SIP for bridging | Phone numbers, inbound/outbound calls, call control, transfer, recording, status webhooks |
| Real-time voice runtime | LiveKit Agents (+ LiveKit Cloud/self-host) as primary; Pipecat as fallback option | WebRTC/SIP media transport, streaming audio, session orchestration, barge-in, turn-taking |
| VAD / turn-taking | Silero VAD + LiveKit/Agents endpointing; interruption handling | Natural pauses, stop speaking when user speaks |
| STT (streaming) | Deepgram Nova (streaming, low latency) primary; Azure Speech fallback | Real-time transcription, partial/final results |
| LLM / agent brain | Existing Helm AI orchestration (`aiComplete`/agent tools) with low-latency model route; tool-calling for CRM/calendar/actions | Intent, qualification, next question, tool use; no autonomous risky side effects |
| TTS (streaming) | Cartesia or ElevenLabs streaming primary; Azure Neural TTS fallback | Natural voice, low first-byte latency; voice configured per brand with consent |
| Lead/workflow integration | Existing action/approval/workflow/audit systems + re_leads/re_deals/tasks/calendar | Lookup caller, create/update lead, book viewing, draft follow-up, log evidence |
| Human handoff | Live transfer to agent/broker number/queue; warm handoff context summary | Negotiation, upset caller, legal/complex cases, user request |
| Compliance/safety | AI disclosure at call start, recording notice/consent, DNC/opt-out, UAE telemarketing/legal review, allowed calling windows | Legal/safe outreach; consent evidence stored |
| Observability/evals | Call transcripts/recordings (policy-controlled), latency metrics (STT/LLM/TTS), outcome labels, QA evals | Tune quality; detect hallucination/missed intent/tool errors |

**Execution flow (voice):** inbound/outbound call -> identify/consent check -> STT stream -> Helm agent decides next step -> tool lookup/update (safe) -> TTS response -> approval-gated external commits (send/booking/contract) -> transcript+audit+activity -> handoff/summary.

**Guardrails:** disclose AI identity; no invented property/price/legal claims; confirm critical facts; no external commit without approval policy; record only with notice/consent; store transcript/audit; fail safe to human handoff.

### 13.10 Remaining technology suggestions (real estate, simple/robust)

| Area | Suggestion | Why |
|---|---|---|
| Messaging channels | WhatsApp Business Platform (official BSP) + Telegram Bot API + SMS fallback | Lead outreach channels; template/status/webhook support |
| Email/calendar hardening | Keep Composio; add provider webhooks, sync cursors, idempotent event processing | Reliable inbound/outbound state |
| Event/queue backbone | Redis + BullMQ (or SQS) for durable events/jobs; outbox pattern | Decouple webhooks/workflows; retries/idempotency |
| Notifications | In-app + Web Push + Windows toast (user-enabled) + email digest; notification preferences table | Attention system without spam |
| Identity/dedupe | Deterministic dedupe (phone/email normalized) + review queue for fuzzy merges | Prevent duplicate leads; safe merges |
| Documents/OCR | Keep PaddleOCR-VL; add S3-compatible object storage + signed URLs + virus scan | Safe document handling |
| Search/retrieval | Postgres full-text first; pgvector later only for memory/RAG | Simple first, scalable later |
| Analytics | Postgres materialized views + Metabase/Grafana (internal) | Source/SLA/conversion dashboards |
| Broker map (owner-only) | Mapbox GL JS/MapLibre + deck.gl (optional 3D) + SSE/WebSocket live events; geocoded properties/leads/viewings | Real-time god's-eye portfolio map on Broker dashboard; agent live-location only with explicit consent |
| Observability | OpenTelemetry + structured logs + metrics + alerting (Sentry/Grafana stack) | Production debugging/SLOs |
| Security | Secrets manager/KMS, RBAC, audit export, WAF/rate-limit, dependency scanning | Production readiness |
| Feature flags/config | DB/env-backed feature flags per tenant/workspace | Safe rollout of voice/channels/workflows |
| Broker map (owner-only) | Mapbox GL JS/MapLibre + deck.gl (optional 3D) + SSE/WebSocket live events; geocoded properties/leads/viewings | Real-time god's-eye portfolio map on Broker dashboard; agent live-location only with explicit consent |
| Live execution visual UI | CopilotKit Generative UI (chat-native stepper/diagram/cards) + Motion (motion.dev, Motion for React) + SSE/WebSocket trace stream | Real-time visual flow of command execution, behind-the-scenes actor/model/audit panel, animated pointer replay/click guidance |

### 13.11 Self-improvement execution (autonomous, governed)

**Adopted now (foundation):** Harness 2 (`apps/api/src/lib/harness2.ts`, `harness2-playbooks.ts`) Propose->Probe->Compose for procedure skills/playbooks. Practice runs read-only tools only; side effects simulated. Adopted improvement = draft version (validated + controlled-tested) requiring human approve + publish. Routes: `/v1/procedure-skills/:id/improve` (+ lessons), `/v1/workflow-runs/:id/improve`, `/v1/workflow-runs/:id/suggest-fix`. Procedure-skill lifecycle + success/failure stats; Safety Sentinel scan/install/enable gate (Step 17/18 implemented, sign-off on hold). No autonomous self-modifying production behavior.

**Execution to add (autonomous loop):** observe run/step/tool/approval-edit outcomes -> diagnose root cause -> propose candidate (skill/tool/prompt/memory/workflow/eval) -> probe in sandbox (read-only; side effects simulated) -> score before/after -> auto-apply draft/internal low-risk candidate OR create approval/publish request for risky/prod changes -> log evidence + monitor -> repeat.

| Improves | Autonomous | Human approval |
|---|---|---|
| Skills/procedure skills | propose/edit/practice/score/create draft, add eval case | approve/publish/rollback to prod |
| Tools/registry | detect schema/description failures, propose schema/examples/tests | prod contract/permission/side-effect policy change |
| Prompts/routing | sandbox A/B candidate + ranking | activate prod prompt/routing |
| Memory | extract verified facts, dedupe/conflict, decay stale, provenance/TTL | sensitive delete/export, broad policy change |
| Workflows/playbooks | suggest-fix draft from failed run, simulate | publish/version activation |
| Evals/guardrails | auto-create regression case from incident | change approval/safety policy |

**New tools to implement:** `improvement_observe_runs`, `improvement_diagnose`, `improvement_propose`, `improvement_probe`, `improvement_score`, `improvement_apply_draft`, `improvement_publish_request`, `improvement_rollback`, `memory_extract`, `memory_dedupe_conflict`, `memory_upsert_candidate`, `memory_forget`, `eval_case_create`, `eval_run`.

**Boundaries:** no external side effect; no prod publish/permission/policy/destructive action without approval; evidence (run IDs, diff, probe score, actor=`system:self-improve`, timestamp); kill switch + rate limit; memory has provenance/TTL/owner scope/no secrets.

### 13.12 Settings, reset, and retention (planned)

- **Settings center (workspace):** show current settings clearly (profile/identity, workspace role, AI behavior/safety, notifications, browser/computer session defaults, memory/retention, connected apps, data controls).
- **Manual reset:** "Reset app to fresh state" action with preview + confirmation + audit record. User chooses scope: session-only / workspace UI / full local workspace reset.
- **7-day performance reset (optional):** scheduled maintenance reset for heavy session/cache/transient execution state to keep app fast; **off by default**, user-controlled, with preview and last-run status.
- **Carry forward (must keep):** governed long-term memory (approved profile/workspace memory), user-selected important history/summaries, audit/compliance records, account/auth/connection settings as chosen by policy.
- **Do not blindly delete:** active leads/deals/tasks/approvals, in-flight runs, audit evidence, or unresolved approvals. Destructive reset requires explicit confirmation.
- **UI rule:** simple cards/toggles, clear "what will be reset / what will be kept" preview; additive isolated settings screen; visual rollback rule applies.

### 13.12 Chat browser/computer session UX (planned)

- **Chat controls:** add a single Browser/Computer toggle button in chat (clear active mode state) instead of ambiguous separate controls; keep start/stop actions explicit.
- **Persistent session history:** add session history panel/section for chat sessions (including browser/computer sessions): list past sessions, status, timestamps, last thread/context, reopen/resume where possible, retain messages/run context per workspace/user.
- **Data/behavior:** persist session metadata + history links in DB (owner-scoped), restore on reload/login, keep audit IDs; do not lose running/completed session context after navigation.
- **UI rule:** additive, isolated component; no disturbance to existing chat layout; visual rollback rule applies.

### 13.12 Live execution visual (CopilotKit + Motion) — plan

**Goal:** when user gives an order/command, show real-time visual execution in chat: what Helm/agent/models/Hachi do, and a generative flow diagram that updates live.

| Layer | Tech | Purpose |
|---|---|---|
| Generative workflow UI | CopilotKit (React) Generative UI / agentic UI components | Chat-native live stepper/diagram/cards: plan -> running -> waiting approval -> done/failed; per-step evidence |
| Real-time event stream | SSE (existing pattern) or WebSocket + Redis pubsub | Push run/step/tool/model/approval/audit events to UI |
| Animated pointer/guidance | Motion (motion.dev, Motion for React) | Pointer moves/clicks/taps over UI targets during guided replay/demo; ripple/highlight on action |
| State model | Run timeline store (Zustand/React state) fed by event stream | Deterministic render from verified events only |
| Audit source | existing `agent_runs/tool_runs/workflow_runs/action_audits/activity` + trace events | Evidence-backed "done", replay |

**Behavior**
- Command received -> CopilotKit renders Execution Plan card.
- Each event updates node state live (queued/running/approval/done/failed/skipped).
- Motion pointer animates the target control (e.g., Approve/Run/Open Lead) for guided mode or replay; real side effects still require actual user approval/click unless explicitly automated by policy.
- Tabs: Flow, Timeline, Tool calls, Model calls, Safety (Hachi), Approvals, Audit, Self-improvement.

**Attractive animation ideas (safe, optional):** step-node pulse while running; edge flow particles for active path; approval gate lock/unlock animation; success check draw + subtle confetti (small, once); error shake/red glow; map pin drop for new high-priority lead (Broker map); "thinking" skeleton only while waiting (no fake progress); reduce-motion mode (`prefers-reduced-motion`) to disable pointer/confetti/particles.

**Safety:** visualization is read-only. Pointer animation must not silently trigger destructive/external actions. "Done" only on verified backend event.

**UI visual rule / rollback (mandatory):** highest attractiveness, simple non-messy cards/flow. Before any visual change record baseline; implement isolated smallest change; after change report affected files + what user sees and request review. If not good, revert immediately to last approved visual state (no silent visual drift, no unrelated refactors). Respect `prefers-reduced-motion`.

### 13.13 Complete product scope beyond lead-to-deal (planned 2026-12-22)

Lead-to-deal (RE-L2D-0..6, A1–A14, B1–B15) is built and verified (M4–M33, user review pending). The complete product scope is in `Docs/real estate/realestate_planning.md` (merged with `New_planning_additions.md`, status per module/workflow) and executed by `Docs/real estate/workflows_plan.md` (N1–N36 with steps, data, tests).

| Stage | Builds | Planning phase |
|---|---|---|
| RE-E2E-0 | Workflow catalog page (all A/B/N, Run now / with assistant / Save as playbook) | all |
| RE-E2E-1 | N10 offers, N11 negotiation, N31 distribution, N33 viewing feedback | Phase 1 finish |
| RE-E2E-2 | Property operations N1–N8 | Phase 2 |
| RE-E2E-3 | Sale transaction N12–N17 (reservation, Form F, KYC/AML, NOC, trustee, payments, handover) | Phase 2 |
| RE-E2E-4 | Commission N24 + rentals N34–N36 (tenancy, Ejari, renewal, maintenance) | Phase 2 |
| RE-E2E-5 | Brokerage N9, N23, N25, N26, N27, N32 | Phase 3 |
| RE-E2E-6 | Marketing & retention N18–N22, N28–N30 | Phase 3 |
| RE-E2E-7 | End-to-end proof: one sale + one rental, enquiry to after-sale | all |

Government steps (Dubai REST, Trakheesi, Ejari, DLD transfer, goAML) stay manual: Helm prepares, tracks and records the number; it never claims they were submitted.

