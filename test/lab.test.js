// The AI Lab: versions with exactly one thing different, each inspected on its own, compared in a random order, and a person who chooses
// before they see what the app thinks. Stand-ins write, paint and film. Everything else is the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { fakeEleven, KEY } from './fake-eleven.js';

const dir = sandbox();
process.env.NOSTALGIA_PILOT_MS = '20';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '10';
const LINES = ['Nobody had told Otto that the race ended four hours ago.', 'Otto only wants to cross one finish line, just once.', 'But the broom man is already rolling up the finish line.', 'So Otto holds on to the ribbon and gets rolled up with it.', 'He lets go, crashes into the prizes and wears the gold cup.', 'The whole crowd wants its cup back, and starts to chase him.', 'The broom man rolls the finish line out again to stop them.', 'Otto crosses it first, backwards, and the winner calls it a tie.'];
const OPENINGS = ['Otto has been running for nine hours, and the race was a short one.', 'The finish line left at noon, and nobody told Otto.', 'Otto is one hundred metres away from winning a race that is over.'];
const SNAIL = JSON.stringify({
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'], openings: OPENINGS, likes: ['noon'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: LINES.map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: n ? [] : [{ what: 'a flag', where: 'on the left' }], size: ['wide', 'close', 'medium'][n % 3] }, say: ['curious', 'worried', 'fast', 'deadpan'][n % 4] })),
});
const tools = fakeTools(dir, SNAIL);
tools.setEyes(Array(8).fill({ living: [{ who: 'snail', looks: 'green, yellow shell', where: 'middle', size: 'large' }], things: ['yes'] }));
const comfy = await fakeComfy(dir);
const { getProject, listProjects, saveProject } = await import('../src/storage.js');
const { add, all, change, one } = await import('../src/autopilot/db.js');
const { quiet } = await import('../src/autopilot/engine.js');
const { pretend } = await import('../src/autopilot/guard.js');
const { inspectionOf } = await import('../src/inspect/index.js');
const { chooseVersion, describeExperiment, describeLab, keepVersion, nextExperiment, showChoice, startExperiment, variablesFor } = await import('../src/lab/index.js');
const { putRestBack } = await import('../src/beginning.js');
const { filmKey } = await import('../src/media.js');
const { decide, pairsOf, trustIn, votesOf } = await import('../src/lab/compare.js');
const { copyOf } = await import('../src/lab/copies.js');
const { choicesFor, differences, VARIABLES, voicesInOrder, whyNotVary } = await import('../src/lab/variables.js');
const { howMany } = await import('../src/production/words.js');
const { changeKey } = await import('../src/elevenlabs.js');
const { runFor } = await import('../src/runs.js');
const { voiceFor } = await import('../src/voices.js');
pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal' });
test.after(() => comfy.close());
const over = async (job) => { for (;;) { const j = one('SELECT * FROM jobs WHERE id = ?', job); if (['done', 'failed', 'stopped', 'paused', 'asking'].includes(j.state)) { await quiet(); return j; } await new Promise((r) => { setTimeout(r, 20); }); } };
const until = async (what) => { while (!what()) await new Promise((r) => { setTimeout(r, 5); }); };
const jobs = () => comfy.log.map((j) => (Object.values(j).some((n) => n.inputs.num_frames) ? 'clip' : 'picture'));

