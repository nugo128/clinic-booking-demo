// Status changes and reminder bookkeeping as undoable commits.
import { dtStr } from '../core/dates.js';
import { clientName } from '../domain/clients.js';
import { DOC, SVC } from '../domain/constants.js';
import { makeReminder } from '../domain/reminders.js';
import { nowDT, nowMinutes, todayStr } from '../platform/clock.js';
import { effects } from './effects.js';
import { commit } from './history.js';
import { canTransition } from './rules.js';
import { getAppt, getClient, nextId, transient } from './store.js';

function ensureReminder(data, appt) {
  if (data.reminders.some((r) => r.appointmentId === appt.id)) return;
  const now = nowDT();
  if (dtStr(appt.date, appt.start) <= now) return;
  data.reminders.push(makeReminder(nextId('r'), appt, now));
}

/**
 * Validate and commit a status change (undoable). When not allowed, reports through opts.onError
 * (e.g. inline in an open dialog) or an error toast.
 * @param {string} id
 * @param {import('../domain/types.js').Status} to
 * @param {{focusFallback?: string, onError?: (msg: string) => void}} [opts]
 * @returns {boolean}
 */
export function performStatusChange(id, to, opts) {
  const o = opts || {};
  const a = getAppt(id);
  if (!a) return false;
  const res = canTransition(a, to);
  if (!res.ok) {
    const msg = transitionError(a, res);
    if (o.onError) o.onError(msg); else effects.toast.show(msg, { error: true });
    return false;
  }
  const name = clientName(getClient(a.clientId));
  const from = a.status;
  const label = {
    checked_in: from === 'done' ? name + ' reopened as checked in' : name + ' checked in',
    done: name + ' marked as done',
    no_show: name + ' marked as no-show',
    cancelled: 'Appointment cancelled · ' + name,
    confirmed: from === 'cancelled' ? 'Appointment restored · ' + name : name + ' set back to confirmed'
  }[to];
  const today = todayStr(), nowMin = nowMinutes();
  const fallback = to === 'cancelled' ? (o.focusFallback || 'new-booking') : 'appt-' + id + '-status';
  return commit(label, (data) => {
    const x = data.appointments.find((y) => y.id === id);
    transient.changedId = to === 'cancelled' ? null : 'appt-' + id;
    x.status = to;
    x.updatedAt = nowDT();
    if (to === 'checked_in') {
      if (!(from === 'done' && x.arrivedAt != null)) x.arrivedAt = x.date === today ? nowMin : (x.arrivedAt != null ? x.arrivedAt : x.start - 5);
    } else if (to !== 'done') x.arrivedAt = null;
    if (to === 'confirmed' && from === 'cancelled') ensureReminder(data, x);
  }, { renderOpts: { focusFallback: fallback } });
}

function transitionError(a, res) {
  if (res.reason === 'overlap') return "Can't change status: " + DOC[a.doctorId].short + ' is already booked then.';
  if (res.reason === 'started') return "Can't restore: this time has already passed.";
  if (res.reason === 'not-today') return 'Only today\'s appointments can be checked in.';
  if (res.reason === 'not-started') return "This appointment hasn't started yet.";
  return "That status change isn't allowed right now.";
}

/**
 * Restore a cancelled appointment, applying an edited doctor/service/date/time in the same
 * undoable step. The overlap and "already passed" checks run against the new slot.
 * @param {string} id
 * @param {{doctorId: string, serviceId: string, date: string, start: number, notes: string, clientId: string}} changes
 * @param {{onError?: (msg: string) => void}} [opts]
 * @returns {boolean}
 */
export function restoreWithChanges(id, changes, opts) {
  const o = opts || {};
  const a = getAppt(id);
  if (!a || a.status !== 'cancelled') return false;
  const svc = SVC[changes.serviceId];
  const cand = Object.assign({}, a, changes, { duration: svc.duration, price: svc.price });
  const res = canTransition(cand, 'confirmed');
  if (!res.ok) {
    const msg = transitionError(cand, res);
    if (o.onError) o.onError(msg); else effects.toast.show(msg, { error: true });
    return false;
  }
  const now = nowDT();
  return commit('Appointment restored · ' + clientName(getClient(cand.clientId)), (data) => {
    const x = data.appointments.find((y) => y.id === id);
    Object.assign(x, changes, { duration: svc.duration, price: svc.price, status: 'confirmed', arrivedAt: null, updatedAt: now });
    transient.changedId = 'appt-' + id;
    for (const r of data.reminders) if (r.appointmentId === id && r.status === 'pending') r.scheduledAt = makeReminder(r.id, x, now).scheduledAt;
    if (!data.reminders.some((r) => r.appointmentId === id && r.status === 'pending')) {
      if (dtStr(x.date, x.start) > now) data.reminders.push(makeReminder(nextId('r'), x, now));
    }
  }, { renderOpts: { focusFallback: 'appt-' + id + '-status' } });
}
