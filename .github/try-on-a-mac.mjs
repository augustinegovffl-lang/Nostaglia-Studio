// Tries on a real Mac what can't be tried on Linux: which browsers draw the town without a window, what the Mac says about itself, and whether
// anything stays behind. Only made-up stories and stand-ins, and only numbers come out. node try-on-a-mac.mjs <facts|draw|left|tests>
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const part = process.argv[2];
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const tell = (title, text) => { const s = typeof text === 'string' ? text : JSON.stringify(text, null, 1); console.log(`\n== ${title}\n${s}`); console.log(`::notice title=${title}::${s.slice(0, 6000).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`); };
const sh = (line) => { const r = spawnSync('/bin/sh', ['-c', line], { encoding: 'utf8', timeout: 60000 }); return `${r.stdout}${r.stderr}`.trim(); };
process.chdir(ROOT);
const { sandbox } = await import(`${ROOT}/test/helpers.js`);

if (part === 'facts') {
  sandbox();
  const { macNow } = await import(`${ROOT}/src/autopilot/guard.js`);
  const { programs, familyIn } = await import(`${ROOT}/src/ends.js`);
  const { aboutHere } = await import(`${ROOT}/src/mactest/here.js`);
  tell('system', sh('sw_vers; sysctl -n hw.model machdep.cpu.brand_string hw.memsize; node -v; system_profiler SPDisplaysDataType | head -30; ls /Applications | tr "\\n" ","; pmset -g batt; sysctl -n kern.memorystatus_vm_pressure_level vm.swapusage'));
  tell('macNow', await macNow());
  const child = spawn('/bin/sh', ['-c', 'sleep 30 & sleep 30'], { stdio: 'ignore' });
  await wait(500);
  const all = await programs();
  tell('programs', { many: all.length, mine: all.filter((p) => p.pid === process.pid), family: familyIn(all, child.pid), sample: all.slice(0, 3) });
  child.kill();
  const about = await aboutHere();
  tell('aboutHere', { ...about, models: undefined });
}

