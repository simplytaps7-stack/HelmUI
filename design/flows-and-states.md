# Flows & UI States

## Primary navigation flow
1. App loads in `DeviceProvider` + `Store Provider`.
2. Default section is `chat`; threads loaded from store/bootstrap.
3. Desktop: sidebar nav; mobile/tablet: bottom nav + menu sheet.
4. `navigate()` maps aliases: `today -> chat`, `connections -> apps`; scrolls to top.

## Chat flow
- User enters prompt in composer; Enter sends, Shift+Enter newline.
- Optional attachment picker selects workspace files; selected attachments shown as removable chips.
- `sendMessage()` appends user message and triggers assistant response.
- AI modes: `detecting`, `scripted` demo, real AI/provider label. Stop button visible while busy.
- Assistant may include inline cards: task, browser, file, artifact, choices, review.
- Choice card submits selected option; disabled after selection.
- Review card can approve/review/decline directly; Review opens ReviewSheet.

## Task/delegation flow
- Entry: Activity "Delegate task", empty task CTA.
- DelegateSheet: optional title, required prompt, kind (plan/document/finance/general agent).
- Submit creates backend task; on success opens TaskDetail.
- TaskDetail: refresh, send input (if allowed), cancel (if allowed), view plan/events/artifacts/sources.
- TaskDetail polls/loads from `/v1/tasks/:id` and `/events`.

## Approval/action flow
- Actions appear in Activity "Needs review"/"Your actions" and as chat review cards.
- ReviewSheet shows exact action data, status, audit trail.
- Approve/Deny calls `decideAction`; errors shown inline; success updates status/result.
- Email compose and event create/update/delete produce review actions before external effect.

## Mail flow
- Mail screen: search/filter tabs, open mail detail.
- MailSheet: read message, open attachment as file, write reply.
- EmailSheet: compose/reply; validate To/subject/body; "Review email" creates `email.send` action; Save draft records local activity.

## Calendar flow
- Week strip selects date; agenda shows day events.
- New/Edit event opens EventSheet.
- Review event creates `calendar.create/update/delete` action.

## Files flow
- Files grid opens FileSheet.
- FileSheet: open/download URL, attach to email, fill supported PDF form fields, save filled copy (creates new artifact/file copy, keeps original).

## Browser/computer flow
- Browser screen/ComputerSheet can open URL as browser session.
- BrowserSheet: preview placeholder, refresh connection placeholder, close session.
- ComputerSheet tabs: Browser/Terminal/Files. Terminal is informational in web replica.

## Goals/ideas/memory flows
- Ideas: refresh, start (delegates task and opens detail), dismiss.
- Goals: create goal/milestones, toggle milestone, pause/resume/complete.
- Monitors: create with condition/interval, pause/resume/check/stop.
- Memory: add/edit/forget.

## Notification flow
- Bell opens NotificationsSheet.
- Unread/read styling; mark read; task-linked notifications open TaskDetail.

## Global UI states
| State | Pattern |
|---|---|
| Loading | TaskDetail "Loading task…" / muted loading text; shell bootstrap may set errors. |
| Empty | `Empty` component with icon, title, detail, optional CTA |
| Error | `ErrorNotice` inline; toast notifications for async failures; chat run errors patched into assistant message |
| Pending/Busy | button disabled + label changes (`Creating…`, `Sending…`, `Approving…`), typing dots |
| Awaiting review | violet/attention tint, ShieldCheck, review actions |
| Success | success-soft/chip, result card/text |
| Offline/runtime unavailable | AI line indicates demo/detecting/connected |

## Responsive behavior summary
- Desktop: persistent sidebar, no bottom nav, centered content max 860px.
- Tablet/mobile: topbar + bottom nav + menu sheet; sheets become bottom drawers <=900px.
- Small phone <=520px: tighter padding, smaller titles/cards, messages wider.
- Touch: 44px min targets; safe-area bottom padding for nav/dock/toast.

## Design constraints for redesign
- Preserve information architecture and key flows unless product changes.
- Keep approval-before-external-action pattern visible.
- Keep task lifecycle and evidence/audit visibility.
- Maintain responsive parity across desktop/tablet/mobile/web.
- Support theme/token-driven styling to avoid raw-color drift.
