// Native <dialog> open/close with focus return to the opener.
import { effects } from '../../state/effects.js';
import { transient } from '../../state/store.js';
import { byId } from '../dom.js';
import { bk } from './booking-state.js';
import { toast } from './toast.js';

const dlgOpeners = {};

/**
 * showModal() a dialog, remembering the opener for focus return.
 * @param {string} id
 * @param {string} [focusId]
 * @returns {void}
 */
export function openDialog(id, focusId) {
  const d = byId(id);
  effects.closeStatusMenu(false);
  const opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  dlgOpeners[id] = { el: opener, id: opener && opener.id ? opener.id : null };
  if (!d.open) d.showModal();
  const f = focusId && byId(focusId);
  if (f) f.focus();
}

/**
 * Close a dialog if open.
 * @param {string} id
 * @returns {void}
 */
export function closeDialog(id) {
  const d = byId(id);
  if (d && d.open) d.close();
}

/**
 * Dialog close handler: return focus to the opener (or the new/edited block).
 * @param {Event} e
 * @returns {void}
 */
export function onDialogClose(e) {
  const id = e.target.id;
  toast.rehome();
  const info = dlgOpeners[id] || {};
  delete dlgOpeners[id];
  const target = (bk.returnFocusId && id === 'booking-dialog' && byId(bk.returnFocusId)) ||
    (info.el && document.body.contains(info.el) ? info.el : (info.id && byId(info.id))) || null;
  if (id === 'booking-dialog') {
    bk.returnFocusId = null;
    transient.selectedApptId = null;
    effects.closeStatusMenu(false);
    for (const el of document.querySelectorAll('.appt.is-selected')) el.classList.remove('is-selected');
  }
  if (target) target.focus({ preventScroll: false });
  else { const m = byId('main'); m.focus({ preventScroll: true }); }
}
