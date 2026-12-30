// What else has to hold for a scene that the video AI has filmed, see src/animate/along.js: another sound goes under it as well, its files don't pile up, and
// version B of the movement test works too, where the video AI is only shown how far away everything is.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ffmpeg } from './fake-ai.js';
import { canIn, filming, goneAlong } from './filming.js';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { ok, comfy, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '216x384x48x1';
const { drawnClip, filmOf, sayWhich, tookOf } = await import('../src/animate/along.js');
const { compositeKey, drawnKey, keepClip, madeWith } = await import('../src/composite/film.js');
const { chooseVersion, currentClip, mediaDir } = await import('../src/media.js');
const { say, stateOf } = await import('../src/review.js');
const { addVersion } = await import('../src/shot-files.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { probe } = await import('../src/film.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { noPython, asked, addonFile, pretend, choose } = await filming(comfy);
const skip = noBrowser || noPython;

let id; // of the film
const project = () => getProject(id);
const scene = () => project().scenes[0];
const at = (file) => path.join(mediaDir(id), file);
async function made(body) {
  const { id: run } = await ok('POST', `/api/projects/${id}/runs`, body);
  for (;;) { const one = (await ok('GET', '/api/status')).runs.find((r) => r.id === run); if (!['queued', 'running'].includes(one.status)) { assert.equal(one.status, 'done', one.error); return; } await new Promise((r) => { setTimeout(r, 40); }); }
}
// How bright a picture of a clip is.
const bright = async (file, n) => { const png = at('look.gray'); ffmpeg('-i', at(file), '-vf', `select='eq(n\\,${n})',scale=54:96:flags=area,format=gray`, '-frames:v', '1', '-f', 'rawvideo', png); const raw = fs.readFileSync(png); fs.rmSync(png); return raw.reduce((a, b) => a + b, 0) / raw.length; };
// How long and how loud a clip is, without what the pictures are.
const sounds = async (file) => { const wav = at('look.wav'); ffmpeg('-i', at(file), '-ac', '1', '-ar', '8000', '-f', 's16le', wav); const raw = fs.readFileSync(wav); fs.rmSync(wav); const all = new Int16Array(raw.buffer, raw.byteOffset, raw.length >> 1); return Math.sqrt(all.reduce((a, b) => a + b * b, 0) / all.length); };

test('A scene that gets dark at its end, filmed the way of version B, with 48 pictures a second', { skip }, async () => {
  const who = await add('betsy', 'can');
  ({ id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } }));
  const p = project();
  const c = p.scenes[0].composite;
  const by = (asset) => c.things.find((t) => t.asset === asset);
  const one = cleanScene({ ...c, fade: { out: 0.5 }, things: [{ ...by(p.direction.vehicle), keys: [{ t: 0, side: -0.2, far: 8 }], slope: 0 }, { ...by(p.direction.fuel), keys: [{ t: 0, side: 0.25, far: 2.7 }] }], you: { start: { side: 0, far: 0, turn: 0 }, does: [{ id: 'a', what: 'wait', seconds: 0.2 }] } });
  one.seconds = Math.ceil(planOf(p, one).you.seconds * 10) / 10;
  p.scenes = sanitizeScenes([{ title: 'Standing there', composite: cleanScene(one) }]);
  saveProject(p);
  await made({ kind: 'pictures' });
  await sayYes(id);
  choose('b');
  pretend('depth');
  await made({ kind: 'clip', sceneId: scene().id });
  // What it films looks like the place, although it is only shown how far away that is.
  comfy.sees = () => at(fs.readdirSync(mediaDir(id)).find((f) => /^along-.*-under\.mp4$/.test(f)));
  await made({ kind: 'along', sceneId: scene().id });
  const [drawn, film] = [drawnClip(project(), scene()), filmOf(project(), scene())];
  assert.equal(asked.length, 1);
  const [{ loras, guides, pictures, prompt }] = asked;
  assert.deepEqual([loras, guides.length, pictures.length], [[[addonFile('depth'), 1]], 1, 1]);
  assert.match(prompt, /^A single continuous first-person shot/);
  assert.doesNotMatch(prompt, /hands|shoes|\bcart\b|\bcan\b/i, 'the own body stays as the app draws it');
  assert.deepEqual([film.along.way, film.along.tries], ['b', 1]);
  const [a, b] = await Promise.all([drawn, film].map((v) => probe(at(v.file))));
  assert.deepEqual([b.width, b.height, b.fps], [216, 384, 48]);
  assert.ok(Math.abs(a.seconds - b.seconds) < 0.05, `${a.seconds} ${b.seconds}`);
  for (const n of [0, 21]) {
    const [is0, is] = [drawn, film].map((v) => canIn(at(v.file), n, a));
    const should = goneAlong(is0);
    assert.ok(is0.many > 200 && Math.hypot(is.x - should.x, ((is.y - should.y) * 16) / 9) < 0.004, `picture ${n}: ${JSON.stringify({ was: is0, is, should })}`);
  }
  // It gets dark just as the app's own drawing does, with their files in it.
  const last = Math.round(b.seconds * 48) - 1;
  const [begins, half, ends] = [await bright(film.file, 0), await bright(film.file, last - 12), await bright(film.file, last)];
  assert.ok(ends < 0.15 * begins && half > 0.25 * begins && half < 0.85 * begins, `${begins} ${half} ${ends}`);
});

