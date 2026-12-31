// The engine of the Autopilot. It takes one job after the other out of the database and does its steps, and writes down after every step
// what came out of it. So when the app is closed, the Mac goes off or something breaks, it goes on where it was, and what is made stays made.
//
// It never touches the AI models itself: everything heavy goes through the one line in runs.js, where a person always comes first.
//
// A kind of job is registered with its steps, see register(). A step gets what is described at "What a step can do" below.
import path from 'node:path';
import { restAuto, runFor, activeRun, endLook, listRuns, takeTurn } from '../runs.js';
import { answerAsk, asksOf, yesToAll } from '../approval/index.js';
import { orders } from '../approval/redraw.js';
import { canDraw } from '../draw.js';
import { closeDrawer } from '../drawer.js';
import { keepAwake, stopComfy, workClock } from '../local.js';
import { watchMemory } from '../memory.js';
import { dataDir, getProject, saveProject } from '../storage.js';
import { TRIES } from '../tries.js';
import { add, all, canRemember, change, close, edit, isThere, newId, note, now, one, setSetting, setting, together, used } from './db.js';
import { limitsFor, macNow, madeToday, settings, whyWait } from './guard.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const every = () => Number(process.env.NOSTALGIA_PILOT_MS ?? 15000);
const WAITS = [1, 5, 15]; // minutes after the first, second and every later error
const LAST = 60; // minutes that what is being made may still go on after the Autopilot was told to rest
// The town is drawn by the page of the app. A video that lost it isn't tried again and again, it waits, and other work goes on.
const NO_PAGE = 'Goes on when this page is open, because the page draws it'; // while the app can't draw it by itself, see drawer.js
export const minute = () => Number(process.env.NOSTALGIA_PILOT_MINUTE_MS ?? 60000);

// ---------- Kinds of jobs ----------
// { name, light, looks, steps: [{ id, name, says, does(me) } or { id, name, asks(me), back }] }
//   light  true, or the ids of the steps, when the app only draws or joins something for it. That needs much less room than an AI model, see whyWait in guard.js
//   looks  the same for steps in which a model only looks at something that is there. That needs some more room, and is over in a few minutes
//   says   what stands on the page while it does this           does   the work. What it gives is kept, and later steps can read it
//   asks   a question for the person, in Copilot mode only. It may do some work first, so that there is something to look at
//   always whether it is asked in every mode, because only a person can say it
//   back   the step it goes back to after a no, or a function that says which: back(gave), with what the earlier steps gave
//   skip   whether this job doesn't need the step
const kinds = {};
export const register = (kind, about) => { kinds[kind] = about; };
// Gives the next job when nothing waits: { kind, title, wants }, the id of one that it has added, { lacks } with what this Mac needs for it, or null.
let thinksUp = async () => null;
export const whenIdle = (think) => { thinksUp = think; };

// ---------- The state of the engine ----------
// What ends the work on a job without anything being wrong with it. state: how the job is left behind.
class Halt extends Error { constructor(state, text = null, { minutes = null, what = null } = {}) { super(text ?? state); Object.assign(this, { state, text, minutes, what }); } }
// A step found something that an earlier one has to do again.
class Back extends Error { constructor(step, wish) { super(wish); Object.assign(this, { step, wish }); } }
let doing = null; // { id, step, halt, run }: the job that is being worked on
let busy = false;
let timer = null;
let waiting = null; // { what, text, awake }: why nothing happens although something could. awake: it goes on by itself after a while
const held = new Map(); // the id of a job: { what, text } why this Mac can't go on with it, as it was when that was last looked at
let looked = 0; // when somebody last looked at the page while something waited
let closing = false;

export const isOn = () => setting('on', false) === true;
export const emergency = () => setting('emergency', null); // { at }, after somebody pressed the emergency stop
const jobOf = (id) => one('SELECT * FROM jobs WHERE id = ?', id);
const stepOf = (job, name) => one('SELECT * FROM steps WHERE job = ? AND name = ?', job, name);
// What somebody has said yes to in this job, as answer() keeps it, or null. Until the app has finished what it is at work on, nothing of that is written down in their video:
// the job stands in the line for so long, and nothing is made in it any more. asks: the step with the question, and after it comes only "keep".
export const saidIn = (job, asks) => { const row = ['waiting', 'working'].includes(job.state) && [asks, 'keep'].includes(job.step) ? stepOf(job.id, asks) : null; return row?.state === 'done' && row.gave?.yes ? row.gave : null; };
const needJob = (id) => jobOf(String(id)) ?? (() => { throw fail('This job is not there any more.', 404); })();
const setStep = (job, name, values) => {
  if (stepOf(job, name)) change(`UPDATE steps SET ${Object.keys(values).map((n) => `${n} = ?`).join(', ')} WHERE job = ? AND name = ?`, ...Object.values(values), job, name);
  else add('steps', { job, name, state: 'waiting', ...values });
};

