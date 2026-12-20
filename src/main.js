// Entry module: binds UI effects for the state layer, wires listeners, loads data and renders (boot only).
import { todayStr } from './platform/clock.js';
import { mqDesk, mqWide, mqXL } from './platform/media.js';
import { store, THEME_KEY } from './platform/storage.js';
import { bindEffects } from './state/effects.js';
import { loadData, save } from './state/persistence.js';
import { state, transient } from './state/store.js';
import { errorCard } from './ui/components/error-card.js';
import { byId } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { fillStaticSelects, saveBooking } from './ui/overlays/booking-dialog.js';
import { onDialogClose } from './ui/overlays/dialog.js';
import { closeStatusMenu, menuState } from './ui/overlays/status-menu.js';
import { toast } from './ui/overlays/toast.js';
import { render } from './ui/render.js';
import { applyTheme } from './ui/theme.js';
import { drawCharts } from './ui/views/stats-view.js';
import { doReset, syncFromOtherTab } from './app/actions.js';
import { exposeDebugApi } from './app/debug-api.js';
import { onChange, onClick, onFocusOut, onInput, onKeydown } from './app/events.js';
import { parseRoute } from './app/router.js';
import { startClock } from './app/ticker.js';

function init() {
  bindEffects({ render, toast, closeStatusMenu });
  for (const el of document.querySelectorAll('[data-icon]')) el.replaceChildren(icon(el.dataset.icon));
  applyTheme(store.get(THEME_KEY) || 'system');
  const loaded = loadData();
  state.data = loaded.data;
  state.anchorDate = loaded.anchorDate;
  state.ui.viewDate = todayStr();
  transient.today = todayStr();
  save();
  state.storageOk = store.ok;
  parseRoute();
  fillStaticSelects();

  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('focusout', onFocusOut);
  window.addEventListener('storage', syncFromOtherTab);
  document.addEventListener('toggle', (e) => {
    if (!e.target) return;
    if (e.target.id === 'cancelled-details') state.ui.showCancelledOpen = e.target.open;
    if (e.target.id === 'earlier-details') state.ui.showEarlierOpen = e.target.open;
  }, true);
  document.addEventListener('scroll', (e) => { if (menuState.open && !byId('status-menu').contains(e.target)) closeStatusMenu(true); }, true);
  byId('booking-form').addEventListener('submit', (e) => { e.preventDefault(); saveBooking(); });
  byId('confirm-form').addEventListener('submit', (e) => { e.preventDefault(); doReset(); });
  for (const id of ['booking-dialog', 'confirm-dialog', 'shortcuts-dialog']) byId(id).addEventListener('close', onDialogClose);
  window.addEventListener('hashchange', () => {
    const prev = state.ui.route, prevClient = state.ui.clientId, prevY = window.scrollY;
    closeStatusMenu(false);
    parseRoute();
    if (state.ui.route === 'today' && prev !== 'today') transient.scrollPending = true;
    render({ focusFallback: false });
    if (prev !== state.ui.route) window.scrollTo(0, 0);
    else if (state.ui.route === 'clients' && !mqDesk.matches) {
      // Below 1100px list and detail are separate screens: open a client at the top
      // And bring the list back where it was.
      if (!prevClient && state.ui.clientId) { transient.clientListY = prevY; window.scrollTo(0, 0); }
      else if (prevClient && !state.ui.clientId) window.scrollTo(0, transient.clientListY || 0);
      else if (prevClient !== state.ui.clientId) window.scrollTo(0, 0);
    }
    // If the focused control vanished with the old screen, move focus to the new heading.
    const view = byId('view');
    if ((prev !== state.ui.route || prevClient !== state.ui.clientId) && !view.contains(document.activeElement) && !document.activeElement.closest('.app-nav')) {
      const t = view.querySelector('h2');
      if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
    }
  });
  const onLayout = () => { closeStatusMenu(false); transient.scrollPending = state.ui.route === 'today'; render({ focusFallback: false }); };
  mqWide.addEventListener('change', onLayout);
  mqDesk.addEventListener('change', onLayout);
  mqXL.addEventListener('change', onLayout);
  let rt = null;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      closeStatusMenu(false);
      if (state.ui.route !== 'stats') return;
      const el = document.querySelector('[data-chart]');
      if (el && el.dataset.w !== String(Math.max(260, Math.floor(el.clientWidth)))) drawCharts();
    }, 120);
  });

  exposeDebugApi();

  render({ focusFallback: false });
  if (loaded.refreshed) toast.show('Sample data refreshed for today');
  startClock();
}

try {
  init();
} catch (err) {
  console.error(err);
  const v = byId('view');
  if (v) v.replaceChildren(errorCard());
}
