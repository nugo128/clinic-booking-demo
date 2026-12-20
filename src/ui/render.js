// Top-level render: nav + current view with per-view error isolation, focus/scroll restore, change highlight.
import { todayStr } from '../platform/clock.js';
import { state, transient } from '../state/store.js';
import { errorCard } from './components/error-card.js';
import { renderNav } from './components/nav.js';
import { byId } from './dom.js';
import { renderClients } from './views/clients-view.js';
import { renderReminders } from './views/reminders-view.js';
import { drawCharts, renderStats } from './views/stats-view.js';
import { renderToday, scheduleInitialScroll } from './views/today/today-view.js';

/**
 * Render nav + current view (each view isolated by try/catch), then restore focus and scroll.
 * @param {{focusFallback?: string|false}} [opts]
 * @returns {void}
 */
export function render(opts) {
  const o = opts || {};
  const view = byId('view');
  const active = document.activeElement;
  const activeId = active && active !== document.body && active.id && (view.contains(active) || active.closest('.app-nav')) ? active.id : null;
  let sel = null;
  if (activeId && active.tagName === 'INPUT') { try { sel = [active.selectionStart, active.selectionEnd]; } catch (e) { sel = null; } }
  const gs = byId('grid-scroll');
  const prevGrid = gs ? { top: gs.scrollTop, left: gs.scrollLeft, date: gs.dataset.date } : null;

  transient.today = todayStr();
  try { renderNav(); } catch (e) { console.error(e); }
  let content;
  try {
    const r = state.ui.route;
    content = r === 'clients' ? renderClients() : r === 'reminders' ? renderReminders() : r === 'stats' ? renderStats() : renderToday();
  } catch (e) {
    console.error(e);
    content = errorCard();
  }
  view.replaceChildren(content);
  if (state.ui.route === 'stats') { try { drawCharts(); } catch (e) { console.error(e); } }

  if (transient.changedId) {
    const el = byId(transient.changedId);
    const target = el && (el.closest('.appt, .agenda-card') || el);
    if (target) target.classList.add('just-changed');
    transient.changedId = null;
  }

  const ngs = byId('grid-scroll');
  if (state.ui.route === 'today') {
    if (transient.scrollPending || transient.scrollToMin != null) {
      try { scheduleInitialScroll(); } catch (e) { console.error(e); } // never break the render
    }
    else if (ngs && prevGrid && prevGrid.date === ngs.dataset.date) { ngs.scrollTop = prevGrid.top; ngs.scrollLeft = prevGrid.left; }
  }

  if (activeId && (!document.activeElement || document.activeElement === document.body || !document.body.contains(active))) {
    const el = byId(activeId) || (o.focusFallback && byId(o.focusFallback)) || null;
    if (el) {
      el.focus({ preventScroll: true });
      if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* ignore */ } }
    } else if (o.focusFallback !== false) {
      const t = view.querySelector('h2');
      if (t) { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); }
    }
  }
}
