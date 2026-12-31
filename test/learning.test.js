// What somebody says about videos, and what follows from it: the points of the app next to theirs, mistakes that come back, what helped
// against them, which kind of video is next, and the report of a day. Everything is counted from the same database, and no AI model is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sandbox } from './helpers.js';

sandbox();
const store = await import('../src/storage.js');
const db = await import('../src/autopilot/db.js');
const { agreement, heardVerdict, howFar, opinionOf, saidAbout, tell } = await import('../src/autopilot/feedback.js');
const { advice, between, finished, helped, history, knownIdeas, nextMode, recall, recurring, report, wishesFor, won } = await import('../src/autopilot/learning.js');
const { lessons } = await import('../src/learn.js');
const { sanitizeOptions } = await import('../src/storyboard.js');

let n = 0;
// A finished video, with the points that the app gave and what it found.
function video({ title = `Video ${n += 1}`, idea = title, mode = 'cartoon', percent = null, found = [], fine = [], from, at = new Date(Date.now() - 1e6 + n * 1000).toISOString() }) {
  const id = store.newId();
  const file = `film-${id.slice(0, 6)}.mp4`;
  store.saveProject({ id, title, idea, mode, options: sanitizeOptions({ kind: 'memory' }), scenes: [{ id: 's1', narration: `${title} begins.` }], exports: [{ file, url: `/files/${id}/exports/${file}`, film: true, preview: false, createdAt: at, durationSec: 8 }], createdAt: at, ...(from && { from }) });
  if (percent !== null) {
    const findings = Object.fromEntries([...found.map((f) => [f, { id: f, state: 'found', items: [{ text: 'It is wrong.', scene: 's1', n: 1 }] }]), ...fine.map((f) => [f, { id: f, state: 'fine', items: [] }]), ['hands', { id: 'hands', state: 'open', items: [] }]]);
    db.add('inspections', { id: store.newId(), at, project: id, file, mode, title, by_rules: 7, seconds: 1, report: { findings }, earned: percent, possible: 100, percent, band: 'top', critical: found.includes('twice') ? 1 : 0 });
  }
  return { id, file, get: () => store.getProject(id) };
}

test('a thumb, a number, words and a press for each part are kept for one finished video, and can be taken back', () => {
  const v = video({ percent: 82 });
  assert.deepEqual(saidAbout(v.id, v.file), { liked: null, rating: null, words: '', parts: {}, heard: [] });
  tell(v.get(), { file: v.file, liked: true, rating: 7, words: '  The snail   is great. ', parts: { hook: true, voice: false } });
  assert.deepEqual(saidAbout(v.id, v.file), { liked: true, rating: 7, words: 'The snail is great.', parts: { hook: true, voice: false }, heard: [] });
  assert.deepEqual(opinionOf(v.id, v.file), { hook: 1, voice: 0 });
  // The next story learns from it, and so does the page of the video.
  assert.deepEqual([v.get().verdict.liked, v.get().verdict.why], [true, 'The snail is great.']);
  tell(v.get(), { file: v.file, liked: null, parts: { voice: null } });
  assert.deepEqual([saidAbout(v.id, v.file).liked, saidAbout(v.id, v.file).rating, saidAbout(v.id, v.file).parts, v.get().verdict], [null, 7, { hook: true }, undefined]);
  for (const wrong of [{ rating: 11 }, { rating: 0 }, { rating: 'ten' }, { parts: { nose: true } }, { parts: { hook: 'yes' } }]) assert.throws(() => tell(v.get(), { file: v.file, ...wrong }), { status: 400 });
  assert.throws(() => tell(v.get(), { file: 'other.mp4', liked: true }), { status: 404 });
  // The button on the page of the video says the same thing.
  heardVerdict(v.get(), { liked: false, why: 'Too slow.' });
  assert.deepEqual([saidAbout(v.id, v.file).liked, saidAbout(v.id, v.file).words, saidAbout(v.id, v.file).rating], [false, 'Too slow.', 7]);
  heardVerdict(v.get(), { liked: null });
  assert.equal(saidAbout(v.id, v.file).liked, null);
  assert.ok(lessons({ id: 'x', mode: 'cartoon', options: {} }).length === 0);
});

