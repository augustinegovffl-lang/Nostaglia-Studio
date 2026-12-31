// Small copies of pictures, see public/composite/shrink.js: smaller by half at a time, so that every browser gives the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { halvings } from '../public/composite/shrink.js';

test('a picture never gets smaller by more than half at once, and ends exactly as large as it should be', () => {
  for (const [from, to] of [[[832, 1472], [48, 85.33]], [[4032, 3024], [96, 72]], [[861, 627], [96, 69.9]], [[33, 700], [20, 21]], [[160, 90], [160, 90]], [[40, 30], [96, 72]], [[5000, 3], [10, 0.006]]]) {
    const list = halvings(from, to);
    assert.deepEqual(list.at(-1), to.map((v) => Math.max(1, Math.round(v))), `${from} to ${to}`);
    let last = from;
    for (const next of list) { for (const i of [0, 1]) assert.ok(next[i] >= Math.floor(last[i] / 2) && (next[i] <= last[i] || last[i] < to[i]), `${from} to ${to}: ${last} to ${next}`); last = next; }
    assert.ok(list.length <= 10);
  }
  assert.deepEqual(halvings([832, 1472], [48, 85]), [[416, 736], [208, 368], [104, 184], [52, 92], [48, 85]]);
});
