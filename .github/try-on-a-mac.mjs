// Tries on a real Mac what can't be tried on Linux: which browsers draw the first-person film without a window, whether its pictures look the same there, how
// fast that is, and what the Mac says about itself. Only plain figures that the app paints itself, and only numbers come out.
// node try-on-a-mac.mjs <facts|film|tests>        On Linux "film" writes the numbers that the Mac is compared with.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.APP ?? path.join(HERE, '..');
const part = process.argv[2];
const isMac = process.platform === 'darwin';
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const tell = (title, text) => { const s = typeof text === 'string' ? text : JSON.stringify(text); console.log(`\n== ${title}\n${s}`); console.log(`::notice title=${title}::${s.slice(0, 3800).replace(/%/g, '%25').replace(/\n/g, '%0A')}`); };
const sh = (line) => { const r = spawnSync('/bin/sh', ['-c', line], { encoding: 'utf8', timeout: 60000 }); return `${r.stdout}${r.stderr}`.trim(); };
process.chdir(ROOT);

if (part === 'facts') {
  const { sandbox } = await import(`${ROOT}/test/helpers.js`);
  sandbox();
  const { macNow } = await import(`${ROOT}/src/autopilot/guard.js`);
  tell('system', sh('sw_vers; sysctl -n hw.model machdep.cpu.brand_string hw.memsize hw.ncpu; node -v; ffmpeg -version | head -1; system_profiler SPDisplaysDataType | head -20; ls /Applications | tr "\\n" ","'));
  tell('macNow', await macNow());
}

