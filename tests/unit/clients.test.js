import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientName, clientMatches, sortClients, clientStats, normPhone, formatPhone, isUpcoming } from '../../src/domain/clients.js';
import { appt, clients, TODAY } from './helpers/fixtures.js';

const names = (q) => sortClients(clients()).filter((c) => clientMatches(c, q)).map(clientName);

test('AC28: search ignores case and accents and matches "first last"', () => {
  assert.deepEqual(names('ortiz'), ['Jane Ortiz']);
  assert.deepEqual(names('ORTIZ'), ['Jane Ortiz']);
  assert.deepEqual(names('zoe'), ['Zoë Chen']);
  assert.deepEqual(names('munoz'), ['Luis Muñoz']);
  assert.deepEqual(names('jane ort'), ['Jane Ortiz']);
  assert.deepEqual(names('   '), ['Zoë Chen', 'Luis Muñoz', 'Jane Ortiz']);
  assert.deepEqual(names('nobody'), []);
});

test('AC28: 3+ digits match the digits-only phone; fewer do not', () => {
  assert.deepEqual(names('0123'), ['Jane Ortiz']);
  assert.deepEqual(names('(415) 555-0123'), ['Jane Ortiz']);
  assert.deepEqual(names('01'), []);
});

test('sortClients orders by last name, then first name, without mutating', () => {
  const input = clients();
  assert.deepEqual(sortClients(input).map((c) => c.lastName), ['Chen', 'Muñoz', 'Ortiz']);
  assert.equal(input[0].lastName, 'Ortiz');
  assert.equal(clientName(null), 'Unknown client');
});

test('AC30: clientStats totals', () => {
  const data = {
    clients: clients(),
    appointments: [
      appt({ clientId: 'c001', date: '2026-12-10', status: 'done', price: 85 }),
      appt({ clientId: 'c001', date: '2026-12-15', start: 540, status: 'done', price: 180 }),
      appt({ clientId: 'c001', date: '2026-12-18', status: 'no_show', price: 45 }),
      appt({ clientId: 'c001', date: '2026-12-19', status: 'cancelled', price: 45 }),
      appt({ clientId: 'c001', date: '2026-12-28', status: 'confirmed', start: 600 }),
      appt({ clientId: 'c001', date: '2026-12-23', status: 'confirmed', start: 660 }),
      appt({ clientId: 'c001', date: TODAY, status: 'confirmed', start: 540, duration: 30 })
    ]
  };
  const st = clientStats(data, TODAY, 630).get('c001');
  assert.equal(st.visits, 2);
  assert.equal(st.noShows, 1);
  assert.equal(st.spend, 265);
  assert.equal(st.lastVisit.date, '2026-12-15');
  assert.equal(st.next.date, '2026-12-23', 'today 9:00–9:30 already ended, so the next is Dec 23');
  assert.deepEqual(clientStats(data, TODAY, 630).get('c002'), { visits: 0, noShows: 0, spend: 0, lastVisit: null, next: null });
});

test('normPhone/formatPhone: one normalisation for validation and saving', () => {
  assert.equal(normPhone('(415) 555-0177'), '4155550177');
  assert.equal(normPhone('+1 415 555 0177'), '4155550177');
  assert.equal(normPhone('2415550177x'), '2415550177');
  assert.equal(normPhone('24155501771'), null, '11 digits without a leading 1');
  assert.equal(normPhone('415555012'), null);
  assert.equal(formatPhone('4155550177'), '(415) 555-0177');
});

test('isUpcoming', () => {
  assert.equal(isUpcoming(appt({ date: TODAY, start: 540, duration: 30 }), TODAY, 630), false, 'ended today');
  assert.equal(isUpcoming(appt({ date: TODAY, start: 620, duration: 30 }), TODAY, 630), true, 'running');
  assert.equal(isUpcoming(appt({ date: TODAY, start: 540, status: 'checked_in' }), TODAY, 630), true);
  assert.equal(isUpcoming(appt({ date: '2026-12-22', status: 'no_show' }), TODAY, 630), false);
});
