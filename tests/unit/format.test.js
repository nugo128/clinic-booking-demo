import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtTime, fmtTimeShort, fmtRange, fmtHour, fmtMoney, plural, fmtDateLong, fmtDateShort, fmtMD, fmtDTShort, PCT } from '../../src/core/format.js';

test('fmtTime handles midnight and noon', () => {
  assert.equal(fmtTime(0), '12:00 AM');
  assert.equal(fmtTime(570), '9:30 AM');
  assert.equal(fmtTime(720), '12:00 PM');
  assert.equal(fmtTime(1065), '5:45 PM');
  assert.equal(fmtTimeShort(570), '9:30');
  assert.equal(fmtHour(10), '10 AM');
  assert.equal(fmtHour(13), '1 PM');
});

test('fmtRange shares the meridiem only when both ends match', () => {
  assert.equal(fmtRange(570, 615), '9:30–10:15 AM');
  assert.equal(fmtRange(690, 735), '11:30 AM–12:15 PM');
  assert.equal(fmtRange(780, 810), '1:00–1:30 PM');
});

test('money, percent and plurals', () => {
  assert.equal(fmtMoney(1005), '$1,005');
  assert.equal(fmtMoney(0), '$0');
  assert.equal(fmtMoney(undefined), '$0');
  assert.equal(PCT.format(1 / 16), '6.3%');
  assert.equal(plural(1, 'visit'), '1 visit');
  assert.equal(plural(3, 'visit'), '3 visits');
  assert.equal(plural(2, 'match', 'matches'), '2 matches');
});

test('date labels (en-US)', () => {
  assert.equal(fmtDateLong('2026-12-20'), 'Sunday, December 20, 2026');
  assert.equal(fmtDateLong('2027-01-01'), 'Friday, January 1, 2027');
  assert.equal(fmtDateShort('2026-12-21'), 'Mon, Dec 21');
  assert.equal(fmtMD('2026-12-21'), 'Dec 21');
  assert.equal(fmtDTShort('2026-12-19T09:31'), 'Dec 19, 9:31 AM');
});
