// The first-person film in the test of this Mac, drawn by a real browser without a window: seven scenes with a yes after each one, joined, held against
// their direction, and six mistakes that are put in on purpose. Nothing but plain figures that the app paints itself. It takes some minutes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test, { after } from 'node:test';
import { sandbox } from './helpers.js';
import { noBrowser } from './own-library.js';

const dir = sandbox();
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local'); // nothing of what is installed here is touched
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
Object.assign(process.env, { NOSTALGIA_MACTEST_PACE: '5', NOSTALGIA_PILOT_MS: '60', NOSTALGIA_PILOT_MINUTE_MS: '300', NOSTALGIA_POLL_MS: '20', NOSTALGIA_SCENES: '324x576x24x1', NOSTALGIA_DRAWER: BROWSER ?? 'off', NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
const { narratorPython } = await import('../src/local.js');
const python = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
const noPython = python.status !== 0 && 'Python with OpenCV is not here';
if (!noPython) { fs.mkdirSync(path.dirname(narratorPython()), { recursive: true }); fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${python.stdout.trim()}' "$@"\n`, { mode: 0o755 }); }
const { describeTest, lastTest, pretendStations, startTest } = await import('../src/mactest/index.js');
const { reportPage, reportText } = await import('../src/mactest/report.js');
const { STATIONS } = await import('../src/mactest/stations.js');
const { findEye } = await import('../public/composite/find-eyes.js');
const { findWheels } = await import('../public/composite/find-wheels.js');
const shapes = await import('../src/mactest/shapes.js');
const second = await import('../src/mactest/second.js');
after(() => second.end());

test('The painted figures have eyes and wheels that the app finds, and a clear background', () => {
  const both = shapes.both();
  assert.deepEqual([both.width, both.height], shapes.SIZE);
  for (const [x, y] of shapes.PUPILS) assert.ok(findEye(both, x / both.width, y / both.height), `an eye at ${x}, ${y}`);
  const wheels = findWheels(both);
  assert.equal(wheels.length, 2);
  for (const [i, w] of wheels.entries()) for (const k of ['x', 'y', 'r']) assert.ok(Math.abs(w[k] - shapes.WHEELS[i][k]) < 0.03, `${k} of wheel ${i + 1}: ${w[k]} and not ${shapes.WHEELS[i][k]}`);
  for (const picture of [both, shapes.can()]) assert.deepEqual([picture.data[3], picture.data.at(-1)], [0, 0]);
});

test('A film of seven scenes: a yes after each one, joined, its rules, and six mistakes that are noticed', { skip: noBrowser || noPython }, async () => {
  pretendStations(STATIONS.filter((s) => s.id === 'film'));
  startTest({ fresh: true });
  while (!['done', 'stopped'].includes(describeTest().state)) await new Promise((r) => { setTimeout(r, 200); });
  const said = reportText();
  assert.equal(describeTest().state, 'done', said);
  const { film } = lastTest().stations;
  assert.deepEqual(film.notes.filter((n) => !n.ok).map((n) => `${n.name}: ${n.says}`), [], said);
  assert.equal(film.notes.length, 9);
  assert.equal(film.state, 'ok');
  assert.equal(describeTest().film, '/files/mac-test/film.mp4', 'it stands at the top of the page');
  assert.deepEqual(film.facts.scenes.map((s) => [s.n, s.there]), [1, 2, 3, 4, 5, 6, 7].map((n) => [n, n]), 'before every yes only the scenes up to that one were made');
  assert.deepEqual(film.facts.wrong.map((w) => [w.state, w.again]), Array(5).fill(['found', 'fine']), JSON.stringify(film.facts.wrong));
  assert.deepEqual(film.facts.film.rules.filter((r) => r.state === 'found').map((r) => r.id), ['long']);
  assert.match(film.facts.missing.says, /door/, 'the one sound that was taken out, and it says which');
  const page = reportPage();
  assert.ok(page.includes('data:video/mp4;base64,') && page.length < 9e6, `${page.length}`);
});
