// The record of what worked: everything that is made and said is written down on this Mac, can be searched, and is counted to suggest
// better settings. It counts, it never trains anything, and it never says that something works before there is enough to count.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';

const dir = sandbox();
const data = path.join(dir, 'data');
const { saveProject, deleteProject, projectDir } = await import('../src/storage.js');
const record = await import('../src/record.js');
const { sanitizeOptions } = await import('../src/storyboard.js');

const plan = (o = {}) => ({ size: 'medium', camera: 'still', who: ['Otto'], place: 'the hill', things: [], action: 'Otto lifts his head.', ...o });
let n = 0;
const project = (mode, plans, more = {}) => saveProject({ id: `video-${(n += 1)}`, title: `Video ${n}`, mode, setup: { base: mode }, options: sanitizeOptions({ kind: 'memory', look: 'cartoon' }), scenes: plans.map((p, i) => ({ id: `v${n}s${i}`, narration: `Line ${i}`, visual: 'x', motion: 'y', durationSec: 4, plan: p })), exports: [], createdAt: new Date().toISOString(), ...more });
// One scene that was made and judged.
let made = 0;
const judge = (p, i, verdict, said = {}) => {
  made += 1;
  const files = { picture: `picture-${made}.png`, clip: `clip-${made}.mp4` };
  record.made(p, { kind: 'picture', file: files.picture, sceneId: p.scenes[i].id, prompt: 'Otto on a hill', seed: 1000 + made, model: 'FLUX.2-klein-4B-Q8', width: 672, height: 1248, steps: 4, from: ['otto.png'], seconds: 31.4 });
  record.made(p, { kind: 'clip', file: files.clip, sceneId: p.scenes[i].id, prompt: 'He moves', seed: 2000 + made, model: 'LTX-2.3 distilled, 8-bit', width: 448, height: 832, quality: 'full', seconds: 80 });
  record.said(p, p.scenes[i].id, { verdict, files, ...said });
};

test('videos from before the record are written down once', () => {
  const old = project('cartoon', [plan()], { exports: [{ film: true, file: 'video-1.mp4', durationSec: 30, createdAt: '2026-12-27T10:00:00Z' }], verdict: { liked: false, why: 'there is no plot', at: '2026-12-27T11:00:00Z' } });
  fs.writeFileSync(path.join(projectDir(old.id), 'recipes.jsonl'), `${JSON.stringify({ file: 'picture-old.png', kind: 'picture', sceneId: old.scenes[0].id, prompt: 'An orange cat on a teal bicycle', seed: 42, model: 'FLUX.2-klein-4B-Q8', width: 672, height: 1248, steps: 4, from: [], madeAt: '2026-12-27T09:00:00Z', measured: { seconds: 30 } })}\nhalf a li`);
  const { count, found } = record.search({ words: 'teal bicycle' });
  assert.equal(count, 1);
  assert.deepEqual([found[0].seed, found[0].kind, found[0].took, found[0].verdict, found[0].project], [42, 'picture', 30, 'open', old.id]);
  assert.deepEqual(record.search({ words: 'no plot' }).found.map((e) => [e.kind, e.verdict]), [['video', 'wrong']]);
  const lines = fs.readFileSync(path.join(data, 'record.jsonl'), 'utf8').trim().split('\n').length;
  record.search();
  assert.equal(fs.readFileSync(path.join(data, 'record.jsonl'), 'utf8').trim().split('\n').length, lines, 'and only once');
});

test('what was made, what was said and what was changed can be found again, also when the video is gone', () => {
  const p = project('pov', [plan()]);
  judge(p, 0, 'wrong', { mistakes: ['twice', 'frame'], choices: { frame: 'closer' }, note: 'his hat is red', cause: { step: 'picture', why: 'It is wrong from the first moment on.' } });
  record.corrected(p, p.scenes[0].id, { files: { picture: `picture-${made}.png` }, field: 'visual', was: 'a red hat', is: 'a blue hat' });
  judge(p, 0, 'kept');
  record.made(p, { kind: 'script', by: 'claude', prompt: 'A snail wants to win', dollars: 0.04 });
  record.made(p, { kind: 'voice', by: 'Jade', prompt: 'Line 0', credits: 210 });
  const [wrong] = record.search({ words: 'red hat', kind: 'picture' }).found;
  assert.deepEqual(wrong.reasons, ['Twice or missing', 'Too close or too far: come closer']);
  assert.deepEqual([wrong.verdict, wrong.note, wrong.changes[0].is, wrong.settings.steps, wrong.copied], ['wrong', 'his hat is red', 'a blue hat', 4, 1]);
  assert.equal(record.search({ words: 'TWICE hat', mode: 'pov' }).count, 2, 'its picture and its clip');
  assert.equal(record.search({ verdict: 'changed' }).count, 1);
  assert.equal(record.search({ mode: 'pov', verdict: 'kept' }).count, 2);
  assert.equal(record.search({ words: 'purple elephant' }).count, 0);
  assert.equal(record.search({ words: String(wrong.seed) }).count, 1, 'by its seed');
  const totals = record.totals();
  assert.deepEqual([totals.kept, totals.wrong, totals.credits, totals.dollars, totals.all > totals.made], [2, 2, 210, 0.04, true]);
  deleteProject(p.id);
  const [still] = record.search({ words: 'red hat', kind: 'picture' }).found;
  assert.deepEqual([still.prompt, still.project], ['Otto on a hill', null]);
});

