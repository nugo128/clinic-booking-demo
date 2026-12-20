// Booking rules: overlaps, validation messages, status transitions (pure; time comes in via ctx).
import { addDays, isDateStr, parseTimeInput } from '../core/dates.js';
import { fmtRange, fmtTime, fmtWeekday } from '../core/format.js';
import { digitsOnly } from '../core/strings.js';
import { clientName, NAME_MAX, normPhone } from './clients.js';
import { BLOCKING, DOC, hoursFor, SLOT, SVC } from './constants.js';

/**
 * End time in minutes.
 * @param {import('./types.js').Appointment} a
 * @returns {number}
 */
export const apptEnd = (a) => a.start + a.duration;

/**
 * Confirmed, checked-in and done occupy the slot; no-show and cancelled free it.
 * @param {string} status
 * @returns {boolean}
 */
export const isBlocking = (status) => BLOCKING.has(status);

/**
 * Same doctor and date, both blocking, different ids, and the time ranges intersect (back-to-back is fine).
 * @param {import('./types.js').Appointment} a
 * @param {import('./types.js').Appointment} b
 * @returns {boolean}
 */
export function overlaps(a, b) {
  return !!a && !!b && a.doctorId === b.doctorId && a.date === b.date && isBlocking(a.status) && isBlocking(b.status) &&
    a.id !== b.id && a.start < b.start + b.duration && b.start < a.start + a.duration;
}

/**
 * Date before today, or today with start <= now.
 * @param {import('./types.js').Appointment} a
 * @param {string} today
 * @param {number} nowMin
 * @returns {boolean}
 */
export function hasStarted(a, today, nowMin) {
  return a.date < today || (a.date === today && a.start <= nowMin);
}

/**
 * First appointment that overlaps the candidate, or null.
 * @param {import('./types.js').Appointment} candidate
 * @param {import('./types.js').Appointment[]} appointments
 * @returns {import('./types.js').Appointment|null}
 */
export function findConflict(candidate, appointments) {
  for (const b of appointments) if (overlaps(candidate, b)) return b;
  return null;
}

/**
 * Normalise a full rule context (the state layer supplies current data and clock).
 * @param {import('./types.js').RuleCtx} ctx
 * @returns {import('./types.js').RuleCtx}
 */
export function ruleCtx(ctx) {
  return { appointments: ctx.appointments, clients: ctx.clients, today: ctx.today, nowMin: ctx.nowMin };
}

/** How far ahead bookings may be made. */
export const BOOKING_HORIZON_DAYS = 365;

/** Statuses whose doctor, date or time may change in the edit dialog (cancelled: so Restore can follow a move). */
export const MOVABLE = new Set(['confirmed', 'cancelled']);

/**
 * Validate a booking draft; messages are the exact user-facing texts, keyed by form field id.
 * @param {import('./types.js').BookingDraft} draft
 * @param {import('./types.js').RuleCtx} ctx
 * @returns {{ok: boolean, errors: Array<{field: string, message: string}>}}
 */
export function validateBooking(draft, ctx) {
  const c = ruleCtx(ctx);
  const d = draft || {};
  const errors = [];
  const add = (field, message) => errors.push({ field, message });
  const original = d.id ? c.appointments.find((a) => a.id === d.id) || null : null;
  const isEdit = !!original;
  const mode = d.clientMode || (d.clientId ? 'existing' : (d.firstName || d.lastName || d.phone) ? 'new' : 'existing');

  let client = null;
  if (mode === 'existing') {
    client = c.clients.find((x) => x.id === d.clientId) || null;
    if (!client) add('bk-client', 'Choose a client.');
  } else {
    const first = String(d.firstName || '').trim(), last = String(d.lastName || '').trim(), phone = String(d.phone || '').trim();
    if (!first) add('bk-first', 'Enter first name.');
    else if (first.length > NAME_MAX) add('bk-first', 'Keep the first name under ' + NAME_MAX + ' characters.');
    if (!last) add('bk-last', 'Enter last name.');
    else if (last.length > NAME_MAX) add('bk-last', 'Keep the last name under ' + NAME_MAX + ' characters.');
    if (!phone) add('bk-phone', 'Enter a phone number.');
    else {
      const digits = normPhone(phone);
      if (!digits) add('bk-phone', 'Enter a valid 10-digit phone number.');
      else {
        const dup = c.clients.find((x) => digitsOnly(x.phone) === digits);
        if (dup) add('bk-phone', 'A client with this phone already exists: ' + clientName(dup) + '.');
      }
    }
    client = { id: '__new__', firstName: first, lastName: last };
  }
  const svc = SVC[d.serviceId] || null;
  const doc = DOC[d.doctorId] || null;
  const date = isDateStr(d.date) ? d.date : null;
  const start = parseTimeInput(d.start);
  if (!svc) add('bk-service', 'Choose a service.');
  if (!doc) add('bk-doctor', 'Choose a doctor.');
  if (!date) add('bk-date', 'Choose a date.');
  if (start == null || start % SLOT !== 0 || start < 0 || start >= 1440) add('bk-time', 'Choose a time.');

  if (svc && doc && !doc.serviceIds.includes(svc.id)) add('bk-service', doc.name + " doesn't offer " + svc.name + '.');

  if (date && start != null && start % SLOT === 0 && start >= 0 && start < 1440) {
    const { open, close } = hoursFor(date);
    const dur = svc ? svc.duration : SLOT;
    let timeOk = true;
    if (start < open) { add('bk-time', 'Outside working hours (' + fmtTime(open) + '–' + fmtTime(close) + ' on ' + fmtWeekday(date) + ').'); timeOk = false; }
    else if (start + dur > close) { add('bk-time', 'Ends after closing time (' + fmtTime(close) + ').'); timeOk = false; }
    const changedWhen = !isEdit || original.date !== date || original.start !== start;
    // Checked-in, done and no-show visits stay where they happened.
    const moved = isEdit && (changedWhen || (doc && original.doctorId !== doc.id));
    if (moved && !MOVABLE.has(original.status)) {
      add(original.date !== date ? 'bk-date' : original.start !== start ? 'bk-time' : 'bk-doctor', 'Only confirmed appointments can be moved.');
      timeOk = false;
    }
    if (timeOk && changedWhen && (date < c.today || (date === c.today && start < c.nowMin))) {
      add('bk-time', 'This time has already passed.'); timeOk = false;
    }
    // A mistyped year shouldn't book silently.
    if (timeOk && changedWhen && date > addDays(c.today, BOOKING_HORIZON_DAYS)) {
      add('bk-date', 'Choose a date within the next 12 months.'); timeOk = false;
    }
    const status = isEdit ? original.status : 'confirmed';
    if (timeOk && svc && doc && isBlocking(status)) {
      const cand = { id: isEdit ? original.id : '__new__', doctorId: doc.id, date, start, duration: svc.duration, status };
      const hit = findConflict(cand, c.appointments);
      if (hit) {
        const who = c.clients.find((x) => x.id === hit.clientId);
        add('bk-time', doc.name + ' is already booked ' + fmtRange(hit.start, apptEnd(hit)) + ' with ' + clientName(who) + '.');
      }
    }
  }
  if (d.notes && String(d.notes).length > 300) add('bk-notes', 'Keep notes under 300 characters.');
  return { ok: errors.length === 0, errors };
}

