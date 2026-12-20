# Architecture

A static front end: `index.html`, `styles/*.css` and native ES modules in `src/`. No framework, no build step and no runtime dependencies. The files in the repository are exactly what the browser runs.

## Layers
```
src/
  core/       pure helpers: local dates, en-US formatting, strings, seeded PRNG, lane layout, query parsing
  domain/     clinic model and rules: constants, sample-data generator, booking validation, status
              transitions, reminders, weekly stats, stored-data validation. Pure: time comes in as arguments
  platform/   browser adapters: query string, clock (real or ?now=), guarded localStorage, media queries
  state/      the single app state, persistence, commit/undo, state-bound rules and actions
  ui/         DOM helpers, icons, theme, components, overlays (dialogs, status menu, toast), views
  app/        wiring: router, delegated event handlers, cross-layer actions, minute ticker, test hook
  main.js     boot: binds UI effects for the state layer, wires listeners, loads data, first render
```

### Dependency rules (enforced by `npm run check`)
- A module imports only from its own layer or a lower one: `core → domain → platform → state → ui → app → main.js`.
- `core` and `domain` never touch `document`, `window`, `location`, `localStorage`, `navigator` or timers, so they run unchanged in Node.
- `state` never imports `ui` or `app`. It reaches the UI through three ports (`render`, `toast`, `closeStatusMenu`) in `state/effects.js`, which `main.js` binds at boot.
- Inside `ui`: `dom`/`icons` ← `theme`/`components` ← `overlays` ← `views` ← `render.js`. Views may only read `overlays/booking-state.js`.
- Nothing imports `app/` except `main.js`. No import cycles, no default exports, no barrel files, every import uses a relative path with `.js`. JS and CSS files stay under 350 lines.

`scripts/check.mjs` parses every module, walks the import graph (layer rules plus cycle detection), greps `core`/`domain` for browser globals and checks file sizes, that `index.html` has no inline styles, and that `package.json` has no dependencies.

## State, commits and undo
- `state/store.js` holds one `state` object (`data`: clients, appointments, reminders, id counters; `ui`: route, shown day, filters) plus `transient` UI state that is never saved.
- Data changes only through `commit(label, mutator, opts)` in `state/history.js`: it snapshots the data for undo, runs the mutator, saves, renders and shows a toast (with Undo when the change is undoable). Undo restores the snapshot, so there is exactly one level of undo.
- `state/persistence.js` saves a versioned snapshot to `localStorage` (`clinic-demo:v1`) and reloads it only if it is valid for today (`domain/data-check.js`). Otherwise it regenerates the seeded sample data. Storage errors never break the app, and a `storage` event adopts changes made in another tab.
- Domain rules take a full context (`appointments`, `clients`, `today`, `nowMin`). `state/rules.js` fills it from the current data and clock, which keeps the UI and the `window.clinicDemo` test hook simple.

## Rendering
`ui/render.js` rebuilds the navigation state and the current view from `state`. Each view renders inside its own try/catch, and a failing view shows an error card instead of a blank page. After rendering it restores focus by element id, keeps the grid's scroll position, and briefly highlights the changed item (unless reduced motion is on). All data reaches the DOM through `textContent`/`setAttribute`; the only `innerHTML` is the constant SVG icon set.

## Tests
- `tests/unit/` (`npm test`, `node:test`, no dependencies) covers `core` and `domain`: date maths across month, year, leap-day and DST boundaries, formatting, lane layout, every booking validation message, overlaps, the status-transition table, generator determinism and day shape, search, client totals, the reminder template and stats formulas.
- `tests/e2e/` (`npm run test:e2e`, Python Playwright) runs against a local server. `acceptance.py` and `acceptance_edge.py` cover the product's acceptance criteria (booking, conflicts, undo, shortcuts, search, reminders, stats, persistence, reset, themes, midnight rollover). `design_layout.py` checks layout behaviour. `regression_booking.py` and `regression_ui.py` lock in specific fixes: dialogs, focus, keyboard guards, phone layout, tab sync and robustness. `screenshots.py` regenerates `docs/screenshots/`.
- `scripts/run-e2e.mjs` starts `scripts/serve.mjs` on port 4173, runs every suite and stops the server.
