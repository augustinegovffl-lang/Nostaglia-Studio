// The rules that somebody has set for one film, checked in the scenes as they were put together: a driver who never moves, one glance, one can. Everybody in here
// is a plain shape with a made-up name, and nothing is drawn.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sandbox } from './helpers.js';

sandbox();
const { measuredByScene } = await import('../src/inspect/by-scene.js');
const { checkDirection, directionOf, DIRECTIONS, inOneGo, openFindings, takenOver } = await import('../src/inspect/direction.js');
const { plannedFor } = await import('../src/inspect/gather.js');
const { sayHeld } = await import('../src/inspect/held.js');
const { scenesNow } = await import('../src/inspect/scene.js');
const { oddIn } = await import('../src/approval/look.js');
const { compositeKey, GROUND } = await import('../src/composite/film.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { viewKey } = await import('../public/composite/nearer.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { eyesOf } = await import('../public/composite/you.js');
const { sanitizeOptions, sanitizeScenes } = await import('../src/storyboard.js');

const flat = (id, name, type, width, height, more = {}) => ({ id, kind: 'picture', name, width, height, alpha: true, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1, from: 0.2, to: 0.8 }, original: [{ file: `${id}.png`, name: `${id}.png`, bytes: 1 }], from: { id: `p-${id}`, name, type }, tall: 1.7, ...more });
const eye = (x, size = 1) => ({ x, y: 0.3, rx: 0.02 * size, ry: 0.02 * size, edge: [[-0.04, -0.03], [0.04, -0.03], [0.04, 0.03], [-0.04, 0.03]].map((p) => p.map((v) => v * size)) });
// Pip and the Rover are two files, and the app has put them together. Both are as large as the picture of the two.
const TWO = { joined: { who: { profile: 'p-pip', asset: 'pip' }, in: { profile: 'p-rover', asset: 'empty' }, x: 0.75, y: 0.5, size: 1, cut: 1 }, layers: { who: { file: 'who.png', width: 1200, height: 800 }, in: { file: 'in.png', width: 1200, height: 800 } } };
const view = { eye: 1.6, horizon: 0.45, fov: 60 };
const kit = () => ({
  // Its road runs from the left to the right, up a hill and down behind it.
  hill: flat('hill', 'Hill', 'place', 900, 1600, { alpha: false, from: { id: 'p-hill', name: 'Hill', type: 'place' }, road: { line: [[-2, 7.6, 0], [3, 8.6, 0.2], [8, 11, 0.9], [13, 14, 2], [17, 17, 1.6], [22, 20, -1]], top: 3, of: viewKey({ view, background: { asset: 'hill' } }) } }),
  rover: flat('rover', 'Pip in the Rover', 'vehicle', 1200, 800, { eyes: [eye(0.4), eye(0.5)], wheels: [{ x: 0.25, y: 0.85, r: 0.14 }, { x: 0.75, y: 0.85, r: 0.14 }], tall: 1.9, ...TWO }),
  can: flat('can', 'Fuel can', 'prop', 300, 400, { tall: 0.42 }),
});
const thing = (id, asset, name, side, far, tall, more = {}) => ({ id, asset, name, tall, keys: [{ t: 0, side, far }], ...more });
const DO = (id, what, more = {}) => ({ id, what, ...more });

// Three scenes of one film: the viewer sees the vehicle, picks the can up, fills it up and steps back, the engine starts, one glance, and it drives off.
function film({ first = {}, second = {}, third = {}, options = {}, direction = {}, steps = [DO('s', 'back'), DO('l', 'look', { to: 't1', seconds: 0.4 })], wheels = true } = {}) {
  const files = kit();
  if (!wheels) delete files.rover.wheels;
  const project = { id: '00000000-0000-4000-8000-000000000001', title: 'Stranded', options: sanitizeOptions({ kind: 'composite', captions: false, ...options }), kit: files, media: {}, direction: { id: 'stranded', driver: 'rover', vehicle: 'rover', fuel: 'can', ...direction } };
  const one = cleanScene({
    seconds: 10, view, background: { asset: 'hill' }, camera: { kind: 'you' },
    things: [thing('t1', 'rover', 'Rover', 0.6, 8, 1.9, { cap: { x: 0.25, y: 0.55 } }), thing('t2', 'can', 'Fuel can', 1.6, 4.6, 0.42)], you: { wait: 0.2, does: [DO('a', 'walk', { to: 't1', near: 4, pace: 1.7 })] }, ...first,
  });
  const long = (c) => { c.seconds = Math.ceil(planOf(project, c).you.seconds * 10) / 10; return c; };
  if (!first.seconds) long(one);
  const next = (from, does, more = {}) => { const c = onwardFrom(project, from); return long(cleanScene({ ...c, seconds: 60, ...more, you: { ...c.you, does, ...more.you }, ...(more.things && { things: more.things(c.things) }) })); };
  const two = next(one, [DO('b', 'take', { thing: 't2', pace: 1.5 }), DO('c', 'pour', { thing: 't2', to: 't1', seconds: 1, pace: 1.5 }), ...steps], second);
  const three = next(two, [DO('e', 'starts', { thing: 't1', seconds: 1 }), DO('f', 'looks', { thing: 't1', at: 'left', seconds: 1.4 }), DO('g', 'looks', { thing: 't1', at: 'ahead', seconds: 0.4 }), DO('h', 'drives', { thing: 't1', way: 'road', pace: 5 }), DO('i', 'wait', { seconds: 4.6 })], { fade: { out: 2 }, ...third });
  project.scenes = sanitizeScenes([one, two, three].map((composite, i) => ({ title: `Scene ${i + 1}`, visual: 'a hill', composite, narration: ['Oh... Pip?', 'Look here.', ''][i] })));
  return project;
}
const rulesOf = (project, report) => Object.fromEntries(checkDirection(project, report).rules.map((r) => [r.id, r]));
const told = (r) => `${r.state}: ${r.items.map((i) => i.text).join(' ') || r.how}`;

