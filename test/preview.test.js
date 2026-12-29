// The quick preview of a video that is directed here: its painted pictures with the voice, the sounds and the words, before anything is
// filmed. The whole video then takes the same pictures and the same voice, so nothing is made twice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { fakeEleven, KEY } from './fake-eleven.js';

const dir = sandbox();
const tools = fakeTools(dir, 'no');
const comfy = await fakeComfy(dir);
const { asked, close } = await fakeEleven(dir);
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); close(); });
const call = async (method, url, body) => { const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: res.status, body: await res.json() }; };
async function finished(id) {
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) { assert.equal(run.status, 'done', run.error); return (await call('GET', `/api/projects/${id}`)).body; }
    await new Promise((r) => setTimeout(r, 40));
  }
}
const does = async (id, body) => { const { status, body: said } = await call('POST', `/api/projects/${id}/runs`, body); assert.equal(status, 202, said.error); return finished(id); };
const made = () => comfy.log.splice(0).map((g) => (Object.values(g).some((n) => /LTX2MLXGenerate|NostalgiaTake/.test(n.class_type)) ? 'clip' : 'picture'));
const spoken = () => asked.splice(0).length;
const pictures = (p) => p.scenes.map((s) => p.shots[s.id].picture);

const HOUSE = {
  title: 'The Haunted Ghost', who: ['Edgar = a tiny white ghost with round black eyes and a blue scarf'],
  plan: { Want: 'to sleep one night in a house without noises', Obstacle: 'something walks through the hall every night', Worse: 'the steps come closer', Turn: 'he sees that it is his own scarf that drags over the floor', Ending: 'Edgar moves out anyway' },
  places: [{ name: 'the hall', looks: 'a long dark hall with a red carpet, old paintings and one candle' }],
  shots: [
    ['Edgar was sure that his house was haunted.', 'quiet, like a secret'],
    ['Every night, something walked through the hall.', 'worried'],
    ['So tonight he follows it with a candle.', 'whispering'],
    ['It was his own scarf, and he moves out anyway.', 'deadpan'],
  ].map(([line, how], n) => ({ line, picture: `Edgar floats in the hall, view ${n}.`, motion: `Edgar turns his head, ${n}.`, scene: { who: ['Edgar'], things: [], size: ['wide', 'close', 'medium', 'wide'][n], end: `Edgar looks at door number ${n}` }, say: how })),
};

let p;
test('a planned video begins with its painted pictures, and nothing is filmed for it', async () => {
  await call('PUT', '/api/voices', { key: KEY });
  tools.setAnswer(JSON.stringify(HOUSE));
  const { id } = (await call('POST', '/api/projects', { idea: 'A ghost is afraid of his own house', mode: 'cartoon', setup: { seconds: 15 }, then: 'preview' })).body;
  p = await finished(id);
  assert.ok(!made().includes('clip'), 'no clip was asked for');
  const [film] = p.exports;
  assert.equal(p.exports.length, 1);
  assert.deepEqual([film.preview, film.film, film.key], [true, true, p.previewKey]);
  assert.notEqual(film.key, p.filmKey, 'the finished video would be another one');
  assert.match(film.file, /^preview-/);
  assert.deepEqual([film.width, film.height, film.starts.length], [1080, 1920, 4]);
  assert.ok(film.voice.credits > 0, 'the real voice speaks in it');
  assert.ok(!film.seen.problems.some((x) => x.what === 'frozen'), 'a painted picture stands still, and that is no mistake');
  assert.ok(p.scenes.every((s) => p.shots[s.id].picture && !p.shots[s.id].ready), 'every scene has its picture, and none is filmed');
});

test('a wish for one scene paints only that one again, and then there is a new preview', async () => {
  const before = pictures(p);
  const old = p.exports[0];
  tools.setAnswer(JSON.stringify({ picture: 'Edgar floats in the hall and holds a candle, view 2.' }));
  spoken();
  p = await does(p.id, { kind: 'picture', sceneId: p.scenes[2].id, instruction: 'He should hold a candle', then: 'preview' });
  assert.deepEqual(made(), ['picture']);
  assert.equal(spoken(), 0, 'nobody has to say anything again');
  const now = pictures(p);
  assert.deepEqual(now.map((x, i) => x === before[i]), [true, true, false, true]);
  assert.deepEqual(p.exports.map((x) => x.preview), [true], 'the newest preview is enough');
  assert.notEqual(p.exports[0].file, old.file);
  assert.equal(fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'exports', old.file)), false);
  assert.equal(p.exports[0].key, p.previewKey);
});

test('Gemma can look at the painted pictures, before the long work of filming', async () => {
  const edgar = { who: 'ghost', looks: 'white, blue scarf', size: 'large', where: 'middle' };
  assert.equal(p.review.eyes.left, 4);
  assert.ok(!p.review.scenes.some((s) => s.can.includes('move')), 'nothing moves yet, so nothing can move wrong');
  assert.ok(!p.review.scenes.some((s) => s.close.some((x) => /^At the end/.test(x))), 'a picture shows only how a scene begins');
  const states = p.review.scenes.map((s) => s.state);
  tools.setEyes([{ living: [edgar], things: [] }, { living: [edgar, edgar], things: [] }, { living: [edgar], things: [] }, { living: [edgar], things: [] }]);
  p = await does(p.id, { kind: 'look' });
  assert.equal(tools.looked()[0].looks.length, 4, 'one look at every picture');
  assert.deepEqual(p.review.scenes.map((s) => s.hints.map((h) => h.id)), [[], ['twice'], [], []]);
  assert.equal(p.review.eyes.left, 0);
  assert.deepEqual(p.review.scenes.map((s) => s.state), states, 'a hint decides nothing');
});

test('the whole video films the pictures of the preview, with the voice that is there already', async () => {
  const before = pictures(p);
  const { starts, durationSec } = p.exports[0];
  p = await does(p.id, { kind: 'video' });
  assert.deepEqual(made(), ['clip', 'clip', 'clip', 'clip']);
  assert.equal(spoken(), 0);
  assert.deepEqual(pictures(p), before);
  assert.deepEqual(p.exports.map((x) => x.preview), [false, true]);
  assert.deepEqual([p.exports[0].key, p.exports[1].key], [p.filmKey, p.previewKey], 'both are up to date');
  assert.ok(Math.abs(p.exports[0].durationSec - durationSec) < 0.3, 'as long as the preview');
  p.exports[0].starts.forEach((s, i) => assert.ok(Math.abs(s.at - starts[i].at) < 0.2, `scene ${i + 1} begins when it did`));
  assert.equal(p.review.eyes.left, 4, 'nobody has seen the clips yet');
  assert.ok(p.review.scenes.every((s) => s.can.includes('move')));
  assert.ok(p.review.scenes.every((s, i) => s.close.includes(`At the end: Edgar looks at door number ${i}.`)));
});

test('a video that nobody directs here has no preview, so it is made at once', async () => {
  const { hasPreview } = await import('../src/modes.js');
  assert.equal(hasPreview({ options: { kind: 'nostalgia', look: 'real' }, setup: { base: 'gaming' } }), false);
  assert.equal(hasPreview({ options: { kind: 'story', look: 'clay' } }), false);
  assert.equal(hasPreview({ options: { kind: 'memory', look: 'clay' }, setup: { base: 'cartoon' } }), true);
  assert.equal(hasPreview({ options: { kind: 'story', look: 'town' } }), true);
});