test('the points of the app are laid next to the numbers of a person, and three of a kind are needed to say anything', () => {
  db.change('DELETE FROM feedback');
  const rate = (mode, percent, rating) => { const v = video({ mode, percent }); tell(v.get(), { file: v.file, rating, liked: rating > 5 }); };
  rate('pov', 90, 5); rate('pov', 80, 4);
  assert.deepEqual([howFar('pov').enough, howFar('pov').ratings], [false, 2]);
  rate('pov', 85, 5);
  const far = howFar('pov');
  assert.deepEqual([far.enough, far.ratings, far.of], [true, 3, 'pov']);
  assert.ok(far.off < -10 && far.off > -40, `usually lower than the app: ${far.off}`);
  // For a kind without its own numbers, all kinds count together, and it says so.
  assert.deepEqual([howFar('town').of, howFar('town').ratings], [null, 3]);
  rate('town', 95, 9);
  assert.deepEqual(agreement(80), { of: 4, same: 1 });
});

test('the more often something was seen, the closer the two numbers are', () => {
  const [few, more] = [between(2, 3), between(200, 300)];
  assert.ok(few.low < 0.3 && few.high > 0.85 && more.low > 0.6 && more.high < 0.72);
  assert.deepEqual(between(0, 0), { low: 0, high: 1 });
});

test('videos like a new idea are found, those that were liked and those that were not', () => {
  const [good, bad] = [video({ title: 'The snail race', idea: 'A snail wants to win a race' }), video({ title: 'The snail at sea', idea: 'A snail goes to sea in a cup' })];
  tell(good.get(), { file: good.file, liked: true, rating: 9 });
  tell(bad.get(), { file: bad.file, liked: false, words: 'No plot.' });
  const lab = video({ title: 'The snail race, version B', idea: 'A snail wants to win a race', from: 'lab' });
  tell(lab.get(), { file: lab.file, liked: true });
  const { liked, failed } = recall({ mode: 'cartoon', idea: 'A snail enters a race with a hare' });
  assert.deepEqual([liked[0].title, failed[0].title, failed[0].words], ['The snail race', 'The snail at sea', 'No plot.']);
  assert.ok(liked[0].close > 0 && !liked.some((v) => v.project === lab.id), 'versions of an experiment are one story');
  assert.ok(knownIdeas('cartoon').includes('A snail goes to sea in a cup'));
  assert.ok(finished({ mode: 'cartoon' }).every((v) => v.mode === 'cartoon'));
});

test('mistakes that come back are counted from the first look at each video, and the writer is told about them', () => {
  db.change('DELETE FROM inspections'); db.change('DELETE FROM feedback');
  const all = [video({ mode: 'cinematic', percent: 60, found: ['twice', 'hook'] }), video({ mode: 'cinematic', percent: 70, found: ['twice', 'hook'], fine: ['gone'] }), video({ mode: 'cinematic', percent: 90, found: ['hook'], fine: ['twice'] })];
  // The same video looked at again after a repair does not count as another one.
  db.add('inspections', { id: store.newId(), at: new Date().toISOString(), project: all[0].id, file: 'x', mode: 'cinematic', title: 'again', by_rules: 7, seconds: 1, report: { findings: { twice: { id: 'twice', state: 'fine', items: [] } } }, percent: 80, band: 'small', critical: 0 });
  const { of, faults } = recurring({ mode: 'cinematic' });
  assert.equal(of, 3);
  assert.deepEqual(faults.map((f) => [f.id, f.n, f.of]), [['hook', 3, 3], ['twice', 2, 3]]);
  const { wishes, because } = wishesFor('cinematic');
  assert.deepEqual([wishes.length, because], [1, ['"A weak first moment" was found in 3 of 3 videos of this kind.']]);
  assert.equal(recurring({ mode: 'town' }).of, 0);
  // What a person said counts first.
  for (const v of all.slice(0, 2)) tell(v.get(), { file: v.file, parts: { story: false } });
  assert.match(wishesFor('cinematic').because[0], /You said that the story was weak in 2 of 2 videos/);
  const row = (step, outcome) => db.add('repairs', { id: store.newId(), at: new Date().toISOString(), project: all[0].id, scene: 's1', n: 1, mode: 'cinematic', what: 'x', step, try: 1, outcome, before: { faults: [{ id: 'hook' }] } });
  row('picture', 'fixed'); row('picture', 'better'); row('clip', 'same'); row('clip', 'worse'); row(null, 'left');
  assert.deepEqual(helped({ mode: 'cinematic' }).map((h) => [h.id, h.step, h.n, h.of]), [['hook', 'picture', 2, 2], ['hook', 'clip', 0, 2]]);
  const [first] = advice('cinematic');
  assert.match(`${first.text} ${first.because}`, /comes back.*Found in 3 of 3.*painting the picture again: 2 of 2 times/);
});

