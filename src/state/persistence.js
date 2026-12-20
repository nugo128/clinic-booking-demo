// Load/save the versioned snapshot (clinic-demo:v1), regenerating when stale or corrupt.
import { isValidData } from '../domain/data-check.js';
import { generateData } from '../domain/generator.js';
import { nowMinutes, todayStr } from '../platform/clock.js';
import { store, STORE_KEY } from '../platform/storage.js';
import { state } from './store.js';


/**
 * Load saved data if valid for today, else regenerate (refreshed = saved data was from another day).
 * @returns {{data: import('../domain/types.js').AppData, anchorDate: string, refreshed: boolean}}
 */
export function loadData() {
  const today = todayStr();
  const raw = store.get(STORE_KEY);
  let refreshed = false;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 1 && parsed.anchorDate === today && isValidData(parsed.data)) {
        return { data: parsed.data, anchorDate: today, refreshed: false };
      }
      if (parsed && parsed.version === 1 && typeof parsed.anchorDate === 'string' && parsed.anchorDate !== today) refreshed = true;
    } catch (e) { /* corrupt JSON -> regenerate quietly */ }
  }
  return { data: generateData(today, nowMinutes()), anchorDate: today, refreshed };
}

/**
 * Persist data (no-op when storage is unavailable).
 * @returns {void}
 */
export function save() {
  if (!store.ok) { state.storageOk = false; return; }
  const ok = store.set(STORE_KEY, JSON.stringify({ version: 1, anchorDate: state.anchorDate, data: state.data }));
  state.storageOk = ok && store.ok;
}
