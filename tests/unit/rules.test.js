import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overlaps, hasStarted, findConflict, validateBooking, canTransition, allowedTargets, TRANSITIONS, mainActionFor, isBlocking, apptEnd, BOOKING_HORIZON_DAYS } from '../../src/domain/rules.js';
import { appt, ctx, TODAY } from './helpers/fixtures.js';

const msgs = (r) => r.errors.map((e) => e.message);
const base = (over) => Object.assign({ clientId: 'c002', serviceId: 's2', doctorId: 'd1', date: '2026-12-22', start: 540 }, over);

test('overlaps: same doctor/date, both blocking, intersecting ranges; back-to-back is fine', () => {
  const a = appt({ id: 'a', start: 570, duration: 45 });
  assert.equal(overlaps(a, appt({ id: 'b', start: 600, duration: 30 })), true, 'partial overlap');
  assert.equal(overlaps(a, appt({ id: 'b', start: 570, duration: 15 })), true, 'same start');
  assert.equal(overlaps(a, appt({ id: 'b', start: 615, duration: 30 })), false, 'back-to-back after');
  assert.equal(overlaps(a, appt({ id: 'b', start: 540, duration: 30 })), false, 'back-to-back before');
  assert.equal(overlaps(a, appt({ id: 'b', start: 600, doctorId: 'd2' })), false, 'other doctor');
  assert.equal(overlaps(a, appt({ id: 'b', start: 600, date: '2026-12-23' })), false, 'other day');
  assert.equal(overlaps(a, appt({ id: 'b', start: 600, status: 'no_show' })), false, 'no-show frees the slot');
  assert.equal(overlaps(a, appt({ id: 'b', start: 600, status: 'cancelled' })), false, 'cancelled frees the slot');
  assert.equal(overlaps(a, Object.assign({}, a)), false, 'same id never overlaps itself');
  assert.deepEqual(['confirmed', 'checked_in', 'done', 'no_show', 'cancelled'].map(isBlocking), [true, true, true, false, false]);
  assert.equal(apptEnd(a), 615);
});

test('hasStarted and findConflict', () => {
  assert.equal(hasStarted(appt({ date: '2026-12-20', start: 900 }), TODAY, 630), true);
  assert.equal(hasStarted(appt({ date: TODAY, start: 630 }), TODAY, 630), true, 'start == now counts as started');
  assert.equal(hasStarted(appt({ date: TODAY, start: 645 }), TODAY, 630), false);
  const hit = appt({ id: 'h', start: 600 });
  assert.equal(findConflict(appt({ start: 615 }), [appt({ start: 540 }), hit]), hit);
  assert.equal(findConflict(appt({ start: 700 }), [hit]), null);
});

test('AC10: an empty form reports every required field', () => {
  const r = validateBooking({}, ctx());
  assert.equal(r.ok, false);
  assert.deepEqual(msgs(r), ['Choose a client.', 'Choose a service.', 'Choose a doctor.', 'Choose a date.', 'Choose a time.']);
  assert.deepEqual(r.errors.map((e) => e.field), ['bk-client', 'bk-service', 'bk-doctor', 'bk-date', 'bk-time']);
});

test('AC11–14: conflicts use the exact message; back-to-back, other doctor and freed slots are accepted', () => {
  const existing = appt({ id: 'e1', clientId: 'c001', doctorId: 'd3', serviceId: 's7', date: '2026-12-22', start: 570, duration: 45 });
  const c = ctx([existing]);
  const expected = 'Dr. Hannah Lindqvist is already booked 9:30–10:15 AM with Jane Ortiz.';
  assert.deepEqual(msgs(validateBooking(base({ doctorId: 'd3', serviceId: 's6', start: 570 }), c)), [expected], 'same start');
  assert.deepEqual(msgs(validateBooking(base({ doctorId: 'd3', serviceId: 's6', start: 600 }), c)), [expected], 'partial overlap');
  assert.equal(validateBooking(base({ doctorId: 'd3', serviceId: 's6', start: 615 }), c).ok, true, 'back-to-back');
  assert.equal(validateBooking(base({ doctorId: 'd1', serviceId: 's1', start: 570 }), c).ok, true, 'same time, other doctor');
  existing.status = 'no_show';
  assert.equal(validateBooking(base({ doctorId: 'd3', serviceId: 's6', start: 570 }), c).ok, true, 'no-show frees the slot');
  existing.status = 'cancelled';
  assert.equal(validateBooking(base({ doctorId: 'd3', serviceId: 's6', start: 570 }), c).ok, true, 'cancelled frees the slot');
});

