// Somebody makes a film over days, and gets a newer version of the app in between. What is finished stays as it is. A scene that is only put together is worked out
// once more right before it is drawn: it begins where the one before it really ends, and it lasts until the head of the viewer is at rest. The same goes for what
// the app itself makes longer or shorter, in the AI Lab and for the words. The older version is played here by other numbers in the saved scenes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { ok, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '144x256x12x1';
const { BRIGHTER, usedTo } = await import('../public/composite/dark.js');
const { RAD } = await import('../public/composite/moves.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { timed } = await import('../public/composite/spoken.js');
const { goesOn, inTime, nextOfStory, whatIsNext } = await import('../public/composite/stories.js');
const { eyesOf } = await import('../public/composite/you.js');
const { hasYes, lookKey } = await import('../src/approval/look.js');
const { beginAgain } = await import('../src/composite/begins.js');
const { compositeKey, drawnKey, keepClip } = await import('../src/composite/film.js');
const { oneScene } = await import('../src/lab/film.js');
const { applyChange, choicesFor } = await import('../src/lab/variables.js');
const { currentClip } = await import('../src/media.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { getProject, saveProject } = await import('../src/storage.js');

const who = await add('betsy', 'can');
const { id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
// All scenes of the story, only in here.
const story = getProject(id);
for (let next = nextOfStory(story); next; next = nextOfStory(story)) story.scenes = [...story.scenes, ...sanitizeScenes([{ ...next, visual: next.title, narration: '' }])];
const named = (p, title) => p.scenes.find((s) => s.title === title);
const copy = () => structuredClone(story);
const startOf = (scene) => cleanScene(scene.composite).you.start;
const three = (v) => Math.round(v * 1000) / 1000;
// How fast the head still turns in the last fifth of a second, in degrees a second. The next scene begins with a head at rest.
function atTheEnd(project, composite) {
  const c = cleanScene(composite);
  const plan = planOf(project, c);
  return Math.max(...[0.18, 0.14, 0.1, 0.06, 0.02].map((d) => {
    const [a, b] = [c.seconds - d - 0.02, c.seconds - d + 0.02].map((t) => eyesOf(plan, t));
    return Math.hypot((b.yaw - a.yaw) * Math.cos(a.pitch * RAD), b.pitch - a.pitch) / 0.04;
  }));
}
const CALM = 30;

const clip = (p, scene, more) => keepClip(p, scene, { file: `${scene.id}.mp4`, seconds: scene.composite.seconds, ...more }, new Set());
// The same picture where this scene goes over into the next one: from the same spot, in the same direction, and with eyes that are as much used to the dark.
function meets(what, project, composite, next) {
  const [a, b] = [planOf(project, cleanScene(composite)), planOf(project, cleanScene(next.composite))];
  const [one, two] = [eyesOf(a, a.seconds), eyesOf(b, 0)];
  for (const [k, most] of [['x', 0.002], ['y', 0.002], ['z', 0.002], ['yaw', 0.01], ['pitch', 0.01]]) assert.ok(Math.abs(one[k] - two[k]) <= most, `${what}, ${k}: ${one[k]} at the end, and then ${two[k]}`);
  assert.ok(Math.abs(usedTo(a, a.seconds) - usedTo(b, 0)) <= 0.007, `${what}, light: ${usedTo(a, a.seconds)} at the end, and then ${usedTo(b, 0)}`);
}

test('Whatever the app makes longer or shorter ends with a head at rest, and with the picture on which the next scene begins', () => {
  assert.equal(whatIsNext(story), null);
  assert.equal(story.scenes.length, 7);
  const film = copy();
  for (const s of film.scenes) clip(film, s);
  let [faster, brought] = [0, 0];
  for (const [i, s] of story.scenes.entries()) {
    const next = story.scenes[i + 1];
    assert.ok(atTheEnd(story, s.composite) < CALM, `${s.title} as it is`);
    if (next) meets(`${s.title} as it is`, story, s.composite, next);
    for (const what of ['steps', 'gaze', 'glance', 'drive']) for (const { label, change } of choicesFor(what, oneScene(film, s.id)).slice(1)) {
      const p = applyChange(structuredClone(oneScene(film, s.id)), change);
      const turns = atTheEnd(p, p.scenes[0].composite);
      assert.ok(turns < CALM, `${s.title}, ${what} ${label}: ${turns}`);
      if (next) meets(`${s.title}, ${what} ${label}`, p, p.scenes[0].composite, next);
      if (what === 'steps' && /faster/i.test(label) && p.scenes[0].composite.seconds < s.composite.seconds) faster += 1;
    }
    if (s.composite.you.does.some((d) => d.what === 'say')) for (const long of [1, 2, 3, 5]) {
      const c = inTime(story, i, timed(story, s.composite, { words: 'Is it you there? I am coming over.', long }));
      assert.ok(atTheEnd(story, c) < CALM, `${s.title} with words of ${long} seconds`);
      if (next) meets(`${s.title} with words of ${long} seconds`, story, c, next);
      if (c.you.lands) brought += 1;
      // As long as before again, and it is the very same scene.
      assert.deepEqual(inTime(story, i, cleanScene({ ...c, seconds: s.composite.seconds, you: { ...c.you, does: s.composite.you.does } })), cleanScene(s.composite));
    }
  }
  assert.ok(faster >= 2, 'walking faster still makes a scene shorter');
  assert.ok(brought >= 2, 'and the eyes would not have been used to the dark as much by themselves');
});

test('A scene from an older version begins where the one before it ends, and has time until the head is at rest', () => {
  const p = copy();
  const [walk, can] = [named(p, 'Walking over'), named(p, 'The can')];
  const [long, right] = [walk.composite.seconds, startOf(can)];
  // As an older version has saved them: they walk faster and look down on the way, in less time than the head needs now, and at the end it is a little elsewhere.
  Object.assign(walk.composite.you.does.find((d) => d.what === 'walk'), { pace: 1.4, glance: undefined });
  walk.composite.you.stay = -0.5;
  walk.composite.seconds = Math.ceil(planOf(p, walk.composite).you.seconds * 20) / 20;
  Object.assign(can.composite.you.start, { yaw: right.yaw - 0.4, pitch: right.pitch + 0.3, used: Math.max(0, (right.used ?? 0) - 0.1) || undefined, since: right.since - (long - walk.composite.seconds) });
  const [wrong, short] = [structuredClone(can.composite), walk.composite.seconds];
  assert.ok(atTheEnd(p, walk.composite) > CALM, 'here the head would stop at once');
  assert.ok(goesOn(p, p.scenes.indexOf(can)), 'and nobody is told anything, because it is so little');

  for (const s of p.scenes) beginAgain(p, s);
  assert.ok(atTheEnd(p, walk.composite) < CALM, `${atTheEnd(p, walk.composite)} degrees a second at the end of ${walk.composite.seconds} seconds, ${long} before`);
  assert.ok(walk.composite.seconds > short && walk.composite.seconds < long, `${walk.composite.seconds} seconds, and before ${short}`);
  assert.equal(walk.durationSec, walk.composite.seconds);
  assert.deepEqual(startOf(can), startOf({ composite: onwardFrom(p, walk.composite) }), 'to the last number');
  assert.notDeepEqual(startOf(can), wrong.you.start);
  assert.deepEqual(can.composite.you.does, wrong.you.does, 'what happens in it is the same');
  assert.deepEqual(can.composite.things, wrong.things);
  const now = JSON.stringify(p.scenes);
  assert.deepEqual(p.scenes.map((s) => beginAgain(p, s)), p.scenes.map(() => false), 'and then nothing is left to do');
  assert.equal(JSON.stringify(p.scenes), now);
});

test('When the scene before is there already, it is the end of that clip that counts', () => {
  const p = copy();
  const [walk, can] = [named(p, 'Walking over'), named(p, 'The can')];
  const ended = () => currentClip(p, walk).ended;
  clip(p, walk);
  assert.deepEqual(ended(), startOf(can), 'every clip says where it ends');
  assert.equal(beginAgain(p, can), false);
  // An older version drew it, and there the head ended a little lower.
  p.media[walk.id].clips[0].ended = { ...ended(), pitch: three(ended().pitch + 0.5), used: 0.4 };
  assert.equal(beginAgain(p, can), true);
  assert.deepEqual(startOf(can), ended());

  // Clips of the versions before 1a9dd5e didn't say it. This is what the last one of them, b240f30, says itself about the end of this scene.
  const old = copy();
  const [can4, fill] = [named(old, 'The can'), named(old, 'Filling it up')];
  clip(old, can4, { ended: undefined });
  const right = startOf(fill);
  fill.composite.you.start = { ...right, yaw: right.yaw + 0.3, used: 0.4 }; // whatever it was put together with
  assert.equal(beginAgain(old, fill), true);
  const { used, yaw, pitch, ...spot } = startOf(fill);
  assert.deepEqual([spot, yaw, pitch], [{ side: 1.875, far: 4.682, turn: 55.87, since: 20 }, -78.919, -0.699]);
  assert.ok(Math.abs(used * BRIGHTER - 0.06 * 0.9) < 0.001, `${used}: the same number stood for less light then`);
  assert.equal(beginAgain(old, fill), false, 'and it is not worked out from itself once more');
});

test('A scene that is made again ends where the finished one after it begins, also when an older version has drawn that one', () => {
  const p = copy();
  const [can, fill] = [named(p, 'The can'), named(p, 'Filling it up')];
  Object.assign(fill.composite.you.start, { yaw: -78.907, pitch: -0.68, used: 0.06 });
  clip(p, fill, { ended: undefined });
  const longer = cleanScene({ ...can.composite, seconds: can.composite.seconds + 0.8, you: { ...can.composite.you, stay: (can.composite.you.stay ?? 0) + 0.8 } });
  can.composite = longer;
  assert.equal(beginAgain(p, can), true);
  const [a, b] = [planOf(p, can.composite), planOf(p, fill.composite)];
  const [one, two] = [eyesOf(a, a.seconds), eyesOf(b, 0)];
  assert.ok(Math.abs(one.yaw - two.yaw) < 0.01 && Math.abs(one.pitch - two.pitch) < 0.01, `${JSON.stringify([one, two])}`);
  assert.ok(Math.abs(usedTo(a, a.seconds) * BRIGHTER - 0.06 * 0.9) < 0.001, 'as bright as that clip is, and not as bright as its number would be today');
  assert.deepEqual([can.composite.seconds, can.composite.you.until, can.composite.you.does], [longer.seconds, startOf(fill).since, longer.you.does]);
  // They get there in the last second, and before that nothing is different.
  const alone = planOf(p, cleanScene({ ...can.composite, you: { ...can.composite.you, lands: undefined } }));
  assert.deepEqual(eyesOf(a, a.seconds - 1.05), eyesOf(alone, a.seconds - 1.05));
  assert.ok(atTheEnd(p, can.composite) < 3, `${atTheEnd(p, can.composite)} degrees a second`);
  assert.equal(beginAgain(p, can), false, 'and then nothing is left to do');

  // The next one isn't finished: it is going to begin wherever this one ends.
  delete p.media[fill.id];
  can.composite = inTime(p, p.scenes.indexOf(can), longer);
  beginAgain(p, can);
  assert.deepEqual([can.composite.you.lands, can.composite.you.until], [undefined, startOf(fill).since]);
  beginAgain(p, fill);
  assert.deepEqual(startOf(fill), startOf({ composite: onwardFrom(p, can.composite) }));
  // So far elsewhere that somebody would see a jump: they are told, and decide it themselves.
  fill.composite.you.start.pitch += 2;
  assert.equal(inTime(p, p.scenes.indexOf(can), longer).you.lands, undefined);
  assert.equal(goesOn(p, p.scenes.indexOf(fill)), false);
});

test('What somebody has decided themselves stays', () => {
  // A length of their own, a jump that the page tells them about, another place, and a video without a direction.
  const own = copy();
  const walk = named(own, 'Walking over');
  walk.composite = inTime(own, own.scenes.indexOf(walk), cleanScene({ ...walk.composite, seconds: walk.composite.seconds + 1 }));
  const { seconds, you } = structuredClone(walk.composite);
  beginAgain(own, walk);
  assert.deepEqual([walk.composite.seconds, walk.composite.you.does, walk.composite.you.stay, walk.composite.you.until], [seconds, you.does, you.stay, you.until]);
  const torn = copy();
  const can = named(torn, 'The can');
  can.composite.you.start.pitch += 8;
  assert.equal(goesOn(torn, torn.scenes.indexOf(can)), false);
  const was = structuredClone(startOf(can));
  beginAgain(torn, can);
  assert.deepEqual(startOf(can), was);
  const free = copy();
  delete free.direction;
  named(free, 'The can').composite.you.start.pitch += 0.4;
  assert.equal(beginAgain(free, named(free, 'The can')), false);
  // What they have said about the picture of a scene still counts, and only as long as nothing else has changed.
  const said = copy();
  const engine = named(said, 'The engine');
  engine.composite.you.start.pitch += 0.4;
  delete said.scenes[0].composite.you.start; // so that this one has to be asked about
  said.approval = { looks: { [engine.id]: { key: lookKey(said, engine), eyes: engine.composite.things.map((t) => t.id), said: 'yes', pictures: [] } } };
  assert.equal(beginAgain(said, engine), true);
  assert.equal(said.approval.looks[engine.id].key, lookKey(said, engine));
  engine.composite.things[0].tall *= 1.2;
  assert.notEqual(said.approval.looks[engine.id].key, lookKey(said, engine));
});

test('It happens by itself when a scene is made, and what is finished isn\'t made again', { skip: noBrowser || !!process.env.QUICK && 'only the numbers' }, async () => {
  const p = getProject(id);
  const c = p.scenes[0].composite;
  const long = (one) => { one.seconds = Math.ceil(planOf(p, one).you.seconds * 20) / 20; return cleanScene(one); };
  const one = long(cleanScene({ ...c, you: { start: { side: 0, far: 0, turn: 0 }, does: [{ id: 'a', what: 'wait', seconds: 0.4 }] } }));
  const on = onwardFrom(p, one);
  const two = long(cleanScene({ ...on, you: { ...on.you, does: [{ id: 'b', what: 'wait', seconds: 0.4 }] } }));
  p.scenes = sanitizeScenes([one, two].map((composite, i) => ({ title: `Scene ${i + 1}`, composite, narration: '' })));
  saveProject(p);
  const now = () => getProject(id);
  const made = async (body) => {
    await ok('POST', `/api/projects/${id}/runs`, body);
    for (;;) { const r = (await ok('GET', '/api/status')).runs.find((x) => x.projectId === id); if (r && !['queued', 'running'].includes(r.status)) { assert.equal(r.status, 'done', r.error); return; } await new Promise((next) => { setTimeout(next, 40); }); }
  };
  await made({ kind: 'pictures' });
  await sayYes(id);
  await made({ kind: 'clip', sceneId: now().scenes[0].id });
  const { file, ended } = currentClip(now(), now().scenes[0]);
  assert.deepEqual(ended, startOf(now().scenes[1]));
  // Another version of the app has drawn it, in which the head came to rest a little higher, and the eyes went another way.
  const older = now();
  Object.assign(older.media[older.scenes[0].id].clips.at(-1), { ended: { ...ended, pitch: three(ended.pitch - 0.6) }, eyes: 1 });
  saveProject(older);
  assert.ok(hasYes(now(), now().scenes[1]));
  await made({ kind: 'clip', sceneId: now().scenes[1].id });
  const [a, b] = now().scenes;
  assert.equal(currentClip(now(), a).file, file);
  assert.equal(startOf(b).pitch, three(ended.pitch - 0.6));
  assert.deepEqual([currentClip(now(), b).key, currentClip(now(), b).drawn], [compositeKey(now(), b), drawnKey(now(), b)], 'the clip fits the scene as it is saved');
  assert.ok(hasYes(now(), b));

  // Only the sound of the first one is another one now. Its pictures are taken as they are, so they still end where that other version ended them.
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: now().scenes.map((s, i) => (i ? s : { ...s, composite: { ...s.composite, sound: { ...s.composite.sound, place: 'rain' } } })) });
  await made({ kind: 'clip', sceneId: now().scenes[0].id });
  const again = currentClip(now(), now().scenes[0]);
  assert.notEqual(again.file, file);
  assert.equal(again.drawn, currentClip(now(), a).drawn);
  assert.deepEqual([again.ended, again.eyes], [{ ...ended, pitch: three(ended.pitch - 0.6) }, 1]);
  // And a clip that didn't say it doesn't say it now either, or it would count as one of today.
  const oldest = now();
  const its = oldest.media[oldest.scenes[0].id].clips.find((v) => v.file === again.file);
  delete its.ended;
  delete its.eyes;
  saveProject(oldest);
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: now().scenes.map((s, i) => (i ? s : { ...s, composite: { ...s.composite, sound: { ...s.composite.sound, place: 'wind' } } })) });
  await made({ kind: 'clip', sceneId: now().scenes[0].id });
  assert.notEqual(currentClip(now(), now().scenes[0]).file, again.file);
  const last = currentClip(now(), now().scenes[0]);
  assert.deepEqual([last.ended, last.eyes], [undefined, undefined]);
});
