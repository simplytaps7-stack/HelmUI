# My Classes Workflow Plan (Teacher Workspace)

## Status
- Planning document only. No code/schema/migration/API/UI implementation in this change.
- Source context: `Docs/educaton/teacher.md`, `Docs/educaton/HelmUI_Education_Teachers_Design.html`, existing HelmUI patterns (tasks/actions/notifications/calendar/files/activity).
- Scope: Teacher workspace, **My Classes** end-to-end classroom journey.

## Goal
Create a complete classroom workflow around **My Classes** so a teacher can create a class, run it day-to-day, and manage everything related to that class: schedule, extra classes, notes, assignments, students, reminders, notifications, and attention signals.

## Outcomes (what “complete” means)
- Teacher can see **what classes exist** (active/archived/draft) in one place.
- Teacher can **create a class** with required teaching details.
- Teacher can manage a class end-to-end: roster, schedule, notes, assignments, resources, attendance/events, follow-ups.
- System surfaces **what classes need attention** with clear reasons and next actions.
- Events/reminders/advance notifications are generated from class schedule and due dates.
- Extra/rescheduled/cancelled classes are tracked without breaking the main class record.

## Non-goals (initial plan)
- No student-side gradebook/product analytics redesign.
- No school-wide admin SIS import/sync in first slice.
- No auto-sending external messages without existing approval/safety rules.
- No AI auto-grading/publishing without teacher review.
- No fake persistence or placeholder data presented as real records.

## User Journey (End to End)

### 1. Create class
**Entry:** My Classes > “Create class”.

**Teacher inputs (minimum):**
- Class name (required) — e.g. “Biology — Grade 10A”
- Subject
- Grade/section/batch
- Room/location (optional)
- Description (optional)
- Schedule pattern (days/times) or “set schedule later”
- Start/end date or term (optional)
- Color/icon (optional UI)

**System behavior:**
- Validate required fields.
- Create class as `active` (or `draft` if schedule/details incomplete, if draft is supported).
- Create audit/activity entry: “Class created”.
- If schedule provided, generate upcoming class sessions/events (bounded window, e.g. next 4–8 weeks or term range).
- Show class in My Classes list immediately.

**Exit:** Class detail page opens with setup checklist (add students, add schedule, add first note/assignment).

### 2. View what classes are there
**Entry:** My Classes list.

**Views/filters:**
- All / Active / Today / Upcoming / Needs attention / Archived.
- Search by class name, subject, grade/section.
- Sort by next session, recently updated, name, attention priority.

**Class card/list fields:**
- Name, subject, grade/section
- Student count
- Next session (date/time)
- Attention badge/count (e.g. “2 need attention”)
- Quick actions: Open, Add note, Add assignment, Schedule session, Message

**Output:** Teacher can answer “what classes are there?” and “what is next?”

### 3. Class detail (single source of truth)
**Entry:** Open a class card.

**Tabs/sections (same class context):**
- Overview (status, next session, attention items, recent activity)
- Schedule (regular schedule + extra/rescheduled/cancelled sessions)
- Students (roster, status, quick notes)
- Notes (lesson/teaching notes)
- Assignments (class assignments and submission/review status)
- Resources/Files (class materials)
- Attendance (session attendance records)
- Activity/History (audit trail)

**Rule:** Every note/assignment/event/reminder/attendance record created from this page is linked to `classId`.

### 4. Schedule, extra class, reminders, advance notifications
**Goal:** Keep class timing reliable.

**Schedule actions:**
- Set weekly pattern (e.g. Mon/Wed 10:00–10:45).
- Add one-off session.
- Add **extra class** (reason: revision, makeup, exam prep, etc.).
- Reschedule/cancel a session (preserve history; do not silently delete).

**Event/reminder model:**
- Each session creates/links a calendar event (class session type).
- Default reminders (configurable per class):
  - Advance reminder: e.g. 24 hours before class (“Prepare materials for Grade 10A Biology”).
  - Before-class reminder: e.g. 30/60 minutes before.
  - End-of-class follow-up reminder (optional): “Mark attendance / add class note”.
- Extra class reminders use same rules but marked as `extra`.
- Cancelled sessions suppress future reminders and show “Cancelled” status.

**Notification delivery (v1 practical):**
- In-app notification + activity item.
- Optional email reminder only if mail channel exists and user has enabled it; follow existing approval/safety rules for external sends.
- No SMS/WhatsApp in v1 unless existing provider is already supported.

**Deduping:** one notification per user + class session + reminder type + scheduled time.

### 5. Class notes (before/during/after teaching)
**Goal:** Capture teaching context inside the class.

**Note types:**
- Lesson plan note
- Teaching note (what was covered)
- Homework/follow-up note
- Student concern note (class-level or student-linked)

**Actions:**
- Create/edit/archive note.
- Attach files/links.
- Tag note to a session/date.
- Optionally convert note action items into tasks.

**Output:** Notes visible in class timeline and searchable within class.