let first;
test('three beginnings for one story: everything else is made once, and only the first line is different', async () => {
  const { id, job } = await startExperiment({ mode: 'cartoon', variable: 'hook', idea: 'A snail enters a race that is already over', many: 3 });
  first = id;
  const j = await over(job);
  assert.equal(j.state, 'done', j.error);
  const rows = all('SELECT * FROM versions WHERE experiment = ? ORDER BY letter', id);
  assert.deepEqual(rows.map((v) => v.letter), ['A', 'B', 'C']);
  const [a, b, c] = rows.map((v) => getProject(v.project));
  assert.deepEqual([a, b, c].map((p) => p.scenes.length), [2, 2, 2]);
  assert.equal(a.scenes[0].narration, LINES[0]);
  assert.equal(b.scenes[0].narration, OPENINGS[1], 'the only one that can be said in the longest clip there is');
  assert.ok(OPENINGS.includes(c.scenes[0].narration));
  // All three show the same clip, so it is long enough for the longest line, and the other one is as long as it was.
  const [need, clip] = [Math.max(...[a, b, c].map((p) => howMany(p.scenes[0].narration))) / howMany(LINES[0]), a.scenes[0].durationSec];
  const { seconds } = a.media[a.scenes[0].id].speech;
  assert.ok(need > 1.2 && clip >= seconds * need && clip > a.scenes[1].durationSec, JSON.stringify([need, clip, seconds, a.scenes[1].durationSec]));
  assert.deepEqual([b, c].map((p) => p.scenes[0].durationSec), [clip, clip]);
  assert.deepEqual([differences(a, b), differences(a, c), rows[1].change.differs], [['the first line'], ['the first line'], ['the first line']]);
  // One sheet or picture for each thing and two clips, for all three together.
  assert.equal(jobs().filter((k) => k === 'clip').length, 2);
  for (const p of [b, c]) assert.deepEqual(p.scenes.map((s) => p.media[s.id].clip), a.scenes.map((s) => a.media[s.id].clip));
  // Three finished videos, each looked at on its own.
  assert.equal(new Set(rows.map((v) => v.file)).size, 3);
  assert.equal(new Set(rows.map((v) => v.inspection)).size, 3);
  assert.ok(rows.every((v) => inspectionOf(v.inspection).experiment === id));
});

test('a person chooses before the app says what it thinks, and where they differ the app counts less the next time', () => {
  const hidden = describeExperiment(first);
  assert.deepEqual([hidden.state, hidden.told, hidden.picked, hidden.reasons, hidden.versions.every((v) => v.url && v.weak === null && v.percent === null)], ['done', false, null, null, true]);
  const { picked } = one('SELECT picked FROM experiments WHERE id = ?', first);
  const rows = all('SELECT * FROM versions WHERE experiment = ? ORDER BY letter', first);
  const liked = rows.find((v) => getProject(v.project).scenes[0].narration.includes('noon'));
  assert.equal(picked, liked.id, 'the words that Gemma would go on listening to');
  const other = rows.find((v) => v.id !== picked);
  const seen = chooseVersion(first, other.id, { words: 'This one is funnier.' });
  assert.deepEqual([seen.told, seen.minesLetter, seen.pickedLetter, seen.blind], [true, other.letter, liked.letter, 1]);
  assert.ok(seen.reasons.length && seen.votes.length);
  assert.ok(seen.versions.every((v) => v.band && Array.isArray(v.weak)));
  const { of, trust } = trustIn('words');
  assert.ok(of >= 1 && trust < 0.5, `it was wrong ${of} times, so ${trust}`);
  const lab = describeLab();
  assert.deepEqual([lab.agreement, lab.disagreements[0].yours, lab.disagreements[0].note], [{ of: 1, same: 0 }, other.label, 'This one is funnier.']);
  // Taken back, it is open again. Who has looked at the choice of the app no longer chooses blind.
  chooseVersion(first, null);
  assert.equal(describeLab().agreement.of, 0);
  assert.equal(chooseVersion(first, picked).blind, 1);
  assert.throws(() => chooseVersion(first, 'nobody'), { status: 404 });
  chooseVersion(first, null);
  change('UPDATE experiments SET blind = NULL WHERE id = ?', first);
  assert.equal(showChoice(first).told, true);
  assert.equal(chooseVersion(first, 'none').blind, 0);
});

