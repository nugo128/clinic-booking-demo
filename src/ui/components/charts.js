// Inline SVG charts (no library).
import { fmtMoney } from '../../core/format.js';
import { s } from '../dom.js';

function topRoundedBar(x, y, w, hgt, r) {
  const rr = Math.min(r, w / 2, hgt);
  return 'M' + x + ',' + (y + hgt) + 'V' + (y + rr) + 'Q' + x + ',' + y + ' ' + (x + rr) + ',' + y +
    'H' + (x + w - rr) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + rr) + 'V' + (y + hgt) + 'Z';
}

/**
 * Vertical bar chart SVG drawn at the container width.
 * @param {number} w
 * @param {Array<{label: string, value: number, title?: string}>} items
 * @param {number|null} highlight
 * @param {string} label
 * @returns {SVGElement}
 */
export function chartColumns(w, items, highlight, label) {
  const plot = w < 500 ? 168 : 200, top = 22, bottom = 26, left = 4, right = 4;
  const H = plot + top + bottom;
  const max = Math.max(1, ...items.map((i) => i.value));
  const band = (w - left - right) / items.length;
  const bw = Math.min(40, band * 0.6);
  const g = s('svg', { viewBox: '0 0 ' + w + ' ' + H, width: w, height: H, role: 'img', 'aria-label': label });
  for (const f of [0.5, 1]) { // Faint guides at half and full scale
    const gy = Math.round(H - bottom - plot * f) + 0.5;
    g.appendChild(s('line', { class: 'grid-line', x1: left, x2: w - right, y1: gy, y2: gy }));
  }
  g.appendChild(s('line', { class: 'axis', x1: left, x2: w - right, y1: H - bottom + 0.5, y2: H - bottom + 0.5 }));
  items.forEach((it, i) => {
    const bh = Math.round(it.value / max * plot);
    const x = +(left + band * i + (band - bw) / 2).toFixed(1);
    const y = H - bottom - bh;
    const cx = (x + bw / 2).toFixed(1);
    const grp = s('g', { class: 'bar-g' }, s('title', { text: it.title || (it.label + ': ' + it.value) }));
    grp.appendChild(s('rect', { x: x - (band - bw) / 2, y: top - 20, width: band, height: plot + 20, fill: 'transparent' }));
    if (bh > 0) grp.appendChild(s('path', { class: 'bar' + (highlight != null && it.value === highlight ? ' hi' : ''), d: topRoundedBar(x, y, +bw.toFixed(1), bh, 4) }));
    grp.appendChild(s('text', { class: 'val', x: cx, y: y - 4, 'text-anchor': 'middle', text: String(it.value) }));
    grp.appendChild(s('text', { x: cx, y: H - 8, 'text-anchor': 'middle', text: it.label }));
    g.appendChild(grp);
  });
  return g;
}

/**
 * Horizontal done-vs-projected revenue bars per service.
 * @param {number} w
 * @param {Array<{name: string, done: number, projected: number}>} items
 * @returns {SVGElement}
 */
export function chartRevenue(w, items) {
  const label = 'Revenue by service: ' + (items.length ? items.map((x) => x.name + ' done ' + fmtMoney(x.done) + ', projected ' + fmtMoney(x.projected)).join('; ') : 'none');
  if (!items.length) {
    return s('svg', { viewBox: '0 0 ' + w + ' 40', width: w, height: 40, role: 'img', 'aria-label': label }, s('text', { x: 0, y: 24, text: 'No revenue this week' }));
  }
  const stacked = w < 520;
  const nameW = stacked ? 0 : 168;
  const valW = 128;
  const rowH = stacked ? 46 : 28;
  const barH = 14;
  const H = items.length * rowH + 2;
  const max = Math.max(1, ...items.map((x) => x.projected));
  const x0 = nameW + 0.5;
  const span = w - x0 - valW;
  const g = s('svg', { viewBox: '0 0 ' + w + ' ' + H, width: w, height: H, role: 'img', 'aria-label': label });
  items.forEach((it, i) => {
    const yRow = i * rowH;
    const by = stacked ? yRow + 24.5 : yRow + (rowH - barH) / 2 + 0.5;
    const pw = Math.max(2, Math.round(it.projected / max * span));
    const dw = Math.round(it.done / max * span);
    const grp = s('g', { class: 'bar-g' }, s('title', { text: it.name + ': done ' + fmtMoney(it.done) + ' of ' + fmtMoney(it.projected) + ' projected' }));
    grp.appendChild(s('rect', { x: 0, y: yRow, width: w, height: rowH, fill: 'transparent' }));
    if (stacked) grp.appendChild(s('text', { x: 0, y: yRow + 16, text: it.name, fill: 'var(--ink)' }));
    else grp.appendChild(s('text', { x: 0, y: by + barH / 2 + 4.5, text: it.name }));
    grp.appendChild(s('rect', { class: 'bar proj', x: x0, y: by, width: pw, height: barH, rx: 4 }));
    if (dw > 0) grp.appendChild(s('rect', { class: 'bar', x: x0, y: by, width: dw, height: barH, rx: 4 }));
    grp.appendChild(s('text', { class: 'val', x: x0 + pw + 8, y: by + barH / 2 + 4.5 }, fmtMoney(it.done), s('tspan', { class: 'dim', text: ' / ' + fmtMoney(it.projected) })));
    g.appendChild(grp);
  });
  return g;
}
