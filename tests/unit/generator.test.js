import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateData } from '../../src/domain/generator.js';
import { overlaps } from '../../src/domain/rules.js';
import { hoursFor } from '../../src/domain/constants.js';
import { digitsOnly } from '../../src/core/strings.js';
import { addDays } from '../../src/core/dates.js';

const TODAY = '2026-12-21'; // Monday
const NOW = 10 * 60 + 30;
const data = generateData(TODAY, NOW);
const todays = data.appointments.filter((a) => a.date === TODAY);

test('same inputs give identical data (seeded)', () => {
  assert.deepEqual(generateData(TODAY, NOW), data);
});

test('120 clients, unique phones, exactly two invalid 8-digit phones', () => {
  assert.equal(data.clients.length, 120);
  assert.equal(new Set(data.clients.map((c) => digitsOnly(c.phone))).size, 120);
  const bad = data.clients.filter((c) => digitsOnly(c.phone).length < 10);
  assert.equal(bad.length, 2);
  assert.ok(bad.every((c) => digitsOnly(c.phone).length === 8));
  assert.ok(data.clients.every((c) => /^\(\d{3}\) 555-01/.test(c.phone)), 'fictional 555 numbers');
  assert.ok(data.clients.some((c) => c.lastName === 'Ortiz') && data.clients.some((c) => c.firstName === 'Zoë'));
});

test('appointments stay inside opening hours, in range, and never double-book a doctor', () => {
  for (const a of data.appointments) {
    const { open, close } = hoursFor(a.date);
    assert.ok(a.start >= open && a.start + a.duration <= close, a.id + ' within hours');
    assert.ok(a.date >= addDays(TODAY, -14) && a.date <= addDays(TODAY, 7), a.id + ' within range');
  }
  for (let i = 0; i < data.appointments.length; i++) {
    for (let j = i + 1; j < data.appointments.length; j++) {
      assert.equal(overlaps(data.appointments[i], data.appointments[j]), false);
    }
  }
});

test('AC3/AC4: today is shaped around now', () => {
  const ended = todays.filter((a) => a.start + a.duration <= NOW);
  assert.ok(ended.length > 0);
  assert.ok(ended.every((a) => a.status === 'done' || a.status === 'no_show' || a.status === 'cancelled'));
  assert.ok(ended.some((a) => a.status === 'no_show'), 'at least one no-show');
  const inProgress = todays.filter((a) => a.start <= NOW && NOW < a.start + a.duration && a.status !== 'cancelled');
  assert.ok(inProgress.every((a) => a.status === 'checked_in' && a.arrivedAt === a.start - 5));
  assert.ok(todays.some((a) => a.status === 'checked_in'));
  assert.equal(todays.filter((a) => a.status === 'cancelled').length, 1, 'exactly one cancelled today');
  const later = todays.filter((a) => a.start > NOW && a.status !== 'cancelled' && a.status !== 'checked_in');
  assert.ok(later.every((a) => a.status === 'confirmed'));
  assert.ok(todays.filter((a) => a.status === 'checked_in').every((a) => a.arrivedAt <= NOW));
});

test('reminders: one per non-cancelled visit in today−3 … today+7, sent/failed only once due', () => {
  const byId = new Map(data.appointments.map((a) => [a.id, a]));
  const nowS = TODAY + 'T10:30';
  for (const r of data.reminders) {
    const a = byId.get(r.appointmentId);
    assert.notEqual(a.status, 'cancelled');
    assert.ok(a.date >= addDays(TODAY, -3) && a.date <= addDays(TODAY, 7));
    if (r.status === 'pending') assert.ok(r.scheduledAt > nowS);
    else assert.ok(r.scheduledAt <= nowS);
    if (r.status === 'failed') assert.ok(['Invalid phone number', 'Carrier rejected message'].includes(r.error));
  }
  const ids = new Set(data.reminders.map((r) => r.appointmentId));
  assert.equal(ids.size, data.reminders.length, 'one reminder per appointment');
  assert.deepEqual(data.nextId, { c: 121, a: data.appointments.length + 1, r: data.reminders.length + 1 });
});

test('after closing time today still has a no-show and exactly one cancellation', () => {
  for (let i = 0; i < 28; i++) {
    const day = addDays('2026-12-01', i);
    const d = generateData(day, 23 * 60 + 59).appointments.filter((a) => a.date === day);
    assert.ok(d.some((a) => a.status === 'no_show'), day + ' has a no-show');
    assert.equal(d.filter((a) => a.status === 'cancelled').length, 1, day + ' has one cancellation');
  }
});
