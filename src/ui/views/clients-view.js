// Clients view: list, detail tiles, upcoming visits, history.
import { parseDate } from '../../core/dates.js';
import { fmtDateShort, fmtMD, fmtMDY, fmtMoney, fmtRange, fmtTime, plural } from '../../core/format.js';
import { normalize } from '../../core/strings.js';
import { clientMatches, clientName, clientStats, isUpcoming, sortClients } from '../../domain/clients.js';
import { DOC, STATUS_LABEL, SVC } from '../../domain/constants.js';
import { apptEnd, hasStarted } from '../../domain/rules.js';
import { nowMinutes } from '../../platform/clock.js';
import { mqDesk, mqWide, mqXL } from '../../platform/media.js';
import { getClient, state, transient } from '../../state/store.js';
import { statusPill } from '../components/status-pill.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';

/**
 * Decorative initials avatar with a stable tint per client.
 * @param {import('../../domain/types.js').Client} c
 * @param {string} [cls]
 * @returns {HTMLElement}
 */
function clientAvatar(c, cls) {
  let n = 0;
  for (const ch of c.id) n = (n * 31 + ch.charCodeAt(0)) % 997;
  return h('span', { class: (cls || 'cl-av') + ' av-' + (n % 4 + 1), 'aria-hidden': 'true', text: ((c.firstName || ' ')[0] + (c.lastName || ' ')[0]).toUpperCase() });
}

/**
 * Clients view: searchable list plus detail (master-detail at >= 1100px).
 * @returns {HTMLElement}
 */
export function renderClients() {
  const ui = state.ui;
  const desk = mqDesk.matches;
  const stats = clientStats(state.data, transient.today, nowMinutes());
  const wrap = h('div', { class: 'clients' });
  const showDetail = !!ui.clientId;
  if (showDetail && !desk) {
    wrap.appendChild(h('div', { style: { 'margin-bottom': '12px' } },
      h('a', { class: 'btn btn-ghost', href: '#clients', id: 'back-to-clients', style: { 'padding-left': '8px' } }, icon('arrowL'), 'Back to clients')));
    wrap.appendChild(renderClientDetail(ui.clientId, stats));
    return wrap;
  }
  wrap.appendChild(h('div', { class: 'view-head' }, h('h2', { class: 'view-title', id: 'clients-title', text: 'Clients' })));
  const layout = h('div', { class: 'clients-layout' }, renderClientList(stats));
  if (desk) {
    layout.appendChild(showDetail ? renderClientDetail(ui.clientId, stats)
      : h('div', { class: 'card empty select-pane' }, icon('users'), h('h3', { text: 'Select a client' }),
        h('p', { text: 'Pick someone from the list to see their details, upcoming visits and history.' }),
        h('button', { type: 'button', class: 'btn btn-secondary', id: 'book-new-client', 'data-action': 'book-new-client' }, icon('plus'), 'Book for a new client'),
        h('p', { class: 'hint' }, 'Press ', h('kbd', { text: '/' }), ' to search')));
  }
  wrap.appendChild(layout);
  return wrap;
}

function renderClientList(stats) {
  const q = state.ui.clientQuery;
  const card = h('section', { class: 'card client-list-card', 'aria-label': 'Client list' },
    h('div', { class: 'search-wrap' },
      h('label', { for: 'client-search', class: 'field-label', text: 'Search clients', style: { display: 'block', 'margin-bottom': '6px' } }),
      h('div', { class: 'search-box' }, icon('search'),
        h('input', { type: 'search', id: 'client-search', placeholder: 'Name or phone', autocomplete: 'off', maxlength: '80', value: q, 'aria-describedby': 'client-count', 'aria-controls': 'client-results' })),
      h('p', { class: 'list-count', id: 'client-count', 'aria-live': 'polite', 'aria-atomic': 'true' })),
    h('div', { id: 'client-results' }));
  fillClientResults(card, stats);
  return card;
}

