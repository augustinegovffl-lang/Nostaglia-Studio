// The short test of a film: whoever has said yes to its opening picture sees its first seconds, played like its scenes, before any scene is made. What is checked: it
// begins with that very picture, the eyes stay up on whoever is met, the real gas can that comes with the app is picked up, and what somebody has chosen in the test
// comes into the film without asking them a second time. Everybody in here is a plain shape that this test draws.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { noBrowser, ownLibrary } from './own-library.js';

const { base, call, ok, add, dir, painted, bring } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '180x320x12x1';
const { hasYes, lookKey } = await import('../src/approval/look.js');
const { compositeKey, drawnKey, newerPlaces, placesHere, stillAt, withNewer } = await import('../src/composite/film.js');
const { bringInstead } = await import('../src/composite/meeting.js');
const { aboutThing, broughtAs, GAS_CAN, inLibrary, ownThing, showThings } = await import('../src/composite/things.js');
const { listProfiles, needProfile } = await import('../src/library.js');
const { say } = await import('../src/review.js');
const { approvedOpening, createShort } = await import('../src/roadside.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { kitDir } = await import('../src/shelf.js');
const { addVersion, mediaDir } = await import('../src/shot-files.js');
const { getProject, listProjects, projectDir, saveProject } = await import('../src/storage.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { nextOfStory, shortOf } = await import('../public/composite/stories.js');
const { eyesOf, swingsAt, whereOf } = await import('../public/composite/you.js');
const { opened } = await import('../public/figures/file3d.js');

const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const CLEAR = [0, 0, 0, 0];
// A cart from the side, 600 points wide. Its body begins 80 points above the ground.
const cart = (x, y) => {
  for (const cx of [130, 470]) if (Math.hypot(x - cx, y - 240) < 60) return Math.hypot(x - cx, y - 240) < 38 ? [196, 196, 200, 255] : [34, 32, 32, 255];
  return x > 30 && x < 570 && y > 120 && y < 220 ? [60, 120, 170, 255] : CLEAR;
};
const mine = await add('can');
const wagon = await bring(painted('Cart.png', 600, 330, cart), 'vehicle');
const fileIn = (id) => ({ profile: id, asset: needProfile(id).assets.at(-1).id });
await ok('PUT', `/api/library/${wagon}/files/${fileIn(wagon).asset}`, { wheels: [130, 470].map((x) => ({ x: x / 600, y: 240 / 330, r: 60 / 330 })) });

// A film whose opening has got a yes, as after the button on the page.
async function agreed(title = 'Meeting Cart') {
  const { id } = await ok('POST', '/api/composites', { title, meeting: { vehicle: fileIn(wagon), fuel: fileIn(mine.can) } });
  const film = getProject(id);
  film.approval = { looks: { [film.scenes[0].id]: { key: lookKey(film, film.scenes[0]), pictures: [], said: 'yes' } } };
  return saveProject(film);
}
const saidYes = (film) => film.approval.looks[film.scenes[0].id].said === 'yes' && film.approval.looks[film.scenes[0].id].key === lookKey(film, film.scenes[0]);
// For how many seconds somebody looks at the ground there, more than 25 degrees down.
function looksDown(plan, from = 0, to = plan.seconds) {
  let down = 0;
  for (let t = from; t < to; t += 0.05) if (eyesOf(plan, t).pitch < -25) down += 0.05;
  return down;
}
// The whole film, put together scene by scene, as the button "Next scene" does. Only the plan of it, nothing is drawn.
function told(film) {
  const now = structuredClone(film);
  for (;;) {
    const next = nextOfStory(now);
    if (!next) return now;
    now.scenes.push(sanitizeScenes([{ narration: '', prompt: '', ...next }])[0]);
  }
}
const scenesOf = (film) => Object.fromEntries(film.scenes.map((s) => [s.title, planOf(film, s.composite)]));

test('whoever gets out and walks over keeps the eyes on the one they meet, and the hands swing up beside the view', async () => {
  const film = told(await agreed());
  const { 'Getting out': out, 'Walking over': walk, 'The can': can } = scenesOf(film);
  const glance = looksDown(out);
  assert.ok(glance > 0.2 && glance < 0.8, `one short look at the handle of the door: ${glance} s`);
  assert.equal(looksDown(walk), 0, 'nobody looks at the own shoes on the way');
  // The way of the eyes while walking: straight at the vehicle, not above and not below it.
  const met = walk.things.find((x) => x.asset === film.direction.vehicle);
  for (let t = 0.6; t < walk.seconds; t += 0.1) {
    const [eyes, at] = [eyesOf(walk, t), whereOf(walk, met, t)];
    const yaw = (Math.atan2(at.side - eyes.x, at.far - eyes.z) * 180) / Math.PI;
    assert.ok(Math.abs(yaw - eyes.yaw) < 12 && Math.abs(eyes.pitch) < 12, `at ${t.toFixed(1)}: ${eyes.yaw} ${yaw} ${eyes.pitch}`);
  }
  const swings = []; for (let t = 0; t < walk.seconds; t += 0.05) swings.push(swingsAt(walk.you, t));
  assert.ok(Math.max(...swings) > 1.2 && swings.at(-1) < 1.05, `the hands come up while walking, and hang down again at the end: ${Math.max(...swings)} ${swings.at(-1)}`);
  // Looking down is only for what the hands do there.
  const take = can.you.does.find((d) => d.what === 'take');
  assert.equal(looksDown(can, 0, take.from - 3), 0);
  // A scene that was put together before keeps the long look down, or a finished clip wouldn't belong to it any more.
  const older = structuredClone(film.scenes.find((s) => s.title === 'Walking over').composite);
  for (const d of older.you.does) delete d.glance;
  assert.ok(looksDown(planOf(film, older)) > 0.5);
  assert.deepEqual([false, 0.8, 9, true, null].map((glance) => cleanScene({ ...older, you: { ...older.you, does: [{ id: 'a', what: 'walk', to: older.things[0].id, glance }] } }).you.does[0].glance), [false, 0.8, 3, undefined, undefined]);
});

// Empty hands swing below the picture when the eyes rest on a face. So on the way over they rest a little lower, with whoever is met whole in the picture, as from the
// car. Whether the hands are really seen then: own-body.test.js.
test('on the way over the eyes rest a little below the face, and are on it again at the end', async () => {
  // Somebody sits in it, with their eyes a little higher than those of whoever comes.
  const begun = await agreed();
  begun.kit[begun.direction.vehicle].eyes = [{ x: 0.45, y: 0.08 }];
  begun.scenes[0].composite.things.find((t) => t.asset === begun.direction.vehicle).tall = 1.9;
  const film = told(begun);
  const { composite } = film.scenes.find((s) => s.title === 'Walking over');
  const step = (c) => c.you.does.find((d) => d.what === 'walk');
  const change = (c, how) => { const next = structuredClone(c); how(step(next), next); return cleanScene(next); };
  assert.equal(step(composite).sees, 'hands');
  // As a scene is that was put together before there was this. It keeps the way it was played, because a finished clip belongs to it.
  const before = change(composite, (d) => { delete d.sees; });
  const [now, then] = [planOf(film, composite), planOf(film, before)];
  assert.ok(then.you.looks.slice(1).every((l) => !l.up && !l.turn), 'nothing else than the face');
  assert.equal(now.seconds, then.seconds);
  const goes = now.you.does.find((d) => d.what === 'walk');
  const by = (t) => ({ down: eyesOf(then, t).pitch - eyesOf(now, t).pitch, aside: Math.abs(eyesOf(now, t).yaw), was: Math.abs(eyesOf(then, t).yaw) });
  let fastest = 0;
  for (let t = 0; t < now.seconds; t += 0.05) {
    const { down, aside, was } = by(t);
    assert.ok(down > -0.3 && down < 9, `never far below the face, and never above it: ${down.toFixed(1)} at ${t.toFixed(2)}`);
    if (t > goes.from + 1.3 && t < goes.to - 1.1) assert.ok(down > 3 && aside < Math.max(2, was), `on the way they rest lower and go along with it: ${down.toFixed(1)} ${aside.toFixed(1)} at ${t.toFixed(2)}`);
    fastest = Math.max(fastest, Math.abs(by(t + 0.05).down - down) / 0.05);
  }
  assert.ok(fastest < 16, `slowly, with the first steps and with the last ones: ${fastest.toFixed(1)} degrees in a second`);
  assert.equal(looksDown(now), 0, 'that is no look at the ground');
  // It ends as without it, so what comes next begins the same way, whichever of the two is the finished clip.
  const begins = (c) => onwardFrom(film, c).you.start;
  for (const [key, v] of Object.entries(begins(before))) assert.ok(Math.abs(begins(composite)[key] - v) < 0.05, `${key}: ${begins(composite)[key]} beside ${v}`);
  // Not with something in the hand, and not on the way to something that stands low. There the eyes are as low as that already.
  const fuel = film.scenes.at(-1).composite.things.find((t) => t.asset === film.direction.fuel).id;
  const looks = (c) => planOf(film, c).you.looks;
  const carries = film.scenes.find((s) => s.composite.you.does.some((d) => d.what === 'pour')).composite;
  const only = (c, d) => cleanScene({ ...c, you: { ...c.you, does: [{ id: 'a', what: 'walk', glance: false, ...d }] } });
  const [who] = carries.things;
  assert.ok(Object.values(carries.you.has).includes(fuel));
  assert.deepEqual(looks(only(carries, { to: who.id, sees: 'hands' })), looks(only(carries, { to: who.id })));
  const low = { ...composite, things: composite.things.map((t) => (t.id === fuel ? { ...t, keys: [{ ...t.keys[0], side: 1, far: 9 }] } : t)) };
  assert.deepEqual(looks(only(low, { to: fuel, sees: 'hands' })), looks(only(low, { to: fuel })));
  assert.deepEqual(['hands', 'feet', true, undefined].map((sees) => step(change(composite, (d) => { d.sees = sees; })).sees), ['hands', undefined, undefined, undefined]);
});

test('the real gas can comes with the app, names its maker, and gets into the library once', async () => {
  const [can] = showThings();
  assert.deepEqual([can.id, can.type, can.from.by, can.from.license], [GAS_CAN, 'prop', 'IMAX', 'CC BY 4.0']);
  assert.match(can.from.url, /^https:\/\/sketchfab\.com\//);
  assert.equal((await fetch(base + can.url)).status, 200, 'the page has a picture of it');
  assert.equal(inLibrary(GAS_CAN), null, 'it is only taken when somebody wants it');
  const before = listProfiles().length;
  const [first, again] = [await ownThing(GAS_CAN), await ownThing(GAS_CAN)];
  assert.deepEqual([again.profile.id, again.asset.id, listProfiles().length], [first.profile.id, first.asset.id, before + 1]);
  assert.deepEqual([first.asset.kind, first.asset.app, first.profile.name], ['model', GAS_CAN, can.name]);
  assert.ok(first.asset.thumbUrl || fs.readdirSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'library', first.profile.id), { recursive: true }).some((f) => /thumb/.test(String(f))), 'it has a small picture');
  // A meeting can begin with it right away. It stands there as large as it is, a little in the grass, and not flat from the front.
  const film = getProject((await ok('POST', '/api/composites', { title: 'With the real one', meeting: { vehicle: fileIn(wagon), fuel: { app: GAS_CAN } } })).id);
  const thing = film.scenes[0].composite.things.find((t) => t.asset === film.direction.fuel);
  const about = aboutThing(GAS_CAN);
  assert.deepEqual([film.kit[thing.asset].app, thing.tall, thing.sink, thing.grass], [GAS_CAN, about.tall, about.sink, true], 'and grass grows around its foot');
  assert.ok(Math.abs(thing.look.facing) <= 180);
  // Gasoline can run out of it: the parts of its lid are in the file by those names, and its spout is up at one end of it.
  const { spout: [x, y, z], opens } = film.kit[thing.asset].pours;
  assert.deepEqual(film.kit[thing.asset].pours, about.pours);
  const { json } = opened(fs.readFileSync(new URL('../public/composite/things/gas-can/gas-can.glb', import.meta.url)));
  assert.deepEqual(Object.keys(opens).filter((name) => !json.nodes.some((n) => n.name === name)), []);
  const { size } = film.kit[thing.asset].figure;
  assert.ok(x > 0.4 * size.x && x < 0.5 * size.x && y > 0.8 * size.y && y < size.y && Math.abs(z) < size.z / 2, `${[x, y, z]}`);
  assert.equal((await call('POST', '/api/composites', { title: 'Nothing', meeting: { vehicle: fileIn(wagon), fuel: { app: 'no-such-thing' } } })).status, 404);
  assert.equal(broughtAs({ kind: 'picture' }, { side: 3, far: 4 }).look, undefined, 'a picture of somebody\'s own stands as it always did');
});

test('something else is brought in the whole film: the yes to the opening and its clip still count, and their own one can come back', async () => {
  const film = await agreed('Another can');
  const all = told(film);
  film.scenes = structuredClone(all.scenes);
  const [opening, , , withCan] = film.scenes;
  const clip = (s) => [{ id: `clip-${s.id}`, file: `${s.id}.mp4`, key: compositeKey(film, s), drawn: drawnKey(film, s) }];
  film.media = { [opening.id]: { images: [], clips: clip(opening) }, [withCan.id]: { images: [], clips: clip(withCan) } };
  const [own, real] = [film.direction.fuel, await ownThing(GAS_CAN)];
  bringInstead(film, { profile: real.profile.id, asset: real.asset.id });
  assert.equal(film.kit[film.direction.fuel].app, GAS_CAN);
  assert.ok(film.scenes.every((s) => s.composite.things.some((t) => t.asset === film.direction.fuel) && !s.composite.things.some((t) => t.asset === own)), 'in every scene, and never two of them');
  assert.ok(saidYes(film), 'nobody sees it in the opening, so nobody is asked again');
  const belongs = (s) => film.media[s.id].clips[0].key === compositeKey(film, s) && film.media[s.id].clips[0].drawn === drawnKey(film, s);
  assert.deepEqual([belongs(opening), belongs(withCan)], [true, false], 'a scene in which it is seen has to be made anew');
  // Every scene still works with it. That a cart has no eyes which could glance is all there is to say.
  for (const s of film.scenes) assert.deepEqual((planOf(film, s.composite).you?.problems ?? []).filter((p) => !/without marked eyes/.test(p.text)), [], s.title);
  // And back again. Their own file never left the library, and it stands there exactly as it did.
  const { stood, ...before } = film.direction.before;
  assert.deepEqual([before, stood.tall], [{ profile: mine.can, asset: own }, all.scenes[0].composite.things.find((t) => t.asset === own).tall]);
  bringInstead(film, JSON.parse(JSON.stringify(film.direction.before)));
  assert.equal(film.direction.fuel, own);
  assert.ok(saidYes(film));
  assert.deepEqual(film.scenes.map((s) => s.composite.things), all.scenes.map((s) => s.composite.things));
});

test('the beginning of a film as one short scene starts with its opening picture and ends with the can in the hand', async () => {
  const film = await agreed('In short');
  const from = cleanScene(film.scenes[0].composite);
  const whole = (s) => Math.ceil(s) + 1;
  const short = shortOf(film, { fits: whole });
  assert.deepEqual([short.view, short.light, short.background, short.things], [from.view, from.light, from.background, from.things]);
  assert.equal(short.seconds, Math.round(short.seconds), 'as long as the maker of films can do it');
  const plan = planOf(film, short);
  const [a, b] = [eyesOf(planOf(film, from), 0), eyesOf(plan, 0)];
  for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) assert.ok(Math.abs((a[k] ?? 0) - (b[k] ?? 0)) < 1e-6, `${k}: ${a[k]} ${b[k]}`);
  assert.deepEqual([plan.you.problems, plan.you.does.filter((d) => d.what === 'say')], [[], []]);
  const [hold] = plan.you.holds;
  assert.ok(plan.you.holds.length === 1 && hold.from > 8 && hold.to === undefined, 'the can is found on the way and never in the hand at the start');
  const end = eyesOf(plan, plan.seconds);
  const met = whereOf(plan, plan.things.find((x) => x.asset === film.direction.vehicle), plan.seconds);
  assert.ok(end.pitch > -8 && Math.abs((Math.atan2(met.side - end.x, met.far - end.z) * 180) / Math.PI - end.yaw) < 10, 'at the end they look at whoever they help');
  assert.ok(plan.seconds < 20 && looksDown(plan, 0, 10) < 0.8);
});

