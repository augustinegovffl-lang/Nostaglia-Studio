// What the viewer's own steps and clothes sound like in a scene of somebody's own files.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.NOSTALGIA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-own-sounds-'));
test.after(() => fs.rmSync(process.env.NOSTALGIA_DATA_DIR, { recursive: true, force: true }));
const { clothesOf, onRoad, STEPS, underFoot } = await import('../public/composite/own-sounds.js');
const { library } = await import('../src/mix.js');
const all = library();

test('a foot that lands on the road is heard on earth, and every other one in the grass beside it', () => {
  const road = { line: [[-6, 9.8], [0, 9.3], [6, 8.4]], wide: 3 };
  assert.ok(onRoad(road, 0, 9.3) && onRoad(road, 0, 8) && onRoad(road, 3, 8.9));
  assert.ok(!onRoad(road, 0, 7.5) && !onRoad(road, 0, 11.2) && !onRoad(road, 12, 7.5) && !onRoad(undefined, 0, 9.3));
  assert.equal(underFoot(road, 'grass', { side: 0, far: 2 }), 'grass');
  assert.equal(underFoot(road, 'grass', { side: 0, far: 8.2 }), 'earth');
  assert.equal(underFoot(road, 'stones', { side: 0, far: 2 }), 'stones', 'what somebody has chosen counts');
  assert.equal(underFoot(undefined, 'grass', {}), 'grass', 'a camera that only walks says nothing about its feet');
});

test('no recording comes twice in a row, and every one of them is there', () => {
  for (const [ground, { names }] of Object.entries(STEPS)) {
    assert.ok(names.length >= 5 && new Set(names).size === names.length, ground);
    for (const name of names) assert.ok(all[name], name);
  }
});

test('clothes are heard when somebody gets up out of the car or bends down, and not for a small nod', () => {
  const out = clothesOf({ leaves: { at: 2, seconds: 4.9 } });
  assert.deepEqual(out.map((c) => c.name), ['cloth-1', 'cloth-2', 'cloth-up']);
  assert.ok(out.at(-1).t > 5 && out.at(-1).t < 5.4, 'the jacket, when they stand up beside the car');
  const back = [{ at: 1, crouch: 0.45, lean: 30, over: 1 }, { at: 3, crouch: 0, lean: 0, over: 1.2 }, { at: 5, crouch: 0.03, lean: 2, over: 1 }];
  const bent = clothesOf({ back });
  assert.deepEqual(bent.map((c) => [c.name, c.t]), [['cloth-2', 1.32], ['cloth-1', 3.384]]);
  for (const c of [...out, ...bent]) assert.ok(all[c.name] && c.loud > 0 && c.loud < 0.3, 'never louder than what the hands do');
  assert.deepEqual(clothesOf({}), []);
});
