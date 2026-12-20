// String helpers: HTML escaping, accent-insensitive normalisation, digit extraction.

/**
 * Escape & < > " ' for string-built markup.
 * @param {unknown} s
 * @returns {string}
 */
export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Lower-case, trimmed, accents removed (NFD), for search.
 * @param {unknown} s
 * @returns {string}
 */
export const normalize = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Keep only digits.
 * @param {unknown} s
 * @returns {string}
 */
export const digitsOnly = (s) => String(s || '').replace(/\D/g, '');
