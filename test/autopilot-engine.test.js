// The engine of the Autopilot: steps with checkpoints, tries, limits, questions, the emergency stop, and going on after the app was closed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';

sandbox();
process.env.NOSTALGIA_PILOT_MS = '5';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '20';
const db = await import('../src/autopilot/db.js');
const engine = await import('../src/autopilot/engine.js');
const guard = await import('../src/autopilot/guard.js');
const alone = await import('../src/alone.js');
const { staysAwake } = await import('../src/local.js');
const { dataDir } = await import('../src/storage.js');
const { canPerform } = await import('../src/elevenlabs.js');
const { claudeWrites } = await import('../src/claude.js');

const mac = { free: 200 * guard.GB, disk: 500 * guard.GB, pressure: 'normal', plugged: true, charge: 90, swap: 0, used: 8 * guard.GB, total: 24 * guard.GB };
guard.pretend(mac);
console.error = () => {}; // what goes wrong here is meant to
const job = (id) => db.one('SELECT * FROM jobs WHERE id = ?', id);
const step = (id, name) => db.one('SELECT * FROM steps WHERE job = ? AND name = ?', id, name);
async function until(what, most = 1500) {
  for (const over = Date.now() + most; Date.now() < over;) {
    const now = await what();
    if (now) return now;
    await new Promise((r) => { setTimeout(r, 5); });
  }
  throw new Error('it never happened');
}
const stateIs = (id, state) => until(() => job(id).state === state && !engine.describeEngine().working && job(id));

const log = [];
let does = {}; // what the steps do in this test
engine.register('piece', { name: 'A piece', steps: [
  { id: 'idea', name: 'The idea', does: (me) => { log.push('idea'); return does.idea?.(me) ?? { idea: 'a door' }; } },
  { id: 'ok', name: 'Your OK', asks: () => 'Shall it be made?', back: 'idea' },
  { id: 'film', name: 'Filming', does: (me) => { log.push('film'); return does.film?.(me) ?? { from: me.gave('idea').idea }; } },
] });

test('without the Autopilot there is no database, and opening the app changes nothing', () => {
  engine.begin();
  assert.equal(db.isThere(), false);
  assert.deepEqual(engine.describeEngine(), { on: false, emergency: null, working: null, waiting: null });
  assert.equal(guard.settings().mode, 'manual');
});

test('a job does its steps in order, and each can read what the one before gave', async () => {
  const id = engine.addJob({ kind: 'piece', title: 'One' });
  await stateIs(id, 'done');
  assert.deepEqual(log.splice(0), ['idea', 'film']);
  assert.deepEqual(step(id, 'film').gave, { from: 'a door' });
  assert.equal(step(id, 'ok').gave.by, 'autopilot'); // only Copilot asks
  assert.equal(db.one('SELECT count(*) AS n FROM usage WHERE job = ?', id).n, 2);
  assert.throws(() => engine.addJob({ kind: 'nothing', title: 'x' }), /unknown work/);
});

test('an error is tried again as often as somebody set, what was made before stays, and then a person decides', async () => {
  guard.changeSettings({ retries: 2 });
  let fails = 5;
  does = { film: () => { if (fails-- > 0) throw new Error('the engine fell over'); return { ok: true }; } };
  const id = engine.addJob({ kind: 'piece', title: 'Two' });
  const failed = await stateIs(id, 'failed');
  assert.equal(failed.error, 'the engine fell over');
  assert.deepEqual(log.splice(0), ['idea', 'film', 'film', 'film']); // the idea is not thought up again
  fails = 0;
  engine.goOn(id);
  await stateIs(id, 'done');
  assert.deepEqual(log.splice(0), ['film']);
  assert.ok(db.all("SELECT * FROM events WHERE job = ? AND level = 'warn'", id).length === 2);
  does = {};
});

test('after the app fell over it goes on where it was, but not again and again with what makes it fall over', () => {
  const at = db.now();
  const cut = (id, tries) => {
    db.add('jobs', { id, kind: 'piece', title: id, state: 'working', origin: 'pilot', place: 50, wants: {}, step: 'film', made: at });
    db.add('steps', { job: id, name: 'idea', state: 'done', gave: { idea: 'a hat' } });
    db.add('steps', { job: id, name: 'film', state: 'working', tries, gave: { half: 1 } });
  };
  cut('cut-off', 0);
  cut('falls-over', 3);
  engine.end();
  engine.begin();
  assert.equal(job('cut-off').state, 'waiting');
  assert.deepEqual(step('cut-off', 'film').gave, { half: 1 });
  assert.equal(job('falls-over').state, 'failed');
  assert.match(job('falls-over').error, /4 times during "Filming"/);
});

