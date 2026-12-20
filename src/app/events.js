// Delegated click/keydown/input/change handlers and keyboard shortcuts.
import { addDays, isDateStr } from '../core/dates.js';
import { nowMinutes, todayStr } from '../platform/clock.js';
import { store, THEME_KEY } from '../platform/storage.js';
import { performStatusChange } from '../state/actions.js';
import { state, transient } from '../state/store.js';
import { byId } from '../ui/dom.js';
import { BK_FIELDS, buildClientOptions, buildTimeOptions, clearFieldError, clientMode, openBooking, restoreFromDialog, showDialogError, syncClientMode, updateNotesCount, updatePicked } from '../ui/overlays/booking-dialog.js';
import { bk } from '../ui/overlays/booking-state.js';
import { closeDialog, openDialog } from '../ui/overlays/dialog.js';
import { closeStatusMenu, handleMenuKey, menuState, openStatusMenu, selectStatus } from '../ui/overlays/status-menu.js';
import { toast } from '../ui/overlays/toast.js';
import { render } from '../ui/render.js';
import { applyTheme, THEMES } from '../ui/theme.js';
import { updateClientResults } from '../ui/views/clients-view.js';
import { drawCharts } from '../ui/views/stats-view.js';
import { sendReminder, setViewDate, undoWithFocus } from './actions.js';
import { goRoute, ROUTES } from './router.js';

function guardClicks() { transient.clickGuardUntil = Date.now() + 400; }

function isTyping(el) {
  if (!el) return false;
  const t = el.tagName;
  return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || el.isContentEditable;
}

/**
 * Document-level click handler; routes by data-action / element id.
 * @param {Event} e
 * @returns {void}
 */
export function onClick(e) {
  const t = e.target;
  // The second click of a double-click must not hit the control that replaced the first one.
  if (e.detail > 1 && Date.now() < transient.clickGuardUntil) return;
  if (t instanceof HTMLDialogElement) {
    // Backdrop click (the dialog's own box is fully covered by its content).
    const r = t.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside && !(t.id === 'booking-dialog' && bk.dirty)) t.close();
    return;
  }
  if (menuState.open && !t.closest('#status-menu') && !(menuState.pillId && t.closest('#' + CSS.escape(menuState.pillId)))) {
    closeStatusMenu(!t.closest('button, a, input, select, textarea, summary, [data-action]'));
  }
  const el = t.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action, id = el.dataset.id;
  switch (action) {
    case 'theme': {
      const next = THEMES[(THEMES.indexOf(transient.theme) + 1) % THEMES.length];
      applyTheme(next); store.set(THEME_KEY, next);
      if (state.ui.route === 'stats') drawCharts();
      break;
    }
    case 'reset': openDialog('confirm-dialog', 'cf-keep'); break;
    case 'shortcuts': openDialog('shortcuts-dialog', 'sc-close'); break;
    case 'close-dialog': closeDialog(id); break;
    case 'undo': undoWithFocus(); break;
    case 'toast-close': toast.hide(); break;
    case 'prev-day': setViewDate(addDays(state.ui.viewDate, -1)); break;
    case 'next-day': setViewDate(addDays(state.ui.viewDate, 1)); break;
    case 'go-today': setViewDate(todayStr()); break;
    case 'new-booking': openBooking({}); break;
    case 'filter-doctor': state.ui.doctorFilter = id; render(); break;
    case 'open-appt': openBooking({ id }); break;
    case 'status-menu':
      if (menuState.open && menuState.apptId === id) closeStatusMenu(true);
      else { closeStatusMenu(false); openStatusMenu(el, id); }
      break;
    case 'status-set': guardClicks(); selectStatus(id, el.dataset.to); break;
    case 'main-action': {
      // Enter/Space pressed twice lands on the re-rendered button (Check in → Done). A keyboard
      // Activation (detail 0) on the same appointment within 1 s of the last one is ignored; mouse
      // Double-clicks are covered by guardClicks() above, deliberate mouse clicks are not delayed.
      const g = transient.lastAction;
      if (e.detail === 0 && g && g.id === id && Date.now() < g.until) break;
      transient.lastAction = { id, until: Date.now() + 1000 };
      guardClicks();
      performStatusChange(id, el.dataset.to);
      break;
    }
    case 'slot': {
      const start = Number(el.dataset.start);
      const date = state.ui.viewDate, today = todayStr();
      if (date < today || (date === today && start < nowMinutes())) break;
      openBooking({ doctorId: el.dataset.doctor, date, start });
      break;
    }
    case 'restore': guardClicks(); performStatusChange(id, 'confirmed', { focusFallback: 'new-booking' }); break;
    case 'clear-search': state.ui.clientQuery = ''; render(); { const s1 = byId('client-search'); if (s1) s1.focus(); } break;
    case 'book-client': openBooking({ clientId: id }); break;
    case 'book-new-client': openBooking({ newClient: true }); break;
    case 'rem-filter': state.ui.reminderFilter = id; state.ui.reminderLimit = 50; render(); break;
    case 'rem-more': {
      const before = document.querySelectorAll('.rem-list > li').length;
      state.ui.reminderLimit += 50; render();
      const items = document.querySelectorAll('.rem-list > li');
      const firstNew = items[before];
      if (firstNew) { const b = firstNew.querySelector('button'); (b || firstNew).focus(); }
      break;
    }
    case 'rem-send': sendReminder(id); break;
    case 'stats-week': state.ui.statsWeek = id; render(); break;
    case 'focus-field': e.preventDefault(); { const f = byId(id); if (f) f.focus(); } break;
    case 'bk-cancel-appt': {
      const apptId = bk.id;
      guardClicks();
      if (performStatusChange(apptId, 'cancelled', { onError: showDialogError })) { bk.dirty = false; bk.returnFocusId = 'new-booking'; closeDialog('booking-dialog'); }
      break;
    }
    case 'bk-restore': {
      const apptId = bk.id;
      guardClicks();
      if (restoreFromDialog()) { bk.dirty = false; bk.returnFocusId = byId('appt-' + apptId) ? 'appt-' + apptId : null; closeDialog('booking-dialog'); }
      break;
    }
    default: break;
  }
}

