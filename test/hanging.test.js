// A program that hangs is ended, and a voice that fails does not leave a video without its words when nobody is there to notice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools, shotsAnswer } from './fake-ai.js';

const dir = sandbox();
process.env.NOSTALGIA_PILOT_MS = '20';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '10';
const tools = fakeTools(dir, shotsAnswer(2));
const comfy = await fakeComfy(dir);
test.after(() => comfy.close());
const { output } = await import('../src/film.js');
const { run } = await import('../src/video.js');
const { measure } = await import('../src/checks.js');
const { decode } = await import('../src/mix.js');
const store = await import('../src/storage.js');
const { generateStoryboard, sanitizeOptions } = await import('../src/storyboard.js');
const { currentSpeech } = await import('../src/media.js');
const { listRuns, runFor, startRun, stopRun } = await import('../src/runs.js');
const { findingsIn } = await import('../src/inspect/findings.js');
const { lookAtFile, plannedFor } = await import('../src/inspect/gather.js');

const until = async (what) => { const end = Date.now() + 240000; while (!what()) { assert.ok(Date.now() < end, `it stands still: ${JSON.stringify(listRuns())}`); await new Promise((r) => { setTimeout(r, 10); }); } };
const stuck = path.join(dir, 'stuck');
fs.writeFileSync(stuck, `#!/bin/sh\necho $$ > "${dir}/stuck.pid"\ntrap '' TERM\nprintf half\nwhile :; do sleep 0.05; done\n`, { mode: 0o755 });
const gone = () => { try { process.kill(Number(fs.readFileSync(path.join(dir, 'stuck.pid'), 'utf8')), 0); return false; } catch { return true; } };

test('a program that hangs is ended, also when it does not hear the friendly signal', async () => {
  for (const ask of [() => output(stuck, [], '', undefined, { timeoutMs: 400 }), () => run(stuck, [], { timeoutMs: 400 })]) {
    const began = Date.now();
    await assert.rejects(ask, /stuck was not done after 0 seconds, so it was ended\./);
    assert.ok(Date.now() - began < 20000);
    await until(gone);
  }
});
test('what a program said before it was ended is never taken for the whole', async () => {
  const usual = process.env.FFMPEG_PATH;
  const fast = globalThis.setTimeout;
  process.env.FFMPEG_PATH = stuck;
  globalThis.setTimeout = (work, ms, ...rest) => fast(work, ms > 60000 ? 300 : ms, ...rest); // nobody waits for minutes here
  try {
    await assert.rejects(() => decode(path.join(dir, 'some.wav')), /Reading a sound was not done after 5 minutes/);
    await assert.rejects(() => measure(path.join(dir, 'some.mp4')));
  } finally {
    globalThis.setTimeout = fast;
    if (usual === undefined) delete process.env.FFMPEG_PATH; else process.env.FFMPEG_PATH = usual;
  }
});

const story = () => store.saveProject({ id: store.newId(), title: 'Two scenes', idea: 'fort', options: sanitizeOptions({ movement: 'none', voice: 'Samantha' }), scenes: generateStoryboard('fort', 2).map((s, i) => ({ ...s, narration: `This is line ${i + 1}.` })) });
const made = async (project) => { startRun(project.id, { kind: 'video' }); await until(() => listRuns().find((r) => r.projectId === project.id)?.status !== 'running' && listRuns().find((r) => r.projectId === project.id)?.status !== 'queued'); return [store.getProject(project.id), listRuns().find((r) => r.projectId === project.id)]; };

