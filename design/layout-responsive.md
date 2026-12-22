# Layout & Responsive

## Breakpoints / device model
From `apps/web/src/device.tsx`:
| Kind | Width | Class on `<html>` | Flags |
|---|---:|---|---|
| mobile | `< 768px` | `.mobile` | `isMobile`, `isTouch` by capability |
| tablet | `768px - 1199px` | `.tablet` | `isTablet` |
| desktop | `>= 1200px` | `.desktop` | `isDesktop` |

Resize listener updates state and html class. Touch detection: `ontouchstart` or `navigator.maxTouchPoints > 0`.

## App shell
- Root: `.app-shell` min-height `100dvh`, grid 1 column by default.
- Desktop (`html.desktop`): grid `var(--sidebar-w) 1fr`; sidebar visible.
- Main: `.main` flex column, min-height `100dvh`.
- Main inner: width `min(var(--content-max), 100%)`, centered, padding `0 20px`; mobile max-width 520px gets `0 12px`.

## Navigation patterns

### Desktop / wide (`>=1200px`)
- Left sidebar (`248px`, sticky, full viewport height): brand/mascot/status, Appearance button, optional theme popover, computer pill, main nav links, Side chats section, footer profile + notifications bell.
- Main nav items: Chat, Activity, Ideas, Goals, Library, Apps, Memory, Computer.
- Active side-link gets accent-soft background and accent-strong text.
- Counts shown as pill badges on side links.
- Bottom nav hidden.

### Mobile/tablet (`<1200px`)
- Topbar: menu button, centered identity/mascot/status, actions/bell, optional computer pill subrow.
- Bottom nav: sticky, labelled icons, 5-6? actually nav array has 8 items; displayed in wrap row with min-height 54px labels; active gets accent-soft.
- Sidebar hidden.
- Sheets become bottom sheets at `<=900px`: align bottom, full width, rounded top corners only, slideup animation.

## Content areas
- `.content`: flex column, padding-bottom 12px.
- `.page-scroll`: padding `6px 0 32px`, rise animation.
- Page head: title + subtitle, margin-bottom 20px.
- Chat uses full-height flow: `.chat` min-height `calc(100dvh - 180px)`, desktop `calc(100dvh - 84px)`.

## Chat composer / dock
- Dock sticky at bottom; on non-desktop offset by bottom nav/safe area: `bottom: calc(80px + var(--safe-bottom))`.
- Composer max width follows content max; textarea grows to 160px max.
- Suggestions shown when few messages and no draft.

## Overlay/sheet behavior
- Sheet backdrop: fixed inset, overlay color, centered on desktop; bottom-aligned on <=900px.
- Sheet width: `min(760px, 100%)`, wide `min(1040px, 100%)`.
- Max height 92vh (94vh on small).
- Toast: fixed above bottom nav on mobile, bottom 28px left of sidebar on desktop.

## Responsive rules
- `@media (max-width: 900px)`: hide hero art; stats/two-col become single column; sheets bottom modal.
- `@media (max-width: 520px)`: tighter padding 12px, message max-width 90%, cards smaller radius/padding 16px, page title 25px.

## Safe areas / viewport
- Uses `100dvh` for app/chat heights.
- Uses `env(safe-area-inset-top/bottom)` in topbar, nav-wrap, dock, toast.
- Viewport meta: `width=device-width, initial-scale=1.0, viewport-fit=cover`.
- PWA-ish meta: theme-color `#f7f5f0`, apple-mobile-web-app-capable/status-bar-style.

## Accessibility/layout considerations
- Focus-visible: 3px accent outline, 2px offset.
- Icon buttons 44x44 minimum.
- Inputs 16px font.
- Bottom nav labels provide text, not icon-only.
- `prefers-reduced-motion` supported.
