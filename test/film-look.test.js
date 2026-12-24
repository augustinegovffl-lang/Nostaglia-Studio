// The film look through the whole app: story, narrator, quick preview, changes and the full video. A stand-in for the page sends plain pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeTools } from './fake-ai.js';

const LINES = [
  'In this town, geese carry money.',
  'So nobody runs.',
  'My dad opened the door.',
  'A goose walked in.',
  'I said, "Dad, that goose is the mayor."',
];
const ALL = LINES.map((_, i) => i);
const SHORT = { length: { ideal: 15 }, words: { least: 20, most: 34 } }; // so the story has five lines
const dir = sandbox();
fakeTools(dir, JSON.stringify({ title: 'Goose money', shots: LINES.map((line) => ({ line: line.replace(/"(.*)"/, '“$1”') })) }));
process.env.COMFY_URL = 'http://127.0.0.1:9'; // this look needs no ComfyUI
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

const plain = {};
for (const size of ['540x960', '1080x1920']) {
  const jpg = path.join(dir, `${size}.jpg`);
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=0x2a9d8f:s=${size}`, '-frames:v', '1', jpg]);
  plain[size] = fs.readFileSync(jpg);
}
async function call(method, url, body, type) {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': type || 'application/json' },
    body: type ? body : body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const get = async (id) => (await call('GET', `/api/projects/${id}`)).body;
const change = async (id, body) => (await call('PUT', `/api/projects/${id}`, body)).body;
const filmOf = async (id) => (await call('GET', `/api/projects/${id}/film`)).body.film;
const runOf = async (id) => (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
const busy = (run) => ['queued', 'running'].includes(run.status);
const send = (job, page, from, count) =>
  call(
    'POST',
    `/api/draw/${job.id}/frames?page=${page}&from=${from}&count=${count}`,
    Buffer.concat(Array(count).fill(plain[`${job.width}x${job.height}`])),
    'image/jpeg',
  );
const linesOf = (p) => p.scenes.map((s) => s.narration);
const filmed = (p) => p.scenes.map((s) => !!p.shots[s.id].clip);
// A page that is open all the time. It draws whatever the app asks for, and remembers which lines that were.
let drawn = [];
function openPage(name) {
  const closed = new AbortController();
  const work = (async () => {
    while (!closed.signal.aborted) {
      const { drawing } = await (await fetch(`${base}/api/draw?page=${name}`, { signal: closed.signal })).json();
      if (!drawing) continue;
      const { projectId, workingOn } = (await call('GET', '/api/status')).body.runs.find(busy);
      drawn.push({ line: (await get(projectId)).scenes.findIndex((s) => s.id === workingOn.sceneId), ...drawing });
      for (let from = 0; from < drawing.frames; from += 24)
        assert.equal((await send(drawing, name, from, Math.min(24, drawing.frames - from))).status, 200);
    }
  })().catch((err) => {
    if (err.name !== 'AbortError') throw err;
  });
  return {
    close: () => {
      closed.abort();
      return work;
    },
  };
}
// Starts a run, waits until it is finished, and gives back what was drawn for it.
async function make(id, kind, more = {}) {
  drawn = [];
  if (kind) assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind, ...more })).status, 202);
  for (let i = 0; i < 3000; i += 1) {
    const run = await runOf(id);
    if (!busy(run)) {
      assert.equal(run.status, 'done', run.error);
      return drawn;
    }
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('the run never finished');
}
const measure = (p, url) => {
  const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, ...url.split('/').slice(3));
  const info = JSON.parse(
    spawnSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_type,width,height,nb_frames,avg_frame_rate,color_space,color_range:format=duration',
        '-of',
        'json',
        file,
      ],
      { encoding: 'utf8' },
    ).stdout,
  );
  return { ...info, video: info.streams.find((s) => s.codec_type === 'video'), sound: info.streams.find((s) => s.codec_type === 'audio') };
};

let id;
let first;
await call('PUT', '/api/episode-settings', SHORT);
const page = openPage('a');
test.after(() => page.close());

test('a rule becomes a story, and every line gets a picture and a place', async () => {
  const created = await call('POST', '/api/projects', {
    idea: 'geese carry money',
    then: 'write',
    options: { kind: 'story', look: 'town', voice: 'Samantha' },
  });
  assert.equal(created.status, 201);
  id = created.body.id;
  assert.deepEqual(await make(id), [], 'writing films nothing');
  const p = await get(id);
  assert.deepEqual(linesOf(p), LINES);
  assert.equal(p.episode.narrator.wordsAMinute, 210);
  const film = await filmOf(id);
  assert.equal(film.recorded, false);
  assert.deepEqual(
    Object.keys(film.lines),
    p.scenes.map((s) => s.id),
  );
  for (const line of Object.values(film.lines)) assert.ok(line.stills.length && line.decided.place, JSON.stringify(line));
  assert.ok(!JSON.stringify(film.episode).includes(dir), 'the page is told nothing about folders on this computer');
});

test('the preview is small, quick and has the narrator in it', async () => {
  await make(id, 'preview');
  assert.deepEqual(
    drawn.map((d) => [d.line, d.width, d.height, d.fps]),
    ALL.map((line) => [line, 540, 960, 30]),
  );
  assert.equal(drawn[1].first, drawn[0].first + drawn[0].frames, 'the lines follow each other');
  const p = await get(id);
  const [video] = p.exports;
  assert.deepEqual([video.preview, video.warnings, video.key], [true, [], p.filmKey]);
  assert.deepEqual(
    filmed(p),
    ALL.map(() => true),
  );
  const film = await filmOf(id);
  assert.equal(film.recorded, true);
  const info = measure(p, video.url);
  assert.deepEqual(
    [info.video.width, info.video.height, info.video.avg_frame_rate, info.video.color_space, info.video.color_range],
    [540, 960, '30/1', 'bt709', 'tv'],
  );
  assert.ok(info.sound);
  assert.equal(
    Number(info.video.nb_frames),
    drawn.reduce((n, d) => n + d.frames, 0),
  );
  assert.ok(Math.abs(Number(info.format.duration) - film.episode.seconds) < 0.12, `${info.format.duration} and ${film.episode.seconds}`);
  first = video;
});

test('a changed line is the only one that is filmed again', async () => {
  let p = await get(id);
  p.scenes[2].notes = { do: 'dance', place: 'the moon' };
  p = await change(id, { scenes: p.scenes });
  assert.deepEqual(p.scenes[2].notes, { do: 'dance' }, 'only choices that exist are kept');
  assert.deepEqual(filmed(p), [true, true, false, true, true]);
  assert.notEqual(p.exports[0].key, p.filmKey);
  assert.equal((await filmOf(id)).recorded, true, 'nothing has to be said again for another picture');
  assert.deepEqual(
    (await make(id, 'preview')).map((d) => d.line),
    [2],
  );
  p = await get(id);
  assert.equal(p.exports.filter((x) => x.preview).length, 1, 'only the newest preview is kept');
  assert.notEqual(p.exports[0].url, first.url);
  // Taking it back needs no filming at all.
  p.scenes[2].notes = null;
  p = await change(id, { scenes: p.scenes });
  assert.deepEqual(
    filmed(p),
    ALL.map(() => true),
  );
  assert.equal((await make(id, 'preview')).length, 0);
});

test('the full video is large, and the preview stays the way it was', async () => {
  await make(id, 'video');
  const seen = drawn.map((d) => [d.line, d.width, d.height]);
  assert.deepEqual(
    seen,
    ALL.map((line) => [line, 1080, 1920]),
  );
  assert.ok(
    drawn.every((d) => d.passes >= 8),
    'with more light samples than the preview',
  );
  const p = await get(id);
  const [video] = p.exports;
  assert.deepEqual([video.preview ?? false, video.width, video.height, video.key], [false, 1080, 1920, p.filmKey]);
  const info = measure(p, video.url);
  assert.deepEqual([info.video.width, info.video.height], [1080, 1920]);
  assert.equal((await make(id, 'preview')).length, 0, 'the small clips are still there');
});

test('new words are only recorded for the line that has them', async () => {
  const wavs = () => {
    const lines = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'episode', 'lines');
    return fs
      .readdirSync(lines)
      .filter((f) => f.endsWith('.wav'))
      .map((f) => [f, fs.statSync(path.join(lines, f)).mtimeMs]);
  };
  const before = new Map(wavs());
  let p = await get(id);
  p.scenes[1].narration = 'So nobody ever runs again.';
  p = await change(id, { scenes: p.scenes });
  assert.deepEqual(filmed(p), [true, false, true, true, true], 'the clips of the other lines stay on the page');
  assert.equal((await filmOf(id)).recorded, false);
  await make(id, 'preview');
  assert.ok(drawn.some((d) => d.line === 1) && drawn.length < ALL.length, `lines ${drawn.map((d) => d.line + 1)}`);
  const after = wavs();
  assert.equal(after.filter(([f, at]) => before.get(f) !== at).length, 1, 'one new recording');
});

test('an own recording replaces the narrator for one line', async () => {
  const wav = path.join(dir, 'me.wav');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=1.7', wav]);
  let p = await get(id);
  const line = p.scenes.at(-1).id;
  p = (await call('POST', `/api/projects/${id}/shots/${line}/recording`, fs.readFileSync(wav), 'audio/wav')).body;
  assert.ok(p.shots[line].recording);
  await make(id, 'preview');
  const { episode } = await filmOf(id);
  const mine = episode.shots.findIndex((s) => s.line === LINES.length - 1);
  const said = episode.words.at(-1).end - episode.words.find((w) => w.shot === mine).start;
  assert.ok(
    Math.abs(said - 1.7 / 1.3) < 0.1,
    `the words take ${said} s: as long as the recording, which is played a bit higher and faster`,
  );
  assert.ok(!JSON.stringify(episode).includes('.wav'));
  p = (await call('DELETE', `/api/projects/${id}/shots/${line}/recording`, {})).body;
  assert.ok(!p.shots[line].recording);
});

test('settings count for one video, or for all new ones', async () => {
  const { body: settings } = await call('PUT', '/api/episode-settings', { captions: { most: 2 } });
  assert.deepEqual([settings.mine.length.ideal, settings.mine.captions.most], [15, 2]);
  assert.deepEqual([settings.standard.length.ideal, settings.standard.captions.most], [70, 4]);
  assert.equal((await get(id)).episode.captions.most, 4, 'a video that exists keeps its own');
  const { body: made } = await call('POST', '/api/projects', {
    idea: 'geese carry money',
    then: 'write',
    options: { kind: 'story', look: 'town' },
  });
  await make(made.id);
  assert.equal((await filmOf(made.id)).episode.captions.most, 2);
  assert.ok((await change(made.id, { episode: { standard: true } })).episode.words.least === 190);
  assert.ok(
    (await filmOf(made.id)).remarks.some((r) => /190 to 220/.test(r)),
    'it says that the story is short now',
  );
  // Another look of the captions is another picture, so everything is filmed again. The voice stays.
  const before = (await get(id)).planKey;
  const p = await change(id, { episode: { captions: { most: 1 } } });
  assert.notEqual(p.planKey, before);
  assert.deepEqual(
    filmed(p),
    ALL.map(() => false),
  );
  assert.equal((await filmOf(id)).recorded, true);
});

test('without the narrator the video is still made, with a warning and another try', async () => {
  const { body: made } = await call('POST', '/api/projects', {
    idea: 'geese carry money',
    then: 'preview',
    options: { kind: 'story', look: 'town', voice: 'Town narrator' },
  });
  await make(made.id);
  const p = await get(made.id);
  assert.equal(p.exports[0].warnings.length, 1, JSON.stringify(p.exports[0].warnings));
  assert.equal(p.exports[0].key, null, 'so the button to try again stays');
  assert.ok(measure(p, p.exports[0].url).video);
});

test('a page that is reloaded or closed hands its drawing over at once', async () => {
  await page.close(); // while it was waiting for something to draw: it must not get the next shot
  const { body: made } = await call('POST', '/api/projects', {
    idea: 'geese carry money',
    then: 'preview',
    options: { kind: 'story', look: 'town' },
  });
  let job = null;
  while (!job) job = (await call('GET', '/api/draw?page=old')).body.drawing;
  assert.equal((await send(job, 'old', 0, 5)).status, 200);
  await call('POST', '/api/draw/left?page=old', {});
  const began = Date.now();
  let next = null;
  while (!next) next = (await call('GET', '/api/draw?page=new')).body.drawing;
  assert.equal(next.id, job.id);
  assert.ok(Date.now() - began < 2000);
  assert.equal((await send(job, 'old', 5, 1)).status, 409, 'the old page has no say in it any more');
  await call('POST', `/api/projects/${made.id}/stop`, {});
});

test('a story can go from an older look to the film look and back', async () => {
  const { body: made } = await call('POST', '/api/projects', {
    idea: 'huss',
    starter: 'huss',
    then: 'write',
    options: { kind: 'story', look: 'toys' },
  });
  const before = await get(made.id);
  assert.ok(before.scenes.length > 20 && before.scenes.every((s) => s.stage));
  const film = await change(made.id, { options: { look: 'town' } });
  assert.equal(film.options.look, 'town');
  assert.equal(Object.keys((await filmOf(made.id)).lines).length, before.scenes.length);
  const back = await change(made.id, { options: { look: 'toys' } });
  assert.deepEqual(
    back.scenes.map((s) => s.stage),
    before.scenes.map((s) => s.stage),
  );
  assert.deepEqual(back.cast, before.cast);
});

test('all settings can go back to the standard', async () => {
  const { body: settings } = await call('PUT', '/api/episode-settings', { standard: true });
  assert.deepEqual(settings.mine, settings.standard);
});
