import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekRange, computeStats } from '../../src/domain/stats.js';
import { appt } from './helpers/fixtures.js';

test('weekRange: Monday–Sunday, including across a year boundary', () => {
  assert.deepEqual(weekRange('2026-12-20', 'this'), { from: '2026-12-14', to: '2026-12-20' }, 'Sunday belongs to the week before');
  assert.deepEqual(weekRange('2026-12-21', 'this'), { from: '2026-12-21', to: '2026-12-27' });
  assert.deepEqual(weekRange('2026-12-21', 'last'), { from: '2026-12-14', to: '2026-12-20' });
  assert.deepEqual(weekRange('2026-12-31', 'this'), { from: '2026-12-28', to: '2027-01-03' });
});

test('AC32: KPI formulas', () => {
  const range = { from: '2026-12-14', to: '2026-12-20' };
  const data = { appointments: [
    appt({ date: '2026-12-14', start: 600, serviceId: 's1', price: 85, status: 'done' }),
    appt({ date: '2026-12-14', start: 615, serviceId: 's1', price: 85, status: 'done' }),
    appt({ date: '2026-12-15', start: 600, serviceId: 's7', price: 260, status: 'no_show' }),
    appt({ date: '2026-12-16', start: 840, serviceId: 's3', price: 180, status: 'confirmed' }),
    appt({ date: '2026-12-16', start: 840, serviceId: 's2', price: 45, status: 'checked_in' }),
    appt({ date: '2026-12-17', start: 600, serviceId: 's2', price: 45, status: 'cancelled' }),
    appt({ date: '2026-12-21', start: 600, serviceId: 's2', price: 45, status: 'done' })
  ] };
  const st = computeStats(data, range);
  assert.equal(st.bookings, 5);
  assert.equal(st.cancellations, 1);
  assert.equal(st.noShowRate, 1 / 3);
  assert.equal(st.revenueDone, 170);
  assert.equal(st.revenueProjected, 170 + 180 + 45);
  assert.deepEqual(st.days.map((d) => d.count), [2, 1, 2, 0, 0, 0, 0]);
  assert.equal(st.days[0].label, 'Mon');
  assert.equal(st.hours.find((h) => h.hour === 10).count, 3);
  assert.equal(st.hours.find((h) => h.hour === 14).count, 2);
  assert.deepEqual(st.services.map((x) => [x.id, x.done, x.projected]), [['s3', 0, 180], ['s1', 170, 170], ['s2', 0, 45]], 'sorted by projected, cancelled and no-show excluded');
});

test('No-show rate is null ("—") when nothing has finished', () => {
  const st = computeStats({ appointments: [appt({ date: '2026-12-22', status: 'confirmed' })] }, { from: '2026-12-21', to: '2026-12-27' });
  assert.equal(st.noShowRate, null);
  assert.equal(st.bookings, 1);
});
