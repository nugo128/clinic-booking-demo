// SMS reminder text and time helpers.
import { addDays, dtStr } from '../core/dates.js';
import { fmtDateShort, fmtTime } from '../core/format.js';
import { CLINIC_PHONE, DOC, SVC } from './constants.js';

/**
 * SMS reminder text for an appointment.
 * @param {import('./types.js').Reminder} rem
 * @param {import('./types.js').Appointment} appt
 * @param {import('./types.js').Client} client
 * @returns {string}
 */
export function reminderMessage(rem, appt, client) {
  const svc = SVC[appt.serviceId], doc = DOC[appt.doctorId];
  return 'Hi ' + client.firstName + ', this is a reminder of your ' + (svc ? svc.sms : 'appointment') + ' with ' +
    (doc ? 'Dr. ' + doc.last : 'your doctor') + ' on ' + fmtDateShort(appt.date) + ' at ' + fmtTime(appt.start) +
    '. Reply C to confirm or call ' + CLINIC_PHONE + '. Linden Street Clinic';
}

/**
 * Later of two 'YYYY-MM-DDTHH:MM' strings.
 * @param {string} a
 * @param {string} b
 * @returns {string}
 */
export const maxDT = (a, b) => (a > b ? a : b);

/**
 * New pending SMS reminder for an appointment: 24 h before it, but never earlier than now.
 * @param {string} id
 * @param {import('./types.js').Appointment} appt
 * @param {string} now  local 'YYYY-MM-DDTHH:MM'
 * @returns {import('./types.js').Reminder}
 */
export function makeReminder(id, appt, now) {
  return { id, appointmentId: appt.id, channel: 'sms', status: 'pending', scheduledAt: maxDT(dtStr(addDays(appt.date, -1), appt.start), now), sentAt: null, error: null, attemptedAt: null };
}

/**
 * A reminder can be sent (or retried) only while its appointment is live and still ahead.
 * @param {import('./types.js').Reminder} rem
 * @param {import('./types.js').Appointment} appt
 * @param {string} now  local 'YYYY-MM-DDTHH:MM'
 * @returns {boolean}
 */
export function canSendReminder(rem, appt, now) {
  return (rem.status === 'pending' || rem.status === 'failed') && appt.status !== 'cancelled' && dtStr(appt.date, appt.start) > now;
}

/**
 * Pending and already past its scheduled time (sending is manual in this demo).
 * @param {import('./types.js').Reminder} rem
 * @param {string} now
 * @returns {boolean}
 */
export const isOverdue = (rem, now) => rem.status === 'pending' && rem.scheduledAt <= now;
