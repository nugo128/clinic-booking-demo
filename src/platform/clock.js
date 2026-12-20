// Clock: real or faked by ?now= (keeps running from it); local today and minutes.
import { dateStr, dtStr, parseLocalDateTime } from '../core/dates.js';
import { QS } from './query.js';

/* Fake clock: ?now=YYYY-MM-DDTHH:MM (local). The clock keeps running from it. */
const CLOCK_OFFSET = (() => {
  const d = parseLocalDateTime(QS.now); // out-of-range values (25:00, 02-30) are ignored
  return d ? d.getTime() - Date.now() : 0;
})();

/**
 * Current time, shifted by ?now= when present.
 * @returns {Date}
 */
export const getNow = () => new Date(Date.now() + CLOCK_OFFSET);

/**
 * Today's local date 'YYYY-MM-DD'.
 * @returns {string}
 */
export const todayStr = () => dateStr(getNow());

/**
 * Minutes since local midnight.
 * @returns {number}
 */
export const nowMinutes = () => { const d = getNow(); return d.getHours() * 60 + d.getMinutes(); };

/**
 * Now as local 'YYYY-MM-DDTHH:MM'.
 * @returns {string}
 */
export const nowDT = () => dtStr(todayStr(), nowMinutes());
