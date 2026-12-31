// The AI Lab and the film that somebody has a direction for: one of its finished scenes is compared in a few versions, the film stays as it is, and only when
// they press the button for it a version goes into the film, where it waits for their yes like every other scene. Everybody in here is drawn by the tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { call, ok, over, agreed, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '180x320x6x1';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '400';
const { filmToCompare, oneScene, votesOfChecks, whyNotScene } = await import('../src/lab/film.js');
const { decide } = await import('../src/lab/compare.js');
const { all, one } = await import('../src/autopilot/db.js');
const { currentClip, mediaDir } = await import('../src/media.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { goesOn } = await import('../public/composite/stories.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');
const { narratorPython } = await import('../src/local.js');

const python = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
const skip = noBrowser || (python.status !== 0 && 'Python with OpenCV is not here');
if (!skip) { fs.mkdirSync(path.dirname(narratorPython()), { recursive: true }); fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${python.stdout.trim()}' "$@"\n`, { mode: 0o755 }); }

let id; // of the film
const film = () => getProject(id);
const scene = (n) => film().scenes[n - 1];
const clipOf = (n) => currentClip(film(), scene(n));
const pilot = () => ok('GET', '/api/autopilot');
const asked = async (job) => (await pilot()).jobs.find((j) => j.id === job.id)?.asks;
const live = () => one("SELECT * FROM jobs WHERE kind = 'scene' AND state IN ('waiting', 'working', 'asking', 'paused')");
const answer = async (job, body) => { await ok('PUT', `/api/autopilot/jobs/${job.id}`, { what: 'answer', ...body }); return over(job.id); };
const variables = async (n, many = 3) => Object.fromEntries((await ok('GET', `/api/lab/variables?base=${id}&scene=${scene(n).id}&many=${many}`)).variables.map((v) => [v.id, v]));
// An experiment with one scene, until its versions are ready.
async function compared(n, variable, many) {
  const { id: made } = await ok('POST', '/api/lab', { base: id, scene: scene(n).id, variable, many });
  const job = await agreed(one('SELECT id FROM jobs WHERE experiment = ?', made).id);
  assert.equal(job.state, 'done', job.error ?? job.note);
  assert.deepEqual(job.seen, [], 'they have said yes to these pictures already, so nothing is asked');
  return ok('GET', `/api/lab/${made}`);
}
const put = (x, body) => ok('PUT', `/api/lab/${x.id}`, body);
// Everything of the film that an experiment must not touch.
const whole = () => { const { updatedAt, ...rest } = film(); return structuredClone(rest); };

// Three scenes of one film: the viewer stands there, walks up to somebody and stays there for a while, and then an old cart rolls away.
async function filmOf() {
  const who = await add('wren', 'can', 'hill', 'betsy');
  const made = await ok('POST', '/api/composites', { title: 'Wren waits', uses: [{ profile: who.wren }, { profile: who.can }, { profile: who.betsy }], background: { profile: who.hill }, seconds: 2 });
  const project = getProject(made.id);
  const c = project.scenes[0].composite;
  const [wren, can, betsy] = ['Wren', 'Red can', 'Betsy'].map((name) => c.things.find((t) => t.name === name));
  delete wren.sway;
  Object.assign(wren, { keys: [{ t: 0, side: -0.3, far: 5.6 }], tall: 1.7, ignores: true });
  Object.assign(can, { keys: [{ t: 0, side: 1.1, far: 4.6 }], tall: 0.42 });
  Object.assign(betsy, { keys: [{ t: 0, side: 0.9, far: 9 }] });
  const long = (s) => { s.seconds = Math.ceil(planOf(project, s).you.seconds * 10) / 10; return cleanScene(s); };
  const next = (from, does) => { const on = onwardFrom(project, from); return long(cleanScene({ ...on, you: { ...on.you, does } })); };
  const first = long(cleanScene({ ...c, things: [betsy, wren, can], camera: { kind: 'you' }, you: { does: [{ id: 'a', what: 'wait', seconds: 1.5 }] } }));
  const second = next(first, [{ id: 'b', what: 'walk', thing: wren.id }, { id: 'c', what: 'wait', seconds: 9 }]);
  const third = next(second, [{ id: 'd', what: 'wait', seconds: 1 }, { id: 'e', what: 'drives', thing: betsy.id, seconds: 1.5 }]);
  project.scenes = sanitizeScenes([first, second, third].map((composite, i) => ({ title: ['He is there', 'Up to him', 'Goodbye'][i], composite, narration: ['', 'Oh, it is you.', ''][i], ...(i === 1 && { sayAt: 1.2 }) })));
  project.direction = { id: 'stranded', driver: wren.asset, vehicle: betsy.asset, fuel: can.asset };
  saveProject(project);
  return project.id;
}

test('Before a scene is made there is nothing to compare, and the page says so', { skip }, async () => {
  assert.equal((await ok('GET', '/api/lab')).film, null, 'there is no film yet');
  id = await filmOf();
  const lab = await ok('GET', '/api/lab');
  assert.deepEqual([lab.only, lab.film.id, lab.film.title, lab.film.at], ['film', id, 'Wren waits', null]);
  assert.deepEqual(lab.film.scenes.map((s) => [s.n, s.name, !!s.why]), [[1, 'He is there', true], [2, 'Up to him', true], [3, 'Goodbye', true]]);
  const no = await call('GET', `/api/lab/variables?base=${id}&scene=${scene(1).id}`);
  assert.deepEqual([no.status, no.body.error], [409, 'This scene is not made yet. As soon as it is, you can compare versions of it.']);
  assert.equal((await call('POST', '/api/lab', { base: id, scene: scene(1).id, variable: 'pause' })).status, 409);
  assert.deepEqual(filmToCompare(null), null);
});

test('Of a finished scene only what somebody does and sees in it is compared, and the scene is never cut short', { skip }, async () => {
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  for (;;) { if (!(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status))) break; await new Promise((r) => { setTimeout(r, 40); }); }
  assert.ok(await sayYes(id) >= 1);
  writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'a', way: 'manual' } });
  await ok('POST', '/api/autopilot/film', {});
  let job = await agreed(live().id);
  assert.equal((await asked(job)).compares, true, 'the question about a scene offers to compare it');
  job = await answer(job, { yes: true, pick: 'next' });
  assert.equal(job.state, 'done', job.error ?? job.note);
  job = await agreed(live().id);
  assert.deepEqual([job.title, job.step], ['Scene 2 of Wren waits', 'scene-ok']);
  const { film: now } = await ok('GET', '/api/lab');
  assert.deepEqual([now.at, now.scenes.map((s) => !!s.why)], [scene(2).id, [false, false, true]], 'the one that waits for a yes comes first');

  const can = await variables(2);
  assert.deepEqual(Object.keys(can).sort(), ['drive', 'gaze', 'glance', 'pause', 'steps'], 'light and everything else is the same in all scenes');
  assert.deepEqual([can.steps.not, can.gaze.not, can.pause.not], [null, null, null]);
  assert.deepEqual([can.glance.not, can.drive.not], ['Nobody looks at you for a moment here.', 'Nothing drives away along a road here.']);
  assert.ok(scene(2).durationSec > 12.8, `long enough that the Lab would only take a part of another video: ${scene(2).durationSec}`);
  assert.deepEqual([can.steps.takes, can.gaze.takes.many], [{ many: 3, labels: ['As it is', 'Slower', 'Faster'], seconds: Math.round(scene(2).durationSec), part: false, minutes: null }, 2]);
  assert.deepEqual([(await variables(1)).steps.not, (await variables(1)).pause.not], ['Nobody walks here.', null]);
  const no = await call('POST', '/api/lab', { base: id, scene: scene(2).id, variable: 'light' });
  assert.deepEqual([no.status, no.body.error], [409, 'This is the same in every scene of your film, so it can\'t be compared in one of them.']);
});