// Whatever is on its way when the app starts was cut off. A job that has cut the app off again and again is not started once more.
function goOnAfterRestart() {
  const cut = all("SELECT * FROM jobs WHERE state = 'working'");
  for (const job of cut) {
    const step = job.step && stepOf(job.id, job.step);
    const tries = (step?.tries ?? 0) + 1;
    if (step?.state === 'working') setStep(job.id, job.step, { state: 'waiting', tries, error: 'The app was closed in the middle of it.' });
    const again = tries <= TRIES;
    edit('jobs', job.id, again ? { state: 'waiting', later: null, note: 'Goes on where it was' } : { state: 'failed', error: `The app closed ${tries} times during "${stepName(job)}", so it is not started again by itself.` });
    note(again ? `"${job.title}" goes on where it was when the app closed.` : `"${job.title}" was put aside, because the app closed ${tries} times while it was being made.`, { job: job.id, level: again ? 'info' : 'bad' });
  }
}
const stepName = (job) => kinds[job.kind]?.steps.find((s) => s.id === job.step)?.name ?? job.step;

// Called when the app starts. As long as nobody ever used the Autopilot there is no database, and nothing happens.
export function begin() {
  closing = false;
  if (!canRemember() || !isThere()) return;
  goOnAfterRestart();
  soon();
}
// Called when the app closes. What it is working on goes on the next time.
export function end() {
  closing = true;
  clearTimeout(timer);
  if (!isThere()) return;
  if (doing) {
    doing.halt = new Halt('waiting', 'Goes on when the app is open again');
    if (doing.step) setStep(doing.id, doing.step, { state: 'waiting' });
    edit('jobs', doing.id, { state: 'waiting', note: 'Goes on when the app is open again' });
  }
  close();
}
function soon(ms = 0) {
  clearTimeout(timer);
  if (closing) return;
  timer = setTimeout(turn, ms);
  timer.unref();
}