test('Only a video with a direction is checked, and a rule that nobody can tell yet stays open', () => {
  const plain = film(); delete plain.direction;
  assert.equal(directionOf(plain), null);
  assert.equal(checkDirection(plain), null);
  const empty = film({ direction: { driver: null, vehicle: null, fuel: null } });
  const rules = rulesOf(empty);
  for (const id of ['still', 'face', 'away', 'glance', 'can', 'found', 'cap', 'same']) assert.equal(rules[id].state, 'open', `${id} ${told(rules[id])}`);
  assert.equal(rules.alike.state, 'open');
  assert.deepEqual(Object.keys(rules), Object.keys(DIRECTIONS.stranded.rules));
});

test('A film that keeps every rule', () => {
  const project = film();
  const plans = project.scenes.map((s) => planOf(project, s.composite));
  assert.deepEqual(plans.flatMap((p) => p.you.problems), []);
  const rules = rulesOf(project);
  for (const id of ['still', 'face', 'silent', 'away', 'glance', 'can', 'found', 'cap', 'joins', 'zoom', 'words', 'long', 'drives', 'ending', 'lines', 'same', 'sounds', 'quiet']) assert.equal(rules[id].state, 'fine', `${id} ${told(rules[id])}`);
  assert.match(rules.sounds.how, /^The wind, your steps, .*the gasoline, .* Nothing in this film makes the sound of your car door/);
  assert.match(rules.quiet.how, /^Its engine gets softer and softer until [\d.]+ seconds, and then only the wind is left\.$/);
  assert.match(rules.drives.how, /^It drives from the left to the right, 2 metres up the hill, and the picture stands still when it goes out of sight\.$/);
  assert.match(rules.ending.how, /^The empty sunset stays for 3(\.\d)? seconds, and then it gets dark within 2 seconds\.$/);
  assert.match(rules.still.how, /all 3 scenes/);
  assert.match(rules.cap.how, /^Your hand takes it off at [\d.]+ seconds, before anything runs out of the can, and puts it back at [\d.]+\.$/);
  assert.match(rules.glance.how, /^From [\d.]+ to [\d.]+ seconds, one second after the engine has started\.$/);
  assert.match(rules.away.how, /when you look down, you see Pip in the Rover or what you take again after 1(\.\d)? seconds at the latest\.$/);
  assert.match(rules.found.how, /^When you look at it for the first time, [\d.]+ seconds into the film, it takes 1\d(\.\d)? percent of the height of the picture\.$/);
});

test('Whoever begins in their own car sees the same when they get out in the next scene', () => {
  const project = film();
  const first = cleanScene({ ...project.scenes[0].composite, seconds: 5.2, you: { car: { side: 'right' }, does: [DO('a', 'wait', { seconds: 4 })] } });
  const on = onwardFrom(project, first);
  const second = cleanScene({ ...on, seconds: 7, you: { ...on.you, does: [DO('b', 'out')] } });
  const third = cleanScene({ ...onwardFrom(project, second), seconds: 4 });
  const plans = [first, second, third].map((c) => planOf(project, c));
  assert.deepEqual(plans.flatMap((p) => p.you.problems), []);
  // Not only the look: the breathing goes on as well, or the frame of the window would jump, which is right before the eyes.
  for (const [i, next] of plans.slice(1).entries()) { const [a, b] = [eyesOf(plans[i], plans[i].seconds), eyesOf(next, 0)]; for (const k of Object.keys(a)) assert.ok(Math.abs(a[k] - b[k]) < (['x', 'y', 'z'].includes(k) ? 0.0005 : 0.05), `${k} in scene ${i + 2}: ${a[k]} and then ${b[k]}`); }
  project.scenes = sanitizeScenes([first, second, third].map((composite, i) => ({ title: `Scene ${i + 1}`, composite })));
  assert.equal(rulesOf(project).joins.state, 'fine', told(rulesOf(project).joins));
});

