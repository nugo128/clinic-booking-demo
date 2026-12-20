// Per-view error fallback card.
import { h } from '../dom.js';
import { icon } from '../icons.js';

/**
 * Fallback card shown when a view throws.
 * @returns {HTMLElement}
 */
export function errorCard() {
  return h('div', { class: 'card err-card', role: 'alert' },
    h('h2', { text: 'This view hit an error.' }),
    h('p', { class: 'muted', text: 'The rest of the app still works. Resetting the demo data usually fixes it.' }),
    h('button', { type: 'button', class: 'btn btn-secondary', 'data-action': 'reset', id: 'err-reset' }, icon('reset'), 'Reset demo data'));
}
