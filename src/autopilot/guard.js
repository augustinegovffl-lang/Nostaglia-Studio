// What the Autopilot may do right now: what somebody has set, whether this Mac has room for more work, and what was made and spent so
// far. Nothing here starts or stops anything. It says what stands in the way, in one sentence.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lacksForAi, WAYS } from '../animate/index.js';
import { TEST_SECONDS } from '../beginning.js';
import { claudeStatus, claudeWrites } from '../claude.js';
import { drawsAlone } from '../drawer.js';
import { engineStatus } from '../local.js';
import { swapUsed, usedMemory } from '../memory.js';
import { dataDir } from '../storage.js';
import { isThere, one, setting, setSetting } from './db.js';
import { everybody, whyNotOwn } from './own.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const GB = 2 ** 30;

// ---------- What somebody has set ----------
// manual     nothing starts by itself. Experiments that somebody starts in the AI Lab are still made.
// copilot    thinks up and makes one piece at a time, and waits for a yes at every important step
// internal   does all of it alone, up to the limits, and keeps everything on this Mac
// public     there is nothing behind it, and it can't be switched on
export const MODES = {
  manual: { name: 'Manual', about: 'You decide everything. The Autopilot starts nothing by itself.' },
  copilot: { name: 'Copilot', about: 'The app suggests and makes, and waits for your OK after the idea, the story and the pictures.' },
  internal: { name: 'Internal Autopilot', about: 'The app thinks up, makes, checks and repairs videos alone, and saves them only on this Mac.' },
  public: { name: 'Public Autopilot', about: 'Posting to YouTube, Instagram or TikTok. Not built, and locked.', locked: true },
};
// daily: finished pieces a day that it starts by itself. retries: how often a step that ran into an error is tried again. minutes: how long
// one piece may be worked on. keepFree: gigabytes that always stay free. seconds: how long a piece is. long: whether a piece may be longer
// than a test. dollars: what may be spent in a month. claude, voice: whether paid services may be asked at all. way, who: how somebody's own characters are
// brought to life, and which of them play, see own.js. madeUp: somebody has said that none of them is a real person. only: 'film' when nothing is begun by itself
// but the scenes of the film that somebody has a direction for, see directed.js, or 'all'. What a person orders is made in both cases.
export const USUAL = {
  mode: 'manual', daily: 2, retries: 3, minutes: 180, keepFree: 20, plugged: true, hours: null, seconds: 8, long: false, dollars: 0, claude: false, voice: false,
  makes: ['cartoon', 'cinematic', 'pov'], wish: '', lab: true, way: 'manual', who: null, madeUp: false, only: 'film',
};
const MOST = { daily: 10, retries: 5, minutes: 720, keepFree: 500, dollars: 45 };
const LEAST = { daily: 1, retries: 0, minutes: 10, keepFree: 5, dollars: 0 };
const LONGEST = 75;

