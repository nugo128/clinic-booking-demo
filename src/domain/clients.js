// Client naming, search, sorting and per-client statistics.
import { digitsOnly, normalize } from '../core/strings.js';

/**
 * "First Last", or "Unknown client".
 * @param {import('./types.js').Client|null|undefined} c
 * @returns {string}
 */
export const clientName = (c) => c ? c.firstName + ' ' + c.lastName : 'Unknown client';

/**
 * Per-client visits (done), no-shows, spend, last visit and next appointment.
 * @param {import('./types.js').AppData} data
 * @param {string} today
 * @param {number} nowMin
 * @returns {Map<string, {visits: number, noShows: number, spend: number, lastVisit: import('./types.js').Appointment|null, next: import('./types.js').Appointment|null}>}
 */
export function clientStats(data, today, nowMin) {
  const m = new Map();
  for (const c of data.clients) m.set(c.id, { visits: 0, noShows: 0, spend: 0, lastVisit: null, next: null });
  for (const a of data.appointments) {
    const st = m.get(a.clientId); if (!st) continue;
    if (a.status === 'done') {
      st.visits++; st.spend += a.price;
      if (!st.lastVisit || a.date > st.lastVisit.date || (a.date === st.lastVisit.date && a.start > st.lastVisit.start)) st.lastVisit = a;
    } else if (a.status === 'no_show') st.noShows++;
    if (isUpcoming(a, today, nowMin)) {
      if (!st.next || a.date < st.next.date || (a.date === st.next.date && a.start < st.next.start)) st.next = a;
    }
  }
  return m;
}

/**
 * Search match on first/last/"first last" (case- and accent-insensitive) or 3+ phone digits.
 * @param {import('./types.js').Client} c
 * @param {string} q
 * @returns {boolean}
 */
export function clientMatches(c, q) {
  const nq = normalize(q).replace(/\s+/g, ' ');
  if (!nq) return true;
  const f = normalize(c.firstName), l = normalize(c.lastName);
  if (f.includes(nq) || l.includes(nq) || (f + ' ' + l).includes(nq)) return true;
  const dq = digitsOnly(q);
  return dq.length >= 3 && digitsOnly(c.phone).includes(dq);
}

/**
 * Copy sorted by last name, then first name.
 * @param {import('./types.js').Client[]} arr
 * @returns {import('./types.js').Client[]}
 */
export const sortClients = (arr) => arr.slice().sort((a, b) =>
  a.lastName.localeCompare(b.lastName, 'en', { sensitivity: 'base' }) || a.firstName.localeCompare(b.firstName, 'en', { sensitivity: 'base' }));

/** Longest first or last name accepted by the booking form. */
export const NAME_MAX = 60;

/**
 * Normalise a US phone to its 10 digits (a leading country code 1 is dropped); null if it isn't 10 digits.
 * @param {unknown} s
 * @returns {string|null}
 */
export function normPhone(s) {
  let digits = digitsOnly(s);
  if (digits.length === 11 && digits[0] === '1') digits = digits.slice(1);
  return digits.length === 10 ? digits : null;
}

/**
 * Display format for 10 digits: (415) 555-0142.
 * @param {string} digits
 * @returns {string}
 */
export const formatPhone = (digits) => '(' + digits.slice(0, 3) + ') ' + digits.slice(3, 6) + '-' + digits.slice(6);

/**
 * Upcoming for a client: confirmed or checked in, and not yet over (checked-in today always counts).
 * @param {import('./types.js').Appointment} a
 * @param {string} today
 * @param {number} nowMin
 * @returns {boolean}
 */
export function isUpcoming(a, today, nowMin) {
  return (a.status === 'confirmed' || a.status === 'checked_in') &&
    (a.date > today || (a.date === today && (a.status === 'checked_in' || a.start + a.duration > nowMin)));
}