test('it goes on by itself as soon as the Autopilot is on, and closing the app in the middle loses nothing', async () => {
  let let_ = null;
  does = { film: (me) => new Promise((resolve, reject) => { let_ = () => { try { me.check(); resolve({ half: me.kept }); } catch (err) { reject(err); } }; }) };
  guard.changeSettings({ mode: 'internal' });
  await engine.quiet();
  assert.equal(job('cut-off').state, 'waiting'); // it is off, so nothing that it thought up itself is made
  engine.turnOn(true);
  await until(() => let_);
  assert.equal(job('cut-off').state, 'working');
  engine.end(); // the app closes
  let_();
  await engine.quiet();
  engine.begin();
  assert.equal(job('cut-off').state, 'waiting');
  assert.equal(step('cut-off', 'film').tries, 1); // closing the app is no error, only the time before counts
  does = { film: (me) => ({ half: me.kept }) };
  await stateIs('cut-off', 'done');
  assert.deepEqual(step('cut-off', 'film').gave, { half: { half: 1 } });
  assert.deepEqual(log.splice(0), ['film', 'film']);
  does = {};
});

test('it thinks up its own work up to the limit of the day, and what a person starts is made all the same', async () => {
  guard.changeSettings({ daily: 2 });
  let n = 0;
  engine.whenIdle(async () => ({ kind: 'piece', title: `Own ${(n += 1)}` }));
  await until(() => engine.describeEngine().waiting?.what === 'day');
  await engine.quiet();
  assert.equal(guard.madeToday(), 2); // "cut-off" counts too
  assert.equal(n, 1);
  assert.match(engine.describeEngine().waiting.text, /All 2 pieces for today are made/);
  const id = engine.addJob({ kind: 'piece', title: 'Mine' });
  await stateIs(id, 'done');
  assert.equal(guard.madeToday(), 2);
  engine.whenIdle(async () => null);
  log.length = 0;
});

test('the limits of this Mac stop the work before the next step, and it goes on by itself afterwards', async () => {
  does = { idea: () => { guard.pretend({ ...mac, free: 3 * guard.GB }); return { idea: 'big' }; } };
  const id = engine.addJob({ kind: 'piece', title: 'Big' });
  await until(() => job(id).state === 'waiting' && job(id).note);
  assert.match(job(id).note, /Only 3 GB are free/);
  assert.equal(step(id, 'film'), null);
  guard.pretend(mac);
  await stateIs(id, 'done');
  assert.deepEqual(log.splice(0), ['idea', 'film']);
  does = {};
});

engine.register('light', { name: 'Something light', light: ['draw'], steps: [
  { id: 'draw', name: 'Drawing', does: () => { log.push('draw'); return does.draw?.() ?? {}; } }, { id: 'look', name: 'Looking at it', does: () => { log.push('look'); return {}; } },
] });

test('what is only drawn or put together needs little room, everything else waits and says why, and it is measured again when somebody looks', async () => {
  process.env.NOSTALGIA_PILOT_MINUTE_MS = '100000'; // so nothing goes on by itself while this is looked at
  guard.pretend({ ...mac, free: 19 * guard.GB, plugged: false, pressure: 'full' });
  const heavy = engine.addJob({ kind: 'piece', title: 'Heavy' });
  await until(() => engine.heldBy(heavy));
  assert.match(engine.heldBy(heavy).text, /^Only 19 GB are free on this Mac, and 20 GB should always stay free\./);
  assert.equal(engine.describeEngine().waiting.what, 'disk');
  // A person has ordered this one. Its first step needs no AI model, so it isn't held up by the other one, by the battery or by the memory.
  const light = engine.addJob({ kind: 'light', title: 'Light' });
  await until(() => step(light, 'draw')?.state === 'done' && engine.heldBy(light));
  assert.deepEqual([log.splice(0), job(light).state, engine.heldBy(light).what], [['draw'], 'waiting', 'disk']);
  assert.match(job(light).note, /^Only 19 GB are free/);
  // Somebody looks at the page while there is still too little room, and once more after there is some.
  engine.lookAgain();
  await engine.quiet();
  assert.deepEqual([log.splice(0), job(light).state], [[], 'waiting']);
  guard.pretend(mac);
  await until(() => { engine.lookAgain(); return job(light).state === 'done' && job(heavy).state === 'done'; });
  assert.deepEqual([engine.heldBy(light), engine.heldBy(heavy)], [null, null]);
  log.splice(0);

  // With almost no room left nothing is drawn either.
  guard.pretend({ ...mac, free: 1.9 * guard.GB });
  const last = engine.addJob({ kind: 'light', title: 'Last' });
  await until(() => engine.heldBy(last));
  assert.equal(engine.heldBy(last).text, 'Only 1 GB is free on this Mac, and this needs 2 GB. Make some room first.');
  engine.goOn(last);
  await engine.quiet();
  assert.equal(job(last).state, 'waiting');
  guard.pretend(mac);
  engine.goOn(last); // whoever presses the button again doesn't wait for it either
  await stateIs(last, 'done');
  process.env.NOSTALGIA_PILOT_MINUTE_MS = '20';
  log.splice(0);
});

