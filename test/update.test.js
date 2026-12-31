// The newest version of the app with one press, see src/update.js and scripts/swap-app.mjs. An app is installed in a folder of its own, as on a Mac, and really opened, closed and
// changed. A stand-in answers for GitHub. The large paintings and sounds are left out on both sides, because nothing here looks at them.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { BROWSER, openPage } from './in-page.js';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const { numberOf, whatDiffers } = await import('../src/update.js');
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const COMMIT = 'c0ffee0123456789c0ffee0123456789c0ffee01';
const AT = '2026-12-31T15:08:44Z';
const small = fs.readdirSync(ROOT, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(ROOT, path.join(e.parentPath, e.name)))
  .filter((f) => !/(^|\/)(node_modules|\.git|data|test)(\/|$)/.test(f) && !/\.(jpe?g|png|webp|mp3|m4a|wav|ogg|glb|ktx2|mp4)$/i.test(f));

// GitHub, as far as the app asks it. other: { path: text of the newest version, or null for a file that isn't in it any more }. broken: a path that comes broken.
async function github(t, other = {}, broken = null) {
  const bytes = (f) => (typeof other[f] === 'string' ? Buffer.from(other[f]) : fs.readFileSync(path.join(ROOT, f)));
  const names = [...new Set([...small, ...Object.keys(other)])].filter((f) => other[f] !== null);
  const hub = { asked: [], cut: false }; // cut: true = a list of files that ends too early
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url);
    hub.asked.push(url);
    const json = (body) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
    if (url.startsWith('/v1/')) return req.method === 'GET' ? json({ id: 'claude-opus-5-6', type: 'model' }) : null; // and a paid writer who never gets done, so that something is being made
    if (/^\/repos\/[^/]+\/[^/]+\/commits\/claude\/project-thread-\w+$/.test(url)) return json({ sha: COMMIT, commit: { committer: { date: AT }, tree: { sha: 'abc' }, message: 'Merge pull request #99 from somebody/a-branch\n\nThe grass stands still, and the hands swing' } });
    if (url.endsWith('/git/trees/abc?recursive=1')) return json({ tree: [{ path: 'src', type: 'tree', sha: 'x' }, ...names.map((f) => ({ path: f, type: 'blob', sha: numberOf(bytes(f)), size: bytes(f).length }))], truncated: hub.cut });
    const file = url.split(`/${COMMIT}/`)[1];
    if (!names.includes(file)) { res.statusCode = 404; return res.end(); }
    return res.end(file === broken ? 'half of it' : bytes(file));
  }).listen(0, '127.0.0.1');
  await new Promise((r) => { server.once('listening', r); });
  t.after(() => { server.close(); server.closeAllConnections(); });
  return Object.assign(hub, { address: `http://127.0.0.1:${server.address().port}` });
}
const freeDoor = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
// An app as the installer leaves it, opened by its own starter, with one video in it. old: { path: text } of files that were different then.
async function installed(t, hub, old = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-home-'));
  const [app, data] = [path.join(home, 'app'), path.join(home, 'app-data')];
  for (const f of small) { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(app, f)); }
  for (const [f, text] of Object.entries(old)) { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), text); }
  fs.symlinkSync(fs.realpathSync(path.join(ROOT, 'node_modules')), path.join(app, 'node_modules'));
  fs.writeFileSync(path.join(app, 'src/version.txt'), '1111111 2026-12-30\n');
  const port = await freeDoor();
  const env = { ...process.env, HOME: home, PORT: String(port), TMPDIR: home, NOSTALGIA_DATA_DIR: data, NOSTALGIA_NO_OPEN: '1', NOSTALGIA_GITHUB_API: hub.address, NOSTALGIA_GITHUB_FILES: hub.address, NOSTALGIA_CLAUDE_URL: hub.address };
  const address = `http://127.0.0.1:${port}`;
  const api = async (url, body, method = body ? 'POST' : 'GET') => { const r = await fetch(address + url, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  t.after(async () => {
    for (let i = 0; i < 3; i += 1) { await api('/api/quit', {}).catch(() => {}); await wait(700); } // also one that is just being put back
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  spawn('/bin/bash', [path.join(app, 'mac/launch.sh')], { env, detached: true, stdio: 'ignore' }).unref();
  for (let i = 0; i < 150 && !await api('/api/status').then((r) => r.status === 200, () => false); i += 1) await wait(200);
  const made = await api('/api/projects', { idea: 'My film' });
  assert.ok(made.status < 300, JSON.stringify(made.body));
  const says = async (is, ms = 90000) => { for (const until = Date.now() + ms; Date.now() < until; await wait(200)) { const u = await api('/api/update').then((r) => r.body, () => null); if (u && is(u)) return u; } throw new Error(`It never came so far: ${JSON.stringify(await api('/api/update').catch((e) => e.message))} ${fs.existsSync(path.join(data, 'update.log')) ? fs.readFileSync(path.join(data, 'update.log'), 'utf8') : ''}`); };
  const has = (f) => fs.existsSync(path.join(app, f)) && fs.readFileSync(path.join(app, f), 'utf8');
  const there = async () => JSON.stringify((await api('/api/projects')).body).includes('My film');
  // Nothing but the app and its data is left, a moment later, also of what was put aside for a while.
  const alone = async () => { const beside = () => fs.readdirSync(home).filter((f) => /^(app|nostalgia-(new|swap)-)/.test(f)).sort(); for (let i = 0; i < 40 && beside().length > 2; i += 1) await wait(200); assert.deepEqual(beside(), ['app', 'app-data']); };
  return { app, data, address, api, says, has, there, alone };
}

test('only files that differ are new, whatever the installer has put beside them', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-app-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };
  put('server.js', 'same'); put('public/app.js', 'old'); put('public/gone.js', 'gone'); put('src/version.txt', '1111111 2026-12-30\n'); put('.DS_Store', 'x'); put('node_modules/a/b.js', 'x'); put('data/film.json', 'x');
  const at = (f, text) => ({ path: f, sha: numberOf(Buffer.from(text)), size: text.length });
  const { files, gone } = whatDiffers(root, [at('server.js', 'same'), at('public/app.js', 'new'), at('public/more.js', 'more'), at('src/version.txt', '$Format:%h %cs$\n')]);
  assert.deepEqual(files.map((f) => f.path), ['public/app.js', 'public/more.js']);
  assert.deepEqual(gone, ['public/gone.js']);
  assert.equal(numberOf(Buffer.from('hello\n')), 'ce013625030ba8dba906f756967f9e9ca394464a', 'as git counts it');
});

test('one press gets what is new, the app closes and opens again with it, and the films stay', { timeout: 180000 }, async (t) => {
  const hub = await github(t, { 'public/ideas-page.js': `${fs.readFileSync(path.join(ROOT, 'public/ideas-page.js'), 'utf8')}\n// new\n`, 'src/a new one.js': 'export default 1;\n', 'public/older.js': fs.readFileSync(path.join(ROOT, 'public/older.js'), 'utf8') });
  const it = await installed(t, hub, { 'public/left-over.js': '// from before\n' });
  assert.equal((await it.api('/api/update', { what: 'get' })).status, 409, 'not before somebody has seen what is there');
  const { body } = await it.api('/api/update', { what: 'look' });
  assert.deepEqual([body.step, body.at, body.commit, body.files, body.news], ['newer', AT, 'c0ffee0', 2, 'The grass stands still, and the hands swing']);
  assert.ok(!hub.asked.some((url) => url.includes(COMMIT)), 'nothing is fetched before the press');
  assert.equal((await it.api('/api/update', { what: 'get' })).status, 200);
  assert.equal((await it.api('/api/update', { what: 'get' })).status, 409, 'a second press');
  assert.equal((await it.api('/api/update', { what: 'change' })).status, 409, 'not before it is here and was tried');
  await it.says((u) => u.step === 'ready');
  await wait(1500);
  assert.equal((await it.api('/api/update')).body.step, 'ready', 'the app never closes by itself');
  await it.api('/api/writer', { key: `sk-ant-${'a'.repeat(40)}` }, 'PUT');
  const { id } = (await it.api('/api/projects', { idea: 'The last video store', mode: 'cinematic', setup: { seconds: 30 }, then: 'write', options: { voice: '', captions: true } })).body;
  const waits = await it.api('/api/update', { what: 'change' });
  assert.deepEqual([waits.status, /at work on "[^"]+" right now/.test(waits.body.error)], [409, true], JSON.stringify(waits.body));
  await it.api(`/api/projects/${id}/stop`, {});
  for (let i = 0; i < 50 && (await it.api('/api/status')).body.runs.some((r) => ['queued', 'running'].includes(r.status)); i += 1) await wait(100);
  assert.equal((await it.api('/api/update', { what: 'change' })).body.step, 'closing');
  const { last } = await it.says((u) => u.last);
  assert.deepEqual(last, { step: 'done', commit: 'c0ffee0', at: AT });
  assert.equal(hub.asked.filter((url) => url.includes(COMMIT)).length, 2, 'only the two files that are new');
  assert.match(await (await fetch(`${it.address}/ideas-page.js`)).text(), /\/\/ new\n$/);
  assert.equal(it.has('src/a new one.js'), 'export default 1;\n');
  assert.equal(it.has('public/left-over.js'), false);
  assert.equal(it.has('src/version.txt'), 'c0ffee0 2026-12-31\n');
  assert.ok(await it.there(), 'the film is still there');
  await it.alone();
  await it.api('/api/update', { what: 'read' });
  assert.equal((await it.api('/api/update')).body.last, null);
  assert.equal((await it.api('/api/update', { what: 'look' })).body.step, 'same');
});

test('a version that doesn\'t start, a broken file and no Internet change nothing', { timeout: 180000 }, async (t) => {
  const hub = await github(t, { 'server.js': 'this is no program\n' });
  const it = await installed(t, hub);
  const server = it.has('server.js');
  hub.cut = true;
  assert.match((await it.api('/api/update', { what: 'look' })).body.said, /didn't name all files/, 'what the list leaves out would be taken away');
  hub.cut = false;
  assert.equal((await it.api('/api/update', { what: 'look' })).body.step, 'newer');
  await it.api('/api/update', { what: 'get' });
  const u = await it.says((x) => x.step === 'failed');
  assert.match(u.said, /doesn't start on this Mac/);
  assert.equal(it.has('server.js'), server);
  await it.alone();
  assert.ok(await it.there());
  await it.api('/api/only-here', { on: true }, 'PUT');
  const off = await it.api('/api/update', { what: 'look' });
  assert.deepEqual([off.status, /Only on this Mac/.test(off.body.error)], [409, true]);

  const half = await installed(t, await github(t, { 'public/ideas-page.js': '// new\n' }, 'public/ideas-page.js'));
  await half.api('/api/update', { what: 'look' });
  await half.api('/api/update', { what: 'get' });
  assert.match((await half.says((x) => x.step === 'failed')).said, /came broken/);
  await half.alone();

  const offline = await installed(t, { address: 'http://127.0.0.1:9' });
  const { body } = await offline.api('/api/update', { what: 'look' });
  assert.deepEqual([body.step, /on the Internet\?/.test(body.said)], ['failed', true]);
});

test('when the new version doesn\'t open in its place, the one from before comes back', { timeout: 240000 }, async (t) => {
  const server = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  const hub = await github(t, { 'server.js': `if (process.cwd().endsWith('app')) process.exit(1);\n${server}` });
  const it = await installed(t, hub);
  await it.api('/api/update', { what: 'look' });
  await it.api('/api/update', { what: 'get' });
  await it.says((u) => u.step === 'ready');
  await it.api('/api/update', { what: 'change' });
  const { last } = await it.says((u) => u.last, 120000);
  assert.equal(last.step, 'back');
  assert.equal(it.has('server.js'), server);
  assert.equal(it.has('src/version.txt'), '1111111 2026-12-30\n');
  assert.ok(await it.there());
  await it.alone();
});

test('the page says what is there, waits while the app is closed, comes back by itself, and closes the app only while its window is open', { skip: BROWSER ? false : 'needs a browser without a window', timeout: 240000 }, async (t) => {
  const newest = { 'public/ideas-page.js': `${fs.readFileSync(path.join(ROOT, 'public/ideas-page.js'), 'utf8')}\n// new\n` };
  const it = await installed(t, await github(t, newest));
  const page = await openPage(`${it.address}/`);
  t.after(() => page.close());
  await page.size(746, 800);
  await page.run(async () => { globalThis.old = true; await press('Update'); await until(() => document.querySelector('#update[open] .primary'), 'the button'); });
  const seen = await page.run(() => {
    const box = document.querySelector('#update');
    return { text: box.innerText.replace(/\s+/g, ' '), bright: [...box.querySelectorAll('button')].filter((b) => getComputedStyle(b).backgroundColor === 'rgb(212, 255, 0)').map((b) => b.textContent), wide: document.documentElement.scrollWidth > innerWidth };
  });
  assert.match(seen.text, /There is a newer version, from .*\. New in it: The grass stands still, and the hands swing\. It is 0\.1 MB and takes about a minute\. Your films, pictures and settings stay as they are\./);
  assert.deepEqual([seen.bright, seen.wide], [['Get it'], false]);
  // Until the page has loaded itself again. Gives what its window said while the app was closed.
  const comesBack = async () => {
    let waits = '';
    for (const until = Date.now() + 120000; ; await wait(150)) {
      assert.ok(Date.now() < until, `it never came back: ${waits}`);
      const u = await page.run(() => ({ old: !!globalThis.old, box: document.querySelector('#update[open]')?.innerText ?? '', off: document.querySelector('#offline')?.checkVisibility(), says: document.querySelector('#newest')?.checkVisibility() && document.querySelector('#newest').textContent })).catch(() => null);
      if (!u) continue;
      assert.ok(!u.off, 'it never says that the app is not running');
      if (/opens again/.test(u.box)) waits = u.box;
      if (!u.old && u.says) { assert.match(u.says, /You have the newest version now, from /); break; }
    }
    assert.match(waits, /This page comes back by itself/);
  };
  await page.run(async () => { await press('Get it'); });
  await comesBack();
  // The next one, and somebody closes the window in the middle of it. The app stays open until they press "Update" again, and then it goes on at once.
  newest['public/ideas-page.js'] += '// newer still\n';
  await page.run(async () => { globalThis.old = true; await press('Update'); await until(() => document.querySelector('#update[open] .primary'), 'the button'); await press('Get it'); document.querySelector('#update').close(); });
  await it.says((u) => u.step === 'ready');
  await wait(1500);
  assert.deepEqual([await page.run(() => !!globalThis.old), (await it.api('/api/update')).body.step], [true, 'ready'], 'it doesn\'t close under the hands of somebody who works in it');
  await page.run(async () => { await press('Update'); });
  await comesBack();
  assert.match(await (await fetch(`${it.address}/ideas-page.js`)).text(), /newer still/);
});