// Moments of the seven scenes: the scene, from and to in seconds.
// The last number: how many points wide the small picture is that is compared. In "Filling it up" at 4.6 s the driver's face is seen from close by, read from a texture
// whose smaller copies the graphics chip makes from a deeper level than usual (bothIn in engine.js).
const PIECES = [[1, 0, 0.25], [2, 1, 1.25], [2, 3, 3.25], [3, 2, 2.25], [4, 3.6, 3.85], [5, 4.6, 4.85, 54], [5, 3.5, 3.75, 54], [5, 7, 7.25], [6, 3, 3.25], [6, 4.2, 4.45, 54], [7, 1.5, 1.75], [7, 6, 6.25]];
if (part === 'film') {
  Object.assign(process.env, { NOSTALGIA_DRAW_WAIT_MS: '200000', NOSTALGIA_DRAWER_REST_MS: '20000' });
  const { ownLibrary } = await import(`${ROOT}/test/own-library.js`);
  const { ok, dir, bring, base } = await ownLibrary({ after() {} });
  Object.assign(process.env, { NOSTALGIA_DRAWER_REST_MS: '20000' });
  if (isMac) { delete process.env.NOSTALGIA_DRAWER; delete process.env.NOSTALGIA_DRAWER_SLOW; }
  const drawer = await import(`${ROOT}/src/drawer.js`);
  const { getProject, saveProject } = await import(`${ROOT}/src/storage.js`);
  const { createMeeting } = await import(`${ROOT}/src/composite/meeting.js`);
  const { scenesOf } = await import(`${ROOT}/src/mactest/first-person.js`);
  const { drawScene } = await import(`${ROOT}/src/composite/film.js`);
  const { needProfile } = await import(`${ROOT}/src/library.js`);
  const shapes = await import(`${ROOT}/src/mactest/shapes.js`);
  const { findEye } = await import(`${ROOT}/public/composite/find-eyes.js`);
  const { findWheels } = await import(`${ROOT}/public/composite/find-wheels.js`);
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
  const save = (p, name) => { const file = path.join(dir, name); spawnSync(ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${p.width}x${p.height}`, '-i', '-', '-frames:v', '1', file], { input: Buffer.from(p.data) }); return file; };
  const [cart, rider, can] = [await bring(save(shapes.cart(), 'Old cart.png'), 'vehicle'), await bring(save(shapes.rider(), 'Pip.png'), 'character'), await bring(save(shapes.can(), 'Blue can.png'), 'prop')];
  const both = shapes.both();
  const tray = await ok('POST', '/api/library/trays', {});
  await fetch(`${base}/api/library/trays/${tray.id}?name=${encodeURIComponent('Pip in the old cart.png')}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: fs.readFileSync(save(both, 'Pip in the old cart.png')) });
  const { added: [{ asset }] } = await ok('PUT', `/api/library/trays/${tray.id}`, { profile: cart });
  const plain = ({ sure, ...x }) => x;
  await ok('PUT', `/api/library/${cart}/files/${asset}`, { name: 'Pip in the old cart', joined: { who: { profile: rider, asset: needProfile(rider).assets[0].id }, in: { profile: cart, asset: needProfile(cart).assets[0].id }, x: shapes.SIZE[0] / shapes.SIZE[1] / 2, y: 0.5, size: 1, cut: 1 },
    eyes: shapes.PUPILS.map(([x, y]) => findEye(both, x / both.width, y / both.height)).filter(Boolean).map(plain), wheels: findWheels(both).map(plain) });
  const { id } = await createMeeting({ title: 'A can for Pip', vehicle: { profile: cart, asset }, fuel: { profile: can } });
  const p = getProject(id);
  p.scenes = scenesOf(p);
  saveProject(p);
  const project = getProject(id);
  tell('scenes', project.scenes.map((s) => s.composite.seconds).join(' '));

  // Very small pictures, 9 by 16 points or 54 by 96, three of each piece.
  const numbers = (file, wide = 9) => spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-vf', `fps=12,scale=${wide}:${(wide / 9) * 16}:flags=area+accurate_rnd+full_chroma_int,format=rgb24`, '-f', 'rawvideo', '-'], { maxBuffer: 1e7 }).stdout;
  const EXPECTED = path.join(HERE, 'try-expected.json');
  const expected = (isMac || process.env.COMPARE) && fs.existsSync(EXPECTED) ? JSON.parse(fs.readFileSync(EXPECTED, 'utf8')) : null;
  const ways = isMac ? drawer.waysHere().map((w) => w.id) : [process.env.NOSTALGIA_DRAWER];
  tell('ways', ways.join(', '));
  const kept = [];
  for (const way of ways) {
    await drawer.closeDrawer();
    process.env.NOSTALGIA_DRAWER = way;
    const rows = [];
    const since = Date.now();
    for (const [i, [n, from, to, wide]] of PIECES.entries()) {
      if (Date.now() - since > 12 * 60000) { rows.push('no time left'); break; }
      const scene = project.scenes[n - 1];
      const file = path.join(dir, `piece-${path.basename(way)}-${i}.mp4`);
      const start = Date.now();
      try {
        await drawScene({ ...project, scenes: [scene] }, scene, file, { width: 360, height: 640, fps: 24, passes: 1, from, to });
        const got = numbers(file, wide);
        if (!expected) kept.push(got.toString('base64'));
        const right = expected && Buffer.from(expected.pieces[i], 'base64');
        const off = right && Array.from({ length: Math.min(got.length, right.length) }, (_, k) => Math.abs(got[k] - right[k]));
        rows.push(`scene ${n} at ${from} s: ${((Date.now() - start) / 1000).toFixed(1)} s${off ? `, of 255 off by ${(off.reduce((a, b) => a + b, 0) / off.length).toFixed(2)}, at most ${Math.max(...off)}` : ''}${right && got.length !== right.length ? `, ${got.length} and not ${right.length} numbers` : ''}`);
      } catch (err) { rows.push(`scene ${n} at ${from} s: ${err.message}`); }
      if (drawer.known()[path.basename(way).toLowerCase()]?.ok === false) break;
    }
    tell(`drawn with ${path.basename(way)}`, `${rows.join('\n')}\n${JSON.stringify(drawer.known()[path.basename(way).toLowerCase()] ?? null)}`);
    // Half a second in the size and as finely as in a real film.
    if (isMac && drawer.known()[way]?.ok !== false) {
      for (const n of [4, 7]) {
        const scene = project.scenes[n - 1];
        const start = Date.now();
        try { await drawScene({ ...project, scenes: [scene] }, scene, path.join(dir, `large-${way}-${n}.mp4`), { width: 1080, height: 1920, fps: 48, passes: 6, from: 2, to: 2.5 }); tell(`full size with ${way}, scene ${n}`, `${((Date.now() - start) / 1000).toFixed(1)} s for half a second`); } catch (err) { tell(`full size with ${way}, scene ${n}`, err.message); }
      }
    }
  }
  if (!expected && !isMac) fs.writeFileSync(EXPECTED, JSON.stringify({ pieces: kept }));
  await drawer.closeDrawer();
  await wait(2000);
  if (isMac) tell('left when it is closed', sh('pgrep -fl "drawer.html|drawer-webkit"; echo end'));
  process.exit(0);
}

if (part === 'tests') {
  if (isMac) process.env.NOSTALGIA_TEST_BROWSER = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const said = [];
  const start = Date.now();
  for (const name of ['drawer', 'engine', 'pieces', 'crisp', 'towards', 'dark', 'steady', 'tufts', 'nearer', 'own-body', 'real-hand', 'alike', 'direction', 'next-scene', 'in-time', 'spoken', 'hanging', 'sight', 'follow-film', 'composite', 'smooth', 'autopilot-crash', 'going-on', 'film-words', 'mac-test', 'who-says']) {
    if (Date.now() - start > 30 * 60000) { said.push(`${name}: no time left`); continue; }
    const began = Date.now();
    const r = spawnSync(process.execPath, ['--test', `test/${name}.test.js`], { encoding: 'utf8', timeout: 14 * 60000, maxBuffer: 1e8 });
    const all = `${r.stdout}${r.stderr}`;
    const count = (what) => all.match(new RegExp(`(?:# |ℹ )${what} (\\d+)`))?.[1] ?? '?';
    said.push(`${name}: ${count('pass')} passed, ${count('fail')} failed, ${count('skipped')} skipped, ${Math.round((Date.now() - began) / 1000)} s`);
    if (count('fail') !== '0') tell(`failed: ${name}`, all.split('\n').filter((l) => /not ok|✖|Error|expected|actual/.test(l)).slice(0, 30).join('\n'));
  }
  tell('tests', said.join('\n'));
}
