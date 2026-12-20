// Day time grid (>= 640px).
import { fmtDateLong, fmtHour, fmtRange, fmtTime, fmtTimeShort } from '../../../core/format.js';
import { layoutLanes } from '../../../core/lanes.js';
import { clientName } from '../../../domain/clients.js';
import { DOCTORS, hoursFor, SLOT, SVC } from '../../../domain/constants.js';
import { apptEnd, mainActionFor } from '../../../domain/rules.js';
import { getClient, state, transient } from '../../../state/store.js';
import { h } from '../../dom.js';
import { apptAccessibleName, apptControls, apptTooltip, monogram, nowLabelContent, nowLineY, SLOT_PX } from './appointment.js';

/**
 * Day time grid: one column per doctor, absolutely positioned blocks, now-line.
 * @param {string} date
 * @param {import('../../../domain/types.js').Appointment[]} list
 * @param {boolean} isToday
 * @param {number} nowMin
 * @returns {HTMLElement}
 */
export function renderGrid(date, list, isToday, nowMin) {
  const today = transient.today;
  const { open, close } = hoursFor(date);
  const slots = (close - open) / SLOT;
  const docs = state.ui.doctorFilter === 'all' ? DOCTORS : DOCTORS.filter((d) => d.id === state.ui.doctorFilter);
  const head = h('div', { class: 'grid-head' }, h('div', { 'aria-hidden': 'true' }),
    docs.map((d) => {
      const n = list.filter((a) => a.doctorId === d.id).length;
      return h('div', { class: 'doc-head' }, monogram(d),
        h('div', { class: 'doc-txt' },
          h('div', { class: 'doc-name' }, h('span', { class: 'full', text: d.name }), h('span', { class: 'short', text: d.short })),
          h('div', { class: 'doc-meta', text: d.specialty + ' · ' + n })));
    }));
  const timeCol = h('div', { class: 'time-col', 'aria-hidden': 'true' });
  for (let i = 0; i <= slots; i += 2) {
    const m = open + i * SLOT;
    if (i === slots) break;
    timeCol.appendChild(h('span', { class: 'time-label' + (m % 60 ? ' half' : ''), style: { top: (i * SLOT_PX) + 'px' }, text: m % 60 ? fmtTimeShort(m) : fmtHour(m / 60) }));
  }
  const body = h('div', { class: 'grid-body' }, timeCol);
  const startedLimit = date < today ? Infinity : isToday ? nowMin : -1;
  for (const d of docs) {
    const col = h('div', { class: 'doc-col', role: 'group', 'aria-label': d.name + ', ' + d.specialty });
    for (let i = 0; i < slots; i++) {
      const m = open + i * SLOT;
      const past = m < startedLimit;
      col.appendChild(h('div', {
        class: 'slot' + (m % 60 === 0 ? ' hour' : m % 30 === 0 ? ' half' : '') + (past ? ' past' : ''),
        'data-action': past ? null : 'slot', 'data-doctor': d.id, 'data-start': String(m), 'data-label': fmtTime(m)
      }));
    }
    const mine = list.filter((a) => a.doctorId === d.id);
    const lanes = layoutLanes(mine);
    const upNext = isToday ? mine.filter((a) => a.status === 'confirmed' && a.start >= nowMin - 15)[0] : null;
    for (const a of mine) {
      const c = getClient(a.clientId);
      const L = lanes.get(a.id) || { lane: 0, lanes: 1 };
      const top = (a.start - open) / SLOT * SLOT_PX + 1;
      const height = a.duration / SLOT * SLOT_PX - 2;
      const size = a.duration <= 15 ? 'd15' : a.duration <= 30 ? 'd30' : a.duration <= 45 ? 'd45' : 'dL';
      const w = 100 / L.lanes;
      const cls = 'appt st-' + a.status + ' ' + size + (mainActionFor(a, today) ? ' has-action' : '') + (upNext === a ? ' up-next' : '') + (transient.selectedApptId === a.id ? ' is-selected' : '');
      col.appendChild(h('div', {
        class: cls, 'data-start': String(a.start),
        style: { top: top + 'px', height: height + 'px', left: 'calc(' + (w * L.lane) + '% + 2px)', width: 'calc(' + w + '% - 4px)' }
      },
      h('button', { type: 'button', class: 'appt-body', id: 'appt-' + a.id, 'data-action': 'open-appt', 'data-id': a.id, 'aria-label': apptAccessibleName(a, c), title: apptTooltip(a, c) },
        h('span', { class: 'appt-time' }, size === 'd15' || (size === 'd30' && a.status === 'checked_in') ? h('span', { class: 'appt-t', text: fmtTimeShort(a.start) }) : [h('span', { class: 'appt-t t-full', text: fmtRange(a.start, apptEnd(a)) }), h('span', { class: 'appt-t t-short', text: fmtTime(a.start) })], upNext === a ? h('span', { class: 'next-tag', 'aria-hidden': 'true', text: 'Next' }) : null,
          size === 'd30' && a.status === 'checked_in' ? h('span', { class: 'name-inline', text: clientName(c) }) : null),
        h('span', { class: 'appt-name', text: clientName(c) }),
        h('span', { class: 'appt-svc', text: SVC[a.serviceId].name }),
        a.status === 'checked_in' && a.arrivedAt != null ? h('span', { class: 'appt-arrived', text: 'Arrived ' + fmtTime(a.arrivedAt) }) : null,
        a.status === 'no_show' ? h('span', { class: 'appt-noshow', text: 'No-show' }) : null),
      h('div', { class: 'appt-ctl' }, apptControls(a, c, today))));
    }
    body.appendChild(col);
  }
  if (isToday && nowMin >= open && nowMin <= close) { // Only while the clinic is open
    const y = nowLineY(open, nowMin);
    body.appendChild(h('div', { class: 'now-line', id: 'now-line', style: { top: (y - 1) + 'px' }, 'aria-hidden': 'true' }));
    body.appendChild(h('div', { class: 'now-label', id: 'now-label', style: { top: y + 'px' } }, nowLabelContent(nowMin)));
  }
  const scroller = h('div', { class: 'grid-scroll', id: 'grid-scroll', 'data-date': date, style: { '--cols': String(docs.length) } }, head, body);
  body.style.height = (slots * SLOT_PX + 22) + 'px';
  const card = h('section', { class: 'card schedule', 'aria-label': 'Schedule for ' + fmtDateLong(date) }, scroller);
  if (!list.length) {
    card.appendChild(h('p', { class: 'muted', style: { padding: '12px 16px', 'border-top': '1px solid var(--line)', 'font-size': '15px' } },
      'No appointments on this day yet. Click an open slot or use New booking.'));
  }
  return card;
}