// ---------- One turn: what can be done now is done ----------
async function turn() {
  if (busy || closing) return;
  busy = true;
  try {
    while (!closing) {
      const job = await nextJob();
      if (!job) break;
      keepAwake(true, 'autopilot');
      await workOn(job);
    }
  } catch (err) {
    console.error(err);
    if (!closing) note(`The Autopilot ran into something: ${err.message}`, { level: 'bad' });
  } finally {
    busy = false;
    keepAwake(goesOn(), 'autopilot');
    if (!closing && isThere() && !emergency()) soon(every());
  }
}
// The app looks at a finished video for some minutes. Whoever wants something else in the same video meanwhile doesn't wait for that: the look rests, and goes on after it.
const MADE_WAY = 'It goes on after what you have pressed.';
function makesWay({ id = null, project }) {
  const at = doing && doing.id !== id && jobOf(doing.id);
  const { looks } = kinds[at?.kind] ?? {};
  if (at?.project && at.project === project && (looks === true || looks?.includes(doing.step))) rests(doing, new Halt('waiting', MADE_WAY), { atOnce: true });
}
// Whether it goes on by itself in a while: it tries again after an error, the memory gets free, or its hours begin. Until then the Mac doesn't
// fall asleep, or one small error in the night would be the end of it.
function goesOn() {
  if (closing || !isThere() || emergency()) return false;
  if (waiting?.awake) return true;
  return all("SELECT origin, wants FROM jobs WHERE state = 'waiting' AND later > ? AND coalesce(note, '') <> ?", now(), NO_PAGE).some((job) => !sleeps(job));
}
// What the Autopilot thought up by itself only goes on while it is on, or when a person has said about just this piece that it shall. What a person
// ordered always does.
const alone = () => isOn() && settings().mode !== 'manual';
export const sleeps = (job) => job.origin !== 'person' && !job.wants.anyway && !alone();
// What stands in the way of one job, or null. step: the one that comes next in it. mac: see macNow.
function whyNotNow(job, mac, { step = kinds[job.kind]?.steps.find((s) => !job.id || stepOf(job.id, s.id)?.state !== 'done')?.id, now = settings(), ...more } = {}) {
  const is = (what) => { const steps = kinds[job.kind]?.[what]; return steps === true || !!steps?.includes(step); };
  return whyWait(now, mac, { light: is('light'), looks: is('looks'), here: job.origin === 'person', ...more });
}
export const heldBy = (id) => held.get(id) ?? null;
// Why a job that is in line doesn't go on, in full sentences, or null when it only waits for its turn. What went wrong the last time comes first: whoever sits in front of it wants to know that,
// and not only when it is tried again.
export function whyItWaits(job) {
  const stays = job.state === 'waiting' ? heldBy(job.id)?.text ?? (job.later ? job.note : null) : null;
  return stays && [job.error, stays].filter(Boolean).map((text) => `${text.replace(/^[a-z]+(?= )/, (word) => word.charAt(0).toUpperCase() + word.slice(1))}${/[.!?]$/.test(text) ? '' : '.'}`).join(' ');
}
// Somebody looks at the page while something waits for room, for the socket or for the night. So it is measured again right away, and not only minutes later.
export function lookAgain() {
  if (!held.size || busy || Date.now() - looked < Math.min(5000, every())) return;
  looked = Date.now();
  for (const id of held.keys()) if (jobOf(id)?.state === 'waiting') edit('jobs', id, { later: null });
  soon();
}
// The next job that may be worked on, or null. What a person started themselves is made before what the Autopilot thought up, and also when
// the Autopilot is off or has made enough for today.
async function nextJob() {
  waiting = null;
  if (!isThere() || emergency()) return null;
  const ready = all("SELECT * FROM jobs WHERE state = 'waiting' AND (later IS NULL OR later <= ?) ORDER BY (origin = 'person') DESC, place", now()).filter((job) => !sleeps(job) && (job.note !== NO_PAGE || canDraw()));
  for (const id of held.keys()) if (jobOf(id)?.state !== 'waiting') held.delete(id);
  if (!ready.length && !alone()) return null;
  const mac = await macNow();
  const waitsFor = (why) => { waiting = { ...why, awake: ['memory', 'hours'].includes(why.what) && mac.plugged !== false }; return null; };
  if (ready.length) {
    // One that is begun comes first. When this Mac has no room for it, something light may still be made. A look that has made way comes after everything else about its video.
    const rest = ready.filter((job) => job.note === MADE_WAY).map((job) => job.project);
    const rank = (job) => (job.note === MADE_WAY ? 2 : job.began ? 0 : rest.includes(job.project) ? 1 : 3);
    const [first, ...others] = [...ready].sort((a, b) => rank(a) - rank(b));
    for (const job of [first, ...others]) {
      const why = whyNotNow(job, mac);
      if (!why) { held.delete(job.id); return job; }
      held.set(job.id, why);
    }
    return waitsFor(held.get(first.id));
  }
  const why = whyWait(settings(), mac);
  // Nothing waits, so something new is thought up. A job that waits for an answer or for its next try comes first.
  if (one("SELECT count(*) AS n FROM jobs WHERE origin = 'pilot' AND state IN ('asking', 'waiting') AND coalesce(note, '') <> ?", NO_PAGE).n) return why ? waitsFor(why) : null;
  const { daily } = settings();
  if (madeToday() >= daily) { if (why) return waitsFor(why); waiting = { what: 'day', text: `${daily === 1 ? 'The one piece' : `All ${daily} pieces`} for today ${daily === 1 ? 'is' : 'are'} made. It goes on after midnight.` }; return null; }
  // held: this Mac has no room for anything heavy. What only has to be put together may be begun all the same.
  const next = await thinksUp(settings(), { held: !!why });
  if (next?.lacks) { waiting = { what: 'tools', text: next.lacks }; return null; }
  const still = next && typeof next !== 'string' ? whyNotNow({ ...next, origin: 'pilot' }, mac) : why;
  if (still) return waitsFor(still);
  return next ? jobOf(typeof next === 'string' ? next : addJob({ ...next, origin: 'pilot' })) : null;
}

