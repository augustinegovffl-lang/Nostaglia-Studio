// The scenes of a film that somebody has a direction for, put together one after the other by the app: what happens in them, that each one goes on exactly
// where the one before has ended, and that all rules of the direction are kept. Everybody in here is a plain shape with a made-up name, and nothing is drawn.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { sandbox } from './helpers.js';

sandbox();
const { goesOn, goOnAgain, momentsToSpeak, nextOfStory, shareOut, whatIsNext } = await import('../public/composite/stories.js');
const { checkPlan } = await import('../public/composite/check.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { lensOf, turnOf, viewKey } = await import('../public/composite/nearer.js');
const { cornersAt, pointsAt } = await import('../public/composite/seen.js');
const { eyesOf, whereOf } = await import('../public/composite/you.js');
const { facingAt, focal, RAD, thingAt, turned } = await import('../public/composite/moves.js');
const { soundsOf } = await import('../public/composite/sound.js');
const { sentenceOf } = await import('../public/composer-you.js');
const { hasTime, secondsToSay } = await import('../public/composite/spoken.js');
const { cleanWords, putNext } = await import('../src/composite/next.js');
const { checkDirection } = await import('../src/inspect/direction.js');
const { oddIn } = await import('../src/approval/look.js');
const { sanitizeOptions, sanitizeScenes } = await import('../src/storyboard.js');

const flat = (id, name, type, width, height, more = {}) => ({ id, kind: 'picture', name, width, height, alpha: true, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1, from: 0.2, to: 0.8 }, original: [{ file: `${id}.png`, name: `${id}.png`, bytes: 1 }], from: { id: `p-${id}`, name, type }, ...more });
const eye = (x) => ({ x, y: 0.3, rx: 0.02, ry: 0.02, edge: [[-0.04, -0.03], [0.04, -0.03], [0.04, 0.03], [-0.04, 0.03]] });
const view = { eye: 1.62, horizon: 0.45, fov: 70 };
const thing = (id, asset, name, side, far, tall, more = {}) => ({ id, asset, name, tall, keys: [{ t: 0, side, far }], ...more });
const LINE = [[-3, 9.3, 0], [3, 9.4, 0.3], [8, 11, 0.6], [12, 11.4, 0], [14, 9, 0.6], [15.6, 6, 1.6], [16.3, 4.6, 1.7], [18, 3.2, 1.3], [21, 2.8, -1], [26, 2.8, -3]];

// Somebody sits in their car, a rover stands on the other side of the road, and a can in the grass to the right.
function opening({ can = true, car = true, road = true, cap = true } = {}) {
  const kit = {
    hill: flat('hill', 'Hill', 'place', 900, 1600, { alpha: false, ...(road && { road: { line: LINE, top: 7, from: [-0.5, 3.8], of: viewKey({ view, background: { asset: 'hill' } }) } }) }),
    rover: flat('rover', 'Pip in the Rover', 'vehicle', 1200, 800, { eyes: [eye(0.4), eye(0.5)], wheels: [{ x: 0.25, y: 0.85, r: 0.14 }, { x: 0.75, y: 0.85, r: 0.14 }], tall: 2 }),
    ...(can && { can: flat('can', 'Fuel can', 'prop', 300, 400, { tall: 0.42 }) }),
  };
  const scene = cleanScene({
    seconds: 5, view, background: { asset: 'hill' }, camera: { kind: 'you' }, sound: { place: 'wind' },
    things: [thing('t1', 'rover', 'Rover', -0.1, 9.3, 2, { ignores: true, slope: 8, ...(cap && { cap: { x: 0.2, y: 0.5 } }) }), ...(can ? [thing('t2', 'can', 'Fuel can', 2.6, 5.1, 0.42)] : [])],
    you: { ...(car ? { car: { side: 'right' } } : { start: { side: 0, far: 0.4, turn: 0 } }), wait: 0.6, does: [{ id: 'o', what: 'wait', seconds: 3.8 }] },
  });
  return { id: '00000000-0000-4000-8000-000000000002', title: 'Stranded', options: sanitizeOptions({ kind: 'composite', captions: false }), kit, media: {}, direction: { id: 'stranded', driver: 'rover', vehicle: 'rover', fuel: can ? 'can' : null }, scenes: sanitizeScenes([{ title: 'The opening', visual: 'a hill', composite: scene, narration: '' }]) };
}
const add = (project) => { const next = nextOfStory(project); project.scenes = [...project.scenes, ...sanitizeScenes([{ ...next, visual: next.title, narration: '' }])]; return next; };
const whole = (project) => { while (whatIsNext(project)) add(project); return project; };
const whats = (project) => project.scenes.map((s) => s.composite.you.does.map((d) => d.what));
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
const plansOf = (project) => project.scenes.map((s) => planOf(project, s.composite));
// How fast the head turns at a moment, in degrees a second.
const turns = (plan, t) => { const [a, b] = [eyesOf(plan, t - 0.03), eyesOf(plan, t)]; return Math.hypot((b.yaw - a.yaw) * Math.cos(a.pitch * RAD), b.pitch - a.pitch) / 0.03; };

