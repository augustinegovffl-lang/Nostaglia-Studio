// The free add-ons for the video model: fetched once, checked, and never without room, a connection, or against "Only on this Mac".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { sandbox } from './helpers.js';

const dir = sandbox();
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local');
process.env.NOSTALGIA_POLL_MS = '5';
const { ADDONS, addonFile, bringAddon, hasAddon } = await import('../src/encounter/addons.js');
const { setOnlyHere } = await import('../src/alone.js');

const data = randomBytes(300000);
const real = { ...ADDONS.real };
Object.assign(ADDONS.real, { bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') });
const asked = [];
let how = 'whole';
const server = http.createServer((req, res) => {
  asked.push([req.url, req.headers.range ?? null]);
  const from = Number(/bytes=(\d+)-/.exec(req.headers.range ?? '')?.[1] ?? 0);
  if (how === 'gone') return res.writeHead(404).end();
  const body = how === 'wrong' ? randomBytes(data.length) : data;
  res.writeHead(from ? 206 : 200, { 'content-length': body.length - from });
  if (how === 'breaks') { how = 'whole'; res.write(body.subarray(from, from + 100000), () => setTimeout(() => res.destroy(), 20)); return undefined; }
  return res.end(body.subarray(from));
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
process.env.NOSTALGIA_ADDONS_URL = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

test('each one is pinned to one version of one file, with its size and its sum', () => {
  for (const a of [real, ADDONS.strong, ADDONS.depth]) {
    assert.match(a.version, /^[0-9a-f]{40}$/);
    assert.match(a.sha256, /^[0-9a-f]{64}$/);
    assert.ok(a.bytes > 1e8 && a.bytes < 7e8);
  }
  // The two that were agreed on are the light one, 164 MB, and the one for distance, 654 MB. The strong one, 327 MB, only if the light one is too weak.
  assert.deepEqual([real, ADDONS.strong, ADDONS.depth].map((a) => Math.round(a.bytes / 1e6)), [164, 327, 654]);
});
test('it goes on where the connection broke off, and is there afterwards', async () => {
  how = 'breaks';
  const seen = [];
  assert.equal(hasAddon('real'), false);
  const file = await bringAddon('real', { onProgress: (p) => seen.push(p) });
  assert.equal(file, addonFile('real'));
  assert.ok(fs.readFileSync(file).equals(data));
  assert.equal(asked.length, 2);
  assert.equal(asked[0][0], `/${real.from}/resolve/${real.version}/${real.file}`);
  assert.match(asked[1][1], /^bytes=[1-9]\d*-$/, 'only the rest');
  assert.equal(seen.at(-1), 1);
  assert.ok(seen.every((p, i) => !i || p >= seen[i - 1]));
  assert.equal(fs.existsSync(`${file}.part`), false);
  await bringAddon('real');
  assert.equal(asked.length, 2, 'never a second time');
  fs.rmSync(file);
});
test('a damaged file is never used, and a missing one says so in plain words', async () => {
  how = 'wrong';
  await assert.rejects(bringAddon('real'), /could not be fetched: it arrived damaged/);
  how = 'gone';
  await assert.rejects(bringAddon('real'), /could not be fetched: the server answered 404/);
  assert.equal(hasAddon('real'), false);
  how = 'whole';
});
test('"Only on this Mac" and Stop are respected', async () => {
  const before = asked.length;
  setOnlyHere(true);
  await assert.rejects(bringAddon('real'), /Only on this Mac/);
  setOnlyHere(false);
  await assert.rejects(bringAddon('real', { check: () => { throw new Error('stopped'); } }), /^Error: stopped$/);
  assert.equal(asked.length, before);
});
