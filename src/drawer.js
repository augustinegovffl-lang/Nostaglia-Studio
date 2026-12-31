// The 3D films, such as In This Town, are drawn by a page, because a browser can use the graphics chip, see draw.js. When no page of the app is
// open, the app opens one by itself, in a browser without a window. So such a video can be made overnight, and nobody has to leave a tab open.
//
// Which browser that is differs from Mac to Mac. Chrome, Edge and Brave can work without a window, and every Mac has the engine of Safari
// inside, which a small script opens, see scripts/drawer-webkit.js. Each one has to show that it can draw here with the graphics chip. As soon as
// one has finished a scene, the app always draws that way, because a page that nobody looks at is slowed down. What doesn't work is left alone for
// a while, and when nothing works, the video waits for an open page as it did before.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { endAll, familyIn, programs } from './ends.js';
import { workClock } from './local.js';
import { dataDir, readJson, writeJson } from './storage.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const isMac = process.platform === 'darwin';
const HELLO_MS = () => Number(process.env.NOSTALGIA_DRAWER_MS) || 45000; // how long a browser may take until its page speaks
const REST_MS = () => Number(process.env.NOSTALGIA_DRAWER_REST_MS) || 90000; // without anything to draw it is closed, because it needs a lot of memory
const STUCK_MS = () => Number(process.env.NOSTALGIA_DRAWER_STUCK_MS) || 240000; // no picture for so long in the middle of a scene
const HOUR = 3600 * 1000;
const FALLS = 3; // so often in a row it may fall over
const SLOW = /swiftshader|llvmpipe|softpipe|software|basic render/i; // drawn by the processor alone, which takes hours

