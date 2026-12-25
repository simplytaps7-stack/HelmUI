# HelmUI Design (Compact)

> Consolidated from `design/*.md` + `design/figma-handoff/*` and verified against current frontend (`apps/web/src`, 2026-12-15). Source of truth for behavior: code. This file replaces the split design notes.

## 1. Product/UI snapshot (current)
- **App shell:** `AppShell` (`App.tsx`) with sidebar (desktop) / topbar + bottom nav + menu sheet (mobile/tablet), theme picker, side chats, notification bell, compute-mode controls (Computer/Browser).
- **Main nav (6):** Chat, Activity, Workflow, OneSphere, Apps / Connectors, Computer.
- **Route/section IDs (28):** `chat, activity, workflow, onesphere, ideas, goals, library, tasks, memory, re-overview, re-leads, re-properties, re-deals, re-marketing, re-workflows, re-calendar, re-team, re-documents, re-reports, computer, apps, mail, calendar, files, connections, today` (`types.ts`). Aliases: `today -> chat`, `connections -> apps`, `library/files` share Library screen.
- **Screen/view inventory (current):**
  - Primary screens (7): Chat, Activity, Workflow (Playbooks), OneSphere container, Apps/Settings, Computer, Sign-in.
  - OneSphere personal tabs (5): Ideas, Goals, Tasks, Library, Identity.
  - OneSphere Real Estate tabs (10): Overview, Leads & Clients, Properties, Deals & Sales, Marketing, Workflows, Calendar & Visits, Team & Partners, Documents, Reports & Finance (placeholder panels, “In progress”).
  - Standalone/legacy screens (3): Mail, Calendar, Files/Library (also reachable via Apps/Computer/Today); Today dashboard exists but is legacy/redirected.
  - Detail/overlay surfaces (11): Task detail, Notifications, Computer sheet, Review/approval, Mail, Email compose, Event, File, Browser session (Playwright/Desktop variants), Delegate task. + floating desktop sheet behavior.
- **Card inventory (current):** ~26 reusable card/panel types.
  - Primitives/shell: Card, Chip, Empty, ErrorNotice, Section panel, stat/link/list rows.
  - Chat inline cards (8): Task, Browser session, File, Artifact, Choices, Review, Generic UI card (`UiCardView`), CardView dispatcher.
  - UI-card variants (`UiCardView`): text, choice, buttons, form, table, chart, progress, task, approval, browser, file.
  - Domain cards: idea, goal, monitor, memory, task list/detail blocks, mail row, agenda row, file grid card, browser session row, notification card, review action row, connection row.

## 2. Information architecture / screens
| Screen | Purpose | Key elements | Primary states |
|---|---|---|---|
| Sign in | Auth gate | background image, mascot/brand, Continue with Google, local dev-session auto-attempt, toast error | signed-out, error, redirecting |
| Chat (default) | Central agent interaction | message log, markdown assistant, inline cards, attachments picker, composer, slash commands (`/help/status/whoami/name/avatar/new/clear/reset/stop`), starters, stop/send | empty, busy/thinking, attachment picking/uploading, command, AI demo/connecting/connected |
| Activity | Work + approvals timeline | filters (All/Needs review/Tasks), delegate CTA, task list, action review list, workspace timeline | empty, pending review, running/waiting/failed/succeeded |
| Workflow | Playbooks/workflow builder+run view | Playbooks screen (React Flow graph, versions, runs/recordings; read-only execution evidence per product rules) | loading, empty, selected run/node, error |
| OneSphere | Personal + Real Estate workspace | mode switch (Personal / Professional · Real Estate), tab chips, active sub-screen | tab selected, in-progress RE panels |
| Ideas | Evidence-grounded suggestions | refresh/find ideas, idea cards, Start/Dismiss, evidence links | empty, refreshing, new/dismissed/accepted |
| Goals | Goals + monitors | goal cards/milestones, goal create sheet, monitor cards/create/check/pause/resume/stop | empty, active/paused/completed |
| Tasks | Task + related assets | task list, selected task detail summary, related artifacts/files/actions/notifications, open/delete/delegate | empty, selected, busy delete |
| Library / Files | Documents/files | upload, folder create/filter/move/delete, file grid, processing/classification badges | empty, uploading, queued/processing/succeeded/failed/unsupported |
| Identity / Memory | Agent identity + memory | avatar presets/upload/URL, name, POV, tone, show chat updates toggle, memory CRUD | saved/unsaved, image preview |
| Apps / Connectors | Connections + settings | connector catalog/connect/disconnect, on-your-computer links (Mail/Calendar/Computer/Files), Settings tabs (General/Members/Security/Billing/Audit) | loading, connected/pending/unconfigured, settings validation/save |
| Computer | Sessions + live desktop | Browser/Desktop/Terminal/Files tabs, open browser session, session history, live desktop console/open window/take control | no sessions, active/waiting/error, desktop live |
| Mail | Inbox + drafts | search, sync, compose, All/Unread/Drafts, message rows | empty, unread, syncing |
| Calendar | Day agenda | month/week nav, 7-day strip, sync, new event, agenda rows | empty day, syncing |
| Today (legacy) | Dashboard summary | hero plan CTA, stats, agenda, inbox, suggestions, review/activity | not primary nav; redirect to chat |