test('a finished video of somebody is never touched, and its copy films only what the change needs', async () => {
  const a = one("SELECT project FROM versions WHERE experiment = ? AND letter = 'A'", first).project;
  const before = JSON.stringify(getProject(a));
  comfy.log.length = 0;
  const { id, job } = await startExperiment({ variable: 'camera', base: a, many: 3 });
  const j = await over(job);
  assert.equal(j.state, 'done', j.error);
  assert.equal(JSON.stringify(getProject(a)), before);
  const [x, y, z] = all('SELECT * FROM versions WHERE experiment = ? ORDER BY letter', id).map((v) => getProject(v.project));
  assert.deepEqual([y, z].map((p) => p.scenes[0].plan.camera), ['push in', 'follow']);
  assert.deepEqual([differences(x, y), differences(x, z)], [['the movement'], ['the movement']]);
  assert.deepEqual(jobs(), ['clip', 'clip'], 'no picture, and only the clips of version C: the edit comes closer by itself');
  assert.notEqual(filmKey(x), filmKey(y));
  assert.ok(listProjects().length > 3);
});

test('of a long finished video only the beginning is compared, unless its end is what is different', async () => {
  const whole = copyOf(getProject(one("SELECT project FROM versions WHERE experiment = ? AND letter = 'A'", first).project), { title: 'A whole video' });
  putRestBack(whole);
  const { id: base } = saveProject({ ...whole, from: null, exports: [{ film: true, file: 'video-1.mp4', durationSec: 31 }] });
  const takes = Object.fromEntries((await variablesFor({ project: getProject(base), many: 2 })).map((v) => [v.id, v.takes]));
  assert.deepEqual([takes.camera.part, takes.camera.seconds < 13, takes.ending.part, takes.ending.seconds], [true, true, false, 31]);
  comfy.log.length = 0;
  const { id, job } = await startExperiment({ variable: 'camera', base, many: 3 });
  const j = await over(job);
  assert.equal(j.state, 'done', j.error);
  const [x, y, z] = all('SELECT * FROM versions WHERE experiment = ? ORDER BY letter', id).map((v) => getProject(v.project));
  assert.deepEqual([x.scenes.length, y.scenes.length, z.scenes.length + z.later.length], [2, 2, LINES.length]);
  assert.deepEqual(jobs(), ['clip', 'clip'], 'only the clips of version C, and none for the rest of the video');
  assert.notEqual(y.later[0].plan.camera, x.later[0].plan.camera, 'the rest would go on in the same way');
  assert.equal(getProject(base).scenes.length, LINES.length, 'the video itself is whole');
});

test('every version has the same voice, also when the one of a plan may not be asked or falls out in the middle', async () => {
  const eleven = await fakeEleven(dir);
  await changeKey({ key: KEY });
  const { id: base } = copyOf(getProject(one("SELECT project FROM versions WHERE experiment = ? AND letter = 'A'", first).project), { title: 'Spoken by Jade', change: { options: { voice: voiceFor('cartoon') } } });
  await runFor(base, { kind: 'video' });
  const made = async (wants) => {
    const { id, job } = await startExperiment({ base, many: 2, ...wants });
    const { state, error } = await over(job);
    const rows = all('SELECT * FROM versions WHERE experiment = ? ORDER BY letter', id);
    return { state, error, errors: rows.map((v) => v.error), said: rows.map((v) => { const p = getProject(v.project); return p.scenes.map((s) => p.media[s.id].speech?.by ?? 'free').join(' '); }), told: all('SELECT text FROM events WHERE job = ?', job).map((n) => n.text).join(' ') };
  };
  const [JADE, FREE] = [['eleven eleven', 'eleven eleven'], ['free free', 'free free']];
  assert.equal(getProject(base).scenes.every((s) => getProject(base).media[s.id].speech.by === 'eleven'), true);
  // Nothing new has to be said for another cut, so she goes on speaking. Another first line would cost something.
  eleven.asked.length = 0;
  const [cut, line] = [await made({ variable: 'pace' }), await made({ variable: 'hook' })];
  assert.deepEqual([cut.state, cut.said, line.state, line.said, eleven.asked.length], ['done', JADE, 'done', FREE, 0], cut.error ?? line.error);
  assert.match(line.told, /Every version is spoken by a free voice, because the Autopilot only uses what is free/);
  // The page says before what she would take, and only where something new is said.
  const says = Object.fromEntries((await variablesFor({ project: getProject(base), many: 2 })).map((v) => [v.id, v.says]));
  assert.deepEqual([says.hook, says.pace, says.camera, says.voice.name], [{ name: 'Jade', credits: 100 }, null, null, 'Jade']);
  const paid = await made({ variable: 'hook', voice: true });
  assert.deepEqual([paid.state, paid.said, eleven.asked.length], ['done', JADE, 1], 'only the other first line is asked for');
  assert.ok(eleven.asked[0].text.length <= says.hook.credits, eleven.asked[0].text);
  // Her credits are used up in the middle of the next one.
  eleven.plan.refuse = 'quota_exceeded';
  const fell = await made({ variable: 'hook', voice: true });
  assert.deepEqual([fell.state, fell.said], ['done', FREE], fell.error);
  assert.match(fell.told, /Every version is spoken by a free voice now, because/);
  // Where the voice is what is compared, a version with another one than it says would be wrong.
  const other = await made({ variable: 'voice', voice: true });
  assert.equal(other.state, 'failed');
  assert.deepEqual(other.errors.map((e) => /Another voice had to step in/.test(e)), [false, true]);
  await changeKey({ key: '' });
  eleven.close();
});

