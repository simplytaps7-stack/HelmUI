# Run report: Real Estate branch (Tapas15/HelmUI)

Date: 2026-12-16
Branch: `Domain-Plan-06-Real-Estate-AI-Operations-Workspace` @ `2105fb1`
Checkout: `/home/user/tapas15/helmui` (read-only clone, not pushed anywhere)

## How it was run
Docker isn't available in this cloud session, so I used the "local dev" mode the `.env` already describes:

| Piece | How | Result |
|---|---|---|
| Postgres 16 | local service, role/db `helm` | online :5432 |
| Redis | `redis-server` | PONG |
| `.env` | your uploaded file → repo root, symlinked into `apps/api` (both git-ignored) | loaded |
| Dependencies | `pnpm install --frozen-lockfile` | OK |
| DB migrations | `pnpm --filter @helm/api db:migrate` (part of `dev`) | "migrations applied", seed ensured |
| API | `pnpm dev` in `apps/api` | listening http://localhost:8787 |
| Web | `vite` in `apps/web` | http://127.0.0.1:5173 |

## Static checks
| Check | Result |
|---|---|
| `pnpm --filter @helm/api typecheck` | PASS |
| `pnpm --filter @helm/web typecheck` | PASS |
| `pnpm --filter @helm/api build` | PASS |

## API checks
| Endpoint | Result |
|---|---|
| `GET /v1/health` | 200 `{"ok":true}` |
| `GET /v1/ready` | 200, database ok, redis configured |
| Web → API proxy (`/api/v1/health`) | 200 |
| `POST /v1/auth/dev-session` | 200, user `usr_local_dev` |
| `/v1/me`, `threads`, `playbooks`, `connections`, `calendar/events`, `files`, `tasks` | all 200 |
| `POST /v1/chat/runs` (AI chat) | **FAIL**: "Connection error". See Blockers. |

## Backend smoke tests (`payload_api`)
| Test | Result |
|---|---|
| step0 | PASS (0 failures) |
| step10 (files) | PASS 17/17 |
| step2 | 2 failures: (1) chat run: same LLM network block; (2) `GET /v1/tasks/:id` expects the old 501 stub but now gets 404, because tasks have since been implemented. The test is out of date, not the app. |

## Real Estate UI (Playwright, 1440×900)
- The "Professional · Real Estate" toggle works. All 10 tabs open and show the right heading: Overview, Leads & Clients, Properties, Deals & Sales, Marketing, Workflows, Calendar & Visits, Team & Partners, Documents, Reports & Finance.
- Overview is the fully designed page: KPI cards (24 properties / 86 leads / 12 deals / 9 visits), hero banner, property cards, "Today at a glance", agent activity, recent leads table.
- The other 9 tabs show a generic placeholder panel labelled "Design concept · implementation status follows source specification".
- Screenshots: `00-landing.png` … `11-Reports_Finance.png` in this folder.
- Console errors: a 401 on `/v1/me` before the automatic dev sign-in (expected), plus property photos from `images.unsplash.com` that this sandbox blocks (they load fine on a normal network).

## Findings
1. **Real estate data isn't connected to the backend.** Every number, property, lead and visit on the Overview is fixed text in `apps/web/src/App.tsx`. The API has no tables or routes for leads, properties or deals. The backend features that do work are the shared ones (auth, threads, files, calendar, playbooks, connections).
2. **The other 9 real estate tabs are placeholders.** This matches `Docs/implement.md`: "Domain 6 … UI design prototype adoption, in progress, not signed off".
3. **One old test is out of date.** step2 still expects the old tasks stub (501).

## Blockers in this sandbox (not bugs in your app)
- **AI chat:** this session's network doesn't allow `api.kilo.ai` (`LLM_BASE_URL`), so it couldn't be tested here.
- **Gmail/Calendar sync through Composio:** `backend.composio.dev` is also blocked, so this wasn't tested.
- **Google Sign-In:** it needs a browser on localhost, so it wasn't tested. The dev session was used instead.
- **Docker, KDE desktop and browser-worker:** no Docker daemon is available here, so these weren't run.

## Security note
The uploaded `.env` contains real secrets: the LLM JWT, `GOOGLE_CLIENT_SECRET` and `COMPOSIO_API_KEY`. It is git-ignored and was not committed. Because it was shared in a chat, consider rotating those keys.