test('it only says that something goes wrong when it was counted often enough', () => {
  const bike = plan({ action: 'Otto rides a bicycle down the hill.' });
  const p = project('cinematic', [bike, plan(), bike, plan(), bike, plan(), bike, plan()]);
  for (const i of [0, 2]) judge(p, i, 'wrong', { mistakes: ['move'] });
  for (const i of [1, 3, 5]) judge(p, i, 'kept');
  assert.deepEqual(record.noticed('cinematic'), [], 'twice is not enough');
  judge(p, 4, 'wrong', { mistakes: ['twice'] });
  judge(p, 6, 'kept');
  const [first] = record.noticed('cinematic');
  assert.equal(first.text, 'Scenes with "rides" and "bicycle" came out wrong 3 of 4 times. All others did 0 of 3 times.', 'what is always there together is named together');
  assert.match(record.toldTo('scenes', 'cinematic').join(' '), /plan around them unless the line needs them: .*"bicycle" \(wrong 3 of 4 times\)/);
  assert.deepEqual(record.noticed('cartoon'), [], 'each kind of video has its own');
  // What only the voice or the editing got wrong says nothing about the picture.
  const other = project('custom', [bike, plan(), bike, plan(), bike, plan(), bike, plan()]);
  for (const i of [0, 2, 4, 6]) judge(other, i, 'wrong', { mistakes: ['voice'], choices: { voice: 'livelier' } });
  for (const i of [1, 3, 5]) judge(other, i, 'kept');
  assert.deepEqual(record.noticed('custom').map((l) => l.id), ['wish livelier']);
  assert.deepEqual(record.toldTo('story', 'custom'), ['The narrator sounds lively and excited more often than calm.']);
  assert.deepEqual(record.toldTo('scenes', 'custom'), []);
  // Somebody can switch it off.
  record.switchNoticed('cinematic', first.id, false);
  assert.equal(record.noticed('cinematic')[0].on, false);
  assert.doesNotMatch(record.toldTo('scenes', 'cinematic').join(' '), /bicycle/);
  record.switchNoticed('cinematic', first.id, true);
  assert.match(record.toldTo('scenes', 'cinematic').join(' '), /bicycle/);
});

test('a setting that works better is named, and the app never changes it by itself', () => {
  const p = project('scenes', [plan()]);
  for (let i = 0; i < 12; i += 1) {
    const [file, sharp] = [`size-${i}.mp4`, i % 2];
    record.made(p, { kind: 'clip', file, sceneId: p.scenes[0].id, prompt: 'x', seed: i, model: 'LTX', width: sharp ? 576 : 448, height: sharp ? 1024 : 832, seconds: 60 });
    record.said(p, p.scenes[0].id, { verdict: sharp || i === 0 ? 'kept' : 'wrong', files: { clip: file }, ...(!sharp && { mistakes: ['look'] }) });
  }
  const [line] = record.noticed('scenes').filter((l) => l.for === 'you');
  assert.equal(line.text, 'Clips of 576x1024 came out right 6 of 6 times. Clips of 448x832 did 1 of 6 times.');
  assert.match(line.does, /^Nothing changes by itself\./);
});

test('nothing here claims to train a model', () => {
  const page = fs.readFileSync(new URL('../public/record-page.js', import.meta.url), 'utf8');
  assert.match(page, /The AI models themselves stay as they are/);
  assert.doesNotMatch(page, /\btrain(s|ed|ing)?\b/i);
});

test('the storyboard and the story hear about it', async () => {
  const { boardPrompt } = await import('../src/production/planner.js');
  const job = { story: { who: null, others: [], lines: [{ text: 'A line' }] }, brief: { what: 'stories', seconds: 4, wishes: [] }, firstPerson: false, style: 'clay' };
  const careful = record.toldTo('scenes', 'cinematic');
  assert.ok(boardPrompt({ ...job, careful }).system.includes(`- ${careful[0]}\n`));
  assert.equal(boardPrompt(job).system, boardPrompt({ ...job, careful: [] }).system);
});
