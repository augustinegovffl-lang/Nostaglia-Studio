// The finished video where a scene that the video AI has filmed goes over into one that the app has drawn. Just before they meet, the film changes over into the
// app's own drawing of the same moment, so nothing changes at once. The video AI is a stand-in, which films everything a little brighter and a little closer.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { filming } from './filming.js';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { ok, comfy, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '144x256x12x1';
const { drawnClip, filmOf, sayWhich } = await import('../src/animate/along.js');
const { softly } = await import('../src/animate/soft.js');
const { chooseVersion, currentClip, mediaDir } = await import('../src/media.js');
const { say } = await import('../src/review.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { getProject, projectDir, saveProject } = await import('../src/storage.js');
const { FFMPEG } = await import('../src/video.js');
const { noPython, pretend, choose } = await filming(comfy);

let id;
const project = () => getProject(id);
async function made(body) {
  const { id: run } = await ok('POST', `/api/projects/${id}/runs`, body);
  for (;;) { const one = (await ok('GET', '/api/status')).runs.find((r) => r.id === run); if (!['queued', 'running'].includes(one.status)) { assert.equal(one.status, 'done', one.error); return; } await new Promise((r) => { setTimeout(r, 40); }); }
}
// Every picture of a clip, small, in its real colours: what the page has drawn and what the video AI has filmed count their greys in different ways.
function pictures(file) {
  const raw = spawnSync(FFMPEG(), ['-v', 'error', '-i', file, '-vf', 'scale=36:64:flags=area+accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 }).stdout;
  return Array.from({ length: raw.length / (3 * 36 * 64) }, (_, i) => raw.subarray(i * 3 * 36 * 64, (i + 1) * 3 * 36 * 64));
}
const apart = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;

test('The film of a scene ends in the drawing of it, and the drawn scene after it goes on from there', { skip: noBrowser || noPython }, async () => {
  const who = await add('betsy', 'can');
  ({ id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } }));
  const p = project();
  const c = p.scenes[0].composite;
  const by = (asset) => c.things.find((t) => t.asset === asset);
  const [cart, can] = [by(p.direction.vehicle), by(p.direction.fuel)];
  const long = (one) => { one.seconds = Math.ceil(planOf(p, one).you.seconds * 10) / 10; return cleanScene(one); };
  const one = long(cleanScene({ ...c, things: [{ ...cart, keys: [{ t: 0, side: -0.2, far: 8 }], slope: 0 }, { ...can, keys: [{ t: 0, side: 0.25, far: 2.7 }] }], you: { start: { side: 0, far: 0, turn: 0 }, does: [{ id: 'a', what: 'wait', seconds: 1 }] } }));
  const on = onwardFrom(p, one);
  const two = long(cleanScene({ ...on, you: { ...on.you, does: [{ id: 'b', what: 'wait', seconds: 1 }] } }));
  p.scenes = sanitizeScenes([one, two].map((composite, i) => ({ title: ['Standing there', 'Still there'][i], composite })));
  saveProject(p);
  await made({ kind: 'pictures' });
  await sayYes(id);
  choose('c');
  pretend('real');
  for (const s of project().scenes) await made({ kind: 'clip', sceneId: s.id });
  await made({ kind: 'along', sceneId: project().scenes[0].id });
  const q = project();
  const [first, second] = q.scenes;
  chooseVersion(q, first, 'clip', filmOf(q, first).file);
  sayWhich(q, first, 'film', filmOf(q, first).file);
  for (const s of [first, second]) say(q, s, { state: 'kept' });
  saveProject(q);

  const clips = project().scenes.map((s) => currentClip(project(), s));
  assert.deepEqual(clips.map((v) => !!v.along), [true, false]);
  assert.deepEqual((await softly(project(), clips)).map((all) => all.map((o) => [path.basename(o.file), !!o.comes])), [[[drawnClip(project(), first).file, true]], []]);
  await made({ kind: 'join' });
  const [film] = project().exports;
  const all = pictures(path.join(projectDir(id), 'exports', film.file));
  const meets = Math.round(film.starts[1].at * 24);
  const [drawn, filmed, next] = [drawnClip(project(), first), clips[0], clips[1]].map((v) => pictures(path.join(mediaDir(id), v.file)));
  assert.equal(all.length, 2 * (drawn.length + next.length), 'nothing gets longer or shorter by it');
  // Early in the scene it is the film. Its last picture is the one that the app has drawn, and the next one is the first of the next scene.
  assert.ok(apart(all[6], filmed[3]) < 0.5 * apart(all[6], drawn[3]), `${apart(all[6], filmed[3])} ${apart(all[6], drawn[3])}`);
  assert.ok(apart(all[meets - 1], drawn.at(-1)) < 0.35 * apart(all[meets - 1], filmed.at(-1)), `${apart(all[meets - 1], drawn.at(-1))} ${apart(all[meets - 1], filmed.at(-1))}`);
  const steps = all.slice(1).map((v, i) => apart(v, all[i]));
  assert.ok(steps[meets - 1] < 0.35 * apart(filmed.at(-1), next[0]), `${steps[meets - 1]} where they meet, and it would be ${apart(filmed.at(-1), next[0])}`);
});