test('of a place the app can get a better picture, and a film only takes it when somebody has seen it', async () => {
  const place = placesHere().find((p) => p.id === 'evening-hill');
  assert.ok(place.before.length && !place.before.includes(place.picture));
  const film = await agreed('An older evening');
  const ground = Object.values(film.kit).find((a) => a.place === 'evening-hill');
  const kit = kitDir(projectDir(film.id), ground.id);
  // As it was when that film was begun.
  const [now, was] = [ground.original[0].file, place.before.at(-1)];
  fs.copyFileSync(new URL(`../public/composite/places/evening-hill/${was}`, import.meta.url), path.join(kit, was));
  ground.original = [{ file: was, name: was, bytes: fs.statSync(path.join(kit, was)).size }];
  film.approval.looks[film.scenes[0].id].key = lookKey(film, film.scenes[0]);
  saveProject(film);
  const { project, better } = await createShort(film);
  const seen = Object.values(project.kit).find((a) => a.place === 'evening-hill');
  assert.deepEqual([better, seen.original[0].file, getProject(film.id).kit[ground.id].original[0].file], [true, now, was]);
  // In the film the yes would be over with another picture, so it only comes with a yes of its own, see bringToFilm in src/motion-test.js.
  const list = await newerPlaces(film);
  assert.deepEqual(list.map((x) => [x.asset, x.is.original[0].file]), [[ground.id, now]]);
  withNewer(film, list);
  assert.equal(ground.original[0].file, now);
  assert.deepEqual(await newerPlaces(film), [], 'nothing is left to do');
  // What somebody has put there themselves is not touched.
  fs.writeFileSync(path.join(kit, was), 'their own');
  ground.original[0].file = was;
  assert.deepEqual(await newerPlaces(film), []);
});

