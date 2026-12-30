// The app learns to draw the viewer's own hands and clothes better while somebody is in the middle of a film. What they have said yes to stays as it is, the app says
// which scenes still show the hands from before, and such a scene is only drawn once more when somebody wants that.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { noBrowser, ownLibrary } from './own-library.js';

const FF = process.env.FFMPEG_PATH || 'ffmpeg';

// A film of three scenes. scenesFrom(composite): what is in them, made out of the one that a new film has.
async function filmOf(t, scenesFrom, more = {}) {
  const { ok, add } = await ownLibrary(t);
  process.env.NOSTALGIA_SCENES = '90x160x8x1';
  const { createComposite } = await import('../src/composite/film.js');
  const { getProject, saveProject } = await import('../src/storage.js');
  const made = await createComposite({ title: 'Three scenes', background: { profile: (await add('hill')).hill }, seconds: 1 });
  const [scene] = made.scenes;
  made.scenes = scenesFrom({ ...scene.composite, camera: { kind: 'you' }, sound: { place: 'none', steps: 'none' } }, made).map((composite, i) => ({ ...scene, id: `${scene.id.slice(0, -1)}${i}`, title: `Scene ${i + 1}`, durationSec: composite.seconds, composite }));
  saveProject(Object.assign(made, more));
  const ids = made.scenes.map((s) => s.id);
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
  const make = async (sceneId, how = {}) => { await ok('POST', `/api/projects/${made.id}/runs`, { kind: 'clip', sceneId, ...how }); return rests(); };
  const clipOf = (id) => { const m = getProject(made.id).media[id]; return m.clips.find((c) => c.file === m.clip); };
  const keep = (sceneId) => ok('POST', `/api/projects/${made.id}/review`, { sceneId, state: 'kept' });
  return { ok, made, ids, now, make, clipOf, keep, getProject, saveProject };
}

test('A scene that shows the hands from before stays as it is until somebody wants the new ones', { skip: noBrowser }, async (t) => {
  const { cleanScene } = await import('../public/composite/plan.js');
  // In the first one the viewer only stands and looks, in the others they step back.
  const { ok, made, ids, now, make, clipOf, keep, getProject, saveProject } = await filmOf(t, (c) => ['wait', 'back', 'back'].map((what) => cleanScene({ ...c, seconds: 1, you: { does: [{ id: 'd1', what, seconds: 0.8 }] } })));
  const { BODY } = await import('../src/composite/film.js');
  const { openFindings } = await import('../src/inspect/direction.js');
  const dir = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', made.id, 'media');
  const pictures = (file) => spawnSync(FF, ['-v', 'error', '-i', path.join(dir, file), '-map', '0:v', '-c', 'copy', '-f', 'md5', '-'], { encoding: 'utf8' }).stdout;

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

test('A scene that is made again with the new hands fits between the finished ones around it', { skip: noBrowser }, async (t) => {
  const { onwardFrom } = await import('../public/composite/onward.js');
  const { cleanScene, planOf } = await import('../public/composite/plan.js');
  const { goesOn } = await import('../public/composite/stories.js');
  const { eyesOf } = await import('../public/composite/you.js');
  // One movement in three scenes: they stand, step back, and stand.
  const three = (c, film) => {
    const all = [];
    for (const what of ['wait', 'back', 'wait']) {
      const from = all.length ? onwardFrom(film, all.at(-1)) : cleanScene({ ...c, you: { start: { side: 0, far: 0, turn: 0 }, does: [] } });
      const next = cleanScene({ ...from, you: { ...from.you, does: [{ id: `d${all.length}`, what, seconds: 0.8 }] } });
      all.push(cleanScene({ ...next, seconds: Math.ceil(planOf(film, next).you.seconds * 20) / 20 }));
    }
    return all;
  };
  const { made, ids, make, clipOf, keep, getProject, saveProject } = await filmOf(t, three, { direction: { id: 'stranded', driver: null, vehicle: null, fuel: null } });
  for (const id of ids) { await make(id); await keep(id); }

  // As an older version of the app would have made them: with the old hands, and at the end of the first one the head was a little higher than today.
  const older = getProject(made.id);
  const first = older.media[ids[0]].clips.at(-1);
  first.ended = { ...first.ended, pitch: Math.round((first.ended.pitch - 0.6) * 1000) / 1000 };
  for (const c of older.media[ids[1]].clips) delete c.body;
  saveProject(older);
  const [before, third] = [ids.map((id) => clipOf(id).file), JSON.stringify(older.scenes[2])];
  await make(ids[1], { anew: true });
  const film = getProject(made.id);
  assert.deepEqual(ids.map((id, i) => clipOf(id).file === before[i]), [true, false, true], 'the finished ones stay');
  assert.ok(clipOf(ids[1]).body);
  assert.equal(JSON.stringify(film.scenes[2]), third);
  assert.equal(film.scenes[1].composite.you.start.pitch, first.ended.pitch, 'it begins where the one before it ends');
  assert.ok(goesOn(film, 1) && goesOn(film, 2));
  const [a, b] = [1, 2].map((i) => planOf(film, cleanScene(film.scenes[i].composite)));
  const [end, begin] = [eyesOf(a, a.seconds), eyesOf(b, 0)];
  assert.ok(Math.abs(end.yaw - begin.yaw) < 0.02 && Math.abs(end.pitch - begin.pitch) < 0.02, `and ends where the one after it begins: ${JSON.stringify([end, begin])}`);
});
