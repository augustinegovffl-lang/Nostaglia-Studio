// Whole videos with somebody's own characters, from the library to the finished file: their files moved, animated by the AI, and both together. A real browser without
// a window draws them, and stand-ins take the place of the AI models. Everybody in it is made of boxes, see own-library.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fakeEleven, KEY } from './fake-eleven.js';
import { noBrowser, ownLibrary } from './own-library.js';

const IDEAS = ['Moss sits on my roof at night with a red lantern. When I climb up, Moss moves over for me.', 'Moss stands in an empty cinema with a coat that is far too big. When I sit down, Moss gives it to me.', 'A cat sits in an old lift and does not want to come out before I sing.'];
const { dir, tools, comfy, call, ok, over, agreed, add } = await ownLibrary(test, {
  title: 'The lantern', same: 'A flat roof with a low wall and a red lantern, at night.', ideas: IDEAS, likes: ['lantern'],
  shots: [
    { title: 'On the roof', picture: 'Moss sits on the low wall of a flat roof with a red lantern beside it, about 4 metres away. The dark sky is behind Moss.', motion: 'Moss looks up. Wind over the roof.', direct: { face: 'sad', then: 'surprised', eyes: 'meets', body: 'turns', camera: 'walk', hands: 'none' }, line: 'I saw your light from down there.' },
    { title: 'Room for two', picture: 'Moss sits on the low wall of a flat roof, very close. The red lantern stands between Moss and me.', motion: 'Moss moves over to make room. Wind over the roof.', direct: { face: 'surprised', then: 'happy', eyes: 'me', body: 'nod', camera: 'kneel', hands: 'none' }, line: 'Is that seat for me?' },
  ],
});
const { all, one } = await import('../src/autopilot/db.js');
const { mend } = await import('../src/autopilot/mend.js');
const { twinOf } = await import('../src/animate/twin.js');
const { probe } = await import('../src/film.js');
const { inspectionOf } = await import('../src/inspect/index.js');
const { needProfile } = await import('../src/library.js');
const { currentClip, mediaDir } = await import('../src/media.js');
const { runFor } = await import('../src/runs.js');
const { needMotion } = await import('../src/motions.js');
const { keepWorked } = await import('../src/motions-worked.js');
const store = await import('../src/storage.js');
const { getProject, projectDir } = store;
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
  await settings({ mode: 'internal', only: 'all', makes: ['scenes'], daily: 1 });
  await ok('PUT', '/api/autopilot/on', { on: true });
  let job;
  for (let i = 0; i < 400 && !job; i += 1) { [job] = (await ok('GET', '/api/autopilot')).jobs; if (!job) await new Promise((r) => { setTimeout(r, 25); }); }
  job = await over(job.id);
  // Whatever it is set to: nothing of somebody's own is filmed before they have seen it beside their originals.
  assert.deepEqual([job.state, job.step, getProject(job.project).exports.length], ['asking', 'film', 0], job.note);
  assert.match(job.note, /^2 pictures wait for your yes, beside your originals/);
  assert.deepEqual((await ok('GET', '/api/autopilot')).needs.filter((n) => n.what === 'answer').map((n) => n.project), [job.project], 'and it says where');
  const seen = [];
  job = await agreed(job.id, seen);
  assert.equal(seen.length, 2, 'the first picture of both scenes');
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
  // Before the video AI gets anything, the first picture of every scene is there beside the originals. A no lets the piece rest.
  assert.deepEqual([job.state, job.step, comfy.log.length], ['asking', 'pictures', 0], job.note);
  job = await answer(id, { yes: false, words: 'Moss a little closer' });
  assert.deepEqual([job.state, getProject(job.project).approval.looks[p.scenes[0].id].note], ['paused', 'Moss a little closer'], job.note);
  await ok('PUT', `/api/autopilot/jobs/${id}`, { what: 'go-on' });
  job = await over(id);
  assert.deepEqual([job.state, job.step], ['asking', 'pictures'], 'and it asks once more, whoever lets it go on');
  job = await agreed(id);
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
  const id = moved ?? (await agreed(await start({ way: 'manual', star: who.moss }))).project;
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
  [filmed] = made.map((p) => p.id);
});
let filmed = null; // the one in which both work together

