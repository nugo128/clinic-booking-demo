// New/edit booking dialog: fields, time options, validation display, save.
import { addDays, dtStr, isDateStr } from '../../core/dates.js';
import { fmtDateShort, fmtMoney, fmtTime, fmtWeekday } from '../../core/format.js';
import { normalize } from '../../core/strings.js';
import { clientMatches, clientName, formatPhone, normPhone, sortClients } from '../../domain/clients.js';
import { DOC, DOCTORS, hoursFor, SERVICES, SLOT, SVC } from '../../domain/constants.js';
import { makeReminder } from '../../domain/reminders.js';
import { BOOKING_HORIZON_DAYS, findConflict, isBlocking, MOVABLE } from '../../domain/rules.js';
import { nowDT, nowMinutes, todayStr } from '../../platform/clock.js';
import { performStatusChange, restoreWithChanges } from '../../state/actions.js';
import { commit } from '../../state/history.js';
import { validateBooking } from '../../state/rules.js';
import { getAppt, getClient, nextId, state, transient } from '../../state/store.js';
import { statusPill } from '../components/status-pill.js';
import { byId, h } from '../dom.js';
import { icon } from '../icons.js';
import { bk } from './booking-state.js';
import { closeDialog, openDialog } from './dialog.js';

export const BK_FIELDS = ['bk-client', 'bk-first', 'bk-last', 'bk-phone', 'bk-service', 'bk-doctor', 'bk-date', 'bk-time', 'bk-notes'];

/**
 * Fill the service and doctor selects once at boot.
 * @returns {void}
 */
export function fillStaticSelects() {
  byId('bk-service').replaceChildren(h('option', { value: '', text: 'Choose a service' }),
    ...SERVICES.map((x) => h('option', { value: x.id, text: x.name + ' · ' + x.duration + ' min · ' + fmtMoney(x.price) })));
  byId('bk-doctor').replaceChildren(h('option', { value: '', text: 'Choose a doctor' }),
    ...DOCTORS.map((d) => h('option', { value: d.id, text: d.name + ' — ' + d.specialty })));
}

/**
 * Selected client mode radio.
 * @returns {'existing'|'new'}
 */
export function clientMode() { return byId('bk-mode-new').checked ? 'new' : 'existing'; }

/**
 * Show the existing- or new-client fields.
 * @returns {void}
 */
export function syncClientMode() {
  const isNew = clientMode() === 'new';
  byId('bk-existing').hidden = isNew;
  byId('bk-new').hidden = !isNew;
}

/**
 * Rebuild the client list from the filter text.
 * @returns {void}
 */
export function buildClientOptions() {
  const sel = byId('bk-client');
  const q = byId('bk-client-filter').value;
  const list = sortClients(state.data.clients).filter((c) => clientMatches(c, q));
  sel.replaceChildren(...list.map((c) => h('option', { value: c.id, text: c.lastName + ', ' + c.firstName + ' — ' + c.phone })));
  if (!list.length) sel.appendChild(h('option', { value: '', disabled: true, text: 'No matching clients' }));
  // Auto-pick a single match only when creating a booking with no client chosen yet.
  if (!bk.id && !bk.clientId && list.length === 1 && normalize(q)) bk.clientId = list[0].id;
  if (bk.clientId && list.some((c) => c.id === bk.clientId)) sel.value = bk.clientId;
  else sel.selectedIndex = -1;
  updatePicked();
}

/**
 * Update the "Selected: …" line.
 * @returns {void}
 */
export function updatePicked() {
  let p = byId('bk-client-picked');
  if (!p) { p = h('p', { id: 'bk-client-picked', class: 'hint', style: { 'font-size': '14px' } }); byId('bk-existing').appendChild(p); }
  const c = bk.clientId && getClient(bk.clientId);
  p.textContent = c ? 'Selected: ' + clientName(c) + ' · ' + c.phone : 'No client selected yet.';
  p.style.color = c ? 'var(--ink)' : 'var(--muted)';
}

/**
 * Rebuild time options for the chosen date/doctor/service, marking busy and past slots.
 * @param {number|null} [desired]
 * @returns {void}
 */
