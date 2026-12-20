// Tiny DOM builders (textContent/setAttribute only).

/**
 * document.getElementById shorthand.
 * @param {string} id
 * @returns {HTMLElement|null}
 */
export const byId = (id) => document.getElementById(id);

/* h(tag, attrs, ...children): builds DOM with textContent / setAttribute only. */
const BOOL_PROPS = new Set(['disabled', 'checked', 'selected', 'hidden', 'open', 'required', 'readOnly', 'multiple']);

function appendKids(el, kids) {
  for (const k of kids) {
    if (k == null || k === false || k === true) continue;
    if (Array.isArray(k)) appendKids(el, k);
    else if (k instanceof Node) el.appendChild(k);
    else el.appendChild(document.createTextNode(String(k)));
  }
}

function setAttrs(el, attrs) {
  if (!attrs) return;
  for (const key of Object.keys(attrs)) {
    const v = attrs[key];
    if (v == null || v === false) continue;
    if (key === 'class') el.setAttribute('class', v);
    else if (key === 'text') el.textContent = v;
    else if (key === 'style' && typeof v === 'object') { for (const p of Object.keys(v)) el.style.setProperty(p, v[p]); }
    else if (key === 'value') el.value = v;
    else if (BOOL_PROPS.has(key)) { el[key] = true; if (key !== 'selected' && key !== 'checked') el.setAttribute(key.toLowerCase(), ''); }
    else el.setAttribute(key, v === true ? '' : String(v));
  }
}

/**
 * Create an element; text via textContent, attributes via setAttribute (no innerHTML).
 * @param {string} tag
 * @param {object|null} attrs
 * @param {...*} kids
 * @returns {HTMLElement}
 */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  setAttrs(el, attrs);
  appendKids(el, kids);
  return el;
}

const SVGNS = 'http://www.w3.org/2000/svg';

/**
 * Create an SVG element.
 * @param {string} tag
 * @param {object|null} attrs
 * @param {...*} kids
 * @returns {SVGElement}
 */
export function s(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  if (attrs) for (const key of Object.keys(attrs)) {
    const v = attrs[key];
    if (v == null || v === false) continue;
    if (key === 'text') el.textContent = v; else el.setAttribute(key, String(v));
  }
  appendKids(el, kids);
  return el;
}