if (part === 'draw') {
  const { fakeTools } = await import(`${ROOT}/test/fake-ai.js`);
  delete process.env.NOSTALGIA_DRAWER;
  process.env.NOSTALGIA_DRAWER = 'chrome';
  Object.assign(process.env, { COMFY_URL: 'http://127.0.0.1:9', NOSTALGIA_PILOT_MS: '100', NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAW_WAIT_MS: '150000' });
  const dir = sandbox();
  fakeTools(dir, JSON.stringify({}));
  const { createServer } = await import(`${ROOT}/server.js`);
  const drawer = await import(`${ROOT}/src/drawer.js`);
  const { programs, familyIn } = await import(`${ROOT}/src/ends.js`);
  const { pretend } = await import(`${ROOT}/src/autopilot/guard.js`);
  const { listRuns } = await import(`${ROOT}/src/runs.js`);
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const { port } = server.address();
  const call = async (method, url, body) => { const r = await fetch(`http://127.0.0.1:${port}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
  pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal' });
  await call('PUT', '/api/autopilot/settings', { mode: 'copilot' });
  delete process.env.NOSTALGIA_DRAWER;
  const ids = drawer.waysHere().map((w) => w.id);
  tell('ways', ids.join(', '));
  let looked = {};
  const look = setInterval(async () => {
    const pid = Number(fs.existsSync(path.join(dir, 'data/drawer.pid')) && fs.readFileSync(path.join(dir, 'data/drawer.pid'), 'utf8'));
    if (!pid) return;
    const all = await programs();
    const family = [pid, ...familyIn(all, pid)];
    const rss = Number(sh(`ps -o rss= -p ${family.join(',')} | awk '{s+=$1} END {print s}'`));
    const web = sh('ps -axo rss=,command= | grep "[c]om.apple.WebKit" | awk \'{s+=$1; n+=1} END {print n, s}\'');
    looked = { programs: family.length, mb: Math.max(looked.mb ?? 0, Math.round(rss / 1024)), web, dock: sh('lsappinfo list | grep -iE -A4 "osascript|Google Chrome|Microsoft Edge" | grep -iE "\\"|type=" | cut -c1-160').slice(0, 900) };
  }, 4000);
  // The story and its first film, by the first way that works. Then every other way draws one line of it.
  process.env.NOSTALGIA_DRAWER = ids[0];
  await call('POST', '/api/autopilot/jobs', { mode: 'town' });
  let id = null;
  const began = Date.now();
  const made = {};
  const numbers = (file) => { // very small: 6x10 grey values each second, to compare with the same film from another computer
    const r = spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-i', file, '-vf', 'fps=1,scale=6:10:flags=area,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1e7 });
    return r.stdout.toString('hex');
  };
  for (;;) {
    const now = await call('GET', '/api/autopilot');
    const job = now.jobs[0] ?? now.done[0];
    id = job?.project ?? id;
    if (job?.state === 'asking') { if (job.asks?.step === 'pictures-ok') break; await call('PUT', `/api/autopilot/jobs/${job.id}`, { what: 'answer', yes: true }); }
    if (job?.state === 'failed' || Date.now() - began > 12 * 60000) { tell('first way', { way: ids[0], error: job?.error ?? 'too long', run: listRuns().at(-1), known: drawer.known() }); break; }
    if (drawer.known()[ids[0]]?.ok === false && process.env.NOSTALGIA_DRAWER === ids[0]) { tell(`${ids[0]} can't`, drawer.known()[ids[0]]); process.env.NOSTALGIA_DRAWER = ids.slice(1).join(','); }
    await wait(300);
  }
  const project = () => JSON.parse(fs.readFileSync(path.join(dir, 'data/projects', id, 'project.json')));
  const film = project().exports?.[0];
  if (film) made.film = { seconds: film.durationSec, took: Math.round((Date.now() - began) / 1000), numbers: numbers(path.join(dir, 'data/projects', id, 'exports', path.basename(film.file))) };
  tell('the film', { ...made.film, looked, known: drawer.known() });
  const { scenes } = project();
  let n = 0;
  for (const way of ids) {
    if (drawer.known()[way]) continue;
    looked = {};
    await drawer.closeDrawer();
    process.env.NOSTALGIA_DRAWER = way;
    const start = Date.now();
    const scene = scenes[n % scenes.length];
    n += 1;
    // Drawn anew, although this line has a clip already.
    const file = path.join(dir, 'data/projects', id, 'project.json');
    const p = project();
    const had = p.media?.[scene.id];
    if (had) { had.clips = []; fs.writeFileSync(file, JSON.stringify(p)); }
    await call('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId: scene.id }).catch((err) => tell(`${way}`, err.message));
    let run;
    do { await wait(300); run = (await call('GET', '/api/status')).runs.find((r) => r.projectId === id); } while (run && ['queued', 'running'].includes(run.status) && Date.now() - start < 6 * 60000);
    const clip = project().media?.[scene.id]?.clips?.at(-1);
    tell(way, { known: drawer.known()[way], run: run && { status: run.status, error: run.error }, took: Math.round((Date.now() - start) / 1000), looked, numbers: clip && numbers(path.join(dir, 'data/projects', id, 'media', path.basename(clip.file))) });
  }
  clearInterval(look);
  await drawer.closeDrawer();
  await wait(4000);
  tell('left when it is closed', sh('pgrep -fl "drawer.html|drawer-webkit" ; echo webkit: ; pgrep -fl com.apple.WebKit | head -5; echo end'));
  process.exit(0);
}

if (part === 'left') {
  if (process.argv[3]) {
    process.env.NOSTALGIA_DATA_DIR = `/tmp/left-${process.argv[3]}`;
    process.env.NOSTALGIA_DRAWER = process.argv[3];
    const d = await import(`${ROOT}/src/drawer.js`);
    d.setDoor(9);
    d.openDrawer();
    setInterval(() => {}, 1000);
  } else {
    for (const way of ['chrome', 'edge', 'webkit']) {
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'left', way], { stdio: 'inherit' });
      await wait(7000);
      const count = () => sh('pgrep -f "127.0.0.1:9/drawer.html" | wc -l');
      const open = count();
      child.kill('SIGKILL');
      await wait(8000);
      tell(`when the app falls over: ${way}`, `open ${open}, after its end ${count()}`);
      sh('pkill -9 -f "127.0.0.1:9/drawer.html"');
    }
  }
}

if (part === 'tests') {
  const said = [];
  for (const name of ['drawer', 'server', 'autopilot-engine', 'autopilot-crash', 'inspect', 'mac-test']) {
    const began = Date.now();
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', `test/${name}.test.js`], { encoding: 'utf8', timeout: 9 * 60000, maxBuffer: 5e7 });
    const count = (what) => r.stdout.match(new RegExp(`^# ${what} (\\d+)`, 'm'))?.[1] ?? '?';
    const wrong = r.stdout.split(/^(?=not ok)/m).slice(1).map((t) => t.split('\n').slice(0, 26).join('\n').slice(0, 1500));
    said.push(`${name}: ${count('pass')} passed, ${count('fail')} failed, ${Math.round((Date.now() - began) / 1000)} s${r.error ? `, ${r.error.message}` : ''}`);
    if (wrong.length) tell(`tests ${name}`, wrong.join('\n').slice(0, 5500));
  }
  tell('tests', said.join('\n'));
}
