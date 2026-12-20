import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutLanes } from '../../src/core/lanes.js';

const b = (id, start, duration) => ({ id, start, duration });

test('non-overlapping blocks each get the full width', () => {
  const m = layoutLanes([b('a', 540, 30), b('b', 570, 30)]);
  assert.deepEqual(m.get('a'), { lane: 0, lanes: 1 });
  assert.deepEqual(m.get('b'), { lane: 0, lanes: 1 });
});

test('overlapping blocks split the column and reuse freed lanes', () => {
  const m = layoutLanes([b('a', 540, 60), b('b', 555, 15), b('c', 570, 15), b('d', 660, 15)]);
  assert.deepEqual(m.get('a'), { lane: 0, lanes: 2 });
  assert.deepEqual(m.get('b'), { lane: 1, lanes: 2 });
  assert.deepEqual(m.get('c'), { lane: 1, lanes: 2 }, 'lane 1 is free again at 9:30');
  assert.deepEqual(m.get('d'), { lane: 0, lanes: 1 }, 'a later block starts a new cluster');
});

test('three-way overlap', () => {
  const m = layoutLanes([b('a', 600, 45), b('b', 600, 30), b('c', 615, 15)]);
  assert.equal(m.get('a').lanes, 3);
  assert.deepEqual([m.get('a').lane, m.get('b').lane, m.get('c').lane].sort(), [0, 1, 2]);
});
