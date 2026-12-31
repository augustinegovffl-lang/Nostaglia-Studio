// The ground stays the same ground while somebody looks at it calmly, see public/composite/steady.js: from where it is judged which painting of the place shows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { ownLibrary } from './own-library.js';
import { judgedAt, judgeOf, turnsOf } from '../public/composite/steady.js';
import { eyesOf } from '../public/composite/you.js';

const { dir, bring } = await ownLibrary(test);
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { goOnAgain, shortOf } = await import('../public/composite/stories.js');
const { createMeeting } = await import('../src/composite/meeting.js');
const { scenesOf } = await import('../src/mactest/first-person.js');
const { getProject } = await import('../src/storage.js');
const { usualAsset } = await import('../src/composite/film.js');
const { needProfile } = await import('../src/library.js');

const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const block = async (name, type, size) => {
  const file = path.join(dir, `${name}.png`);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=0x406080:s=${size}`, '-frames:v', '1', '-pix_fmt', 'rgb24', file]).status, 0);
  const profile = await bring(file, type);
  return { profile, asset: usualAsset(needProfile(profile)).id };
};
const project = getProject((await createMeeting({ vehicle: await block('Block', 'vehicle', '600x360'), fuel: { app: 'gas-can' } })).id);
const scenes = scenesOf(project);
const planFor = (title) => planOf(project, scenes.find((s) => s.title === title).composite);
const short = planOf(project, shortOf(project));

// Points of the ground that are in the picture at a moment, in the axes of the drawing.
function seenAt(plan, t) {
  const { view } = plan;
  const e = eyesOf(plan, t);
  const f = 0.5 / Math.tan((view.fov * Math.PI) / 360);
  const [a, b, c] = [-e.yaw, e.pitch, -e.roll].map((v) => (v * Math.PI) / 180);
  const out = [];
  for (let j = 1; j < 10; j += 1) for (let i = 1; i < 6; i += 1) {
    let [x, y, z] = [((i / 6 - 0.5) * 9) / 16 / f, (view.horizon - j / 10) / f, -1];
    [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
    [y, z] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)];
    [x, z] = [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
    if (y > -0.05) continue;
    const k = (view.eye + e.y) / -y;
    out.push([e.x + x * k, 0, -e.z + z * k]);
  }
  return out;
}
const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const spotOf = (plan, e) => [e.x, plan.view.eye + e.y, -e.z];

test('only somebody who turns their head quickly gives the ground a chance to change', () => {
  assert.deepEqual(turnsOf(planFor('The opening')), []);
  const [before, first, second, ...more] = turnsOf(planFor('The can'));
  assert.ok(before.to < 0 && before.ends, 'the one with which they set out for whoever is met was in a scene before');
  assert.ok(first.from < 0.4 && first.to < 1.2 && first.ends, 'to the can');
  assert.ok(second.from > 4 && second.ends && !more.length, 'and back to whoever is met');
  // A camera that is no viewer never has one.
  assert.deepEqual(turnsOf({ ...short, camera: { kind: 'still' } }), []);
});

test('between two quick turns every point of the ground is judged from one and the same spot, or goes slowly over from one to another', () => {
  for (const plan of [short, planFor('The can'), planFor('Filling it up')]) {
    const turns = turnsOf(plan).filter((x) => x.ends);
    assert.ok(turns.length > 1);
    turns.forEach((x, i) => {
      const until = turns[i + 1]?.from ?? plan.seconds;
      const points = [x.to + 0.05, (x.to + until) / 2, until - 0.05].flatMap((t) => seenAt(plan, t));
      const [a, b] = [x.to + 0.01, until - 0.01].map((t) => judgedAt(plan, t));
      for (const early of [false, true]) for (const p of points) assert.ok(apart(judgeOf(a, plan.view, p, early), judgeOf(b, plan.view, p, early)) < 1e-9);
    });
  }
});

test('only on a way that ends with a look down it goes over from one to another, slowly with the steps', () => {
  const [, over, toCan, back] = turnsOf(short);
  for (let t = 0; t < toCan.from; t += 0.05) assert.equal(judgedAt(short, t).late, 1, 'whoever is met is at the height of the eyes');
  assert.ok(over.ends && toCan.ends.pitch < -40);
  const late = (t) => judgedAt(short, t).late;
  assert.deepEqual([late(toCan.from + 0.01), late(toCan.to), late(back.from - 0.01), late(short.seconds)], [0, 0, 1, 1]);
  // Right after the turn all of the ground looks as it does from where they stand, also what is out of the picture at the end.
  for (const p of seenAt(short, toCan.to)) assert.ok(apart(judgeOf(judgedAt(short, toCan.to), short.view, p, true), spotOf(short, toCan.begins)) < 1e-9);
  let [was, eyes] = [0, spotOf(short, eyesOf(short, toCan.to))];
  for (let t = toCan.to + 1 / 30; t < back.from; t += 1 / 30) {
    const [now, next] = [late(t), spotOf(short, eyesOf(short, t))];
    assert.ok(Math.abs(now - was) < apart(eyes, next) + 1e-9, `${(now - was).toFixed(3)} within ${apart(eyes, next).toFixed(3)} m at ${t.toFixed(2)} s`);
    [was, eyes] = [now, next];
  }
});

test('it goes over from one to the other without a jump, and only while the head turns', () => {
  const step = 1 / 60;
  for (let t = step; t < short.seconds; t += step) {
    const [a, b] = [judgedAt(short, t - step), judgedAt(short, t)];
    const quick = turnsOf(short).some((x) => t > x.from && t - step < x.to);
    const moved = apart(spotOf(short, eyesOf(short, t - step)), spotOf(short, eyesOf(short, t)));
    const most = Math.max(...seenAt(short, t).map((p) => apart(judgeOf(a, short.view, p), judgeOf(b, short.view, p))));
    assert.ok(most < (quick ? 0.3 : moved + 1e-9), `at ${t.toFixed(2)} s it goes ${most.toFixed(3)} m`);
  }
});

// So far apart are the spots from which two scenes judge the points of the ground that are in the picture where one goes over into the other.
const between = (a, b) => {
  const [x, y] = [judgedAt(a, a.seconds), judgedAt(b, 0)];
  const far = [false, true].map((early) => Math.max(...seenAt(b, 0).map((p) => apart(judgeOf(x, a.view, p, early), judgeOf(y, b.view, p, early)))));
  return Math.max(far[0], far[1] * (1 - Math.min(x.late, y.late)), Math.abs(x.late - y.late));
};
test('a scene begins with the same ground with which the one before it ends, also in the middle of a way', () => {
  const plans = scenes.map((s) => planOf(project, s.composite));
  for (let i = 1; i < plans.length; i += 1) assert.ok(between(plans[i - 1], plans[i]) < 0.02, `${scenes[i].title}: ${between(plans[i - 1], plans[i])} m`);
  // After the first look out of the car every scene ends in the middle of a way that goes on in the next one. Both of them know of it.
  const known = scenes.map(({ composite: { you: { ground } } }) => [!!ground?.from, !!ground?.to]);
  assert.deepEqual(known, [[false, false], [false, true], ...Array(scenes.length - 3).fill([true, true]), [true, false]]);
  // The first scene begins as it looks for whoever sits there, and the last one ends as it looks for whoever stands there.
  for (const [plan, t] of [[plans[0], 0], [plans.at(-1), plans.at(-1).seconds]]) {
    const from = spotOf(plan, eyesOf(plan, t));
    for (const p of seenAt(plan, t)) assert.ok(apart(judgeOf(judgedAt(plan, t), plan.view, p), from) < 0.02);
  }
});

test('a scene that was changed later goes on with the ground of the one before it again, and what does not fit any more does not count', () => {
  const at = scenes.findIndex((s) => s.title === 'Walking over');
  const film = { ...project, scenes: structuredClone(scenes) };
  // They stop half a metre earlier.
  film.scenes[at].composite.you.does.find((d) => d.what === 'walk').near += 0.5;
  const plans = () => film.scenes.map((s) => planOf(film, s.composite));
  film.scenes[at].composite = goOnAgain(film, at);
  film.scenes[at + 1].composite = goOnAgain(film, at + 1);
  assert.ok(between(plans()[at], plans()[at + 1]) < 0.02, `${between(plans()[at], plans()[at + 1])} m`);
  assert.ok(between(plans()[at - 1], plans()[at]) < 0.55, 'the scene before it stays as it is, so there it is no farther than what was changed');
  // A scene after it that knows nothing of the way before begins as it looks from there, so this one ends like that.
  const { ground, ...you } = film.scenes[at + 1].composite.you;
  film.scenes[at + 1].composite = cleanScene({ ...film.scenes[at + 1].composite, you });
  film.scenes[at].composite = goOnAgain(film, at);
  assert.ok(between(plans()[at], plans()[at + 1]) < 0.02);
  // Where a way began or leads that is nowhere near this scene.
  const own = structuredClone(scenes[at].composite);
  own.you.ground = { from: { x: 40, y: 0, z: 40, yaw: 0, pitch: 0 }, to: { x: -40, y: 0, z: 0, yaw: 0, pitch: 0 } };
  const alone = structuredClone(scenes[at].composite); delete alone.you.ground;
  assert.deepEqual(turnsOf(planOf(project, cleanScene(own))), turnsOf(planOf(project, cleanScene(alone))));
});

test('what somebody walks past is judged from a step before it, also when they walk backwards', () => {
  const at = (x, z, yaw = 0, pitch = 0) => ({ x, y: 0, z, yaw, pitch, roll: 0 });
  const { view } = short;
  const judge = (begins, ends, p) => judgeOf({ a: begins, begins, ends, much: 1 }, view, p);
  // Three metres straight ahead, and at the end the eyes are up: the ground right before the feet is not seen any more.
  assert.ok(apart(judge(at(0, 0), at(0, 3), [0, 0, -2]), [0, view.eye, -1]) < 1e-9);
  assert.ok(apart(judge(at(0, 0), at(0, 3), [0, 0, -0.5]), [0, view.eye, 0]) < 1e-9, 'never from behind the first step');
  assert.ok(apart(judge(at(0, 0), at(0, 3), [0, 0, -9]), [0, view.eye, -3]) < 1e-9, 'and what is seen at the end from there');
  // Three metres backwards: what was only just in front of the feet before the last step is judged from there, and not from three metres away.
  assert.ok(apart(judge(at(0, 3), at(0, 0), [0, 0, -1.2]), [0, view.eye, -0.2]) < 1e-9);
});
