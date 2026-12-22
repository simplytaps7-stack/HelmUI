# Design Tokens

## Typography
- Font family: `"Plus Jakarta Sans Variable", "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` (`:root`).
- Base font size: `16px`.
- Body line height: `1.5`.
- Rendering: antialiased.
- Weights used in UI: 500, 600, 650, 700, 750.

| Token/Style | Value / Usage |
|---|---|
| `.agent-name` | 16px / 700 / -0.2px |
| `.agent-status` | 12.5px / muted / ellipsis |
| `.page-title` | 28px / 750 / -0.6px / 1.15 |
| `.page-subtitle` | 15px / muted |
| `.h3` | 17px / 700 / -0.2px |
| `.muted` | 15px / muted / 1.55 |
| `.small` | 13px / muted / 1.5 |
| `.label` | 11.5px / 700 / uppercase / 0.8px letter spacing |
| `.sheet-title` | 21px / 750 / -0.4px |
| `.btn` | 15px / 650 |
| `.btn.small` | 14px |
| `.chip` | 12px / 650 |
| `.nav button` | 11px / 700 (mobile/tablet bottom nav labels) |
| `.side-link` | 15px / 600 |
| `.input` | 16px (avoids iOS zoom) |
| Hero H2 | clamp(28px,5vw,38px) / 700 / -1.2px |

## Color tokens
All components use CSS variables. Raw hex values appear only in theme definitions/special cases.

### Common token names
`--bg, --surface, --surface-2, --surface-3, --overlay, --text, --muted, --faint, --line, --line-strong, --accent, --accent-strong, --accent-soft, --accent-tint, --on-accent, --success, --success-soft, --warm-soft, --violet-soft, --attention, --danger, --danger-soft, --shadow-sm, --shadow-md, --shadow-lg, color-scheme`.

### Themes

| Theme | Mood | Key values |
|---|---|---|
| `sand` (default) | Warm light, calm teal | bg `#f7f5f0`, surface `#ffffff`, accent `#0f7a6c`, text `#1d2420`, attention `#b26a12`, danger `#b4443a` |
| `muse` | White/minimal/black accent | bg/surface `#ffffff`, accent `#111113`, line `#ebebee`, muted `#66666e` |
| `transparent` | Glass/frosted over gradient | bg `#edf1f4`, translucent surfaces, accent `#0f7a6c`, backdrop blur 14px, app background gradient |
| `midnight` | Dark with gold accent | bg `#121418`, surface `#1a1d24`, accent `#c9a55c`, text `#eef1f5`, dark color-scheme |
| `ocean` | Cool light blue | bg `#f3f7fa`, accent `#1f6feb`, text `#182532` |
| `rose` | Warm blush | bg `#fbf6f5`, accent `#b45c5c`, text `#2a2020` |
| `graphite` | Neutral gray | bg `#f4f4f5`, accent `#3d3d46`, text `#1c1c20` |

See `tokens.json` for complete values.

## Shape / radius
| Token | Value |
|---:|---|
| `--radius-xs` | 8px |
| `--radius-sm` | 12px |
| `--radius-md` | 16px |
| `--radius-lg` | 20px |
| `--radius-xl` | 26px |
| `--radius-pill` | 999px |

## Shadows
Theme-specific; default/sand:
- `--shadow-sm`: `0 1px 2px rgba(40, 35, 25, 0.06)`
- `--shadow-md`: `0 6px 20px rgba(40, 35, 25, 0.08)`
- `--shadow-lg`: `0 20px 50px rgba(40, 35, 25, 0.18)`

## Motion
| Token | Value |
|---|---|
| `--ease` | `cubic-bezier(.2, .8, .2, 1)` |
| `--fast` | 140ms |
| `--med` | 240ms |

Animations: `rise`, `pop`, `slideup`, `fade`, `blink`, `bob`, `pulse`. `prefers-reduced-motion: reduce` disables animations/transitions.

## Layout tokens
| Token | Value | Notes |
|---|---|---|
| `--safe-bottom` | `env(safe-area-inset-bottom, 0px)` | iOS/browser safe area |
| `--safe-top` | `env(safe-area-inset-top, 0px)` | status bar/notch |
| `--sidebar-w` | 248px | desktop sidebar |
| `--content-max` | 860px | main content max width |

## Legacy aliases
- Legacy: `--canvas/--card/--blue/--blue-dark/--sky/--green/--lavender/--orange/--shadow` map to theme tokens.