test('whoever presses Stop while a film is joined has the program ended at once, and no half film stays behind', async () => {
  const usual = process.env.FFMPEG_PATH;
  const [slow, probe] = ['ffmpeg', 'ffprobe'].map((name) => path.join(dir, 'slow', name));
  fs.mkdirSync(path.dirname(slow));
  fs.writeFileSync(slow, `#!/bin/sh\nfor last; do :; done\ncase "$last" in */exports/video-*) printf half > "$last"; exec "${stuck}";; esac\nexec '${usual ?? 'ffmpeg'}' "$@"\n`, { mode: 0o755 });
  fs.writeFileSync(probe, `#!/bin/sh\nexec '${(usual ?? 'ffmpeg').replace(/ffmpeg$/, 'ffprobe')}' "$@"\n`, { mode: 0o755 });
  const project = story();
  const films = () => fs.readdirSync(path.join(store.projectDir(project.id), 'exports'));
  fs.rmSync(path.join(dir, 'stuck.pid'), { force: true });
  process.env.FFMPEG_PATH = slow;
  try {
    startRun(project.id, { kind: 'video' });
    await until(() => fs.existsSync(path.join(dir, 'stuck.pid')));
    assert.equal(films().length, 1);
    stopRun(project.id);
    await until(() => listRuns().find((r) => r.projectId === project.id)?.status === 'stopped');
    assert.ok(gone());
    assert.deepEqual([films(), store.getProject(project.id).exports ?? []], [[], []]);
  } finally {
    if (usual === undefined) delete process.env.FFMPEG_PATH; else process.env.FFMPEG_PATH = usual;
  }
  const [p, r] = await made(project);
  assert.equal(r.status, 'done', r.error);
  assert.deepEqual(films(), [p.exports[0].file]);
});

test('a voice that fails once is asked again', async () => {
  tools.hoarse(1);
  const [p, r] = await made(story());
  assert.equal(r.status, 'done', r.error);
  assert.ok(p.scenes.every((s) => currentSpeech(p, s)));
  assert.equal(p.exports[0].unspoken, undefined);
  assert.ok(!p.exports[0].warnings.some((w) => /voice did not work/.test(w)));
});
test('when it fails again, somebody who sits in front of it gets the video and reads what is missing', async () => {
  tools.hoarse(2);
  const [p, r] = await made(story());
  assert.equal(r.status, 'done', r.error);
  assert.ok(p.exports[0].warnings.some((w) => /voice did not work/.test(w)));
  assert.deepEqual(p.exports[0].unspoken, p.scenes.map((s) => s.id));
  const { mute } = findingsIn({ ...plannedFor(p, p.exports[0]), ...await lookAtFile(path.join(store.projectDir(p.id), 'exports', p.exports[0].file)) });
  assert.equal(mute.state, 'found');
  assert.deepEqual(mute.items.map(({ n, text }) => [n, text]), [[1, 'Nobody says the words of scene 1, because the voice did not work.'], [2, 'Nobody says the words of scene 2, because the voice did not work.']]);
});
test('words that somebody only wants to read are not missing in the sound', async () => {
  const project = story();
  store.saveProject({ ...project, options: { ...project.options, voice: '' } });
  const [p, r] = await made(project);
  assert.equal(r.status, 'done', r.error);
  assert.deepEqual([p.exports[0].voice, p.exports[0].unspoken, plannedFor(p, p.exports[0]).speaks, plannedFor(p, p.exports[0]).captions], [undefined, undefined, false, true]);
  const { mute, mix } = findingsIn({ ...plannedFor(p, p.exports[0]), ...await lookAtFile(path.join(store.projectDir(p.id), 'exports', p.exports[0].file)) });
  assert.deepEqual([mute.state, mix.state], ['fine', 'fine'], JSON.stringify([mute, mix]));
  // With a voice they are said, also when somebody takes the voice away afterwards.
  assert.equal(plannedFor(p, { ...p.exports[0], voice: { name: 'Jade' } }).speaks, true);
});
test('at night the step has failed instead, so it is tried again later, and only the voice is still missing', async () => {
  tools.hoarse(2);
  const project = story();
  await assert.rejects(() => runFor(project.id, { kind: 'video', auto: true }), /The voice did not work\. /);
  assert.equal(store.getProject(project.id).exports?.length ?? 0, 0);
  await runFor(project.id, { kind: 'video', auto: true });
  const p = store.getProject(project.id);
  assert.ok(p.scenes.every((s) => currentSpeech(p, s)));
  assert.equal(p.exports[0].unspoken, undefined);
});
