// Single app state, transient UI state and id lookups.
import { todayStr } from '../platform/clock.js';
import { store } from '../platform/storage.js';

export const state = {
  data: null,
  anchorDate: null,
  ui: {
    route: 'today', clientId: null, viewDate: null, doctorFilter: 'all', clientQuery: '',
    reminderFilter: 'pending', reminderLimit: 50, statsWeek: 'this', showCancelledOpen: false, showEarlierOpen: false
  },
  undo: null,
  storageOk: store.ok
};

export const transient = {
  sending: new Set(),          // reminder ids mid-send (not persisted)
  scrollPending: true,         // scroll schedule to "now" after next Today render
  scrollToMin: null,           // or to a specific start time (after booking)
  today: todayStr(),
  selectedApptId: null,
  clickGuardUntil: 0,          // ms timestamp; see app/events.js guardClicks()
  lastAction: null,            // { id, until } guard for the one-click action
  clientListY: 0,              // phone/tablet: list scroll position to restore after a client detail
  changedId: null
};

/**
 * Client by id, or null.
 * @param {string} id
 * @returns {import('../domain/types.js').Client|null}
 */
export const getClient = (id) => state.data.clients.find((c) => c.id === id) || null;

/**
 * Appointment by id, or null.
 * @param {string} id
 * @returns {import('../domain/types.js').Appointment|null}
 */
export const getAppt = (id) => state.data.appointments.find((a) => a.id === id) || null;

/**
 * Reminder by id, or null.
 * @param {string} id
 * @returns {import('../domain/types.js').Reminder|null}
 */
export const getRem = (id) => state.data.reminders.find((r) => r.id === id) || null;

/**
 * Allocate the next id ('c121', 'a601', 'r222').
 * @param {'c'|'a'|'r'} kind
 * @returns {string}
 */
export function nextId(kind) {
  const n = state.data.nextId[kind]++;
  return ({ c: 'c', a: 'a', r: 'r' })[kind] + String(n).padStart(3, '0');
}
