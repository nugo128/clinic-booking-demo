// System / light / dark theme switching.
import { transient } from '../state/store.js';
import { byId, h } from './dom.js';
import { icon } from './icons.js';

export const THEMES = ['system', 'light', 'dark'];

/**
 * Apply system/light/dark and update the theme button.
 * @param {string} mode
 * @returns {void}
 */
export function applyTheme(mode) {
  const m = THEMES.includes(mode) ? mode : 'system';
  if (m === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', m);
  const btn = byId('theme-btn');
  const label = m.charAt(0).toUpperCase() + m.slice(1);
  btn.replaceChildren(icon(m === 'system' ? 'monitor' : m === 'light' ? 'sun' : 'moon'), h('span', { class: 'theme-lbl' }, label));
  btn.setAttribute('aria-label', 'Theme: ' + label + '. Change theme');
  btn.title = 'Theme: ' + label + ' (System → Light → Dark)';
  transient.theme = m;
}
