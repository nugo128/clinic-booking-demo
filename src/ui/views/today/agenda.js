// Phone agenda list (< 640px).
import { fmtDateLong, fmtMD, fmtTime, fmtWeekday, plural, timeParts } from '../../../core/format.js';
import { clientName } from '../../../domain/clients.js';
import { DOC, DOCTORS, SVC } from '../../../domain/constants.js';
import { getClient, state, transient } from '../../../state/store.js';
import { h } from '../../dom.js';
import { icon } from '../../icons.js';
import { apptAccessibleName, apptControls } from './appointment.js';

/**
 * Phone agenda list with the "Earlier today" fold and Now divider.
 * @param {string} date
 * @param {import('../../../domain/types.js').Appointment[]} list
 * @param {boolean} isToday
 * @param {number} nowMin
 * @returns {HTMLElement}
 */
export function renderAgenda(date, list, isToday, nowMin) {
  const today = transient.today;
  if (!list.length) {
    return h('div', { class: 'card empty' },
      h('h3', { text: 'No appointments on ' + fmtWeekday(date) + ', ' + fmtMD(date) }),
      h('p', { text: state.ui.doctorFilter !== 'all' ? 'Nothing is booked with ' + DOC[state.ui.doctorFilter].short + ' that day.' : 'Book the first visit for this day.' }),
      h('button', { type: 'button', class: 'btn btn-primary', id: 'empty-new', 'data-action': 'new-booking' }, icon('plus'), 'New booking'));
  }
  const upNext = new Set();
  if (isToday) for (const d of DOCTORS) { const u = list.find((a) => a.doctorId === d.id && a.status === 'confirmed' && a.start >= nowMin - 15); if (u) upNext.add(u.id); }
  const card = (a) => {
    const c = getClient(a.clientId);
    const p = timeParts(a.start);
    return h('li', { class: 'card agenda-card st-' + a.status + (upNext.has(a.id) ? ' up-next' : ''), 'data-start': String(a.start) },
      h('div', { class: 'agenda-when' }, h('b', { text: p.hm + ' ' + p.ap }), h('span', { text: a.duration + ' min' }), upNext.has(a.id) ? h('span', { class: 'next-tag', 'aria-hidden': 'true', text: 'Next' }) : null),
      h('button', { type: 'button', class: 'appt-body', id: 'appt-' + a.id, 'data-action': 'open-appt', 'data-id': a.id, 'aria-label': apptAccessibleName(a, c) },
        h('span', { class: 'appt-name', text: clientName(c) }),
        h('span', { class: 'appt-svc', text: SVC[a.serviceId].name + ' · ' + DOC[a.doctorId].short }),
        a.status === 'checked_in' && a.arrivedAt != null ? h('span', { class: 'appt-arrived', text: 'Arrived ' + fmtTime(a.arrivedAt) }) : null,
        a.status === 'no_show' ? h('span', { class: 'appt-noshow', text: 'No-show' }) : null),
      h('div', { class: 'agenda-ctl' }, apptControls(a, c, today)));
  };
  // Finished visits (done / no-show) fold away so the phone opens on what's next.
  const earlier = isToday ? list.filter((a) => a.start + a.duration <= nowMin && (a.status === 'done' || a.status === 'no_show')) : [];
  const earlierIds = new Set(earlier.map((a) => a.id));
  const rest = list.filter((a) => !earlierIds.has(a.id));
  const wrap = h('div', { class: 'agenda-wrap' });
  if (earlier.length) {
    const nDone = earlier.filter((a) => a.status === 'done').length, nNo = earlier.length - nDone;
    const parts = [];
    if (nDone) parts.push(nDone + ' done');
    if (nNo) parts.push(plural(nNo, 'no-show'));
    wrap.appendChild(h('details', { class: 'card fold earlier', id: 'earlier-details', open: state.ui.showEarlierOpen },
      h('summary', { id: 'earlier-summary' }, h('b', { class: 'earlier-part', text: 'Earlier today' }), parts.map((p) => h('span', { class: 'earlier-part', text: ' · ' + p }))),
      h('ul', { class: 'agenda', 'aria-label': 'Finished appointments' }, earlier.map(card))));
  }
  const ul = h('ul', { class: 'agenda', 'aria-label': 'Appointments for ' + fmtDateLong(date) });
  let dividerDone = !isToday;
  const addDivider = () => {
    ul.appendChild(h('li', { class: 'now-divider', id: 'now-divider' }, h('span', null, 'Now · ' + fmtTime(nowMin))));
    dividerDone = true;
  };
  for (const a of rest) {
    if (!dividerDone && a.start > nowMin) addDivider();
    ul.appendChild(card(a));
  }
  if (!dividerDone) addDivider();
  wrap.appendChild(ul);
  return wrap;
}