function fillClientResults(root, stats) {
  const q = state.ui.clientQuery;
  const all = sortClients(state.data.clients);
  const rows = all.filter((c) => clientMatches(c, q));
  const searching = normalize(q) !== '';
  root.querySelector('#client-count').textContent = searching ? plural(rows.length, 'match', 'matches') : plural(all.length, 'client');
  const host = root.querySelector('#client-results');
  // One empty state at a time — the detail pane's call to action steps back while a search finds nothing.
  const pane = root.parentElement && root.parentElement.querySelector('.select-pane');
  if (pane) pane.classList.toggle('is-quiet', !rows.length);
  if (!rows.length) {
    host.replaceChildren(h('div', { class: 'empty' },
      h('h3', { id: 'no-match', text: 'No clients match "' + q.trim() + '"' }),
      h('p', { text: 'Check the spelling, or search by phone number.' }),
      h('button', { type: 'button', class: 'btn btn-secondary', id: 'clear-search', 'data-action': 'clear-search' }, 'Clear search')));
    return;
  }
  const ul = h('ul', { class: 'client-rows' });
  for (const c of rows) {
    const st = stats.get(c.id);
    ul.appendChild(h('li', null, h('a', {
      class: 'client-row', id: 'client-' + c.id, href: '#clients/' + encodeURIComponent(c.id),
      'aria-current': state.ui.clientId === c.id ? 'page' : null
    },
    clientAvatar(c),
    h('span', { class: 'nm', text: c.lastName + ', ' + c.firstName }),
    h('span', { class: 'vc', text: plural(st.visits, 'visit') }),
    h('span', { class: 'ph', text: c.phone }),
    h('span', { class: 'lv', text: st.lastVisit ? 'Last ' + (st.lastVisit.date.slice(0, 4) === transient.today.slice(0, 4) ? fmtMD(st.lastVisit.date) : fmtMDY(st.lastVisit.date)) : 'No visits yet' }))));
  }
  host.replaceChildren(ul);
}

/**
 * Re-filter the client list in place while typing: the search field and the live count node stay
 * the same elements, so focus, IME composition and screen-reader announcements are kept.
 * @returns {boolean} false when the list isn't on screen (caller should render instead)
 */
export function updateClientResults() {
  const card = document.querySelector('.client-list-card');
  if (!card) return false;
  fillClientResults(card, clientStats(state.data, transient.today, nowMinutes()));
  return true;
}

