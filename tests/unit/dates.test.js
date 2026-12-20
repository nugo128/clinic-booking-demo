// Run in a DST zone so month/year/DST boundaries are exercised for real.
process.env.TZ = 'America/New_York';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pad2, dateStr, parseDate, addDays, isDateStr, weekdayIdx, dtStr, splitDT, parseTimeInput, parseLocalDateTime } from '../../src/core/dates.js';
import { parseQuery } from '../../src/core/query-string.js';

test('dateStr uses the local calendar day, not UTC', () => {
  assert.equal(dateStr(new Date(2026, 11, 20, 23, 30)), '2026-12-20');
  assert.equal(dateStr(new Date(2026, 0, 1, 0, 5)), '2026-01-01');
  assert.equal(pad2(7), '07');
});

test('parseDate returns local midnight (date-only strings are not parsed as UTC)', () => {
  const d = parseDate('2026-12-21');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()], [2026, 11, 21, 0]);
  assert.equal(parseDate('2026-03-08').getHours(), 0, 'DST start day still starts at local midnight');
});

test('addDays crosses month, year and leap-day boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(addDays('2026-01-31', 1), '2026-02-01');
  assert.equal(addDays('2026-12-21', -14), '2026-12-07');
});

test('addDays is stable across DST changes', () => {
  assert.equal(addDays('2026-03-07', 1), '2026-03-08');
  assert.equal(addDays('2026-03-08', 1), '2026-03-09');
  assert.equal(addDays('2026-10-31', 1), '2026-11-01');
  assert.equal(addDays('2026-11-01', 1), '2026-11-02');
  assert.equal(addDays('2026-03-01', 30), '2026-03-31');
});

test('isDateStr and weekdayIdx', () => {
  assert.equal(isDateStr('2026-12-21'), true);
  assert.equal(isDateStr('2026-12-2'), false);
  assert.equal(isDateStr(''), false);
  assert.equal(isDateStr(null), false);
  // Impossible calendar dates are not normalised into valid ones
  for (const bad of ['2026-12-32', '2026-02-31', '2027-02-29', '2026-00-10']) assert.equal(isDateStr(bad), false, bad);
  assert.equal(isDateStr('2028-02-29'), true);
  assert.equal(isDateStr('0050-01-01'), true, 'years below 100 are not mapped to 19xx');
  assert.equal(parseDate('0050-01-01').getFullYear(), 50);
  assert.equal(weekdayIdx('2026-12-21'), 1);
  assert.equal(weekdayIdx('2026-12-20'), 0);
});

test('dtStr rolls minutes outside 0–1439 into the neighbouring day', () => {
  assert.equal(dtStr('2026-12-21', 570), '2026-12-21T09:30');
  assert.equal(dtStr('2026-12-21', -30), '2026-12-20T23:30');
  assert.equal(dtStr('2026-12-31', 1440 + 15), '2027-01-01T00:15');
  assert.deepEqual(splitDT('2026-12-21T09:30'), { date: '2026-12-21', min: 570 });
});

test('parseTimeInput accepts minutes, digit strings and HH:MM', () => {
  assert.equal(parseTimeInput(570), 570);
  assert.equal(parseTimeInput('570'), 570);
  assert.equal(parseTimeInput('07:45'), 465);
  assert.equal(parseTimeInput('9:30'), 570);
  assert.equal(parseTimeInput(''), null);
  assert.equal(parseTimeInput(null), null);
  assert.equal(parseTimeInput('nine'), null);
});

test('?now accepts only in-range local date-times', () => {
  const d = parseLocalDateTime('2026-12-21T10:42');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()], [2026, 11, 21, 10, 42]);
  for (const bad of ['2026-12-21T25:00', '2026-12-21T10:60', '2026-02-30T10:00', '2026-12-21 10:42', '', undefined, '2026-12-21T9:00']) {
    assert.equal(parseLocalDateTime(bad), null, String(bad));
  }
  const dst = parseLocalDateTime('2026-03-08T02:30'); // does not exist in New York: lands on 3:30, no throw
  assert.equal(dst.getDate(), 8);
});

test('malformed %-escapes in the query string are skipped, not thrown', () => {
  assert.deepEqual(parseQuery('?now=2026-12-21T10%3A42&nostorage=1'), { now: '2026-12-21T10:42', nostorage: '1' });
  assert.deepEqual(parseQuery('?x=%'), {});
  assert.deepEqual(parseQuery('?now=%E0%A4%A&nostorage=1'), { nostorage: '1' });
  assert.deepEqual(parseQuery('?a+b=c+d&flag'), { 'a b': 'c d', flag: '' });
  assert.deepEqual(parseQuery(''), {});
});
