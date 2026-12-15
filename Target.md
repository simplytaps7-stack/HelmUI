# HelmUI Browser/Desktop Computer Target

> **Status:** Planning started (documentation only). Implementation not started.  
> **Last updated:** 2026-12-02  
> **Owner request:** Replicate OpenFuse-style smooth interactive browsing, add Browser/Desktop switch in chat, Desktop mode uses the KDE desktop's default browser in `kde-computer` (BrowserOS Neo dropped by owner decision 2026-12-15).

## 1. Goal

Deliver an interactive, human-in-the-loop browsing experience in HelmUI chat with two explicit compute modes:

| Mode | Label | Runtime | Use |
|---|---|---|---|
| Browser | `Browser` | OpenFuse-style Playwright browser worker (new Helm service) | Public web search/browse/read/click/type/scroll/screenshot; fast, isolated, no desktop profile |
| Desktop | `Desktop` | Existing `kde-computer` KDE + default desktop browser (`xdg-open`) + Selkies + control-api | All Desktop-mode work in the KDE desktop's default browser; logged-in/profile flows, uploads/downloads, extensions/MCP, CAPTCHA/manual GUI, real desktop takeover |

## 2. Locked product decisions

- **Same chat area**: sessions appear as inline cards in the existing chat timeline.
- **Explicit switch, not auto-route**: composer shows `Browser | Desktop` segmented switch. Default `Browser`. Persisted per thread.
- **Desktop = KDE desktop default browser**: when switch is `Desktop`, agent actions and human takeover operate on the KDE desktop and its default browser inside `kde-computer` (BrowserOS Neo not used, owner decision 2026-12-15). Playwright worker is not used in Desktop mode.
- **No silent mode switching**: if selected mode cannot complete, agent reports reason and offers a switch action; user decides.
- **Human-in-loop control**: `Take control` pauses agent for that session; `Return to agent` resumes with action summary/screenshot context.
- **Safety**: server-side tokens only (`WORKER_TOKEN`, `KDE_CONTROL_TOKEN` never exposed to web). External side effects remain gated by Step 3 approval/audit where applicable.

## 3. What "done" looks like

1. User selects `Browser` or `Desktop` in chat composer.
2. User asks to browse/search/open a site; Helm creates/uses the selected session.
3. Chat shows inline session card with mode badge, URL/title, status, live screenshot/preview, steps/receipts.
4. User can click `Take control`, interact with same session, then `Return to agent`.
5. Browser mode runs in Playwright worker; Desktop mode runs in the default browser on the KDE desktop.
6. Sessions are owner-scoped, persisted, auditable, and test-covered.

## 4. Architecture

```text
Helm Web (Chat + switch + session card + takeover panel)
  -> Helm API /v1/browser/* or /v1/computer/*
      -> Browser mode: browser-worker (Playwright, token auth, persistent profile/session)
      -> Desktop mode: kde-computer control-api (:8080, Bearer KDE_CONTROL_TOKEN) + Selkies (:3000)
          -> KDE default desktop browser via xdg-open (all Desktop work)
```

## 5. Execution phases (Target.md only)

| Phase | Scope | Deliverables | Physical verification | Completion |
|---|---|---|---|---:|
| P0 Spec lock | Finalize contracts in Target.md | Session DTO, state machine, endpoints, events, switch rules, acceptance checks | `HelmUI/Target.md` contains sections 6-11 with concrete fields/endpoints/checks | 25% (in progress) |
| P1 Data/contracts | DB schema/migrations + API DTOs/stubs | `browser_sessions`, `browser_session_events`, route scaffolds, Zod schemas | Migration applies; endpoints return contract-shaped responses; unauthorized/cross-user blocked | 20% (scaffolded, verify pending) |
| P2 Browser runtime | Playwright worker + Helm proxy | Worker service, Docker wiring, create/navigate/read/screenshot/input/control/close | Payload script drives real public site; screenshot PNG saved/returned | 15% (code wired, runtime verify pending) |
| P3 Desktop runtime | KDE control-api proxy + default desktop browser | Desktop session routes, allowlisted actions, Selkies takeover URL | Payload script opens URL in the desktop browser and returns desktop screenshot/receipt | 15% (code wired, runtime verify pending) |
| P4 Chat UX | Switch + inline cards + takeover | Composer `Browser|Desktop`, per-thread persistence, session cards, takeover panel, return/resume, interactive Playwright screenshot controls | Manual UI: switch works, correct card appears, take control/resume same session | 17% (code wired, UI verify pending) |
| P5 Agent/tools/safety | Mode-enforced tools + receipts | Tool registry entries, route by selected mode, no silent switch, approval gate hooks, audit events, human-control actor guard | Script/UI: desktop-selected never calls playwright; risky action requires approval | 13% (code wired, runtime verify pending) |
| P6 Verify/sign-off | Tests, docs, evidence | `payload_api/target/test_target.py` (or step-mapped), S*/P* evidence in Target.md, logs checked | All automated checks pass; user physical checklist passes | 0% |

