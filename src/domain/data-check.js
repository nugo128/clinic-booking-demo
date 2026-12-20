// Structural validation of stored data before it is trusted (old formats, hand edits, tampering).
import { isDateStr } from '../core/dates.js';
import { DOC, STATUS_LABEL, SVC } from './constants.js';

const num = (id, prefix) => (typeof id === 'string' && id[0] === prefix && /^\d+$/.test(id.slice(1)) ? Number(id.slice(1)) : NaN);
const maxNum = (list, prefix) => list.reduce((m, x) => Math.max(m, num(x.id, prefix)), 0);
const isDT = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && isDateStr(s.slice(0, 10));
const unique = (list) => new Set(list.map((x) => x.id)).size === list.length;

/**
 * True when every record has the fields the views rely on, ids are unique and nextId is past every id.
 * @param {unknown} d
 * @returns {boolean}
 */
export function isValidData(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.clients) || !Array.isArray(d.appointments) || !Array.isArray(d.reminders) || !d.nextId) return false;
  const okClient = (c) => c && !Number.isNaN(num(c.id, 'c')) && typeof c.firstName === 'string' && typeof c.lastName === 'string' && typeof c.phone === 'string';
  const okAppt = (a) => a && !Number.isNaN(num(a.id, 'a')) && SVC[a.serviceId] && DOC[a.doctorId] && STATUS_LABEL[a.status] && isDateStr(a.date) &&
    Number.isInteger(a.start) && Number.isInteger(a.duration) && a.duration > 0 && typeof a.price === 'number';
  const clientIds = new Set(d.clients.map((c) => c && c.id));
  const apptIds = new Set(d.appointments.map((a) => a && a.id));
  const okRem = (r) => r && !Number.isNaN(num(r.id, 'r')) && apptIds.has(r.appointmentId) && ['pending', 'sent', 'failed'].includes(r.status) && isDT(r.scheduledAt);
  if (!d.clients.every(okClient) || !d.appointments.every(okAppt) || !d.reminders.every(okRem)) return false;
  if (!d.appointments.every((a) => clientIds.has(a.clientId))) return false;
  if (!unique(d.clients) || !unique(d.appointments) || !unique(d.reminders)) return false;
  const n = d.nextId;
  return [n.c, n.a, n.r].every(Number.isInteger) && n.c > maxNum(d.clients, 'c') && n.a > maxNum(d.appointments, 'a') && n.r > maxNum(d.reminders, 'r');
}