test('one after the other all scenes of the story are there, each with only what happens in it', () => {
  const project = opening();
  const names = [];
  for (let next = whatIsNext(project); next; next = whatIsNext(project)) { names.push(next.name); assert.equal(next.n, project.scenes.length + 1); assert.equal(add(project).title, next.name); }
  assert.deepEqual(names, ['Getting out', 'Walking over', 'The can', 'Filling it up', 'The engine', 'It drives away']);
  assert.deepEqual(whats(project).slice(1), [['out'], ['say', 'walk'], ['say', 'look', 'take'], ['say', 'pour'], ['back', 'starts', 'looks', 'looks'], ['drives', 'wait']]);
  assert.equal(nextOfStory(project), null, 'and then there is nothing left to add');
  // Beside its picture every step of a scene stands in words.
  const said = project.scenes.slice(1).flatMap((s) => s.composite.you.does.map((d) => sentenceOf(d, (id) => ({ t1: 'The rover', t2: 'the can' })[id])));
  assert.deepEqual(said.filter((x) => !x || /undefined|null/.test(x)), []);
  assert.deepEqual(said.slice(-4, -2), ['The rover looks at you', 'The rover looks ahead again']);
  assert.deepEqual(plansOf(project).flatMap((p) => p.you.problems), []);
  // Nobody stands around: a scene is over as soon as everything in it has happened. And it gets dark only at the very end.
  for (const [i, plan] of plansOf(project).slice(1).entries()) {
    const done = Math.max(...plan.you.does.map((d) => d.to));
    const over = plan.seconds - done;
    assert.ok(over >= -0.01 && over <= (turns(plan, done + 0.1) > 4 ? 0.75 : 0.151), `scene ${i + 2} goes on for ${over} seconds`);
  }
  assert.deepEqual(project.scenes.map((s) => s.composite.fade?.out ?? 0), [0, 0, 0, 0, 0, 0, 2]);
});

test('each scene goes on exactly where the one before has ended, and nothing jumps', () => {
  const project = whole(opening());
  const plans = plansOf(project);
  let seen = 0;
  for (let i = 1; i < plans.length; i += 1) {
    const [before, after] = [plans[i - 1], plans[i]];
    const [a, b] = [eyesOf(before, before.seconds), eyesOf(after, 0)];
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.012, `scene ${i + 1} begins ${Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)} metres away`);
    for (const key of ['yaw', 'pitch', 'roll']) assert.ok(Math.abs(a[key] - b[key]) < 0.6, `scene ${i + 1}: ${key} ${a[key]} and ${b[key]}`);
    for (const one of after.things) {
      const [p, q] = [whereOf(before, before.things.find((x) => x.id === one.id), before.seconds), whereOf(after, one, 0)];
      assert.ok(Math.hypot(p.side - q.side, p.far - q.far, (p.above ?? 0) - (q.above ?? 0)) < 0.02, `scene ${i + 1}: ${one.name} is somewhere else`);
      // And in the picture nothing of it moves either, for example because it is turned a little where a road begins. In parts of the picture.
      const [c, d] = [cornersAt(before, before.things.find((x) => x.id === one.id), before.seconds), cornersAt(after, one, 0)].map((all) => (all ?? []).map((k) => k ?? [9, 9]));
      const jumps = c.filter((k) => k.every((v) => v > -0.1 && v < 1.1)).map((k) => Math.hypot(k[0] - d[c.indexOf(k)][0], k[1] - d[c.indexOf(k)][1]));
      seen += jumps.length;
      assert.ok(Math.max(0, ...jumps) < 0.001, `scene ${i + 1}: ${one.name} jumps by ${jumps} in the picture`);
    }
  }
  assert.ok(seen >= 12, `only ${seen} corners were compared`);
  // Nobody's head stops in the middle of a turn, only because the next scene begins there with one that is at rest.
  for (const [i, plan] of plans.entries()) assert.ok(turns(plan, plan.seconds) < 8, `scene ${i + 1} ends while the head still turns with ${turns(plan, plan.seconds)} degrees in a second`);
  // The wind of the place blows on through all of them, and every scene knows for how long the film has been running, so the grass doesn't jump either.
  const windy = opening();
  windy.scenes[0].composite.background.wind = 0.8;
  let ran = 0;
  for (const [i, { composite: { background, you, seconds } }] of whole(windy).scenes.entries()) {
    assert.equal(background.wind, 0.8, `scene ${i + 1}`);
    assert.ok(Math.abs((you.start?.since ?? 0) - ran) < 0.02, `scene ${i + 1} begins after ${you.start?.since} seconds and not after ${ran}`);
    ran += seconds;
  }
});