let x; // the experiment with how fast they walk
test('The versions are copies of this one scene, and the film stays exactly as it is', { skip }, async () => {
  const [before, job] = [whole(), live()];
  x = await compared(2, 'steps', 2);
  assert.deepEqual(whole(), before, 'the film');
  assert.deepEqual([live().id, live().state, live().step], [job.id, 'asking', 'scene-ok'], 'its question still waits');
  assert.equal(x.title, 'How fast you walk: Wren waits, scene 2');
  assert.deepEqual(x.versions.map((v) => v.label), ['As it is', 'Slower']);
  assert.deepEqual(x.steps.map((s) => s.id), ['shared', 'versions', 'make', 'look', 'compare', 'tidy'], 'no story is written for it');
  assert.deepEqual(x.film, { id, title: 'Wren waits', scene: scene(2).id, n: 2, name: 'Up to him', has: x.versions[0].id, kept: false, why: null });
  const copies = x.versions.map((v) => getProject(v.project));
  assert.deepEqual(copies.map((p) => [p.scenes.length, p.direction, p.scenes[0].narration]), [[1, undefined, ''], [1, undefined, '']], 'no voice has said the words yet, so no version says them');
  assert.deepEqual(x.versions.map((v) => v.seconds), copies.map((p) => p.scenes[0].durationSec));
  assert.ok(x.versions[0].seconds > 12.8 && x.versions[1].seconds > x.versions[0].seconds + 0.5, 'the whole scene');
  assert.equal(currentClip(copies[0], copies[0].scenes[0]).file, clipOf(2).file, 'the first one is the clip that they know');
  assert.deepEqual(copies.map((p) => p.scenes[0].composite.you.until), [undefined, scene(3).composite.you.start.since], 'the next scene is there already, so the longer one ends at the moment at which that one begins');
  const { film: now } = await ok('GET', '/api/lab');
  assert.equal(now.id, id, 'a copy is never taken for the film');
  assert.match((await ok('GET', `/api/autopilot/letter?experiment=${x.id}`)).text, /EXPERIMENT "How fast you walk: Wren waits, scene 2"/);
});