// ---------- The browsers ----------
const folder = (id) => path.join(dataDir(), 'drawer', id);
// Nothing of the person's own browser is used: it has a folder of its own, and is told not to call home. The pipe is there so that it ends by
// itself when the app is gone. Without a window Chrome draws with the processor alone, unless it is told to use the graphics chip.
const chrome = (id, name, program, as = id) => ({
  id, name, as,
  start: (url) => spawn(program, [
    '--headless=new', `--user-data-dir=${folder(id)}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update',
    '--disable-domain-reliability', '--disable-default-apps', '--no-pings', '--mute-audio', '--window-size=420,320', '--force-color-profile=srgb', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--password-store=basic', '--use-mock-keychain', '--remote-debugging-pipe', ...(isMac ? ['--enable-gpu'] : ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']), url,
  ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] }),
});
const CHROMES = [['chrome', 'Google Chrome'], ['edge', 'Microsoft Edge'], ['brave', 'Brave Browser'], ['chromium', 'Chromium'], ['vivaldi', 'Vivaldi']];
const webkit = { id: 'webkit', name: 'Safari\'s engine', as: 'webkit', start: (url) => spawn('/usr/bin/osascript', ['-l', 'JavaScript', path.join(ROOT, 'scripts', 'drawer-webkit.js'), url], { stdio: ['ignore', 'ignore', 'pipe'] }) };
function onThisMac() {
  if (!isMac) return [];
  const found = CHROMES.flatMap(([id, name]) => {
    const program = ['/Applications', path.join(os.homedir(), 'Applications')].map((dir) => path.join(dir, `${name}.app`, 'Contents', 'MacOS', name)).find((file) => fs.existsSync(file));
    return program ? [chrome(id, name, program)] : [];
  });
  return [...found, ...(fs.existsSync('/usr/bin/osascript') ? [webkit] : [])];
}
// NOSTALGIA_DRAWER, for the tests: 'off', or which ones may be tried, with commas between them. That is the name from above, or the program of a
// browser of the family of Chrome. as: how one of them alone is asked for in this way.
export function waysHere() {
  const asked = process.env.NOSTALGIA_DRAWER;
  if (!asked) return onThisMac();
  if (asked === 'off') return [];
  return asked.split(',').flatMap((what) => (what.includes('/') ? [chrome(path.basename(what).toLowerCase(), path.basename(what), what, what)] : onThisMac().filter((w) => w.id === what)));
}

// ---------- What has worked here ----------
// For each way: ok, what draws there, and drew: how fast it was when it finished a scene. until: how long it is left alone.
const FILE = () => path.join(dataDir(), 'drawer.json');
const PID = () => path.join(dataDir(), 'drawer.pid');
export const known = () => readJson(FILE(), {});
const learn = (id, what) => { const had = known(); writeJson(FILE(), { ...had, [id]: { drew: had[id]?.drew ?? null, ...what, at: new Date().toISOString() } }); };
// The fastest one first, then the others in the order from above.
function usable() {
  const all = known();
  const speed = (w) => all[w.id]?.drew?.speed ?? 0;
  return waysHere().filter((w) => all[w.id]?.ok !== false || Date.now() > all[w.id].until).sort((a, b) => speed(b) - speed(a));
}
// Whether 3D films can be drawn here while no page of the app is open. 'yes': that was done here before. 'maybe': there is a way that nobody has
// tried yet. 'no': only an open page can do it.
export function drawsAlone() {
  if (door === null) return 'no';
  const all = known();
  const ways = usable();
  return ways.some((w) => all[w.id]?.drew) ? 'yes' : ways.length ? 'maybe' : 'no';
}
// All ways of this Mac and what is known about them, for the letter to Claude and for the test of this Mac.
export const describeDrawer = () => { const all = known(); return waysHere().map(({ id, name }) => ({ id, name, ...all[id] })); };

// ---------- One of them at a time ----------
let door = null; // the port of the app
let mine = null; // { way, key, child, page, hello, asked, timer, said }
const falls = {}; // how often in a row one has fallen over
export const setDoor = (port) => { door = port; };
export const drawerIsOpen = () => mine !== null;
export const isDrawer = (page) => mine !== null && mine.page === page;
// What draw.js knows: gone(page) tells it that this page won't come back, and seen(page) says when the last picture of the shot came that this
// page draws, or null.
let hooks = { gone: () => {}, seen: () => null };
export const knowsDrawing = (some) => { hooks = some; };

// Opens the browser that is most likely to work here. Does nothing when one is open already, or when there is none.
export function openDrawer() {
  if (mine || door === null) return;
  const [way] = usable();
  if (!way) return;
  // One that was stopped hard, for example when the Mac ran out of power, has left a lock in its folder. On another network the Mac has another name, and then the
  // next one would think that somebody else uses the folder on another computer, and close at once.
  try { fs.rmSync(folder(way.id), { recursive: true, force: true, maxRetries: 3 }); } catch { /* it opens with what is there */ }
  fs.mkdirSync(folder(way.id), { recursive: true });
  const me = mine = { way, key: crypto.randomUUID(), child: null, page: null, hello: null, asked: workClock(), timer: null, said: '' };
  try {
    me.child = way.start(`http://127.0.0.1:${door}/drawer.html?key=${me.key}`);
  } catch (err) { return void gone(me, err.message); }
  if (me.child.pid) fs.writeFileSync(PID(), String(me.child.pid));
  me.child.stderr?.on('data', (d) => { me.said = (me.said + d).slice(-600); });
  for (const pipe of me.child.stdio.slice(3)) pipe.on('error', () => {}).resume?.();
  me.child.once('error', (err) => gone(me, err.message));
  me.child.once('exit', () => gone(me, 'It closed by itself.'));
  me.timer = setInterval(() => {
    const seen = hooks.seen(me.page);
    if (seen !== null) {
      me.asked = workClock(); // building the whole town takes a while, and then nothing comes from it
      if (workClock() - seen > STUCK_MS()) gone(me, 'It stopped in the middle of a scene.');
    } else if (!me.hello && workClock() - me.asked > HELLO_MS()) gone(me, 'Its page never answered.');
    else if (me.hello && workClock() - me.asked > REST_MS()) closeDrawer();
  }, 500);
  me.timer.unref();
}
// It ended, or it has to. why: what kept it from drawing. sure: trying it again would not help. One that has worked before is only left alone for
// an hour, because then the Mac was just too busy.
function gone(me, why, { sure = false } = {}) {
  if (mine !== me) return;
  mine = null;
  clearInterval(me.timer);
  const { id, name } = me.way;
  const worked = !!known()[id]?.drew;
  falls[id] = (falls[id] ?? 0) + 1;
  if (sure || (!me.hello && !worked) || falls[id] >= FALLS) {
    learn(id, { ok: false, name, why: [why, me.said.trim().split('\n').pop()].filter(Boolean).join(' ').slice(0, 300), until: Date.now() + (worked ? HOUR : 7 * 24 * HOUR) });
    falls[id] = 0;
  }
  end(me);
  hooks.gone(me.page);
}
async function end({ child, way }) {
  fs.rmSync(PID(), { force: true });
  if (child?.pid) { try { endAll([child.pid, ...familyIn(await programs(), child.pid)]); } catch { child.kill('SIGKILL'); } }
  // Its folder has nothing that anybody needs again.
  setTimeout(() => { if (mine?.way.id !== way.id) fs.rmSync(folder(way.id), { recursive: true, force: true, maxRetries: 3 }); }, 1500).unref();
}
export function closeDrawer() {
  const me = mine;
  if (!me) return Promise.resolve();
  mine = null;
  clearInterval(me.timer);
  return end(me);
}

// The app fell over while one was open. It is ended when the app opens again.
export async function endForgottenDrawer() {
  if (mine || !fs.existsSync(PID())) return;
  const pid = Number(fs.readFileSync(PID(), 'utf8'));
  const all = await programs();
  if (pid > 1 && all.some((p) => p.pid === pid && p.command.includes('/drawer.html?key='))) endAll([pid, ...familyIn(all, pid)]);
  fs.rmSync(PID(), { force: true });
}

// ---------- What its page says ----------
// Right after it has opened. chip: what draws there. Gives whether it may go on.
export function hello({ key, chip, agent = '' }) {
  const me = mine;
  if (!me || me.key !== key) return false;
  const why = !chip ? 'It can\'t draw in 3D here.' : SLOW.test(chip) && !process.env.NOSTALGIA_DRAWER_SLOW ? `It would draw without the graphics chip (${String(chip).slice(0, 80)}), which takes hours.` : null;
  if (why) { gone(me, why, { sure: true }); return false; }
  learn(me.way.id, { ok: true, name: me.way.name, chip: String(chip).slice(0, 160), agent: String(agent).slice(0, 200), seconds: Math.round((workClock() - me.asked) / 100) / 10 });
  Object.assign(me, { hello: true, asked: workClock() });
  return true;
}
// Every question of its page comes with its key. Gives false for the page of one that was closed already.
export function drawerAsks(key, page) {
  if (mine?.key !== key) return false;
  mine.page = page;
  return true;
}
// Its page has finished a shot. From now on it is the first choice.
export function drawerDrew(page, { pictures, seconds, width, height }) {
  if (!isDrawer(page)) return;
  const { id } = mine.way;
  falls[id] = 0;
  const round = (x) => Math.round(x * 10) / 10;
  const drew = { pictures, width, height, each: round(pictures / Math.max(0.1, seconds)), speed: round((pictures * width * height) / 1e6 / Math.max(0.1, seconds)) }; // each: pictures a second, speed: millions of points a second
  if (!known()[id]?.drew || pictures >= known()[id].drew.pictures) learn(id, { ...known()[id], ok: true, drew });
}
// Its page could not draw a shot. When it has never finished one here, that is the fault of the browser, and another one gets the shot.
export function drawerFailed(page, message) {
  if (!isDrawer(page) || known()[mine.way.id]?.drew) return false;
  gone(mine, `It could not draw: ${message}`, { sure: true });
  return true;
}
