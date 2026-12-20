// Minute ticker: moves the now-line and re-renders Today.
import { hoursFor } from '../domain/constants.js';
import { getNow, nowMinutes, todayStr } from '../platform/clock.js';
import { state, transient } from '../state/store.js';
import { byId } from '../ui/dom.js';
import { menuState } from '../ui/overlays/status-menu.js';
import { render } from '../ui/render.js';
import { nowLabelContent, nowLineY } from '../ui/views/today/appointment.js';

function tick() {
  if (state.ui.route !== 'today') { transient.today = todayStr(); return; }
  // Don't rebuild the view under an open menu or while the date field is being typed in:
  // Only move the now-line, unless the day itself changed.
  const busy = menuState.open || (document.activeElement && document.activeElement.id === 'date-jump');
  if (busy && transient.today === todayStr()) {
    const nl = byId('now-line'), lbl = byId('now-label'), date = state.ui.viewDate, nowMin = nowMinutes();
    if (nl && lbl && date === todayStr()) {
      const { open, close } = hoursFor(date);
      const inHours = nowMin >= open && nowMin <= close;
      nl.hidden = lbl.hidden = !inHours;
      if (inHours) {
        const y = nowLineY(open, nowMin);
        nl.style.top = (y - 1) + 'px'; lbl.style.top = y + 'px';
        lbl.replaceChildren(...nowLabelContent(nowMin));
      }
    }
    return;
  }
  render({ focusFallback: false });
}

/**
 * Start the minute ticker aligned to the (possibly faked) clock.
 * @returns {void}
 */
export function startClock() {
  const msToNextMinute = 60000 - (getNow().getTime() % 60000) + 50;
  setTimeout(() => { tick(); setInterval(tick, 60000); }, msToNextMinute);
}