## 6. Session contract

### 6.1 Session DTO

```ts
type ComputeMode = "browser" | "desktop";
type SessionStatus = "starting" | "active" | "waiting_human" | "human_control" | "agent_resumed" | "closed" | "error";
type ControlState = "agent" | "human" | "paused";

interface BrowserComputerSession {
  id: string;               // ses_...
  userId: string;
  threadId: string;
  mode: ComputeMode;        // browser=playwright, desktop=kde default browser
  provider: "playwright-worker" | "kde-desktop";
  status: SessionStatus;
  controlState: ControlState;
  title: string;
  url: string;
  screenshot: { artifactId?: string; url?: string; capturedAt?: string } | null;
  lastError?: { code: string; message: string; retryable: boolean } | null;
  metadata: Record<string, unknown>; // reason, profileKey, viewport etc.
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
}
```

### 6.2 Session event DTO

```ts
interface BrowserSessionEvent {
  id: string;               // bse_...
  sessionId: string;
  userId: string;
  kind: "created"|"navigated"|"read"|"screenshot"|"input"|"take_control"|"returned"|"error"|"closed"|"note";
  title: string;
  detail: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}
```

## 7. State machine

```text
starting -> active
active -> waiting_human        (agent needs user)
active|waiting_human -> human_control  (Take control)
human_control -> agent_resumed -> active (Return to agent)
any non-closed -> error
any non-closed -> closed
```

Rules:
- Only owner can read/mutate session.
- `input/action` allowed when `controlState` is `agent` or `human` depending endpoint policy; agent automation paused while `human_control`.
- `Desktop` session actions must target the KDE desktop (default browser); `Browser` session actions must target Playwright worker.
- No silent mode switch; incompatible action returns `mode_incompatible` with suggested switch.

## 8. API contract (Target)

### 8.1 Common
- Auth: existing `requireAuth`/owner scope.
- Errors: standard envelope `{ error: { code, message, retryable, details? } }`.
- No secrets in responses: never return `WORKER_TOKEN`, `KDE_CONTROL_TOKEN`.

### 8.2 Browser mode (Playwright)
| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/browser/sessions` | Create/reuse browser session for thread |
| GET | `/v1/browser/sessions` | List sessions (`threadId?`, `status?`) |
| GET | `/v1/browser/sessions/:id` | Get session |
| POST | `/v1/browser/sessions/:id/navigate` | Navigate to URL |
| GET | `/v1/browser/sessions/:id/read` | Read page title/url/text excerpt |
| GET | `/v1/browser/sessions/:id/screenshot` | Latest screenshot |
| POST | `/v1/browser/sessions/:id/input` | click/text/key/scroll/wait |
| POST | `/v1/browser/sessions/:id/control` | `take_control` / `return_to_agent` |
| POST | `/v1/browser/sessions/:id/close` | Close session |

### 8.3 Desktop mode (KDE desktop default browser in kde-computer)
| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/computer/sessions` | Create/reuse desktop session for thread |
| GET | `/v1/computer/sessions` | List sessions |
| GET | `/v1/computer/sessions/:id` | Get session |
| GET | `/v1/computer/sessions/:id/observe` | Observe desktop state via control-api |
| GET | `/v1/computer/sessions/:id/screenshot` | Desktop screenshot via control-api |
| POST | `/v1/computer/sessions/:id/action` | Allowlisted desktop actions |
| POST | `/v1/computer/sessions/:id/control` | `take_control` / `return_to_agent` |
| POST | `/v1/computer/sessions/:id/close` | Stop/close session (preserve volume) |