test('What the app can say about the versions of one scene is what it says about every scene of the film, and not points for a whole video', { skip }, async () => {
  assert.ok(x.versions.every((v) => v.checks === null), 'nothing is said before they have chosen');
  const [asIs, slower] = x.versions;
  x = await put(x, { choose: slower.id });
  assert.deepEqual([x.mine, x.film.has], [slower.id, asIs.id], 'choosing it alone changes nothing in the film');
  assert.deepEqual(x.versions.map((v) => [v.inspection, v.percent, v.points]), [[null, null, null], [null, null, null]]);
  for (const v of x.versions) {
    const of = (what) => v.checks.filter((r) => r.id === what);
    assert.deepEqual(of('alike').map((r) => r.state).sort(), ['fine', 'open'], JSON.stringify(v.checks));
    assert.equal(of('joins')[0]?.text, 'It begins with the picture on which scene 1 ended.', JSON.stringify(v.checks));
    assert.ok(!v.checks.some((r) => r.state === 'found'), JSON.stringify(v.checks));
  }
  assert.deepEqual([x.picked, x.reasons.map((r) => r.text)], [null, ['Nothing that the app can tell is clearly different. Only you can tell.']], 'how often the picture changes is no reason in one long look');
  // When one of them breaks something that was decided about the film, that is a reason.
  const row = (id, state, text) => ({ id, state, text, at: null });
  const [a, b, c] = [{ id: 'a', letter: 'A', checks: [row('alike', 'fine', 'Wren looks the same.')] }, { id: 'b', letter: 'B', checks: [row('alike', 'fine', 'Wren looks the same.'), row('glance', 'found', 'The look to the side can\'t be seen in the clip.')] }, { id: 'c', letter: 'C', checks: [row('alike', 'open', 'Look at it yourself.')] }];
  assert.deepEqual(votesOfChecks(a, c), [], 'what nobody can tell is no reason');
  const votes = [[a, b], [c, b], [a, c]].flatMap(([p, q]) => votesOfChecks(p, q).map((v) => ({ ...v, first: p.id, second: q.id })));
  assert.deepEqual(votes.map((v) => [v.chose, v.why]), [['a', 'In version B something is not right: The look to the side can\'t be seen in the clip.'], ['c', 'In version B something is not right: The look to the side can\'t be seen in the clip.']]);
  assert.equal(decide(['a', 'b'], votes.slice(0, 1), () => 0.5).picked, 'a');
});

