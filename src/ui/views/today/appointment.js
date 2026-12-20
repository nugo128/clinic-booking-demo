// Shared pieces of an appointment block/card: names, tooltip, monogram, controls, slot height.
import { fmtRange, fmtTime, fmtTimeShort } from '../../../core/format.js';
import { clientName } from '../../../domain/clients.js';
import { DOC, SLOT, STATUS_LABEL, SVC } from '../../../domain/constants.js';
import { apptEnd, mainActionFor } from '../../../domain/rules.js';
import { statusPill } from '../../components/status-pill.js';
import { h } from '../../dom.js';
import { icon } from '../../icons.js';

export const SLOT_PX = 28;

/** Top padding of .grid-body in px (styles/views/today.css). */
export const GRID_PAD_TOP = 10;

/**
 * Y position of the now-line inside .grid-body.
 * @param {number} open     opening time in minutes
 * @param {number} nowMin
 * @returns {number}
 */
export const nowLineY = (open, nowMin) => GRID_PAD_TOP + (nowMin - open) / SLOT * SLOT_PX;

/**
 * Now-line label: "10:42" visibly (fits the 56px gutter), full time for screen readers.
 * @param {number} nowMin
 * @returns {Array<HTMLElement>}
 */
export function nowLabelContent(nowMin) {
  return [h('span', { 'aria-hidden': 'true', text: fmtTimeShort(nowMin) }), h('span', { class: 'sr-only', text: 'Current time ' + fmtTime(nowMin) })];
}

/**
 * Accessible name for a block: "9:30–10:00 AM, Jane Ortiz, GP consultation, Dr. Okafor, Confirmed".
 * @param {import('../../../domain/types.js').Appointment} a
 * @param {import('../../../domain/types.js').Client} client
 * @returns {string}
 */
export function apptAccessibleName(a, client) {
  const parts = [fmtRange(a.start, apptEnd(a)), clientName(client), SVC[a.serviceId].name, DOC[a.doctorId].short, STATUS_LABEL[a.status]];
  if (a.status === 'checked_in' && a.arrivedAt != null) parts.push('arrived ' + fmtTime(a.arrivedAt));
  if (a.notes) parts.push('note: ' + a.notes);
  return parts.join(', ');
}

/**
 * Tooltip with the full name, time, service and status.
 * @param {import('../../../domain/types.js').Appointment} a
 * @param {import('../../../domain/types.js').Client} c
 * @returns {string}
 */
export function apptTooltip(a, c) {
  return clientName(c) + ' · ' + fmtRange(a.start, apptEnd(a)) + ' · ' + SVC[a.serviceId].name + ' · ' + STATUS_LABEL[a.status];
}

/**
 * Two-letter doctor monogram (decorative).
 * @param {import('../../../domain/types.js').Doctor} d
 * @returns {HTMLElement}
 */
export function monogram(d) {
  const parts = d.name.replace(/^Dr\.\s*/, '').split(/\s+/);
  return h('span', { class: 'mono doc-' + d.id, 'aria-hidden': 'true', text: (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() });
}

/**
 * Status pill button plus the optional one-click action.
 * @param {import('../../../domain/types.js').Appointment} a
 * @param {import('../../../domain/types.js').Client} client
 * @param {string} today
 * @returns {Array<HTMLElement|null>}
 */
export function apptControls(a, client, today) {
  const who = clientName(client);
  const act = mainActionFor(a, today);
  return [
    statusPill(a.status, { button: true, id: 'appt-' + a.id + '-status', apptId: a.id, who }),
    act ? h('button', {
      type: 'button', class: 'appt-action', id: 'appt-' + a.id + '-action', 'data-action': 'main-action', 'data-id': a.id,
      'data-to': act.to, 'aria-label': act.label + ' ' + who, title: act.label
    }, icon(act.icon), h('span', { class: 'lbl', text: act.label })) : null
  ];
}
