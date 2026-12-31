// Videos with somebody's own characters: what their files can do, which meetings come out of a library, who may play, and what the AI models are told about
// them. Nothing is drawn here, whole videos are made in own-films.test.js. Everybody in it is made of boxes or of a few lines of code, see own-library.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ownLibrary } from './own-library.js';

const { bring: bringIn, call, ok, add, dir, painted } = await ownLibrary(test);
const { cutIn } = await import('../src/animate/convert.js');
const { canShow, showLooks } = await import('../src/animate/looks.js');
const { meetingsWith, putBefore, putTogether, whyNoMeeting } = await import('../src/animate/meetings.js');
const { ideasPrompt, ownIdeas, readIdeas } = await import('../src/autopilot/ideas.js');
const { finished } = await import('../src/autopilot/learning.js');
const { bring, knownMove, mayPlay, moveAsBefore, whoPlays, whyNotOwn, whyNotPlay, whyNotThis } = await import('../src/autopilot/own.js');
const { draw } = await import('../src/autopilot/sparks.js');
const { choicesFor, likenessOf } = await import('../src/autopilot/taste.js');
const { createComposite, usualAsset } = await import('../src/composite/film.js');
const { opening } = await import('../src/inspect/findings.js');
const { newIn } = await import('../src/inspect/stage.js');
const { needProfile, profileDir, saveProfile } = await import('../src/library.js');
const { kindIn } = await import('../src/record.js');
const { asInKit } = await import('../src/shelf.js');
const { newId, saveProject } = await import('../src/storage.js');
const { checkScript } = await import('../src/story/index.js');
const { checkPlan } = await import('../public/composite/check.js');
const { meet, MEETINGS, roomToTurn, skillsOf, whyNotMeet } = await import('../public/composite/meetings.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { toPictureFrom } = await import('../public/composite/moves.js');
const { endsOf, eyesOf: eyesAt, tiltAt, TIMES, whereOf } = await import('../public/composite/you.js');
const { usedTo } = await import('../public/composite/dark.js');

const who = await add('moss', 'elias', 'betsy', 'lamp');
const file = (name) => asInKit(needProfile(who[name]), usualAsset(needProfile(who[name])));
const change = (id, more) => { const p = { ...needProfile(id), ...more }; saveProfile(p); return p; };
// Everything of one meeting in a new video.
async function put(star, wanted, side) {
  const project = await createComposite({ title: star.name });
  const { bad } = await putTogether(project, { ...wanted, ...(side && { side }) });
  return { project, bad };
}

test('nobody has to do more than their own file can', () => {
  const can = (name, more = {}) => Object.keys(MEETINGS).filter((id) => !whyNotMeet(id, { star: file(name), ...more }));
  assert.deepEqual(can('moss'), ['comes', 'leaves', 'waits', 'stops', 'passes', 'finds']);
  assert.deepEqual(can('elias'), ['waits', 'stops', 'finds'], 'a flat drawing would slide, so there the viewer goes');
  assert.deepEqual(can('moss', { other: file('lamp') }).filter((id) => MEETINGS[id].with), ['brings', 'kneels']);
  assert.deepEqual(can('moss', { other: file('moss') }).filter((id) => MEETINGS[id].with), ['kneels', 'both'], 'two who can look at each other, and nobody is picked up');
  assert.deepEqual(can('betsy', { type: 'vehicle' }), ['rolls']);
  // What is handed over is small, whoever gets it is seen from close by, and no engine runs with a lamp.
  assert.match(whyNotMeet('brings', { star: file('elias'), other: file('lamp') }), /a small thing that you can carry, and a file of the other one that is sharp from close by/);
  assert.equal(whyNotMeet('brings', { star: { ...file('elias'), height: 2400 }, other: file('lamp') }), null);
  assert.ok(whyNotMeet('brings', { star: file('moss'), other: { ...file('lamp'), tall: 0.9 } }));
  const fuel = (name) => !whyNotMeet('fuels', { star: file('betsy'), type: 'vehicle', other: { ...file('lamp'), from: { name, type: 'prop' } } });
  for (const name of ['Red can', 'can', 'Old canister', 'Gas can', 'Spare battery']) assert.ok(fuel(name), name);
  for (const name of ['Old lamp', 'Oil lamp', 'Trash can', 'Watering can', 'Candle', 'Pecan pie']) assert.ok(!fuel(name), name);
  assert.deepEqual(['Red can', 'Spare battery', 'Old lamp'].map((name) => skillsOf({ from: { name } }).pours), [true, false, false], 'nothing runs out of a battery');
  assert.match(whyNotMeet('comes', { star: file('elias') }), /can't do that/);
  assert.match(whyNotMeet('rolls', { star: file('moss') }), /something that drives/);
  assert.match(whyNotMeet('waits', { star: file('betsy'), type: 'vehicle' }), /for a character/);
  assert.match(whyNotMeet('kneels', { star: file('moss') }), /one of your things/);
  assert.match(whyNotMeet('both', { star: file('moss') }), /second character/);
  assert.match(whyNotMeet('toString', { star: file('moss') }), /no such meeting/);
  assert.equal(skillsOf(file('elias')).busy, false);
});

test('without a place nothing can happen, and the app says so', async () => {
  assert.match(whyNoMeeting(needProfile(who.moss)), /no place yet/);
  assert.deepEqual(meetingsWith(needProfile(who.moss)), []);
  const { status, body } = await call('POST', '/api/autopilot/jobs', { mode: 'scenes' });
  assert.equal(status, 409);
  assert.match(body.error, /no place yet/);
  who.hill = (await add('hill')).hill;
  assert.equal(whyNoMeeting(needProfile(who.moss)), null);
});

test('in every meeting everybody stands right, from both sides', async () => {
  Object.assign(who, await add('pebble', 'juggler', 'can'));
  const seen = new Set();
  for (const name of ['moss', 'elias', 'betsy', 'pebble', 'juggler']) {
    const star = needProfile(who[name]);
    const all = meetingsWith(star, { cast: ['moss', 'pebble', 'elias'].map((n) => needProfile(who[n])), before: [] });
    for (const { put: wanted, text } of all) {
      for (const side of [1, -1]) {
        const { project, bad } = await put(star, wanted, side);
        const what = `${text} (${side}, ${wanted.meeting})`;
        // What somebody holds in the hand is seen from so close that hardly any picture is sharp there.
        const { handed } = MEETINGS[wanted.meeting];
        const wrong = (c) => checkPlan(planOf(project, c)).found.filter((f) => !handed || f.kind !== 'soft');
        assert.ok(handed ? bad < 3 : bad === 0, `${what}: ${bad}`);
        assert.equal(project.scenes.length, 2, what);
        const long = project.scenes.reduce((n, s) => n + s.durationSec, 0);
        assert.ok(handed ? long >= 8 && long < 10 : long === 8, `${what}: ${long} s`);
        assert.ok(project.scenes.every((s) => cutIn(s.durationSec).length === 1), 'the video AI can film each of them in one clip');
        for (const s of project.scenes) {
          assert.ok(s.visual.includes(star.name) || /Both|stands there/.test(s.visual), s.visual);
          assert.doesNotMatch(`${s.visual} ${s.narration}`, /undefined|\{|\bN\b|\bM\b/);
          assert.ok(s.composite.things.some((t) => t.asset && project.kit[t.asset]), what);
          assert.deepEqual(wrong(s.composite), [], what);
        }
        assert.equal(project.title, `${star.name} ${MEETINGS[wanted.meeting].name[0].toLowerCase()}${MEETINGS[wanted.meeting].name.slice(1)}`);
      }
      seen.add(wanted.meeting);
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(MEETINGS).sort(), 'every one of them can happen with these five and their things');
  change(who.juggler, { game: 'Lantern Quest' }); // stays out of the other tests
});

test('a flat picture whose eyes somebody has marked notices the viewer, and another one is never said to', async () => {
  Object.assign(who, await add('wren', 'robin'));
  const [wren, robin] = ['wren', 'robin'].map((name) => needProfile(who[name]));
  assert.equal(whyNotMeet('both', { star: file('wren'), other: file('elias') }), whyNotMeet('comes', { star: file('elias') }), 'a drawing without marked eyes can\'t look at anybody');
  const all = meetingsWith(wren, { cast: [robin], before: [] });
  assert.deepEqual(all.map((m) => m.put.meeting).sort(), ['both', 'finds', 'stops', 'waits']);
  const of = (id) => all.find((m) => m.put.meeting === id);
  assert.match(of('waits').text, /When I come closer, Wren notices me\./);
  assert.match(meetingsWith(needProfile(who.elias), { before: [] }).find((m) => m.put.meeting === 'waits').text, /^Elias stands there all alone and waits, until I stand right in front of Elias\./);
  // To one side first, then at the viewer, and from close by from the beginning on.
  const eyesOf = (project) => project.scenes.map((s) => s.composite.things.map((t) => t.eyes));
  const both = { t: 0, x: 0, y: 0 };
  for (const side of [1, -1]) {
    const { project } = await put(wren, of('waits').put, side);
    assert.deepEqual(eyesOf(project), [[{ keys: [{ t: 0, x: 0.8 * side, y: 0.15 }, { ...both, t: 3.4 }], blinks: true }], [{ keys: [both], blinks: true }]]);
    // From the car it is seen to look to one side, and it notices the viewer once they stand outside.
    const { eyes } = (await put(wren, of('stops').put, side)).project.scenes[0].composite.things[0];
    assert.deepEqual([Math.sign(eyes.keys[0].x), eyes.keys[1]], [side, { ...both, t: 3.9 }]);
    const two = await put(wren, of('both').put, side);
    assert.equal(two.bad, 0);
    // Whoever stands on the left looks to the right, at the other one.
    for (const t of two.project.scenes[0].composite.things) assert.equal(Math.sign(t.eyes.keys[0].x), -Math.sign(t.keys[0].side));
    assert.deepEqual(eyesOf(two.project)[1], [{ keys: [both], blinks: true }, { keys: [both], blinks: true }]);
  }
  const { project } = await put(needProfile(who.elias), meetingsWith(needProfile(who.elias), { before: [] })[0].put);
  assert.ok(eyesOf(project).flat().every((e) => e === undefined));
  for (const p of [wren, robin]) await ok('DELETE', `/api/library/${p.id}`); // put aside for the other tests
});

test('the viewer picks something up and hands it over, in one go', async () => {
  const [moss, betsy] = [needProfile(who.moss), needProfile(who.betsy)];
  const wanted = (star, id, idea = '') => meetingsWith(star, { before: [], idea }).find((m) => m.put.meeting === id && m.put.other === who.can).put;
  for (const side of [1, -1]) {
    const { project } = await put(moss, wanted(moss, 'brings'), side);
    const [one, two] = project.scenes.map((s) => planOf(project, s.composite));
    assert.deepEqual([one, two].map((p) => p.you.does.map((d) => d.what)), [['walk', 'take', 'look'], ['give']], 'nobody has to go anywhere for the second one');
    assert.ok(Math.abs(one.seconds - one.you.does[1].to) < 0.06, 'and it is cut in the moment in which the hand has it');
    const { start: { used = 0, ...start }, has } = project.scenes[1].composite.you;
    assert.deepEqual([start, has], [endsOf(one).start, endsOf(one).has], 'the second one goes on exactly there');
    assert.ok(Math.abs(used - usedTo(one, one.seconds)) < 0.01, 'and their eyes are used to the dark as before');
    // Moss notices who comes, takes it with one hand when it is held out, and is happy after that.
    const [first, then] = [one, two].map((p) => p.things[0].acts);
    assert.deepEqual([!!first.watch, first.then.map((k) => [k.t, k.watch])], [false, [[2.2, true]]]);
    const given = two.you.does[0].from;
    assert.deepEqual(then.then.map((k) => [Math.round((k.t - given) * 10) / 10, k.clip, k.feeling?.happy ?? 0]), [[1.6, 'Stands', 0.85]]);
    assert.deepEqual(two.you.holds.at(-1).then.by, { who: two.things[0].id, hand: side > 0 ? 'left' : 'right' }, 'it stays with Moss, in the hand that is nearer');
    assert.deepEqual(checkPlan(two).found.filter((f) => f.kind !== 'soft'), []);
    // A vehicle: the way to it is left out, and it stands where it was. It is filled up out of the can, which stays in the hand, and then the engine runs.
    const ride = (await put(betsy, wanted(betsy, 'fuels'), side)).project;
    const [far, near] = ride.scenes.map((s) => planOf(ride, s.composite));
    assert.deepEqual([far, near].map((p) => p.you.does.map((d) => d.what)), [['walk', 'take', 'look'], ['pour', 'starts', 'say', 'back']]);
    assert.deepEqual(near.things[0].keys, far.things[0].keys);
    assert.ok(near.things[0].engine > near.you.does[0].from + TIMES.tipped + 0.5 && near.things[0].engine < near.seconds - 2);
    assert.deepEqual([near.things[1].to, endsOf(near).has], [undefined, { right: near.things[1].id }], 'nothing is gone that was there');
    // "Listen to that" is said when there is something to listen to, and the viewer steps back meanwhile, or only a window would be seen in the end.
    const [asks, says] = ride.scenes.map((s) => s.sayAt);
    assert.ok(asks === 0.6 && says > near.things[0].engine + 0.2 && says < near.seconds - 2, `${asks}, ${says}`);
    assert.ok(near.you.walks.at(-1).back && near.seconds - near.you.walks.at(-1).to > 0.5);
  }
  // The spout of a flat can is drawn on one side, so the hand on that side has it, and nothing is in front of what runs out. A battery is put in.
  const [body, handle] = [(x, y) => y > 200 && y < 790 && x > 60 && x < 540, (x, y) => y > 90 && y < 210 && x > 230 && x < 470 && !(y > 130 && x > 270 && x < 430)];
  const left = await bringIn(painted('Old can.png', 600, 800, (x, y) => (body(x, y) || handle(x, y) || (y > 20 && y < 210 && x > 60 && x < 160) ? [196, 44, 36, 255] : [0, 0, 0, 0])), 'prop');
  const battery = await bringIn(painted('Old battery.png', 600, 500, () => [60, 60, 70, 255]), 'prop');
  const fuelled = async (id) => { const { project } = await put(betsy, meetingsWith(betsy, { before: [] }).find((m) => m.put.meeting === 'fuels' && m.put.other === id).put); return project.scenes.map((s) => planOf(project, s.composite)); };
  for (const [id, hand, does] of [[who.can, 'right', 'pour'], [left, 'left', 'pour'], [battery, 'right', 'give']]) {
    const [one, two] = await fuelled(id);
    assert.deepEqual([one.you.holds[0].hand, two.you.holds[0].hand, two.you.does[0].what], [hand, hand, does], needProfile(id).name);
    const most = Math.max(...Array.from({ length: 60 }, (_, i) => tiltAt(two.you.holds[0], i / 20) * (hand === 'left' ? -1 : 1)));
    assert.equal(Math.round(most), does === 'pour' ? 58 : 0, `tipped by ${most}`);
    for (const p of [one, two]) assert.deepEqual([p.you.problems, checkPlan(p).found.filter((f) => f.kind !== 'soft')], [[], []]);
  }
  for (const id of [left, battery]) await ok('DELETE', `/api/library/${id}`); // put aside for the other tests
  // Whatever somebody writes: what happens counts more than with what.
  const first = (idea) => meetingsWith(moss, { idea, before: [] })[0].put;
  assert.deepEqual(['I give Moss my old lamp', 'Moss has lost the red can and I pick it up', 'Moss kneels beside the red can'].map((idea) => [first(idea).meeting, first(idea).other]), [['brings', who.lamp], ['brings', who.can], ['kneels', who.can]]);
});

test('the viewer sits in their own car, sees somebody out there and gets out, in one go', async () => {
  for (const name of ['moss', 'elias', 'pebble']) {
    const star = needProfile(who[name]);
    const { put: wanted, text } = meetingsWith(star, { before: [], idea: 'I pull over and get out of my car' })[0];
    assert.equal(wanted.meeting, 'stops', 'that is what somebody means who writes this');
    assert.match(text, /^I sit in my car, and outside stands \w+, all alone\. I open the door and get out/);
    for (const side of [1, -1]) {
      const { project, bad } = await put(star, wanted, side);
      const [one, two] = project.scenes.map((s) => planOf(project, s.composite));
      const { car, does, says } = one.you;
      assert.deepEqual([bad, car.mirrored, does.map((d) => d.what), says, two.you], [0, side < 0, ['out'], undefined, undefined], name);
      // At first they only look, all of it fits into one clip of the video AI, and in the end there is time to see who stands there.
      assert.ok(car.leaves.at >= 0.6 && one.seconds === 5 && one.seconds - does[0].to > 0.4, `${car.leaves.at}, ${does[0].to}`);
      // Whoever stands there is in the picture in the first moment, and again in the last one. Nobody is hit by the door.
      const seen = (t) => { const { side: x, far, tall } = whereOf(one, one.things[0], t); return toPictureFrom(one.view, eyesAt(one, t), { side: x, far, above: tall * 0.9 }, 9 / 16); };
      for (const t of [0, 0.5, 4.6, 4.99]) { const { x, y, away } = seen(t); assert.ok(x > 0.1 && x < 0.9 && y > 0.02 && y < 0.95 && away > 1.5, `${name} at ${t}: ${x}, ${y}, ${away}`); }
      assert.ok(seen(2).y < 0 || seen(2).y > 1 || seen(2).x < 0 || seen(2).x > 1, 'in between it is about the door');
      assert.deepEqual([one, two].map((p) => [p.you?.problems ?? [], checkPlan(p).found]), [[[], []], [[], []]]);
    }
  }
});

test('what I say in a meeting is said to somebody, and not told like a story', () => {
  for (const [id, m] of Object.entries(MEETINGS)) {
    for (const words of m.words) {
      const lines = words.map((text) => text.replaceAll('{M}', 'old lamp'));
      const { parts } = checkScript({ mode: 'scenes', seconds: 8, lines });
      const hook = parts.find((p) => p.id === 'hook');
      assert.equal(hook.points, hook.of, `${id}: ${lines.join(' / ')}`);
    }
    for (const looks of [true, false]) {
      const says = m.says({ N: 'Moss', M: 'old lamp', looks });
      assert.ok(m.fits.test(says), `"${says}" means ${id}`);
    }
  }
  const hook = (line) => checkScript({ mode: 'scenes', seconds: 8, lines: [line, 'You came back.'] }).parts.find((p) => p.id === 'hook');
  assert.equal(hook('Hey. Do I know you?').points, 5, 'said to whoever stands there');
  for (const line of ['Hey guys, welcome to my world.', 'Let me tell you a story about Moss.', 'I remember this hill.']) assert.ok(hook(line).points < 4, line);
});

test('a place that is only as wide as the video is shown larger while I look around', () => {
  const narrow = roomToTurn({ asset: 'a' }, [1080, 1920]);
  assert.ok(narrow.background.zoom > 1.1 && narrow.background.zoom < 1.6, `${narrow.background.zoom}`);
  assert.ok(narrow.turns >= 3 && narrow.turns < 8, `${narrow.turns}`);
  const wide = roomToTurn({ asset: 'a' }, [3840, 1920]);
  assert.equal(wide.background.zoom, undefined);
  assert.ok(wide.turns > 20);
  assert.deepEqual(roomToTurn({ colour: '#778899' }, null).background, { colour: '#778899' });
  // At first nobody is in the picture, and at the end somebody is.
  const [look] = meet('finds', { star: { asset: file('elias') }, turns: narrow.turns });
  assert.ok(Math.abs(look.camera.a) <= narrow.turns && look.camera.a * look.camera.b < 0);
});

test('the next meeting is another one, and one that somebody liked comes sooner again', async () => {
  const moss = needProfile(who.moss);
  const cast = [needProfile(who.pebble)];
  const had = [];
  for (let i = 0; i < 5; i += 1) {
    const [first] = meetingsWith(moss, { cast });
    had.push(first.put.meeting);
    const { project } = await put(moss, first.put);
    saveProject({ ...project, createdAt: new Date(Date.now() - (10 - i) * 60000).toISOString() });
  }
  assert.equal(new Set(had).size, 5, had.join(', '));
  assert.deepEqual(putBefore().slice(0, 5).map((p) => p.meeting), [...had].reverse(), 'the newest first');
  // What was there longest ago comes first again, and one that somebody liked before that.
  const before = ['stops', 'comes', 'leaves', 'waits', 'passes', 'finds'].map((meeting) => ({ meeting, star: moss.id, words: 0, place: who.hill, project: meeting }));
  const all = (liked) => meetingsWith(moss, { before, liked }).map((m) => m.put.meeting).filter((id) => !MEETINGS[id].with);
  assert.deepEqual(all({}), ['finds', 'passes', 'waits', 'leaves', 'comes', 'stops']);
  assert.deepEqual(all({ waits: 1 }).slice(0, 2), ['waits', 'finds']);
  assert.equal(all({ finds: 0 }).indexOf('finds') > 0, true, 'one that somebody did not like waits longer');
  // The words are others the next time.
  assert.notEqual(meetingsWith(moss, { before }).find((m) => m.put.meeting === 'comes').put.words, 0);
});

test('what somebody writes is looked for in what the files can do', async () => {
  const moss = needProfile(who.moss);
  const first = (idea) => meetingsWith(moss, { idea, before: [], cast: [needProfile(who.pebble)] })[0];
  for (const [idea, meeting] of [['Moss walks up to me on the hill', 'comes'], ['Moss waves goodbye and goes home', 'leaves'], ['Moss kneels beside my old lamp', 'kneels'], ['Moss and Pebble whisper about me', 'both'], ['Moss stands there and waits for the bus', 'waits'], ['somebody watches me', 'finds']]) {
    const found = first(idea);
    assert.equal(found.put.meeting, meeting, idea);
    assert.equal(found.fits, true, idea);
  }
  assert.equal(first('Moss kneels beside my old lamp').put.other, who.lamp);
  assert.equal(first('Moss and Pebble whisper about me').put.other, who.pebble);
  // Words in quotation marks are what I say, and they don't count as what happens.
  const said = first('Moss comes closer. "You are late." "Goodbye then."');
  assert.equal(said.put.meeting, 'comes');
  const { project } = await put(moss, said.put);
  assert.deepEqual(project.scenes.map((s) => s.narration), ['You are late.', 'Goodbye then.']);
  // What nobody can do is said before anything begins.
  assert.equal(whyNotThis({ star: who.moss, idea: 'Moss walks up to me' }), null);
  assert.match(whyNotThis({ star: who.moss, idea: 'Moss flies to the moon' }), /These are the meetings it can do: .*comes up to you/);
  const { status, body } = await call('POST', '/api/autopilot/jobs', { mode: 'scenes', idea: 'Elias dances on a volcano' });
  assert.equal(status, 409);
  assert.match(body.error, /file of Elias can't do that.*Animated by the AI/);
});

test('somebody out of a game and a real person only play when they are ticked, and the AI animates no real person', async () => {
  const names = (list) => list.map((p) => p.name).sort();
  assert.deepEqual(names(mayPlay()), ['Elias', 'Moss', 'Pebble'], 'the cart stays out as long as somebody else can play');
  change(who.elias, { game: 'Lantern Quest' });
  change(who.pebble, { person: true });
  assert.deepEqual(names(mayPlay()), ['Moss']);
  assert.deepEqual(names(mayPlay({ who: [who.elias, who.pebble] })), ['Elias', 'Pebble']);
  assert.deepEqual(names(mayPlay({ who: [who.elias, who.pebble], way: 'hybrid' })), ['Elias'], 'ticked or not, a real person is never animated by the AI');
  assert.match(whyNotPlay(needProfile(who.pebble), 'ai'), /real person/);
  assert.match(whyNotOwn({ way: 'hybrid' }), /Say first in the settings/);
  assert.equal(whyNotOwn({ way: 'hybrid', madeUp: true }), null);
  assert.match(whyNotOwn({ way: 'hybrid', madeUp: true, star: who.pebble }), /real person/);
  assert.match(whyNotOwn({ who: [] }), /None of your characters is chosen/);
  // Named in somebody's own idea, one of them plays without a tick, because that is their choice.
  assert.equal(whoPlays({ idea: 'Elias waits for me' }).name, 'Elias');
  assert.equal(whoPlays({ idea: 'Somebody waits for me' }).name, 'Moss');
  // When nobody without a tick is left, the app asks.
  change(who.moss, { game: 'Lantern Quest' });
  change(who.betsy, { game: 'Lantern Quest' });
  assert.match(whyNotOwn({}), /come from a game or show a real person/);
  change(who.betsy, { game: '' });
  assert.deepEqual(names(mayPlay()), ['Betsy'], 'and now the cart may');
  // A second one out of a game only stands beside somebody of the same one.
  change(who.pebble, { person: false });
  assert.ok(!meetingsWith(needProfile(who.pebble), { cast: [needProfile(who.moss)], before: [] }).some((m) => m.put.other === who.moss));
  for (const id of [who.moss, who.elias]) change(id, { game: '' });
});

test('the settings know the three ways and whoever may play', async () => {
  const about = await ok('GET', '/api/autopilot');
  assert.equal(about.settings.way, 'manual');
  assert.deepEqual(about.own.ways.map((w) => [w.id, w.why === null]), [['manual', true], ['ai', true], ['hybrid', false]]);
  assert.match(about.own.ways[2].why, /none of your characters is a real person/);
  assert.deepEqual(about.own.players.map((p) => p.name).sort(), ['Betsy', 'Elias', 'Kit', 'Moss', 'Pebble']);
  assert.match(about.own.players.find((p) => p.name === 'Betsy').why.ai, /only a character can play/);
  assert.deepEqual(about.own.players.filter((p) => p.stares).map((p) => p.name), ['Elias'], 'the only flat picture, and nobody has marked its eyes');
  assert.ok(about.kinds.some((k) => k.id === 'scenes' && k.name === 'My own characters' && k.own));
  assert.equal((await call('PUT', '/api/autopilot/settings', { way: 'magic' })).status, 400);
  assert.equal((await call('PUT', '/api/autopilot/settings', { way: 'constructor' })).status, 400);
  const now = await ok('PUT', '/api/autopilot/settings', { way: 'hybrid', madeUp: true, who: [who.moss, 'nobody'] });
  assert.deepEqual([now.settings.way, now.settings.madeUp, now.settings.who], ['hybrid', true, [who.moss]]);
  assert.deepEqual(now.own.players.filter((p) => p.plays).map((p) => p.name), ['Moss']);
  await ok('PUT', '/api/autopilot/settings', { way: 'manual', madeUp: false, who: null });
  assert.equal((await call('POST', '/api/autopilot/jobs', { mode: 'scenes', way: 'hybrid' })).status, 409, 'not without the tick');
  assert.equal((await call('POST', '/api/autopilot/jobs', { mode: 'scenes', star: 'nobody' })).status, 404);
});

test('the writer thinks up meetings with this one character, by name', () => {
  const { system, prompt } = ideasPrompt('scenes', { count: 3, name: 'Moss', looks: 'a small robot that collects lamps', given: ['a lamp, on the roof of my house'] });
  assert.match(system, /I meet a character called Moss/);
  assert.match(system, /Moss: a small robot that collects lamps/);
  assert.match(system, /always called Moss/);
  assert.doesNotMatch(`${system} ${prompt}`, /NAME|Give nobody a name/);
  const { good, bad } = readIdeas('1. Moss sits on my roof at night with a red lantern. When I climb up, Moss moves over for me.\n2. A cat sits in an old lift and does not want to come out before I sing.', { mode: 'scenes', name: 'Moss' });
  assert.deepEqual(good.map((g) => g.text.slice(0, 13)), ['Moss sits on ']);
  assert.match(bad[0].why, /Moss is not in it/);
  // The app has ideas of its own, in which everybody can play. All of them pass its own rules.
  const own = ownIdeas('scenes', [], { count: 100, name: 'Moss' }).map((i) => i.text);
  assert.ok(own.length > 15);
  assert.ok(own.every((text) => /\bMoss\b/.test(text) && !/NAME/.test(text)));
  const read = readIdeas(own.map((text, i) => `${i + 1}. ${text}`).join('\n'), { mode: 'scenes', name: 'Moss' });
  assert.deepEqual(read.bad.map((b) => `${b.text}: ${b.why}`), []);
  // Now and then something out of the library is what an idea is about.
  assert.ok(draw('scenes', 6, { own: ['old lamp'], random: () => 0.4 }).some((spark) => spark.includes('old lamp')));
});

test('whoever and whatever an idea names comes along, and a second character only when somebody wrote it', async () => {
  const names = (idea, more) => { const project = { id: newId(), idea, options: { kind: 'scenes' }, scenes: [] }; bring(project, who.moss, more); return project.uses.map((u) => u.name); };
  for (const id of [who.moss, who.elias, who.lamp, who.hill]) change(id, { pictures: ['a.png'] });
  for (const id of [who.moss, who.elias, who.lamp, who.hill]) spawnSync('touch', [path.join(profileDir(id), 'a.png')]);
  assert.deepEqual(names('Moss sits beside the old lamp on my roof.'), ['Moss', 'Old lamp']);
  assert.deepEqual(names('Moss sits on my roof.'), ['Moss']);
  assert.deepEqual(names('Moss sits on the Hill.'), ['Moss', 'Hill']);
  assert.deepEqual(names('Moss and Elias sit on my roof.'), ['Moss']);
  assert.deepEqual(names('Moss and Elias sit on my roof.', { theirs: true }), ['Moss', 'Elias']);
  for (const id of [who.moss, who.elias, who.lamp, who.hill]) change(id, { pictures: [] });
});

test('one file is enough for the AI as well, because the app makes the picture that it needs out of it', async () => {
  const seen = (id) => {
    const [name] = needProfile(id).pictures;
    const f = path.join(profileDir(id), name);
    const [w, h] = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout.trim().split(',').map(Number);
    const all = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 2 ** 26 }).stdout;
    return { w, h, at: (x, y) => [...all.subarray((Math.floor(y * h) * w + Math.floor(x * w)) * 3).subarray(0, 3)] };
  };
  assert.equal(canShow(needProfile(who.elias)), true);
  assert.equal(await showLooks(who.elias), 1);
  const elias = seen(who.elias);
  assert.deepEqual(elias.at(0.01, 0.01), [128, 128, 128], 'grey around it, because a picture model can not see through anything');
  assert.deepEqual(elias.at(0.5, 0.5), [60, 130, 80], 'and the coat has the colour of the file');
  assert.ok(elias.h > 1500, `large enough: ${elias.h}`);
  assert.equal(await showLooks(who.elias), 0, 'only when there is none yet');
  assert.equal(needProfile(who.elias).pictures.length, 1);
  // A place fills all of it.
  assert.equal(await showLooks(who.hill), 1);
  const hill = seen(who.hill);
  for (const [x, y, colour] of [[0.01, 0.01, [110, 150, 210]], [0.99, 0.99, [70, 110, 60]], [0.5, 0.9, [180, 140, 100]]]) hill.at(x, y).forEach((v, i) => assert.ok(Math.abs(v - colour[i]) <= 2, `${hill.at(x, y)}`));
  assert.equal(canShow({ assets: [] }), false);
});

test('a movement is only shown to the video AI as a film when that worked on this Mac before', () => {
  const motions = [{ id: 'wave', name: 'Waves', direct: { body: 'wave' } }, { id: 'reach', name: 'Reaches', direct: { hands: 'take' } }, { id: 'door', name: 'Opens a door', direct: { hands: 'take' } }];
  const scene = { direct: { body: 'wave', hands: 'none', face: 'happy' } };
  const good = { motion: 'wave', way: 'words', score: 0.9, much: 0.8 };
  assert.equal(knownMove(scene, { motions, worked: [] }), null, 'nobody has tried it here');
  assert.deepEqual(knownMove(scene, { motions, worked: [good] }), { id: 'wave', name: 'Waves', way: 'words', much: 0.8, score: 0.9 });
  assert.equal(knownMove(scene, { motions, worked: [{ ...good, score: 0.3 }] }), null, 'it was not followed');
  assert.equal(knownMove(scene, { motions, worked: [{ ...good, score: 0.3, liked: true }] })?.id, 'wave', 'somebody liked it all the same');
  assert.equal(knownMove({ direct: { hands: 'take' } }, { motions, worked: [{ ...good, motion: 'reach' }] }), null, 'which of the two is meant only a person can say');
  const project = { scenes: [structuredClone(scene), { direct: { body: 'still' } }, { ...structuredClone(scene), guide: { id: 'mine' } }] };
  assert.deepEqual(moveAsBefore(project, { motions, worked: [good] }).map((m) => m.n), [1]);
  assert.deepEqual(project.scenes.map((s) => s.guide?.id ?? null), ['wave', null, 'mine'], 'what somebody chose stays');
});

test('when something new begins in such a scene is known, so nobody has to guess it from the picture', () => {
  const things = [{ keys: [{ t: 0.9, side: 0, far: 6 }, { t: 4.2, side: 0, far: 2 }], acts: { clip: 'Stand', then: [{ t: 0.6, clip: 'Stand', feeling: { happy: 1 } }, { t: 2.6, clip: 'Stand', feeling: { happy: 1 } }] } }, { from: 2, keys: [{ t: 0, side: 1, far: 3 }] }, { keys: [{ t: 1, side: 0, far: 3 }, { t: 2, side: 0.1, far: 3 }] }];
  assert.deepEqual(newIn({ things }), [0.6, 0.9, 2]);
  // What the viewer does counts as well, and what it does to the others. A pause is nothing new.
  const flat = (id, type, height, tall) => ({ id, kind: 'picture', name: id, width: 400, height, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, original: [{ file: `${id}.png` }], from: { id: `p-${id}`, name: id, type }, tall });
  const kit = { can: flat('can', 'prop', 520), cart: flat('cart', 'vehicle', 300) };
  const mine = { ...blankScene(), camera: { kind: 'you' }, things: [{ id: 't1', asset: 'can', name: 'Can', tall: 0.36, keys: [{ t: 0, side: 0.4, far: 2 }] }, { id: 't2', asset: 'cart', name: 'Cart', tall: 1.4, keys: [{ t: 0, side: -0.5, far: 4 }] }], you: { does: [{ id: 'a1', what: 'wait' }, { id: 'a2', what: 'give', thing: 't1', to: 't2' }, { id: 'a3', what: 'drives', thing: 't2' }] } };
  const { does } = planOf({ id: 'x', kit }, cleanScene(mine)).you;
  assert.deepEqual(does.map((d) => d.what), ['wait', 'walk', 'take', 'walk', 'give', 'drives']);
  for (const { what, from } of does) assert.equal(newIn(mine, { id: 'x', kit }).includes(from), what !== 'wait', what);
  assert.ok(newIn(mine, { id: 'x', kit }).at(-1) >= does.at(-1).from, 'and then the cart drives away');
  assert.deepEqual(newIn({ ...mine, you: { car: { side: 'left' }, does: [{ id: 'a1', what: 'wait', seconds: 1 }, { id: 'a2', what: 'out' }] } }, { id: 'x', kit }), [1.6], 'and so does getting out of the own car');
  const seen = { words: [], cutsKnown: true, seen: { seconds: 8, cuts: [] }, shots: [{ from: 0, to: 8, own: 0, news: null }], scenes: [{ from: 0, begins: [0.9] }], mode: 'composite' };
  assert.equal(opening({ ...seen, own: true }).change, 0.9);
  assert.equal(opening({ ...seen, own: false }).change, 8, 'of a video that an AI filmed only the picture counts');
});

test('a scene of own files and one that the AI filmed are one kind for what is learned and what somebody likes', async () => {
  const { project } = await put(needProfile(who.moss), meetingsWith(needProfile(who.moss), { before: [] })[0].put);
  assert.equal(kindIn(project), 'scenes');
  const is = likenessOf({ ...project, options: { ...project.options, look: 'film3d' } }, { durationSec: 8, starts: [0, 5] });
  for (const what of ['look', 'realism', 'movement', 'story']) assert.equal(is[what], undefined, `nobody has chosen the ${what} of a file`);
  assert.deepEqual(['people', 'light', 'pace', 'story'].flatMap((aspect) => choicesFor(aspect, 'scenes')), []);
  // What wins again and again in the Lab becomes the usual way, and one press takes it over.
  await ok('PUT', '/api/autopilot/advice', { mode: 'scenes', change: { way: 'hybrid' } });
  assert.equal((await ok('GET', '/api/autopilot')).settings.way, 'hybrid');
  await ok('PUT', '/api/autopilot/settings', { way: 'manual' });
  assert.deepEqual(finished({ mode: 'composite' }), []);
  assert.ok((await ok('GET', '/api/autopilot/learned')).advice);
});