test('However short the wait at the beginning is, a scene goes on with the look on which the one before ended', () => {
  const project = film();
  const seen = (c, t) => eyesOf(planOf(project, c), t);
  const [one, two] = project.scenes.map((s) => s.composite);
  const carries = cleanScene({ ...onwardFrom(project, one), seconds: 60, you: { ...onwardFrom(project, one).you, does: [DO('a', 'take', { thing: 't2' })] } });
  carries.seconds = planOf(project, carries).you.seconds;
  const begins = [[one, DO('x', 'walk', { to: 't2', near: 0.8 })], [one, DO('x', 'take', { thing: 't2' })], [one, DO('x', 'look', { to: 't2' })], [one, DO('x', 'back')], [carries, DO('x', 'pour', { thing: 't2', to: 't1' })], [two, DO('x', 'walk', { to: { side: -2, far: 1 } })]];
  for (const [from, act] of begins) {
    const [on, a] = [onwardFrom(project, from), seen(from, from.seconds)];
    for (const wait of [0, 0.1, 0.3]) {
      const b = seen(cleanScene({ ...on, seconds: 60, you: { ...on.you, wait, does: [act] } }), 0);
      for (const k of Object.keys(a)) assert.ok(Math.abs(a[k] - b[k]) < (['x', 'y', 'z'].includes(k) ? 0.002 : 0.1), `${act.what} after ${wait} seconds: ${k} was ${a[k]} and is ${b[k]}`);
    }
  }
});

test('The glance is seen from right before the car as well, because one looks at the face there', () => {
  const near = rulesOf(film({ steps: [] }));
  assert.equal(near.glance.state, 'fine', told(near.glance));
});

