# Education Workspace — Status

**Updated:** 2026-12-20  
**Branch:** `Domain-Plan-01-Education-Student-Workspace`  
**Scope:** Education domain (Student + Teacher). Planning/status only (no code implementation in this doc).  
**Rule:** Follow `Docs/implement.md` gates. No code/schema/migration/route/test/tracker updates for a step before step docs are prepared and the step is approved.

## 1. Reality snapshot

| Track | % | Implemented (real) | Planned / missing |
|---|---:|---|---|
| Shared platform base (auth/chat/actions/audit/worker/AI runtime) | 78% | Core backend/web foundation exists on platform (see `Docs/implement.md`) | Domain wiring, RBAC hardening, observability/prod readiness |
| Education workspace UI/docs base | 35% | Student/Teacher design refs + workspace/student-teacher workflow docs exist | Real role-aware education UI wired to live APIs, end-to-end flows |
| Education end-to-end execution | 10% | Planning/docs started; no dedicated education execution engine | Student/Teacher slices, approvals, evidence, analytics |
| **Overall education domain goal** | **20%** | Base + docs | Implement domain slices with evidence/sign-off |

## 2. Implemented now (real)
- Design/reference docs: `Docs/educaton/HelmUI_*` HTML designs (student/teacher/landing/login).
- Workflow/context docs: `education_students_workspace.md`, `student.md`, `teacher.md`, `education_ui_replacement_step.md`, `my_classes_workflow_plan.md`.
- Shared platform capabilities available to reuse: auth, chat SSE/tool-calling, actions/approvals/audit, agent runtime, worker/jobs, files, mail/calendar, browser/computer sessions, notifications/activity plumbing, Hachi H1 safety, Harness 2 governed self-improvement foundation.

## 3. Planned to implement (execution backlog)

| Priority | Planned to implement | Status | Evidence required |
|---|---|---|---|
| P0 | EDU-0 Data model: student/teacher profiles, classes/courses, enrollments, assignments/submissions, exams, attendance, resources, communications, consent/guardian rules, audit refs | Planned | migration + API validation + tests + docs |
| P0 | EDU-1 Student assignment slice (capture -> extract requirements -> plan tasks -> reminders -> submission draft -> teacher review) | Planned | durable run + UI evidence + approval/audit where needed |
| P0 | EDU-2 Teacher assignment review slice (submissions queue -> feedback draft -> approve/send -> record outcome) | Planned | approval-gated send/publish + evidence |
| P1 | Role-aware Education workspace UI (Student/Teacher nav, dashboards, scoped data) | Planned | UI + API wiring + role checks |
| P1 | Chat `/workflow` for education (student/teacher catalogs) + real-time stepper/audit | Planned | runnable workflow + live states |
| P1 | Study planner + exam prep workflows (schedule, reminders, progress) | Planned | schedule/reminder/run evidence |
| P1 | Attendance/timetable/calendar workflows (teacher + student views) | Planned | calendar/task evidence |
| P1 | Communication workflows (parent/teacher/student drafts; approval before external send) | Planned | approval-gated send + audit |
| P1 | Document intelligence for academic docs (upload/classify/extract/verify) | Planned | file/extraction evidence |
| P2 | Progress/analytics dashboards (student progress, class performance, overdue risk) | Planned | metrics definitions + UI/API evidence |
| P2 | Live execution visual (CopilotKit generative flow + SSE trace + Motion pointer) | Planned | read-only live trace + visual rollback rule |
| P2 | Browser/Computer toggle in chat + persistent chat session history | Planned | toggle + persisted history/restore |
| P2 | Settings center + reset/retention (manual reset, optional 7-day performance reset; carry forward governed memory/selected summaries; never delete active records blindly) | Planned | settings UI + preview/confirm/audit |
| P2 | Memory M1-M5 (governed) for education context | Planned (platform pending) | memory table/API/retrieval/governance |
| P2 | Self-improvement expansion (governed) for education skills/tools/prompts | Planned (Harness 2 foundation exists) | draft-only auto improvements + publish approval |
| P3 | External integrations (LMS/SIS/email/SMS/calendar) with consent + approval gates | Planned | adapter contracts + idempotent sync tests |

## 4. Next execution (when approved)
- EDU-0 data hardening -> EDU-1 student assignment vertical slice. Track in `steps.md`/`test.md`/`book-api.md`/`approve.md`.

## 5. Backend slice 1 (2026-12-24)
- Education backend is implemented and tested (`Docs/test.md` EDB-01 to EDB-07): classes, roster, attendance, assignments, submissions, records, approval-gated messages, workflows T1-T10 and S1-S10, reminders, analytics, push, self-improvement, settings and reset.
- This replaces the "Planned" backend state above for those areas. The React workspaces still show sample data.

## 6. Slice 2 (2026-12-24)
- Both React workspaces now use live `/v1/edu/*` data; the sample names and numbers are gone and the sidebars match the HTML designs.
- Added: WhatsApp, Telegram, SMS, calls, voice notes, school system and CRM sync, live class audio, voice assistant, campus areas.
- Evidence: `Docs/test.md` EDB-09 to EDB-14. Open: live provider accounts (EDB-08, EDB-15), user sign-off, login page form.

## 7. Slice 3 (2026-12-24)
- 24 workflows, each installed as a playbook: T1-T12 and S1-S12. T12 "AI Teaching Assistant" in `teacher.md` is the chat itself.
- Evidence: `Docs/test.md` EDB-16 to EDB-19. Partial: S3 uses the student's own files only, S6 tracks scholarships but does not search for them.
