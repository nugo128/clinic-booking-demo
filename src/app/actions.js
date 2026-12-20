// User actions that span layers: change day, send reminder, reset demo.
import { isDateStr } from '../core/dates.js';
import { digitsOnly } from '../core/strings.js';
import { clientName } from '../domain/clients.js';
import { canSendReminder, reminderMessage } from '../domain/reminders.js';
import { isValidData } from '../domain/data-check.js';
import { generateData } from '../domain/generator.js';
import { nowDT, nowMinutes, todayStr } from '../platform/clock.js';
import { store, STORE_KEY } from '../platform/storage.js';
import { commit, undo } from '../state/history.js';
import { save } from '../state/persistence.js';
import { getAppt, getClient, getRem, state, transient } from '../state/store.js';
import { byId } from '../ui/dom.js';
import { closeDialog } from '../ui/overlays/dialog.js';
import { closeStatusMenu } from '../ui/overlays/status-menu.js';
import { toast } from '../ui/overlays/toast.js';
import { render } from '../ui/render.js';

/**
 * Simulate sending one SMS reminder: "Sending…" for 700 ms, then sent, or failed for an invalid phone.
 * @param {string} id
 * @returns {void}
 */
export function sendReminder(id) {
  const r = getRem(id);
  const appt = r && getAppt(r.appointmentId);
  if (!r || !appt || transient.sending.has(id) || !canSendReminder(r, appt, nowDT())) return;
  transient.sending.add(id);
  render();
  sendTimers.set(id, setTimeout(() => {
    sendTimers.delete(id);
    transient.sending.delete(id);
    const rem = getRem(id);
    const a = rem && getAppt(rem.appointmentId);
    // The data may have changed while "Sending…" (undo, cancel, reset): re-check before committing.
    if (!rem || !a || !canSendReminder(rem, a, nowDT())) { render(); return; }
    const c = getClient(a.clientId);
    const bad = !c || digitsOnly(c.phone).length < 10;
    const now = nowDT();
    // Focus: if the row leaves the current filter, move to the next row's button.
    const btns = Array.from(document.querySelectorAll('[data-action="rem-send"]'));
    const idx = btns.findIndex((b) => b.dataset.id === id);
    const next = btns[idx + 1] || btns[idx - 1];
    commit(bad ? 'Sending failed: Invalid phone number' : 'Reminder sent to ' + clientName(c), (data) => {
      const x = data.reminders.find((y) => y.id === id);
      transient.changedId = 'rem-' + id;
      if (bad) { x.status = 'failed'; x.error = 'Invalid phone number'; x.attemptedAt = now; x.sentAt = null; }
      else { x.status = 'sent'; x.sentAt = now; x.error = null; }
      x.text = reminderMessage(x, a, c); // what was actually sent, even if the visit moves later
    }, { undoable: false, error: bad, renderOpts: { focusFallback: next ? next.id : 'reminders-title' } });
  }, 700));
}

/** In-flight simulated sends, so reset/undo can cancel them. */
const sendTimers = new Map();

/**
 * Cancel every in-flight simulated send.
 * @returns {void}
 */
export function cancelSends() {
  for (const t of sendTimers.values()) clearTimeout(t);
  sendTimers.clear();
  transient.sending.clear();
}

/**
 * Undo, cancelling in-flight sends; when triggered from the toast, put focus back where the change was made.
 * @returns {void}
 */
export function undoWithFocus() {
  const fromToast = !!(document.activeElement && document.activeElement.closest('.toasts'));
  const target = toast.undoFocusId;
  if (!state.undo) return;
  cancelSends();
  undo();
  if (fromToast) ((target && byId(target)) || byId('main')).focus({ preventScroll: true });
}

/**
 * Regenerate the sample data for today, clear undo and persisted edits, then re-render.
 * @returns {void}
 */
export function doReset() {
  store.remove(STORE_KEY);
  const today = todayStr();
  state.data = generateData(today, nowMinutes());
  state.anchorDate = today;
  state.undo = null;
  cancelSends();
  Object.assign(state.ui, { viewDate: today, doctorFilter: 'all', clientQuery: '', reminderFilter: 'pending', reminderLimit: 50, statsWeek: 'this', showCancelledOpen: false });
  transient.scrollPending = true;
  save();
  closeDialog('confirm-dialog');
  render();
  toast.show('Demo data reset');
}

/**
 * Show another day on the Today view and scroll it to the relevant time.
 * @param {string} d
 * @returns {void}
 */
export function setViewDate(d) {
  if (!isDateStr(d)) return;
  state.ui.viewDate = d;
  transient.scrollPending = true;
  closeStatusMenu(false);
  render();
}

/**
 * Another tab saved its changes (localStorage 'storage' event): adopt them instead of later
 * overwriting them with this tab's stale copy. Undo is cleared because its snapshot is stale.
 * @param {StorageEvent} e
 * @returns {void}
 */
export function syncFromOtherTab(e) {
  if (e.key !== STORE_KEY || !e.newValue) return;
  let parsed;
  try { parsed = JSON.parse(e.newValue); } catch { return; }
  if (!parsed || parsed.version !== 1 || parsed.anchorDate !== state.anchorDate || !isValidData(parsed.data)) return;
  cancelSends();
  state.data = parsed.data;
  state.undo = null;
  render({ focusFallback: false });
  toast.show('Updated with changes from another tab');
}