test('what somebody has seen in the short test and said yes to isn\'t shown once more before its scene, as long as it is exactly the same', async () => {
  const begun = await agreed('Seen in the test');
  // Somebody sits in the cart, and their eyes are marked, so that they can look to the side in the end.
  begun.kit[begun.direction.vehicle].eyes = [0.44, 0.5].map((x) => ({ x, y: 0.5, rx: 0.012, ry: 0.022, edge: [[-0.03, -0.045], [0.03, -0.045], [0.03, 0.045], [-0.03, 0.045]] }));
  begun.approval.looks[begun.scenes[0].id].key = lookKey(begun, begun.scenes[0]);
  saveProject(begun);
  const { profile, asset } = await ownThing(GAS_CAN);
  const fuel = { profile: profile.id, asset: asset.id };
  const { project: short } = await createShort(begun, { fuel });
  // They have watched it. In here that is a file with nothing in it. With the button their film gets what they saw, and is made like that.
  const folder = path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test');
  const look = drawnKey(short, short.scenes[0]);
  const seen = { short: { fuel, better: false }, project: short.id, from: { id: begun.id, look: lookKey(begun, begun.scenes[0]), made: look }, start: { file: 'start.png', look }, versions: { d: { film: 'version-d-1.mp4' } } };
  const write = (test) => { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(path.join(folder, 'roadside.json'), JSON.stringify(test)); };
  write(seen);
  fs.writeFileSync(path.join(folder, 'version-d-1.mp4'), 'a film');
  await ok('POST', '/api/move/test', { what: 'keep', id: 'd' });
  const kept = JSON.parse(fs.readFileSync(path.join(folder, 'roadside.json'), 'utf8'));
  const film = getProject(begun.id);
  assert.deepEqual([kept.saved.id, film.kit[film.direction.fuel].app], ['d', GAS_CAN]);
  // One scene after the other is made, looked at, and gets a yes.
  const filmed = (p, s) => {
    const file = `clip-${s.id}.mp4`;
    fs.mkdirSync(mediaDir(p.id), { recursive: true });
    fs.writeFileSync(path.join(mediaDir(p.id), file), 'made');
    delete p.media?.[s.id];
    addVersion(p, s.id, 'clip', { key: compositeKey(p, s), drawn: drawnKey(p, s), file, seconds: s.composite.seconds });
    say(p, s, { state: 'kept' });
  };
  const asked = (test) => {
    write(test);
    const p = structuredClone(film);
    const list = [];
    for (let next = p.scenes[0]; next; next = nextOfStory(p)) {
      if (next !== p.scenes[0]) p.scenes.push(sanitizeScenes([{ narration: '', prompt: '', ...next }])[0]);
      const scene = p.scenes.at(-1);
      if (!hasYes(p, scene)) list.push(scene.title);
      filmed(p, scene);
    }
    return list;
  };
  assert.deepEqual(asked(kept), ['The engine'], 'nobody is asked about the can again, but nobody has seen the look to the side yet');
  assert.deepEqual(asked(seen), ['The can', 'The engine'], 'they haven\'t said yes to the test');
  assert.deepEqual(asked({ ...kept, short: undefined }), ['The can', 'The engine'], 'it was another test, which isn\'t the beginning of a film');
  assert.deepEqual(asked({ ...kept, from: { ...kept.from, id: 'another-film' } }), ['The can', 'The engine'], 'it was the test of another film');
  assert.deepEqual(asked({ ...kept, start: { ...kept.start, look: 'x' } }), ['The can', 'The engine'], 'its scene was changed after they have seen it');
  assert.deepEqual(asked({ ...kept, project: 'gone' }), ['The can', 'The engine'], 'it isn\'t there any more');
  // In the film something is another thing than in the test, from its first scene on. All scenes before the can are finished like that and have their yes.
  write(kept);
  const all = told(film);
  const [n, can] = [all.scenes.findIndex((s) => s.title === 'The can'), film.direction.fuel];
  const asks = (edit, later = () => {}) => {
    const p = structuredClone(all);
    p.scenes = p.scenes.slice(0, n + 1);
    for (const s of p.scenes) edit(s.composite.things.find((t) => t.asset === can), s.composite, p);
    for (const s of p.scenes.slice(0, n)) filmed(p, s);
    later(p, p.scenes[n]);
    return !hasYes(p, p.scenes[n]);
  };
  assert.equal(asks(() => {}), false);
  assert.equal(asks((thing) => { thing.tall *= 1.2; }), true, 'it is larger');
  assert.equal(asks((thing) => { thing.keys[0].side += 0.5; }), true, 'it stands somewhere else');
  assert.equal(asks((thing) => { thing.look = { ...thing.look, warm: 0.3 }; }), true, 'it has another colour');
  assert.equal(asks((thing, composite) => { composite.light = { ...composite.light, much: 0.2 }; }), true, 'the evening is another one');
  assert.equal(asks((thing, composite, p) => { p.kit[can].made = { file: 'another-can.glb' }; }), true, 'it is another can');
  // Whoever is being asked about it already, or wanted something else, has the last word. An update of the app doesn't take their question away.
  const said = (answer) => (p, scene) => { p.approval.looks[scene.id] = { key: lookKey(p, scene), pictures: [], said: answer }; };
  assert.deepEqual([null, 'no', 'change', 'yes'].map((answer) => asks(() => {}, said(answer))), [true, true, true, false]);
  const walk = all.scenes.findIndex((s) => s.title === 'Walking over');
  const before = structuredClone(all);
  for (const s of before.scenes.slice(0, walk)) filmed(before, s);
  assert.equal(hasYes(before, before.scenes[walk]), true);
  said('no')(before, before.scenes[walk]);
  assert.equal(hasYes(before, before.scenes[walk]), false, 'nor does a scene that only goes on from the one before');
  fs.rmSync(folder, { recursive: true });
});