test('how much the head sways is the same in the whole film: the first picture stays as it is, nothing jumps, and at the end they stand still', () => {
  const swaying = (much) => { const project = opening(); project.scenes[0].composite.camera.much = much; return whole(project); };
  const [calm, hand] = [swaying(1), swaying(10)];
  assert.deepEqual(hand.scenes.map((s) => s.composite.camera.much), hand.scenes.map(() => 10), 'each scene takes it over from the one before');
  assert.deepEqual(hand.scenes.map((s) => s.composite.seconds), calm.scenes.map((s) => s.composite.seconds), 'and nothing takes longer');
  const [a, b] = [plansOf(calm), plansOf(hand)];
  for (const [key, v] of Object.entries(eyesOf(a[0], 0))) near(eyesOf(b[0], 0)[key], v, 1e-9, `the first moment of the film, ${key}`);
  for (let i = 1; i < b.length; i += 1) {
    const [p, q] = [eyesOf(b[i - 1], b[i - 1].seconds), eyesOf(b[i], 0)];
    for (const key of ['yaw', 'pitch', 'roll']) near(q[key], p[key], 0.12, `scene ${i + 1} begins with the ${key} of the one before`);
  }
  // Somebody who is there sees it calmly. With the most of it, it tips as far to each side as in the film of the movement test, see src/motion-data: 4 degrees.
  const most = (plan) => { let all = 0; for (let t = 0; t < plan.seconds; t += 0.05) all = Math.max(all, Math.abs(eyesOf(plan, t).roll)); return all; };
  assert.ok(most(a[2]) < 0.8 && most(b[2]) > 3.5 && most(b[2]) < 6, `on the way over ${most(a[2])} and ${most(b[2])} degrees`);
  // Only the head: where they walk, and what their hands do, is the same.
  for (const [i, plan] of b.entries()) assert.deepEqual(plan.you.steps, a[i].you.steps, `scene ${i + 1}`);
  // Whoever looks after somebody who drives away stands there as still as ever.
  const { from } = b.at(-1).things.find((x) => x.drive).drive;
  for (let t = from + 1.5; t < b.at(-1).seconds; t += 0.25) for (const [key, v] of Object.entries(eyesOf(a.at(-1), t))) near(eyesOf(b.at(-1), t)[key], v, 1e-9, `${key} after ${t} seconds of the goodbye`);
});

test('the viewer turns their head calmly, not half as fast as somebody can, and walks over slowly', () => {
  // As fast as possible, a quarter of a circle is about 280 degrees in a second. This story is a slow and quiet one, and 160 to 178 looked hurried.
  const project = whole(opening());
  for (const [i, plan] of plansOf(project).entries()) {
    let most = { turn: 0 };
    for (let t = 0.03; t <= plan.seconds; t += 1 / 30) { const turn = turns(plan, t); if (turn > most.turn) most = { turn, t }; }
    assert.ok(most.turn < 135, `scene ${i + 1}: ${Math.round(most.turn)} degrees in a second at ${most.t}`);
  }
  // They walk over slowly, not much more than a metre in a second, and keep their eyes on whoever they go to. Nobody has to look at the ground.
  const walk = planOf(project, project.scenes[2].composite);
  const [from, to] = [1, 2.5].map((t) => eyesOf(walk, t));
  near(Math.hypot(to.x - from.x, to.z - from.z) / 1.5, 1, 0.1, 'metres in a second');
  const lowest = Math.min(...Array.from({ length: Math.floor(walk.seconds * 30) }, (_, i) => eyesOf(walk, i / 30).pitch));
  assert.ok(lowest > -12, `they look down as far as ${lowest} degrees`);
  // A video that was begun before has scenes that end a little earlier. There the head is at rest by then as well, and looks where the next scene begins.
  const [then, now] = [planOf(project, { ...project.scenes[2].composite, seconds: walk.seconds - 0.15 }), walk].map((plan) => ({ turn: turns(plan, plan.seconds), ...eyesOf(plan, plan.seconds) }));
  assert.ok(then.turn < 8, `it still turns with ${then.turn} degrees in a second`);
  near(then.pitch, now.pitch, 0.6, 'where they look');
});

// Somebody puts their vehicle and their can wherever they like in the opening, and all scenes follow from there.
test('wherever the vehicle and the can stand, the head never flies around, and nobody is warned of what isn\'t wrong', () => {
  const places = [ // side and distance of both, how tall the vehicle is, and how far it is turned in depth
    { rover: [-0.95, 6.16], can: [3.55, 5.71], tall: 2.36 }, // from the can to the vehicle it is far more than a quarter of a circle
    { rover: [-1.34, 6.72], can: [3.98, 7.89], tall: 1.66 },
    { rover: [1.39, 13.28], can: [2.74, 3.73], tall: 1.87, yaw: 5 },
    { rover: [-2.05, 10.05], can: [2.54, 3.69], tall: 1.36, yaw: -12 }, // its cap is a little further away than its middle, and the viewer stands right before it
  ];
  for (const { rover, can, tall, yaw } of places) {
    const project = opening();
    const [own, brought] = project.scenes[0].composite.things;
    Object.assign(own, { tall, ...(yaw && { yaw }), keys: [{ t: 0, side: rover[0], far: rover[1] }] });
    brought.keys = [{ t: 0, side: can[0], far: can[1] }];
    whole(project);
    assert.equal(project.scenes.length, 7, `${rover}: all scenes are there`);
    for (const [i, plan] of plansOf(project).entries()) {
      let [fast, was] = [0, eyesOf(plan, 0)];
      for (let t = 1 / 30; t <= plan.seconds; t += 1 / 30) { const e = eyesOf(plan, t); fast = Math.max(fast, 30 * Math.hypot(e.yaw - was.yaw, e.pitch - was.pitch)); was = e; }
      assert.ok(fast < 130, `${rover}: in scene ${i + 1} the head turns with ${fast} degrees in a second`);
      const wrong = checkPlan(plan).found.filter((f) => ['collision', 'through you', 'impossible', 'cut off'].includes(f.kind));
      assert.deepEqual(wrong.map((f) => f.text), [], `${rover}: scene ${i + 1}`);
    }
  }
});

