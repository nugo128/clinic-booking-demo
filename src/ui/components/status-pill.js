// Appointment and reminder status pills.
import { REM_LABEL, STATUS_LABEL } from '../../domain/constants.js';
import { h } from '../dom.js';
import { icon, REM_ICON, STATUS_ICON } from '../icons.js';

/**
 * Status pill; as a menu button when opts.button is set.
 * @param {string} status
 * @param {{button?: boolean, id?: string, apptId?: string, who?: string}} [opts]
 * @returns {HTMLElement}
 */
export function statusPill(status, opts) {
  const o = opts || {};
  const kids = [icon(STATUS_ICON[status]), h('span', { class: 'pill-label', text: STATUS_LABEL[status] })];
  if (!o.button) return h('span', { class: 'pill ' + status }, kids);
  kids.push(icon('chevD', 'caret'));
  return h('button', {
    type: 'button', class: 'pill ' + status, id: o.id, 'data-action': 'status-menu', 'data-id': o.apptId,
    'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Status: ' + STATUS_LABEL[status] + '. Change status for ' + o.who
  }, kids);
}

/**
 * Reminder status pill.
 * @param {string} status
 * @returns {HTMLElement}
 */
export function remPill(status) {
  return h('span', { class: 'pill ' + status }, icon(REM_ICON[status]), h('span', { class: 'pill-label', text: REM_LABEL[status] }));
}
