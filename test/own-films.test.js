// Whole videos with somebody's own characters, from the library to the finished file: their files moved, animated by the AI, and both together. A real browser without
// a window draws them, and stand-ins take the place of the AI models. Everybody in it is made of boxes, see own-library.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fakeEleven, KEY } from './fake-eleven.js';
import { noBrowser, ownLibrary } from './own-library.js';

const IDEAS = ['Moss sits on my roof at night with a red lantern. When I climb up, Moss moves over for me.', 'Moss stands in an empty cinema with a coat that is far too big. When I sit down, Moss gives it to me.', 'A cat sits in an old lift and does not want to come out before I sing.'];
const { dir, tools, comfy, call, ok, over, add } = await ownLibrary(test, {
  title: 'The lantern', same: 'A flat roof with a low wall and a red lantern, at night.', ideas: IDEAS, likes: ['lantern'],
  shots: [
    { title: 'On the roof', picture: 'Moss sits on the low wall of a flat roof with a red lantern beside it, about 4 metres away. The dark sky is behind Moss.', motion: 'Moss looks up. Wind over the roof.', direct: { face: 'sad', then: 'surprised', eyes: 'meets', body: 'turns', camera: 'walk', hands: 'none' }, line: 'I saw your light from down there.' },
    { title: 'Room for two', picture: 'Moss sits on the low wall of a flat roof, very close. The red lantern stands between Moss and me.', motion: 'Moss moves over to make room. Wind over the roof.', direct: { face: 'surprised', then: 'happy', eyes: 'me', body: 'nod', camera: 'kneel', hands: 'none' }, line: 'Is that seat for me?' },
  ],
});
const { one } = await import('../src/autopilot/db.js');
const { inspectionOf } = await import('../src/inspect/index.js');
const { needProfile } = await import('../src/library.js');
const { currentClip } = await import('../src/media.js');
const { needMotion } = await import('../src/motions.js');
const { keepWorked } = await import('../src/motions-worked.js');
const { getProject, projectDir } = await import('../src/storage.js');
const who = await add('moss', 'pebble', 'lamp', 'hill');

const settings = (change) => ok('PUT', '/api/autopilot/settings', change);
const start = async (wants) => (await ok('POST', '/api/autopilot/jobs', { mode: 'scenes', ...wants })).jobs.at(-1).id;
const asked = async (id) => (await ok('GET', '/api/autopilot')).jobs.find((j) => j.id === id)?.asks ?? null;
const answer = async (id, more) => { await ok('PUT', `/api/autopilot/jobs/${id}`, { what: 'answer', ...more }); return over(id); };
// The finished file of a job, with what the app measured in it.
function finished(job) {
  assert.equal(job.state, 'done', job.error ?? job.note);
  const project = getProject(job.project);
  const film = project.exports.find((f) => f.film && !f.preview);
  assert.ok(fs.statSync(path.join(projectDir(project.id), 'exports', film.file)).size > 5000);
  assert.ok(film.durationSec > 7 && film.durationSec < 10, `${film.durationSec} s`);
  return { project, film, report: inspectionOf(job.result.inspection).report };
}

test('the Autopilot puts a meeting together by itself, and no AI model has any part in it', { skip: noBrowser }, async () => {
  await settings({ mode: 'internal', makes: ['scenes'], daily: 1 });
  await ok('PUT', '/api/autopilot/on', { on: true });
  let job;
  for (let i = 0; i < 400 && !job; i += 1) { [job] = (await ok('GET', '/api/autopilot')).jobs; if (!job) await new Promise((r) => { setTimeout(r, 25); }); }
  job = await over(job.id);
  await ok('PUT', '/api/autopilot/on', { on: false });
  const { project, film, report } = finished(job);
  assert.ok(['Moss', 'Pebble'].some((name) => project.title.startsWith(name)), project.title);
  assert.deepEqual([project.options.kind, project.scenes.length, project.put.place, kindOfWay(project)], ['composite', 2, who.hill, 'manual']);
  assert.deepEqual([tools.asked(), comfy.log.length], [[], 0], 'nothing was written, painted or filmed by a model');
  assert.ok(film.voice || film.hushed, 'what I say is heard');
  // Where everybody stands is known, so these are not guessed.
  for (const id of ['feet', 'floating', 'touch', 'gone', 'frozen']) assert.equal(report.findings[id].state, 'fine', `${id}: ${JSON.stringify(report.findings[id])}`);
  assert.ok(!JSON.stringify(report.findings).includes('Nothing new is seen'), 'somebody who sets off is something new');
  const { needs, done } = await ok('GET', '/api/autopilot');
  assert.equal(done[0].title, project.title);
  assert.ok(needs.some((n) => n.what === 'judge' && n.project === project.id), 'and then it waits for a word from somebody');
  moved = project.id;
});
let moved = null; // this video, for whoever goes on with it
const kindOfWay = (project) => (project.animated ? project.animated.way ?? project.animated : 'manual');

