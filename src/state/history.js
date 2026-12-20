// commit() and one-level undo.
import { clone } from '../core/clone.js';
import { effects } from './effects.js';
import { save } from './persistence.js';
import { state, transient } from './store.js';

/**
 * The only way data changes: snapshot for undo, mutate, save, render, toast.
 * @param {string} label
 * @param {(data: import('../domain/types.js').AppData) => (void|false)} mutator
 * @param {{undoable?: boolean, error?: boolean, renderOpts?: object}} [opts]
 * @returns {boolean}
 */
/* commit(label, mutator, {undoable}) — the only way data changes */
export function commit(label, mutator, opts) {
  const o = Object.assign({ undoable: true }, opts || {});
  const snapshot = o.undoable ? clone(state.data) : null;
  const result = mutator(state.data);
  if (result === false) return false;
  state.undo = snapshot;
  save();
  effects.render(o.renderOpts);
  if (label) effects.toast.show(label, { undo: o.undoable, error: o.error });
  return true;
}

/**
 * Restore the one-level undo snapshot.
 * @returns {boolean}
 */
export function undo() {
  if (!state.undo) return false;
  state.data = state.undo;
  state.undo = null;
  transient.sending.clear();
  save();
  effects.closeStatusMenu(false);
  effects.render();
  effects.toast.show('Undone');
  return true;
}