test('which kind of video is next follows from what somebody liked, and every kind still gets its turn', () => {
  db.change('DELETE FROM feedback');
  assert.equal(nextMode(['cartoon']).mode, 'cartoon');
  // Nothing is known: the one that waits longest. There is no custom video at all yet.
  assert.equal(nextMode(['cinematic', 'custom']).mode, 'custom');
  const like = (mode, liked) => { const v = video({ mode }); tell(v.get(), { file: v.file, liked }); };
  for (let i = 0; i < 4; i += 1) { like('cinematic', false); like('cartoon', true); }
  const often = { cartoon: 0, cinematic: 0 };
  let seed = 7;
  const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 400; i += 1) often[nextMode(['cartoon', 'cinematic'], chance).mode] += 1;
  assert.ok(often.cartoon > 320 && often.cinematic > 20, JSON.stringify(often));
  assert.match(nextMode(['cartoon'], () => 0.5).why, /liked/);
});

test('what won in experiments counts, and the word of a person counts double', () => {
  const experiment = (picked, mine) => {
    const id = store.newId();
    const [a, b] = [`${id}a`, `${id}b`];
    db.add('experiments', { id, at: new Date().toISOString(), title: 'Pace', wants: { mode: 'cartoon' }, variable: 'pace', state: 'done', picked: picked === 'a' ? a : b, mine: mine && (mine === 'a' ? a : b) });
    db.add('versions', { id: a, experiment: id, letter: 'A', label: 'Calm', change: { options: { pace: 'calm' } } });
    db.add('versions', { id: b, experiment: id, letter: 'B', label: 'Quick', change: { options: { pace: 'quick' } } });
  };
  experiment('a', 'b'); experiment('b', 'b'); experiment('a', null);
  const [first, second] = won({ mode: 'cartoon' });
  assert.deepEqual([first.label, first.n, first.of, first.yours], ['Quick', 2, 2.5, 2]);
  assert.deepEqual([second.label, second.n, second.of], ['Calm', 0.5, 2.5]);
  assert.deepEqual(advice('cartoon').find((a) => a.id.startsWith('won-')).change, { pace: 'quick' });
});

test('the report of a day says in plain sentences what happened', () => {
  db.add('jobs', { id: 'j1', kind: 'video', title: 'The snail race', state: 'done', origin: 'pilot', place: 1, wants: {}, made: new Date().toISOString(), ended: new Date().toISOString(), result: { stuck: [2] } });
  db.add('jobs', { id: 'j2', kind: 'video', title: 'The moth', state: 'failed', origin: 'pilot', place: 2, wants: {}, made: new Date().toISOString(), ended: new Date().toISOString(), error: 'Nothing came back.' });
  db.used({ job: 'j1', step: 'video/film', seconds: 3 * 3600, memory: 18 * 2 ** 30 });
  const { lines, numbers } = report();
  const text = lines.join(' ');
  assert.match(text, /1 video was finished: "The snail race"/);
  assert.match(text, /scene 2 of "The snail race"/);
  assert.match(text, /1 job did not work: "The moth" \(Nothing came back\.\)/);
  assert.match(text, /3 experiments were finished\. 1 time you chose another version than the app/);
  assert.match(text, /The Mac worked 3 hours on it, and used at most 18 GB/);
  assert.match(text, /It cost nothing\./);
  assert.deepEqual([numbers.finished, numbers.failed, numbers.better], [1, 1, 2]);
  assert.deepEqual(report(new Date('2020-01-01')).lines, ['No video was finished.', 'It cost nothing.']);
  // A film that is made scene by scene: what counts there is each scene with a yes, once, also when it was made twice, and that the film was joined.
  const [on, film] = [new Date(2021, 5, 1, 12), video({})];
  const ended = (id, kind, title, result, project = film.id) => db.add('jobs', { id, kind, title, state: 'done', origin: 'person', place: 9, wants: {}, made: on.toISOString(), ended: on.toISOString(), project, result });
  for (const [n, scene] of [[1, 'a'], [2, 'b'], [1, 'a']].entries()) ended(`s${n}`, 'scene', `Scene ${scene[0]} of Any name`, { scene: scene[1], n: scene[0] });
  assert.deepEqual(report(on).lines, [`You said yes to 2 scenes of "${film.get().title}".`, 'It cost nothing.']);
  for (const id of ['w1', 'w2']) ended(id, 'joined', film.get().title, { file: 'video.mp4' });
  assert.deepEqual(report(on).lines, [`1 video was finished: "${film.get().title}".`, `You said yes to 2 scenes of "${film.get().title}".`, 'It cost nothing.']);
  assert.ok(history(7).length >= 3 && history(8).length === 0, 'points by other rules are never laid next to these');
});