test('one version that can not be made does not cost the others', async () => {
  const a = one("SELECT project FROM versions WHERE experiment = ? AND letter = 'A'", first).project;
  const { id, job } = await startExperiment({ variable: 'style', base: a, many: 3 });
  await until(() => /version B/.test(one('SELECT note FROM jobs WHERE id = ?', job).note ?? ''));
  comfy.failNext = 'out of memory';
  const j = await over(job);
  assert.equal(j.state, 'done', j.error);
  const x = describeExperiment(id);
  assert.equal(x.versions.filter((v) => v.error).length, 1);
  assert.equal(x.versions.filter((v) => v.url).length, 2);
  assert.deepEqual(new Set(x.versions.flatMap((v) => v.differs)), new Set(['the style']));
});

test('voices are tried in a good order: the one that speaks now first, and the older town narrator last, except in the town', () => {
  const [narrator, heart, bella] = ['Town narrator', 'Heart (free)', 'Bella (free)'].map((voice) => ({ name: voice, voice }));
  assert.deepEqual(voicesInOrder([narrator, heart, bella], bella, 'cartoon'), [bella, heart, narrator]);
  assert.deepEqual(voicesInOrder([narrator, heart, bella], narrator, 'town'), [narrator, heart, bella]);
  assert.deepEqual(voicesInOrder([narrator, heart], narrator, 'cartoon'), [narrator, heart], 'the one that speaks now is always version A');
  assert.deepEqual(voicesInOrder([narrator], undefined, 'cinematic'), [narrator]);
});

test('what can not be compared is said before anything begins', () => {
  const base = getProject(one("SELECT project FROM versions WHERE experiment = ? AND letter = 'A'", first).project);
  assert.equal(whyNotVary('style', base, { looks: ['cartoon', 'clay', 'anime'], acts: true }), null);
  assert.match(whyNotVary('style', base, { looks: [base.options.look], acts: true }), /nothing to compare/);
  // Between two pictures that are given nobody can choose the style or the camera any more.
  const more = { looks: ['cartoon', 'clay', 'anime'], acts: true };
  const given = { ...base, options: { ...base.options, kind: 'scenes' }, scenes: base.scenes.map(({ plan, ...s }) => ({ ...s, start: 'mine', end: 'mine', direct: {} })) };
  assert.match(whyNotVary('style', given, more), /no other style of them/);
  assert.match(whyNotVary('camera', given, more), /the camera has to go there/);
  assert.equal(whyNotVary('camera', { ...given, scenes: given.scenes.map((s) => ({ ...s, end: 'words' })) }, more), null);
  // The newer gaming film has no scenes that could be changed one by one.
  assert.ok(Object.keys(VARIABLES).every((id) => /in one piece/.test(whyNotVary(id, { ...base, meeting: { on: true } }, { acts: true }))));
});