### 6. Assignments related to class
**Goal:** Manage class work from creation to review.

**Assignment create inputs:**
- Title, instructions, class (preselected), due date/time, attachments/resources, points/rubric (optional).

**Lifecycle:**
- Draft -> Published -> Due -> Review in progress -> Completed/Closed.
- Teacher can save draft before publishing.

**Student assignment handling (class-linked):**
- Assignment targets class roster (all students or selected students).
- Track per-student status: assigned, viewed/submitted (if available), missing, reviewed, needs revision.
- Teacher can add feedback/score (manual first; AI suggestion only as draft).

**Reminders/notifications:**
- Teacher reminders: due soon, submissions waiting review, overdue grading.
- Student-facing notifications only when student workspace/data model exists; otherwise teacher-only in v1.

**Output:** Class assignment board with clear pending-review and overdue signals.

### 7. Student management inside class
**Goal:** Manage learners in class context.

**Actions:**
- Add existing student / create student record (minimal fields) / import later.
- Remove or move student (preserve history).
- Mark student status: active, inactive, needs support.
- Open student quick view: attendance, assignments, notes, last activity.

**Class attention signals from students:**
- Missing submissions
- Repeated absences
- Low progress marker (when available)
- Teacher-flagged “needs support”

### 8. What classes need attention (attention engine)
**Goal:** Make the overview actionable.

**Attention reasons (rule-based, explainable):**
- No schedule set.
- No students added.
- Next session within 24h but no lesson note/plan/material.
- Extra class added but reminders not configured/confirmed.
- Assignment due soon / overdue review.
- Missing attendance for last completed session.
- Students with repeated absences/missing work above threshold.
- Class inactive for N days despite being marked active.

**UI behavior:**
- “Needs attention” filter in My Classes.
- Badge count on class card.
- Overview panel: “Classes needing attention” with reason + CTA.
- Each reason links to the exact fix action.

**Priority (simple):**
- High: starts soon / overdue / missing attendance.
- Medium: missing prep/material/note.
- Low: setup incomplete.

### 9. End-of-class / ongoing management loop
**After each session:**
1. Mark attendance.
2. Add quick class note (what was covered / homework / blockers).
3. Create follow-up assignment or task if needed.
4. System updates next-session prep reminders and attention state.

**Weekly teacher loop:**
- Review classes needing attention.
- Review upcoming sessions and extra classes.
- Review assignment due/review backlog.
- Archive/close completed classes/terms.

## Proposed Data Model (planning)

### Core
- `teacher_classes`
  - id, owner_user_id, name, subject, grade_level, section, room, description, status (`draft|active|archived`), color, start_date, end_date, created_at, updated_at
- `class_schedules`
  - id, class_id, owner_user_id, type (`recurring|one_off|extra`), day_of_week, start_time, end_time, timezone, starts_on, ends_on, status (`scheduled|cancelled|completed`), cancel_reason, created_at
- `class_sessions` (materialized instances for reminders/attendance/notes)
  - id, class_id, schedule_id nullable, owner_user_id, session_type (`regular|extra|makeup`), starts_at, ends_at, status (`scheduled|completed|cancelled|rescheduled`), title, location, created_at
- `class_students` (join/roster)
  - id, class_id, student_id/user_id nullable, display_name, email nullable, status (`active|inactive|needs_support`), added_at

### Work artifacts
- `class_notes`
  - id, class_id, session_id nullable, owner_user_id, type, title, body, attachments_json, created_at, updated_at, archived_at
- `class_assignments`
  - id, class_id, owner_user_id, title, instructions, due_at, status (`draft|published|closed`), created_at, updated_at
- `class_assignment_targets`
  - id, assignment_id, class_id, student_ref, status (`assigned|submitted|missing|reviewed|needs_revision`), score nullable, feedback nullable, updated_at

### Reminders/attention
- `class_reminders` (or reuse existing reminder/task/notification mechanism)
  - id, class_id, session_id nullable, assignment_id nullable, owner_user_id, type, remind_at, channel (`in_app|email`), status (`pending|sent|cancelled|failed`), dedupe_key
- `class_attention_items` (can be computed view first; persist only if needed)
  - class_id, reason_code, severity, entity_type/id, generated_at, resolved_at

## Proposed API Surface (planning, owner-scoped)
- `GET /v1/classes` (filters: status/search/needsAttention/date)
- `POST /v1/classes`
- `GET /v1/classes/:id` (detail + summary)
- `PATCH /v1/classes/:id`
- `POST /v1/classes/:id/archive`
- `POST /v1/classes/:id/schedule` (recurring/one-off/extra)
- `PATCH /v1/classes/:id/sessions/:sessionId` (reschedule/cancel/complete)
- `GET/POST/PATCH /v1/classes/:id/notes`
- `GET/POST/PATCH /v1/classes/:id/assignments`
- `POST /v1/classes/:id/assignments/:assignmentId/publish`
- `GET/POST/PATCH /v1/classes/:id/students`
- `GET /v1/classes/:id/attention`
- `POST /v1/classes/:id/reminders` (or auto-generate)

