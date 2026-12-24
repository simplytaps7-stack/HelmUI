# Full AI Agent Backend Implementation Plan — Education Branch (Education domain only, no real estate)

**Branch:** `Domain-Plan-01-Education-Student-Workspace`  
**Source reference:** `Domain-Plan-08-Lawer-AI-Agent-Workspace` (full AI agent backend reference, real-estate domain)  
**Target domain:** Education — students, teachers, classes, assignments, enrollments (NO real estate)  
**Status:** IN PROGRESS. Slice 1 authorized by the user on 2026-12-24 (see section 0)  
**Gate rule:** Follow `Docs/implement.md` — no code/schema/migrations/routes/tests before this plan doc is aligned to the current approved step. `Plan_Backend.md` is read-only (never change).

---

## 0. Approved slice 1 (2026-12-24): what is being built and where it differs from the first plan

The user asked for the full Domain-Plan-08 backend tech on this branch, backend only, no UI. Sections 1-10 below are the original plan; where they differ, this section wins.

**In slice 1**

| Part | Files |
|---|---|
| Shared engine backport (verbatim or adapted) | `lib/{ai,executors,harness2-playbooks,playbook-schedule,workflow-runs,data-retention,worker}.ts`, `routes/{workflow-runs,browser-sessions,computer-sessions,chat,chat-v1,health,notifications}.ts`, `config/env.ts`, `index.ts` + `main.ts` |
| Foundation | `lib/{observability,push,self-improve}.ts`, `routes/{feedback,workspace-settings}.ts` |
| Education core | `lib/edu-core.ts` (access, settings, schedule), `routes/edu-classes.ts` (classes, sessions, enrollments, assignments, submissions, attendance), `routes/edu-students.ts` (roster, staff, records, student's own view), `routes/edu-ops.ts` (settings, brief, attention, analytics) |
| Education agent | `lib/edu-student-tools.ts` (registry tools), `lib/edu-workflows.ts` (S1-S10, T1-T10 playbooks), `lib/edu-ops.ts` (attention engine, reminders, analytics), `lib/edu-chat-commands.ts` |
| Migrations | `0027_edu_core.sql`, `0028_edu_settings_push.sql`, `0029_feedback.sql` (these three replace the planned 0027-0038; same content, fewer files) |
| Tests | `payload_api/edu_students/test_edu_*.py`, `payload_api/feedback/test_feedback.py` |

**Decisions**
- Real estate: `routes/re-leads.ts`, its mount, schema entry and test are removed. The applied migration `0024_re_leads.sql` stays and the `re_leads` table is NOT dropped: removing an applied migration breaks the journal and dropping the table would destroy data.
- Approval policy follows `Docs/educaton/improvement_execution_plan.md` section 7, not the reference branch. The reference sends messages autonomously; here every external message is an `email.send` action that waits for a person. Publishing an assignment and releasing feedback or scores from an agent or workflow need an approved step in the same run.
- Access: owner-scoped by `user_id`; teacher endpoints need `users.role = teacher` (403); cross-user is 404; co-teachers are matched by verified email; students see only their own work, matched by verified email.
- AI drafts fall back to a template when no model key is set, and say so (`source: "template"`).

**Result (2026-12-24):** slice 1 is implemented and passes its automated tests (`Docs/test.md` EDB-01 to EDB-07).

**Slice 2 (2026-12-24, user authorized: "complete all")**

| Part | Files |
|---|---|
| Channels: WhatsApp, Telegram, SMS, calls, voice notes, inbound replies | `lib/edu-channels.ts`, `routes/edu-webhooks.ts`, migration `0030_edu_channels.sql` |
| School system sync | `lib/edu-crm-sync.ts` |
| Live class and AI voice assistant | `lib/edu-live.ts`, `live-agent.ts` |
| Campus map and areas (areas are entered by the teacher, so one file) | `lib/edu-campus-map.ts` |
| React workspaces on live data | `apps/web/src/education/*` |

- Every channel uses one new approval action, `message.send`. Unlike the reference branch, nothing is sent or answered automatically: an incoming message only produces a reply draft.
- Result: built and tested, see `Docs/test.md` EDB-09 to EDB-14. Not tested with live provider accounts (EDB-08, EDB-15).
- `me.ts` and `shell.ts` need no change: the reference edits there are real-estate role settings.

---

## 1. Branch-wide status check — every Domain-Plan branch

| Branch | observability | push | self-improve | re-lead-tools | re-lead-workflows | re-ops | feedback | re-leads | re-deals | re-properties | re-team | re-webhooks | workspace-settings | Status |
|--------|--------------|------|-------------|--------------|------------------|--------|----------|----------|----------|--------------|---------|------------|-------------------|--------|
| Domain-Plan-01-Education | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ (re-leads.ts only, real-estate) | ❌ | ❌ | ❌ | ❌ | ❌ | NOT IMPLEMENTED — has real-estate re-leads.ts that must be removed/replaced |
| Domain-Plan-02-Small-Business | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | PARTIAL — push only |
| Domain-Plan-03-Taxation-Auditing | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | PARTIAL — missing re-ops, feedback |
| Domain-Plan-04-Real-Estate | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | IMPLEMENTED |
| Domain-Plan-05-Older_AI_Adoption | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | IMPLEMENTED |
| Domain-Plan-06-AI_Community_Volunteer | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | IMPLEMENTED |
| Domain-Plan-07-AI_Job_search_Apply | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | IMPLEMENTED |
| Domain-Plan-08-Lawer-AI-Agent | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | IMPLEMENTED (reference) |

**Education branch (Domain-Plan-01) has 0 AI agent backend libs implemented.** It has `re-leads.ts` (real-estate) which must be removed — education domain only.

---

## 2. Current state — Education branch (has base AI infra)

The education branch already implements the core AI agent backend foundation (Steps 0–20 signed off):

- **Lib:** `agent-runtime.ts`, `executors.ts`, `harness2.ts`, `playbook-schedule.ts`, `workflow-runs.ts`, `worker.ts`, `ai.ts`, `data-retention.ts`, `approval-policy.ts`, `auto-record.ts`, `browser-worker.ts`, `business-document-classifier.ts`, `connectors.ts`, `document-*`, `execution-router.ts`, `file-storage.ts`, `ideas.ts`, `jobs.ts`, `kde-control.ts`, `net-guard.ts`, `ocr-*`, `playbook-cache.ts`, `procedure-skills.ts`, `provenance.ts`, `skill-management.ts`, `skills.ts`, `sync-jobs.ts`, `untrusted.ts`
- **Routes:** `agent.ts`, `agent-tools.ts`, `auth.ts`, `chat.ts`, `chat-v1.ts`, `execution.ts`, `playbooks.ts`, `workflow-runs.ts`, `connections.ts`, `mail.ts`, `calendar.ts`, `files.ts`, `tasks.ts`, `goals.ts`, `ideas.ts`, `notifications.ts`, `search.ts`, `threads.ts`, `browser-sessions.ts`, `computer-sessions.ts`, `computer.ts`, `shell.ts`, `me.ts`, `health.ts`, `re-leads.ts` (real-estate — **to be removed**)
- **DB migrations:** `0000`–`0026_user_role.sql` (incl. `0024_re_leads.sql`, `0025_dev_ai_usage.sql`)
- **Tests:** `payload_api/step*/test_step*.py`, `payload_api/workflow_step*/test_workflow_step*.py`, etc.

---

## 3. Missing — Full AI agent backend techs, adapted to education domain (NO real estate)

Mapping lawyer `re-*` (real-estate) → education `edu-*` equivalents:

| Lawyer (real-estate) | Education equivalent | Purpose |
|---------------------|---------------------|---------|
| `re-leads.ts` | `edu-students.ts` | Student CRUD + enrollment + chat (replaces real-estate re-leads.ts) |
| `re-deals.ts` | `edu-enrollments.ts` | Enrollment/deal equivalent API |
| `re-properties.ts` | `edu-classes.ts` | Class/course API |
| `re-team.ts` | `edu-staff.ts` | Teacher/staff access API |
| `re-ops.ts` | `edu-ops.ts` | Education operations engine |
| `re-webhooks.ts` | `edu-webhooks.ts` | Webhooks (notifications, etc.) |
| `re-lead-tools.ts` | `edu-student-tools.ts` | Student AI tools (agent tool registry) |
| `re-lead-workflows.ts` | `edu-enrollment-workflows.ts` | Enrollment automation workflows |
| `re-crm-sync.ts` | `edu-crm-sync.ts` | Parent/student communication sync |
| `re-live.ts` | `edu-live.ts` | Live class/session |
| `re-map.ts` | `edu-campus-map.ts` | Campus/area map |
| `re-areas.ts` | `edu-campus-areas.ts` | Campus area data |
| `feedback.ts` | `edu-feedback.ts` | Student/teacher feedback CRUD + audience |

### 3.1 New lib files (apps/api/src/lib/) — education domain

| File | Approx size | Purpose |
|------|-----------|---------|
| `observability.ts` | 69 lines | Structured observability baseline (request IDs, pino logs, rate limits, CSRF/errors) — extends Step 12 |
| `push.ts` | 35 lines | Push notification service (class/assignment reminders) |
| `self-improve.ts` | 220 lines | Self-improvement / safety evals |
| `edu-campus-areas.ts` | 17 lines | Campus area data |
| `edu-crm-sync.ts` | 92 lines | Parent/student communication sync |
| `edu-chat-commands.ts` | 259 lines | Student chat commands |
| `edu-student-tools.ts` | 970 lines | Student AI tools (agent tool registry) |
| `edu-enrollment-workflows.ts` | 563 lines | Enrollment automation workflows |
| `edu-live.ts` | 54 lines | Live class/session |
| `edu-campus-map.ts` | 79 lines | Campus map view |
| `edu-ops.ts` | 698 lines | Education operations engine |

Modified lib files (backport from lawyer branch): `ai.ts` (+26), `data-retention.ts` (+14), `executors.ts` (+4), `harness2-playbooks.ts` (+8), `playbook-schedule.ts` (+4), `worker.ts` (+13), `workflow-runs.ts` (+20)

### 3.2 New route files (apps/api/src/routes/) — education domain

| File | Approx size | Purpose |
|------|-----------|---------|
| `edu-feedback.ts` | 124 lines | Student/teacher feedback CRUD + audience |
| `edu-enrollments.ts` | 66 lines | Enrollment API |
| `edu-students.ts` | 460 lines | Student CRUD + enrollment + chat (REPLACES real-estate re-leads.ts) |
| `edu-ops.ts` | 15 lines | Ops route |
| `edu-classes.ts` | 64 lines | Class/course API |
| `edu-staff.ts` | 58 lines | Teacher/staff access API |
| `edu-webhooks.ts` | 83 lines | Webhooks |
| `workspace-settings.ts` | 135 lines | Workspace settings API |

Modified route files: `agent-tools.ts` (+43), `auth.ts` (+89), `browser-sessions.ts` (+7), `chat-v1.ts` (+88), `computer-sessions.ts` (+7), `health.ts` (+3), `me.ts` (+35), `notifications.ts` (+26), `shell.ts` (+9)

### 3.3 New DB migrations (apps/api/src/db/migrations/) — education domain

| Migration | Purpose |
|-----------|---------|
| `0027_edu_classes_enrollments_staff.sql` | Classes, enrollments, staff tables |
| `0028_edu_student_model_v2.sql` | Student model v2 |
| `0029_edu_enrollment_pause.sql` | Enrollment pause |
| `0030_edu_student_settings.sql` | Student settings |
| `0031_edu_student_cadence.sql` | Student cadence |
| `0032_edu_student_notifications.sql` | Student notifications (replaces Telegram) |
| `0033_edu_staff_access.sql` | Staff access |
| `0034_edu_web_push.sql` | Web push |
| `0035_edu_maintenance.sql` | Maintenance |
| `0036_edu_records.sql` | Records |
| `0037_edu_feedback.sql` | Feedback |
| `0038_edu_feedback_audience.sql` | Feedback audience |

**Migration 0026 conflict:** Education has `0026_user_role.sql`; lawyer has `0026_re_workspace_role.sql`. Education migrations start at `0027` (no collision).

### 3.4 New test files (payload_api/) — education domain

| Test file | Purpose |
|-----------|---------|
| `payload_api/feedback/test_edu_feedback.py` | Education feedback tests |
| `payload_api/edu_students/test_env_config.py` | Env config |
| `payload_api/edu_students/test_edu_student_replies.py` | Student replies |
| `payload_api/edu_students/test_edu_ai_call.py` | AI call |
| `payload_api/edu_students/test_edu_ai_replies.py` | AI replies |
| `payload_api/edu_students/test_edu_analytics.py` | Analytics |
| `payload_api/edu_students/test_edu_approval.py` | Approval |
| `payload_api/edu_students/test_edu_cadence.py` | Cadence |
| `payload_api/edu_students/test_edu_channels.py` | Channels |
| `payload_api/edu_students/test_edu_chat_commands.py` | Chat commands |
| `payload_api/edu_students/test_edu_crm_native.py` | CRM native |
| `payload_api/edu_students/test_edu_enrollment_flow.py` | Enrollment flow |
| `payload_api/edu_students/test_edu_enrichment.py` | Enrichment |
| `payload_api/edu_students/test_edu_gods_eye.py` | God's eye |
| `payload_api/edu_students/test_edu_student_tools.py` | Student tools |
| `payload_api/edu_students/test_edu_students.py` | Students |
| `payload_api/edu_students/test_edu_live_class.py` | Live class |
| `payload_api/edu_students/test_edu_llm_fallback.py` | LLM fallback |
| `payload_api/edu_students/test_edu_m22.py` | M22 |
| `payload_api/edu_students/test_edu_m28_m29.py` | M28/M29 |
| `payload_api/edu_students/test_edu_observability.py` | Observability |
| `payload_api/edu_students/test_edu_outreach.py` | Outreach |
| `payload_api/edu_students/test_edu_push.py` | Push |
| `payload_api/edu_students/test_edu_rules.py` | Rules |
| `payload_api/edu_students/test_edu_safety_evals.py` | Safety evals |
| `payload_api/edu_students/test_edu_self_improve.py` | Self-improve |
| `payload_api/edu_students/test_edu_settings.py` | Settings |
| `payload_api/edu_students/test_edu_settings_reset.py` | Settings reset |
| `payload_api/edu_students/test_edu_notifications.py` | Notifications |
| `payload_api/edu_students/test_edu_voice.py` | Voice |
| `payload_api/edu_students/test_edu_workflows.py` | Workflows |
| `payload_api/edu_ops/test_edu_ops.py` | Ops |

Plus UI helper scripts: `payload_api/edu_students/ui_m*.cjs`

---

## 4. Pre-implementation cleanup (education domain only)

Before implementing new techs, remove real-estate code from education branch:

1. **Remove `apps/api/src/routes/re-leads.ts`** — real-estate leads route, not education domain
2. **Remove migration `0024_re_leads.sql`** — real-estate leads migration (check if referenced elsewhere first)
3. **Remove `apps/api/src/db/migrations/0024_re_leads.sql`** if present and not depended on

Then implement education-domain techs per Phase A → Phase B → Phase C.

---

## 5. Implementation order (smallest complete slices first)

### Phase A — Foundation infra (lib + routes that other slices depend on)

**A1. Observability lib** — `apps/api/src/lib/observability.ts`
- Request IDs, structured pino logs, rate limits, CSRF/errors
- Depends on: existing Step 12 security controls

**A2. Push lib** — `apps/api/src/lib/push.ts`
- Push notification service (class/assignment reminders)
- Depends on: observability

**A3. Self-improve lib** — `apps/api/src/lib/self-improve.ts`
- Self-improvement / safety evals
- Depends on: observability, push

**A4. Feedback route + lib** — `apps/api/src/routes/edu-feedback.ts` + migrations `0037_edu_feedback.sql`, `0038_edu_feedback_audience.sql`
- Student/teacher feedback CRUD + audience
- Depends on: self-improve (safety evals for feedback content)

### Phase B — Education student domain (core AI agent backend)

**B1. Student data model migrations** — `0027_edu_classes_enrollments_staff.sql`, `0028_edu_student_model_v2.sql`, `0030_edu_student_settings.sql`, `0031_edu_student_cadence.sql`, `0033_edu_staff_access.sql`
- Classes, enrollments, staff, student v2, settings, cadence, staff access

**B2. Student lib files** — `edu-campus-areas.ts`, `edu-crm-sync.ts`, `edu-chat-commands.ts`, `edu-student-tools.ts`, `edu-enrollment-workflows.ts`, `edu-live.ts`, `edu-campus-map.ts`, `edu-ops.ts`
- Student tools (970 lines — largest single lib), workflows, ops engine, CRM sync, commands, live class, campus map, areas

**B3. Student routes** — `edu-students.ts`, `edu-enrollments.ts`, `edu-classes.ts`, `edu-staff.ts`, `edu-ops.ts`, `edu-webhooks.ts`
- `edu-students.ts` (460 lines — largest route), enrollments, classes, staff, ops, webhooks

**B4. Enrollment pause + settings + notifications** — `0029_edu_enrollment_pause.sql`, `0032_edu_student_notifications.sql`, `0034_edu_web_push.sql`, `0035_edu_maintenance.sql`, `0036_edu_records.sql`
- Enrollment pause, notifications, web push, maintenance, records

**B5. Student tests** — `payload_api/edu_students/test_edu_*.py` (29 files) + `payload_api/edu_ops/test_edu_ops.py`

### Phase C — Modified/existing files (backport lawyer branch changes)

**C1. Lib modifications** — `ai.ts` (+26), `data-retention.ts` (+14), `executors.ts` (+4), `harness2-playbooks.ts` (+8), `playbook-schedule.ts` (+4), `worker.ts` (+13), `workflow-runs.ts` (+20)

**C2. Route modifications** — `agent-tools.ts` (+43), `auth.ts` (+89), `browser-sessions.ts` (+7), `chat-v1.ts` (+88), `computer-sessions.ts` (+7), `health.ts` (+3), `me.ts` (+35), `notifications.ts` (+26), `shell.ts` (+9), `workspace-settings.ts` (new)

---

## 6. Step entries for Docs/steps.md

Add a new section: **"Full AI Agent Backend — Education domain"** with sub-sections, each following the steps.md convention:

```
## Full AI Agent Backend — Phase A1: Observability lib (education)

> Scope (smallest complete): additive `apps/api/src/lib/observability.ts`; no DB/migration; no new route; reuses existing pino logger + Step 12 rate-limit/CSRF.
> Gate: docs aligned before code; no Plan_Backend.md changes.

1. Lib: implement observability.ts (request IDs, pino structured logs, rate-limit hooks, CSRF/error redaction).
2. Static: `pnpm --filter @helm/api typecheck && pnpm --filter @helm/api build`.
3. Test: `payload_api/edu_students/test_edu_observability.py` smoke; regression Step 11/12/13/14/15/16.
4. Evidence in Docs/test.md, status in Docs/implement.md.
```

(Repeat for A2–B5 with education file-specific scope.)

---

## 7. Test entries for Docs/test.md

Add a new section **"Full AI Agent Backend — Education"** with a table per slice:

| ID | Test | Method / Command | Expected | Status | Evidence / Notes |
|----|------|-----------------|----------|--------|-----------------|
| AI-01 | Observability smoke | `payload_api/edu_students/test_edu_observability.py` | All pass | [ ] | New |
| AI-02 | Student tools smoke | `payload_api/edu_students/test_edu_student_tools.py` | All pass | [ ] | New |
| AI-03 | Enrollment workflows smoke | `payload_api/edu_students/test_edu_workflows.py` | All pass | [ ] | New |
| AI-04 | Self-improve smoke | `payload_api/edu_students/test_edu_self_improve.py` | All pass | [ ] | New |
| AI-05 | Live class smoke | `payload_api/edu_students/test_edu_live_class.py` | All pass | [ ] | New |
| ... | (all 29 edu_students + edu_ops tests) | ... | ... | [ ] | New |
| AI-XX | Regression: Step 11 | `payload_api/step11/test_step11.py` | 12/12 PASS | [ ] | Regression |
| AI-XX | Regression: Step 12 | `payload_api/step12/test_step12.py` | 12/12 PASS | [ ] | Regression |
| AI-XX | Static | `pnpm --filter @helm/api typecheck && build` | Both pass | [ ] | Each slice |

---

## 8. Progress tracking for Docs/implement.md

Add a new section:

```
## Full AI Agent Backend — Education branch (PLANNED, not started)

### Domain: Education (students, teachers, classes, enrollments) — NO real estate

### Cleanup required
- Remove `apps/api/src/routes/re-leads.ts` (real-estate, already present on branch but wrong domain)
- Remove `apps/api/src/db/migrations/0024_re_leads.sql` (real-estate, if not depended on)

### Missing techs (education domain equivalents)
- Lib: observability.ts, push.ts, self-improve.ts, edu-campus-areas.ts, edu-crm-sync.ts, edu-chat-commands.ts, edu-student-tools.ts, edu-enrollment-workflows.ts, edu-live.ts, edu-campus-map.ts, edu-ops.ts
- Routes: edu-feedback.ts, edu-enrollments.ts, edu-students.ts, edu-ops.ts, edu-classes.ts, edu-staff.ts, edu-webhooks.ts, workspace-settings.ts
- Migrations: 0027–0038 (edu_*)
- Tests: payload_api/edu_students/test_edu_*.py (29), payload_api/edu_ops/test_edu_ops.py, payload_api/feedback/test_edu_feedback.py

### Implementation order: Phase A (foundation) → Phase B (student domain) → Phase C (modified files)
### Status: PLANNED — awaiting explicit implementation go-ahead per slice.
```

---

## 9. Constraints / non-negotiables (from implement.md)

- **Additive only:** Steps 0–20 remain signed off; do not modify existing signed-off behavior.
- **No real estate:** Education domain only — students, teachers, classes, enrollments. No properties, deals, leads, CRM, Telegram.
- **No new orchestration engine:** No LangGraph, Temporal, Hermes, or second tool registry/worker. Reuse existing DB+worker, agent-runtime, Step 3 approvals/audits, Step 11 tool registry.
- **No Plan_Backend.md changes** unless user explicitly says ok.
- **Owner-scope:** All new routes/tables owner-scoped by `user_id`; unauth → 401; cross-user → 404.
- **No fake persistence:** UI placeholders labeled; no fabricated events/evidence/outcomes.
- **Gate per slice:** docs aligned → code → static checks → tests → evidence → implement.md update → user sign-off → next slice.

---

## 10. Risks / decisions needing confirmation before coding

- **Migration 0026 conflict:** Education has `0026_user_role.sql`; lawyer has `0026_re_workspace_role.sql`. Education migrations start at `0027` (no collision) — confirmed safe.
- **re-leads.ts already on education branch:** Present but real-estate domain. Must be removed before implementing `edu-students.ts`.
- **Dependencies:** Check `apps/api/package.json` and `pnpm-lock.yaml` for any new deps lawyer branch added that education lacks.
- **Env vars:** Lawyer `.env.example` (+50 lines) may add required env vars; confirm which are needed vs optional.

---

**Next step:** User must explicitly authorize the first slice (recommend cleanup of real-estate `re-leads.ts`, then Phase A1: Observability lib) before any code is written.
