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

# Step OA-2: closing the loop
| Part | Design |
|---|---|
| WF-10 escalation | Alerts carry a private link (`/?help#<token>`, one per contact, 24 h). "I am helping" on that page, or a reply that starts with yes/ok/coming, counts as an answer. No answer: alert again after 5 and 10 minutes, on the contact's other channel when there is one. After 15 minutes the person is told that nobody answered and to call the emergency number. "I'm OK now" stops it and tells the contacts. Opening the link alone is never an answer. The yes before the first alert says that it repeats. Helm never calls the emergency services |
| Location | Off by default. When on, the browser gives the position only while an alert is open; only the private page shows it |
| WF-04 scheduled update | The person sets a time. Once a day, counts only, only to people with "daily updates"; each send is in the activity history |
| Replies | A text or WhatsApp from someone Helm wrote to in the last 30 days becomes a notification for that person |
| WF-09 reporting | For a risky message: the official reporting place for the person's country (by time zone) and a saved note with what it said |
| Password reset | One-time link by email, 30 minutes, stored hashed. All sessions end. The answer never reveals if an account exists. Needs `RESEND_API_KEY` + `MAIL_FROM`; without them the page says so |
| Pages | The HTML files in this folder are the design. React components keep their markup, wording, sizes and colours; only sample values become real data |
| System email | The same mail key sends companion emails when the person has no Gmail connected |

Checks: `payload_api/companion/test_companion_oa2.py` with local mock providers, plus the OA-1 checks.