test('what the video AI never gets right is moved from the files instead, and a person can still choose', { skip: noBrowser }, async () => {
  const now = () => getProject(filmed);
  const [first, second] = now().scenes.map((s) => s.id);
  const clip = (n = 0) => currentClip(now(), now().scenes[n]);
  // The app moved the same seconds by itself while it drew the pictures for the video AI.
  for (const s of now().scenes) {
    const twin = twinOf(now(), s);
    assert.ok(twin, `scene ${s.title} has one`);
    const { seconds, fps } = await probe(path.join(mediaDir(filmed), twin.file));
    assert.ok(Math.abs(seconds - s.durationSec) < 0.05 && Math.round(fps) === 24, `${seconds} s at ${fps}`);
  }
  const said = { id: 'twice', text: 'It sees two.', since: null, wants: null, sure: 0.9, stops: true };
  const hands = () => { const h = { kept: null, told: [], keep(part) { h.kept = structuredClone(part); return h.kept; }, note: (text) => h.told.push(text), check() {}, may: () => false, run: (id, what) => runFor(id, { ...what, auto: 'test' }) }; return h; };
  comfy.log.length = 0;
  const seen = [];
  const see = async () => { seen.push(clip().twin === true); return { id: null, file: 'x', percent: 50, stops: 0, faults: clip().twin ? {} : { [first]: [said] } }; };
  const h = hands();
  const end = await mend(filmed, h, { see });
  assert.deepEqual([end.rounds, end.stuck, seen], [4, [], [false, false, false, false, true]], 'three tries of the video AI, and then the files');
  assert.deepEqual(comfy.log.map((prompt) => Object.values(prompt).filter((x) => x.class_type === 'LoadImage').length), [2, 2, 2], 'only filmed: nothing paints over a picture that came out of somebody\'s own files');
  assert.deepEqual(all('SELECT try, step FROM repairs WHERE project = ? ORDER BY at, try', filmed).map((r) => r.step), ['clip', 'words', 'words', 'files']);
  assert.ok(h.told.some((t) => /^The video AI did not get scene 1 right in 3 tries\. So I look whether it is better when your files are only moved, without AI\.$/.test(t)), h.told.join('\n'));
  assert.ok(h.told.includes('Scene 1 is right now. It is moved from your own files now, without AI.'), h.told.join('\n'));
  assert.deepEqual(all('SELECT try, step, outcome FROM repairs WHERE project = ? ORDER BY at, try', filmed).at(-1), { try: 4, step: 'files', outcome: 'fixed' });
  // It waits next to the best one of the video AI, because only a person says yes.
  const said1 = now().review[first];
  assert.deepEqual([said1.state, said1.by, said1.before.clip === clip().file, clip().twin], ['again', 'autopilot', false, true]);
  assert.equal(now().exports[0].film, true);
  const scenes = async () => (await ok('GET', `/api/projects/${filmed}`)).review.scenes;
  assert.deepEqual((await scenes()).map((s) => s.twin), ['is', 'can']);

  // Somebody likes the one of the video AI better, and then changes their mind.
  const review = `/api/projects/${filmed}/review`;
  await ok('POST', review, { sceneId: first, state: 'kept', old: true });
  assert.equal(clip().twin, undefined);
  await ok('POST', review, { sceneId: first, state: 'files' });
  assert.deepEqual([now().review[first].state, now().review[first].by, clip().twin, (await scenes())[0].before.clip.endsWith(said1.before.clip)], ['again', undefined, true, true]);
  assert.equal((await call('POST', review, { sceneId: first, state: 'files' })).status, 409, 'it is there already');
  await ok('POST', review, { sceneId: first, state: 'kept' });
  assert.equal(clip().twin, true);

  // When it isn't better either, the one of the video AI comes back, and the scene waits for a person.
  const mine = clip(1).file;
  store.saveProject({ ...now(), review: { ...now().review, [second]: { state: 'wrong', mistakes: ['twice'], choices: {}, note: '', tried: ['clip', 'words', 'words'], by: 'autopilot', at: new Date().toISOString() } } });
  const after = await mend(filmed, hands(), { see: async () => ({ id: null, file: 'x', percent: 50, stops: 0, faults: { [second]: [said] } }) });
  assert.deepEqual([after.rounds, after.stuck, clip(1).file, now().review[second].state], [1, [2], mine, 'wrong']);

  // A scene that has another length or begins with another picture by now has none any more.
  const other = structuredClone(now());
  other.scenes[0].durationSec -= 1;
  other.media[second].base.crop = 'base-another.png';
  assert.deepEqual(other.scenes.map((s) => twinOf(other, s)), [null, null]);
});