test('Each rule that is broken is found, with its scene, and no other rule with it', () => {
  const change = (project, n, edit) => { const c = structuredClone(project.scenes[n].composite); edit(c); project.scenes[n].composite = cleanScene(c); return project; };
  const who = (c, id = 't1') => c.things.find((t) => t.id === id);
  const does = (c, id) => c.you.does.find((d) => d.id === id);
  const cases = [
    ['still', () => change(film(), 0, (c) => { who(c).sway = { much: 4, every: 3 }; }), /sways in scene 1/],
    ['still', () => change(film(), 1, (c) => { who(c).keys = [{ t: 0, side: 0.6, far: 8 }, { t: 6, side: 0.6, far: 7.2 }]; }), /moves at .* seconds of scene 2, before the engine/, ['joins']],
    // From beside the vehicle a flat picture is seen from the side. Two files are turned, and one can't be.
    ['face', () => { const p = film(); for (const k of Object.keys(TWO)) delete p.kit.rover[k]; return p; }, /^found: You see Pip in the Rover from the side in this scene, and there the face looks up to \d[05] percent narrower than you drew it\. Give the app the vehicle and whoever sits in it as two pictures, and it turns them towards you there\.$/],
    ['face', () => { const p = film(); for (const s of p.scenes) who(s.composite).flat = true; return p; }, /narrower than you drew it\. Under "Perspective" you can let whoever sits in it keep the shape of their face\./],
    ['glance', () => change(film(), 2, (c) => { c.you.does = c.you.does.filter((d) => !['f', 'g'].includes(d.id)); }), /never looks to the side/],
    ['glance', () => change(film(), 2, (c) => { does(c, 'f').seconds = 4; c.seconds += 2.6; }), /The glance takes 4 seconds/, ['long']],
    ['glance', () => change(film(), 2, (c) => { c.you.does = c.you.does.filter((d) => d.id !== 'g'); }), /doesn't look forward again/],
    ['glance', () => change(film(), 0, (c) => { who(c).eyes = { keys: [{ t: 2, x: -0.8, y: 0 }, { t: 3 }] }; }), /looks to the side a second time/],
    // Whoever looks down at their own feet at that moment misses it, and whoever is far away doesn't see where somebody looks.
    ['glance', () => change(film(), 2, (c) => { who(c).eyes = { keys: [{ t: 1.6, x: -1, y: 0 }, { t: 3 }] }; c.you.does = [does(c, 'e'), DO('f', 'look', { at: 'feet', seconds: 1.8 }), ...c.you.does.slice(3)]; }), /^found: Nobody can see the glance, because Pip in the Rover is not in the picture at that moment\. Step back, and look there before the engine starts\.$/],
    ['glance', () => { const p = film(); for (const e of p.kit.rover.eyes) Object.assign(e, eye(e.x, 0.1)); return p; }, /^found: Nobody can see the glance, because the eyes of Pip in the Rover are too small in the picture\. Go closer before the engine starts\.$/],
    // Whoever looks at their own feet sees nobody, and a can that stands far away is only a dot.
    ['away', () => film({ first: { you: { wait: 0.2, does: [DO('z', 'look', { at: 'feet', seconds: 2.4 }), DO('a', 'walk', { to: 't1', near: 4, pace: 1.7 })] } } }), /^found: In scene 1 you look down for 2(\.\d)? seconds in a row, and don't see Pip in the Rover for so long\. Look up again sooner\.$/, ['long']],
    ['found', () => film({ first: { things: [thing('t1', 'rover', 'Rover', 0.6, 8, 1.9, { cap: { x: 0.25, y: 0.55 } }), thing('t2', 'can', 'Fuel can', 1.6, 12, 0.42)] } }), /^found: The Fuel can is very small when you look at it for the first time in scene 2: [3-6](\.\d)? percent of the height of the picture\. Let it stand closer to where you are then\.$/, ['long']],
    ['can', () => change(film(), 0, (c) => { c.things.push({ ...who(c, 't2'), id: 't9', keys: [{ t: 0, side: -1.5, far: 5 }] }); }), /There are 2 of them in scene 1/, ['joins']],
    ['can', () => change(film(), 0, (c) => { c.you.has = { right: 't2' }; }), /in a hand at the very beginning/, ['joins']],
    ['cap', () => { const p = film(); for (const s of p.scenes) delete s.composite.things[0].cap; return p; }, /You fill up Pip in the Rover without opening its fuel cap\. Choose Pip in the Rover in the scene, and give it one there under "Its fuel cap"/, ['joins']], // the next scenes were put together for where one stands to open it
    ['joins', () => change(film(), 1, (c) => { who(c).keys = [{ t: 0, side: 1.4, far: 8 }]; }), /Rover jumps by 0.8 metres when scene 2 begins/],
    ['joins', () => change(film(), 1, (c) => { c.you.start = { ...c.you.start, far: c.you.start.far - 1.5 }; }), /Scene 2 begins 1.5 metres away from where you stood/],
    ['joins', () => change(film(), 1, (c) => { c.light = { ...c.light, bright: -0.3 }; }), /The light on your pictures is another one when scene 2 begins/],
    ['zoom', () => change(film(), 2, (c) => { c.view = { ...c.view, fov: 38 }; }), /Scene 3 is seen through another lens/, ['drives']],
    ['words', () => film({ options: { captions: true } }), /switched on/],
    ['long', () => change(film(), 0, (c) => { c.seconds = 40; }), /All scenes together take [\d.]+ seconds\. The longest parts are the still end of scene 1 \([\d.]+ seconds\), your ways on foot \([\d.]+ seconds\) and the way it drives off \([\d.]+ seconds\)\.$/, ['joins']],
    ['lines', () => { const p = film(); p.scenes[2].narration = 'Oh, Pip!'; return p; }, /You say "Oh, Pip!" a second time/],
    ['drives', () => change(film({ steps: [DO('s', 'walk', { to: { side: 1.5, far: 6 } }), DO('l', 'look', { to: 't1', seconds: 0.4 })] }), 2, (c) => { does(c, 'h').way = 'right'; }), /It is pushed to the side like a picture\. Let it drive along the road\. .*Your head still turns by \d+ degrees right before it is gone/, ['quiet']],
    ['drives', () => film({ wheels: false }), /Its wheels don't turn, because the app doesn't know where they are/],
    ['drives', () => { const p = film(); p.kit.hill.road.line = p.kit.hill.road.line.map(([side, ...more]) => [1.2 - side, ...more]); return p; }, /It does not drive from the left to the right/, ['ending']],
    ['ending', () => change(film(), 2, (c) => { c.seconds -= 1.5; }), /the empty sunset stays for only 1\.\d seconds\. It should stay for three/],
    ['ending', () => change(film(), 2, (c) => { c.seconds -= 6; }), /The film gets dark before it is gone/],
    ['ending', () => change(film(), 2, (c) => { delete c.fade; }), /The film simply ends\. It should slowly get dark/],
    ['ending', () => change(film(), 2, (c) => { c.fade = { out: 0.5 }; }), /It gets dark within only 0\.5 seconds/],
    ['sounds', () => change(film(), 1, (c) => { c.sound = { loud: 0 }; }), /^found: The sound of scene 2 is switched off\.$/],
    ['sounds', () => change(film(), 0, (c) => { c.sound = { steps: 'none' }; }), /^found: In scene 1 your steps can't be heard\. Look at its sound there\.$/],
    ['sounds', () => change(film(), 0, (c) => { c.sound = { place: 'rain' }; }), /^found: There is no wind in scene 1\.$/],
    ['quiet', () => change(film(), 2, (c) => { c.sound = { hits: [{ id: 'x', t: c.seconds - 2.2, name: 'dog', loud: 1 }] }; }), /^found: Something else than the wind can be heard after it is gone, at [\d.]+ seconds\.$/],
    ['same', () => { const p = film(); p.kit.other = flat('other', 'Somebody else', 'vehicle', 1200, 800, { eyes: [eye(0.4), eye(0.5)] }); return change(p, 1, (c) => { c.things.push(thing('t8', 'other', 'Somebody else', -4, 12, 1.9)); }); }, /there is Somebody else as well as Pip in the Rover/, ['joins']],
  ];
  const kept = rulesOf(film());
  for (const [id, make, text, besides = []] of cases) {
    const project = make();
    const rules = rulesOf(project);
    assert.equal(rules[id].state, 'found', `${id} ${text} ${told(rules[id])}`);
    assert.equal(inOneGo(project), rules.joins.state === 'fine', `${text}: as long as every scene goes on where the last one ended, the film has no cut`);
    assert.match(told(rules[id]), text);
    for (const other of Object.keys(rules)) if (other !== id && !besides.includes(other) && kept[other].state !== 'found') assert.notEqual(rules[other].state, 'found', `${text}: ${other} ${told(rules[other])}`);
  }
});

test('That a face in one single picture gets narrow later is said with the opening, while other files can still be chosen', () => {
  const said = (project, n = 0) => oddIn(project, project.scenes[n]).map((o) => o.text).filter((text) => /face|beside/.test(text));
  const one = (more = () => {}) => { const p = film(); for (const k of Object.keys(TWO)) delete p.kit.rover[k]; more(p); return p; };
  assert.deepEqual([said(film()), said(film(), 1)], [[], []], 'whoever is a file of their own is turned, so nothing has to be said');
  const LATER = 'Later in this film you stand beside Rover. Whoever is drawn into this picture looks about half as wide there. Give the app the vehicle and whoever sits in it as two pictures, and it turns them towards you, so that the face keeps its shape.';
  assert.deepEqual(said(one()), [LATER]);
  // Nobody has marked their eyes yet, and the app doesn't know that somebody is in it. The film is about somebody who is, so it says the same.
  assert.deepEqual(said(one((p) => { delete p.kit.rover.eyes; p.direction.driver = null; })), [LATER]);
  assert.match(said(one(), 1).join(' '), /^You see Rover from the side in this scene, and there the face looks up to \d+ percent narrower than you drew it\. Give the app the vehicle and whoever sits in it as two pictures/);
  const flat = film(); for (const s of flat.scenes) s.composite.things[0].flat = true;
  assert.deepEqual(said(flat), ['Later in this film you stand beside Rover. You let whoever sits in it stay flat, so the face looks about half as wide there.']);
  const plain = one(); delete plain.direction;
  assert.deepEqual(said(plain), [], 'nobody knows what comes later in another video');
});

test('The rules are kept until something in the film changes, and then they are worked out again at once', () => {
  const project = film();
  const states = () => { const r = rulesOf(project); return ['glance', 'words', 'face', 'can', 'lines'].map((id) => r[id].state).join(' '); };
  assert.equal(states(), 'fine fine fine fine fine');
  // Whoever gets an answer may do with it what they like.
  for (const r of checkDirection(project).rules) { r.state = 'found'; r.items.push('mine'); }
  assert.equal(states(), 'fine fine fine fine fine');
  // The very same video, changed in place, as it happens in the app.
  const undo = (change) => { const was = structuredClone(project); change(); const now = states(); Object.assign(project, was); assert.equal(states(), 'fine fine fine fine fine'); return now; };
  assert.equal(undo(() => { project.scenes[2].composite.you.does = project.scenes[2].composite.you.does.filter((d) => d.what !== 'looks'); }), 'found fine fine fine fine');
  assert.equal(undo(() => { project.options.captions = true; }), 'fine found fine fine fine');
  assert.equal(undo(() => { for (const k of ['eyes', 'layers', 'joined']) delete project.kit.rover[k]; }).split(' ')[2], 'open');
  assert.equal(undo(() => { project.direction = { ...project.direction, fuel: null }; }), 'fine fine fine open fine');
  assert.equal(undo(() => { project.scenes[1].narration = project.scenes[0].narration; }), 'fine fine fine fine found');
});

test('What is still open or not right, for the page of the scenes', () => {
  const project = film();
  project.scenes = project.scenes.slice(0, 1);
  const first = openFindings(project);
  assert.ok(first.every((f) => f.state === 'open' && f.text), JSON.stringify(first));
  assert.deepEqual(first.filter((f) => f.from !== 'direction').map((f) => [f.id, f.from, f.text]), [['old', 'scenes', 'Scene 1 is not filmed yet.']]);
  const [one] = project.scenes;
  project.media[one.id] = { pictures: [], clips: [{ file: 'one.mp4', key: compositeKey(project, one), settings: one.composite }], picture: null, clip: 'one.mp4' };
  assert.ok(!openFindings(project).some((f) => f.id === 'old'));
  const changed = structuredClone(project);
  changed.scenes[0].composite.seconds = 9;
  assert.match(openFindings(changed).find((f) => f.id === 'old').text, /^Scene 1 was changed after it was filmed\./);
  assert.deepEqual(first.map((f) => f.id).filter((id) => ['glance', 'can', 'joins', 'drives', 'ending', 'alike'].includes(id)), ['glance', 'can', 'joins', 'drives', 'ending', 'alike']);
  // A finished film that jumps, in which the can has another colour. What the direction says itself isn't said twice.
  const evidence = { seen: { seconds: 31, dark: [{ from: 29.2, to: 31 }] }, scenes: [{ id: project.scenes[0].id, n: 1, from: 0, to: 31 }], words: [{ start: 1, end: 1.6 }, { start: 6, end: 7 }], moments: [], alike: [
    { asset: 'can', name: 'Fuel can', sort: 'prop', made: false, marked: false, parts: [], moments: [0, 0.5, 1].map((t) => [t, { size: 200, fits: 0.8, same: 0.9, firm: 0.9, bent: 0.001, colours: 0.4, wide: 1, should: 1, away: 0.001 }, null]) }] };
  const findings = { jump: { id: 'jump', name: 'Jumps', state: 'found', items: [{ text: 'The picture suddenly changes at 9 seconds.', at: 9 }] }, frozen: { id: 'frozen', name: 'It stands still', state: 'found', items: [{ text: 'It stands completely still.', at: 3, n: 1 }] } };
  const then = openFindings(project, { evidence, findings });
  assert.deepEqual(then.filter((f) => f.state === 'found').map((f) => [f.id, f.from]).sort(), [['alike', 'direction'], ['cuts', 'direction'], ['frozen', 'report']]);
  assert.match(then.find((f) => f.id === 'alike').text, /^At 0 seconds Fuel can has other colours than in your picture\.$/);
  assert.equal(rulesOf(project, { evidence, findings }).ending.state, 'fine');
  // Between the lines nobody speaks. The film itself knows when they are said, so that doesn't need the part that listens.
  const quiet = (more) => { const { state, how, items } = rulesOf(project, { evidence: { ...evidence, ...more }, findings }).silence; return `${state}: ${items.map((x) => x.text).join(' ') || how}`; };
  assert.equal(quiet({}), 'fine: You speak for 1.6 of 31 seconds, and the longest silence between two lines takes 4.4.');
  assert.equal(quiet({ words: null, spoken: [[1, 2.5], [6, 7.5], [20, 22]] }), 'fine: You speak for 5 of 31 seconds, and the longest silence between two lines takes 12.5.');
  assert.equal(quiet({ spoken: [[1, 4], [5, 7]] }), 'found: There is no real pause between the lines.', 'the words of one line are not the pause between two');
  assert.equal(quiet({ words: null, spoken: [[1, 2.5]] }), 'fine: You speak for 1.5 of 31 seconds.');
  assert.equal(quiet({ words: null }), 'open: The app could not tell that from the finished film. Watch it with this in mind.');
  assert.equal(rulesOf(project).silence.how, 'It can be told once the film is made.');
});

test('Whether the ground stands still is told from what was measured in the clip of every scene', () => {
  const project = film();
  const ground = () => told(rulesOf(project).ground);
  assert.equal(ground(), 'open: The app measures it in every scene that it draws, as soon as that is made.');
  const drawn = (i, row, more = {}) => {
    const scene = project.scenes[i];
    project.media[scene.id] = { pictures: [], picture: null, clip: `${i}.mp4`, clips: [{ file: `${i}.mp4`, key: compositeKey(project, scene), settings: scene.composite, ground: GROUND, ...(row && { beside: { at: '', after: null, rows: [{ id: 'ground', at: null, ...row }] } }), ...more }] };
  };
  const still = { state: 'fine', text: 'The ground stands still, looked at in 3 moments of the clip.' };
  drawn(0, null);
  assert.equal(ground(), 'open: The app could not measure it. Look at the grass and the soil yourself.');
  drawn(0, still);
  assert.equal(ground(), 'fine: Measured in scene 1, right after it was drawn: no piece of the soil moves.');
  drawn(2, still); drawn(1, null);
  assert.equal(ground(), 'fine: Measured in scenes 1 and 3, right after they were drawn: no piece of the soil moves. In scene 2 that could not be measured.');
  // One of them is from before the ground stood still. That is no mistake of the film, and there is a button for it.
  project.scenes[1].composite.background.wind = 1;
  drawn(1, null, { ground: undefined });
  assert.equal(ground(), 'open: In scene 2 it still moves in the wind, as the app drew it before. Have it made once more.');
  assert.deepEqual(openFindings(project).filter((f) => f.id === 'ground').map((f) => [f.n, f.state, f.from]), [[2, 'found', 'scenes']], 'and it is said once');
  // What was measured in a clip stands with its scene already, and isn't said there a second time.
  drawn(1, { state: 'found', at: 1.5, text: 'The ground itself moves at 1.5 seconds.' });
  const { state, items } = rulesOf(project).ground;
  assert.deepEqual([state, items.map((x) => [x.n, x.text, x.at])], ['found', [[2, 'The ground itself moves at 1.5 seconds.', Math.round((project.scenes[0].composite.seconds + 1.5) * 10) / 10]]]);
  assert.deepEqual(scenesNow(project)[1].rows.filter((r) => r.id === 'ground').map((r) => r.text), ['The ground itself moves at 1.5 seconds.']);
  // The video AI has made another film out of them.
  project.direction = takenOver(project);
  project.options.kind = 'film';
  assert.match(ground(), /^open: It can be told once the film is made\.$/);
});

test('In the finished film the glance is looked for when it should come, and at no other time', () => {
  const project = film();
  const [from] = rulesOf(project).glance.how.match(/[\d.]+/).map(Number);
  // How the eyes look, as it was measured twice a second: 1 like in the picture, less when they look somewhere else.
  const seen = (looks, rule = 'glance') => {
    const moments = Array.from({ length: 78 }, (_, i) => [i / 2, { size: 200, seen: 1, fits: 0.8, same: 0.9, firm: 0.9, bent: 0.001, colours: 0, tint: 1, wide: 1, should: 1, away: 0.001, eyes: looks(i / 2) }, null]);
    return rulesOf(project, { findings: {}, evidence: { seen: { seconds: 39.5, dark: null }, scenes: [], words: null, moments: null, alike: [{ asset: 'rover', name: 'Pip in the Rover', sort: 'vehicle', made: false, marked: true, parts: [], moments }] } })[rule];
  };
  const when = (a, b) => (t) => (t >= a && t <= b ? 0.2 : 0.95);
  assert.match(told(seen(when(from, from + 1.4))), /^fine: Seen in the finished film from [\d.]+ to [\d.]+ seconds\.$/);
  assert.match(told(seen(() => 0.95)), /^found: The glance can't be seen in the finished film\.$/);
  // The app draws the eyes itself. While the car shakes over the hill they are measured less well, and that is no second glance.
  assert.equal(seen((t) => (when(from, from + 1.4)(t) < 0.5 || t > from + 6 ? 0.2 : 0.95)).state, 'fine');
  assert.match(told(seen(when(from + 6, from + 8))), /^found: The glance can't be seen in the finished film\.$/);
  // Where the eyes can't be measured the scenes themselves say how it is.
  assert.match(told(seen((t) => (Math.abs(t - from) < 3 ? null : 0.95))), /^fine: From .* after the engine has started\.$/);
  // Nobody laid a 3D file next to a picture, and that is said.
  assert.doesNotMatch(told(seen(() => 0.95, 'alike')), /3D file/);
  Object.assign(project.kit.can, { kind: 'model' });
  assert.match(told(seen(() => 0.95, 'alike')), /^fine: Pip in the Rover .* Fuel can is a 3D file: the app draws it anew in every picture and can't compare it\.$/);
});

test('Words that are written and that nobody says in the finished film are told, unless somebody has left them out', () => {
  const project = film();
  const lines = (more) => {
    const scenes = project.scenes.map((s, i) => ({ id: s.id, n: i + 1, from: i * 10, to: i * 10 + 10, line: s.narration }));
    return rulesOf(project, { findings: {}, evidence: { seen: { seconds: 30, dark: null }, scenes, words: null, moments: null, ...more } }).lines;
  };
  assert.match(told(lines({ speaks: true, spoken: [[2, 3], [12, 13]] })), /^fine: 2 scenes have words/);
  assert.deepEqual(lines({ speaks: true, spoken: [[2, 3]] }).items.map(({ text, n, at }) => [text, n, at]), [['Nobody says "Look here." in the finished film.', 2, 10]]);
  assert.deepEqual([lines({ speaks: false }), lines({ speaks: true, spoken: [] })].map((l) => l.items.map((i) => i.n)), [[1, 2], [1, 2]]);
  assert.equal(lines({ speaks: false, leftOut: true }).state, 'fine');
  assert.equal(lines({ speaks: true }).state, 'fine', 'a film from before the app wrote down when somebody speaks');
});

test('The report says scene by scene what was measured, and nothing of a clip that is not the one in the film any more', () => {
  const project = film();
  const [one, two, three] = project.scenes;
  const clip = (scene, file, more = {}) => ({ pictures: [], clips: [{ file, key: compositeKey(project, scene), settings: scene.composite, ...more }], picture: null, clip: file });
  project.media[one.id] = clip(one, 'one.mp4', { beside: { at: 'now', rows: [{ id: 'alike', state: 'fine', text: 'Fuel can looks like your picture.', at: null }, { id: 'glance', state: 'found', text: 'The look to the side can\'t be seen in the clip.', at: 3.2 }] } });
  project.media[two.id] = clip(two, 'two.mp4');
  project.media[three.id] = clip(three, 'three.mp4', { key: 'as it was before', beside: { at: 'before', rows: [{ id: 'alike', state: 'fine', text: 'Everything was fine.', at: null }] } });
  project.approval = { measured: { 'two.mp4': [{ asset: 'rover', name: 'Rover', state: 'changed', text: 'Rover has other colours than in your picture.' }, { asset: 'can', name: 'Fuel can', state: 'unsure', text: 'Fuel can is too small to compare it.' }] } };
  const dark = 'Hardly anything can be seen from 1 to 2 seconds.';
  const seen = measuredByScene(project, { findings: { black: { id: 'black', state: 'found', items: [{ text: dark, at: 1, n: 1 }, { text: dark, at: 1, n: 1 }] }, soft: { id: 'soft', state: 'fine', items: [] } } });
  assert.deepEqual(seen.map((s) => [s.n, s.name, s.url, s.moves]), [[1, 'Scene 1', `/files/${project.id}/media/one.mp4`, true], [2, 'Scene 2', `/files/${project.id}/media/two.mp4`, true], [3, 'Scene 3', null, false]]);
  assert.deepEqual(seen[0].rows.map((r) => [r.state, r.text, r.at]), [['fine', 'Fuel can looks like your picture.', null], ['found', 'The look to the side can\'t be seen in the clip.', 3.2], ['found', `In the finished film: ${dark}`, null]]);
  assert.deepEqual(seen[1].rows.map((r) => r.state), ['found', 'open']);
  assert.deepEqual(seen[2].rows.map((r) => [r.state, r.text]), [['open', 'It was changed since it was made, so what was measured before doesn\'t count any more.']]);
  assert.deepEqual(measuredByScene({ ...project, media: {} }).map((s) => [s.url, s.rows]), [[null, []], [null, []], [null, []]]);
});

test('Who has what in the film: from when to when a hand has something, also over the border of two scenes', () => {
  const held = (project) => {
    let at = 0;
    const starts = project.scenes.map((s) => { const one = { id: s.id, at }; at += s.composite.seconds; return one; });
    return { ...plannedFor(project, { file: 'film.mp4', film: true, durationSec: at, starts }).held, starts };
  };
  const project = film();
  const { all, lost, told, starts } = held(project);
  const [take] = planOf(project, project.scenes[1].composite).you.holds;
  assert.deepEqual([all.length, lost, told], [1, [], true]);
  assert.ok(Math.abs(all[0].from - starts[1].at - take.from) < 0.06, `${all[0].from}`);
  assert.equal(sayHeld(all), `Your right hand takes the Fuel can at ${all[0].from} seconds, and has it until the end.`, 'one sentence, though it has it in two scenes');
  assert.equal(rulesOf(project).can.how, `It stands on the ground until ${all[0].from} seconds, and is picked up once.`, 'the direction names the same second');

  // It is put down in the second scene, and nobody has it in the third.
  const put = held(film({ steps: [DO('s', 'back'), DO('p', 'put', { thing: 't2' }), DO('l', 'look', { to: 't1', seconds: 0.4 })] }));
  assert.match(sayHeld(put.all), /^Your right hand takes the Fuel can at [\d.]+ seconds, and puts it down at [\d.]+\.$/);
  assert.ok(put.all[0].to > put.all[0].from && put.all[0].to < put.starts[2].at && !put.lost.length);

  // Somebody has changed the last scene so that it begins without it, or the first one so that it begins with it.
  const gone = film(); const c = structuredClone(gone.scenes[2].composite); delete c.you.has; gone.scenes[2].composite = cleanScene(c);
  assert.deepEqual(held(gone).lost.map((l) => [l.n, l.at, l.text]), [[3, held(gone).starts[2].at, 'The Fuel can is no longer in your right hand when scene 3 begins.']]);
  const had = film(); const d = structuredClone(had.scenes[0].composite); d.you.has = { right: 't2' }; had.scenes[0].composite = cleanScene(d);
  assert.match(sayHeld(held(had).all), /^Your right hand has the Fuel can from the beginning, and has it until the end\./);
  // A film without a direction says it itself, the others leave it to their direction.
  delete gone.direction;
  assert.equal(held(gone).told, false);
});