export function buildTimeOptions(desired) {
  const sel = byId('bk-time');
  const date = byId('bk-date').value;
  const svc = SVC[byId('bk-service').value];
  const docId = byId('bk-doctor').value;
  const cur = desired !== undefined ? desired : (sel.value === '' ? null : Number(sel.value));
  const opts = [h('option', { value: '', text: isDateStr(date) ? 'Choose a time' : 'Choose a date first' })];
  const hint = byId('bk-time-hint');
  if (isDateStr(date)) {
    const { open, close } = hoursFor(date);
    const dur = svc ? svc.duration : SLOT;
    const today = todayStr(), nowMin = nowMinutes();
    const status = bk.status || 'confirmed';
    let seen = false;
    for (let m = open; m + dur <= close; m += SLOT) {
      let label = fmtTime(m);
      const past = date < today || (date === today && m < nowMin);
      const busy = DOC[docId] && isBlocking(status) && !!findConflict({ id: bk.id || '__new__', doctorId: docId, date, start: m, duration: dur, status }, state.data.appointments);
      if (past) label += ' — past'; else if (busy) label += ' — busy';
      if (m === cur) seen = true;
      opts.push(h('option', { value: String(m), text: label }));
    }
    if (cur != null && !seen) opts.push(h('option', { value: String(cur), text: fmtTime(cur) + ' — outside opening hours' }));
    hint.textContent = 'Open ' + fmtTime(open) + '–' + fmtTime(close) + ' on ' + fmtWeekday(date) + 's.' + (svc ? ' ' + svc.name + ' takes ' + svc.duration + ' min.' : '');
  } else hint.textContent = '';
  sel.replaceChildren(...opts);
  sel.value = cur != null ? String(cur) : '';
}

function clearErrors() {
  const box = byId('bk-errors');
  box.hidden = true; box.replaceChildren();
  for (const f of BK_FIELDS) clearFieldError(f);
}

/**
 * Clear one field error and its aria-invalid.
 * @param {string} f
 * @returns {void}
 */
export function clearFieldError(f) {
  const el = byId(f), er = byId(f + '-error');
  if (el) el.removeAttribute('aria-invalid');
  if (er) { er.hidden = true; er.textContent = ''; }
}

function showErrors(errors) {
  clearErrors();
  const byField = new Map();
  for (const e of errors) if (!byField.has(e.field)) byField.set(e.field, e.message);
  for (const [f, msg] of byField) {
    const el = byId(f), er = byId(f + '-error');
    if (el) el.setAttribute('aria-invalid', 'true');
    if (er) { er.replaceChildren(icon('alert'), h('span', { text: msg })); er.hidden = false; }
  }
  const box = byId('bk-errors');
  box.replaceChildren(
    h('h3', { text: byField.size === 1 ? 'Fix 1 field to save' : 'Fix ' + byField.size + ' fields to save' }),
    h('ul', null, errors.map((e) => h('li', null, h('a', { href: '#' + e.field, 'data-action': 'focus-field', 'data-id': e.field, text: e.message })))));
  box.hidden = false;
  const first = BK_FIELDS.find((f) => byField.has(f));
  const el = first && byId(first);
  if (el) {
    el.focus({ preventScroll: true });
    // Keep the summary in view; only scroll further if the field itself would be hidden.
    const body = box.closest('.dlg-body');
    body.scrollTop = 0;
    const fr = el.getBoundingClientRect(), br = body.getBoundingClientRect();
    if (fr.bottom > br.bottom) el.scrollIntoView({ block: 'nearest' });
  }
}

/**
 * Open the booking dialog: new (optionally prefilled) or edit by id.
 * @param {{id?: string, clientId?: string, doctorId?: string, date?: string, start?: number, serviceId?: string, newClient?: boolean}} [opts]
 * @returns {void}
 */
