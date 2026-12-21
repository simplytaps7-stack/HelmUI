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

## 13) Tax Notice Workspace — implementation plan (replaces RE lead-to-deal track)

**Lens:** Tax consultant / CA firm. Source of truth: `Docs/Tax_notice/tax_notice_response_reply.md` (WU-01..WU-16) and `Docs/Tax_notice/tax_notice_planning.md`.

### 13.1 Current state (implemented in code)
| Item | Status | Evidence |
|---|---|---|
| Tax landing + workspace UI prototype | Implemented (local) | `apps/web/src/tax/Landing.tsx`, `Workspace.tsx`, `tax-landing.css`, `tax-workspace.css` |
| Notice model + seed cases | Implemented (localStorage) | `apps/web/src/tax/seed.ts`, `notice.ts` (Section 142(1)/143(1)(a)/GST 73/16 samples) |
| Rule-pack draft/check/rebuild + CA review states | Implemented (local) | `apps/web/src/tax/rules.ts` (packFor/checkDraft/draftUntilValid), workspace actions approve/request revision |
| Google-login e2e harness | Present | `apps/web/e2e/google-login/*` |
| Backend tax notice APIs/persistence | Missing | no `/v1/tax/*` routes/migrations found |
| Document extraction/reconciliation/legal verification integrations | Partial/Missing | generic file pipeline exists; notice-specific extraction/reconciliation/legal-source verification not wired |

### 13.2 Gaps for end-to-end notice-to-submission
- Persisted notice/case model (not localStorage): notice, issues, evidence, reconciliation, legal notes, drafts/attempts, approvals, submissions, timeline/audit.
- WU-01..WU-03 intake: upload/read notice, extract DIN/taxpayer/section/period/deadlines/questions, verify identity/authenticity, classify, decompose issues.
- WU-04..WU-06 evidence: per-issue doc requirements, retrieve/match existing client docs, missing-doc requests, verification states (verified/extracted-not-verified/incomplete/conflicting/missing/N-A).
- WU-07..WU-08 investigation/reconciliation: issue findings (position/records/support/contradiction/difference/missing/CA questions) and structured reconciliations (ITR/AIS/26AS/books/bank/GST).
- WU-09 legal research: verified Act/rule/circular/case citations; unverified citations blocked from verified status.
- WU-10..WU-13 drafting/validation: CA response strategy, point-wise draft from verified facts only, annexure index/linking, full validation (coverage/factual/evidence/legal/submission).
- WU-14..WU-16 approval/submission/follow-up: CA approve/reject/revise/request docs/change strategy; material edit invalidates approval; submission package + acknowledgement capture; subsequent notice/hearing/order tracking.

### 13.3 Workflow execution rules (non-negotiable)
- No factual-gap assumptions. Unsupported claim => remove or request evidence.
- Missing/unreadable doc, wrong client, uncertain deadline, mismatch, conflicting evidence, unverified citation => pause/escalate per rule (see WU plan §4).
- Every cited annexure exists and is traceable to source.
- CA approval required before submission; material change after approval requires fresh approval.
- Submission unconfirmed => do not mark submitted. Every step carries evidence (IDs/timestamps/actor/source refs).

### 13.4 Implementation phases (execute in order)

| Phase | Work units | Outcome | Evidence gate |
|---|---|---|---|
| TN-0 | Data model + API skeleton | Persisted notice/case/issues/evidence/recon/legal/draft/approval/submission/timeline (owner-scoped) | migration + CRUD smoke + owner-scope negative |
| TN-1 | WU-01..WU-03 Intake | Register/upload notice, AI extraction, verify/classify, issue decomposition | realistic 142(1) intake smoke with extracted fields + human-checkpoint state |
| TN-2 | WU-04..WU-06 Evidence | Required-doc matrix, retrieval/match, verification states, missing-doc flow | evidence register + missing/conflict cases recorded |
| TN-3 | WU-07..WU-09 Investigate/Reconcile/Legal | Issue findings + reconciliation worksheets + verified legal notes | reconciliation math + citation-verification gate tests |
| TN-4 | WU-10..WU-13 Draft/Validate | Strategy, point-wise draft, annexures, validation/rebuild loop | full draft passes rule checks; missing evidence blocks/flags correctly |
| TN-5 | WU-14..WU-15 Approve/Submit | CA review gate, final pack, portal submission record/acknowledgement | approval invalidation on edit + submission evidence stored |
| TN-6 | WU-16 Follow-up/Reuse | Subsequent proceedings + reuse for GST/other IT notice types | second notice category runs same lifecycle |

**Recommendation:** deliver TN-0..TN-4 first as one complete working Section 142(1) journey (WU-01..WU-13), then TN-5, then TN-6.

## 14) Legacy real-estate track (archived)
Real-estate lead-to-deal planning/assets remain in git history and `Docs/Tax_notice/deck/ARCHIVED_RE_DECK.md` is marked archived. Reactivate only by explicit user instruction.
