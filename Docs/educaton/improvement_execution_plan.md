# Education Workspace — Improvement Execution Plan

**Domain:** Education (Student + Teacher)  
**Branch:** `Domain-Plan-01-Education-Student-Workspace`  
**Purpose:** Same improvement model as real-estate: chat-first execution, role-aware workspace, autonomous internal steps, human approval for risky/external actions, evidence/audit, governed memory/self-improvement.

## 1. Product goal
Help students and teachers run learning operations end-to-end: planning -> assignment/classwork -> teaching/review -> assessment -> communication -> progress, with AI assistance and explicit approvals.

## 2. Roles
- **Student:** plan study, manage assignments/exams/applications/docs, ask AI for research/study help, track progress.
- **Teacher:** plan lessons, manage classes/students, review assignments, track attendance/progress, communicate with students/parents/staff.

## 3. Non-negotiables
- No external auto-send (email/SMS/parent/student messages) without explicit approval.
- No grade/attendance/exam-result finalization without teacher confirmation where required.
- No silent data loss. Active records/approvals/in-flight runs/audit evidence never auto-deleted.
- "Done" only with verified backend evidence (IDs/timestamps/audit).
- Sensitive student data access is owner/role-scoped and auditable.

## 4. End-to-end flows

### Student (high level)
Capture goal/assignment -> organize tasks/schedule -> gather sources/materials -> draft work/study plan -> reminders -> submit/prepare -> track progress.

### Teacher (high level)
Plan class/lesson -> assign work -> collect submissions/attendance -> review/feedback draft -> approve/send -> record outcomes -> identify at-risk students.

## 5. Workflow catalog (initial)

### Student (S1-S10)
- S1 Daily study plan / priorities
- S2 Assignment intake + task breakdown
- S3 Research/source collection (citations/evidence)
- S4 Exam preparation plan
- S5 Notes/material organization
- S6 Scholarship/admission tracker
- S7 Application checklist/document prep
- S8 Draft organization/review assistant
- S9 Academic email triage/draft (approval before send)
- S10 Progress tracking/report

### Teacher (T1-T10)
- T1 Daily teaching brief
- T2 Class/session planning
- T3 Lesson plan draft (teacher review)
- T4 Assignment create/publish/review
- T5 Attendance capture/follow-up
- T6 Exam/assessment planning
- T7 Grading/feedback draft (teacher approval)
- T8 Student at-risk review
- T9 Parent/student communication drafts (approval before send)
- T10 Teaching resources organization

## 6. Chat execution model
- `/workflow` picker (Student/Teacher role-aware) + natural commands.
- Execution Plan card before side effects: autonomous vs approval-required steps.
- Real-time stepper: queued/running/waiting approval/done/failed/skipped.
- Live behind-the-scenes panel (planned): User/Helm/Agent/model/Hachi/Audit/Self-improvement events.
- Chat controls: run, approve/edit/decline, pause/resume, retry safe step, open audit/evidence.

## 7. Autonomy vs approval

| Autonomous (internal) | Approval required |
|---|---|
| read/search/summarize, plan/schedule drafts, extract/classify, dedupe checks, reminders/tasks, internal notes/logs, progress calculations | external sends (email/SMS/messages), publish/share to external recipients, grade/result finalization, attendance override/policy exceptions, destructive delete/overwrite |

## 8. Modules to implement
- Study planner & calendar
- Assignment lifecycle
- Lesson planning & class management
- Attendance & timetable
- Exam/assessment workflows
- Document intelligence (academic docs)
- Communication hub (draft + approval)
- Progress/analytics dashboards
- Role-aware dashboards (Student/Teacher)

## 9. Architecture / tech to reuse
- Reuse platform: auth, chat, action approvals, audit, worker/jobs, files, mail/calendar, browser/computer, notifications/activity, Hachi safety, Harness 2.
- Add education entities/APIs only when step-approved.
- Use idempotent runs/events for side effects; evidence IDs on every step.

## 10. Visual/UI plan (highest attractiveness, simple)
- CopilotKit generative flow/stepper in chat for live execution.
- Motion.dev pointer for guided/replay (move/click ripple/highlight) — demo/replay only, no silent destructive actions.
- Live execution/audit panel with tabs (Flow/Timeline/Tools/Models/Safety/Approvals/Audit/Self-improvement).
- Simple cards, clear status colors, no clutter, mobile/desktop responsive, `prefers-reduced-motion` support.

### Visual rollback rule (mandatory)
1. Baseline screenshot/note before change.
2. Small isolated change (feature-flag/component/CSS scope).
3. Report affected files + what user sees + request review.
4. If not good, revert immediately to last approved visual state.
5. No silent visual drift or unrelated refactors.

## 11. Settings / reset / retention (planned)
- Settings center: profile/identity, role, AI/safety, notifications, browser/computer defaults, memory/retention, connected apps, data controls.
- Manual reset-to-fresh-state with preview/confirm/audit (scope selectable).
- Optional 7-day performance auto-reset (off by default) clears heavy/transient state.
- Carry forward governed long-term memory, selected summaries/history, required audit/auth/connection records.
- Never blindly delete active classes/assignments/approvals/in-flight runs/audit evidence.

## 12. Memory & self-improvement (governed)
- Memory now: only platform `remember` note baseline exists; full M1-M5 planned.
- Education memory targets: profile/preferences, study goals, class context, approved summaries, progress facts (provenance + TTL + delete).
- Self-improvement: Harness 2 foundation exists. Expansion planned for autonomous draft-only improvements to skills/tools/prompts/memory/evals; human approval for publish/policy/permissions/external effects.

## 13. Execution order
1. EDU-0 data hardening
2. EDU-1 student assignment slice
3. EDU-2 teacher review/feedback slice
4. Role-aware UI + Lead/Task activity views
5. Chat `/workflow` + live stepper
6. Scheduling/attendance/exams/docs
7. Analytics + live visual (RE-UI-EXEC-1 style) + settings/reset