export function openBooking(opts) {
  const o = opts || {};
  const today = todayStr();
  const a = o.id ? getAppt(o.id) : null;
  bk.id = a ? a.id : null;
  bk.status = a ? a.status : null;
  bk.dirty = false;
  bk.returnFocusId = null;
  bk.clientId = a ? a.clientId : (o.clientId || null);
  byId('bk-title').textContent = a ? 'Edit booking' : 'New booking';
  byId('bk-save').textContent = a ? 'Save changes' : 'Save booking';
  byId('bk-mode-existing').checked = true;
  byId('bk-mode-new').checked = false;
  syncClientMode();
  byId('bk-client-filter').value = '';
  for (const f of ['bk-first', 'bk-last', 'bk-phone']) byId(f).value = '';
  buildClientOptions();
  byId('bk-service').value = a ? a.serviceId : (o.serviceId || '');
  byId('bk-doctor').value = a ? a.doctorId : (o.doctorId || (state.ui.doctorFilter !== 'all' ? state.ui.doctorFilter : ''));
  const dateEl = byId('bk-date');
  dateEl.max = addDays(today, BOOKING_HORIZON_DAYS);
  if (a) { dateEl.removeAttribute('min'); dateEl.value = a.date; }
  else {
    dateEl.min = today;
    // Once today's last slot has passed, default to the next day.
    const firstOpen = hoursFor(today).close - SLOT >= nowMinutes() ? today : addDays(today, 1);
    const base = o.date || (state.ui.route === 'today' && state.ui.viewDate >= firstOpen ? state.ui.viewDate : firstOpen);
    dateEl.value = base;
  }
  buildTimeOptions(a ? a.start : (o.start != null ? o.start : null));
  byId('bk-notes').value = a ? (a.notes || '') : '';
  updateNotesCount();
  const statusRow = byId('bk-status-row');
  if (a) {
    statusRow.hidden = false;
    byId('bk-status').replaceChildren(statusPill(a.status, { button: true, id: 'bk-status-btn', apptId: a.id, who: clientName(getClient(a.clientId)) }));
  } else statusRow.hidden = true;
  transient.selectedApptId = a ? a.id : null;
  for (const el of document.querySelectorAll('.appt.is-selected')) el.classList.remove('is-selected');
  if (a && byId('appt-' + a.id)) { const blk = byId('appt-' + a.id).closest('.appt'); if (blk) blk.classList.add('is-selected'); }
  // Only confirmed (or cancelled, for Restore) visits can change doctor, date or time.
  const locked = !!a && !MOVABLE.has(a.status);
  for (const f of ['bk-doctor', 'bk-date', 'bk-time']) byId(f).disabled = locked;
  byId('bk-move-hint').hidden = !locked;
  // Cancel appointment only where the transition exists (Confirmed).
  byId('bk-cancel-appt').hidden = !a || a.status !== 'confirmed';
  byId('bk-restore').hidden = !a || a.status !== 'cancelled';
  clearErrors();
  if (o.newClient) { byId('bk-mode-new').checked = true; byId('bk-mode-existing').checked = false; syncClientMode(); }
  openDialog('booking-dialog', o.newClient ? 'bk-first' : 'bk-client-filter');
}

/**
 * Update the notes character counter.
 * @returns {void}
 */
export function updateNotesCount() { byId('bk-notes-count').textContent = byId('bk-notes').value.length + ' / 300'; }

function readDraft() {
  const t = byId('bk-time').value;
  return {
    id: bk.id || undefined,
    clientMode: clientMode(),
    clientId: bk.clientId,
    firstName: byId('bk-first').value, lastName: byId('bk-last').value, phone: byId('bk-phone').value,
    serviceId: byId('bk-service').value, doctorId: byId('bk-doctor').value,
    date: byId('bk-date').value, start: t === '' ? null : Number(t),
    notes: byId('bk-notes').value.trim()
  };
}

/**
 * Validate and save the booking form (create or edit).
 * @returns {void}
 */
