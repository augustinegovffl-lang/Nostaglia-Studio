// The visual profile of somebody's own pictures: what is measured in them, whether a new picture still has the same colours, proportions and style, and what is
// said about it. The pictures are drawn here, point by point.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { figure, lit, pictures } from './drawn.js';
import { sandbox } from './helpers.js';

const dir = sandbox();
await import('../src/storyboard.js');
const { allWords, cleanLooks, compareLooks, lookAtTheirs, numbersOf, surfaceOf, toldNumbers } = await import('../src/approval/profile.js');

const picture = pictures(dir);
const states = (rows) => Object.fromEntries(rows.map((r) => [r.id, r.state]));

test('a flat drawing is told from a shaded figure, also with an uneven background and a shadow on the ground', async () => {
  const own = await numbersOf(picture('own', figure()));
  assert.equal(own.alone, true);
  assert.equal(surfaceOf(own), 'flat');
  assert.ok(own.inks > 0.9, `its outline is dark: ${own.inks}`);
  assert.equal(surfaceOf(await numbersOf(picture('bare', figure({ ink: false })))), 'flat', 'without outlines too');
  // In front of a grey wall that gets darker to one side, with a soft shadow below the feet.
  const wall = (x, y) => { const v = 215 - x * 0.12 - 60 * Math.exp(-(((x - 150) / 70) ** 2) - (((y - 364) / 9) ** 2)); return [v, v + 2, v + 6]; };
  const doll = await numbersOf(picture('doll', figure({ ink: false, shade: lit }), { back: wall }));
  assert.deepEqual([doll.alone, surfaceOf(doll), doll.shape.whole], [true, 'shaded', true]);
  assert.ok(Math.abs(doll.shape.wide / own.shape.wide - 1) < 0.06, `the wall and the shadow are not part of it: ${doll.shape.wide} and ${own.shape.wide}`);
  // Saved with losses, as pictures from the internet are.
  const lossy = path.join(dir, 'lossy.jpg');
  const back = path.join(dir, 'lossy.png');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(dir, 'own.png'), '-q:v', '12', lossy]);
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', lossy, back]);
  assert.equal(surfaceOf(await numbersOf(back)), 'flat');
  assert.equal((await numbersOf(picture('scene', figure(), { back: (x, y) => [40 + x, 90 + y / 3, 200 - y / 2] }))).alone, false, 'in a scene it is not alone');
});

test('a new picture is held against the original: colours, proportions and style, and it says what it can\'t tell', async () => {
  const own = await numbersOf(path.join(dir, 'own.png'));
  const held = async (name, what, more = {}) => compareLooks(own, await numbersOf(picture(name, figure(what), more.picture)), { name: 'Fern', ...more });
  assert.deepEqual(states(await held('again', {})), { colours: 'same', shape: 'same', surface: 'same' });
  // Another coat.
  let rows = await held('blue', { coat: [60, 80, 190] });
  assert.equal(rows[0].state, 'changed');
  assert.match(rows[0].text, /^The green of your picture is not in it any more/);
  // Wider, and with a larger head.
  rows = await held('wide', { wide: 1.3 });
  assert.match(rows.find((r) => r.id === 'shape').text, /^It is wider than in your picture, by about \d+ percent\.$/);
  rows = await held('head', { head: 1.45 });
  assert.equal(states(rows).shape, 'changed', JSON.stringify(rows));
  // A drawing that became a doll is a fault when it should stay as it is, and what was asked for when it was adapted.
  rows = await held('doll-2', { ink: false, shade: lit });
  assert.deepEqual([states(rows).surface, states(rows).colours], ['changed', 'same']);
  rows = await held('doll-3', { ink: false, shade: lit }, { way: 'adapt' });
  assert.match(rows.find((r) => r.id === 'surface').text, /this one is not\. That is the other style that you chose\.$/);
  assert.equal(states(rows).surface, 'wanted');
  // In a scene nothing can be measured this way, and that is no mistake.
  rows = await held('in-scene', {}, { picture: { back: (x, y) => [40 + x, 90 + y / 3, 200 - y / 2] } });
  assert.deepEqual(rows.map((r) => [r.state, /shows more than Fern alone/.test(r.text)]), [['unsure', true]]);
});

test('of a place the light and the large colours are compared', async () => {
  const evening = (x, y) => (y < 200 ? [150 - y / 4, 50, 45] : [40, 30, 22]);
  const own = await numbersOf(picture('evening', () => null, { back: evening }));
  assert.deepEqual(states(compareLooks(own, await numbersOf(picture('evening-2', () => null, { back: (x, y) => evening(x, y).map((v) => v + 6) })), { name: 'the hill', sort: 'place' })), { light: 'same', colours: 'same' });
  const rows = compareLooks(own, await numbersOf(picture('day', () => null, { back: (x, y) => (y < 200 ? [150, 200, 250] : [120, 220, 90]) })), { name: 'the hill', sort: 'place' });
  assert.deepEqual(states(rows), { light: 'changed', colours: 'changed' });
  assert.equal(rows[0].text, 'It is much brighter than your picture.');
  assert.deepEqual(toldNumbers(own, 'place').map((t) => t.id), ['light', 'colours']);
});

test('what is written in a profile stands behind the description, and every own picture is measured once', async () => {
  assert.deepEqual(cleanLooks('character', { face: ' light stubble. ', body: '', shape: 'not for people' }), { face: 'light stubble' });
  assert.equal(allWords({ type: 'character', description: 'A tired driver', looks: { clothes: 'green coat', face: 'light stubble' } }), 'A tired driver, face: light stubble, clothes: green coat');
  assert.equal(allWords({ type: 'vehicle', description: '', looks: {} }), '');
  const told = toldNumbers(await numbersOf(path.join(dir, 'own.png')), 'character');
  assert.deepEqual(told.map((t) => t.id), ['colours', 'shape', 'surface']);
  assert.match(told[0].text, /green/);
  assert.match(told[1].text, /times as tall as wide/);
  const project = { assets: [{ id: 'a', kind: 'character', file: 'own.png' }, { id: 'b', kind: 'character', file: 'scene.png' }, { id: 'c', kind: 'place', file: 'evening.png' }], uses: [{ id: 'd', type: 'vehicle', pictures: ['doll.png'] }] };
  assert.equal(await lookAtTheirs(project, dir), true);
  assert.deepEqual([...project.assets, ...project.uses].map((x) => x.seen), [{ of: 'own.png', flat: true }, { of: 'scene.png', flat: false }, undefined, { of: 'doll.png', flat: false }]);
  assert.equal(await lookAtTheirs(project, dir), false, 'nothing is measured twice');
  fs.rmSync(path.join(dir, 'own.png'));
  assert.equal(await lookAtTheirs({ assets: [{ id: 'a', kind: 'character', file: 'gone.png' }] }, dir), true, 'a picture that is gone stops nothing');
});