test('somebody whom the video AI brings in is noticed next to the picture that the clip began with, and only that clip is filmed again', { skip: noBrowser }, async () => {
  await settings({ mode: 'manual', madeUp: false });
  const own = await ok('POST', '/api/composites', { title: 'Moss alone', uses: [{ profile: who.moss }], background: { profile: who.hill }, seconds: 8 });
  const moss = { who: 'robot', looks: 'red shirt', where: 'middle', size: 'large' };
  const [right, twice] = [[moss], [moss, { ...moss, who: 'man', where: 'left' }]].map((living) => ({ living, things: [] }));
  // Two clips. In the second one somebody joins in, although its picture is right. The next time that it is filmed, nobody does.
  tools.setEyes([right, twice], { by: { '1 first': right }, then: [[right, right]] });
  comfy.log.length = 0;
  const { job } = await ok('POST', `/api/projects/${own.id}/filmed`, { way: 'ai', madeUp: true });
  const { project, report } = finished(await agreed(job)); // its first picture is shown beside the original, and nothing is filmed before a yes
  tools.setEyes(Array(8).fill({ ...right, things: ['yes'] }));
  assert.equal(project.scenes.length, 2);
  const repairs = all('SELECT * FROM repairs WHERE project = ?', project.id);
  assert.deepEqual(repairs.map((r) => [r.n, r.step, r.outcome]), [[2, 'clip', 'fixed']], JSON.stringify(repairs));
  const [before] = all('SELECT report FROM inspections WHERE project = ? ORDER BY at', project.id).map((r) => (typeof r.report === 'string' ? JSON.parse(r.report) : r.report));
  assert.deepEqual([before.findings.twice.state, before.findings.twice.items.map((i) => [i.n, i.text, i.since])], ['found', [[2, 'It sees two living beings, and there should be one.', 'later']]]);
  assert.deepEqual([report.findings.twice.state, report.findings.twice.like], ['fine', true]);
  assert.deepEqual(comfy.log.map((prompt) => Object.values(prompt).filter((n) => n.inputs.num_frames).length), [1, 1, 1], 'filmed three times, and nothing was painted');
});

test('the AI thinks up a story with somebody who has only one file, paints it after that and films it', { skip: noBrowser }, async () => {
  await settings({ mode: 'manual', madeUp: false });
  comfy.log.length = 0;
  tools.asked();
  // Both movements were tried on this Mac before: the video AI followed one of them well, and the other one not.
  keepWorked({ clip: 'before-1.mp4', motion: 'kneel', way: 'words', score: 0.86, much: 1 });
  keepWorked({ clip: 'before-2.mp4', motion: 'walk', way: 'words', score: 0.31, much: 1 });
  const job = await agreed(await start({ way: 'ai', star: who.moss })); // both pictures are seen beside Moss before they are filmed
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
  const { id } = await ok('POST', '/api/lab', { ...wants, madeUp: true, idea: 'I give Pebble my old lamp' });
  const seen = [];
  const job = await agreed(one('SELECT id FROM jobs WHERE experiment = ?', id).id, seen);
  assert.equal(job.state, 'done', job.error ?? job.note);
  assert.equal(seen.length, 2, 'the scene that all versions come from is shown once, and not again for every version');
  const versions = (await ok('GET', `/api/lab/${id}`)).versions.map((v) => ({ ...v, p: getProject(v.project) }));
  assert.equal(versions.length, 3);
  assert.deepEqual(versions.map((v) => v.p.options.kind).sort(), ['composite', 'scenes', 'scenes']);
  assert.ok(versions.every((v) => v.p.put.meeting === 'brings' && v.p.put.star === who.pebble && v.p.put.other === who.lamp));
  // What the viewer does with it is in the scene, and the video AI is told the same. One clip for picking it up and one for handing it over.
  const [mine, ...told] = versions.map((v) => v.p).sort((a, b) => a.options.kind.localeCompare(b.options.kind));
  assert.deepEqual(mine.scenes.map((s) => [s.composite.camera.kind, s.composite.you.does.map((d) => d.what).join(' ')]), [['you', 'walk take look'], ['you', 'give']]);
  for (const p of told) {
    assert.equal(p.scenes.length, 2);
    assert.match(p.scenes[0].motion, /^The viewer walks up to the old lamp\. The viewer's (left|right) hand reaches down to the old lamp, closes around it and lifts it up\./);
    assert.match(p.scenes[1].motion, /hand holds the old lamp out to the character, who takes it with one hand and keeps it there\./);
  }
  const long = versions.map((v) => v.p.exports.find((f) => f.film).durationSec);
  assert.ok(Math.max(...long) - Math.min(...long) < 0.2, `equally long: ${long}`);
  assert.ok(versions.every((v) => v.p.from === 'lab'), 'they stay out of the list of videos');
});