export function saveBooking() {
  const d = readDraft();
  const res = validateBooking(d);
  if (!res.ok) { showErrors(res.errors); return; }
  const svc = SVC[d.serviceId];
  const isNew = !bk.id;
  let newApptId = null;
  let who;
  if (d.clientMode === 'new') who = d.firstName.trim() + ' ' + d.lastName.trim();
  else who = clientName(getClient(d.clientId));
  const label = isNew ? 'Booked ' + who + ' · ' + fmtDateShort(d.date) + ', ' + fmtTime(d.start) : 'Appointment updated';
  if (state.ui.route === 'today') {
    const prev = bk.id ? getAppt(bk.id) : null;
    if (isNew || (prev && prev.date !== d.date)) { state.ui.viewDate = d.date; transient.scrollToMin = d.start; }
    if (state.ui.doctorFilter !== 'all' && state.ui.doctorFilter !== d.doctorId) state.ui.doctorFilter = 'all';
  }
  const now = nowDT();
  commit(label, (data) => {
    let clientId = d.clientId;
    if (d.clientMode === 'new') {
      const c = { id: nextId('c'), firstName: d.firstName.trim(), lastName: d.lastName.trim(), phone: formatPhone(normPhone(d.phone)), email: '', birthYear: null, createdAt: todayStr() };
      data.clients.push(c);
      clientId = c.id;
    }
    if (isNew) {
      const a = { id: nextId('a'), clientId, doctorId: d.doctorId, serviceId: d.serviceId, date: d.date, start: d.start, duration: svc.duration, price: svc.price, status: 'confirmed', notes: d.notes, arrivedAt: null, createdAt: now, updatedAt: now };
      data.appointments.push(a);
      newApptId = a.id;
      transient.changedId = 'appt-' + a.id;
      data.reminders.push(makeReminder(nextId('r'), a, now));
    } else {
      const a = data.appointments.find((x) => x.id === bk.id);
      const moved = a.date !== d.date || a.start !== d.start;
      const wasTime = dtStr(a.date, a.start);
      transient.changedId = 'appt-' + a.id;
      Object.assign(a, { clientId, doctorId: d.doctorId, serviceId: d.serviceId, date: d.date, start: d.start, duration: svc.duration, price: svc.price, notes: d.notes, updatedAt: now });
      if (moved) {
        const pending = data.reminders.filter((r) => r.appointmentId === a.id && r.status === 'pending');
        for (const r of pending) r.scheduledAt = makeReminder(r.id, a, now).scheduledAt;
        // The old reminder was already sent for the old time, so queue one for the new time.
        if (!pending.length && dtStr(a.date, a.start) > now && wasTime !== dtStr(a.date, a.start) && a.status === 'confirmed') data.reminders.push(makeReminder(nextId('r'), a, now));
      }
    }
  });
  bk.returnFocusId = newApptId && byId('appt-' + newApptId) ? 'appt-' + newApptId : (bk.id && byId('appt-' + bk.id) ? 'appt-' + bk.id : null);
  bk.dirty = false;
  closeDialog('booking-dialog');
}

/**
 * Report a failed status change inside the open booking dialog (the page behind it is inert).
 * @param {string} msg
 * @returns {void}
 */
export function showDialogError(msg) {
  clearErrors();
  const box = byId('bk-errors');
  box.replaceChildren(h('h3', { text: "Couldn't change the status" }), h('p', { text: msg }));
  box.hidden = false;
  box.closest('.dlg-body').scrollTop = 0;
  box.focus();
}

/**
 * Restore from the edit dialog. If the doctor, service, date or time were changed, validate them
 * and restore at the new slot in one step; otherwise a plain status change.
 * @returns {boolean} true when the appointment was restored
 */
export function restoreFromDialog() {
  const a = getAppt(bk.id);
  if (!a) return false;
  const d = readDraft();
  const changed = d.doctorId !== a.doctorId || d.serviceId !== a.serviceId || d.date !== a.date || d.start !== a.start || d.notes !== (a.notes || '') || (d.clientMode === 'existing' && d.clientId !== a.clientId);
  if (!changed) return performStatusChange(a.id, 'confirmed', { onError: showDialogError });
  const res = validateBooking(d);
  if (!res.ok) { showErrors(res.errors); return false; }
  if (d.clientMode !== 'existing') { showDialogError('Save the new client first, then restore.'); return false; }
  return restoreWithChanges(a.id, { doctorId: d.doctorId, serviceId: d.serviceId, date: d.date, start: d.start, notes: d.notes, clientId: d.clientId }, { onError: showDialogError });
}
