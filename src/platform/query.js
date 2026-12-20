// Query-string switches (?now=, ?nostorage=1), parsed once.
import { parseQuery } from '../core/query-string.js';

/**
 * Parsed query string, e.g. { now: '2026-12-21T10:42', nostorage: '1' }. Malformed pairs are ignored.
 * @type {Record<string, string>}
 */
export const QS = parseQuery(location.search);