test('while the viewer begins to step back their body turns, and their eyes stay on the face that they are on', () => {
  // Before, the eyes went along with the body for a moment and came back: the face slipped aside by up to a seventh of the picture right where one scene goes over into the next.
  for (const [side, far] of [[-0.1, 9.3], [-1.8, 7], [1.5, 11]]) {
    const project = opening();
    project.scenes[0].composite.things[0].keys = [{ t: 0, side, far }];
    const plan = plansOf(whole(project))[5];
    assert.equal(plan.you.does[0].what, 'back');
    const face = Array.from({ length: 28 }, (_, i) => pointsAt(plan, plan.things[0], i / 30, [[0.45, 0.3]])[0].x);
    const by = Math.max(...face) - Math.min(...face);
    assert.ok(by < 0.03, `${side}, ${far}: the face goes aside by ${by.toFixed(3)} of the picture`);
  }
});

test('the can stands to the right where the viewer stops, and stays in their hand after they have picked it up', () => {
  const project = whole(opening());
  const plans = plansOf(project);
  const [e, can] = [eyesOf(plans[2], plans[2].seconds), plans[2].things.find((x) => x.id === 't2')];
  const at = whereOf(plans[2], can, plans[2].seconds);
  const turned = Math.atan2(at.side - e.x, at.far - e.z) / RAD;
  assert.ok(turned > 40 && turned < 80, `${turned} degrees to the right`);
  const held = (plan, t) => whereOf(plan, plan.things.find((x) => x.id === 't2'), t);
  assert.equal(held(plans[0], 1).above, 0);
  for (const plan of plans.slice(4)) for (const t of [0, plan.seconds / 2, plan.seconds - 0.1]) assert.ok(held(plan, t).above > 0.05, 'it is not on the ground any more');
});

// From how many metres away the ground was painted that is seen at a spot of the picture, x from the left and y from above. The paintings of the ground know it.
const evening = JSON.parse(fs.readFileSync(new URL('../public/composite/places/evening-hill/place.json', import.meta.url), 'utf8'));
const groundPainted = evening.nearer.filter((n) => n.pitch < -40).map((n) => ({ ...n, turn: turnOf(n), lens: lensOf(n) }));
function paintedFrom(plan, eyes, x, y) {
  const tall = 1 / focal(plan.view);
  const way = turned(eyes, [((x - 0.5) * tall * 9) / 16, (plan.view.horizon - y) * tall, -1]);
  const far = -(plan.view.eye + eyes.y) / way[1];
  const spot = [eyes.x + way[0] * far, 0, -eyes.z + way[2] * far];
  // How far inside of the edges of a painting that point of the ground lies, less than nothing when it isn't in there.
  const inside = (n) => { const d = [spot[0] - n.x, -plan.view.eye - n.y, spot[2] + n.z]; const [r, u, f] = [0, 3, 6].map((k) => n.turn[k] * d[0] + n.turn[k + 1] * d[1] + n.turn[k + 2] * d[2]); return f > -0.05 ? -1 : 0.5 - 0.5 * Math.max(Math.abs((r / -f) * n.lens[0]), Math.abs((u / -f) * n.lens[1])); };
  return Math.min(...groundPainted.filter((n) => inside(n) > 0.05).map((n) => Math.hypot(n.x - eyes.x, n.z - eyes.z)));
}

test('whoever looks down on the way back with the can sees ground that was painted from close by, to the edges of the picture', () => {
  const plan = plansOf(whole(opening()))[4];
  let looked = 0;
  for (let t = 1; t < 3; t += 0.1) {
    const e = eyesOf(plan, t);
    if (e.pitch > -30) continue; // they look up at the vehicle again, or still
    looked += 1;
    // Below that are the can and the own arm.
    for (let y = 0.45; y < 0.9; y += 0.1) for (let x = 0.05; x < 1; x += 0.1) {
      const steps = paintedFrom(plan, e, x, y);
      assert.ok(steps < 1.2, `after ${t.toFixed(1)} seconds the ground at ${x.toFixed(2)} from the left and ${y.toFixed(2)} from above was painted from ${steps.toFixed(1)} metres away`);
    }
  }
  assert.ok(looked >= 4, `they look down for ${looked} tenths of a second`);
});