export const settings = () => ({ ...USUAL, ...setting('settings', {}) });
export function changeSettings(change) {
  const now = settings();
  const next = { ...now };
  for (const [key, most] of Object.entries(MOST)) {
    if (change[key] === undefined) continue;
    const n = Number(change[key]);
    if (change[key] === null || change[key] === '' || !Number.isFinite(n)) throw fail('Type a number.');
    next[key] = Math.min(most, Math.max(LEAST[key], key === 'dollars' ? Math.round(n * 100) / 100 : Math.round(n)));
  }
  for (const key of ['plugged', 'long', 'claude', 'voice', 'lab', 'madeUp']) if (change[key] !== undefined) next[key] = change[key] === true;
  if (change.mode !== undefined) {
    if (!Object.hasOwn(MODES, change.mode)) throw fail('Choose one of the modes.');
    if (MODES[change.mode].locked) throw fail('Posting videos is not built and stays switched off.', 403);
    next.mode = change.mode;
  }
  if (change.hours !== undefined) {
    const time = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (change.hours !== null && !(time.test(change.hours?.from) && time.test(change.hours?.to) && change.hours.from !== change.hours.to)) throw fail('Choose from when to when it may work.');
    next.hours = change.hours && { from: change.hours.from, to: change.hours.to };
  }
  if (change.makes !== undefined) {
    const makes = [...new Set(Array.isArray(change.makes) ? change.makes : [])].filter((id) => Object.hasOwn(CAN_MAKE, id));
    if (!makes.length) throw fail('Choose at least one kind of video.');
    next.makes = makes;
  }
  if (change.only !== undefined) {
    if (!['film', 'all'].includes(change.only)) throw fail('Choose what it works on.');
    next.only = change.only;
  }
  if (change.way !== undefined) {
    if (!Object.hasOwn(WAYS, change.way)) throw fail('Choose one of the three ways.');
    next.way = change.way;
  }
  if (change.who !== undefined) { const all = everybody().map((p) => p.id); next.who = Array.isArray(change.who) ? all.filter((id) => change.who.includes(id)) : null; }
  if (change.wish !== undefined) next.wish = String(change.wish).replace(/\s+/g, ' ').trim().slice(0, 500);
  if (change.seconds !== undefined) next.seconds = Math.round(Number(change.seconds)) || TEST_SECONDS;
  // Without a yes to longer videos a piece is a test of a few seconds.
  next.seconds = next.long ? Math.min(LONGEST, Math.max(TEST_SECONDS, next.seconds)) : TEST_SECONDS;
  setSetting('settings', next);
  return next;
}
// The kinds of video that it can make without a person. page: its pictures are drawn by a page and not painted, see draw.js. look: the style of a new one
// when nobody chose another. The others have a usual one of their own, see modes.js. own: with somebody's own characters, see own.js. name: when it has
// another one than the mode of the page.
export const CAN_MAKE = { cartoon: {}, cinematic: {}, pov: {}, town: { page: true, look: 'town' }, scenes: { own: true, name: 'My own characters' } };
// Whether the page draws the pictures of it. Somebody's own files are drawn, unless the AI thinks the whole video up.
export const drawnHere = (mode, way = settings().way) => CAN_MAKE[mode]?.page === true || (CAN_MAKE[mode]?.own === true && way !== 'ai');
// Whether somebody has to leave the page open for it. Once the app has shown that it can draw by itself, nobody has to.
export const needsPage = (mode, way) => drawnHere(mode, way) && drawsAlone() !== 'yes';

// What this Mac needs for such a video and doesn't have, in one sentence, or null. written: its story is there already, so nobody writes one.
// This is said before anything begins, or somebody would wait for an hour and then read that a story did not hold up.
export async function whyNotHere(mode, { written = false, wants = {} } = {}) {
  const now = settings();
  const way = wants.way ?? now.way;
  const own = CAN_MAKE[mode]?.own === true;
  const nobody = own && whyNotOwn({ who: now.who, way, madeUp: now.madeUp || wants.madeUp === true, star: wants.star });
  if (nobody) return nobody;
  const { missing, writer } = await engineStatus();
  // What is put together from files needs no picture model and no writer. Filming it needs the video model.
  const lacks = own && way === 'hybrid' ? await lacksForAi() : drawnHere(mode, way) ? missing.filter((what) => what === 'FFmpeg') : [...missing];
  if (!written && !(own && way !== 'ai') && !writer && !(claudeWrites() && limitsFor(wants).but.includes('claude'))) lacks.push('the AI writer (Gemma 3)');
  return lacks.length ? `This can't be made yet. Missing on this Mac: ${lacks.join(', ')}.` : null;
}

// ---------- This Mac ----------
const ask = (command, args) => new Promise((resolve) => { execFile(command, args, { timeout: 5000 }, (err, out) => resolve(err ? '' : out)); });
// The three levels of the system itself, which the Activity Monitor shows as green, yellow and red.
export const pressureIn = (text) => ({ 1: 'normal', 2: 'tight', 4: 'full' }[text.trim()] ?? null);
export const powerIn = (text) => ({ plugged: /from 'AC Power'/.test(text) ? true : /from 'Battery Power'/.test(text) ? false : null, charge: Number(/(\d+)%/.exec(text)?.[1] ?? NaN) || null });
let macSays = null; // what the tests put here instead
export const pretend = (mac) => { macSays = mac; };
export async function macNow() {
  if (macSays) return { ...macSays };
  let dir = dataDir();
  while (!fs.existsSync(dir)) dir = path.dirname(dir);
  const { bavail, blocks, bsize } = fs.statfsSync(dir);
  const mac = process.platform === 'darwin';
  const [level, swap, power, memory] = mac ? await Promise.all([
    ask('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_vm_pressure_level']), ask('/usr/sbin/sysctl', ['-n', 'vm.swapusage']), ask('/usr/bin/pmset', ['-g', 'batt']), ask('/usr/bin/vm_stat', []),
  ]) : ['', '', '', ''];
  return { free: bavail * bsize, disk: blocks * bsize, pressure: pressureIn(level), swap: swapUsed(swap), used: mac ? usedMemory(memory) : os.totalmem() - os.freemem(), total: os.totalmem(), ...powerIn(power) };
}

