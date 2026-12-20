// Weekly stats view and chart drawing.
import { fmtDateShort, fmtHour, fmtMD, fmtMDY, fmtMoney, PCT } from '../../core/format.js';
import { computeStats, weekRange } from '../../domain/stats.js';
import { state, transient } from '../../state/store.js';
import { chartColumns, chartRevenue } from '../components/charts.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';

/**
 * Weekly stats view (charts are drawn after insertion by drawCharts).
 * @returns {HTMLElement}
 */
export function renderStats() {
  const ui = state.ui, today = transient.today;
  const range = weekRange(today, ui.statsWeek);
  const st = computeStats(state.data, range);
  transient.stats = st;
  const sameYear = range.from.slice(0, 4) === range.to.slice(0, 4);
  const rangeText = (sameYear ? fmtMD(range.from) : fmtMDY(range.from)) + ' – ' + fmtMDY(range.to);
  const wrap = h('div', { class: 'stats' },
    h('div', { class: 'view-head' },
      h('div', { style: { flex: '1 1 260px', 'min-width': '0' } },
        h('h2', { class: 'view-title', id: 'stats-title', text: 'Weekly stats' }),
        h('p', { class: 'week-range', id: 'week-range', text: rangeText })),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Week' },
        h('button', { type: 'button', id: 'week-this', 'data-action': 'stats-week', 'data-id': 'this', 'aria-pressed': String(ui.statsWeek === 'this') }, 'This week'),
        h('button', { type: 'button', id: 'week-last', 'data-action': 'stats-week', 'data-id': 'last', 'aria-pressed': String(ui.statsWeek === 'last') }, 'Last week'))));
  // A tinted icon chip leads each KPI label.
  const chip = (ic, tone) => h('span', { class: 'kpi-chip tone-' + tone, 'aria-hidden': 'true' }, icon(ic));
  const kpi = (label, value, sub, ic, tone) => h('div', { class: 'card kpi' }, h('dt', null, chip(ic, tone), label), h('dd', null, value, sub ? h('small', { text: sub }) : null));
  wrap.appendChild(h('dl', { class: 'kpis' },
    kpi('Bookings', String(st.bookings), 'excludes cancellations', 'calendar', 'blue'),
    kpi('No-show rate', st.noShowRate == null ? '—' : PCT.format(st.noShowRate), st.noShowRate == null ? 'nothing to count yet' : st.noShows + ' of ' + (st.doneCount + st.noShows) + ' past visits', 'xCircle', 'rose'),
    kpi('Cancellations', String(st.cancellations), st.bookings + st.cancellations ? PCT.format(st.cancellations / (st.bookings + st.cancellations)) + ' of all booked visits' : 'nothing booked yet', 'slash', 'amber'),
    h('div', { class: 'card kpi' }, h('dt', null, chip('chart', 'green'), 'Revenue'),
      h('dd', { id: 'kpi-revenue' },
        h('span', { class: 'rev-main' }, h('span', { text: 'Done ' }), fmtMoney(st.revenueDone)),
        h('span', { class: 'sr-only', 'aria-hidden': 'true', text: ' · ' }),
        h('span', { class: 'rev-sub' }, 'Projected ' + fmtMoney(st.revenueProjected)),
        h('span', { class: 'track', 'aria-hidden': 'true' }, h('i', { style: { width: (st.revenueProjected ? Math.round(st.revenueDone / st.revenueProjected * 100) : 0) + '%' } }))))));

  const busiest = st.hours.reduce((m, x) => x.count > m.count ? x : m, { hour: null, count: 0 });
  const chartCard = (id, title, sub, extra, wide) => h('section', { class: 'card chart-card' + (wide ? ' wide' : ''), 'aria-labelledby': id + '-title' },
    h('h3', { id: id + '-title', text: title }), sub, h('div', { class: 'chart', id: 'chart-' + id, 'data-chart': id }), extra);
  const dataTable = (caption, head, rows) => h('details', { class: 'data-fold' }, h('summary', null, 'Show data'),
    h('div', { class: 'table-wrap' }, h('table', { class: 'data' }, h('caption', { class: 'sr-only', text: caption }),
      h('thead', null, h('tr', null, head.map((t, i) => h('th', { scope: 'col', class: i ? 'r' : null, text: t })))),
      h('tbody', null, rows.map((r) => h('tr', null, r.map((v, i) => h('td', { class: i ? 'r' : null, text: String(v) }))))))));

  wrap.appendChild(h('div', { class: 'charts' },
    chartCard('bookings', 'Bookings per day', h('p', { class: 'chart-sub', text: 'Appointments not cancelled, Monday to Sunday' }), dataTable('Bookings per day', ['Day', 'Bookings'], st.days.map((d) => [fmtDateShort(d.date), d.count]))),
    chartCard('hours', 'Busiest hours', h('p', { class: 'chart-sub' }, busiest.count ? h('b', null, h('i', { 'aria-hidden': 'true' }), 'Busiest: ' + fmtHour(busiest.hour) + ' (' + busiest.count + ')') : 'No bookings this week'),
      dataTable('Bookings by start hour', ['Hour', 'Bookings'], st.hours.map((x) => [fmtHour(x.hour), x.count]))),
    chartCard('revenue', 'Revenue by service', h('div', { class: 'legend' },
      h('span', null, h('i', { style: { background: 'var(--primary)' } }), 'Done'),
      h('span', null, h('i', { class: 'proj' }), 'Projected (booked, not yet done)')),
    dataTable('Revenue by service', ['Service', 'Done', 'Projected'], st.services.map((x) => [x.name, fmtMoney(x.done), fmtMoney(x.projected)])), true)));
  return wrap;
}

/**
 * Draw every [data-chart] SVG at its container width.
 * @returns {void}
 */
export function drawCharts() {
  const st = transient.stats; if (!st) return;
  for (const el of document.querySelectorAll('[data-chart]')) {
    const w = Math.max(260, Math.floor(el.clientWidth));
    el.dataset.w = String(w);
    let svg;
    if (el.dataset.chart === 'bookings') svg = chartColumns(w, st.days.map((d) => ({ label: d.label, value: d.count, title: fmtDateShort(d.date) + ': ' + d.count })), null,
      'Bookings per day: ' + st.days.map((d) => d.label + ' ' + d.count).join(', '));
    else if (el.dataset.chart === 'hours') {
      const max = Math.max(0, ...st.hours.map((x) => x.count));
      svg = chartColumns(w, st.hours.map((x) => ({ label: w >= 440 ? fmtHour(x.hour) : (x.hour % 12 || 12) + (x.hour < 12 ? 'a' : 'p'), value: x.count, title: fmtHour(x.hour) + ': ' + x.count })), max > 0 ? max : null,
        'Bookings by start hour: ' + st.hours.map((x) => fmtHour(x.hour) + ' ' + x.count).join(', ') + (max ? '. Busiest ' + st.hours.filter((x) => x.count === max).map((x) => fmtHour(x.hour)).join(', ') : ''));
    } else svg = chartRevenue(w, st.services);
    el.replaceChildren(svg);
  }
}