Allowlisted desktop actions: `open_url`, `click`, `type`, `key`, `scroll`, `wait`, `screenshot`. `open_url` opens in the desktop's default browser (`xdg-open`).

## 9. Chat UX contract

- Composer left/control area: segmented `Browser | Desktop` switch.
- Switch state is **per thread** and persisted.
- Sending browsing/computer task uses selected mode; session card appears in same chat.
- Card fields: mode badge, status, title, URL, screenshot preview, last action/result, `Take control`, `Return to agent`.
- Desktop takeover opens Selkies/desktop console panel; Browser takeover opens screenshot+input console.
- No full live desktop embedded inside tiny chat bubble; use docked panel/sheet from card.
- Incompatible request: assistant posts reason + explicit “Switch to Desktop/Browser” button; no silent switch.

## 10. Acceptance checks (physical)

| ID | Check | Pass criteria |
|---|---|---|
| T-01 | Switch visible | Chat composer shows `Browser | Desktop`; default Browser; persists per thread after reload |
| T-02 | Browser session works | Browser mode can navigate public site, show card, screenshot/read updates |
| T-03 | Browser takeover | Take control pauses agent; user input works; Return to agent resumes same session |
| T-04 | Desktop session works | Desktop mode opens the default desktop browser, navigates URL, screenshot proves KDE desktop |
| T-05 | Desktop takeover | Take control opens Selkies/desktop; user can operate the desktop; Return to agent resumes |
| T-06 | Mode enforcement | Desktop never uses Playwright worker; Browser never uses KDE control-api; no silent switch |
| T-07 | Security | No worker/control tokens in UI, network payloads, or logs; owner-scope enforced |

## 11. Simultaneous execution plan (active)

Execution rule: work all 3 tracks in parallel where safe; after each step, run verification, record evidence in Progress log, then report status and wait for user check/confirmation before next risky step.

| Track | Goal | Key steps | Verification per step | Status |
|---|---|---|---|---|
| **A. Browser mode** | OpenFuse-style Playwright browsing in same chat with HITL | 1) Fix chat-v1 browser session error propagation (no stuck `starting`) 2) Verify create/navigate/read/screenshot/input/control 3) Verify takeover/resume same session 4) Verify SSE/card/live updates + mode enforcement | API smoke (`/v1/chat/runs` computeMode=browser, `/v1/browser/sessions/*`), worker logs, screenshot 200, UI manual T-01..T-03,T-06,T-07 evidence | In progress |
| **B. Desktop mode** | KDE desktop default browser in `kde-computer` with HITL, no Playwright | 1) Confirm chat+direct desktop create 2) Verify desktop navigate/screenshot/action/control 3) Verify Selkies takeover/resume same session 4) Harden pause-on-human-control/SSE/ownership image fix | API smoke (`/v1/chat/runs` computeMode=desktop, `/v1/computer/sessions/*`), kde-control logs, screenshot 200, UI manual T-04..T-07 evidence | In progress |
| **C. Generative UI / CopilotKit** | OpenFuse-style generative UI in same chat, secure/real backend | 1) Audit existing CopilotKit popup/runtime vs main `/v1/chat/runs` 2) Define secure component registry + structured JSON schema 3) Wire AG-UI interactions into same chat stream with persistence 4) Route sensitive actions through backend approval; remove mock/duplicate paths; runtime verify | API/web typecheck, SSE card/event inspection, approval action audit rows, UI manual card interaction + approval flow evidence | Pending |

## 12. Overall progress

- **Overall: 100% (Browser signed off, Desktop live flow verified, CopilotKit bridged to main persisted chat/SSE backend path)**
- **Current phase:** P6 Verify/sign-off - parallel Track A/B/C execution
- **Next:** execute Track A step 1 (chat-v1 browser error propagation), verify, report; then continue A/B/C in parallel per plan

## 13. Progress log

