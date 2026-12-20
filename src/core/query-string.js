// Tolerant query-string parsing: a malformed escape (e.g. ?x=%) never throws.

const safeDecode = (s) => {
  try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return null; }
};

/**
 * Parse location.search into a plain object; pairs with malformed %-escapes are skipped.
 * @param {string} search  e.g. '?now=2026-12-21T10:42&nostorage=1'
 * @returns {Record<string, string>}
 */
export function parseQuery(search) {
  const out = {};
  const q = String(search || '').replace(/^\?/, '');
  for (const part of q ? q.split('&') : []) {
    if (!part) continue;
    const i = part.indexOf('=');
    const k = safeDecode(i < 0 ? part : part.slice(0, i));
    const v = i < 0 ? '' : safeDecode(part.slice(i + 1));
    if (k == null || v == null) continue;
    out[k] = v;
  }
  return out;
}
