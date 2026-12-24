# HelmUI Future Plan â€” Job Search Agent (Readiness / Safety / Governance)

**Updated:** 2026-12-24  
**Scope:** Platform readiness + Job Search Agent replacement roadmap. Planning document only (no code changes).  
**Goal:** Reuse existing Helm platform (simple/robust) and add the Job Search Agent domain end-to-end.

## 1. Platform readiness (estimate, unchanged core)
- Backend platform/shared foundations: ~78% (auth/sessions, CSRF/rate limit, chat SSE+tools, actions/approvals/audit, worker/jobs, files/calendar/mail/connections, browser/desktop, AI caps/safety basics).
- Workflow/agent substrate: ~72% (playbooks/runs/recording/graph, agent runtime, Harness2/Safety Sentinel foundations).
- Job Search Agent domain: 0% implemented (shared agent backend present; `jobs.ts` route stub exists; domain slices planned).
- Overall Job Search Agent goal: ~10% (platform + plan).

## 2. Keep/reuse
Auth/DB/CSRF/rate-limit, chat+SSE+tool-calling, OpenAI-compatible AI path with timeout/retry/fallback/caps, actions/approvals/audit/idempotency, activity/notifications, tasks/calendar/files/search, workflow engine/worker/jobs, browser/desktop, Composio mail/calendar, Telegram/WhatsApp/Twilio/webhook adapters, web push, LiveKit/STT/TTS hooks.

## 3. Add (Job Search Agent domain)
- Opportunity/application schema (`opportunities`, `applications`, `candidate_profiles`, `discovery_runs`) â€” additive migration.
- Discovery API: board scan, free sources, company watchlists, URL guards.
- Profile ingestion: resume/GitHub/LinkedIn/documents parsing + normalization.
- Ranking/scoring: deterministic rubric + LLM calibration, hard seniority/field caps, proof text, preference nudges.
- Quality gate: boilerplate signatures, red flags, senior flags, HOT_LEAD_THRESHOLD.
- Document generation: tailored resume/cover letter, contact lookup, PDF rendering, versioned assets.
- Apply tracking + feedback loop: application lifecycle, outcomes, feedback → re-rank.
- Agent orchestration: hybrid mode, approval-gated sends, activity feed.
- MCP server: `score_job_fit`, `evaluate_lead_quality`, `extract_lead_intel`.

## 4. Job Search execution slices
- J-B1 Data model + discovery API
- J-B2 Profile ingestion
- J-B3 Ranking/scoring
- J-B4 Quality gate
- J-B5 Document generation + contacts
- J-B6 Apply tracking + feedback
- J-B7 Agent orchestration
- J-B8 MCP server
- J-F1..J-F6 React frontend replacement (workspace shell/dashboard, discovery inbox, profile, scoring view, document/apply, tracking/feedback)

## 5. Safety/governance (must hold)
- User holds final judgment; AI drafts, user decides every application/send.
- Approval before any external submission/outreach.
- Owner-scoped data; no cross-user leakage.
- No auto-apply spam; no automated portal submission at MVP.
- Scraping ToS compliance: official APIs where available, respect robots.txt, rate-limit discovery.

## 6. Production gaps (still)
RBAC/ABAC, secrets/KMS, observability/metrics/traces/alerts, CI/CD/IaC, backups/DR, load/security tests, dependency scanning, audit export/SIEM, retention/purge policy, eval framework for agent cycles.
