// The film that the video AI makes of a scene goes on from its film of the scene before, see src/animate/along.js. The video AI is a stand-in here, and what
// stands in the scenes is a plain cart and a can that the tests draw themselves.
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { filming } from './filming.js';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

process.env.NOSTALGIA_FILM_STEPS = '3'; // pieces of at most 33 pictures, eight of which are those of the piece before
const { ok, comfy, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '144x256x12x1';
const { filmOf, framesAlong } = await import('../src/animate/along.js');
const { mediaDir } = await import('../src/media.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { noPython, asked, pretend, choose } = await filming(comfy);

let id; // of the film
const project = () => getProject(id);
const [first, second] = [0, 1].map((i) => () => project().scenes[i]);
// A run, until it is over.
async function made(body) {
  const { id: run } = await ok('POST', `/api/projects/${id}/runs`, body);
  for (;;) { const one = (await ok('GET', '/api/status')).runs.find((r) => r.id === run); if (!['queued', 'running'].includes(one.status)) { assert.equal(one.status, 'done', one.error); return; } await new Promise((r) => { setTimeout(r, 40); }); }
}

test('The film of the next scene goes on from the last pictures of the one before', { skip: noBrowser || noPython }, async () => {
  const who = await add('betsy', 'can');
  ({ id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } }));
  // Two short scenes: the viewer stands in the grass with the can in front of them, and then they look down at it.
  const p = project();
  const c = p.scenes[0].composite;
  const by = (asset) => c.things.find((t) => t.asset === asset);
  const [cart, can] = [by(p.direction.vehicle), by(p.direction.fuel)];
  const long = (scene) => { scene.seconds = Math.ceil(planOf(p, scene).you.seconds * 10) / 10; return cleanScene(scene); };
  const start = long(cleanScene({ ...c, things: [{ ...cart, keys: [{ t: 0, side: -0.2, far: 8 }], slope: 0 }, { ...can, keys: [{ t: 0, side: 0.25, far: 2.7 }] }], you: { start: { side: 0, far: 0, turn: 0 }, does: [{ id: 'a', what: 'wait', seconds: 0.2 }] } }));
  const on = onwardFrom(p, start);
  const then = long(cleanScene({ ...on, you: { ...on.you, does: [{ id: 'b', what: 'look', to: can.id, seconds: 0.2 }] } }));
  p.scenes = sanitizeScenes([start, then].map((composite, i) => ({ title: ['Standing there', 'Looking at the can'][i], composite })));
  saveProject(p);
  choose('c');
  pretend('real');
  await made({ kind: 'pictures' });
  await sayYes(id);
  for (const s of project().scenes) await made({ kind: 'clip', sceneId: s.id });
  await made({ kind: 'along', sceneId: first().id });
  const [before, from] = [filmOf(project(), first()), asked.length];
  assert.equal(framesAlong(project(), second()).lead, 9);
  await made({ kind: 'along', sceneId: second().id });
  const film = filmOf(project(), second());
  const got = asked.slice(from);
  assert.equal(got.length, film.along.parts.length);
  assert.ok(got[0].before && !got[0].pictures.length, 'it goes on from the last pictures of the film before');
  assert.equal(film.along.from, before.file);
  assert.deepEqual([film.along.size, got.at(-1).width], [before.along.size, before.along.size.width]);
  // The last picture of one film and the first one of the other.
  const one = 54 * 96;
  const grey = (file) => spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-i', path.join(mediaDir(id), file), '-vf', 'scale=54:96:flags=area,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 }).stdout;
  const [there, here] = [grey(before.raw), grey(film.raw)];
  const [last, now, was] = [there.subarray(-one), here.subarray(0, one), here.subarray(-one)];
  const far = (x, y) => x.reduce((n, v, i) => n + Math.abs(v - y[i]), 0) / x.length;
  assert.ok(there.length && there.length % one === 0 && here.length > one);
  assert.ok(far(last, now) < 1, `${far(last, now)}`);
  assert.ok(far(now, was) > 2 * far(last, now), `and it is no film in which nothing happens: ${far(now, was)}`);
});
