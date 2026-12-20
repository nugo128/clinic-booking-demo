// Toast notifications with Undo; pauses on hover/focus.
import { byId, h } from '../dom.js';
import { icon } from '../icons.js';

/**
 * Toast notifications (one at a time; errors go to the role=alert region).
 * @type {{show: (message: string, opts?: {undo?: boolean, error?: boolean, duration?: number}) => void, hide: () => void, clear: () => void, rehome: () => void, readonly undoFocusId: string|null}}
 */
export const toast = (() => {
  let timer = null, remaining = 0, startedAt = 0, current = null, undoFocusId = null;
  function clear() {
    clearTimeout(timer); timer = null;
    byId('toast-status').replaceChildren();
    byId('toast-alert').replaceChildren();
    current = null;
  }
  function arm(ms) { remaining = ms; startedAt = Date.now(); clearTimeout(timer); timer = setTimeout(hide, ms); }
  function pause() { if (!timer) return; clearTimeout(timer); timer = null; remaining = Math.max(1500, remaining - (Date.now() - startedAt)); }
  function resume() { if (timer || !current) return; arm(remaining); }
  function hide() {
    if (!current) return;
    const hadFocus = current.contains(document.activeElement);
    clear();
    if (hadFocus) { const m = byId('main'); m && m.focus({ preventScroll: true }); }
  }
  function show(message, opts) {
    const o = opts || {};
    clear();
    const el = h('div', { class: 'toast' + (o.error ? ' error' : '') },
      o.error ? icon('alert', 'ico-err') : null,
      h('span', { class: 'msg', text: message }),
      o.undo ? h('button', { type: 'button', 'data-action': 'undo', id: 'toast-undo' }, 'Undo') : null,
      h('button', { type: 'button', class: 'x', 'data-action': 'toast-close', 'aria-label': 'Dismiss' }, icon('x')));
    el.addEventListener('mouseenter', pause); el.addEventListener('mouseleave', resume);
    el.addEventListener('focusin', pause);
    el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget)) resume(); });
    current = el;
    // A modal dialog makes the rest of the page inert and covers it: show the toast inside it.
    const host = document.querySelector('dialog[open]') || document.body;
    for (const id of ['toast-status', 'toast-alert']) { const r = byId(id); if (r.parentNode !== host) host.appendChild(r); }
    if (o.undo) undoFocusId = document.activeElement && document.activeElement !== document.body ? document.activeElement.id || null : null;
    byId(o.error ? 'toast-alert' : 'toast-status').appendChild(el);
    arm(o.duration || (o.undo ? 8000 : 5000));
  }
  /** Move the regions back to <body> (called when a dialog closes). */
  function rehome() { for (const id of ['toast-status', 'toast-alert']) { const r = byId(id); if (r && r.parentNode !== document.body) document.body.appendChild(r); } }
  return { show, hide, clear, rehome, get undoFocusId() { return undoFocusId; } };
})();
