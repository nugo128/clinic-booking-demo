// Local calendar-date helpers on 'YYYY-MM-DD' strings and minutes from midnight (no UTC parsing).

/**
 * Left-pad a number to two digits.
 * @param {number} n
 * @returns {string}
 */
export const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Local calendar date of a Date as 'YYYY-MM-DD' (never toISOString).
 * @param {Date} d
 * @returns {string}
 */
export const dateStr = (d) => String(d.getFullYear()).padStart(4, '0') + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());

/**
 * True for a well-formed 'YYYY-MM-DD' string.
 * @param {unknown} s
 * @returns {boolean}
 */
export const isDateStr = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dateStr(parseDate(s)) === s;

/**
 * Parse 'YYYY-MM-DD' as local midnight (avoids the UTC date-only pitfall).
 * @param {string} s
 * @returns {Date}
 */
export function parseDate(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  const out = new Date(y, m - 1, d);
  out.setFullYear(y); // new Date() maps years 0–99 to 1900–1999
  return out;
}

/**
 * Add calendar days to a date string (month/year/DST safe).
 * @param {string} s
 * @param {number} n
 * @returns {string}
 */
export function addDays(s, n) {
  const [y, m, d] = String(s).split('-').map(Number);
  return dateStr(new Date(y, m - 1, d + n));
}

/**
 * Day of week, 0 = Sunday.
 * @param {string} s
 * @returns {number}
 */
export const weekdayIdx = (s) => parseDate(s).getDay();
/* "YYYY-MM-DDTHH:MM" local date-time strings compare lexicographically */

/**
 * Local 'YYYY-MM-DDTHH:MM' for a date plus minutes; minutes outside 0–1439 roll the date.
 * @param {string} date
 * @param {number} min
 * @returns {string}
 */
export function dtStr(date, min) {
  let day = date, m = min;
  while (m < 0) { m += 1440; day = addDays(day, -1); }
  while (m >= 1440) { m -= 1440; day = addDays(day, 1); }
  return day + 'T' + pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
}

/**
 * Split 'YYYY-MM-DDTHH:MM' into date and minutes from midnight.
 * @param {string} s
 * @returns {{date: string, min: number}}
 */
export function splitDT(s) {
  const [d, t] = String(s).split('T');
  const [hh, mm] = (t || '00:00').split(':').map(Number);
  return { date: d, min: hh * 60 + mm };
}

/**
 * Minutes from a number, a digit string or 'HH:MM'; null when unparseable.
 * @param {unknown} v
 * @returns {number|null}
 */
export function parseTimeInput(v) {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'string') {
    if (/^\d+$/.test(v)) return Number(v);
    const m = /^(\d{1,2}):(\d{2})$/.exec(v);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
  }
  return null;
}

/**
 * Parse a local 'YYYY-MM-DDTHH:MM' (the ?now= switch); null unless every part is in range.
 * @param {unknown} s
 * @returns {Date|null}
 */
export function parseLocalDateTime(s) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(typeof s === 'string' ? s : '');
  if (!m || !isDateStr(m[1]) || +m[2] > 23 || +m[3] > 59) return null;
  const d = parseDate(m[1]);
  d.setHours(+m[2], +m[3], 0, 0);
  return d;
}