// ---------- What stands in the way ----------
const minutesOf = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
// "11 PM" for "23:00".
const clock = (time) => { const [h, m] = [Math.floor(minutesOf(time) / 60), minutesOf(time) % 60]; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`; };
// "22:00 to 08:00" goes past midnight.
export function isWithin({ from, to }, at) {
  const now = at.getHours() * 60 + at.getMinutes();
  const [a, b] = [minutesOf(from), minutesOf(to)];
  return a < b ? now >= a && now < b : now >= a || now < b;
}
// Why no work may go on right now: { what, text, minutes }, or null. minutes: when it is worth asking again. busy: something is being made,
// which fills the memory, so then that is no reason. light: the app only draws or joins something for it, see the kinds of jobs in engine.js. That writes some
// megabytes and starts no AI model. looks: a model looks at something that is there already, for some minutes. It writes just as little, but its memory may lie on the
// disk for a while. here: a person has ordered it, so they sit right there, and something light or a look waits for neither the socket nor the night.
const [LIGHT, LOOKS] = [2, 8]; // gigabytes
export function whyWait({ keepFree, plugged, hours }, mac, { at = new Date(), busy = false, light = false, looks = false, here = false } = {}) {
  const [free, needs] = [Math.floor(mac.free / GB), Math.min(light ? LIGHT : looks ? LOOKS : keepFree, keepFree)];
  if (mac.free != null && mac.free < needs * GB) return { what: 'disk', text: `Only ${free} GB ${free === 1 ? 'is' : 'are'} free on this Mac, and ${light || looks ? `this needs ${needs} GB. Make some room first.` : `${needs} GB should always stay free. Make some room, or change that number.`}`, minutes: 5 };
  if (light && here) return null;
  const now = looks && here;
  if (!now && plugged && mac.plugged === false) return { what: 'power', text: 'It goes on when the Mac is plugged in.', minutes: 1 };
  if (!now && hours && !isWithin(hours, at)) return { what: 'hours', text: `It works from ${clock(hours.from)} to ${clock(hours.to)}.`, minutes: 1 };
  if (!busy && mac.pressure === 'full') return { what: 'memory', text: 'The memory of this Mac is full right now, so it waits until other apps need less.', minutes: 2 };
  return null;
}

const startOf = (what, at = new Date()) => (what === 'day' ? new Date(at.getFullYear(), at.getMonth(), at.getDate()) : new Date(at.getFullYear(), at.getMonth(), 1)).toISOString();
export const madeToday = (at) => (isThere() ? one("SELECT count(*) AS n FROM jobs WHERE state = 'done' AND origin = 'pilot' AND kind <> 'scene' AND ended >= ?", startOf('day', at)).n : 0);
export const spentThisMonth = (at) => (isThere() ? one('SELECT coalesce(sum(dollars), 0) AS dollars, coalesce(sum(credits), 0) AS credits FROM usage WHERE at >= ?', startOf('month', at)) : { dollars: 0, credits: 0 });

// What a job may ask for, see alone.js. As long as nobody allowed it, nothing that costs money or credits.
// What one job may use. free: somebody wants it to use only what is free, whatever the settings allow. voice: somebody has started this one
// with the voice of their ElevenLabs plan, whose credits are paid for already (elevenlabs.js stops before they run out).
export const limitsFor = ({ free = false, voice = false } = {}) => limitsNow({ ...settings(), ...(free && { dollars: 0, claude: false, voice: false }), ...(voice && { voice: true }) });
export function limitsNow({ dollars, claude, voice } = settings()) {
  const room = claude && dollars - spentThisMonth().dollars >= claudeStatus().mostUsd;
  return {
    why: claude && !room ? 'the spending limit of the Autopilot for this month is reached' : 'the Autopilot only uses what is free',
    but: [room && 'claude', voice && 'voice'].filter(Boolean),
  };
}