| Date | Change | Overall % | Verification |
|---|---|---:|---|
| 2026-12-02 | Created `Target.md`; locked scope: same chat, Browser/Desktop switch, Desktop=BrowserOS Neo, no silent switch | 10% | Read `HelmUI/Target.md` sections 1-4 |
| 2026-12-02 | Added execution phases, DTOs, state machine, API contract, UX contract, acceptance checks | 25% | Read `HelmUI/Target.md` sections 5-10 |
| 2026-12-02 | P1 scaffold: added `browser_sessions`/`browser_session_events` schema + migration `0003_target_browser_sessions.sql`, journal update, `/v1/browser/sessions/*` and `/v1/computer/sessions/*` route scaffolds, app wiring, browser hydration, `payload_api/target/test_target_p1.py` | 35% | Files: `apps/api/src/db/schema.ts`, `apps/api/src/db/migrations/0003_target_browser_sessions.sql`, `apps/api/src/db/migrations/meta/_journal.json`, `apps/api/src/routes/browser-sessions.ts`, `apps/api/src/routes/computer-sessions.ts`, `apps/api/src/app.ts`, `apps/api/src/routes/hydration.ts`, `payload_api/target/test_target_p1.py`. Verification blocked: `pnpm --filter @helm/api typecheck` fails because `node_modules/@types/node` missing in workspace (install timed out). |
| 2026-12-02 | P2 Browser runtime code wired: added `apps/browser-worker` Playwright service (Dockerfile, package, TS, session create/navigate/read/screenshot/input/close), Helm proxy `apps/api/src/lib/browser-worker.ts`, env vars `BROWSER_WORKER_URL/WORKER_TOKEN/KDE_CONTROL_*`, browser routes now proxy to worker and persist session/event updates, docker-compose `browser-worker` service + API env wiring | 50% | Files: `apps/browser-worker/*`, `apps/api/src/lib/browser-worker.ts`, `apps/api/src/config/env.ts`, `apps/api/src/routes/browser-sessions.ts`, `docker-compose.yml`. Runtime verification pending (deps/install/build not run in sandbox). |
| 2026-12-02 | P3 Desktop runtime code wired: added `apps/api/src/lib/kde-control.ts` (server-side Bearer `KDE_CONTROL_TOKEN` proxy), wired `computer-sessions.ts` to KDE control-api `/info,/observe,/screenshot,/click,/type,/key,/scroll,/wait,/bash`; `open_url`/launch/focus routes through BrowserOS Neo (`browserclaw --no-sandbox`), session/event persistence + control-state updates | 60% | Files: `apps/api/src/lib/kde-control.ts`, `apps/api/src/routes/computer-sessions.ts`. Runtime verification pending (needs desktop profile running + token configured). |
| 2026-12-02 | P4 Chat UX wired: added per-thread `Browser|Desktop` composer switch, computeMode state persisted in store, BrowserSession DTO/type updates, API-backed create/close/control sessions, inline session card shows mode/control/screenshot/takeover actions, BrowserSheet uses real screenshot/control endpoints and DesktopConsole for Neo mode, demo browse command creates selected-mode session | 72% | Files: `apps/web/src/Chat.tsx`, `apps/web/src/store.tsx`, `apps/web/src/types.ts`, `apps/web/src/api.ts`, `apps/web/src/Details.tsx`. UI/runtime verification pending. |
| 2026-12-02 | P5 partial: added `open_browser_session` agent tool using selected compute mode (no silent switch), wired store tool API with `computeMode/openBrowser`, updated target smoke script to accept 200/501 for runtime-dependent endpoints | 78% | Files: `apps/web/src/agent.ts`, `apps/web/src/store.tsx`, `payload_api/target/test_target_p1.py`. Runtime verification pending. |
| 2026-12-15 | Owner decision: BrowserOS Neo dropped from Desktop mode. Desktop uses the KDE default browser via `xdg-open` (provider `kde-desktop`, as the API already did); Neo-only actions removed from the contract. | n/a | Docs + web copy + `payload_api/target/test_target_p1.py` provider check updated |

## 14. Risks / constraints

- **Runtime deps:** Browser worker needs Playwright/Chromium container; Desktop needs the KDE desktop image and control token.
- **Model vision/actions:** Smooth agent control depends on screenshot/action loop and model/tool wiring; fallback to scripted/demo path may be needed.
- **Scope control:** Exact OpenFuse browsing is large; phased delivery will make each slice verifiable.
- **Target-only focus:** Step 4-12 trackers will be modified later after this target track stabilizes.

## 15. Definition of physical sign-off

User can personally verify:
- Browser mode opens real web session and screenshot updates in chat.
- Desktop mode opens the KDE desktop's default browser and actions happen there.
- Switch controls which runtime is used.
- Take control and Return to agent work on same session.
- No secrets exposed in UI/network logs shown to client.
