import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidData } from '../../src/domain/data-check.js';
import { generateData } from '../../src/domain/generator.js';
import { clone } from '../../src/core/clone.js';

const fresh = () => clone(generateData('2026-12-21', 642));

test('generated data is valid', () => {
  assert.equal(isValidData(fresh()), true);
});

test('stored data with broken records is rejected (so it gets regenerated)', () => {
  const cases = {
    'null record': (d) => { d.appointments.push(null); },
    'unknown service': (d) => { d.appointments[0].serviceId = 's99'; },
    'unknown status': (d) => { d.appointments[0].status = 'lost'; },
    'impossible date': (d) => { d.appointments[0].date = '2026-12-32'; },
    'non-integer start': (d) => { d.appointments[0].start = '9:30'; },
    'missing client': (d) => { d.appointments[0].clientId = 'c999'; },
    'orphan reminder': (d) => { d.reminders[0].appointmentId = 'a9999'; },
    'duplicate id': (d) => { d.appointments.push(clone(d.appointments[0])); },
    'stale nextId': (d) => { d.nextId.a = 1; },
    'bad client phone': (d) => { d.clients[0].phone = 5; },
    'missing arrays': (d) => { delete d.reminders; }
  };
  for (const [name, breakIt] of Object.entries(cases)) {
    const d = fresh(); breakIt(d);
    assert.equal(isValidData(d), false, name);
  }
  assert.equal(isValidData(null), false);
  assert.equal(isValidData('x'), false);
});