test('every change is exactly one difference', async () => {
  const base = getProject(one("SELECT project FROM versions WHERE experiment = ? AND letter = 'A'", first).project);
  const more = { voices: [{ name: 'Samantha', voice: 'Samantha' }, { name: 'Thomas', voice: 'Thomas' }], looks: ['cartoon', 'clay', 'anime'], acts: true };
  for (const [id, v] of Object.entries(VARIABLES)) {
    // A guided scene is in movement.test.js, and what needs somebody's own files in animate.test.js and lab-eyes.test.js.
    if (v.writes || v.locked || v.guided || v.own || v.eyes || v.put) continue;
    const list = choicesFor(id, base, more);
    assert.ok(list.length >= 2 && list.every((c) => c.label), id);
    const [x, y] = list.map((c) => copyOf(base, { title: id, change: c.change }));
    assert.equal(differences(x, y).length, 1, `${id}: ${differences(x, y)}`);
  }
  const open = Object.fromEntries((await variablesFor({ mode: 'cartoon', project: base })).map((v) => [v.id, v.not]));
  assert.deepEqual([open.hook, open.camera, open.pace, open.style], [null, null, null, null]);
  assert.match(open.voice, /only one voice that may be used/, 'the stand-in has one English voice');
  assert.match(open.ending, /whole story/);
  assert.match(open.structure, /whole story/);
  assert.match(open.delivery, /ElevenLabs/);
  await assert.rejects(startExperiment({ variable: 'structure', mode: 'cartoon' }), { status: 409 });
  await assert.rejects(startExperiment({ variable: 'hook', mode: 'gaming' }), { status: 400 });
});

test('another ending for a finished video: only its last line is different, and a new video of a few seconds can not have one', async () => {
  const open = await variablesFor({ mode: 'cartoon' });
  assert.match(open.find((v) => v.id === 'ending').not, /Take one of your finished videos/);
  await assert.rejects(startExperiment({ variable: 'ending', mode: 'cartoon', idea: 'A snail' }), { status: 409 });
  // One that is whole. The rest of the story is not there any more.
  const whole = getProject(one("SELECT project FROM versions WHERE experiment = ? AND letter = 'A'", first).project);
  delete whole.later;
  saveProject(whole);
  tools.setAnswer(JSON.stringify({ ...JSON.parse(SNAIL), endings: [whole.scenes.at(-1).narration, `${whole.scenes.at(-2).narration} So he took the finish line home as a scarf.`, whole.scenes[0].narration, 'And the ribbon is still his.'] }));
  const from = comfy.log.length;
  const { id, job } = await startExperiment({ base: whole.id, variable: 'ending', many: 3 });
  const j = await over(job);
  tools.setAnswer(SNAIL);
  assert.equal(j.state, 'done', j.error);
  const made = all('SELECT * FROM versions WHERE experiment = ? ORDER BY letter', id).map((v) => getProject(v.project));
  assert.deepEqual(new Set(made.map((p) => p.scenes.at(-1).narration)), new Set([whole.scenes.at(-1).narration, 'So he took the finish line home as a scarf.', 'And the ribbon is still his.']));
  assert.equal(made[0].scenes.at(-1).narration, whole.scenes.at(-1).narration, 'version A is the video as it is');
  assert.deepEqual([differences(made[0], made[1]), differences(made[0], made[2])], [['the last line'], ['the last line']]);
  assert.deepEqual([comfy.log.length, new Set(made.map((p) => p.scenes[0].narration)).size], [from, 1], 'nothing is painted or filmed again');
  assert.equal(getProject(whole.id).scenes.at(-1).narration, whole.scenes.at(-1).narration, 'the video itself stays as it was');
});

