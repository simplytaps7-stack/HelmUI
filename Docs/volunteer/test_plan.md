# Volunteer Agent — Test Plan (Docs)

**Status:** PLAN. Execute per implementation slice; record evidence in `Docs/test.md`/`Docs/book-api.md`; physical sign-off only in `Docs/approve.md`.

## Static checks (every slice)
- `pnpm --filter @helm/api typecheck`
- `pnpm --filter @helm/api build`
- `pnpm --filter @helm/web typecheck`

## V-1 Data model
- Migration applies on clean DB and on existing DB with RE migrations present.
- New `vol_*` tables created; FKs/indexes/unique constraints valid.
- Existing auth/chat/tasks/calendar/files/actions flows still pass smoke.

## V-2 Org/project/volunteer CRUD
- Create org/profile; member roles enforced (coordinator/admin/team leader/viewer).
- Create/list/update project, tasks, volunteer profiles; org-scope isolation (no cross-org reads/writes).
- Dashboard summary returns active projects, available volunteers, pending tasks, attention items, verified completed.

## V-3 Project planning (chat)
- Chat command creates draft project + task/resource/schedule draft.
- Missing essentials asked; no publish/external commit without coordinator approval.
- Plan stored with audit/activity entries.

## V-4 Registration/matching/assignment
- Volunteer registers interest/availability/skills; consent captured.
- Matching recommends by skills/availability/location/constraints; gaps identified.
- Assignment requires acceptance; sensitive-role assignment requires coordinator approval.
- No duplicate assignment on retry/idempotent request.

## V-5 Messaging/reminders
- Draft message shows audience + channel + content.
- Send blocked without consent; blocked without approval.
- Approved send logs provider outcome; retry/idempotency prevents duplicate send.
- WhatsApp/Telegram/email/SMS adapters use existing integrations; unsupported channel shows explicit unsupported state.

## V-6 Attendance/evidence/verification/reporting
- Check-in/attendance recorded; task progress updates status.
- Evidence upload/link stored (files/photos/checklist/confirmation).
- Volunteer report -> Reported complete; coordinator/team leader verification required -> Verified complete.
- Project metrics separate planned/reported/verified; impact report generated from stored evidence.

## Safety/controls
- No money spend/public fundraising claim without explicit authorisation.
- Sensitive beneficiary info restricted by role/permission.
- Safety incidents escalated, not auto-resolved.
- All external side effects audited with actor/timestamp/result.

## Regression
- Auth/login/session, chat SSE run, actions approve/deny, tasks/calendar/files/notifications, workflows/playbooks, worker jobs.