/**
 * canTransition(appt, to, ctx?) -> { ok, reason }
 * Checks the status graph and date conditions. Pass ctx.checkOverlap === true (default) to also
 * run the overlap check for blocking targets.
 */
export const TRANSITIONS = {
  confirmed: ['checked_in', 'done', 'no_show', 'cancelled'],
  checked_in: ['done', 'confirmed'],
  done: ['checked_in'],
  no_show: ['confirmed', 'checked_in'],
  cancelled: ['confirmed']
};

/**
 * Check a status change against the transition table, date conditions and (unless ctx.checkOverlap === false) overlaps.
 * @param {import('./types.js').Appointment} appt
 * @param {import('./types.js').Status} to
 * @param {import('./types.js').RuleCtx} ctx
 * @returns {{ok: boolean, reason: string|null, conflict?: import('./types.js').Appointment}}
 */
export function canTransition(appt, to, ctx) {
  const c = ruleCtx(ctx);
  const checkOverlap = !ctx || ctx.checkOverlap !== false;
  if (!appt || !TRANSITIONS[appt.status] || !TRANSITIONS[appt.status].includes(to)) return { ok: false, reason: 'not-allowed' };
  const isToday = appt.date === c.today;
  const started = hasStarted(appt, c.today, c.nowMin);
  const from = appt.status;
  if (from === 'confirmed' && to === 'checked_in' && !isToday) return { ok: false, reason: 'not-today' };
  if (from === 'confirmed' && (to === 'done' || to === 'no_show') && !started) return { ok: false, reason: 'not-started' };
  if (from === 'no_show' && to === 'checked_in' && !isToday) return { ok: false, reason: 'not-today' };
  if (from === 'cancelled' && to === 'confirmed' && started) return { ok: false, reason: 'started' };
  if (checkOverlap && isBlocking(to) && !isBlocking(from)) {
    const hit = findConflict(Object.assign({}, appt, { status: to }), c.appointments);
    if (hit) return { ok: false, reason: 'overlap', conflict: hit };
  }
  return { ok: true, reason: null };
}

/**
 * Statuses the appointment may move to now (ignoring overlaps).
 * @param {import('./types.js').Appointment} appt
 * @param {import('./types.js').RuleCtx} ctx
 * @returns {import('./types.js').Status[]}
 */
export function allowedTargets(appt, ctx) {
  return (TRANSITIONS[appt.status] || []).filter((to) => canTransition(appt, to, Object.assign({}, ctx, { checkOverlap: false })).ok);
}

/**
 * The one-click action for a block: Check in (confirmed, today) or Done (checked in).
 * @param {import('./types.js').Appointment} appt
 * @param {string} today
 * @returns {{to: import('./types.js').Status, label: string, icon: string}|null}
 */
export function mainActionFor(appt, today) {
  if (appt.status === 'confirmed' && appt.date === today) return { to: 'checked_in', label: 'Check in', icon: 'arrive' };
  if (appt.status === 'checked_in') return { to: 'done', label: 'Done', icon: 'check' };
  return null;
}