test('what differs clearly gives a vote, small differences give none, and a draw is a draw', () => {
  const row = (parts, stops = []) => ({ report: { evidence: {}, score: { stops, parts: Object.entries(parts).map(([id, [points, of]]) => ({ id, most: 10, points, of, criteria: [{ id: 'a', name: 'A thing', points, of, sure: 0.9, why: `${points} of ${of}` }, { id: 'person', points: 5, of: 5, sure: 1, why: 'you' }] })) } } });
  const [one1, two] = [{ id: 'x', row: row({ look: [9, 10], sound: [5, 5], voice: [0, 0] }) }, { id: 'y', row: row({ look: [4, 10], sound: [4.8, 5], voice: [8, 10] }) }];
  const votes = votesOf(one1, two);
  assert.deepEqual(votes.map((v) => [v.aspect, v.chose]), [['look', 'x']], 'the voice was only looked at in one of them');
  const stops = votesOf(one1, { id: 'z', row: row({ look: [10, 10] }, [{ id: 'twice', name: 'Somebody is there twice' }]) });
  assert.deepEqual([stops[0].aspect, stops[0].chose, stops[0].weight], ['stops', 'x', 2]);
  const at = (v) => v.map((o) => ({ first: 'x', second: 'y', ...o }));
  const half = () => 0.5;
  const won = decide(['x', 'y'], at([{ aspect: 'look', chose: 'x', weight: 0.8, why: 'Sharper.' }, { aspect: 'sound', chose: 'y', weight: 0.2, why: 'Louder.' }]), half);
  assert.deepEqual([won.picked, won.reasons.map((r) => [r.text, r.for])], ['x', [['Sharper.', true], ['Louder.', false]]]);
  assert.equal(decide(['x', 'y'], at([{ aspect: 'look', chose: 'x', weight: 0.5, why: '' }, { aspect: 'sound', chose: 'y', weight: 0.5, why: '' }]), half).picked, null);
  assert.equal(decide(['x', 'y'], [], half).picked, null);
  // The same votes count less when they were wrong before.
  assert.equal(decide(['x', 'y'], at([{ aspect: 'look', chose: 'x', weight: 0.8, why: '' }]), () => 0.1).picked, null);
  // Every pair comes up once, and neither the first nor the last version always stands in front.
  let seed = 3;
  const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const seen = Array.from({ length: 200 }, () => pairsOf(['a', 'b', 'c'], chance));
  assert.ok(seen.every((p) => p.length === 3 && new Set(p.map((x) => [...x].sort().join())).size === 3));
  const front = seen.flat().filter((p) => p[0] === 'a').length;
  assert.ok(front > 150 && front < 250, `${front} of 400`);
});

test('the story of the first experiment passes every check, and each of its three first lines can begin it', async () => {
  const { FIRST, openingsFor } = await import('../src/lab/first.js');
  const { newProject } = await import('../src/autopilot/making.js');
  const { planVideo } = await import('../src/production/produce.js');
  const { readyPlan, readyWriter } = await import('../src/production/ready.js');
  const { checkScript, outOf, points, rankOpenings } = await import('../src/story/index.js');
  const { writerBrief } = await import('../src/modes.js');
  const { options, setup } = newProject({ mode: FIRST.mode, idea: FIRST.idea, options: { look: FIRST.look } });
  assert.equal(options.look, 'film3d');
  const plan = readyPlan(FIRST.idea, 8);
  const { scenes, found } = await planVideo({ idea: FIRST.idea, count: 8, options, brief: writerBrief(setup, options, []), shape: plan.shape }, { ask: readyWriter(plan) });
  assert.deepEqual([scenes.length, found], [8, []]);
  // Nothing that is remembered from an earlier scene gets into a picture where it is not, and no sentence is cut off.
  assert.ok(scenes.every((s) => s.plan.things.every((t) => t.where.length < 80)));
  assert.doesNotMatch(scenes.slice(3).map((s) => s.visual).join(' '), /queue/);
  const script = { mode: 'cartoon', lines: scenes.map((s) => s.narration), seconds: 30 };
  const check = checkScript(script);
  assert.deepEqual([check.stop, check.findings, points(check)], [false, [], outOf(check)]);
  const others = openingsFor({ idea: FIRST.idea, first: script.lines[0] });
  const ranked = rankOpenings(script, others);
  assert.deepEqual([ranked.length, ranked.map((o) => o.missing).flat()], [FIRST.many, []]);
  // Whichever of them it begins with, the other two are left to try. No other story has any.
  assert.deepEqual(openingsFor({ idea: FIRST.idea, first: others[1] }), [script.lines[0], others[0]]);
  assert.deepEqual([openingsFor({ idea: FIRST.idea, first: 'Another line.' }), openingsFor({ idea: 'A cat', first: script.lines[0] })], [null, null]);
});