test('the Mac stays awake as long as the work goes on by itself, and may sleep when it needs a person, a plug or the next day', async () => {
  const is = (awake) => until(() => staysAwake() === awake && !engine.describeEngine().working);
  const says = (what) => until(() => engine.describeEngine().waiting?.what === what);
  await is(false);
  // One small error in the night: it waits a while, and then it tries again.
  process.env.NOSTALGIA_PILOT_MINUTE_MS = '100000';
  let fails = 1;
  does = { film: () => { if (fails-- > 0) throw new Error('the engine fell over'); return { ok: true }; } };
  const id = engine.addJob({ kind: 'piece', title: 'At night' });
  await until(() => /tries again at \d/.test(job(id).note ?? ''));
  const at = new Date(job(id).later).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  assert.equal(engine.whyItWaits(job(id)), `The engine fell over. The app tries again at ${at}.`, 'whoever looks at it reads what went wrong, and not only that it waits');
  db.edit('jobs', id, { later: null }); // "Try it now". This time a file is missing, and its name is enough
  does = { film: () => { if (fails-- > -1) throw new Error(`${path.join(dataDir(), 'projects', 'p1', 'media', 'clip-1.mp4')}: No such file or directory`); return { ok: true }; } };
  await until(() => job(id).state === 'waiting' && /^clip-1\.mp4: No such file or directory\. The app tries again at /.test(engine.whyItWaits(job(id)) ?? ''));
  await is(true);
  process.env.NOSTALGIA_PILOT_MINUTE_MS = '20';
  db.edit('jobs', id, { later: null });
  await stateIs(id, 'done');
  await is(false);
  // Something waits until the memory is free, or for the hour that somebody set. On battery it may sleep.
  const waits = async (pretended, settings, what, awake) => { guard.pretend({ ...mac, ...pretended }); guard.changeSettings(settings); await says(what); await is(awake); };
  guard.pretend({ ...mac, pressure: 'full' });
  const next = engine.addJob({ kind: 'piece', title: 'Later' });
  await waits({ pressure: 'full' }, {}, 'memory', true);
  await waits({ plugged: false }, {}, 'power', false);
  await waits({ free: guard.GB }, {}, 'disk', false);
  const hour = (n) => `${String((new Date().getHours() + n) % 24).padStart(2, '0')}:00`;
  await waits({}, { hours: { from: hour(2), to: hour(4) } }, 'hours', true);
  assert.equal(engine.describeEngine().waiting.awake, true);
  await waits({ plugged: false }, { plugged: false }, 'hours', false);
  guard.pretend(mac);
  guard.changeSettings({ hours: null, plugged: true });
  await stateIs(next, 'done');
  await is(false);
  log.splice(0);
  does = {};
});

