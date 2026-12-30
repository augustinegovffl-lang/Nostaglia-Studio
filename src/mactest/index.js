// The test of this Mac: one button, and the app shows on this very Mac what it can do and what it can't. It makes a video all by itself, is ended
// in the middle of it like in a crash, is stopped by the emergency stop, breaks a scene and repairs it, and finds mistakes that were put in on
// purpose, see stations.js. What comes out is one report for the person, and for Claude, who can't see this Mac.
//
// It has the only turn in the queue while it runs, so no video of the person is made next to it. It works with a second copy of the app that has a
// folder of its own, see second.js. Every station is written down when it is done, so a test that was stopped goes on where it was.
import fs from 'node:fs';
import path from 'node:path';
import { GB, macNow } from '../autopilot/guard.js';
import { bringExam } from '../inspect/exam.js';
import { probe } from '../film.js';
import { stopComfy, workClock } from '../local.js';
import { watchMemory } from '../memory.js';
import { listRuns, restEyes, takeTurn } from '../runs.js';
import { readJson, writeJson } from '../storage.js';
import { FFMPEG, run as execute } from '../video.js';
import { plainPath } from './here.js';
import { describeProof } from './proof.js';
import * as second from './second.js';
import { STATIONS } from './stations.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
class Stopped extends Error { stopped = true; }
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
// In the tests of the app the waiting of the test goes faster.
const pace = () => Number(process.env.NOSTALGIA_MACTEST_PACE) || 1;

const sentence = (text) => { const s = plainPath(text); return s.charAt(0).toUpperCase() + s.slice(1); };
const FILE = () => path.join(second.testDir(), 'result.json');
const SHOWN = () => path.join(second.testDir(), 'shown');
export const lastTest = () => readJson(FILE(), null);
function change(edit) {
  const now = lastTest();
  edit(now);
  writeJson(FILE(), now);
}
let at = null; // while it runs: { id, step, run }
let plan = STATIONS;
// For the tests of the app: other, quicker stations. Null brings back the real ones.
export const pretendStations = (some) => { plan = some ?? STATIONS; };

// ---------- What a station can do ----------
function helper(id, run, lows) {
  const station = (edit) => change((r) => { edit(r.stations[id] ??= { notes: [], facts: {}, shown: [] }); });
  const check = () => { if (run.stopping) throw new Stopped('The test was stopped.'); };
  const t = {
    check,
    say: (text) => { check(); if (at) at.step = text; run.step = `Testing this Mac: ${text}`; },
    note: (name, ok, says = '', more = {}) => { check(); station((s) => { s.notes = [...s.notes.filter((n) => n.name !== name), { name, ok: ok === true, says: sentence(says), ...more }]; }); },
    left: (name, says) => station((s) => { s.notes.push({ name, ok: null, says: sentence(says) }); }),
    fact: (name, value) => station((s) => { s.facts[name] = value; }),
    has: (other) => !!lastTest().stations[other]?.state,
    also: (other) => helper(other, run, lows),
    // For what is tried out within another station: this much stays, also when the rest is stopped.
    over: () => station((s) => { s.state = stateOf(s); }),
    keep: (name, value) => change((r) => { r.kept[name] = value; }),
    kept: (name) => lastTest().kept[name],
    lows: () => ({ low: lows.now, first: lastTest().first }),
    dir: (name) => { const dir = path.join(second.testDir(), 'work', name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); return dir; },
    onStop: (stop) => { run.kill = () => { stop?.(); second.end(); }; },
    child: (child) => { run.kill = () => { child?.kill('SIGKILL'); second.end(); }; },
    async rest(s) { for (const until = Date.now() + (s * 1000) / pace(); Date.now() < until;) { check(); await wait(50); } },
    // Asks again and again until there is an answer that counts.
    async until(ask, { minutes, what, every = 1000 }) {
      for (const began = workClock(); ;) {
        check();
        const said = await ask();
        if (said) return said;
        if (workClock() - began > minutes * 60000) throw new Error(`${what}, not even after ${minutes} minutes.`);
        await wait(Math.max(20, every / pace()));
      }
    },
    // One thing with its time and its memory. An error in it is a result, and the rest is tried all the same.
    async try(name, work) {
      t.say(name);
      const [began, stop] = [workClock(), watchMemory()];
      let said;
      try {
        said = await work();
      } catch (err) {
        if (run.stopping || err.stopped) { stop(); throw new Stopped('The test was stopped.'); }
        said = { ok: false, says: err.message };
      } finally {
        t.onStop();
      }
      const most = (await stop())?.most ?? null;
      t.note(name, said?.ok ?? true, said?.says ?? said ?? '', { took: Math.round((workClock() - began) / 100) / 10, memory: most });
    },
    // Work on a video of the second copy, until it is over.
    async runs(project, body, { minutes }) {
      await second.call('POST', `/api/projects/${project}/runs`, body);
      const over = await t.until(async () => { const r = (await second.call('GET', '/api/status')).runs.find((x) => x.projectId === project); if (r?.step && r.status === 'running') t.say(r.step); return r && !['queued', 'running'].includes(r.status) && r; }, { minutes, what: 'It was not finished' });
      if (over.status !== 'done') throw new Error(over.error || 'It was stopped.');
    },
    // A small picture for the report: the file itself, or some moments of a film next to each other.
    async show(says, file, moments = null) {
      fs.mkdirSync(SHOWN(), { recursive: true });
      const name = `${id}-${(lastTest().stations[id]?.shown ?? []).length + 1}.jpg`;
      const long = moments ? (await probe(file)).seconds : 0;
      const inputs = moments ? moments.flatMap((share) => ['-ss', (long * share).toFixed(2), '-i', file]) : ['-i', file];
      const each = `scale=${moments ? 240 : 420}:-2`;
      const how = moments ? ['-filter_complex', `${moments.map((_, i) => `[${i}:v]${each}[p${i}]`).join(';')};${moments.map((_, i) => `[p${i}]`).join('')}hstack=inputs=${moments.length}`] : ['-vf', each];
      await execute(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', ...inputs, ...how, '-frames:v', '1', '-q:v', '5', path.join(SHOWN(), name)]);
      station((s) => { s.shown.push({ says, file: name }); });
    },
    async film(says, file) {
      fs.mkdirSync(SHOWN(), { recursive: true });
      await execute(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-vf', 'scale=360:-2', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', path.join(SHOWN(), `${id}.mp4`)]);
      station((s) => { s.film = { says, file: `${id}.mp4` }; });
    },
  };
  return t;
}

