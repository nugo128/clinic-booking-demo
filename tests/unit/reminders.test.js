import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reminderMessage, maxDT, makeReminder, canSendReminder, isOverdue } from '../../src/domain/reminders.js';
import { appt, clients } from './helpers/fixtures.js';

test('SMS template text', () => {
  const jane = clients()[0];
  assert.equal(reminderMessage({}, appt({ serviceId: 's1', doctorId: 'd2', date: '2026-12-21', start: 570 }), jane),
    'Hi Jane, this is a reminder of your GP consultation with Dr. Reyes on Mon, Dec 21 at 9:30 AM. Reply C to confirm or call (415) 555-0100. Linden Street Clinic');
  assert.match(reminderMessage({}, appt({ serviceId: 's7', doctorId: 'd3', start: 780 }), jane), /your mole removal with Dr\. Lindqvist on Tue, Dec 22 at 1:00 PM\./);
});

test('maxDT picks the later local date-time', () => {
  assert.equal(maxDT('2026-12-21T09:30', '2026-12-21T10:42'), '2026-12-21T10:42');
  assert.equal(maxDT('2026-12-22T09:30', '2026-12-21T10:42'), '2026-12-22T09:30');
});

test('makeReminder: 24 h before the visit, never in the past', () => {
  const a = appt({ id: 'a9', date: '2026-12-23', start: 570 });
  assert.deepEqual(makeReminder('r9', a, '2026-12-21T10:42'), { id: 'r9', appointmentId: 'a9', channel: 'sms', status: 'pending', scheduledAt: '2026-12-22T09:30', sentAt: null, error: null, attemptedAt: null });
  assert.equal(makeReminder('r9', appt({ date: '2026-12-22', start: 540 }), '2026-12-21T10:42').scheduledAt, '2026-12-21T10:42');
});

test('only live, future visits can be sent or retried', () => {
  const now = '2026-12-21T10:42';
  const pending = { status: 'pending' }, failed = { status: 'failed' }, sent = { status: 'sent' };
  assert.equal(canSendReminder(pending, appt({ date: '2026-12-22' }), now), true);
  assert.equal(canSendReminder(failed, appt({ date: '2026-12-22' }), now), true);
  assert.equal(canSendReminder(sent, appt({ date: '2026-12-22' }), now), false);
  assert.equal(canSendReminder(failed, appt({ date: '2026-12-22', status: 'cancelled' }), now), false, 'cancelled visit');
  assert.equal(canSendReminder(pending, appt({ date: '2026-12-21', start: 600 }), now), false, 'already started');
});

test('overdue = pending and past its scheduled time', () => {
  assert.equal(isOverdue({ status: 'pending', scheduledAt: '2026-12-21T10:42' }, '2026-12-21T10:42'), true);
  assert.equal(isOverdue({ status: 'pending', scheduledAt: '2026-12-21T10:43' }, '2026-12-21T10:42'), false);
  assert.equal(isOverdue({ status: 'sent', scheduledAt: '2026-12-20T10:00' }, '2026-12-21T10:42'), false);
});
