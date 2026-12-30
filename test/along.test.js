// A scene of somebody's own files, filmed by the video AI along the app's own drawing of it, with their files laid over that film as they are. The video AI
// is a stand-in here: it does what it is shown, only a little closer, a little to the side and a little brighter, as if it had drifted. Everybody in here is
// a plain shape that the tests draw themselves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { canIn, filming, goneAlong } from './filming.js';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

process.env.NOSTALGIA_FILM_STEPS = '3'; // pieces of at most 33 pictures, eight of which are those of the piece before
const { call, ok, comfy, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '216x384x12x1';
const { filmOf, drawnClip, framesAlong, piecesFor, whyNotAlong, wordsAlong } = await import('../src/animate/along.js');
const { currentClip, mediaDir } = await import('../src/media.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { probe } = await import('../src/film.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { noPython, asked, addonFile, pretend, choose } = await filming(comfy);

let id; // of the film
const project = () => getProject(id);
const [first, second] = [0, 1].map((i) => () => project().scenes[i]);
// A run, until it is over. Gives it.
async function made(body) {
  const { id: run } = await ok('POST', `/api/projects/${id}/runs`, body);
  for (;;) { const one = (await ok('GET', '/api/status')).runs.find((r) => r.id === run); if (!['queued', 'running'].includes(one.status)) return one; await new Promise((r) => { setTimeout(r, 40); }); }
}

test('A film is cut into pieces that the video AI can make, and each goes on from the one before', () => {
  for (const all of [9, 33, 41, 49, 97, 105, 121, 217, 265, 385]) {
    const pieces = piecesFor(all);
    assert.deepEqual([pieces[0].from, pieces.at(-1).to], [0, all - 1]);
    for (const [i, p] of pieces.entries()) {
      const long = p.to - p.from + 1;
      assert.ok(long % 8 === 1 && long <= 33, `${all}: ${long}`);
      if (i) assert.deepEqual([p.carry, p.from], [9, pieces[i - 1].to - 8]);
    }
  }
});

test('Why a scene can\'t be filmed is said in one sentence, before anything is begun', { skip: noBrowser || noPython }, async () => {
  const who = await add('betsy', 'can');
  ({ id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } }));
  // Two short scenes of it: the viewer stands in the grass with the can in front of them, and then they look down at it.
  const p = project();
  const c = p.scenes[0].composite;
  const by = (asset) => c.things.find((t) => t.asset === asset);
  const [cart, can] = [by(p.direction.vehicle), by(p.direction.fuel)];
  const long = (scene) => { scene.seconds = Math.ceil(planOf(p, scene).you.seconds * 10) / 10; return cleanScene(scene); };
  const one = long(cleanScene({ ...c, things: [{ ...cart, keys: [{ t: 0, side: -0.2, far: 8 }], slope: 0 }, { ...can, keys: [{ t: 0, side: 0.25, far: 2.7 }] }], you: { start: { side: 0, far: 0, turn: 0 }, does: [{ id: 'a', what: 'wait', seconds: 0.2 }] } }));
  const on = onwardFrom(p, one);
  const two = long(cleanScene({ ...on, you: { ...on.you, does: [{ id: 'b', what: 'look', to: can.id, seconds: 0.2 }] } }));
  p.scenes = sanitizeScenes([one, two].map((composite, i) => ({ title: ['Standing there', 'Looking at the can'][i], composite })));
  saveProject(p);

  const why = () => whyNotAlong(project(), first());
  assert.equal(why(), 'First choose the best way in the movement test.');
  choose('a');
  assert.match(why(), /^You chose version A in the movement test\..*Your scenes stay as the app draws them\.$/);
  choose('c');
  assert.match(why(), /^The free add-on of version C is not on this Mac any more \(164 MB\)\./);
  pretend('real');
  assert.equal(why(), 'First the app has to draw this scene itself.');
  const no = await call('POST', `/api/projects/${id}/runs`, { kind: 'along', sceneId: first().id });
  assert.deepEqual([no.status, no.body.error], [409, 'Scene 1: First the app has to draw this scene itself.']);
  const kit = project().kit[first().composite.background.asset];
  assert.match(whyNotAlong({ ...project(), kit: { ...project().kit, [kit.id]: { ...kit, place: undefined } } }, first()), /^The place of this scene is your own picture, and the video AI would paint it anew\./);
  assert.equal(asked.length, 0);
});