test('one button makes the short test, with the picture they have said yes to, and one more brings what they saw into the film', { skip: noBrowser }, async () => {
  const now = async () => (await ok('GET', '/api/move')).test;
  const over = async () => { for (;;) { const t = await ok('GET', '/api/move'); if (!t.test.running && !t.test.waits) return t.test; await new Promise((r) => { setTimeout(r, 60); }); } };
  const film = await agreed('The film');
  assert.equal(approvedOpening().id, film.id);
  // A test of the kind before was filmed already. It stays there to be looked at.
  const folder = path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'version-c-1.mp4'), 'a film');
  fs.writeFileSync(path.join(folder, 'roadside.json'), JSON.stringify({ from: { id: film.id, look: 'x' }, project: 'gone', start: { file: 'start.png', look: 'x' }, versions: { c: { film: 'version-c-1.mp4' } } }));
  const before = await now();
  assert.deepEqual([before.opening.title, before.opening.taken, before.opening.fuel, before.drawn.film, before.earlier.map((e) => e.letter)], ['The film', false, { name: 'Red can', real: false }, null, ['C']]);
  await ok('POST', '/api/move/test', { what: 'prepare', opening: true, real: true, draw: true });
  const made = await over();
  assert.deepEqual([made.failed, made.fresh, made.approved, made.opening.taken, made.short.real], [null, true, true, true, true], 'nobody is asked for the same picture twice');
  assert.ok(made.drawn.film && !made.versions[0].film, 'it is drawn, and no video AI had to be there');
  assert.deepEqual(made.earlier.map((e) => e.letter), ['C']);
  assert.deepEqual(made.originals.map((o) => [o.slot, o.by?.by ?? null]), [['vehicle', null], ['thing', 'IMAX']]);
  assert.equal((await fetch(base + made.drawn.film)).status, 200);
  // Its first picture is the one of the opening.
  const [mineStill, theirs] = [path.join(dir, 'opening.png'), path.join(folder, path.basename(made.start))];
  const { width, height } = made.drawn.size;
  await stillAt(film, 0, mineStill, { width, height, sceneId: film.scenes[0].id });
  const apart = spawnSync(FF, ['-v', 'info', '-i', mineStill, '-i', theirs, '-lavfi', `[1]scale=${width}:${height}:flags=area[b];[0][b]psnr`, '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/average:([\d.]+|inf)/)[1];
  assert.ok(apart === 'inf' || Number(apart) > 27, `the same picture: ${apart} dB`);
  const streams = spawnSync(FF, ['-i', path.join(folder, path.basename(made.drawn.film))], { encoding: 'utf8' }).stderr;
  assert.match(streams, /Audio: aac/, 'with the wind, the door and the steps');
  // They like it. Now the film brings the real can as well, and its opening keeps the yes.
  assert.equal(getProject(film.id).kit[getProject(film.id).direction.fuel].app, undefined, 'the test alone changes nothing about the film');
  await ok('POST', '/api/move/test', { what: 'keep', id: 'd' });
  const kept = getProject(film.id);
  assert.equal(kept.kit[kept.direction.fuel].app, GAS_CAN);
  assert.ok(saidYes(kept));
  const then = await now();
  assert.deepEqual([then.saved.id, then.opening.taken, then.approved, then.opening.fuel.real], ['d', true, true, true]);
  // One that an older version of the app has drawn, when the whole ground still moved in the wind, says so.
  const written = JSON.parse(fs.readFileSync(path.join(folder, 'roadside.json'), 'utf8'));
  delete written.versions.d.ground;
  fs.writeFileSync(path.join(folder, 'roadside.json'), JSON.stringify(written));
  assert.deepEqual([then.drawn.older, (await now()).drawn.older], [false, true]);
  assert.deepEqual((await ok('GET', `/api/projects/${film.id}`)).steps, { opening: true, movement: 'd', ready: true });
  // With their own can again: another test, and the one before stays to be looked at.
  await ok('POST', '/api/move/test', { what: 'prepare', opening: true, real: false });
  const back = await over();
  assert.deepEqual([back.failed, back.short.real, back.drawn.film, back.earlier.length, back.saved], [null, false, null, 2, null]);
  await ok('POST', '/api/move/test', { what: 'prepare', opening: true, real: true });
  await over();
  // Whoever changes the opening afterwards has to say yes again, and the test belongs to the picture before.
  const c = structuredClone(kept.scenes[0].composite);
  c.things[0].keys[0].far += 1;
  await ok('PUT', `/api/projects/${film.id}`, { part: true, scenes: [{ id: kept.scenes[0].id, composite: c }] });
  assert.notEqual(approvedOpening()?.id, film.id);
  assert.notEqual((await now()).opening?.id, film.id);
  assert.equal(listProjects().filter((p) => p.title === 'The short test of "The film"').length >= 1, true);
});
