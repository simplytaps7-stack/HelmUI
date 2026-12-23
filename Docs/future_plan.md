# HelmUI Future Plan — Volunteer Agent (Readiness / Safety / Governance)

**Updated:** 2026-12-23  
**Scope:** Platform readiness + Volunteer Agent replacement roadmap. Planning doc only.
**Goal:** reuse existing Helm platform (simple/robust) and replace real-estate domain with Volunteer Agent end-to-end.

## 1. Platform readiness (estimate, unchanged core)
- Backend platform/shared foundations: ~78% (auth/sessions, CSRF/rate limit, chat SSE+tools, actions/approvals/audit, worker/jobs, files/calendar/mail/connections, browser/desktop, AI caps/safety basics).
- Workflow/agent substrate: ~72% (playbooks/runs/recording/graph, agent runtime, Harness2/Safety Sentinel foundations).
- Volunteer domain: 0% implemented (RE code still present in branch; replacement planned).
- Overall Volunteer Agent goal: ~10% (platform + plan).

## 2. Keep/reuse
Auth/DB/CSRF/rate-limit, chat+SSE+tool-calling, OpenAI-compatible AI path with timeout/retry/fallback/caps, actions/approvals/audit/idempotency, activity/notifications, tasks/calendar/files/search, workflow engine/worker/jobs, browser/desktop, Composio mail/calendar, Telegram/WhatsApp/Twilio/webhook adapters, web push, LiveKit/STT/TTS hooks.

## 3. Replace (real-estate -> volunteer)
- Remove/replace `apps/web/src/real-estate/*` and RE wiring in `apps/web/src/App.tsx`.
- Remove/replace `/v1/re/*` routes/libs (`re-leads/properties/deals/team/ops/webhooks`, `re-*` libs/tools/workflows).
- Add volunteer schema/routes/UI/workflows (see `Docs/volunteer/implementation_plan.md`).
- Migrate RE-shaped preference fields to volunteer workspace context (additive, compatible).

## 4. Volunteer execution slices
- V-0 Docs alignment (done)
- V-1 Data model (orgs/members/volunteers/projects/tasks/registrations/assignments/schedules/resources/messages/attendance/evidence/reports)
- V-2 Org/project/volunteer CRUD + dashboard summary
- V-3 Chat project planning + coordinator approval before publish/external commitment
- V-4 Registration/matching/assignment (acceptance + sensitive-role approval)
- V-5 Messaging/reminders (approval + consent + idempotency; existing channels)
- V-6 Attendance/evidence/verification/reporting (planned/reported/verified separated)
- V-7 Frontend full replacement (org dashboard + volunteer experience + agent workspace)
- V-8 RE cleanup + regression evidence

## 5. Safety/governance (must hold)
- Org controls decisions; agent coordinates.
- Approval before external sends/publish/donation requests/sensitive assignments; explicit human auth for money.
- No auto messages without consent; no duplicate sends/assignments.
- Verified outcomes distinct from reported; evidence-backed impact only.
- No autonomous vulnerable-beneficiary/child-safety/misconduct/emergency handling; escalate to responsible human.
- Org data isolated by membership/RBAC.

## 6. Production gaps (still)
RBAC/ABAC (org-aware), secrets/KMS, observability/metrics/traces/alerts, CI/CD/IaC, backups/DR, load/security tests, dependency scanning, audit export/SIEM, retention/purge policy.