test('Copilot shows the meeting and its pictures first, and a no brings another one', { skip: noBrowser }, async () => {
  await settings({ mode: 'copilot', madeUp: true });
  const eleven = await fakeEleven(dir);
  await ok('PUT', '/api/voices', { key: KEY });
  const id = await start({ way: 'hybrid', star: who.moss, voice: true });
  let job = await over(id);
  assert.equal(job.step, 'idea-ok');
  const first = await asked(id);
  assert.equal(first.put, 'hybrid');
  assert.ok(first.ideas.length === 5 && first.ideas.every((text) => /Moss/.test(text) && /It happens here: Hill\.$/.test(text)), first.ideas.join(' | '));
  job = await answer(id, { yes: false, words: '' });
  const second = await asked(id);
  assert.equal(job.step, 'idea-ok');
  assert.notEqual(second.idea, first.idea);
  // Another one of the list is taken.
  const pick = second.ideas.find((text) => text !== second.idea);
  job = await answer(id, { yes: true, pick });
  assert.equal(job.step, 'story-ok');
  const scenes = await asked(id);
  assert.equal(scenes.lines.length, 2);
  assert.match(scenes.lines[0].shows, /^You |^Moss /);
  assert.match(scenes.text, / Darian from your ElevenLabs plan speaks it\. That takes about \d+ of the credits it includes, and no money\.$/);
  assert.equal(getProject(job.project).idea, pick.replace(/ It happens here: Hill\.$/, ''));
  // Somebody wants something else, in their own words. The same video is used again.
  job = await answer(id, { yes: false, words: 'Moss kneels beside my old lamp. "You kept it?"' });
  assert.equal(job.step, 'story-ok');
  const p = getProject(job.project);
  assert.deepEqual([p.put.meeting, p.put.other, p.scenes[0].narration], ['kneels', who.lamp, 'You kept it?']);
  // Nothing was made by a model until now, and nobody has spoken. Then the first and the last picture of every clip are drawn, and shown.
  assert.deepEqual([comfy.log.length, eleven.asked.length], [0, 0]);
  job = await answer(id, { yes: true });
  assert.equal(job.step, 'pictures-ok');
  const pictures = await asked(id);
  assert.ok(pictures.pictures.length >= 2 && pictures.pictures.every((x) => x.url));
  assert.match(pictures.text, /Shall the video AI film them\?/);
  assert.equal(comfy.log.length, 0);
  job = await answer(id, { yes: true });
  const { project } = finished(job);
  assert.equal(project.options.kind, 'scenes');
  // Every clip was filmed between two pictures of the scene itself.
  const filmed = comfy.log.flatMap((prompt) => Object.values(prompt).filter((n) => n.inputs.num_frames).map((n) => ({ ...n.inputs, given: Object.values(prompt).filter((x) => x.class_type === 'LoadImage').length })));
  assert.equal(filmed.length, project.scenes.length);
  assert.ok(filmed.every((f) => f.given === 2), JSON.stringify(filmed.map((f) => f.given)));
  assert.ok(filmed.every((f) => !/\bMoss\b.*\bBill\b/.test(f.prompt)));
  assert.ok(project.scenes.every((s) => currentClip(project, s)));
  assert.deepEqual(needProfile(who.moss).pictures, [], 'the library is not touched by this');
  assert.equal(eleven.asked.length, 1, 'the words are paid for once, and only those that somebody said yes to');
  assert.match(eleven.asked[0].text, /You kept it\?/);
  await ok('PUT', '/api/voices', { key: '' });
  eleven.close();
});

test('a finished scene of somebody\'s own files is filmed by the video AI as a video of its own, and theirs stays as it is', { skip: noBrowser }, async () => {
  await settings({ mode: 'manual', madeUp: false });
  const id = moved ?? (await over(await start({ way: 'manual', star: who.moss }))).project;
  const file = path.join(projectDir(id), 'project.json');
  const before = fs.readFileSync(file, 'utf8');
  const at = `/api/projects/${id}/filmed`;
  const can = await ok('GET', at);
  assert.deepEqual([can.why, can.clips, can.ways.map((w) => w.id)], [null, 2, ['hybrid', 'ai']]);
  assert.match((await call('POST', at, { way: 'hybrid' })).body.error, /^Say first that nobody in this scene is a real person\./);
  assert.match((await call('POST', at, { way: 'manual', madeUp: true })).body.error, /^Choose first/);
  comfy.log.length = 0;
  // Both at once, one after the other in the same line. The same one a second time would only be a finger that slipped.
  const jobs = [await ok('POST', at, { way: 'hybrid', madeUp: true }), await ok('POST', at, { way: 'ai', madeUp: true })].map((x) => x.job);
  assert.deepEqual([(await call('POST', at, { way: 'ai', madeUp: true })).status], [409]);
  const made = [];
  for (const job of jobs) made.push(finished(await over(job)).project);
  assert.deepEqual(made.map((p) => [p.title.replace(getProject(id).title, ''), p.animated, p.from, p.options.kind]), [[', both together', 'hybrid', 'autopilot', 'scenes'], [', animated by the AI', 'ai', 'autopilot', 'scenes']]);
  const given = comfy.log.filter((prompt) => Object.values(prompt).some((n) => n.inputs.num_frames)).map((prompt) => Object.values(prompt).filter((x) => x.class_type === 'LoadImage').length);
  assert.deepEqual([given, comfy.log.length], [[2, 2, 1, 1], 4], 'only filmed, between two pictures or after one, and nothing is painted');
  assert.equal(fs.readFileSync(file, 'utf8'), before);
});