test('by itself it tries out the weakest part of a video that nobody has tried anything with', async () => {
  assert.equal(await nextExperiment(), null, 'versions of an experiment are never tried out again');
  const project = copyOf(getProject(one("SELECT project FROM versions WHERE experiment = ? AND letter = 'A'", first).project), { title: 'By the Autopilot' });
  const { saveProject } = await import('../src/storage.js');
  saveProject({ ...project, from: 'autopilot' });
  const report = { findings: {}, score: { parts: [{ id: 'editing', points: 4, of: 10 }, { id: 'sound', points: 4, of: 5 }, { id: 'voice', points: 0, of: 0 }] } };
  add('inspections', { id: 'i1', at: new Date().toISOString(), project: project.id, file: 'x', mode: 'cartoon', title: 'x', by_rules: 1, seconds: 1, report, percent: null, band: 'open', critical: 0 });
  assert.deepEqual(await nextExperiment(), { base: project.id, variable: 'pace', many: 2 });
  // After the same thing twice in a row it is the turn of the next weak part.
  for (const n of [1, 2]) add('experiments', { id: `e${n}`, at: new Date(Date.now() + n * 1000).toISOString(), title: 'x', wants: {}, variable: 'pace', state: 'done' });
  assert.equal((await nextExperiment()).variable, 'sound');
  change("DELETE FROM experiments WHERE id IN ('e1', 'e2')");
});

test('only versions that nobody chose can be deleted, only by a press, and what was learned from them stays', async () => {
  const { deleteSpare, describeRoom } = await import('../src/autopilot/room.js');
  const rows = all('SELECT v.id, v.letter, v.project, x.picked FROM versions v JOIN experiments x ON x.id = v.experiment WHERE experiment = ? ORDER BY letter', first);
  const [{ picked }] = rows;
  // Nobody has chosen in the other two experiments, so nothing of them is in here.
  const waits = all('SELECT project FROM versions WHERE experiment <> ?', first).map((v) => v.project);
  const own = listProjects().filter((p) => p.from !== 'lab').map((p) => p.id);
  const before = await describeRoom();
  assert.deepEqual([before.spare.many, before.videos.many, before.lab.many], [3, own.length, listProjects().length - own.length], 'two versions, and the video that all three were copied from');
  assert.ok(before.spare.bytes > 0 && before.spare.bytes < before.lab.bytes);
  // One of them is the base of an experiment that still waits.
  const loser = rows.find((v) => v.id !== picked);
  const { job } = await startExperiment({ variable: 'camera', base: loser.project, many: 2 });
  assert.equal((await describeRoom()).spare.many, 2);
  await over(job);
  assert.equal((await describeRoom()).spare.many, 3);
  assert.equal((await deleteSpare()).spare.many, 0);
  assert.deepEqual(rows.map((v) => !!getProject(v.project)), rows.map((v) => v.id === picked));
  assert.ok([...waits, ...own].every((id) => getProject(id)));
  // The page still shows the experiment, with its numbers and without the two films.
  const x = describeExperiment(first);
  assert.deepEqual([x.state, x.versions.map((v) => !!v.url), x.versions.every((v) => v.inspection && v.band)], ['done', rows.map((v) => v.id === picked), true]);
  assert.ok(describeLab().experiments.length >= 4);
  // Whatever somebody has taken over is theirs, also when they chose another one.
  const mine = rows.find((v) => v.id === picked);
  keepVersion(first, mine.id);
  chooseVersion(first, picked);
  assert.equal((await describeRoom()).spare.many, 0);
  const { describeLearned, describeVideos } = await import('../src/autopilot/index.js');
  assert.ok(describeVideos().videos && describeLearned().team.length === 13);
});