test('what happened is one text for the chat with Claude, without a key and without the name of a folder', async () => {
  const { letter, versionIn, withoutPrivate } = await import('../src/autopilot/letter.js');
  db.note('Filming stopped.', { level: 'bad', more: { file: path.join(os.homedir(), 'NostalgiaLocal/app') } });
  const text = await letter();
  assert.match(text, /^Nostalgia Studio, what happened on this Mac\. /);
  assert.match(text, /NEW VIDEO "The moth", .+, failed, .+\n {2}It stopped: Nothing came back\./);
  assert.match(text, /At most 18\.0 GB of memory/);
  assert.match(text, /WHAT WENT WRONG, the newest first\n.+ !! Filming stopped\. \{"file":"~\/NostalgiaLocal\/app"\}/);
  // The end of what the models wrote down. Of what counts up while it works only the end stays, with its time.
  const log = [`loading ${os.homedir()}/models/ltx.gguf`, 'Denoising:  25%|##  | 1/4 [00:14<00:43]', 'Denoising: 100%|####| 4/4 [00:58<00:00]', 'RuntimeError: not enough memory', ''];
  fs.writeFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'comfyui.log'), log.join('\r\n'));
  const [, models] = (await letter()).split('THE LOG OF THE PICTURE AND VIDEO MODELS, its end\n');
  assert.deepEqual(models.split('\n').slice(0, 3), ['  loading ~/models/ltx.gguf', '  Denoising: 100%|####| 4/4 [00:58<00:00]', '  RuntimeError: not enough memory']);
  assert.equal(withoutPrivate('/Users/somebody/Movies: xi-abcdefgh12345678, sk_0123456789ab and 54eff39', '/Users/somebody'), '~/Movies: (a key), (a key) and 54eff39');
  // GitHub writes the version into its file when the app is downloaded. In a folder of git only the pattern stands there.
  assert.deepEqual([versionIn('54eff39 2026-12-29\n'), versionIn('$Format:%h %cs$\n')], ['54eff39 of 2026-12-29', 'not known']);
});

test('without the database nothing is known, and nothing breaks', async () => {
  db.close();
  process.env.NOSTALGIA_DATA_DIR = path.join(process.env.NOSTALGIA_DATA_DIR, 'other');
  fs.mkdirSync(process.env.NOSTALGIA_DATA_DIR, { recursive: true });
  assert.deepEqual([recurring().of, helped(), won(), wishesFor('cartoon').wishes, howFar('cartoon').ratings, agreement().of], [0, [], [], [], 0, 0]);
  assert.deepEqual(report().lines, ['Nothing happened yet.']);
  assert.equal(nextMode(['pov', 'cartoon']).mode, 'pov');
  heardVerdict({ id: 'x', exports: [] }, { liked: true });
  assert.match(await (await import('../src/autopilot/letter.js')).letter(), /Nothing was painted or filmed here yet\.$/);
  assert.equal(db.isThere(), false, 'looking does not make a database');
});
