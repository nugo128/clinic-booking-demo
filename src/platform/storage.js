// localStorage wrapper that never throws; app works without it.
import { QS } from './query.js';

export const STORE_KEY = 'clinic-demo:v1';

export const THEME_KEY = 'clinic-demo:theme';

/**
 * Guarded localStorage; ok turns false on the first failure (or with ?nostorage=1).
 * @type {{readonly ok: boolean, get: (k: string) => string|null, set: (k: string, v: string) => boolean, remove: (k: string) => void}}
 */
export const store = (() => {
  let ok = QS.nostorage !== '1';
  let ls = null;
  if (ok) {
    try {
      ls = window.localStorage;
      const probe = '__clinic_probe__';
      ls.setItem(probe, '1'); ls.removeItem(probe);
    } catch (e) { ok = false; ls = null; }
  }
  return {
    get ok() { return ok; },
    get(k) { if (!ok) return null; try { return ls.getItem(k); } catch (e) { ok = false; return null; } },
    set(k, v) { if (!ok) return false; try { ls.setItem(k, v); return true; } catch (e) { ok = false; return false; } },
    remove(k) { if (!ok) return; try { ls.removeItem(k); } catch (e) { ok = false; } }
  };
})();
