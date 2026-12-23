# Step OA-1: Helm Personal Companion (older adults)

Requirements: `workspace_plan.md`. Designs: the four HTML files in this folder.
Scope: replace the website and the workspace layer. Platform technology stays (harness, Hachi safety, playbooks, browser, desktop, voice, connections).

## Web flow
website (`/`) -> landing (`/?page=welcome`) -> login (`/?page=login`) -> dashboard (any URL once signed in).
`/?view=desktop` and `/?feedback` keep working. Code: `apps/web/src/companion/`.

## Backend
| Part | Design |
|---|---|
| Data | `re_records` with `oa_*` kinds (profile, person, reminder, note, case). No migration |
| API | `/v1/companion/*` (home, profile, people, reminders, notes) |
| Sign-in | `/v1/auth/signup`, `/v1/auth/login` (scrypt hash in `auth_accounts`, provider `password`). Google and demo sign-in stay |
| Workflows | WF-01..WF-10 are playbooks on the existing deterministic runner |
| Chat | Companion requests are recognised before the model; the model keeps the rest |
| Reminders | The existing worker fires due reminders as notifications (and web push) |

Every workflow has the same shape: `open` (facts, refuses if something needed is missing) -> `draft` -> `ok` (pauses for a yes when something would leave Helm or be saved) -> `send` -> `finish` (spoken summary, activity).

## Rules enforced in code
- `send` only runs after the approved step of the same run. The one exception is WF-10 when the person switched on "alert my emergency contacts without asking".
- No provider: the result is `not_configured` with a one-tap link (`tel:`, `sms:`, `mailto:`). Never "sent".
- A message with an unknown outcome is never sent again.
- A missed reminder is only recorded. It never starts WF-10.
- Daily updates go only to people with that permission, and contain reminder counts only, never conversations.
- Scam check never says a message is safe.

## Checks
`payload_api/companion/test_companion.py`, API and web typecheck/build, RE regression, browser walk-through (desktop and phone).