test('whoever stands beside the open door and walks off sees sharp meadow in both lower corners as well', () => {
  const plans = plansOf(whole(opening()));
  // The last second of getting out, and the way over. The piece in the middle was painted from the first steps, the corners are two pieces from the same spot.
  for (const [plan, from] of [[plans[1], plans[1].seconds - 1], [plans[2], 0]]) for (let t = from; t <= plan.seconds; t += 0.2) {
    const e = eyesOf(plan, t);
    for (const y of [0.86, 0.91, 0.97]) for (const x of [0.03, 0.15, 0.5, 0.85, 0.97]) {
      const steps = paintedFrom(plan, e, x, y);
      assert.ok(steps < 2.6, `after ${t.toFixed(1)} seconds the ground at ${x.toFixed(2)} from the left and ${y.toFixed(2)} from above was painted from ${steps.toFixed(1)} metres away`);
    }
  }
});

test('the starter turns the engine over a few times before it catches, and what is in the can sloshes softly until it is poured out', () => {
  const heard = plansOf(whole(opening())).map((p) => soundsOf(p));
  const [turns, starts, runs] = ['starter', 'engine-start', 'engine'].map((name) => heard[5].moving.find((m) => m.name === name));
  assert.ok(starts.from - turns.from > 1 && !turns.skip, `it turns over for ${(starts.from - turns.from).toFixed(2)} seconds`);
  assert.ok(turns.to > starts.from + 0.3 && turns.to < runs.from + 0.1 && turns.gain < runs.gain, 'and it is over when the engine runs');
  // Whoever starts it sooner hears fewer strokes of it, and none of them before the scene begins.
  const soon = (engine) => soundsOf({ ...plansOf(whole(opening()))[5], things: [{ ...plansOf(whole(opening()))[5].things.find((x) => x.engine !== undefined), engine }] }).moving.find((m) => m.name === 'starter');
  assert.deepEqual([soon(0.8).from > 0, soon(0.8).skip > 0.3, soon(0.1)], [true, true, undefined]);
  const [steps, sloshes] = ['step', 'slosh'].map((name) => heard[4].hits.filter((h) => h.name.startsWith(name)));
  const poured = heard[4].hits.find((h) => h.name === 'pour');
  const carried = steps.filter((s) => s.at < poured.at).length;
  assert.equal(sloshes.length, Math.floor(carried / 2), `${carried} steps with the can`);
  assert.ok(sloshes.every((h) => h.at < poured.at && h.gain < Math.min(...steps.map((s) => s.gain)) + 1.5 && h.near), JSON.stringify(sloshes));
  assert.equal(heard.slice(5).flatMap((s) => s.hits).filter((h) => h.name.startsWith('slosh')).length, 0, 'an empty can is silent');
});

test('the engine is turned on once and runs until it is out of sight, the glance comes a second later, and then it drives off at once', () => {
  const project = whole(opening());
  const plans = plansOf(project);
  const heard = plans.map((p) => soundsOf(p).moving);
  assert.equal(heard.flat().filter((m) => m.name === 'engine-start').length, 1);
  assert.ok(heard[5].some((m) => m.name === 'engine-start'));
  assert.ok(heard.slice(0, 5).every((all) => !all.some((m) => m.name === 'engine')));
  const [before, after] = [heard[5].find((m) => m.name === 'engine'), heard[6].find((m) => m.name === 'engine')];
  assert.ok(Math.abs(before.to - plans[5].seconds) < 0.01 && after.from === 0, 'also from one scene to the next');
  const [starts, glance] = [plans[5].you.does.find((d) => d.what === 'starts'), plans[5].you.does.find((d) => d.what === 'looks')];
  assert.ok(glance.from - starts.from > 0.9 && glance.from - starts.from < 1.3);
  const rover = plans[6].things.find((x) => x.id === 't1');
  assert.ok(rover.drive.from < 0.3 && thingAt(rover, 2).way > 0.5, 'nobody waits for it');
});

