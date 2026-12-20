// Reminders view: filters, ordering, rows, paging.
import { fmtDateShort, fmtDTShort, fmtTime } from '../../core/format.js';
import { clientName } from '../../domain/clients.js';
import { DOC } from '../../domain/constants.js';
import { canSendReminder, isOverdue, reminderMessage } from '../../domain/reminders.js';
import { nowDT } from '../../platform/clock.js';
import { getClient, state, transient } from '../../state/store.js';
import { remPill } from '../components/status-pill.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';

function reminderRows() {
  const apptById = new Map(state.data.appointments.map((a) => [a.id, a]));
  const rows = [];
  for (const r of state.data.reminders) {
    const a = apptById.get(r.appointmentId); if (!a) continue;
    if (r.status === 'pending' && a.status === 'cancelled') continue;
    rows.push({ r, a, c: getClient(a.clientId) });
  }
  const pending = rows.filter((x) => x.r.status === 'pending').sort((x, y) => x.r.scheduledAt < y.r.scheduledAt ? -1 : x.r.scheduledAt > y.r.scheduledAt ? 1 : 0);
  const newest = (x) => x.r.sentAt || x.r.attemptedAt || x.r.scheduledAt;
  const byNewest = (x, y) => newest(x) < newest(y) ? 1 : newest(x) > newest(y) ? -1 : 0;
  const failed = rows.filter((x) => x.r.status === 'failed').sort(byNewest);
  const sent = rows.filter((x) => x.r.status === 'sent').sort(byNewest);
  return { pending, failed, sent, all: failed.concat(pending, sent) };
}

/**
 * Reminders view with filter tabs and paging.
 * @returns {HTMLElement}
 */
export function renderReminders() {
  const ui = state.ui;
  const groups = reminderRows();
  const tabs = [['pending', 'Pending'], ['failed', 'Failed'], ['sent', 'Sent'], ['all', 'All']];
  const rows = groups[ui.reminderFilter] || groups.pending;
  const shown = rows.slice(0, ui.reminderLimit);
  const wrap = h('div', { class: 'reminders' },
    h('div', { class: 'view-head' }, h('h2', { class: 'view-title', id: 'reminders-title', text: 'SMS reminders' }),
      h('p', { class: 'view-sub', style: { flex: '1 1 100%' }, text: 'Each visit gets an SMS scheduled 24 hours before it. In this demo nothing is sent by itself and no real messages go out: use Send now.' })),
    h('div', { class: 'tabs', role: 'group', 'aria-label': 'Filter reminders' }, tabs.map(([key, label]) =>
      h('button', { type: 'button', class: 'tab', id: 'rem-tab-' + key, 'data-action': 'rem-filter', 'data-id': key, 'aria-pressed': String(ui.reminderFilter === key) },
        label, h('span', { class: 'n', text: String(groups[key].length) })))));
  if (!rows.length) {
    const empty = { pending: ['Nothing waiting to send', 'New bookings add a reminder here automatically.'], failed: ['No failed reminders', 'Messages that could not be delivered show up here.'], sent: ['Nothing sent yet', 'Sent reminders will appear here.'], all: ['No reminders', 'Reminders appear when appointments are booked.'] }[ui.reminderFilter];
    wrap.appendChild(h('div', { class: 'card empty' }, h('h3', { text: empty[0] }), h('p', { text: empty[1] })));
    return wrap;
  }
  const ul = h('ul', { class: 'rem-list', 'aria-label': 'Reminders' });
  const thead = h('div', { class: 'rem-head', 'aria-hidden': 'true' }, ['Client', 'Appointment and message', 'Timing', 'Status', ''].map((t) => h('span', { text: t })));
  const now = nowDT();
  for (const { r, a, c } of shown) {
    const sending = transient.sending.has(r.id);
    const st = sending ? 'sending' : r.status;
    let timeText;
    if (sending) timeText = 'Sending now…';
    else if (r.status === 'sent') timeText = 'Sent ' + fmtDTShort(r.sentAt);
    else if (r.status === 'failed') timeText = 'Failed ' + fmtDTShort(r.attemptedAt || r.scheduledAt) + ' — ' + (r.error || 'Unknown error');
    else if (isOverdue(r, now)) timeText = 'Due since ' + fmtDTShort(r.scheduledAt) + ' — not sent yet';
    else timeText = 'Scheduled ' + fmtDTShort(r.scheduledAt);
    const canSend = canSendReminder(r, a, now);
    const tooLate = !canSend && (r.status === 'pending' || r.status === 'failed');
    const msg = r.text || reminderMessage(r, a, c);
    const pill = remPill(st);
    if (st === ui.reminderFilter) pill.classList.add('same-as-tab');
    ul.appendChild(h('li', { id: 'rem-' + r.id, class: 'rem-row st-' + st },
      h('div', { class: 'rem-who' }, h('b', { text: clientName(c) }), h('span', { class: 'ph', text: c ? c.phone : '' })),
      h('div', { class: 'rem-main' },
        h('div', { class: 'rem-appt', text: fmtDateShort(a.date) + ' · ' + fmtTime(a.start) + ' · ' + DOC[a.doctorId].short }),
        h('p', { class: 'rem-msg', title: msg, text: msg })),
      h('span', { class: 'rem-time' + (r.status === 'failed' && !sending ? ' failed' : '') }, r.status === 'failed' && !sending ? icon('alert') : null, timeText),
      h('div', { class: 'rem-st' }, pill),
      h('div', { class: 'rem-side' },
        canSend ? h('button', {
          type: 'button', class: 'btn btn-secondary btn-sm', id: 'rem-' + r.id + '-send', 'data-action': 'rem-send', 'data-id': r.id,
          'aria-disabled': sending ? 'true' : null, 'aria-label': (sending ? 'Sending reminder to ' : (r.status === 'failed' ? 'Retry reminder to ' : 'Send reminder now to ')) + clientName(c)
        }, icon(r.status === 'failed' ? 'reset' : 'send'), h('span', { text: sending ? 'Sending…' : r.status === 'failed' ? 'Retry' : 'Send now' })) : null,
        tooLate ? h('span', { class: 'rem-note', text: a.status === 'cancelled' ? 'Visit cancelled, nothing to send' : 'Visit already started, too late to send' }) : null)));
  }
  const card = h('section', { class: 'card rem-card f-' + ui.reminderFilter, 'aria-labelledby': 'reminders-title' }, thead, ul);
  if (rows.length > shown.length) {
    card.appendChild(h('div', { class: 'more-wrap' },
      h('button', { type: 'button', class: 'btn btn-secondary', id: 'rem-more', 'data-action': 'rem-more' },
        'Show more (' + Math.min(50, rows.length - shown.length) + ' of ' + (rows.length - shown.length) + ' remaining)')));
  }
  wrap.appendChild(card);
  return wrap;
}
