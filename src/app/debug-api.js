// window.clinicDemo test hook (read-only).
import { clone } from '../core/clone.js';
import { overlaps } from '../domain/rules.js';
import { nowMinutes, todayStr } from '../platform/clock.js';
import { canTransition, validateBooking } from '../state/rules.js';
import { state } from '../state/store.js';

/**
 * Expose the read-only test hook window.clinicDemo ({ getState, rules }).
 * @returns {void}
 */
export function exposeDebugApi() {
  window.clinicDemo = Object.freeze({
    getState: () => clone({ data: state.data, ui: state.ui, anchorDate: state.anchorDate, canUndo: !!state.undo, storageOk: state.storageOk, today: todayStr(), nowMin: nowMinutes() }),
    rules: Object.freeze({ overlaps, validateBooking, canTransition })
  });
}