test('what the viewer says has its place in three of these scenes, takes no time without words, and makes the can run for longer', () => {
  const project = whole(opening());
  const plans = plansOf(project);
  assert.deepEqual(plans.map((p) => p.you.says !== undefined), [false, false, true, true, true, false, false], 'nobody says anything any more once the engine runs');
  for (const [i, s] of project.scenes.entries()) if (plans[i].you.says !== undefined) assert.ok(Math.abs(s.sayAt - plans[i].you.says - 0.1) < 0.051, `scene ${i + 1} knows when they begin, to a tenth of a second: ${s.sayAt} and ${plans[i].you.says}`);
  const pours = plans[4].you.caps[0].run;
  const up = plans[4].you.looks.find((l) => l.to === 'thing:t1' && l.at > pours.at && l.at < pours.to);
  assert.ok(up, 'while it runs one looks at whoever sits there');
  const [low, now, high] = [pours.at, project.scenes[4].sayAt, project.scenes[4].sayAt + 0.8].map((t) => eyesOf(plans[4], t).pitch);
  assert.ok(plans[4].you.says > pours.at && now > low + 10 && now < high - 5, `the words begin on the way up to them, not while the eyes are still on the can: ${low}, ${now}, ${high}`);
  // As the page does it: the step gets as long as the words, and the scene as long as its plan.
  const spoken = structuredClone(project.scenes[4].composite);
  spoken.you.does[0].seconds = 3.4;
  const long = planOf(project, spoken).you;
  assert.ok(long.seconds > project.scenes[4].composite.seconds + 0.8 && long.caps[0].run.to > long.says + 3.4);
  // First they ask, and look at whoever they ask. Then the head turns to the can, and the rest of the words is said on the way to it.
  const asks = structuredClone(project.scenes[3].composite);
  Object.assign(asks.you.does[0], { seconds: 4, upTo: 0.4 });
  const [quiet, said] = [plans[3].you, planOf(project, asks).you];
  const begins = (you) => you.does.find((d) => d.what === 'look').from;
  assert.ok(Math.abs(said.says - 0.1) < 0.01 && Math.abs(begins(said) - said.says - 1.6) < 0.01, `the words begin at ${said.says}, the look at ${begins(said)}`);
  assert.ok(Math.abs(begins(quiet) - 0.1) < 0.01 && Math.abs(said.seconds - quiet.seconds - 1.6) < 0.06, 'and without any words nobody waits for them');
  // The scenes stay as short as they are when somebody changes something in them.
  for (const [i, s] of project.scenes.entries()) if (i) assert.ok(Math.abs(plans[i].you.seconds - s.composite.seconds) < 0.051, `scene ${i + 1}`);
});

test('somebody writes their words once for the whole film, each for its moment, and every scene is put together with its own and the time they take', () => {
  const moments = (project) => momentsToSpeak(project).map((m) => [m.key, m.scene && project.scenes.indexOf(m.scene) + 1]);
  const [quiet, said] = [opening(), opening()];
  assert.deepEqual(moments(said), [['opening', 1], ['walk', null], ['take', null], ['pour', null]], 'nobody says anything any more once the engine runs');
  assert.deepEqual(cleanWords({ walk: 'a', take: 5, drives: 'b', pour: 'c'.repeat(700) }), { walk: 'a', pour: 'c'.repeat(400) });
  said.direction.words = { opening: 'This one is there already.', walk: 'It is already getting very dark now.', take: 'Is the lamp on again? Wait, I will look there.', pour: '  ' };
  for (const p of [quiet, said]) while (putNext(p));
  assert.deepEqual(said.scenes.map((s) => s.title), quiet.scenes.map((s) => s.title));
  assert.deepEqual(said.scenes.map((s) => s.narration), ['', '', said.direction.words.walk, said.direction.words.take, '', '', ''], 'only what comes afterwards is told by it');
  assert.deepEqual(moments(said), [['opening', 1], ['walk', 3], ['take', 4], ['pour', 5]]);
  for (const [i, { composite, narration: words, sayAt, durationSec }] of said.scenes.entries()) {
    const long = secondsToSay(words);
    assert.ok(hasTime(said, composite, { words, long }) && durationSec === composite.seconds, `scene ${i + 1}`);
    if (long) assert.ok(sayAt + long < composite.seconds, `scene ${i + 1}: ${long} seconds of words from ${sayAt} on in ${composite.seconds}`);
    else near(composite.seconds, quiet.scenes[i].composite.seconds, 0.11, `scene ${i + 1} without words`);
  }
  // Whoever walks says it on the way. At the can they ask first, and only then the head turns.
  const longer = (i) => said.scenes[i].composite.seconds - quiet.scenes[i].composite.seconds;
  assert.ok(longer(2) < 0.2 && longer(3) > 0.5, `${longer(2)} and ${longer(3)} seconds longer`);
  // Each of them still goes on where the one before has ended, which is later now.
  const plans = plansOf(said);
  for (let i = 1; i < plans.length; i += 1) {
    const [a, b] = [eyesOf(plans[i - 1], plans[i - 1].seconds), eyesOf(plans[i], 0)];
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.012 && Math.abs(a.yaw - b.yaw) < 0.6 && Math.abs(a.pitch - b.pitch) < 0.6, `scene ${i + 1} begins somewhere else`);
  }
  // Nobody is asked for words to a moment that never comes, and a video without a direction has no such moments.
  assert.deepEqual(moments(opening({ can: false })).map(([key]) => key), ['opening', 'walk']);
  assert.deepEqual(moments({ ...opening(), direction: undefined }), []);
});