// ok: all of it was so. part: some of it. bad: nothing, or it broke off. left: it could not be tried.
function stateOf({ notes, error }) {
  const said = notes.filter((n) => n.ok !== null);
  if (error || (said.length && said.every((n) => !n.ok))) return said.some((n) => n.ok) ? 'part' : 'bad';
  return !said.length ? 'left' : said.every((n) => n.ok) ? 'ok' : 'part';
}

// ---------- The whole test ----------
const FULL = { full: 2, tight: 1, normal: 0 };
function watchMac(lows) {
  const look = async () => {
    const mac = await macNow();
    const low = lows.now;
    const most = (a, b) => (b === null || b === undefined ? a ?? null : a === null || a === undefined ? b : Math.max(a, b));
    Object.assign(low, { used: most(low.used, mac.used), swap: most(low.swap, mac.swap), free: Math.min(low.free ?? Infinity, mac.free), total: mac.total, full: low.full || FULL[mac.pressure] === 2 });
    if (at) lows.station = { ...lows.station, [at.id]: most(lows.station?.[at.id], mac.used) };
  };
  const timer = setInterval(() => look().catch(() => {}), 5000);
  timer.unref();
  return () => clearInterval(timer);
}

async function work(run) {
  await second.endForgotten();
  await stopComfy();
  await restEyes(true);
  const lows = { now: { ...lastTest().low } };
  const stopLooking = watchMac(lows);
  try {
    for (const { id, within, needs = [], does } of plan) {
      const had = lastTest().stations[id];
      if (within) { if (!had && lastTest().stations[within]) change((r) => { r.stations[id] = { notes: [], facts: {}, shown: [], state: 'left', error: null, says: `It did not come to that, because "${nameOf(within)}" broke off.` }; }); continue; }
      if (had?.state) continue;
      const lacks = needs.find((n) => !lastTest().kept.project && n === 'video');
      if (lacks) { change((r) => { r.stations[id] = { notes: [], facts: {}, shown: [], state: 'left', says: `Not tried, because "${nameOf(lacks)}" did not give a finished video.` }; }); continue; }
      change((r) => { r.stations[id] = { notes: [], facts: {}, shown: [], began: new Date().toISOString() }; });
      at = { id, step: 'It begins', run };
      run.kill = () => second.end();
      const began = workClock();
      let error = null;
      try {
        await does(helper(id, run, lows));
      } catch (err) {
        if (run.stopping || err.stopped) {
          // This one begins once more when the test goes on. What was tried out within it and is over stays.
          change((r) => { delete r.stations[id]; for (const s of plan.filter((x) => x.within === id && !r.stations[x.id]?.state)) delete r.stations[s.id]; });
          throw new Stopped('The test was stopped.');
        }
        console.error(err);
        error = `${err.message}${err.message.includes('last words') ? '' : ` (The last words of the app: ${second.lastWords(400)})`}`;
      }
      change((r) => {
        for (const s of [id, ...plan.filter((x) => x.within === id).map((x) => x.id)]) {
          const mine = r.stations[s];
          if (!mine) continue;
          if (s === id) Object.assign(mine, { error: error && plainPath(error), took: Math.round((workClock() - began) / 1000), most: lows.station?.[id] ?? null });
          mine.state = stateOf(mine);
        }
        r.low = lows.now;
      });
    }
    await second.close();
    takeAlong();
    change((r) => { r.state = 'done'; r.ended = new Date().toISOString(); });
  } catch (err) {
    await second.end();
    change((r) => { r.state = 'stopped'; });
    if (!(run.stopping || err.stopped)) throw err;
  } finally {
    at = null;
    stopLooking();
    fs.rmSync(path.join(second.testDir(), 'work'), { recursive: true, force: true });
    restEyes(false);
  }
}
const nameOf = (id) => plan.find((s) => s.id === id).name;