test('the AI thinks up a story with somebody who has only one file, paints it after that and films it', { skip: noBrowser }, async () => {
  await settings({ mode: 'manual', madeUp: false });
  comfy.log.length = 0;
  tools.asked();
  // Both movements were tried on this Mac before: the video AI followed one of them well, and the other one not.
  keepWorked({ clip: 'before-1.mp4', motion: 'kneel', way: 'words', score: 0.86, much: 1 });
  keepWorked({ clip: 'before-2.mp4', motion: 'walk', way: 'words', score: 0.31, much: 1 });
  const job = await over(await start({ way: 'ai', star: who.moss }));
  const { project, report } = finished(job);
  assert.deepEqual([project.title, project.idea, project.options.kind], ['The lantern', IDEAS.find((i) => i === project.idea), 'scenes']);
  // Two pictures were drawn out of the 3D file, and they stay in the library.
  assert.equal(needProfile(who.moss).pictures.length, 2);
  assert.deepEqual(project.uses.map((u) => [u.name, u.pictures.length]), [['Moss', 2]]);
  assert.ok((await ok('GET', '/api/autopilot')).events.some((e) => /Moss had only a file for scenes, so I made two pictures of it/.test(e.text)));
  const words = tools.asked().join('\n');
  assert.match(words, /I meet a character called Moss/);
  // Every scene has a picture of its own, painted after them, so nobody slowly turns into somebody else from clip to clip.
  assert.equal(project.scenes.length, 2);
  assert.ok(project.scenes.every((s) => s.start !== 'follow' && !s.follows));
  const painted = comfy.log.filter((prompt) => !Object.values(prompt).some((n) => n.inputs.num_frames));
  assert.equal(painted.length, 2);
  for (const prompt of painted) assert.match(JSON.stringify(prompt), /"image":\[.*the same one in two views|the same one in two views.*"image":\[/, 'after both pictures of Moss');
  // The one that worked is followed again, down to the words for the video AI.
  assert.deepEqual(project.scenes.map((s) => s.guide?.id ?? null), [null, 'kneel']);
  assert.ok((await ok('GET', '/api/autopilot')).events.some((e) => e.text.includes('Scene 2 follows the movement "Kneeling down", because that worked on this Mac before.')));
  const said = comfy.log.flatMap((prompt) => (Object.values(prompt).some((n) => n.inputs.num_frames) ? [JSON.stringify(prompt)] : []));
  assert.equal(said.filter((words) => words.includes(needMotion('kneel').says)).length, 1);
  assert.equal(inspectionOf(job.result.inspection).mode, 'scenes');
  assert.ok(report.findings);
});

test('the AI Lab puts one meeting together and animates it in all three ways', { skip: noBrowser }, async () => {
  const wants = { mode: 'scenes', variable: 'way', many: 3, star: who.pebble };
  const no = await call('POST', '/api/lab', wants);
  assert.equal(no.status, 400);
  assert.match(no.body.error, /Say first that nobody in this scene is a real person/);
  // Only how it is animated can be compared in a new one, and an idea that nobody can play is refused before anything is made.
  const { variables } = await ok('GET', '/api/lab/variables?mode=scenes');
  assert.deepEqual(variables.filter((v) => !v.not).map((v) => v.id), ['way']);
  assert.match((await call('POST', '/api/lab', { ...wants, madeUp: true, idea: 'Pebble flies to the moon' })).body.error, /file of Pebble can't do that/);
  const { id } = await ok('POST', '/api/lab', { ...wants, madeUp: true, idea: 'Pebble waves goodbye' });
  const job = await over(one('SELECT id FROM jobs WHERE experiment = ?', id).id);
  assert.equal(job.state, 'done', job.error ?? job.note);
  const versions = (await ok('GET', `/api/lab/${id}`)).versions.map((v) => ({ ...v, p: getProject(v.project) }));
  assert.equal(versions.length, 3);
  assert.deepEqual(versions.map((v) => v.p.options.kind).sort(), ['composite', 'scenes', 'scenes']);
  assert.ok(versions.every((v) => v.p.put.meeting === 'leaves' && v.p.put.star === who.pebble));
  const long = versions.map((v) => v.p.exports.find((f) => f.film).durationSec);
  assert.ok(Math.max(...long) - Math.min(...long) < 0.2, `equally long: ${long}`);
  assert.ok(versions.every((v) => v.p.from === 'lab'), 'they stay out of the list of videos');
});
