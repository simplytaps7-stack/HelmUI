# Volunteer Agent — Technical Replacement Plan (Current Repo)

**Scope:** replace real-estate domain with Volunteer Agent. Reuse existing Helm backend/platform; do not rebuild platform foundations.

## 1. What we keep (existing backend/platform)
- **Auth/sessions/identity:** DB sessions, Google OAuth/dev-session, CSRF, rate limit, `/v1/me`, workspace settings.
- **Chat/AI:** threads/messages, chat runs SSE, tool-calling, OpenAI-compatible provider, AI timeout/retry/fallback, token caps/usage ledger.
- **Governance:** actions/approvals (hash/expiry/idempotency/audit/outcomes), activity entries, notifications, untrusted-content wrapping, SSRF net-guard.
- **Execution:** jobs/worker, workflow/playbook engine + recordings/graph/schedules, agent runtime, Harness2/procedure skills/Safety Sentinel foundations.
- **Capabilities:** tasks/goals/ideas, calendar, files/OCR hooks, search, mail/calendar connections (Composio), browser worker, desktop/KDE, Telegram/WhatsApp/Twilio/webhook adapters, web push, LiveKit/STT/TTS hooks, CRM adapters.
- **Infra:** pnpm monorepo, Docker compose (postgres/api/web/browser-worker/optional OCR), Drizzle migrations.

## 2. Real-estate surface to remove/replace
### Frontend
- Delete/replace: `apps/web/src/real-estate/*` (Landing, Workspace, GodsEyeMap, LiveAgentPanel, Feedback*, workflowCatalog, RE css).
- Rewire: `apps/web/src/App.tsx` (currently renders RealEstateLanding/Workspace only).
- Replace RE strings/types/store fields in shared UI: `store.tsx`, `api.ts`, `Screens.tsx`, `Chat.tsx`, `AgentScreens.tsx` etc. (only RE-specific parts; keep shared platform UI).

### API
- Remove routes: `apps/api/src/routes/re-deals.ts`, `re-leads.ts`, `re-ops.ts`, `re-properties.ts`, `re-team.ts`, `re-webhooks.ts`.
- Remove mounts in `apps/api/src/app.ts`: `/v1/re/*` and RE-only settings wiring.
- Remove/replace libs: `apps/api/src/lib/re-areas.ts`, `re-crm-sync.ts`, `re-lead-commands.ts`, `re-lead-tools.ts`, `re-lead-workflows.ts`, `re-live.ts`, `re-map.ts`, `re-ops.ts`.
- Remove RE references in agent/chat/approval/executor/worker code (lead tools, lead commands, RE workflow catalog, RE settings keys).

### Data/schema
- RE migrations exist (`0024_re_leads`, `0026_re_workspace_role`, `0027_re_properties_deals_team`, `0028_re_lead_model_v2`, `0031_re_lead_cadence`, `0032_re_lead_telegram`, `0033_re_team_access`, `0036_re_records`). **Do not rewrite old migrations.** Add forward migration(s) for volunteer tables and stop using RE tables/columns in code.
- Replace RE-specific preference fields usage (`workspaceRole` agent/broker semantics, `leadAutomationPaused`, `leadSettings`) with volunteer workspace/org context (additive column/JSON or new table).

### Docs
- Remove `Docs/real estate/*` (done) and replace RE snapshots/sections in `Docs/status.md`, `Docs/implement.md` status blocks, `Docs/future_plan.md`, `Docs/app.md` where they describe RE as active product; keep rules/gates unchanged.

## 3. Volunteer domain model (additive migration)
| Entity | Purpose |
|---|---|
| `vol_organizations` | org profile, type, locations, contacts, policies, verification status |
| `vol_org_members` | user<->org membership/role (coordinator/admin/team leader/viewer) |
| `vol_volunteers` | volunteer profile, skills, availability, consent, contact prefs |
| `vol_projects` | project draft/published/active/completed, objective, location/date, targets |
| `vol_project_tasks` | task/role, required count, status, owner, evidence refs |
| `vol_registrations` | volunteer project application/interest/availability/skills snapshot |
| `vol_assignments` | accepted role assignment, status, check-in/out |
| `vol_schedules` | shifts/dates/reminders/calendar link |
| `vol_resources` | needed/promised/received, owner, donor/partner notes |
| `vol_messages` | draft/sent/failed message log, channel, audience, approval/action refs |
| `vol_attendance` | check-in/participation/hours |
| `vol_evidence` | photos/docs/checklists/confirmations, submitted_by, verified_by |
| `vol_reports` | project impact report (planned/reported/verified metrics) |
| `vol_workflow_runs` (or reuse existing workflow_runs) | agent execution timeline |