test('The video AI films the place and the own body, and their files are laid over it where they belong', { skip: noBrowser || noPython }, async () => {
  assert.equal((await made({ kind: 'pictures' })).status, 'done');
  await sayYes(id);
  for (const s of project().scenes) { const run = await made({ kind: 'clip', sceneId: s.id }); assert.equal(run.status, 'done', run.error); }
  const drawn = drawnClip(project(), first());
  assert.ok(drawn && whyNotAlong(project(), first()) === null);

  // The engine falls out in the second piece. What is there stays, and nothing is drawn or filmed twice.
  const wide = comfy.film;
  comfy.film = (...all) => { const said = wide(...all); if (asked.length === 1) comfy.failNext = 'out of memory'; return said; };
  let run = await made({ kind: 'along', sceneId: first().id });
  comfy.film = wide;
  assert.equal(run.status, 'failed');
  const left = () => fs.readdirSync(mediaDir(id)).filter((f) => /^along-/.test(f)).sort();
  assert.equal(left().length, 4, left().join()); // the scene without their files, its first picture, their files alone, and the first piece
  const when = () => left().map((f) => fs.statSync(path.join(mediaDir(id), f)).mtimeMs);
  const [was, before] = [when(), asked.length];
  assert.deepEqual([filmOf(project(), first()), currentClip(project(), first()).file], [null, drawn.file]);
  run = await made({ kind: 'along', sceneId: first().id });
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual([asked.length, left()], [before + 1, []], 'only the second piece was missing, and nothing is left over');
  assert.equal(was.length, 4);

  // It got the empty place as a guide and as its first picture, and nothing about their files in its words.
  const [one, two] = [asked[0], asked.at(-1)];
  assert.deepEqual([one.loras, one.guides.length, one.pictures.length, one.before], [[[addonFile('real'), 1]], 1, 1, null]);
  assert.deepEqual([two.guides.length, two.pictures.length, !!two.before], [1, 0, true]);
  for (const { prompt } of asked) {
    assert.match(prompt, /^3DREAL\. Make it photorealistic\. A single continuous first-person shot/);
    assert.doesNotMatch(prompt, /betsy|\bcart\b|\bcan\b|\bgas|fuel|vehicle|jeep/i);
  }
  assert.equal(one.prompt, wordsAlong(project(), first(), { from: 0, to: 1 }));

  const film = filmOf(project(), first());
  assert.deepEqual([film.way, film.along.way, film.along.tries, film.along.from, film.along.parts.length], ['hybrid', 'c', 1, null, 2]);
  assert.equal(currentClip(project(), first()).file, drawn.file, 'nobody has chosen it yet');
  assert.ok(film.along.follows > 0.5, `${film.along.follows}`);
  const [a, b] = await Promise.all([drawn, film].map((v) => probe(path.join(mediaDir(id), v.file))));
  assert.deepEqual([b.width, b.height, b.fps, b.audio], [a.width, a.height, a.fps, a.audio]);
  assert.ok(Math.abs(a.seconds - b.seconds) < 0.1);
  // The can has gone along with the ground: 1.03 times as far from the middle of the picture, and then to the left and down.
  for (const n of [0, 7, 14]) {
    const [is0, is] = [drawn, film].map((v) => canIn(path.join(mediaDir(id), v.file), n, a));
    const should = goneAlong(is0);
    assert.ok(is0.many > 200, `${is0.many}`);
    assert.ok(Math.hypot(is.x - should.x, ((is.y - should.y) * 16) / 9) < 0.004, `picture ${n}: ${JSON.stringify({ was: is0, is, should })}`);
  }
});

test('The film of the next scene goes on from it, and one that goes its own way is filmed again', { skip: noBrowser || noPython }, async () => {
  const [before, from] = [filmOf(project(), first()), asked.length];
  assert.equal(framesAlong(project(), second()).lead, 9);
  comfy.astray = 1;
  const run = await made({ kind: 'along', sceneId: second().id });
  assert.equal(run.status, 'done', run.error);
  const film = filmOf(project(), second());
  const got = asked.slice(from);
  assert.equal(got.length, film.along.parts.length + 1, 'the first try had nothing to do with the scene');
  assert.ok(got[0].before && got[1].before && !got[0].pictures.length, 'it goes on from the last pictures of the film before');
  assert.equal(film.along.from, before.file);
  assert.deepEqual([film.along.size, got.at(-1).width], [before.along.size, before.along.size.width]);
  // The last picture of one film and the first one of the other.
  const one = 54 * 96;
  const grey = (file) => spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-i', path.join(mediaDir(id), file), '-vf', 'scale=54:96:flags=area,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 }).stdout;
  const [there, here] = [grey(before.raw), grey(film.raw)];
  const [last, now, was] = [there.subarray(-one), here.subarray(0, one), here.subarray(-one)];
  const far = (x, y) => x.reduce((n, v, i) => n + Math.abs(v - y[i]), 0) / x.length;
  assert.ok(there.length && there.length % one === 0 && here.length > one);
  assert.ok(far(last, now) < 2, `${far(last, now)}`);
  assert.ok(far(now, was) > 2 * far(last, now), `and it is no film in which nothing happens: ${far(now, was)}`);
});
