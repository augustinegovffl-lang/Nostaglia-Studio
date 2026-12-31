// What can be heard in the app: one film at a time, and nothing whose window is closed. See public/heard.js. The film is made by FFmpeg here, with a tone in it, and nothing is drawn.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, add } = await ownLibrary(test);
const { filmKey } = await import('../src/media.js');
const { getProject, projectDir, saveProject } = await import('../src/storage.js');

test('A window that is closed falls silent, whatever plays under a window that opens stops, and only one film is heard at a time', { skip: noPage }, async (t) => {
  const { can, hill } = await add('can', 'hill');
  const { id } = await ok('POST', '/api/composites', { title: 'The can that hums', uses: [{ profile: can }], background: { profile: hill }, seconds: 2 });
  const p = getProject(id);
  const file = path.join(projectDir(id), 'exports', 'video-1.mp4');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  assert.equal(spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=108x192:rate=12', '-f', 'lavfi', '-i', 'sine', '-t', '30', '-pix_fmt', 'yuv420p', file]).status, 0);
  p.exports = [{ file: path.basename(file), url: `/files/${id}/exports/${path.basename(file)}`, film: true, preview: false, durationSec: 30, createdAt: new Date().toISOString(), starts: [{ id: p.scenes[0].id, at: 0 }], scenes: [], key: filmKey(p) }];
  saveProject(p);
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  const heard = await page.run(async (name) => {
    const [stands, rest] = [[], () => new Promise((r) => { setTimeout(r, 150); })];
    const goes = (films) => films.map((v) => (v.paused ? 'still' : v.muted ? 'silent' : 'heard')).join(', ');
    const say = async (what, ...films) => { await rest(); stands.push(`${what}: ${goes(films)}`); };
    (await until(() => [...document.querySelectorAll('#project-list button')].find((b) => b.textContent.includes(name)), 'The video in the list')).click();
    await until(() => document.querySelector('#title').value === name && document.querySelector('#film video'), 'The finished video');
    const film = document.querySelector('#film video');
    await film.play();
    await say('the film', film);
    document.querySelector('#pilot-open').click();
    const box = await until(() => document.querySelector('#pilot[open]'), 'The window');
    await say('under the window', film);
    const [one, two, three] = [1, 2, 3].map(() => box.appendChild(Object.assign(document.createElement('video'), { src: film.currentSrc })));
    await one.play();
    await two.play();
    await say('one after the other', one, two);
    three.muted = true;
    await three.play();
    await say('one without its sound', one, two, three);
    await press('Close', { inside: '#pilot' });
    await say('the window is closed', one, two, three);
    // The preview of the scene has a sound too, and goes on from its beginning again and again.
    const preview = await until(() => document.querySelector('.composer button[aria-label="Play"]'), 'The preview');
    const plays = () => (preview.getAttribute('aria-label') === 'Stop' ? 'plays' : 'still');
    await film.play();
    preview.click();
    await say(`the preview ${plays()}, and the film`, film);
    await film.play();
    await say(`the film again`, film);
    stands.push(`the preview: ${plays()}`);
    preview.click();
    document.querySelector('#pilot-open').click();
    await until(() => document.querySelector('#pilot[open]'), 'The window');
    await rest();
    stands.push(`the preview under the window: ${plays()}`);
    return stands;
  }, 'The can that hums');
  assert.deepEqual(heard, ['the film: heard', 'under the window: still', 'one after the other: still, heard', 'one without its sound: still, heard, silent', 'the window is closed: still, still, still',
    'the preview plays, and the film: still', 'the film again: heard', 'the preview: still', 'the preview under the window: still']);
});
