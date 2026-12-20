// Deep copy for plain JSON data (undo snapshots, debug state).

/**
 * @template T
 * Deep copy of plain JSON data.
 * @param {T} o
 * @returns {T}
 */
export const clone = (o) => JSON.parse(JSON.stringify(o));
