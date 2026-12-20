// Domain rules bound to current data and clock (optional-ctx contract for UI and window.clinicDemo).
import { allowedTargets as allowedTargetsPure, canTransition as canTransitionPure, validateBooking as validateBookingPure } from '../domain/rules.js';
import { nowMinutes, todayStr } from '../platform/clock.js';
import { state } from './store.js';

function fullCtx(ctx) {
  const c = ctx || {};
  const data = (state && state.data) || { clients: [], appointments: [] };
  return {
    appointments: c.appointments || data.appointments,
    clients: c.clients || data.clients,
    today: c.today || todayStr(),
    nowMin: typeof c.nowMin === 'number' ? c.nowMin : nowMinutes(),
    checkOverlap: c.checkOverlap
  };
}

/**
 * validateBooking with ctx defaulting to current data and clock.
 * @param {import('../domain/types.js').BookingDraft} draft
 * @param {Partial<import('../domain/types.js').RuleCtx>} [ctx]
 * @returns {{ok: boolean, errors: Array<{field: string, message: string}>}}
 */
export function validateBooking(draft, ctx) {
  return validateBookingPure(draft, fullCtx(ctx));
}

/**
 * canTransition with ctx defaulting to current data and clock.
 * @param {import('../domain/types.js').Appointment} appt
 * @param {import('../domain/types.js').Status} to
 * @param {Partial<import('../domain/types.js').RuleCtx>} [ctx]
 * @returns {{ok: boolean, reason: string|null}}
 */
export function canTransition(appt, to, ctx) {
  return canTransitionPure(appt, to, fullCtx(ctx));
}

/**
 * allowedTargets against current data and clock.
 * @param {import('../domain/types.js').Appointment} appt
 * @returns {import('../domain/types.js').Status[]}
 */
export function allowedTargets(appt) {
  return allowedTargetsPure(appt, fullCtx());
}