/**
 * Document-level keydown (shortcuts, menu keys, undo) handler; routes by data-action / element id.
 * @param {KeyboardEvent} e
 * @returns {void}
 */
export function onKeydown(e) {
  if (menuState.open && byId('status-menu').contains(e.target)) { handleMenuKey(e); return; }
  if (menuState.open && e.key === 'Escape') { e.preventDefault(); closeStatusMenu(true); return; }
  const t = e.target;
  if (t && t.id === 'bk-client-filter' && (e.key === 'Enter' || e.key === 'ArrowDown')) {
    e.preventDefault();
    const sel = byId('bk-client');
    if (sel.options.length && !sel.options[0].disabled) {
      if (sel.selectedIndex < 0) { sel.selectedIndex = 0; bk.clientId = sel.value; updatePicked(); }
      sel.focus();
    }
    return;
  }
  if (t && t.id === 'client-search' && e.key === 'Escape' && t.value) { e.preventDefault(); state.ui.clientQuery = ''; render(); return; }
  const typing = isTyping(t);
  const dialogOpen = !!document.querySelector('dialog[open]');
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
    if (!typing && !dialogOpen) { e.preventDefault(); undoWithFocus(); }
    return;
  }
  if (typing || dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return;
  switch (e.key) {
    case 'n': e.preventDefault(); openBooking({}); break;
    case 't': e.preventDefault(); state.ui.viewDate = todayStr(); transient.scrollPending = true; goRoute('today'); break;
    case '[': if (state.ui.route === 'today') { e.preventDefault(); setViewDate(addDays(state.ui.viewDate, -1)); } break;
    case ']': if (state.ui.route === 'today') { e.preventDefault(); setViewDate(addDays(state.ui.viewDate, 1)); } break;
    case '1': case '2': case '3': case '4': e.preventDefault(); goRoute(ROUTES[Number(e.key) - 1]); break;
    case '/': {
      e.preventDefault();
      if (state.ui.route !== 'clients' || state.ui.clientId) { location.hash = '#clients'; }
      setTimeout(() => { const s2 = byId('client-search'); if (s2) { s2.focus(); s2.select(); } }, 0);
      break;
    }
    case '?': e.preventDefault(); openDialog('shortcuts-dialog', 'sc-close'); break;
    default: break;
  }
}

/**
 * Document-level input handler; routes by data-action / element id.
 * @param {Event} e
 * @returns {void}
 */
export function onInput(e) {
  const t = e.target;
  if (t.id === 'client-search') {
    state.ui.clientQuery = t.value;
    if (!e.isComposing && !updateClientResults()) render();
    return;
  }
  if (t.closest && t.closest('#booking-form')) {
    bk.dirty = true;
    if (t.id === 'bk-client-filter') { buildClientOptions(); return; }
    if (t.id === 'bk-notes') updateNotesCount();
    if (t.id && BK_FIELDS.includes(t.id)) clearFieldError(t.id);
  }
}

/**
 * Document-level change handler; routes by data-action / element id.
 * @param {Event} e
 * @returns {void}
 */
export function onChange(e) {
  const t = e.target;
  if (t.id === 'date-jump') {
    const v = t.value;
    if (isDateStr(v) && v >= '2000-01-01' && v <= '2100-12-31' && v !== state.ui.viewDate) setViewDate(v);
    return;
  }
  if (!t.closest || !t.closest('#booking-form')) return;
  bk.dirty = true;
  if (t.name === 'bk-client-mode') {
    syncClientMode(); clearFieldError('bk-client');
    const f = byId(clientMode() === 'new' ? 'bk-first' : 'bk-client-filter'); if (f) f.focus();
    return;
  }
  if (t.id === 'bk-client') { bk.clientId = t.value || null; updatePicked(); clearFieldError('bk-client'); }
  if (t.id === 'bk-date' || t.id === 'bk-doctor' || t.id === 'bk-service') buildTimeOptions();
  if (t.id && BK_FIELDS.includes(t.id)) clearFieldError(t.id);
}

/**
 * Focus leaving a field: the "Go to date" box snaps back to the shown day if it holds an unusable date.
 * @param {FocusEvent} e
 * @returns {void}
 */
export function onFocusOut(e) {
  const t = e.target;
  if (t && t.id === 'date-jump' && t.value !== state.ui.viewDate) t.value = state.ui.viewDate;
}