test('whoever has all their lines in one piece finds each at its moment, also when the two sentences at the can stand on two lines', () => {
  const all = momentsToSpeak(opening());
  const shared = (text, from = 0) => shareOut(text.split('/'), all.slice(from));
  assert.deepEqual(shared('Hm. Hello./What a cold wind./Is the lamp on? Look there./I like it here.'), ['Hm. Hello.', 'What a cold wind.', 'Is the lamp on? Look there.', 'I like it here.']);
  assert.deepEqual(shared('Hm. Hello./What a cold wind./Is the lamp on?/Look there./I like it here.'), ['Hm. Hello.', 'What a cold wind.', 'Is the lamp on? Look there.', 'I like it here.']);
  assert.deepEqual(shared('Is the lamp on?/Look there./I like it here.', 2), ['Is the lamp on? Look there.', 'I like it here.'], 'from a later field on');
  assert.deepEqual(shared('Hm. Hello./What a cold wind.'), ['Hm. Hello.', 'What a cold wind.'], 'the others stay as they are');
  for (const text of ['Only one line', 'a/b/c/d/e/f']) assert.equal(shared(text), null, `${text}: it stays in the field where it was put`);
});

test('what stands outside of the view is announced until the viewer has found it, and never after that', () => {
  const project = whole(opening());
  const told = project.scenes.map((s) => oddIn(project, s).filter((x) => /^Fuel can is (there already|hardly seen)/.test(x.text)).map((x) => [x.level, x.text]));
  assert.deepEqual(told[0], [['info', 'Fuel can is there already, outside of this view. You find it in a later scene.']]);
  const found = project.scenes.findIndex((s) => s.title === 'The can');
  assert.deepEqual(told.slice(found), project.scenes.slice(found).map(() => []), 'they carry it from there on, and in some scenes it is below what they see');
});

test('all rules of the direction are kept, only its length is told', () => {
  const project = whole(opening());
  const rules = Object.fromEntries(checkDirection(project).rules.map((r) => [r.id, r]));
  const says = (id) => `${id} ${rules[id].state}: ${rules[id].items.map((i) => i.text).join(' ') || rules[id].how}`;
  for (const id of ['still', 'silent', 'glance', 'can', 'joins', 'zoom', 'drives', 'ending', 'same']) assert.equal(rules[id].state, 'fine', says(id));
  assert.equal(rules.long.state, 'found', says('long'));
  const long = project.scenes.reduce((sum, s) => sum + s.composite.seconds, 0);
  assert.ok(long < 55, `${long} seconds`);
});

test('what isn\'t there is left out, and what somebody has already done is not done again', () => {
  const bare = whole(opening({ can: false }));
  assert.deepEqual(bare.scenes.slice(1).map((s) => s.title), ['Getting out', 'Walking over', 'The engine', 'It drives away']);
  const onFoot = whole(opening({ car: false, cap: false }));
  assert.deepEqual(onFoot.scenes.slice(1).map((s) => s.title), ['Walking over', 'The can', 'Filling it up', 'The engine', 'It drives away']);
  assert.deepEqual(plansOf(onFoot).flatMap((p) => p.you.problems), []);
  // Without a road it leaves to the right.
  assert.equal(whole(opening({ road: false })).scenes.at(-1).composite.you.does[0].way, 'right');
  // Somebody gets out and walks over in one scene of their own. Then the can comes next.
  const own = opening();
  own.scenes = [...own.scenes, ...sanitizeScenes([{ title: 'Over there', visual: 'a hill', narration: '', composite: { ...own.scenes[0].composite, seconds: 12, you: { ...own.scenes[0].composite.you, does: [{ id: 'a', what: 'out' }, { id: 'b', what: 'walk', to: 't1', near: 5 }] } } }])];
  assert.equal(whatIsNext(own).name, 'The can');
  // Whoever has driven away is gone: a scene that was left out before isn't offered after that, nor is one from before the scenes that are there.
  const gone = whole(opening());
  gone.scenes.splice(2, 1);
  assert.equal(whatIsNext(gone), null);
  gone.scenes.splice(-3, 3);
  assert.equal(gone.scenes.at(-1).title, 'The can');
  assert.equal(whatIsNext(gone).name, 'Filling it up');
  // A video without a direction has no story.
  const plain = opening(); delete plain.direction;
  assert.equal(whatIsNext(plain), null);
  assert.equal(nextOfStory({ ...plain, direction: { id: 'something else' } }), null);
});

test('a vehicle out of a 3D file stands as it stood, and turns into its way while it drives off', () => {
  const project = opening();
  Object.assign(project.kit.rover, { kind: 'model', wheels: undefined, eyes: undefined, figure: { can: { roll: true }, moves: [], clips: [], size: { x: 2, y: 1.6, z: 4 } } });
  const [scene] = project.scenes;
  scene.composite = cleanScene({ ...scene.composite, things: scene.composite.things.map((t) => (t.asset === 'rover' ? { ...t, slope: undefined, cap: undefined, rolls: 1, acts: { turns: true }, look: { facing: 70 } } : t)) });
  whole(project);
  const drives = plansOf(project).at(-1);
  const [thing] = drives.things;
  assert.ok(thing.drives, 'it is sent off');
  near(facingAt(thing, 0), 70, 0.3, 'in the first picture');
  const from = thing.keys.at(-2).t;
  let was = facingAt(thing, 0);
  for (let t = 0; t < from + 4; t += 1 / 24) { const now = facingAt(thing, t); assert.ok(Math.abs(now - was) < 1.5, `${Math.round(Math.abs(now - was))} degrees from one picture to the next, ${t.toFixed(2)} s`); was = now; }
  const [a, b] = thing.keys.slice(-2);
  near(was, Math.atan2(b.side - a.side, a.far - b.far) / RAD, 0.5, 'then it looks where it goes');
});

