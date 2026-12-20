# Design system

An app-style dashboard: a dark frame (full-height sidebar on desktop, app bar and tab bar on tablet and phone) around a neutral work surface with one cobalt accent. Light and dark themes come from paired tokens (`light-dark()`), not an inverted palette. Source of truth: `styles/tokens.css`.

## Colour tokens
| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` / `--surface` / `--surface-2` | #F6F6F7 / #FFFFFF / #EFF0F2 | #0D0E11 / #16171B / #1E2025 | canvas, cards, hover and inset |
| `--ink` / `--muted` | #0F1115 / #5B6170 | #ECEDEF / #9EA3AE | text, secondary text |
| `--line` / `--line-soft` / `--line-strong` | #E4E5E9 / #EEEFF2 / #8A909B | #2A2C32 / #212328 / #646A76 | dividers; input outlines (≥ 3:1) |
| `--primary` / `--primary-soft` | #2251D1 / #EAF0FF | #8CAEFF / #18223E | accent, Confirmed |
| `--support` / `--support-soft` | #8A4B00 / #FFF1DC | #F2B65A / #2E2414 | Checked in |
| `--accent` / `--accent-soft` | #C4221F / #FDE8E7 | #FF8F87 / #3A1B1B | No-show, errors, now-line |
| `--side-*` | #111216 frame, #EDEEF0 text | #09090B frame | sidebar and app bars |
| `--doc-d1…d4` | #0F766E · #B4470F · #BE185D · #3F7D20 | same | doctor avatars (white text ≥ 5:1) |

Every text colour passes 4.5:1 on its background in both themes, and each status `*-soft` tint passes with its own text colour. Status is never shown by colour alone: each one has a glyph, a 3px stripe and a label.

## Type
Inter (with Inter Display for titles and numbers), falling back to the system UI font. Body text is 16px; UI labels 13.5–14.5px; meta 12.5px; page titles 26px/650 with −0.022em tracking. Nothing is smaller than 11px. Times, counts, money and phone digits use tabular numerals.

## Spacing, radius, depth
- 4px grid. Page gutters are 16px on phone, 24px on tablet and 32px on desktop.
- Radius: controls 8, schedule blocks 6, cards 12, dialogs 16, chips and pills 999.
- Depth: `--shadow-1` (hairline drop), `--shadow-2` (hover, menus, toasts), `--shadow-3` (dialogs), plus `--hairline-top` on raised controls.

## Components
- **Schedule grid:** one column per doctor with a coloured avatar. 15-minute rows are 28px, with solid hour lines and soft half-hour lines. Past time is hatched. The red now-line runs under the blocks, with a "10:42" label in the 56px gutter. A block's anatomy: status stripe and tint, time, name, service, and the arrival time when checked in. The status chip (glyph and caret) and a labelled action sit top right. The next patient per doctor gets a "Next" tag and the only filled action button.
- **Phone agenda:** cards with the time on one line, a pill-style status menu and a 44px action. Finished visits fold into "Earlier today".
- **Status menu:** a popover listing only the allowed transitions, with full keyboard support.
- **Dialogs:** native `<dialog>`, a full-screen sheet under 640px. Field labels sit above inputs (44px, 16px text). Errors appear inline and in a compact summary.
- **KPI cards:** a tinted icon chip and label, then the value, then a context line. Revenue adds a done/projected progress bar.
- **Charts:** inline SVG with value labels on the bars, faint guides and a deeper accent for the busiest hour. Every chart has an `aria-label` and a "Show data" table.
- **Toasts:** inverted, bottom-right on desktop and above the tab bar on phone, with Undo as a text button.

## Motion
All motion is 200ms or less and uses opacity/transform only: menu open 140ms, dialog 180ms, toast 200ms, change highlight 200ms. Everything is off under `prefers-reduced-motion`.

## Responsive
Breakpoints are 400, 480, 640, 900, 1100 and 1280px. Below 640px: phone app bar, bottom tab bar and agenda list. From 640px: top tab bar and time grid. From 1100px: sidebar and clients master-detail. There is no sideways page scroll from 320px up.
