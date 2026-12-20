# Linden Street Clinic — front-desk dashboard

Front-desk dashboard for a small clinic: day schedule by doctor, bookings, clients, SMS reminders and weekly stats.
Built as a portfolio demo of an "internal tool in a week": plain HTML, CSS and JavaScript modules, no framework, no dependencies.

**Live demo:** https://nugo128.github.io/clinic-booking-demo/ (sample data, runs fully in your browser). Or run it locally in one command (below).

| Desktop — Today | Phone — agenda | Stats — dark mode |
|---|---|---|
| ![Today view at 1240px](docs/screenshots/1240-today.png) | ![Phone agenda at 375px](docs/screenshots/375-today.png) | ![Weekly stats in dark mode](docs/screenshots/1240-stats-dark.png) |

## What it does
- **See the day at a glance.** A time grid with one column per doctor, a live "now" line, and finished visits faded so the next patient stands out.
- **Book without double-booking.** New/edit booking dialog with clear, specific errors: overlaps ("Dr. Lindqvist is already booked 9:30–10:15 AM with Jane Ortiz."), working hours, times that have passed, and services a doctor doesn't offer.
- **Check patients in with one click.** Check in → Done from the schedule, or any allowed status change from a keyboard-friendly menu. Arrival times are recorded.
- **Undo mistakes.** Create, move, cancel and status changes can be undone from the toast or with Ctrl/Cmd+Z.
- **Find clients fast.** Search by name (accents and case ignored) or phone digits; client page with visits, no-shows, lifetime spend, upcoming visits and history.
- **Reminders.** A queue of SMS reminders 24 hours before each visit, with simulated Send/Retry and failure reasons. No real messages are sent.
- **Weekly stats.** Bookings, no-show rate, cancellations and done vs projected revenue, with charts that have text alternatives and data tables.
- **Works on a phone.** Bottom navigation and an agenda list under 640px; finished visits fold away so the screen opens on what's next.

## Quality
- **Keyboard-only use:** every action (booking, editing, status changes, sending, navigation, undo) works without a mouse; dialogs trap focus and return it to where you were. Shortcuts: `n`, `t`, `[` `]`, `1`–`4`, `/`, `?`.
- **Contrast:** every text/background token pair in light and dark mode was checked at 4.5:1 or better (tokens in [docs/DESIGN.md](docs/DESIGN.md)). Status is never shown by colour alone (icon + label).
- **Light and dark themes**, following the OS by default, switchable and remembered.
- **Responsive** from 360px to a 1240px desktop layout with no sideways scrolling.
- **Reduced motion respected:** all animation (≤ 200 ms) is off under `prefers-reduced-motion`.
- **Resilient:** works with browser storage blocked (`?nostorage=1`); one failing view shows an error card instead of a blank page.
- **Safe rendering:** all data goes into the page through `textContent`/`setAttribute`; a search for `<img src=x onerror=alert(1)>` is displayed as text.

## Tech decisions
- **Vanilla ES modules, no framework, no build step.** The files in `src/` are exactly what the browser runs; no bundler or `node_modules`.
- **Zero dependencies.** `package.json` has none; the dev server and checks use Node built-ins only.
- **Pure domain layer.** Booking rules, status transitions, stats and the sample-data generator have no DOM or clock access, so they're unit-tested in Node. Time is passed in, which also makes `?now=` testing possible.
- **Enforced layering.** `core → domain → platform → state → ui → app`; `npm run check` fails on a wrong-direction import or any import cycle.
- **Seeded sample data.** The same "now" always produces the same 120 clients and ~600 appointments, so demos and tests are reproducible.
- **No backend by design.** Data lives in memory and your own edits are saved to `localStorage`; "Reset demo data" starts over.

## Run locally
Requires Node.js 18 or newer.
```sh
cd ~/Desktop/"Clinic Booking Demo" && npm start
```
This serves the app at http://localhost:5173 and opens your browser. Opening `index.html` directly from Finder shows a hint to run `npm start`, because browsers block JavaScript modules on `file://`.

Useful URL switches:
- `?now=2026-12-21T10:42` pretends the local time is 10:42 on Dec 21 (the clock keeps running from there).
- `?nostorage=1` behaves as if storage is blocked (nothing is saved).

To get the exact files for a static host: `npm run dist`, then upload `dist/` (preview with `node scripts/serve.mjs --root dist`).

## Tests
```sh
npm test          # unit tests (node:test): dates incl. month/year/DST, formatting, lanes, booking rules, transitions, generator, search, stats
npm run check     # every module parses, layer rules hold, no import cycles, files ≤ 350 lines, no dependencies
npm run test:e2e  # browser end-to-end suites against a local server
```
The end-to-end suites use Python 3 with Playwright (`pip install playwright && python -m playwright install chromium`). They cover the product's acceptance criteria plus regression and layout checks: booking and validation, conflicts, undo, keyboard shortcuts, search, reminders, stats, persistence, reset, themes, phone layout and reduced motion (200 checks across 5 suites, 0 console errors).

## Project structure
```
index.html          app shell (header, nav, dialogs) + module entry
styles/             tokens, base, layout, components/, views/, motion (linked in cascade order)
src/
  core/             pure helpers: dates, formatting, strings, PRNG, lane layout
  domain/           clinic model and rules (pure, unit-tested)
  platform/         clock (?now), storage, query string, media queries
  state/            app state, persistence, commit/undo, state-bound rules
  ui/               DOM helpers, components, overlays (dialogs, menu, toast), views
  app/              routing, events, actions, ticker, test hook
  main.js           boot
tests/unit/         node:test suites        tests/e2e/   Python Playwright suites
scripts/            serve, check, e2e runner, dist (Node built-ins only)
docs/               ARCHITECTURE, DESIGN, screenshots
```
Layers, dependency rules, state/undo and test layout: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Design system: [docs/DESIGN.md](docs/DESIGN.md).

## Limitations and out of scope
- Sample data only; no real patients, SMS, email or network calls. Reminder sending is simulated.
- No sign-in, roles or audit log; one clinic, one time zone; no per-doctor schedules, breaks or leave; no recurring appointments, drag-and-drop, waitlist, payments, insurance, printing or import/export; en-US only; one level of undo.
- Needs a current browser: colours use CSS `light-dark()` (Chrome/Edge 123+, Safari 17.5+, Firefox 120+).
- The Inter web font loads from Google Fonts; offline, the system font is used.

## How it was built
Built with an AI-assisted workflow, then reviewed and tested against the checks above.

## License
[MIT](LICENSE) © 2026 Nugzari Rostiashvili