test('Where somebody has taken a film and only changes the sound, the new one goes under the film too', { skip }, async () => {
  const p = project();
  const film = filmOf(p, p.scenes[0]);
  chooseVersion(p, p.scenes[0], 'clip', film.file);
  say(p, p.scenes[0], { state: 'kept' });
  saveProject(p);
  // Whoever takes it somewhere else than in the question of the Autopilot has chosen it as well, and the same with the way back.
  assert.equal(tookOf(project(), scene()), 'film');
  sayWhich(p, p.scenes[0], 'film', film.file);
  chooseVersion(p, p.scenes[0], 'clip', drawnClip(p, p.scenes[0]).file);
  say(p, p.scenes[0], { state: 'kept' });
  assert.equal(tookOf(p, p.scenes[0]), 'drawn');

  const { scenes } = project();
  scenes[0].composite.sound = { ...scenes[0].composite.sound, loud: 0.25 };
  await ok('PUT', `/api/projects/${id}`, { scenes });
  assert.equal(currentClip(project(), scene()), null);
  const many = asked.length;
  await made({ kind: 'clip', sceneId: scene().id });
  const now = currentClip(project(), scene());
  assert.ok(now.along && now.file !== film.file && now.raw === film.raw && now.beside === undefined, JSON.stringify(now));
  assert.deepEqual([asked.length, stateOf(project(), scene()).state], [many, 'open'], 'nothing is filmed again, and it needs their yes');
  const [was, is] = [await sounds(film.file), await sounds(now.file)];
  assert.ok(was > 0 && is < 0.6 * was && is > 0, `${was} ${is}`);
  assert.ok(Math.abs(await bright(now.file, 0) - await bright(film.file, 0)) < 0.5);
});

test('Only four versions of a scene are kept, and what a film was made of goes with its last one', { skip }, () => {
  const p = project();
  const s = p.scenes[0];
  const clips = () => p.media[s.id].clips;
  const { raw } = clips().find((v) => v.along);
  assert.ok(fs.existsSync(at(raw)));
  delete p.review;
  const write = (n, more) => { const file = `clip-more-${n}.mp4`; fs.writeFileSync(at(file), ''); return { file, ...more }; };
  for (let n = 0; n < 3; n += 1) keepClip(p, s, write(n), new Set());
  assert.deepEqual([clips().length, clips().some((v) => v.raw === raw), fs.existsSync(at(raw))], [4, true, true], 'one of the two that share it is left');
  keepClip(p, s, write(3), new Set());
  assert.deepEqual([clips().some((v) => v.raw), fs.existsSync(at(raw))], [false, false]);
  fs.writeFileSync(at('raw-more.mp4'), '');
  addVersion(p, s.id, 'clip', { ...madeWith(p, s), key: compositeKey(p, s), ...write(4), raw: 'raw-more.mp4', along: { of: drawnKey(p, s), way: 'b' } });
  // With the scene everything of it goes.
  p.scenes = [];
  saveProject(p);
  assert.ok(fs.existsSync(at('raw-more.mp4')));
});
