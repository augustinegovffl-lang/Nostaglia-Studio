// The grass that grows around the foot of a 3D thing, see public/composite/tufts.js, in numbers: where its blades grow, how high they are, and that they are always
// the same ones. How it looks in a picture is in blades.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bladesAround, ROWS } from '../public/composite/tufts.js';

const FOOT = { wide: 0.34, deep: 0.17, tall: 0.14 };
const per = ROWS * 2; // points of one blade
const bladesOf = ({ position, root, along, many }) => Array.from({ length: many }, (_, b) => {
  const points = Array.from({ length: per }, (_, i) => [...position.slice((b * per + i) * 3, (b * per + i) * 3 + 3)]);
  return { root: [...root.slice(b * per * 2, b * per * 2 + 2)], high: along[b * per * 3 + 2], points };
});

test('blades grow all around a foot, close to it and never in it, and none is much higher than the grass there', () => {
  const made = bladesAround(FOOT);
  const all = bladesOf(made);
  assert.ok(all.length > 300 && all.length < 600);
  for (const { root: [x, z], high, points } of all) {
    const out = Math.max(Math.abs(x) - FOOT.wide / 2, Math.abs(z) - FOOT.deep / 2);
    assert.ok(out > 0 && out < 0.13, `${out} metres from it`);
    assert.ok(high > 0.3 * FOOT.tall && high < 1.41 * FOOT.tall);
    assert.ok(points[0][1] === 0 && points[1][1] === 0, 'it begins at the ground');
    assert.ok(points.every(([, y]) => y >= 0 && y <= high + 1e-6));
    assert.ok(points.at(-1)[1] > 0.6 * high, 'and its tip is up in the air');
    const [a, b] = points.slice(-2);
    assert.ok(Math.hypot(...a.map((v, i) => v - b[i])) < 1e-6, 'where it ends in a point');
  }
  // On all four sides, and more of them close to it.
  const close = all.filter(({ root: [x, z] }) => Math.max(Math.abs(x) - FOOT.wide / 2, Math.abs(z) - FOOT.deep / 2) < 0.04);
  assert.ok(close.length > 0.55 * all.length, `${close.length} of ${all.length}`);
  for (const [what, is] of [['before it', ([, z]) => z > FOOT.deep / 2], ['behind it', ([, z]) => z < -FOOT.deep / 2], ['left', ([x]) => x < -FOOT.wide / 2], ['right', ([x]) => x > FOOT.wide / 2]]) {
    const metres = /it/.test(what) ? FOOT.wide : FOOT.deep;
    assert.ok(close.filter((b) => is(b.root)).length / metres > 150, `${what}: too few`);
  }
});

test('they are always the same ones, more of them around something larger, and every triangle belongs to one blade', () => {
  const [a, b, large, small] = [FOOT, FOOT, { ...FOOT, wide: 1.4 }, { ...FOOT, wide: 0.05, deep: 0.05 }].map((foot) => bladesAround(foot));
  assert.deepEqual(a.position, b.position, 'or they would change from one scene to the next');
  assert.ok(large.many > 2 * a.many && large.many <= 3 * 420 && small.many < a.many);
  assert.notDeepEqual(bladesAround({ ...FOOT, seed: 2 }).root, a.root);
  assert.equal(a.index.length, a.many * (ROWS - 1) * 6);
  for (let i = 0; i < a.index.length; i += 3) assert.equal(new Set([0, 1, 2].map((k) => Math.floor(a.index[i + k] / per))).size, 1);
  assert.ok(large.many * per < 65536, 'an index is a number of two bytes');
});