// What the test found out about this Mac helps the app itself: how long pictures and clips take here, how sharp it can film, and how Gemma did
// in its test with known stories. Only where the app doesn't know it yet. Which browser can draw without a window is always taken along, because
// the test has just tried all of them.
function takeAlong() {
  for (const name of ['timings.json', 'sizes.json', 'drawer.json']) {
    const [from, to] = [path.join(second.copyDir(), name), path.join(path.dirname(second.testDir()), name)];
    if (fs.existsSync(from) && (!fs.existsSync(to) || name === 'drawer.json')) fs.copyFileSync(from, to);
  }
  try { bringExam(path.join(second.copyDir(), 'autopilot.sqlite')); } catch (err) { console.error(err); }
}

// fresh: from the beginning. Otherwise a test that was stopped goes on.
export function startTest({ fresh = false } = {}) {
  if (at || listRuns().some((r) => !r.projectId && r.title === TITLE)) throw fail('The test is running already.', 409);
  const last = lastTest();
  if (fresh || !last || last.state === 'done') {
    // What the last test has made is only good for the last test.
    fs.rmSync(second.testDir(), { recursive: true, force: true });
    writeJson(FILE(), { began: new Date().toISOString(), ended: null, state: 'running', stations: {}, kept: {}, low: {}, first: null });
  } else change((r) => { r.state = 'running'; });
  takeTurn({ title: TITLE, alone: true }, async (run) => {
    if (!lastTest().first) { const now = await macNow(); change((r) => { r.first = now; }); }
    await work(run);
  }).catch((err) => { if (!err.stopped) console.error(err); if (lastTest()?.state === 'running') change((r) => { r.state = 'stopped'; }); });
}
const TITLE = 'The test of this Mac';
export function stopTest() {
  const run = at?.run;
  if (!run) throw fail('The test is not running.', 409);
  run.stopping = true;
  run.kill?.();
}
// The app was closed in the middle of it, or it fell over.
export async function wakeTest() {
  await second.endForgotten();
  if (lastTest()?.state === 'running' && !at) change((r) => { r.state = 'stopped'; });
}

export function describeTest() {
  const r = lastTest();
  const mine = (s) => r?.stations[s.id];
  const all = plan.map((s) => ({ id: s.id, name: s.name, about: s.about, yours: s.yours === true, minutes: s.minutes ?? null, state: at?.id === s.id || (s.within && at?.id === s.within && !mine(s)?.state) ? (mine(s)?.notes?.length || !s.within ? 'working' : 'waiting') : mine(s)?.state ?? 'waiting', step: at?.id === s.id ? at.step : null, says: mine(s)?.says ?? null, error: mine(s)?.error ?? null, notes: mine(s)?.notes ?? [], took: mine(s)?.took ?? null, film: mine(s)?.film ? { says: mine(s).film.says, url: `/files/mac-test/${mine(s).film.file}` } : null }));
  // Of the one that runs, the time that it had already doesn't come again.
  const spent = (s) => (at?.id === s.id && mine(s)?.began ? Math.min(s.minutes - 1, (Date.now() - new Date(mine(s).began)) / 60000) : 0);
  const left = Math.ceil(plan.filter((s) => s.minutes && !mine(s)?.state).reduce((n, s) => n + s.minutes - spent(s), 0));
  const yours = all.filter((s) => s.yours);
  const waits = listRuns().find((x) => !x.projectId && x.title === TITLE && x.status === 'queued');
  return {
    state: r?.state ?? null, began: r?.began ?? null, ended: r?.ended ?? null, waits: !!waits, stations: all, left, minutes: plan.reduce((n, s) => n + (s.minutes ?? 0), 0),
    counted: { ok: yours.filter((s) => s.state === 'ok').length, of: yours.length, tried: yours.filter((s) => !['waiting', 'left', 'working'].includes(s.state)).length },
    // What stands at the top: the first-person film, and as long as there is none the first video.
    film: ['film', 'video'].map((id) => all.find((s) => s.id === id)?.film).find(Boolean)?.url ?? null, saved: r?.saved ?? null, proof: describeProof(all),
  };
}
// The same in a few words, for the card under "Now".
export function testInShort() {
  const { state, waits, stations, left, counted, saved } = describeTest();
  const now = stations.find((s) => s.state === 'working' && s.step);
  return { state, waits, name: now?.name ?? null, step: now?.step ?? null, left, counted, saved };
}
// Somebody has the report now, so nothing asks for it any more.
export const reportSaved = () => change((r) => { if (r.state === 'done') r.saved = new Date().toISOString(); });
export const testRuns = () => at !== null;
export const shownFile = (name) => path.join(SHOWN(), path.basename(name));
export { GB };
