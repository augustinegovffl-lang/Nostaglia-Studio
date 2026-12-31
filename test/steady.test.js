// The ground stays the same ground while somebody looks at it calmly, see public/composite/steady.js: from where it is judged which painting of the place shows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { ownLibrary } from './own-library.js';
import { judgedAt, judgeOf, turnsOf } from '../public/composite/steady.js';
import { eyesOf } from '../public/composite/you.js';

const { dir, bring } = await ownLibrary(test);
const { planOf } = await import('../public/composite/plan.js');
const { shortOf } = await import('../public/composite/stories.js');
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
  const [first, second, ...more] = turnsOf(planFor('The can'));
  assert.ok(first.from < 0.4 && first.to < 1.2 && first.ends, 'to the can');
  assert.ok(second.from > 4 && second.ends && !more.length, 'and back to whoever is met');
  // A camera that is no viewer never has one.
  assert.deepEqual(turnsOf({ ...short, camera: { kind: 'still' } }), []);
});

test('between two quick turns every point of the ground is judged from one and the same spot', () => {
  for (const plan of [short, planFor('The can'), planFor('Filling it up')]) {
    const turns = turnsOf(plan).filter((x) => x.ends);
    assert.ok(turns.length > 1);
    turns.forEach((x, i) => {
      const until = turns[i + 1]?.from ?? plan.seconds;
      const points = [x.to + 0.05, (x.to + until) / 2, until - 0.05].flatMap((t) => seenAt(plan, t));
      const [a, b] = [x.to + 0.01, until - 0.01].map((t) => judgedAt(plan, t));
      for (const p of points) assert.ok(apart(judgeOf(a, plan.view, p), judgeOf(b, plan.view, p)) < 1e-9);
    });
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

test('at both ends of a scene the ground looks as it does for whoever stands there, so the next one goes on with the same picture', () => {
  for (const s of scenes) {
    const plan = planOf(project, s.composite);
    for (const t of [0, plan.seconds]) {
      const from = spotOf(plan, eyesOf(plan, t));
      for (const p of seenAt(plan, t)) assert.ok(apart(judgeOf(judgedAt(plan, t), plan.view, p), from) < 0.02, `${s.title} at ${t}`);
    }
  }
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