test('Only a press puts a version into the film, and there it waits for a yes of its own', { skip }, async () => {
  const [asIs, slower] = x.versions;
  const [job, was, before] = [live(), clipOf(2).file, whole()];
  assert.equal((await call('PUT', `/api/lab/${x.id}`, { film: 'nobody' })).status, 404);

  // After an update the app may draw such a scene in another way. What they compared before it can still be watched, and the one that they choose is the one that they get.
  const fromBefore = (p, file) => { p.media[p.scenes.find((s) => p.media[s.id]?.clips.some((c) => c.file === file)).id].clips.find((c) => c.file === file).key = 'from before an update'; saveProject(p); };
  const seen = ({ project }) => { const p = getProject(project); return p.media[p.scenes[0].id].clip; };
  fromBefore(getProject(slower.project), seen(slower));
  x = await put(x, { film: slower.id });
  assert.deepEqual([x.film.has, x.film.kept], [slower.id, false]);
  const made = getProject(slower.project);
  assert.deepEqual(scene(2).composite, made.scenes[0].composite);
  assert.deepEqual([scene(2).durationSec, scene(2).narration, scene(2).id], [made.scenes[0].durationSec, 'Oh, it is you.', before.scenes[1].id], 'their words stay');
  assert.deepEqual([whole().scenes[0], whole().scenes[2], whole().direction, whole().kit], [before.scenes[0], before.scenes[2], before.direction, before.kit], 'and so does everything else');
  assert.equal(goesOn(film(), 2), true, 'the scene after it still begins where this one ends');
  const clip = clipOf(2);
  assert.equal(clip.file, seen(slower), 'the very clip that they have watched');
  assert.ok([clip.file, clip.seen.moments].every((f) => fs.existsSync(path.join(mediaDir(id), f))));
  assert.ok(film().media[scene(2).id].clips.some((c) => c.file === was) && fs.existsSync(path.join(mediaDir(id), was)), 'the clip from before is still there');

  // Its question is about another clip now, so it is laid next to their pictures and next to the scene before it, and then they are asked about that one.
  let now = await over(job.id);
  assert.deepEqual([now.state, now.step], ['asking', 'scene-ok'], now.error ?? now.note);
  let shown = await asked(now);
  assert.ok(shown.url.endsWith(`/${clip.file}`), shown.url);
  assert.equal(shown.rows.find((r) => r.id === 'joins')?.text, 'It begins with the picture on which scene 1 ended.', JSON.stringify(shown.rows));
  assert.ok(shown.rows.some((r) => r.id === 'alike'), 'compared with their own pictures');

  // And back again to the one from before: nothing is copied a second time.
  const many = film().media[scene(2).id].clips.length;
  fromBefore(film(), was);
  x = await put(x, { film: asIs.id });
  assert.deepEqual([x.film.has, clipOf(2).file, film().media[scene(2).id].clips.length], [asIs.id, was, many]);
  now = await over(job.id);
  shown = await asked(now);
  assert.ok(now.state === 'asking' && shown.url.endsWith(`/${was}`), `${now.state} ${shown.url}`);

  x = await put(x, { film: slower.id });
  now = await answer(await over(job.id), { yes: true });
  assert.equal(now.state, 'done', now.error ?? now.note);
  x = await ok('GET', `/api/lab/${x.id}`);
  assert.deepEqual([x.film.has, x.film.kept], [slower.id, true]);
  assert.equal((await pilot()).film.scenes[1].state, 'kept');
});

