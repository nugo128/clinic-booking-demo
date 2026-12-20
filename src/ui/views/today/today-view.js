// Today view shell, visible-appointment query and initial scroll.
import { fmtDateLong, fmtRange, fmtTime, plural } from '../../../core/format.js';
import { clientName } from '../../../domain/clients.js';
import { DOC, DOCTORS, hoursFor, SLOT, SVC } from '../../../domain/constants.js';
import { apptEnd } from '../../../domain/rules.js';
import { nowMinutes } from '../../../platform/clock.js';
import { mqWide } from '../../../platform/media.js';
import { getClient, state, transient } from '../../../state/store.js';
import { byId, h } from '../../dom.js';
import { icon } from '../../icons.js';
import { renderAgenda } from './agenda.js';
import { monogram, SLOT_PX } from './appointment.js';
import { renderGrid } from './time-grid.js';

/**
 * Scroll the grid so now sits a third down, snapped to a half-hour line (phone: only to a just-booked card).
 * @returns {void}
 */
export function scheduleInitialScroll() {
  const toMin = transient.scrollToMin;
  transient.scrollPending = false;
  transient.scrollToMin = null;
  const date = state.ui.viewDate, today = transient.today, nowMin = nowMinutes();
  const { open, close } = hoursFor(date);
  const list = visibleAppts(date);
  const gs = byId('grid-scroll');
  if (gs) {
    // Y is measured from the first grid line. The result snaps to a half-hour line that sits
    // Just below the sticky doctor header, so the top row and its hour label are never cut.
    const head = gs.querySelector('.grid-head');
    const visH = gs.clientHeight - (head ? head.offsetHeight : 0);
    const yOf = (min) => (min - open) / SLOT * SLOT_PX;
    let y = 0;
    if (toMin != null) y = yOf(toMin) - 2 * SLOT_PX;
    else if (date === today) {
      if (nowMin >= close) y = list.length ? yOf(list[list.length - 1].start) - 4 * SLOT_PX : 0;
      else if (nowMin >= open) y = yOf(nowMin) - visH / 3;
    }
    // Snap to a full hour (4 slots) so the first visible row starts on an hour line.
    const idx = Math.max(0, Math.floor(y / (4 * SLOT_PX)) * 4);
    gs.scrollTop = idx * SLOT_PX;
    return;
  }
  // Phone agenda list: scroll the window.
  // Phone agenda: no auto-scroll on load (finished visits are folded instead);
  // Only bring a just-booked appointment into view.
  let target = null;
  if (toMin != null) target = document.querySelector('.agenda-card[data-start="' + toMin + '"]');
  if (target) {
    const y = target.getBoundingClientRect().top + window.scrollY - window.innerHeight / 3;
    window.scrollTo(0, Math.max(0, y));
  }
}

function visibleAppts(date) {
  const f = state.ui.doctorFilter;
  return state.data.appointments
    .filter((a) => a.date === date && a.status !== 'cancelled' && (f === 'all' || a.doctorId === f))
    .sort((a, b) => a.start - b.start || (a.doctorId < b.doctorId ? -1 : a.doctorId > b.doctorId ? 1 : 0));
}

/**
 * Today view: day bar, filters, grid (>= 640px) or agenda, cancelled list.
 * @returns {HTMLElement}
 */