test('what stands in the way is said in one sentence', () => {
  const set = guard.settings();
  const at = new Date(2026, 11, 29, 9, 30);
  const why = (change, now, more) => guard.whyWait({ ...set, ...change }, { ...mac, ...now }, { at, ...more })?.what ?? null;
  assert.equal(why({}, {}), null);
  assert.equal(why({}, { free: 19 * guard.GB }), 'disk');
  assert.equal(why({}, { plugged: false }), 'power');
  assert.equal(why({ plugged: false }, { plugged: false }), null);
  assert.equal(why({}, { pressure: 'full' }), 'memory');
  assert.equal(why({}, { pressure: 'full' }, { busy: true }), null); // the work itself fills it
  assert.equal(why({ hours: { from: '22:00', to: '08:00' } }, {}), 'hours');
  assert.equal(why({ hours: { from: '22:00', to: '08:00' } }, {}, { at: new Date(2026, 11, 29, 2, 0) }), null);
  assert.equal(why({ hours: { from: '09:00', to: '17:00' } }, {}), null);
  assert.equal(guard.whyWait({ ...guard.USUAL, hours: { from: '00:30', to: '12:00' } }, mac, { at: new Date(2026, 11, 29, 14, 0) }).text, 'It works from 12:30 AM to 12 PM.');
  assert.equal(why({}, { free: null, plugged: null, pressure: null }), null); // a computer that doesn't say it
  // What the app only draws: two gigabytes, and when a person has ordered it, only those.
  assert.deepEqual([19, 2, 1.9].map((n) => why({}, { free: n * guard.GB }, { light: true })), [null, null, 'disk']);
  assert.deepEqual([why({}, { plugged: false }, { light: true }), why({}, { plugged: false, pressure: 'full' }, { light: true, here: true })], ['power', null]);
  assert.equal(why({ hours: { from: '22:00', to: '08:00' } }, {}, { light: true, here: true }), null);
  assert.equal(why({}, { free: 19 * guard.GB }, { here: true }), 'disk');
  // What a model only looks at: eight gigabytes, and whoever has ordered it doesn't wait for the socket or the night, but always for the memory.
  assert.deepEqual([19, 8, 7.9].map((n) => why({}, { free: n * guard.GB }, { looks: true })), [null, null, 'disk']);
  assert.deepEqual([{}, { here: true }].map((more) => why({ hours: { from: '22:00', to: '08:00' } }, { plugged: false }, { looks: true, ...more })), ['power', null]);
  assert.equal(why({}, { plugged: false, pressure: 'full' }, { looks: true, here: true }), 'memory');
  assert.deepEqual([guard.pressureIn('1\n'), guard.pressureIn('4\n'), guard.pressureIn('')], ['normal', 'full', null]);
  assert.deepEqual(guard.powerIn("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t90%; discharging; 6:32 remaining"), { plugged: false, charge: 90 });
  assert.deepEqual(guard.powerIn("Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t100%; charged; 0:00 remaining"), { plugged: true, charge: 100 });
});

test('settings are checked, longer videos need a yes, and posting can not be switched on', () => {
  assert.throws(() => guard.changeSettings({ mode: 'public' }), /stays switched off/);
  assert.throws(() => guard.changeSettings({ mode: 'other' }), /one of the modes/);
  assert.throws(() => guard.changeSettings({ daily: 'many' }), /number/);
  assert.throws(() => guard.changeSettings({ hours: { from: '25:00', to: '08:00' } }), /from when to when/);
  assert.throws(() => guard.changeSettings({ makes: ['gaming'] }), /at least one/);
  assert.equal(guard.changeSettings({ dollars: 900 }).dollars, 45);
  assert.equal(guard.changeSettings({ dollars: 0 }).dollars, 0);
  assert.equal(guard.changeSettings({ seconds: 60 }).seconds, 8);
  assert.equal(guard.changeSettings({ seconds: 60, long: true }).seconds, 60);
  assert.equal(guard.changeSettings({ long: false }).seconds, 8);
});