test('AC15–16: working hours on weekdays and weekends', () => {
  assert.deepEqual(msgs(validateBooking(base({ start: '07:45' }), ctx())), ['Outside working hours (8:00 AM–6:00 PM on Tuesday).']);
  assert.deepEqual(msgs(validateBooking(base({ serviceId: 's3', start: '17:30' }), ctx())), ['Ends after closing time (6:00 PM).']);
  assert.equal(validateBooking(base({ serviceId: 's3', start: '17:00' }), ctx()).ok, true, '60 min ending exactly at close');
  assert.deepEqual(msgs(validateBooking(base({ date: '2026-12-26', start: '14:00' }), ctx())), ['Ends after closing time (2:00 PM).']);
  assert.deepEqual(msgs(validateBooking(base({ date: '2026-12-26', start: '08:45' }), ctx())), ['Outside working hours (9:00 AM–2:00 PM on Saturday).']);
  assert.equal(validateBooking(base({ date: '2026-12-26', start: '13:45' }), ctx()).ok, true, '13:45 for 15 min on Saturday');
});

test('AC17: passed times are rejected for new bookings and moves, not for notes-only edits', () => {
  assert.deepEqual(msgs(validateBooking(base({ date: TODAY, start: 600 }), ctx())), ['This time has already passed.']);
  assert.deepEqual(msgs(validateBooking(base({ date: '2026-12-20', start: 600 }), ctx())), ['This time has already passed.']);
  assert.equal(validateBooking(base({ date: TODAY, start: 630 }), ctx()).ok, true, 'start == now is allowed');
  const past = appt({ id: 'p1', clientId: 'c002', serviceId: 's2', duration: 15, date: '2026-12-20', start: 600, status: 'done' });
  assert.equal(validateBooking(base({ id: 'p1', date: '2026-12-20', start: 600, notes: 'Updated note' }), ctx([past])).ok, true);
  const stale = appt({ id: 'p2', clientId: 'c002', serviceId: 's2', duration: 15, date: '2026-12-20', start: 600, status: 'confirmed' });
  assert.deepEqual(msgs(validateBooking(base({ id: 'p2', date: '2026-12-20', start: 615 }), ctx([stale]))), ['This time has already passed.']);
});

test('AC18: a doctor who does not offer the service', () => {
  assert.deepEqual(msgs(validateBooking(base({ serviceId: 's7', doctorId: 'd1' }), ctx())), ["Dr. Maya Okafor doesn't offer Mole removal."]);
});

test('AC19: new-client fields, phone length and duplicates', () => {
  const nc = (over) => base(Object.assign({ clientMode: 'new', clientId: null, firstName: 'Ana', lastName: 'Lee', phone: '(415) 555-0177' }, over));
  assert.equal(validateBooking(nc({}), ctx()).ok, true);
  assert.equal(validateBooking(nc({ phone: '1 415 555 0177' }), ctx()).ok, true, 'leading country code 1 is accepted');
  assert.deepEqual(msgs(validateBooking(nc({ firstName: ' ', lastName: '', phone: '' }), ctx())), ['Enter first name.', 'Enter last name.', 'Enter a phone number.']);
  assert.deepEqual(msgs(validateBooking(nc({ phone: '415555012' }), ctx())), ['Enter a valid 10-digit phone number.']);
  assert.deepEqual(msgs(validateBooking(nc({ phone: '415.555.0123' }), ctx())), ['A client with this phone already exists: Jane Ortiz.']);
});