test('After a no the version that they take is the answer, and what no longer fits is not put in', { skip }, async () => {
  await ok('POST', '/api/autopilot/film', {});
  let job = await agreed(live().id);
  assert.equal(job.title, 'Scene 3 of Wren waits');
  job = await answer(job, { yes: false, words: 'Look a little longer first' });
  assert.deepEqual([job.state, job.step, (await pilot()).film.scenes[2].sent], ['paused', 'film', 'Look a little longer first']);
  let y = await compared(3, 'pause', 2);
  assert.deepEqual(y.versions.map((v) => v.label), ['1 second', '2.5 seconds']);
  y = await put(y, { show: true });
  y = await put(y, { film: y.versions[1].id });
  job = await over(job.id);
  assert.deepEqual([job.state, job.step], ['asking', 'scene-ok'], job.error ?? job.note);
  assert.equal((await pilot()).film.scenes[2].sent, null, 'what they wanted is there now');
  assert.ok((await asked(job)).url.endsWith(`/${clipOf(3).file}`));

  // A scene that has their yes, and the next one goes on from it already. That one is there too, so how a version ends is told as well.
  let z = await compared(1, 'pause', 2);
  z = await put(z, { choose: z.versions[1].id });
  assert.deepEqual(z.versions.map((v) => v.checks.filter((r) => r.id === 'onward').map((r) => r.text)), [['It ends with the picture on which scene 2 begins.'], ['It ends with the picture on which scene 2 begins.']]);

  // They move the can in this scene. Whatever was compared before has it at its old place, so it doesn't fit any more.
  const { scenes } = film();
  scenes[2].composite.things.find((t) => t.name === 'Red can').keys[0].side += 0.4;
  await ok('PUT', `/api/projects/${id}`, { scenes });
  y = await ok('GET', `/api/lab/${y.id}`);
  assert.deepEqual([y.film.has, y.film.why], [null, 'You have changed this scene in your film since then, so these versions don\'t fit it any more.']);
  const no = await call('PUT', `/api/lab/${y.id}`, { film: y.versions[0].id });
  assert.deepEqual([no.status, no.body.error], [409, y.film.why]);

  // An experiment with another video has nothing to do with the film.
  const { id: other } = await ok('POST', '/api/lab', { base: y.versions[0].project, variable: 'pause', many: 2 });
  assert.equal((await call('PUT', `/api/lab/${other}`, { film: 'x' })).status, 409);
  await ok('PUT', `/api/autopilot/jobs/${one('SELECT id FROM jobs WHERE experiment = ?', other).id}`, { what: 'stop' });
  assert.equal(all("SELECT id FROM jobs WHERE origin = 'pilot'").length, 0, 'nothing was begun by the app itself');
});

test('A scene for which they took the film of the video AI, and words that no voice has said yet', { skip }, async () => {
  const p = film();
  const { clips, clip } = p.media[p.scenes[0].id];
  assert.equal(whyNotScene(p, p.scenes[0].id), null);
  clips.find((c) => c.file === (clip ?? clips.at(-1).file)).along = { parts: [] };
  assert.match(whyNotScene(p, p.scenes[0].id), /^You took the film of the video AI for this scene\./);
  assert.equal(whyNotScene(p, 'gone'), 'This scene is not in your film any more.');
  const alone = oneScene(film(), film().scenes[1].id);
  assert.deepEqual([alone.scenes.length, alone.scenes[0].narration, alone.scenes[0].title, alone.direction, alone.exports], [1, '', 'Up to him', undefined, []]);
  assert.equal(film().scenes[1].narration, 'Oh, it is you.');
});
