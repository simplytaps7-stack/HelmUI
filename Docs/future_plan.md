# HelmUI Future Plan â€” Job Acquisition Agent (Readiness / Safety / Governance)

**Updated:** 2026-12-24  
**Scope:** Platform readiness + Job Acquisition Agent replacement roadmap. Planning document only (no code changes).  
**Goal:** Reuse existing Helm platform (simple/robust) and add the Job Acquisition Agent domain end-to-end.

## 1. Platform readiness (estimate, unchanged core)
- Backend platform/shared foundations: ~78% (auth/sessions, CSRF/rate limit, chat SSE+tools, actions/approvals/audit, worker/jobs, files/calendar/mail/connections, browser/desktop, AI caps/safety basics).
- Workflow/agent substrate: ~72% (playbooks/runs/recording/graph, agent runtime, Harness2/Safety Sentinel foundations).
- Job Acquisition Agent domain: 0% implemented (shared agent backend present; `jobs.ts` route stub exists; domain slices planned).
- Overall Job Acquisition Agent goal: ~10% (platform + plan).

## 2. Keep/reuse
Auth/DB/CSRF/rate-limit, chat+SSE+tool-calling, OpenAI-compatible AI path with timeout/retry/fallback/caps, actions/approvals/audit/idempotency, activity/notifications, tasks/calendar/files/search, workflow engine/worker/jobs, browser/desktop, Composio mail/calendar, Telegram/WhatsApp/Twilio/webhook adapters, web push, LiveKit/STT/TTS hooks.

## 3. Add (Job Acquisition Agent domain)
- Recruitment-mission schema (`js_candidate_profiles`, `js_candidate_evidence`, `js_recruitment_mandates`, `js_job_sources`, `js_opportunities`, `js_employer_verifications`, `js_hr_contacts`, `js_hr_conversations`, `js_qualification_assessments`, `js_opportunity_pursuits`, `js_application_packages`, `js_applications`, `js_interviews`, `js_calendar_events`, `js_followup_tasks`, `js_offers`, `js_recruitment_events`) â€” additive migration.
- Discovery API: board scan, free sources, company watchlists, URL guards, Greenhouse/Lever/Ashby/LinkedIn/Indeed/Wellfound adapters (permitted APIs only).
- Profile ingestion: CV/resume parsing, certificates, portfolio, GitHub/LinkedIn, employment history → candidate knowledge graph.
- Ranking/qualification scoring: deterministic rubric + LLM calibration, hard seniority/field caps, proof text, preference nudges, HR eligibility confirmation.
- Quality gate: boilerplate signatures, red flags, senior flags, hot-opportunity threshold.
- Document generation: tailored CV/cover letter, application answers, PDF rendering, versioned assets, document vault.
- Apply tracking + feedback loop: application lifecycle, outcomes, feedback → re-rank.
- Agent orchestration: hybrid recruitment-mission cycle, approval-gated sends, activity feed.
- MCP server: `score_job_fit`, `evaluate_lead_quality`, `extract_lead_intel` adapted to job search.
- Evals harness: adversarial cases for recruitment-agent cycle.

## 4. Job Acquisition execution slices (WU-01 to WU-15, mapped to JB-1..JB-14)
- JB-1 Candidate Intelligence (WU-01)
- JB-2 Recruitment Mandate (WU-02)
- JB-3 Multi-source Job Intelligence (WU-03)
- JB-4 Employer Verification (WU-04)
- JB-5 HR and Department Intelligence (WU-05)
- JB-6 Candidate Qualification (WU-06)
- JB-7 Opportunity Lock and Pursuit (WU-07)
- JB-8 Application Preparation and Submission (WU-08)
- JB-9 Autonomous HR Communication (WU-09)
- JB-10 Interview Scheduling (WU-10)
- JB-11 Interview Preparation (WU-11)
- JB-12 Interview Lifecycle (WU-12)
- JB-13 Offer Management (WU-13)
- JB-14 Recruitment Monitoring (WU-14)
- JB-15 Career Intelligence (WU-15) â€” future
- JF-1..JF-10 React frontend replacement

## 5. Safety/governance (must hold)
- User holds final judgment; AI drafts, user decides every application/offer.
- Approval before any external submission/outreach.
- Offer acceptance/rejection/signing is a candidate decision only â€” Helm never does it.
- Employer confirmation is a separate verification status; Helm never claims employer reservation unless HR confirmed.
- Three independent states tracked: opportunity_status / qualification_status / pursuit_status.
- Owner-scoped data; no cross-user leakage.
- No auto-apply spam; no automated portal submission at MVP.
- Scraping ToS compliance: official APIs where available, respect robots.txt, rate-limit discovery.
- AI identity disclosure in all employer communications; candidate authorization disclosed.

## 6. Production gaps (still)
RBAC/ABAC, secrets/KMS, observability/metrics/traces/alerts, CI/CD/IaC, backups/DR, load/security tests, dependency scanning, audit export/SIEM, retention/purge policy, eval framework for agent cycles, persistent job store (in-memory today).