test('Copilot waits for an answer, and a no goes back with what should be different', async () => {
  guard.changeSettings({ mode: 'copilot' });
  does = { idea: (me) => ({ idea: me.wishes()[0] ?? 'a door', turn: me.turns() }) };
  const id = engine.addJob({ kind: 'piece', title: 'Asks' });
  const asks = await stateIs(id, 'asking');
  assert.equal(asks.note, 'Shall it be made?');
  engine.answer(id, { yes: false, words: 'something with a   dog' });
  await until(() => job(id).state === 'asking' && step(id, 'idea').gave?.turn === 1);
  assert.equal(step(id, 'idea').gave.idea, 'something with a dog');
  engine.answer(id, { yes: true });
  await stateIs(id, 'done');
  assert.equal(step(id, 'film').gave.from, 'something with a dog');
  assert.throws(() => engine.answer(id, { yes: true }), /doesn't wait/);
  guard.changeSettings({ mode: 'internal' });
  does = {};
  log.length = 0;
});

test('a later step can send the work back, but not for ever', async () => {
  const turns = [];
  does = { film: (me) => { turns.push(me.turns('idea')); if (me.canGoBack('idea')) me.back('idea', 'it is boring'); return { turns: me.turns('idea') }; } };
  const id = engine.addJob({ kind: 'piece', title: 'Back' });
  await stateIs(id, 'done');
  assert.deepEqual(turns, [0, 1, 2]);
  assert.deepEqual(log.splice(0), ['idea', 'film', 'idea', 'film', 'idea', 'film']);
  does = {};
});

test('one piece may not take longer than somebody set', async () => {
  guard.changeSettings({ minutes: 10 });
  db.setSetting('settings', { ...guard.settings(), minutes: 0.0005 });
  does = { film: (me) => new Promise((resolve, reject) => { const look = setInterval(() => { try { me.check(); } catch (err) { clearInterval(look); reject(err); } }, 2); }) };
  const id = engine.addJob({ kind: 'piece', title: 'Slow' });
  const paused = await stateIs(id, 'paused');
  assert.match(paused.note, /longer than/);
  guard.changeSettings({ minutes: 60 });
  does = {};
  engine.goOn(id);
  await stateIs(id, 'done');
  log.length = 0;
});

test('the emergency stop ends everything at once, survives closing the app, and only a person starts again', async () => {
  let started = 0;
  does = { film: (me) => new Promise((resolve, reject) => { started += 1; const look = setInterval(() => { try { me.check(); } catch (err) { clearInterval(look); reject(err); } }, 2); }) };
  const [now, later] = ['Now', 'Later'].map((title) => engine.addJob({ kind: 'piece', title }));
  await until(() => started);
  await engine.stopEverything();
  await engine.quiet();
  assert.deepEqual([job(now).state, job(later).state], ['paused', 'paused']);
  assert.match(job(now).note, /Emergency stop/);
  assert.equal(engine.isOn(), false);
  engine.end();
  engine.begin();
  const extra = engine.addJob({ kind: 'piece', title: 'Extra', origin: 'pilot' });
  await new Promise((r) => { setTimeout(r, 60); });
  assert.equal(started, 1);
  assert.equal(job(extra).state, 'waiting');
  assert.ok(engine.emergency());
  does = {};
  engine.turnOn(true);
  for (const id of [now, later, extra]) await stateIs(id, 'done');
  assert.equal(engine.emergency(), null);
  assert.equal(step(now, 'idea').gave.idea, 'a door');
  log.length = 0;
});

test('what a person orders, answers or lets go on after an emergency stop is made, and nothing else', async () => {
  does = {};
  guard.changeSettings({ mode: 'copilot' });
  const asks = engine.addJob({ kind: 'piece', title: 'Asks' });
  await stateIs(asks, 'asking');
  guard.changeSettings({ mode: 'manual' });
  // The emergency stop in the middle of a piece.
  const halted = async (title) => {
    does = { film: (me) => new Promise((resolve, reject) => { const look = setInterval(() => { try { me.check(); } catch (err) { clearInterval(look); reject(err); } }, 2); }) };
    const id = engine.addJob({ kind: 'piece', title });
    await until(() => engine.describeEngine().working?.id === id && engine.describeEngine().working.step === 'film');
    await engine.stopEverything();
    await engine.quiet();
    assert.equal(job(id).state, 'paused');
    does = {};
    return engine.emergency() && id;
  };
  const first = await halted('First');
  // Something new. It would have waited for ever, and in Manual there was not even a button to start it again.
  await stateIs(engine.addJob({ kind: 'piece', title: 'New' }), 'done');
  assert.deepEqual([engine.emergency(), engine.isOn(), job(first).state], [null, false, 'paused'], 'the Autopilot stays off, and so does what the emergency stop has put aside');
  assert.ok(await halted('Another'));
  engine.answer(asks, { yes: true });
  await stateIs(asks, 'done');
  assert.ok(await halted('And another'));
  engine.goOn(first);
  await stateIs(first, 'done');
  // Or everything at once, also without the Autopilot being on.
  assert.ok(await halted('The last one'));
  engine.startAgain();
  await until(() => !db.all("SELECT id FROM jobs WHERE state IN ('waiting', 'working', 'paused')").length);
  assert.deepEqual([engine.emergency(), engine.isOn()], [null, false]);
  log.length = 0;
});

test('a piece that the Autopilot thought up waits while it is off, until a person says that just this one shall go on', async () => {
  does = {};
  const [one, other] = ['One of its own', 'Another one'].map((title) => engine.addJob({ kind: 'piece', title, origin: 'pilot' }));
  await new Promise((r) => { setTimeout(r, 60); });
  assert.deepEqual([one, other].map((id) => [job(id).state, engine.sleeps(job(id))]), [['waiting', true], ['waiting', true]]);
  engine.goOn(one);
  await stateIs(one, 'done');
  assert.deepEqual([job(other).state, engine.sleeps(job(other)), engine.isOn()], ['waiting', true, false], 'the other one still waits');
  // Whoever stops the Autopilot means this one, too.
  does = { film: (me) => new Promise((resolve, reject) => { const look = setInterval(() => { try { me.check(); } catch (err) { clearInterval(look); reject(err); } }, 2); }) };
  engine.goOn(other);
  await until(() => engine.describeEngine().working?.step === 'film');
  engine.turnOn(false);
  assert.match((await stateIs(other, 'waiting')).note, /Waits until you start the Autopilot again/);
  assert.equal(engine.sleeps(job(other)), true);
  engine.stopJob(other);
  log.length = 0;
});

test('whoever starts it again while the emergency stop is still ending the work finds that work going on', async () => {
  let started = 0;
  // It takes a moment until everything has ended, like a program that has to be closed.
  does = { film: (me) => new Promise((resolve, reject) => { started += 1; const look = setInterval(() => { try { me.check(); } catch (err) { clearInterval(look); setTimeout(() => reject(err), 40); } }, 2); }) };
  const id = engine.addJob({ kind: 'piece', title: 'Quick' });
  await until(() => started);
  await engine.stopEverything();
  assert.equal(job(id).state, 'working');
  does = {};
  engine.turnOn(true);
  await stateIs(id, 'done');
  engine.turnOn(false);
  log.length = 0;
});

test('a paused job waits for a person, and a stopped one is over', async () => {
  does = { film: (me) => new Promise((resolve, reject) => { const look = setInterval(() => { try { me.check(); } catch (err) { clearInterval(look); reject(err); } }, 2); }) };
  const id = engine.addJob({ kind: 'piece', title: 'Paused' });
  await until(() => engine.describeEngine().working?.step === 'film');
  engine.pauseJob(id);
  assert.equal((await stateIs(id, 'paused')).note, 'You paused it.');
  engine.goOn(id);
  await until(() => engine.describeEngine().working?.step === 'film');
  engine.stopJob(id);
  assert.equal((await stateIs(id, 'stopped')).note, 'You stopped it.');
  does = {};
  log.length = 0;
});

test('the look at a finished video makes way for what a person wants in that video, and goes on after it', async () => {
  let looks = 0;
  const untilHalted = (me) => new Promise((resolve, reject) => { const look = setInterval(() => { try { me.check(); } catch (err) { clearInterval(look); reject(err); } }, 2); });
  engine.register('seen', { name: 'A look', looks: true, steps: [{ id: 'look', name: 'Look at it', does: (me) => { log.push('look'); looks += 1; return looks < 3 ? untilHalted(me) : { ok: true }; } }] });
  engine.register('scene of it', { name: 'A scene', steps: [{ id: 'make', name: 'Make it', does: () => { log.push('make'); return {}; } }, { id: 'yes', name: 'Your yes', always: true, asks: () => 'Is it right?' }] });
  const look = engine.addJob({ kind: 'seen', title: 'The film', project: 'p1' });
  await until(() => engine.describeEngine().working?.id === look);
  // What is ordered for another video waits for its turn.
  const other = engine.addJob({ kind: 'piece', title: 'Another video', project: 'p2' });
  const scene = engine.addJob({ kind: 'scene of it', title: 'Scene 3', project: 'p1' });
  await until(() => log.length === 3 && engine.describeEngine().working?.id === look);
  assert.deepEqual([job(scene).state, job(look).state, job(other).state, log.join()], ['asking', 'working', 'waiting', 'look,make,look'], 'while the scene waits for an answer, the app goes on looking');
  // The answer comes first as well.
  engine.answer(scene, { yes: true });
  await stateIs(other, 'done');
  assert.deepEqual([job(scene).state, job(look).state, job(look).note, log.splice(0).join()], ['done', 'done', null, 'look,make,look,look,idea,film']);
});

test('what gets finished while somebody presses Pause is not made a second time', async () => {
  let finish = null;
  does = { idea: () => new Promise((resolve) => { finish = resolve; }) };
  const id = engine.addJob({ kind: 'piece', title: 'Nearly there' });
  await until(() => finish);
  engine.pauseJob(id);
  finish({ idea: 'a lamp' });
  await stateIs(id, 'paused');
  assert.deepEqual([step(id, 'idea').state, step(id, 'idea').gave.idea, step(id, 'film')], ['done', 'a lamp', null]); // the next step waits
  engine.goOn(id);
  await stateIs(id, 'done');
  assert.deepEqual(log.splice(0), ['idea', 'film']);
  // When it was the last step, the whole piece is finished.
  does = { film: () => new Promise((resolve) => { finish = resolve; }) };
  finish = null;
  const last = engine.addJob({ kind: 'piece', title: 'At the very end' });
  await until(() => finish);
  await engine.stopEverything();
  finish({ made: true });
  await stateIs(last, 'done');
  assert.ok(engine.emergency());
  engine.turnOn(true);
  engine.turnOn(false);
  does = {};
  log.length = 0;
});

test('nothing can be spent inside of the work of the Autopilot, and what a person starts is not held back', async () => {
  fs.mkdirSync(process.env.NOSTALGIA_DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'claude.json'), JSON.stringify({ key: 'sk-ant-made-up-for-this-test-1234', on: true, limitUsd: 5 }));
  assert.equal(claudeWrites(), true);
  const inside = (limits) => alone.withLimits(limits, async () => { await new Promise((r) => { setTimeout(r, 1); }); let why = null; try { alone.mayGoOnline('voice'); } catch (err) { why = err.message; } return { claude: claudeWrites(), voice: canPerform(), why }; });
  assert.deepEqual(await inside(guard.limitsNow()), { claude: false, voice: false, why: 'the Autopilot only uses what is free' });
  guard.changeSettings({ claude: true, dollars: 5 });
  assert.deepEqual(guard.limitsNow().but, ['claude']);
  assert.equal((await inside(guard.limitsNow())).claude, true);
  db.used({ step: 'story', seconds: 1, dollars: 4.9 }); // with this the next script could go past the limit
  assert.deepEqual(guard.limitsNow().but, []);
  assert.match(guard.limitsNow().why, /limit of the Autopilot for this month/);
  assert.equal((await inside(null)).claude, true);
  // One job can be started with the voice of somebody's plan, and another one with nothing that is paid for.
  assert.deepEqual([{}, { voice: true }, { free: true }, { free: true, voice: true }].map((wants) => guard.limitsFor(wants).but), [[], ['voice'], [], ['voice']]);
  guard.changeSettings({ claude: false, dollars: 0 });
  // What a paid service says that it took counts for the month, also when the step after it doesn't work.
  const before = guard.spentThisMonth();
  let hopeless = true;
  engine.register('pays', { name: 'Pays', steps: [{ id: 'one', name: 'One', does: (me) => me.think('Asking', () => { alone.itTook({ dollars: 0.12 }); alone.itTook({ credits: 40 }); throw hopeless ? me.final('It did not work.') : new Error('It did not work.'); }) }] });
  const more = () => { const after = guard.spentThisMonth(); return [Math.round((after.dollars - before.dollars) * 100), after.credits - before.credits]; };
  await stateIs(engine.addJob({ kind: 'pays', title: 'Pays' }), 'failed');
  assert.deepEqual(more(), [12, 40]);
  // An error is tried again up to three times, but what is paid for only once more.
  hopeless = false;
  const again = await stateIs(engine.addJob({ kind: 'pays', title: 'Pays again' }), 'failed');
  assert.deepEqual(more(), [36, 120]);
  assert.match(again.error, /asked twice.*before you say so/);
});

test('a damaged database is put aside, and the Autopilot goes on with a new one', async () => {
  engine.turnOn(false);
  await engine.quiet();
  engine.end();
  const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'autopilot.sqlite');
  for (const more of ['-wal', '-shm']) fs.rmSync(file + more, { force: true });
  fs.writeFileSync(file, 'this is no database at all, and it is long enough to be looked at'.repeat(40));
  engine.begin();
  assert.equal(guard.settings().mode, 'manual');
  assert.equal(db.one('SELECT count(*) AS n FROM jobs').n, 0);
  assert.ok(fs.readdirSync(process.env.NOSTALGIA_DATA_DIR).some((f) => f.startsWith('autopilot.sqlite.damaged-')));
  engine.end();
});