function renderClientDetail(id, stats) {
  const c = getClient(id);
  if (!c) {
    return h('section', { class: 'card empty', 'aria-labelledby': 'client-missing' },
      h('h2', { class: 'view-title', id: 'client-missing', text: 'Client not found' }),
      h('p', { text: 'This client may have been removed when the demo data was reset.' }),
      h('a', { class: 'btn btn-secondary', href: '#clients', id: 'missing-back' }, icon('arrowL'), 'Back to clients'));
  }
  const today = transient.today, nowMin = nowMinutes();
  const st = stats.get(c.id);
  const mine = state.data.appointments.filter((a) => a.clientId === c.id);
  const upcoming = mine.filter((a) => isUpcoming(a, today, nowMin))
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start);
  const upIds = new Set(upcoming.map((a) => a.id));
  const history = mine.filter((a) => !upIds.has(a.id) && hasStarted(a, today, nowMin))
    .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.start - a.start);
  const age = parseDate(today).getFullYear() - c.birthYear;

  const sec = h('section', { class: 'card detail', 'aria-labelledby': 'client-name' });
  sec.appendChild(h('div', { class: 'detail-head' },
    clientAvatar(c, 'cl-av cl-av-lg'),
    h('div', { class: 'detail-who' },
      h('h2', { class: 'view-title', id: 'client-name', text: clientName(c) }),
      h('div', { class: 'contact' },
        h('span', null, icon('phone'), h('span', { class: 'tnum', text: c.phone })),
        h('span', null, icon('mail'), h('span', { text: c.email || 'No email on file' })),
        c.birthYear ? h('span', null, icon('cake'), h('span', { text: 'Born ' + c.birthYear + ' · ' + age + ' yrs' })) : null)),
    h('button', { type: 'button', class: 'btn btn-primary', id: 'book-for-client', 'data-action': 'book-client', 'data-id': c.id }, icon('plus'), 'Book appointment')));

  const tile = (label, value, sub) => h('div', { class: 'tile' }, h('dt', { text: label }), h('dd', null, value, sub ? h('small', { text: sub }) : null));
  sec.appendChild(h('dl', { class: 'tiles' },
    tile('Visits', String(st.visits), 'completed'),
    tile('No-shows', String(st.noShows)),
    tile('Last visit', st.lastVisit ? fmtMD(st.lastVisit.date) : '—', st.lastVisit ? SVC[st.lastVisit.serviceId].name : null),
    tile('Next appointment', st.next ? fmtDateShort(st.next.date) : '—', st.next ? fmtTime(st.next.start) + ' · ' + DOC[st.next.doctorId].short : null),
    tile('Lifetime spend', fmtMoney(st.spend))));

  const upSec = h('div', null, h('h3', { class: 'section-title', text: 'Upcoming' }));
  if (!upcoming.length) upSec.appendChild(h('p', { class: 'muted', text: 'No upcoming appointments.' }));
  else upSec.appendChild(h('ul', { class: 'upcoming' }, upcoming.map((a) => h('li', null,
    h('button', { type: 'button', class: 'up-row', id: 'up-' + a.id, 'data-action': 'open-appt', 'data-id': a.id, 'aria-label': 'Edit ' + fmtDateShort(a.date) + ', ' + fmtRange(a.start, apptEnd(a)) + ', ' + SVC[a.serviceId].name + ', ' + DOC[a.doctorId].short + ', ' + STATUS_LABEL[a.status] },
      h('span', { class: 'when', text: fmtDateShort(a.date) + ' · ' + fmtTime(a.start) }),
      h('span', { class: 'what', text: SVC[a.serviceId].name + ' · ' + DOC[a.doctorId].short }),
      statusPill(a.status))))));
  sec.appendChild(upSec);

  const hist = h('div', null, h('h3', { class: 'section-title', text: 'Visit history' }));
  if (!history.length) hist.appendChild(h('p', { class: 'muted', text: 'No past visits yet.' }));
  else if (!mqWide.matches || (mqDesk.matches && !mqXL.matches)) { // List when the detail pane is too narrow for the table
    hist.appendChild(h('ul', { class: 'hist-list', 'aria-label': 'Visit history, newest first' }, history.map((a) => h('li', null,
      h('span', { class: 'w', text: fmtMDY(a.date) + ' · ' + fmtTime(a.start) }),
      h('span', { class: 'p' + (a.status === 'done' ? '' : ' muted'), text: a.status === 'done' ? fmtMoney(a.price) : '—' }),
      h('span', { class: 'd', text: SVC[a.serviceId].name + ' · ' + DOC[a.doctorId].short }),
      h('span', { style: { 'text-align': 'right' } }, statusPill(a.status))))));
  } else {
    hist.appendChild(h('div', { class: 'table-wrap history-table' }, h('table', { class: 'data' },
      h('caption', { class: 'sr-only', text: 'Visit history for ' + clientName(c) + ', newest first' }),
      h('thead', null, h('tr', null, ['Date', 'Time', 'Doctor', 'Service', 'Status'].map((t) => h('th', { scope: 'col', text: t })), h('th', { scope: 'col', class: 'r', text: 'Price' }))),
      h('tbody', null, history.map((a) => h('tr', null,
        h('td', { text: fmtMDY(a.date) }),
        h('td', { text: fmtTime(a.start) }),
        h('td', { text: DOC[a.doctorId].short }),
        h('td', { class: 'wrap', text: SVC[a.serviceId].name }),
        h('td', null, statusPill(a.status)),
        h('td', { class: 'r' + (a.status === 'done' ? '' : ' muted'), text: a.status === 'done' ? fmtMoney(a.price) : '—' })))))));
  }
  sec.appendChild(hist);
  return sec;
}
