// Weekly KPIs and chart series.
import { addDays, weekdayIdx } from '../core/dates.js';
import { fmtWeekdayShort } from '../core/format.js';
import { SERVICES } from './constants.js';

/**
 * Monday–Sunday range containing today (this) or today−7 (last).
 * @param {string} today
 * @param {'this'|'last'} which
 * @returns {{from: string, to: string}}
 */
export function weekRange(today, which) {
  const base = which === 'last' ? addDays(today, -7) : today;
  const mon = addDays(base, -((weekdayIdx(base) + 6) % 7));
  return { from: mon, to: addDays(mon, 6) };
}

/**
 * KPIs and chart series for a week.
 * @param {import('./types.js').AppData} data
 * @param {{from: string, to: string}} range
 * @returns {object}
 */
export function computeStats(data, range) {
  const inWeek = data.appointments.filter((a) => a.date >= range.from && a.date <= range.to);
  const live = inWeek.filter((a) => a.status !== 'cancelled');
  const done = inWeek.filter((a) => a.status === 'done');
  const noShow = inWeek.filter((a) => a.status === 'no_show');
  const projectedSet = inWeek.filter((a) => a.status === 'done' || a.status === 'checked_in' || a.status === 'confirmed');
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(range.from, i);
    days.push({ date: d, label: fmtWeekdayShort(d), count: live.filter((a) => a.date === d).length });
  }
  const hours = [];
  for (let hr = 8; hr < 18; hr++) hours.push({ hour: hr, count: live.filter((a) => Math.floor(a.start / 60) === hr).length });
  const services = SERVICES.map((sv) => ({
    id: sv.id, name: sv.name,
    done: done.filter((a) => a.serviceId === sv.id).reduce((t, a) => t + a.price, 0),
    projected: projectedSet.filter((a) => a.serviceId === sv.id).reduce((t, a) => t + a.price, 0)
  })).filter((x) => x.projected > 0).sort((a, b) => b.projected - a.projected || a.name.localeCompare(b.name));
  const denom = done.length + noShow.length;
  return {
    bookings: live.length,
    cancellations: inWeek.length - live.length,
    noShowRate: denom ? noShow.length / denom : null,
    noShows: noShow.length, doneCount: done.length,
    revenueDone: done.reduce((t, a) => t + a.price, 0),
    revenueProjected: projectedSet.reduce((t, a) => t + a.price, 0),
    days, hours, services
  };
}