### Detail sheets (open via store `detail`)
| Sheet | Trigger | Key content/actions |
|---|---|---|
| Review/Approval | action/review card, activity | exact action data, approve/deny, audit trail, status/error |
| Mail | mail row | full message, attachments, reply |
| Email compose | compose/reply/attach | To/CC/BCC/subject/body, attachments, Review email (creates `email.send` action), Save draft |
| Event | calendar/today | create/edit, review create/update/delete (`calendar.*` actions) |
| File | file/library/chat | preview/open/download, attach to email, PDF form fill/save filled copy |
| Browser/Computer | computer/chat/browser card | Playwright live preview/input/take control; Desktop live console/minimize/floating; session history/refresh/close |
| Delegate task | activity/goals/tasks CTA | title/prompt/kind, create task |
| Notifications | bell | read/unread, open task |
| Task detail | task card/activity/notification | status, prompt/result/error/question, send input, cancel, plan/events/artifacts/evidence |

## 3. Components (compact)
| Component | Key props/variants | States/notes |
|---|---|---|
| `Btn` | primary/soft/ghost/default, small, danger, icon, disabled | 44px min, pill, loading label by caller |
| `IconBtn` | icon, label, badge dot child | 44x44, aria-label required |
| `Card` | interactive, tint/muted-bg, style | border+sm shadow, radius-lg |
| `Chip` | accent/success/custom tint | status/tag |
| `Field` | input/textarea, label/id | 16px font (no iOS zoom) |
| `CheckRow` | checked/onChange | custom visual + hidden native input |
| `Sheet` | default/wide/floating/minimized/hidden | desktop modal; <=900 bottom drawer; drag/resize/minimize for floating desktop sheet; Escape/backdrop close |
| `SectionHeading` | title + optional action | right chevron/link |
| `LinkRow` | icon/tint/title/detail | clickable row |
| `Empty` | icon/title/detail/CTA | centered |
| `ErrorNotice` | error string | role alert, danger-soft |
| `Mascot` | size, variant (bunny/man/woman/legacy/custom URL), busy | capybara presets/custom image, busy bob |
| Shell | sidebar, topbar, bottom nav, menu sheet, theme popover, toast, compute pill/switch | desktop persistent sidebar; mobile overlays |
| Chat | bubbles, markdown, composer, starters, slash menu, attachments, typing dots | user accent bubble; assistant surface bubble |
| Inline cards | task/browser/file/artifact/choices/review/ui | card dispatch by `ChatCard.type`; review/choice/form actions call store/API |
| Domain rows/cards | activity/task/action/mail/agenda/file/session/notification/goal/monitor/idea/memory | status tint + chips + CTA |

## 4. Design tokens (semantic)
**Typography:** Plus Jakarta Sans Variable (+ system fallbacks), base 16px/1.5, weights 500–750. Styles: agent-name 16/700, page-title 28/750/-0.6, h3 17/700, muted 15, small 13, label 11.5/700 uppercase, button 15/650, nav 11/700, input 16.

**Color themes (7):** `sand` (default warm teal), `muse` (white/black), `transparent` (glass), `midnight` (dark gold), `ocean`, `rose`, `graphite`.
Common vars: `--bg --surface --surface-2 --surface-3 --overlay --text --muted --faint --line --line-strong --accent --accent-strong --accent-soft --accent-tint --on-accent --success --success-soft --warm-soft --violet-soft --attention --danger --danger-soft --shadow-sm/md/lg --radius-* color-scheme`.

| Theme | bg | surface | text | accent | note |
|---|---|---|---|---|---|
| sand | #f7f5f0 | #fff | #1d2420 | #0f7a6c | default calm |
| muse | #fff | #fff | #111113 | #111113 | minimal |
| transparent | #edf1f4 | rgba(255,255,255,.58) | #1b2324 | #0f7a6c | blur/glass |
| midnight | #121418 | #1a1d24 | #eef1f5 | #c9a55c | dark |
| ocean | #f3f7fa | #fff | #182532 | #1f6feb | cool |
| rose | #fbf6f5 | #fff | #2a2020 | #b45c5c | warm blush |
| graphite | #f4f4f5 | #fff | #1c1c20 | #3d3d46 | neutral |