export function renderToday() {
  const ui = state.ui, today = transient.today, date = ui.viewDate, isToday = date === today;
  const nowMin = nowMinutes();
  const dayAll = state.data.appointments.filter((a) => a.date === date);
  const count = (st) => dayAll.filter((a) => a.status === st).length;
  const wrap = h('div', { class: 'today' });

  wrap.appendChild(h('div', { class: 'daybar' },
    h('div', { class: 'daybar-title' },
      h('h2', { class: 'view-title', id: 'today-title', text: fmtDateLong(date) }),
      isToday ? h('span', { class: 'tag', text: 'Today' }) : null),
    h('div', { class: 'daybar-tools' },
      h('div', { class: 'daynav', role: 'group', 'aria-label': 'Change day' },
        h('button', { type: 'button', class: 'icon-btn', id: 'day-prev', 'data-action': 'prev-day', 'aria-label': 'Previous day' }, icon('chevL')),
        h('button', { type: 'button', class: 'btn', id: 'day-today', 'data-action': 'go-today', disabled: isToday }, 'Today'),
        h('button', { type: 'button', class: 'icon-btn', id: 'day-next', 'data-action': 'next-day', 'aria-label': 'Next day' }, icon('chevR'))),
      h('span', { class: 'date-pick', title: 'Go to date' }, icon('calendar', 'date-ico'), h('input', { type: 'date', id: 'date-jump', 'aria-label': 'Go to date', value: date })),
      h('button', { type: 'button', class: 'btn btn-primary', id: 'new-booking', 'data-action': 'new-booking', title: 'New booking (N)' }, icon('plus'), 'New booking'))));

  const booked = dayAll.filter((a) => a.status !== 'cancelled').length;
  const summary = h('div', { class: 'summary', role: 'group', 'aria-label': 'Day summary' },
    [['booked', 'booked', 'calendar', booked], ['checked_in', 'checked in', 'arrive', count('checked_in')], ['done', 'done', 'checkCircle', count('done')],
      ['no_show', 'no-show', 'xCircle', count('no_show')], ['cancelled', 'cancelled', 'slash', count('cancelled')]]
      .map(([key, label, ic, n]) => h('div', { class: 'summary-item ' + key }, icon(ic), h('b', { text: String(n) }), h('span', { text: label }))));

  const perDoc = (id) => dayAll.filter((a) => a.doctorId === id && a.status !== 'cancelled').length;
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by doctor' },
    h('button', { type: 'button', class: 'chip', id: 'filter-all', 'data-action': 'filter-doctor', 'data-id': 'all', 'aria-pressed': String(ui.doctorFilter === 'all') }, 'All doctors'),
    DOCTORS.map((d) => h('button', { type: 'button', class: 'chip', id: 'filter-' + d.id, 'data-action': 'filter-doctor', 'data-id': d.id, 'aria-pressed': String(ui.doctorFilter === d.id) },
      monogram(d), d.short, h('span', { class: 'chip-count', 'aria-label': plural(perDoc(d.id), 'appointment') }, String(perDoc(d.id))))));
  wrap.appendChild(h('div', { class: 'filterbar' }, chips, summary));

  const list = visibleAppts(date);
  wrap.appendChild(mqWide.matches ? renderGrid(date, list, isToday, nowMin) : renderAgenda(date, list, isToday, nowMin));

  const cancelled = dayAll.filter((a) => a.status === 'cancelled' && (ui.doctorFilter === 'all' || a.doctorId === ui.doctorFilter)).sort((a, b) => a.start - b.start);
  if (cancelled.length) {
    const det = h('details', { class: 'card fold', id: 'cancelled-details', open: ui.showCancelledOpen },
      h('summary', { id: 'cancelled-summary' }, 'Cancelled ', h('span', { class: 'count', text: '(' + cancelled.length + ')' })),
      h('ul', { class: 'cx-list' }, cancelled.map((a) => {
        const c = getClient(a.clientId);
        return h('li', null,
          h('div', { class: 'cx-info' },
            h('b', { class: 'tnum', text: fmtRange(a.start, apptEnd(a)) + ' · ' + clientName(c) }),
            h('div', { class: 'muted', text: SVC[a.serviceId].name + ' · ' + DOC[a.doctorId].short })),
          h('div', { class: 'cx-actions' },
            h('button', { type: 'button', class: 'btn btn-secondary btn-sm', id: 'restore-' + a.id, 'data-action': 'restore', 'data-id': a.id, 'aria-label': 'Restore ' + clientName(c) + ' at ' + fmtTime(a.start) }, 'Restore'),
            h('button', { type: 'button', class: 'btn btn-ghost btn-sm', id: 'open-' + a.id, 'data-action': 'open-appt', 'data-id': a.id, 'aria-label': 'Open ' + clientName(c) + ' at ' + fmtTime(a.start) }, 'Open')));
      })));
    wrap.appendChild(det);
  }
  return wrap;
}
