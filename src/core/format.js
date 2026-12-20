// en-US display formatting for dates, times, money and counts.
import { pad2, parseDate, splitDT } from './dates.js';

const DTF = {
  long: new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
  short: new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
  md: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }),
  mdy: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
  wd: new Intl.DateTimeFormat('en-US', { weekday: 'long' }),
  wdShort: new Intl.DateTimeFormat('en-US', { weekday: 'short' })
};

/**
 * Format a date string as "Sunday, December 20, 2026" (en-US).
 * @param {string} s
 * @returns {string}
 */
export const fmtDateLong = (s) => DTF.long.format(parseDate(s));     // Sunday, December 20, 2026

/**
 * Format a date string as "Mon, Dec 21" (en-US).
 * @param {string} s
 * @returns {string}
 */
export const fmtDateShort = (s) => DTF.short.format(parseDate(s));   // Mon, Dec 21

/**
 * Format a date string as "Dec 21" (en-US).
 * @param {string} s
 * @returns {string}
 */
export const fmtMD = (s) => DTF.md.format(parseDate(s));             // Dec 21

/**
 * Format a date string as "Dec 21, 2026" (en-US).
 * @param {string} s
 * @returns {string}
 */
export const fmtMDY = (s) => DTF.mdy.format(parseDate(s));           // Dec 21, 2026

/**
 * Format a date string as "Monday" (en-US).
 * @param {string} s
 * @returns {string}
 */
export const fmtWeekday = (s) => DTF.wd.format(parseDate(s));        // Monday

/**
 * Format a date string as "Mon" (en-US).
 * @param {string} s
 * @returns {string}
 */
export const fmtWeekdayShort = (s) => DTF.wdShort.format(parseDate(s));

const MONEY = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/**
 * Whole-dollar USD, e.g. "$1,005".
 * @param {number} n
 * @returns {string}
 */
export const fmtMoney = (n) => MONEY.format(n || 0);

export const PCT = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Split minutes into 12-hour parts.
 * @param {number} min
 * @returns {{h: number, m: number, ap: string, hm: string}}
 */
export function timeParts(min) {
  const h24 = Math.floor(min / 60) % 24, m = min % 60;
  const ap = h24 < 12 ? 'AM' : 'PM';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return { h, m, ap, hm: h + ':' + pad2(m) };
}

/**
 * "9:30 AM".
 * @param {number} min
 * @returns {string}
 */
export const fmtTime = (min) => { const p = timeParts(min); return p.hm + ' ' + p.ap; };   // 9:30 AM

/**
 * "9:30" (no AM/PM).
 * @param {number} min
 * @returns {string}
 */
export const fmtTimeShort = (min) => timeParts(min).hm;                                      // 9:30

/**
 * Time range sharing the meridiem when possible: "9:30–10:15 AM", "11:30 AM–12:15 PM".
 * @param {number} a
 * @param {number} b
 * @returns {string}
 */
export function fmtRange(a, b) {                                                            // 9:30–10:15 AM
  const pa = timeParts(a), pb = timeParts(b);
  return pa.ap === pb.ap ? pa.hm + '–' + pb.hm + ' ' + pb.ap : pa.hm + ' ' + pa.ap + '–' + pb.hm + ' ' + pb.ap;
}

/**
 * Whole hour label, "10 AM".
 * @param {number} h
 * @returns {string}
 */
export const fmtHour = (h) => { const p = timeParts(h * 60); return p.h + ' ' + p.ap; };     // 10 AM

/**
 * 'YYYY-MM-DDTHH:MM' as "Dec 19, 9:31 AM".
 * @param {string} s
 * @returns {string}
 */
export function fmtDTShort(s) {                                                             // Dec 19, 9:31 AM
  const { date, min } = splitDT(s);
  return fmtMD(date) + ', ' + fmtTime(min);
}

/**
 * "1 visit" / "3 visits".
 * @param {number} n
 * @param {string} one
 * @param {string} [many]
 * @returns {string}
 */
export const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
