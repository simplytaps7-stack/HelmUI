# Assets & Implementation Notes

## Assets
| Asset | Path | Usage |
|---|---|---|
| Capybara mascot | `apps/web/public/capybara.png` (1,407,314 bytes) | `Mascot` component, avatar picker, Today hero; referenced as `${import.meta.env.BASE_URL}capybara.png` |
| Favicon/app icons | none found in `apps/web/public` besides capybara | Add for redesign if needed |
| Fonts | `@fontsource-variable/plus-jakarta-sans` imported in `main.tsx` | Primary UI font |

## Libraries affecting design
| Library | Role |
|---|---|
| `react`, `react-dom` | UI framework |
| `lucide-react` | Icon system |
| `markdown-it` | Assistant markdown rendering |
| `@fontsource-variable/plus-jakarta-sans` | Typography |

## Styling approach
- Single global CSS file: `apps/web/src/styles.css`.
- CSS variables for themes/tokens; component classes in same file.
- Some components use inline styles for one-off layout; redesign should normalize into tokens/components.
- No Tailwind/CSS modules/styled-components.

## File map for redesign
| Concern | Files |
|---|---|
| Tokens/themes | `apps/web/src/styles.css`, `apps/web/src/store.tsx` (theme state) |
| Shell/nav | `apps/web/src/App.tsx` |
| Responsive detection | `apps/web/src/device.tsx` |
| Shared primitives | `apps/web/src/ui.tsx` |
| Chat | `apps/web/src/Chat.tsx`, `apps/web/src/markdown.tsx` |
| Main screens | `apps/web/src/Screens.tsx`, `apps/web/src/AgentScreens.tsx` |
| Detail sheets | `apps/web/src/Details.tsx` |
| Domain types | `apps/web/src/types.ts` |
| Mock/seed data | `apps/web/src/mockData.ts` |
| Utilities | `apps/web/src/utils.ts` |

## Current UX/design constraints
- Keep clear approval gate for external actions (email send/calendar changes).
- Preserve task lifecycle visibility: status, plan, events, evidence, result/error.
- Keep chat as central interaction surface with inline cards.
- Keep responsive behavior for mobile/tablet/desktop; bottom nav on small screens, sidebar on desktop.
- Maintain accessibility baselines: 44px targets, focus-visible, labels, reduced motion, 16px inputs.

## Gaps observed (useful for redesign)
- `design/` had no Figma/source design files; extraction is code-derived.
- Some placeholder/replica areas: browser live console preview, terminal tab, file preview, import PDF button behavior.
- Mixed inline styles and global CSS classes; tokenization exists but component styling is not fully systematized.
- Legacy Today screen exists but is not primary nav.