test('edits keep their own slot and only check conflicts for blocking statuses', () => {
  const mine = appt({ id: 'm1', clientId: 'c002', serviceId: 's2', duration: 15, start: 600 });
  const other = appt({ id: 'o1', start: 615, duration: 30 });
  assert.equal(validateBooking(base({ id: 'm1', start: 600 }), ctx([mine, other])).ok, true, 'does not conflict with itself');
  assert.equal(validateBooking(base({ id: 'm1', serviceId: 's1', start: 600 }), ctx([mine, other])).ok, false, 'longer service now overlaps');
  mine.status = 'no_show';
  assert.equal(validateBooking(base({ id: 'm1', serviceId: 's1', start: 600 }), ctx([mine, other])).ok, true, 'non-blocking status skips the conflict check');
});

test('only Confirmed (or Cancelled) appointments can change doctor, date or time', () => {
  for (const status of ['checked_in', 'done', 'no_show']) {
    const a = appt({ id: 'm-' + status, clientId: 'c002', serviceId: 's2', duration: 15, date: TODAY, start: 540, status });
    const c = ctx([a]);
    assert.deepEqual(validateBooking(base({ id: a.id, date: '2026-12-22', start: 540 }), c).errors, [{ field: 'bk-date', message: 'Only confirmed appointments can be moved.' }], status + ' date');
    assert.deepEqual(validateBooking(base({ id: a.id, date: TODAY, start: 780 }), c).errors, [{ field: 'bk-time', message: 'Only confirmed appointments can be moved.' }], status + ' time');
    assert.deepEqual(validateBooking(base({ id: a.id, date: TODAY, start: 540, doctorId: 'd2' }), c).errors, [{ field: 'bk-doctor', message: 'Only confirmed appointments can be moved.' }], status + ' doctor');
    assert.equal(validateBooking(base({ id: a.id, date: TODAY, start: 540, notes: 'ok' }), c).ok, true, status + ': notes-only edit still saves');
  }
  const conf = appt({ id: 'mc', clientId: 'c002', serviceId: 's2', duration: 15, date: '2026-12-22', start: 540 });
  assert.equal(validateBooking(base({ id: 'mc', date: '2026-12-23', start: 600 }), ctx([conf])).ok, true, 'confirmed can move');
  const cx = appt({ id: 'mx', clientId: 'c002', serviceId: 's2', duration: 15, date: '2026-12-22', start: 540, status: 'cancelled' });
  assert.equal(validateBooking(base({ id: 'mx', date: '2026-12-23', start: 600 }), ctx([cx])).ok, true, 'cancelled can move before Restore');
});

test('impossible dates and off-grid or out-of-day times are rejected', () => {
  for (const date of ['2026-12-32', '2026-02-31', '2026-13-01', '26-12-22']) assert.deepEqual(msgs(validateBooking(base({ date }), ctx())), ['Choose a date.'], date);
  for (const start of [607, '10:07', -15, 1440, 1.5]) assert.deepEqual(msgs(validateBooking(base({ start }), ctx())), ['Choose a time.'], String(start));
});

test('names are limited to 60 characters', () => {
  const nc = (first, last) => base({ clientMode: 'new', clientId: null, firstName: first, lastName: last, phone: '(415) 555-0177' });
  assert.equal(validateBooking(nc('A'.repeat(60), 'B'.repeat(60)), ctx()).ok, true);
  assert.deepEqual(msgs(validateBooking(nc('A'.repeat(61), 'B'.repeat(61)), ctx())), ['Keep the first name under 60 characters.', 'Keep the last name under 60 characters.']);
});

test('TRANSITIONS table matches the documented status flow', () => {
  assert.deepEqual(TRANSITIONS, {
    confirmed: ['checked_in', 'done', 'no_show', 'cancelled'],
    checked_in: ['done', 'confirmed'],
    done: ['checked_in'],
    no_show: ['confirmed', 'checked_in'],
    cancelled: ['confirmed']
  });
});