**Implementation note:** reuse existing Helm tables/services where possible (calendar events, tasks, notifications, files, activity). Do not duplicate systems if an existing one can be linked by `classId` metadata.

## UI Plan (My Classes)

### A. My Classes list page
- Header: “My Classes” + counts (active, today, needs attention).
- Primary CTA: Create class.
- Filters/search/sort.
- Cards/table with next session + attention badges.
- Empty state: “Create your first class”.

### B. Create class drawer/modal
- Minimal required fields first.
- Optional schedule builder.
- Save creates class and opens detail.

### C. Class detail page
- Top summary: next session, student count, pending reviews, attention.
- Tabs: Overview / Schedule / Students / Notes / Assignments / Resources / Activity.
- Contextual CTAs: Add extra class, Add note, Create assignment, Add student.

### D. Needs-attention UX
- “Needs attention” section on Overview and My Classes.
- Each item shows reason + “Fix now” action.
- Resolved automatically when condition clears.

## Notification & Reminder Rules (v1)
- Class session advance reminder: 24h before (default).
- Class session start reminder: 60m before (default).
- Extra class created: immediate in-app confirmation + scheduled reminders.
- Assignment due soon: 24h before due.
- Assignment review backlog: daily digest (if pending reviews > 0).
- Missing attendance after session end: reminder after configurable delay (e.g. 30m).
- All reminders must be idempotent (dedupe key) and owner-scoped.

## Attention Rules (v1, deterministic)
| Reason code | Trigger | Severity | CTA |
|---|---|---|---|
| `no_schedule` | Active class has no upcoming scheduled session | High | Add schedule |
| `no_students` | Active class has zero students | Medium | Add students |
| `session_unprepared` | Next session < 24h and no note/plan/material linked | High | Add lesson note/material |
| `attendance_missing` | Last session ended and attendance not recorded | High | Record attendance |
| `assignment_due_soon` | Assignment due within 24h | Medium | Review assignment |
| `reviews_pending` | Submitted work waiting review past threshold | Medium | Review submissions |
| `extra_class_unnotified` | Extra session exists without reminder/notice | Medium | Schedule reminder |
| `inactive_stale` | Active class has no activity for N days | Low | Review class |

## Permissions / Safety / Audit
- Teacher-only ownership: all class records scoped by authenticated user/tenant.
- No cross-user class/student/note/assignment access.
- All create/update/publish/cancel/reminder actions write activity/audit records.
- External notifications/messages follow existing approval gates.
- AI outputs (lesson plan, feedback, summary) are drafts until teacher confirms.

## Rollout Slices (implementation order after approval)

### Slice A — Class foundation
- Class CRUD + My Classes list/detail + empty/loading/error states.
- “What classes are there” solved.

### Slice B — Schedule + extra class + reminders
- Schedule/one-off/extra sessions.
- Calendar linkage + in-app advance reminders/notifications.
- “What classes need attention” for schedule/prep gaps.

### Slice C — Notes + resources
- Class notes CRUD, session linkage, file attachments.
- Class timeline/activity.

### Slice D — Assignments
- Class-linked assignment create/publish/due tracking.
- Teacher review queue and attention signals.

### Slice E — Student roster + per-student tracking
- Class roster management and per-student assignment/attendance status.
- Student support/needs-attention signals.

### Slice F — Polish
- Filters, bulk actions, digest summaries, performance tuning.

## Acceptance Criteria (plan-level)
- A teacher can create a class and find it in My Classes.
- A teacher can open class detail and manage schedule, extra class, notes, assignments, and students.
- A teacher can see upcoming classes and advance reminders.
- A teacher can see “classes need attention” with reason and direct fix action.
- Every artifact is class-linked and owner-scoped.
- No external side effect is marked done without real execution evidence.

## Open Decisions (confirm before implementation)
- Student entity source: reuse existing users/students model or create lightweight class-roster records first.
- Reminder channels in v1: in-app only vs in-app + email.
- Calendar integration: reuse existing calendar tables/routes only, or add class-specific views.
- Assignment submission model: teacher-tracked manual status first vs student submission upload flow.
- “Extra class” behavior: one-off session type only (recommended) vs separate class record.
- Timezone source: profile timezone vs class timezone.
- Attendance scope in first release: class-session attendance now or later slice.

## Test Plan (when implemented)
- API: class CRUD, ownership isolation, schedule/reminder generation, attention-rule cases, assignment lifecycle.
- UI: create class, list/filter, class detail tabs, add extra class, add note, create assignment, attention CTA navigation.
- Negative: unauthorized access, invalid dates, duplicate reminders, cancelled-session reminder suppression.
- Build checks: `pnpm --filter @helm/web typecheck`, `pnpm --filter @helm/api typecheck`, `pnpm --filter @helm/api build`.
- Manual sign-off: only after real UI verification; record in `Docs/approve.md` when requested.