// ---------- Working on a job ----------
async function workOn(job) {
  const kind = kinds[job.kind];
  const began = workClock();
  const me = doing = { id: job.id, step: null, halt: null, run: null };
  edit('jobs', job.id, { state: 'working', began: job.began ?? now(), later: null, error: null });
  held.delete(job.id);
  const watch = watchOver(me, began, job.worked);
  try {
    if (!kind) throw Object.assign(new Error('This version of the app doesn\'t know this kind of work.'), { final: true });
    for (let step; (step = kind.steps.find((s) => stepOf(job.id, s.id)?.state !== 'done'));) {
      if (me.halt) throw me.halt;
      const why = whyNotNow(jobOf(job.id), await macNow(), { step: step.id });
      if (why) throw new Halt('waiting', why.text, why);
      try {
        await doStep(me, step);
      } catch (err) {
        if (!(err instanceof Back) || me.halt) throw err;
        note(`Back to "${kind.steps.find((s) => s.id === err.step).name}": ${err.wish}`, { job: job.id });
        sendBack(jobOf(job.id), err.step, err.wish, 'step');
      }
    }
    edit('jobs', job.id, { state: 'done', ended: now(), step: null, note: null });
    note(`"${jobOf(job.id).title}" is finished.`, { job: job.id, level: 'good' });
  } catch (err) {
    if (!closing) leave(me, me.halt ?? err);
  } finally {
    clearInterval(watch);
    doing = null;
    if (!closing) change('UPDATE jobs SET worked = worked + ? WHERE id = ?', (workClock() - began) / 1000, job.id);
  }
}
// How a job is left when its work ends before it is finished.
function leave(me, err) {
  const { id, step } = me;
  const job = jobOf(id);
  if (!job) return; // deleted meanwhile
  if (err instanceof Halt) {
    if (step && stepOf(id, step)?.state === 'working') setStep(id, step, { state: 'waiting' });
    if (err.state === 'waiting' && err.what) held.set(id, { what: err.what, text: err.text });
    edit('jobs', id, { state: err.state, note: err.text, later: err.minutes ? new Date(Date.now() + err.minutes * minute()).toISOString() : null, ...(err.state === 'stopped' && { ended: now() }) });
    return;
  }
  console.error(err);
  // What FFmpeg says names a file with all of its folders. Its name is enough for whoever reads that.
  const says = err.message.split(' ').map((word) => (word.startsWith(dataDir()) ? path.basename(word) : word)).join(' ');
  const tries = (step ? stepOf(id, step)?.tries ?? 0 : 0) + 1;
  if (step) setStep(id, step, { state: 'failed', tries, error: says, ended: now() });
  const { retries } = settings();
  // What is paid for is asked for a second time at most. After that a person decides whether more of it is spent.
  const paid = step && all('SELECT DISTINCT step FROM usage WHERE job = ? AND step LIKE ?', id, `paid/${step}/%`).length > 1;
  const again = !err.final && !paid && tries <= retries;
  const minutes = WAITS[Math.min(tries, WAITS.length) - 1];
  const what = paid && !err.final ? `${says} A paid service was asked twice for it, so nothing more is spent before you say so.` : says;
  const later = new Date(Date.now() + minutes * minute());
  const at = `tries again at ${later.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`; // "in 15 minutes" would still stand there after ten of them
  edit('jobs', id, again ? { state: 'waiting', error: says, later: later.toISOString(), note: `The app ${at}` } : { state: 'failed', error: what, note: null, ended: now() });
  note(again ? `"${job.title}", ${stepName(job)}: ${says} It ${at}.` : `"${job.title}" stopped at "${stepName(job)}": ${what}`, { job: id, level: again ? 'warn' : 'bad' });
}
// While something is being made, the limits are still looked at. What is reached then ends the work after the clip that is being made.
function watchOver(me, began, before) {
  const look = async () => {
    // Whatever is being made may still be finished, but not for ever.
    if (me.halt) { if (workClock() - me.since > LAST * minute()) rests(me, me.halt, { atOnce: true }); return; }
    const { minutes: most, ...rest } = settings();
    const minutes = Math.min(most, jobOf(me.id)?.wants.minutes ?? most); // somebody may allow less for one job
    const why = jobOf(me.id) && whyNotNow(jobOf(me.id), await macNow(), { now: rest, step: me.step, busy: true });
    if (why) rests(me, new Halt('waiting', why.text, why));
    else if ((before + (workClock() - began) / 1000) / 60 > minutes) rests(me, new Halt('paused', `This took longer than the ${minutes} minutes that one piece may take. What is made so far is saved.`));
  };
  const watch = setInterval(() => look().catch(console.error), Math.min(30000, minute() / 2));
  watch.unref();
  return watch;
}
function rests(me, halt, { atOnce = false } = {}) {
  me.since ??= workClock();
  if (!me.halt || atOnce) me.halt = halt;
  me.kill?.();
  restAuto({ atOnce });
}

