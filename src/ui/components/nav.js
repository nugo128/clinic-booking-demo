// Navigation state and the storage footer note.
import { state } from '../../state/store.js';
import { byId } from '../dom.js';

/**
 * Sync aria-current on the nav and the storage footer note.
 * @returns {void}
 */
export function renderNav() {
  for (const a of document.querySelectorAll('.nav-link')) {
    if (a.dataset.route === state.ui.route) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const note = byId('storage-note');
  if (!state.storageOk) { note.textContent = "Changes won't be saved in this browser."; note.className = 'warn'; }
  else { note.textContent = 'Your changes are saved in this browser.'; note.className = ''; }
}
