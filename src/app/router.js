// Hash routes (#today, #clients[/id], #reminders, #stats).
import { state } from '../state/store.js';
import { render } from '../ui/render.js';

export const ROUTES = ['today', 'clients', 'reminders', 'stats'];

/**
 * Read location.hash into state.ui.route / clientId (unknown hashes fall back to Today).
 * @returns {void}
 */
export function parseRoute() {
  const raw = (location.hash || '').replace(/^#\/?/, '');
  let clientId = null, route = 'today';
  try {
    const parts = decodeURIComponent(raw).split('/');
    if (ROUTES.includes(parts[0])) route = parts[0];
    if (route === 'clients' && parts[1]) clientId = parts[1];
  } catch (e) { route = 'today'; }
  state.ui.route = route;
  state.ui.clientId = clientId;
}

/**
 * Navigate to a top-level route (re-renders if already there).
 * @param {string} r
 * @returns {void}
 */
export function goRoute(r) {
  const target = '#' + r;
  if (location.hash === target) { parseRoute(); render(); }
  else location.hash = target;
}
