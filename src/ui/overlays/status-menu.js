// Status change menu (role=menu) with keyboard support.
import { clientName } from '../../domain/clients.js';
import { STATUS_LABEL } from '../../domain/constants.js';
import { performStatusChange } from '../../state/actions.js';
import { allowedTargets } from '../../state/rules.js';
import { getAppt, getClient } from '../../state/store.js';
import { byId, h } from '../dom.js';
import { icon, STATUS_ICON } from '../icons.js';
import { bk } from './booking-state.js';
import { showDialogError } from './booking-dialog.js';
import { closeDialog } from './dialog.js';

export const menuState = { open: false, apptId: null, pillId: null, inDialog: false };

/**
 * Open the status menu next to a pill (re-parented into a dialog when opened from one).
 * @param {HTMLElement} pill
 * @param {string} apptId
 * @returns {void}
 */
export function openStatusMenu(pill, apptId) {
  const a = getAppt(apptId);
  if (!a) return;
  const menu = byId('status-menu');
  const targets = allowedTargets(a);
  const who = clientName(getClient(a.clientId));
  const host = pill.closest('dialog') || document.body;
  if (menu.parentNode !== host) host.appendChild(menu);
  menuState.inDialog = host !== document.body;
  menu.replaceChildren(...[
    h('div', { class: 'menu-title', 'aria-hidden': 'true', text: 'Change status' }),
    targets.map((t) => [t === 'cancelled' && targets.length > 1 ? h('div', { class: 'menu-sep', role: 'separator' }) : null, h('button', {
      type: 'button', role: 'menuitem', class: 'menu-item ' + t, tabindex: '-1', 'data-action': 'status-set', 'data-id': apptId, 'data-to': t
    }, icon(STATUS_ICON[t]), h('span', { text: STATUS_LABEL[t] }))])].flat(2).filter(Boolean));
  menu.setAttribute('aria-label', 'Change status for ' + who);
  menu.hidden = false;
  const r = pill.getBoundingClientRect();
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  let left = Math.min(r.left, window.innerWidth - mw - 8);
  left = Math.max(8, left);
  let top = r.bottom + 4;
  if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 4);
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
  pill.setAttribute('aria-expanded', 'true');
  menu.setAttribute('aria-labelledby', pill.id);
  menuState.open = true; menuState.apptId = apptId; menuState.pillId = pill.id;
  const first = menu.querySelector('[role="menuitem"]');
  if (first) first.focus();
}

/**
 * Close the status menu.
 * @param {boolean} [returnFocus]
 * @returns {void}
 */
export function closeStatusMenu(returnFocus) {
  if (!menuState.open) return;
  const menu = byId('status-menu');
  menu.hidden = true;
  menu.replaceChildren();
  menu.removeAttribute('aria-labelledby');
  const pill = byId(menuState.pillId);
  if (pill) pill.setAttribute('aria-expanded', 'false');
  menuState.open = false;
  if (returnFocus && pill) pill.focus({ preventScroll: true });
}

/**
 * Arrow/Home/End/Enter/Escape/Tab handling inside the menu.
 * @param {KeyboardEvent} e
 * @returns {void}
 */
export function handleMenuKey(e) {
  const items = Array.from(byId('status-menu').querySelectorAll('[role="menuitem"]'));
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
  else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeStatusMenu(true); }
  else if (e.key === 'Tab') { e.preventDefault(); closeStatusMenu(true); }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (i >= 0) selectStatus(items[i].dataset.id, items[i].dataset.to);
  }
}

/**
 * Apply a status picked from the menu.
 * @param {string} id
 * @param {import('../../domain/types.js').Status} to
 * @returns {void}
 */
export function selectStatus(id, to) {
  const fromDialog = menuState.inDialog;
  closeStatusMenu(!fromDialog);
  const ok = performStatusChange(id, to, fromDialog ? { onError: showDialogError } : undefined);
  if (fromDialog && ok) { bk.dirty = false; bk.returnFocusId = byId('appt-' + id) ? 'appt-' + id : null; closeDialog('booking-dialog'); }
}