async function doStep(me, step) {
  const before = stepOf(me.id, step.id);
  me.step = step.id;
  if (step.skip?.(handsOf(me, step))) return setStep(me.id, step.id, { state: 'done', gave: { left: true }, ended: now() });
  if (step.asks && !step.always && settings().mode !== 'copilot') return setStep(me.id, step.id, { state: 'done', gave: { yes: true, by: 'autopilot' }, ended: now() });
  setStep(me.id, step.id, { state: 'working', began: before?.began ?? now(), tries: before?.tries ?? 0, error: null });
  edit('jobs', me.id, { step: step.id, note: step.says ?? step.name });
  const hands = handsOf(me, step);
  if (step.asks) throw new Halt('asking', await step.asks(hands));
  const memory = watchMemory();
  const began = workClock();
  let ended = false;
  try {
    const gave = await step.does(hands);
    // Somebody may have pressed Pause meanwhile. What is finished stays finished all the same, or it would be made a second time afterwards.
    if (closing) throw me.halt;
    setStep(me.id, step.id, { state: 'done', gave: gave ?? null, ended: now(), error: null });
    ended = true;
  } finally {
    const mac = await memory();
    if (!closing) used({ job: me.id, step: `${jobOf(me.id)?.kind}/${step.id}${ended ? '' : ' (not finished)'}`, seconds: (workClock() - began) / 1000, memory: mac?.most ?? null, swap: mac?.swapMost ?? null });
  }
}

// ---------- What a step can do ----------
function handsOf(me, step) {
  const check = () => { if (me.halt) throw me.halt; };
  // What a paid service took is written down at once, so it also counts when the app falls over a second later.
  const limits = () => ({ ...limitsFor(jobOf(me.id)?.wants), took: (cost) => used({ job: me.id, step: `paid/${me.step}/${stepOf(me.id, me.step)?.tries ?? 0}`, seconds: 0, ...cost }) });
  // Whatever comes back from the line of runs, a stop there is no error here.
  const orHalt = async (work) => {
    try {
      return await work;
    } catch (err) {
      if (me.halt) throw me.halt;
      if (err.stopped) throw new Halt('paused', 'You stopped it in the list of videos that are being made.');
      if (err.page) { note(`"${jobOf(me.id).title}" waits, because it can only be drawn here while a page of the app is open.`, { job: me.id, level: 'warn' }); throw new Halt('waiting', NO_PAGE, { minutes: 1 }); }
      throw err;
    }
  };
  return {
    get job() { return jobOf(me.id); },
    // What an earlier step gave.
    gave: (name) => { const row = stepOf(me.id, name); return row?.state === 'done' ? row.gave : null; },
    // What this step has put by so far, so that a restart doesn't cost it.
    get kept() { return stepOf(me.id, step.id)?.gave ?? null; },
    keep: (part) => { check(); setStep(me.id, step.id, { gave: part }); return part; },
    say: (text) => { check(); edit('jobs', me.id, { note: text }); },
    note: (text, more) => note(text, { job: me.id, ...more }),
    set: (values) => edit('jobs', me.id, values),
    check,
    // How often a step was done again, because a person or a later step wanted that, and what should be different.
    turns: (name = step.id) => turnsOf(me.id, name),
    // by: 'person' or 'step', when only one of the two counts.
    wishes: (name = step.id, by = null) => (jobOf(me.id).wants.wishes ?? []).filter((w) => w.step === name && w.text && (!by || w.by === by)).map((w) => w.text),
    // The no of a person that this step is done again for: { text, scenes }, or null. Once it was heard it doesn't count a second time.
    sentBack: () => (jobOf(me.id).wants.wishes ?? []).findLast((w) => w.step === step.id && w.by === 'person' && !w.heard) ?? null,
    heard() { const { wants } = jobOf(me.id); edit('jobs', me.id, { wants: { ...wants, wishes: (wants.wishes ?? []).map((w) => (w.step === step.id ? { ...w, heard: true } : w)) } }); },
    // Has a video worked on. Somebody else may still be busy with it.
    async run(projectId, job) {
      while (activeRun(projectId)) { check(); await new Promise((r) => { setTimeout(r, Math.min(400, every())); }); }
      check();
      // Nothing of somebody's own is drawn, filmed or used any further before they have answered, whatever the Autopilot is set to. What they want to
      // be different is drawn first, and then they are asked about that.
      const asks = () => {
        const made = getProject(projectId);
        const open = made ? asksOf(made) : [];
        const ways = open.filter((a) => a.about === 'way').length;
        if (open.length) throw new Halt('asking', ways ? `Say how ${ways > 1 ? `${ways} of your pictures` : 'your picture'} may be used, before anything is drawn from ${ways > 1 ? 'them' : 'it'}.` : `${open.length > 1 ? `${open.length} pictures wait` : 'A picture waits'} for your yes, beside your originals.`);
      };
      if (orders(getProject(projectId) ?? {}).length) { await orHalt(runFor(projectId, { kind: 'redo', auto: me.id, limits: limits() })); asks(); }
      const ran = await orHalt(runFor(projectId, { ...job, auto: me.id, limits: limits() }));
      asks();
      return ran;
    },
    // Has one of the AI models think, or something else that needs the whole Mac, outside of a video.
    think: (title, work, more) => { check(); return orHalt(takeTurn({ title, auto: me.id, limits: limits(), ...more }, work)); },
    // Goes back to an earlier step, with a reason for it. No step is done more often than anything else that this Mac makes, see tries.js.
    // Whether this job may ask a paid service: 'claude' or 'voice'.
    may: (service) => limitsFor(jobOf(me.id)?.wants).but.includes(service),
    canGoBack: (name) => turnsOf(me.id, name) + 1 < TRIES,
    back(name, wish) { throw new Back(name, wish); },
    pause: (text) => { throw new Halt('paused', text); },
    final: (text) => Object.assign(new Error(text), { final: true }),
  };
}