**Radius:** xs 8, sm 12, md 16, lg 20, xl 26, pill 999.  
**Motion:** ease `cubic-bezier(.2,.8,.2,1)`, fast 140ms, med 240ms; keyframes `rise/pop/slideup/fade/blink/bob/pulse`; `prefers-reduced-motion` disables.  
**Layout vars:** `--safe-top/bottom`, `--sidebar-w 248px`, `--content-max 860px`.

## 5. Layout / responsive
| Breakpoint | Behavior |
|---|---|
| Desktop `>=1200` | Sidebar 248px + main; no bottom nav; content max 860 centered |
| Tablet `768-1199` | Topbar + content + bottom nav; no sidebar |
| Mobile `<768` | Same as tablet; tighter spacing; bottom nav safe-area aware |
| `<=900` | Hero art hidden; 2-col -> 1-col; sheets become bottom drawers |
| `<=520` | Main padding 12px, smaller titles/cards, message max 90% |

- **Viewport:** `100dvh`, `viewport-fit=cover`, safe-area env vars used.
- **Chat:** log + sticky composer dock; dock offset above mobile bottom nav; textarea grows to 160px.
- **A11y baselines:** 44px targets, visible focus outline, 16px inputs, labels/aria on icon buttons/dialogs, reduced-motion support.

## 6. Flows / states
- **Navigation:** default chat; aliases `today->chat`, `connections->apps`; OneSphere toggles personal/professional tabs.
- **Chat:** send/stop, attachment upload+select, markdown/cards, slash commands, starter prompts, real AI detecting/connected/demo states.
- **Approval gate (critical):** external side effects go through review actions (`email.send`, `calendar.create/update/delete`, workflow approvals). Review cards/sheets show Approve/Decline; status/result/error visible.
- **Task lifecycle:** delegate/create -> queued/running/waiting_input/waiting_approval/scheduled/paused/succeeded/failed/cancelled; detail shows plan/events/artifacts/evidence/result/error.
- **Files:** upload supported digital files (PDF/TXT/MD/JSON), classify/process status, foldering, open/fill PDF/save copy.
- **Computer/browser:** create/select session, preview/live control, desktop floating console.
- **Global states:** loading, empty, error/toast, busy labels, pending/blocked/approval, success/failed/cancelled, offline/demo runtime.

## 7. Assets / implementation notes
| Asset | Path | Use |
|---|---|---|
| Capybara/avatars | `apps/web/public/capybara.png`, `avatar-bunny.jpg`, `avatar-man.jpg`, `avatar-woman.webp` | mascot, identity/avatar picker, sign-in |
| Public page illustrations (own work) | `apps/web/public/tax/desk.svg`, `books.svg` | website, sign-in, dashboard |
| Fonts | `@fontsource-variable/plus-jakarta-sans` | UI typography |
| Icons | `lucide-react` | system icons |
| Markdown | `markdown-it` | assistant messages |

**Implementation:** React + Vite + TS; styles in `apps/web/src/styles.css` (tokenized, some inline styles remain); store-driven UI in `store.tsx`; optional CopilotKit layer.

## 8. Gaps / redesign notes (keep in mind)
- `Today` is legacy/redirected; decide whether to revive dashboard.
- Real Estate OneSphere tabs are mostly placeholders (“In progress”).
- Some areas intentionally runtime-dependent/placeholders (live previews, terminal behavior, provider/session availability).
- Mixed global CSS + inline styles; normalize into tokenized component variants during redesign.
- Keep approval-before-side-effect, task lifecycle visibility, chat centrality, and responsive/accessibility baselines.
- **Extra needed for full design system (if redesigning):** icon inventory export, spacing/type scale spec, component variant matrix in Figma, dark/light contrast audit per theme, empty/loading/error visuals for every screen, mobile keyboard/safe-area QA, and copy/voice guide.

## 9. Source files consolidated
`design/assets.md`, `design/components.md`, `design/design-tokens.md`, `design/flows-and-states.md`, `design/layout-responsive.md`, `design/screens.md`, `design/figma-handoff/component-checklist.md`, `design/figma-handoff/figma-frames.md` (+ cross-checked: `README.md`, `tokens.json`, `figma-handoff/*`, frontend code).