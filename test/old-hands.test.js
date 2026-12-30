// The app learns to draw the viewer's own hands and clothes better while somebody is in the middle of a film. What they have said yes to stays as it is, the app says
// which scenes still show the hands from before, and such a scene is only drawn once more when somebody wants that.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { noBrowser, ownLibrary } from './own-library.js';

const FF = process.env.FFMPEG_PATH || 'ffmpeg';

test('A scene that shows the hands from before stays as it is until somebody wants the new ones', { skip: noBrowser }, async (t) => {
  const { ok, add } = await ownLibrary(t);
  process.env.NOSTALGIA_SCENES = '90x160x8x1';
  const { BODY, createComposite } = await import('../src/composite/film.js');
  const { cleanScene } = await import('../public/composite/plan.js');
  const { getProject, saveProject } = await import('../src/storage.js');
  const { openFindings } = await import('../src/inspect/direction.js');
  const made = await createComposite({ title: 'Three scenes', background: { profile: (await add('hill')).hill }, seconds: 1 });
  // In the first one the viewer only stands and looks, in the others they step back.
  const [scene] = made.scenes;
  const does = (what) => cleanScene({ ...scene.composite, seconds: 1, camera: { kind: 'you' }, sound: { place: 'none', steps: 'none' }, you: { does: [{ id: 'd1', what, seconds: 0.8 }] } });
  made.scenes = ['wait', 'back', 'back'].map((what, i) => ({ ...scene, id: `${scene.id.slice(0, -1)}${i}`, title: `Scene ${i + 1}`, composite: does(what) }));
  saveProject(made);
  const ids = made.scenes.map((s) => s.id);
  const dir = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', made.id, 'media');
  const now = () => ok('GET', `/api/projects/${made.id}`);
  const rests = async () => {
    for (;;) {
      const run = (await ok('GET', '/api/status')).runs.find((r) => r.projectId === made.id);
      if (!run || !['queued', 'running'].includes(run.status)) { assert.ok(!run?.error, run?.error); break; }
      await new Promise((r) => { setTimeout(r, 40); });
    }
    const open = (await now()).asks ?? [];
    if (!open.length) return now();
    for (const ask of open) await ok('POST', `/api/projects/${made.id}/approval/${ask.id}`, { answer: 'yes' });
    return rests();
  };
  const make = async (sceneId, more = {}) => { await ok('POST', `/api/projects/${made.id}/runs`, { kind: 'clip', sceneId, ...more }); return rests(); };
  const clipOf = (id) => { const m = getProject(made.id).media[id]; return m.clips.find((c) => c.file === m.clip); };
  const pictures = (file) => spawnSync(FF, ['-v', 'error', '-i', path.join(dir, file), '-map', '0:v', '-c', 'copy', '-f', 'md5', '-'], { encoding: 'utf8' }).stdout;
  const keep = (sceneId) => ok('POST', `/api/projects/${made.id}/review`, { sceneId, state: 'kept' });

  for (const id of ids) await make(id);
  assert.deepEqual(ids.map((id) => clipOf(id).body), [undefined, BODY, BODY], 'a clip knows which hands it shows');
  const about = async () => { const { shots } = await now(); return ids.map((id) => !!shots[id].oldBody); };
  assert.deepEqual(await about(), [false, false, false]);
  assert.ok(!openFindings(getProject(made.id)).some((f) => f.id === 'hands'));

  // As if the first two had been made by the version before: their clips know nothing about it, and look different. Somebody has said yes to both.
  const p = getProject(made.id);
  const plain = spawnSync(FF, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=red:s=90x160:r=8:d=1', '-pix_fmt', 'yuv420p', path.join(dir, clipOf(ids[1]).file)]);
  assert.equal(plain.status, 0, String(plain.stderr));
  for (const c of p.media[ids[1]].clips) delete c.body;
  saveProject(p);
  for (const id of ids.slice(0, 2)) await keep(id);
  const before = clipOf(ids[1]);
  const old = pictures(before.file);
  assert.deepEqual(await about(), [false, true, false], 'not where no hands are seen');
  assert.deepEqual(openFindings(getProject(made.id)).filter((f) => f.id === 'hands').map((f) => [f.n, f.state]), [[2, 'found']], 'the film would show two kinds of sleeves');

  // Only its sound is another one: the pictures that they have said yes to stay, with the old hands.
  const all = getProject(made.id).scenes.map((s) => ({ ...s, composite: { ...s.composite, ...(s.id === ids[1] && { sound: { place: 'rain' } }) } }));
  await ok('PUT', `/api/projects/${made.id}`, { part: true, scenes: all });
  await make(ids[1]);
  const rain = clipOf(ids[1]);
  assert.notEqual(rain.file, before.file);
  assert.equal(pictures(rain.file), old);
  assert.equal(rain.body, undefined);
  assert.deepEqual(await about(), [false, true, false]);

  // Then they want the new ones. Everything else in the scene is as it was, the clip from before is still there, and it waits for a yes once more.
  await keep(ids[1]);
  const after = await make(ids[1], { anew: true });
  const fresh = clipOf(ids[1]);
  assert.equal(fresh.body, BODY);
  assert.notEqual(pictures(fresh.file), old);
  assert.equal(fresh.drawn, rain.drawn);
  assert.ok(after.media[ids[1]].clips.some((v) => v.file === rain.file) && fs.existsSync(path.join(dir, rain.file)));
  assert.notEqual(after.review.scenes.find((s) => s.id === ids[1]).state, 'kept');
  assert.equal(after.review.scenes.find((s) => s.id === ids[0]).state, 'kept', 'the others keep theirs');
  assert.deepEqual(await about(), [false, false, false]);
  assert.ok(!openFindings(getProject(made.id)).some((f) => f.id === 'hands'));
});