All rows org-scoped + permission-checked. Volunteers control shared personal info (consent flags). Evidence/verification/audit append-only where practical.

## 4. Volunteer API (new, owner/org scoped)
- `/v1/vol/orgs` (onboarding/profile/verification state)
- `/v1/vol/members`
- `/v1/vol/volunteers`
- `/v1/vol/projects` (+ plan/publish/close)
- `/v1/vol/tasks`
- `/v1/vol/registrations`
- `/v1/vol/assignments`
- `/v1/vol/schedules`
- `/v1/vol/resources`
- `/v1/vol/messages` (draft/approve/send/log)
- `/v1/vol/attendance`
- `/v1/vol/evidence`
- `/v1/vol/reports`
- `/v1/vol/dashboard` (active projects, available volunteers, pending tasks, attention items, verified completed)

All mutating routes: auth + org membership + Zod + idempotency where external side effects/dup-risk.

## 5. Agent skills/workflows (one agent, existing engine)
- Skills: org onboarding, project planning, volunteer management/matching, recruitment, scheduling, resource mgmt, communication, field coordination, verification, reporting.
- Coordinator chat commands map to tools/workflows: create project, find volunteers, who not confirmed, assign roles, draft message, blocked tasks, generate report.
- Execution timeline: reuse workflow/chat run events + action cards.
- External sends (WhatsApp/Telegram/email/SMS): draft -> consent/audience check -> approval action -> idempotent send -> log outcome.
- No autonomous money spend, public fundraising claim, sensitive-beneficiary decision, or safety incident handling.

## 6. Frontend replacement
- New `apps/web/src/volunteer/` (or equivalent): `Landing`, `Workspace`, `OrgDashboard`, `Projects`, `Volunteers`, `RegistrationsAssignments`, `Schedule`, `Resources`, `Comms`, `FieldOps`, `Reports`, `AgentChatTimeline`, styles.
- Role/mode: organisation coordinator/staff vs volunteer (simple, permission-backed).
- Keep shared shell primitives where useful (chat, cards, files, settings, auth) but remove RE branding/data.

## 7. Execution order (after docs approved)
1. **V-0 Doc alignment** (this plan) + remove RE docs.
2. **V-1 Data model** migration + schema + types.
3. **V-2 Org/project/volunteer CRUD APIs** + dashboard summary.
4. **V-3 Chat project planning workflow** (draft plan/tasks/resources; approval before publish).
5. **V-4 Registration/matching/assignment** + acceptance.
6. **V-5 Messaging/reminders** via existing channels (approval+consent+idempotency).
7. **V-6 Attendance/evidence/verification/reporting**.
8. **V-7 Frontend full replacement** (org + volunteer + agent workspace).
9. **V-8 Cleanup**: remove dead RE code/strings, regression smoke, evidence.

## 8. Verification (per slice)
- Static: `pnpm --filter @helm/web typecheck`, `pnpm --filter @helm/api typecheck`, `pnpm --filter @helm/api build`.
- Smoke: `payload_api/volunteer/test_*.py` (org/project/registration/assignment/message/verification/report) + regressions (auth/chat/actions/tasks/calendar/files).
- Manual/UI: org dashboard, volunteer flow, approval timeline, consent-blocked send, no-duplicate resend.
- Evidence in `Docs/test.md`/`Docs/book-api.md`; sign-off in `Docs/approve.md` only from real user.

## 9. Risks / constraints
- Existing DB may already have RE migrations applied: use forward additive migration; do not edit applied migrations.
- Shared `user_preferences` currently RE-shaped; migrate compatibly.
- Messaging integrations need real credentials for live E2E; tests must prove approval/consent/idempotency locally.
- Sensitive domains (children, beneficiaries, emergencies, money): enforce human escalation/approval in product and tool policy.