// ---------- What a person does with it ----------
export function addJob({ kind, title, wants = {}, origin = 'person', experiment = null, project = null }) {
  if (!kinds[kind]) throw fail('unknown work');
  const id = newId();
  const { place } = one('SELECT coalesce(max(place), 0) + 1 AS place FROM jobs');
  add('jobs', { id, kind, title: String(title).slice(0, 120), state: 'waiting', origin, place, project, experiment, wants, made: now() });
  if (origin === 'person') { lift(); makesWay({ project }); soon(); }
  return id;
}
export function turnOn(on) {
  setSetting('on', on === true);
  if (on) {
    note('The Autopilot was started.');
    startAgain();
  } else {
    note('The Autopilot was stopped. It finishes the clip that is being made, and then it rests.');
    for (const job of all("SELECT * FROM jobs WHERE origin <> 'person' AND state NOT IN ('done', 'stopped')")) if (job.wants.anyway) edit('jobs', job.id, { wants: { ...job.wants, anyway: false } });
    if (doing && jobOf(doing.id)?.origin === 'pilot') rests(doing, new Halt('waiting', 'Waits until you start the Autopilot again'));
  }
}
const HALTED = 'Emergency stop. Everything that is made so far is saved.';
// An emergency stop holds until a person wants something again: they start it, order something new, answer a question or let a piece go on. Whoever
// presses such a button gets what stands on it, or it would wait for ever without a word.
const lift = () => { if (emergency()) setSetting('emergency', null); };
// Somebody wants this piece, so it goes on, also while the Autopilot is off.
function wanted(id) {
  lift();
  const { wants } = needJob(id);
  if (!wants.anyway) edit('jobs', id, { wants: { ...wants, anyway: true } });
}
// Everything that the emergency stop has put aside goes on where it was.
export function startAgain() {
  lift();
  for (const { id } of all("SELECT id FROM jobs WHERE state = 'paused' AND note = ?", HALTED)) { wanted(id); edit('jobs', id, { state: 'waiting', note: null }); }
  // Somebody was so quick that the emergency stop is still ending the work. That one goes on as well, once it has ended.
  if (doing?.halt?.text === HALTED) { wanted(doing.id); doing.halt = new Halt('waiting', 'Goes on where it was'); }
  soon();
}
// Everything ends right now. This is written down first, so it also counts when the app is closed or falls over a second later.
export async function stopEverything() {
  setSetting('emergency', { at: now() });
  setSetting('on', false);
  note('Emergency stop. Nothing starts by itself until you start it again.', { level: 'warn' });
  change("UPDATE jobs SET state = 'paused', note = ? WHERE state = 'waiting'", HALTED);
  if (doing) rests(doing, new Halt('paused', HALTED), { atOnce: true });
  restAuto({ atOnce: true });
  await endLook();
  // A video that a person makes goes on, and so does whatever it is made with.
  if (!listRuns().some((r) => r.status === 'running' && !r.auto)) await Promise.all([stopComfy(), closeDrawer()]);
}
export function pauseJob(id) {
  const job = needJob(id);
  if (doing?.id === job.id) rests(doing, new Halt('paused', 'You paused it.'));
  else if (['waiting', 'asking'].includes(job.state)) edit('jobs', job.id, { state: 'paused', note: 'You paused it.' });
}
// A job that is paused or ran into something goes on where it was.
export function goOn(id) {
  const job = needJob(id);
  lift();
  if (!['paused', 'failed', 'waiting'].includes(job.state)) return;
  wanted(id);
  if (job.step && stepOf(job.id, job.step)?.state !== 'done') setStep(job.id, job.step, { state: 'waiting', tries: 0, error: null });
  // After the longest time somebody wants to go on all the same, so it gets that time once more.
  edit('jobs', job.id, { state: 'waiting', later: null, error: null, note: null, ended: null, worked: 0 });
  makesWay(job);
  soon();
}
export function stopJob(id) {
  const job = needJob(id);
  if (doing?.id === job.id) rests(doing, new Halt('stopped', 'You stopped it.'), { atOnce: true });
  else if (!['done', 'stopped'].includes(job.state)) edit('jobs', job.id, { state: 'stopped', note: 'You stopped it.', ended: now() });
}
export function jobFirst(id) {
  const job = needJob(id);
  edit('jobs', job.id, { place: one('SELECT min(place) - 1 AS place FROM jobs').place, later: null });
  soon();
}
// The answer to what a job asks. words: what should be different, after a no. scenes: which ones that is about, or none for all of them.
// pick: what somebody would rather have, the text of another idea with a yes, or the number of another story with a no.
// read: whether they looked at the others before they said yes.
export function answer(id, { yes, words = '', pick = null, read = false, scenes = [] }) {
  const step = kinds[needJob(id).kind]?.steps.find((s) => s.id === jobOf(id).step);
  if (jobOf(id).state !== 'asking' || !step) throw fail('This job doesn\'t wait for an answer.', 409);
  makesWay(jobOf(id));
  if (!step.asks) return answerPictures(jobOf(id), yes === true, words);
  wanted(id);
  const job = jobOf(id);
  const said = String(words).replace(/\s+/g, ' ').trim().slice(0, 500);
  if (yes === true) setStep(job.id, step.id, { state: 'done', gave: { yes: true, by: 'person', words: said, pick, ...(read && { read: true }) }, ended: now() });
  else {
    const gave = (name) => stepOf(job.id, name)?.gave ?? null;
    const [back, about] = [typeof step.back === 'function' ? step.back(gave) : step.back, step.about?.(gave)]; // about: the file that they said it about
    sendBack(job, back ?? step.id, said, 'person', { scenes, ...(pick !== null && { pick }), ...(about && { about }) });
  }
  note(step.told ? step.told({ yes: yes === true, pick, said }) : yes === true ? `Your OK: ${step.name.replace(/^Your OK for /, '')}${pick && !step.always ? `, "${pick}"` : ''}.` : pick !== null ? 'You took another story.' : `You sent it back.${said ? ` You wrote: "${said}"` : ''}`, { job: job.id });
  edit('jobs', job.id, { state: 'waiting', note: null, later: null });
  soon();
}
// What a job asks about is another one now, because somebody has changed it elsewhere. So it goes back to this step by itself, and then asks about that. The same
// when it rests until something is changed, and that has happened.
export function asksAnew(id, name) {
  const job = needJob(id);
  if (!['asking', 'paused', 'failed'].includes(job.state)) return;
  wanted(id);
  sendBack(job, name, '', 'app');
  edit('jobs', id, { state: 'waiting', note: null, later: null, error: null, ended: null });
  soon();
}
// Somebody has said yes elsewhere to what it is about, so nothing in it is left to do.
export function closeJob(id, result) {
  const { title } = needJob(id);
  edit('jobs', id, { state: 'done', step: null, note: null, later: null, error: null, ended: now(), result });
  note(`"${title}" is finished.`, { job: id, level: 'good' });
  soon();
}
// An answer to what waits in the video of this job, see src/approval: to all of it at once.
function answerPictures(job, yes, words) {
  const project = getProject(job.project ?? '');
  const open = project ? asksOf(project) : [];
  if (!open.length) throw fail('This job doesn\'t wait for an answer.', 409);
  if (open.some((a) => a.about === 'way')) throw fail('Open the video and choose there how your picture may be used.', 409);
  let rests = false;
  if (yes) yesToAll(project);
  else for (const { id, choices } of open) if (answerAsk(project, id, { answer: String(words).trim() && choices.includes('change') ? 'change' : 'no', note: words }).rests) rests = true;
  saveProject(project);
  answered(project, { rests });
}
// What somebody was asked about is another one now, because they have changed it themselves, so there is nothing left to answer. The job rests until they go on with
// it, or until they have answered about what was drawn instead. back: the step from which it goes on then, if that isn't the one where it stands.
export const OVER = 'You changed it while it waited for your yes. When it goes on, it is drawn again first.';
export function asksNoMore(id, back = null) {
  if (back) sendBack(needJob(id), back, '', 'app');
  edit('jobs', id, { state: 'paused', note: OVER, ...(back && { step: back }) });
}
// Somebody has answered on the page of the video. After the last answer the job goes on where it was, and first draws what they wanted to be different.
// rests: they want to change something in the video themselves. Then the job waits until they say that it goes on. Gives whether there is such a job.
export function answered(project, { rests = false } = {}) {
  const job = isThere() && (one("SELECT * FROM jobs WHERE project = ? AND state = 'asking'", project.id) ?? one("SELECT * FROM jobs WHERE project = ? AND state = 'paused' AND note = ?", project.id, OVER));
  if (!job || !kinds[job.kind]?.steps.some((s) => s.id === job.step && !s.asks)) return false;
  if (rests || (!asksOf(project).length && project.scenes.some((s) => ['no', 'change'].includes(project.approval?.looks?.[s.id]?.said)))) {
    edit('jobs', job.id, { state: 'paused', note: 'You wanted something else in it. Change it in the video, then press "Go on".' });
    return true;
  }
  if (asksOf(project).length) return true;
  wanted(job.id);
  edit('jobs', job.id, { state: 'waiting', note: null, later: null });
  soon();
  return true;
}
const turnsOf = (id, name) => jobOf(id)?.wants.turns?.[name] ?? 0;
// Everything from this step on is done again.
function sendBack(job, name, wish, by, more = null) {
  const { steps } = kinds[job.kind];
  const from = steps.findIndex((s) => s.id === name);
  together(() => {
    const wants = { ...job.wants, turns: { ...job.wants.turns, [name]: turnsOf(job.id, name) + 1 }, wishes: [...(job.wants.wishes ?? []), ...(wish || more ? [{ step: name, text: wish, by, ...more }] : [])] };
    edit('jobs', job.id, { wants });
    for (const step of steps.slice(from)) if (stepOf(job.id, step.id)) setStep(job.id, step.id, { state: 'waiting', gave: null, tries: 0, error: null, ended: null });
  });
}

// ---------- For the page ----------
export function describeEngine() {
  const run = listRuns().find((r) => r.auto && ['running', 'queued'].includes(r.status));
  return { on: isOn(), emergency: emergency(), working: doing ? { id: doing.id, step: doing.step, stopping: !!doing.halt, run: run ? { step: run.step, done: run.done, total: run.total, secondsLeft: run.secondsLeft, projectId: run.projectId } : null } : null, waiting };
}
export const stepsOf = (kind) => (kinds[kind]?.steps ?? []).map(({ id, name, asks, always }) => ({ id, name, asks: !!asks, always: !!always }));
export const nameOfKind = (kind) => kinds[kind]?.name ?? kind;
// For the tests: waits until nothing is being worked on.
export async function quiet() { while (busy || doing) await new Promise((r) => { setTimeout(r, 5); }); }