test('when an earlier scene was changed, the next one goes on from there again, with everything that happens in it', () => {
  const project = whole(opening());
  const torn = () => project.scenes.flatMap((s, i) => (goesOn(project, i) ? [] : [i + 1]));
  assert.deepEqual(torn(), []);
  const at = (i, id) => project.scenes[i].composite.things.find((t) => t.id === id);
  // The viewer stops earlier while they walk over. Whatever comes after it begins at the old spot still.
  project.scenes[2].composite.you.does[1].near += 0.8;
  assert.deepEqual(torn(), [4]);
  const [was, does] = [structuredClone(project.scenes[3].composite), structuredClone(project.scenes[3].composite.you.does)];
  project.scenes[3].composite = goOnAgain(project, 3);
  const now = project.scenes[3].composite;
  assert.deepEqual([now.you.does, now.seconds, now.sound, now.you.wait], [does, was.seconds, was.sound, was.you.wait]);
  assert.ok(Math.hypot(now.you.start.side - was.you.start.side, now.you.start.far - was.you.start.far) > 0.5);
  // The next one begins where the can was picked up, which is nearly the same spot from wherever one comes. It is put right in the same way when it isn't.
  for (let i = 4; i < project.scenes.length; i += 1) if (!goesOn(project, i)) project.scenes[i].composite = goOnAgain(project, i);
  assert.deepEqual(torn(), []);
  assert.deepEqual(plansOf(project).flatMap((p) => p.you.problems), []);
  assert.deepEqual(whats(project).slice(1), [['out'], ['say', 'walk'], ['say', 'look', 'take'], ['say', 'pour'], ['back', 'starts', 'looks', 'looks'], ['drives', 'wait']]);
  assert.deepEqual(project.scenes.map((s) => s.composite.fade?.out ?? 0), [0, 0, 0, 0, 0, 0, 2]);
  // Somebody makes the vehicle larger in the second scene. In the third it is as large then, and nobody is lost who came in only there.
  at(1, 't1').tall = 2.4;
  assert.deepEqual(torn(), [2, 3]);
  project.scenes[2].composite.things.push(cleanScene({ things: [thing('t9', 'can', 'A second one', 4, 8, 0.42, { keys: [{ t: 0, side: 4, far: 8 }, { t: 2, side: 5, far: 8 }] })] }).things[0]);
  at(2, 't1').acts = { turns: false }; at(2, 't1').look = { bright: 0.4 };
  project.scenes[2].composite = goOnAgain(project, 2);
  assert.equal(at(2, 't1').tall, 2.4);
  assert.deepEqual(at(2, 't9').keys, [{ t: 0, side: 4, far: 8 }, { t: 2, side: 5, far: 8 }]);
  assert.equal(at(2, 't1').look?.bright, at(1, 't1').look?.bright, 'and it looks like in the scene before');
  assert.equal(goesOn(project, 2), true);
  // Another place is meant as a cut, and the first scene goes on from nothing.
  project.kit.field = { ...project.kit.hill, id: 'field' };
  project.scenes[4].composite.background = { asset: 'field' }; project.scenes[4].composite.you.start = { side: 5, far: 5, turn: 0 };
  assert.equal(goesOn(project, 4), true);
  assert.equal(goesOn(project, 0), true);
});

test('somebody who moves by themselves in a scene still does so after it goes on from another spot', () => {
  const project = opening();
  add(project); add(project);
  const own = project.scenes[2].composite;
  const [t1, t2] = [own.things.find((t) => t.id === 't1'), own.things.find((t) => t.id === 't2')];
  t1.keys = [t1.keys[0], { t: 2, side: t1.keys[0].side + 1, far: t1.keys[0].far + 0.5 }]; t1.way = 'smooth';
  t2.to = 3;
  project.scenes[1].composite.things.find((t) => t.id === 't1').keys[0].side += 0.6;
  assert.equal(goesOn(project, 2), false);
  project.scenes[2].composite = goOnAgain(project, 2);
  const [a, b] = [project.scenes[2].composite.things.find((t) => t.id === 't1'), project.scenes[2].composite.things.find((t) => t.id === 't2')];
  assert.equal(a.keys.length, 2);
  assert.ok(Math.abs(a.keys[0].side - 0.5) < 0.011 && Math.abs(a.keys[1].side - 1.5) < 0.011 && Math.abs(a.keys[1].far - a.keys[0].far - 0.5) < 0.011, JSON.stringify(a.keys));
  assert.deepEqual([a.way, b.to], ['smooth', 3]);
  assert.equal(goesOn(project, 2), true);
});