test('canTransition: date and start conditions', () => {
  const c = ctx();
  const reason = (a, to, cc) => canTransition(a, to, cc || c).reason;
  const futureToday = appt({ date: TODAY, start: 700 });
  const startedToday = appt({ date: TODAY, start: 600 });
  const tomorrow = appt({ date: '2026-12-22', start: 600 });
  assert.equal(reason(futureToday, 'checked_in'), null);
  assert.equal(reason(futureToday, 'done'), 'not-started');
  assert.equal(reason(futureToday, 'no_show'), 'not-started');
  assert.equal(reason(startedToday, 'done'), null);
  assert.equal(reason(startedToday, 'no_show'), null);
  assert.equal(reason(tomorrow, 'checked_in'), 'not-today');
  assert.equal(reason(tomorrow, 'cancelled'), null);
  assert.equal(reason(appt({ status: 'checked_in' }), 'no_show'), 'not-allowed');
  assert.equal(reason(appt({ status: 'done' }), 'confirmed'), 'not-allowed');
  assert.equal(reason(appt({ status: 'no_show', date: TODAY }), 'checked_in'), null);
  assert.equal(reason(appt({ status: 'no_show', date: '2026-12-20' }), 'checked_in'), 'not-today');
  assert.equal(reason(appt({ status: 'cancelled', date: '2026-12-20' }), 'confirmed'), 'started');
  assert.deepEqual(allowedTargets(tomorrow, c), ['cancelled'], 'AC8: a future Confirmed only offers Cancelled');
  assert.deepEqual(allowedTargets(startedToday, c), ['checked_in', 'done', 'no_show', 'cancelled']);
});

test('canTransition: changes into a blocking status run the overlap check (AC23)', () => {
  const taken = appt({ id: 't1', start: 600 });
  const cancelled = appt({ id: 'cx', start: 600, status: 'cancelled' });
  const c = ctx([taken, cancelled]);
  const r = canTransition(cancelled, 'confirmed', c);
  assert.equal(r.reason, 'overlap');
  assert.equal(r.conflict, taken);
  assert.equal(canTransition(cancelled, 'confirmed', Object.assign({}, c, { checkOverlap: false })).ok, true);
  assert.equal(canTransition(taken, 'cancelled', c).ok, true, 'leaving a blocking status never conflicts');
});

test('mainActionFor', () => {
  assert.deepEqual(mainActionFor(appt({ date: TODAY }), TODAY), { to: 'checked_in', label: 'Check in', icon: 'arrive' });
  assert.equal(mainActionFor(appt({ date: '2026-12-22' }), TODAY), null);
  assert.equal(mainActionFor(appt({ status: 'checked_in', date: '2026-12-20' }), TODAY).to, 'done');
  assert.equal(mainActionFor(appt({ status: 'done' }), TODAY), null);
});

test('bookings more than 12 months ahead are rejected; existing ones can still be edited', () => {
  assert.equal(BOOKING_HORIZON_DAYS, 365);
  assert.equal(validateBooking(base({ date: '2027-12-21' }), ctx()).ok, true, 'exactly 365 days ahead');
  assert.deepEqual(validateBooking(base({ date: '2027-12-22' }), ctx()).errors, [{ field: 'bk-date', message: 'Choose a date within the next 12 months.' }]);
  assert.deepEqual(msgs(validateBooking(base({ date: '2099-12-31' }), ctx())), ['Choose a date within the next 12 months.']);
  const far = appt({ id: 'far', clientId: 'c002', serviceId: 's2', duration: 15, date: '2099-12-30', start: 540 });
  assert.equal(validateBooking(base({ id: 'far', date: '2099-12-30', start: 540, notes: 'n' }), ctx([far])).ok, true, 'unchanged far date: notes still save');
});

