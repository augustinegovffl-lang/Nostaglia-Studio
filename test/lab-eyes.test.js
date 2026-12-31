// What the AI Lab can compare in a scene that somebody sees with their own eyes: how fast they walk, where they look on the way, how long they look before they
// do anything, how long somebody looks at them, how fast a vehicle drives away, and how much of the light of the place lies on everybody. One thing is changed,
// and everything that depends on it stays where it belongs. The things are plain shapes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { noBrowser, ownLibrary } from './own-library.js';

const { ok, agreed, add } = await ownLibrary(test);
const { applyChange, choicesFor, differences, whyNotVary } = await import('../src/lab/variables.js');
const { one } = await import('../src/autopilot/db.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { viewKey } = await import('../public/composite/nearer.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { getProject, saveProject } = await import('../src/storage.js');

const picture = (id, name, type, w, h, more = {}) => ({ id, name, kind: 'picture', original: [{ file: `${id}.png` }], width: w, height: h, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, from: { id: `p-${id}`, name, type }, ...more });
const eye = (x) => ({ x, y: 0.2, r: 0.03, edge: [] });
const kit = {
  can: picture('can', 'Plain canister', 'prop', 400, 520), cart: picture('cart', 'Cart', 'vehicle', 900, 450, { wheels: [{}, {}] }),
  ned: picture('ned', 'Paper figure', 'character', 300, 900, { eyes: [eye(0.4), eye(0.6)] }),
  // Its road goes to the right, up the hill and down behind it.
  hill: picture('hill', 'A hill', 'place', 1080, 1920, { road: { line: [[1, 7, 0], [6, 8.6, 0.3], [11, 11, 1], [16, 14, 2], [20, 17, 1.6], [25, 20, -1]], top: 3, of: viewKey({ ...blankScene(), background: { asset: 'hill' } }) } }),
};
const THINGS = [
  { id: 't1', asset: 'can', name: 'Canister', tall: 0.36, keys: [{ t: 0, side: 0.75, far: 3.1 }] }, { id: 't2', asset: 'cart', name: 'Cart', tall: 1.5, keys: [{ t: 0, side: 1.6, far: 7 }] },
  { id: 't3', asset: 'ned', name: 'Ned', tall: 1.7, keys: [{ t: 0, side: -0.4, far: 6 }], ignores: true },
];
const secondsFor = (scene) => Math.ceil(planOf({ kit }, scene).you.seconds * 10) / 10;
function filmOf(...scenes) {
  return {
    id: 'lab-eyes', options: { kind: 'composite' }, kit,
    scenes: scenes.map(({ does, looks, words = '', ...you }, i) => {
      const c = cleanScene({ ...blankScene(), background: { asset: 'hill' }, camera: { kind: 'you' }, things: THINGS.map((x) => (looks && x.id === 't3' ? { ...x, eyes: { keys: looks } } : x)), you: { does: does.map((a, n) => ({ id: `a${n + 1}`, ...a })), ...you } });
      const [seconds, { says }] = [secondsFor(c), planOf({ kit }, c).you];
      return { id: `s${i + 1}`, title: `Scene ${i + 1}`, narration: words, composite: { ...c, seconds }, durationSec: seconds, ...(says !== undefined && { sayAt: Math.round((says + 0.1) * 100) / 100 }) };
    }),
  };
}
const versionsOf = (id, project) => choicesFor(id, project).map(({ label, change }) => ({ label, change, p: applyChange(structuredClone(project), change) }));
const youOf = (project, i = 0) => planOf(project, project.scenes[i].composite).you;
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);

test('How fast somebody walks: the same way in more or less time, and everything else stays with what happens around it', () => {
  // They wait, walk up to somebody, the engine starts, and then somebody looks to the side.
  const film = filmOf({ does: [{ what: 'wait', seconds: 2 }, { what: 'walk', thing: 't3' }, { what: 'starts', thing: 't2', seconds: 0.5 }, { what: 'wait', seconds: 4 }] });
  const before = youOf(film);
  const starts = before.does.find((d) => d.what === 'starts');
  film.scenes[0].composite.things[2].eyes = { keys: [{ t: starts.to + 1, x: -0.9, y: 0 }, { t: starts.to + 2.5 }] };
  assert.equal(whyNotVary('steps', film), null);
  const [asIs, slower, faster] = versionsOf('steps', film);
  assert.deepEqual([asIs.label, slower.label, faster.label, asIs.change], ['As it is', 'Slower', 'Faster', {}]);
  assert.deepEqual(asIs.p, film, 'the first one is the scene as it is');
  for (const [{ p, label }, by] of [[slower, 0.75], [faster, 1.3]]) {
    const you = youOf(p);
    const [was, is] = [before.walks[0], you.walks[0]];
    assert.deepEqual(is.points, was.points, `${label}: the same way`);
    assert.ok(by < 1 ? is.to - is.from > was.to - was.from + 0.5 : is.to - is.from < was.to - was.from - 0.4, `${label}: ${is.to - is.from} instead of ${was.to - was.from}`);
    near(p.scenes[0].durationSec - film.scenes[0].durationSec, you.seconds - before.seconds, 0.02, label);
    assert.equal(p.scenes[0].composite.seconds, p.scenes[0].durationSec);
    // The glance comes a second after the engine in every version, and is as long as it was.
    const { keys } = p.scenes[0].composite.things[2].eyes;
    const engine = you.does.find((d) => d.what === 'starts').to;
    near(keys[0].t - engine, 1, 0.03, label);
    near(keys[1].t - keys[0].t, 1.5, 0.03, label);
    assert.deepEqual(differences(film, p), ['the movement', 'how long the scenes are']);
  }
});

test('How long somebody looks first: everything else is the same, only sooner or later', () => {
  const film = filmOf({ does: [{ what: 'wait', seconds: 3 }, { what: 'walk', thing: 't3' }], looks: [{ t: 1.6, x: -0.9, y: 0 }, { t: 3 }] }, { does: [{ what: 'wait', seconds: 2 }] });
  const all = versionsOf('pause', film);
  // Half a second before the glance is too late to be left out, so the short one is not as short as it could be.
  assert.deepEqual(all.map((v) => v.label), ['3 seconds', '4.5 seconds', '1.7 seconds']);
  for (const { p } of all.slice(1)) {
    const later = youOf(p).walks[0].from - youOf(film).walks[0].from;
    near(p.scenes[0].durationSec - film.scenes[0].durationSec, later, 0.02);
    const [was, is] = [film, p].map((x) => x.scenes[0].composite.things[2].eyes.keys.map((k) => k.t));
    is.forEach((t, i) => near(t - was[i], later, 0.02, 'the glance'));
    near(youOf(p).walks[0].to - youOf(p).walks[0].from, youOf(film).walks[0].to - youOf(film).walks[0].from, 0.01, 'as fast as before');
    assert.deepEqual(p.scenes[1], film.scenes[1], 'only the first scene begins with it');
  }
  assert.deepEqual(choicesFor('pause', filmOf({ does: [{ what: 'walk', thing: 't3' }] })).map((c) => c.label), ['0.6 seconds', '2.1 seconds', '1.4 seconds'], 'shorter than that nobody would notice, so the third one lies between them');
  assert.deepEqual(choicesFor('pause', filmOf({ does: [{ what: 'walk', thing: 't3' }], wait: 0 })).map((c) => c.label), ['At once', '1.5 seconds', '0.8 seconds']);
});

test('The words of the viewer begin where their step says so in every version, and otherwise as much sooner or later as everything around them', () => {
  const said = filmOf({ words: 'Oh, hello.', does: [{ what: 'wait', seconds: 1.5 }, { what: 'say', seconds: 1.2 }, { what: 'walk', thing: 't3' }, { what: 'say', seconds: 1 }] });
  const at = (p) => p.scenes[0].sayAt;
  assert.ok(at(said) > 1.4, `${at(said)}`);
  for (const { p, label } of versionsOf('pause', said).slice(1)) {
    near(at(p), youOf(p).says + 0.1, 0.02, label);
    near(at(p) - at(said), p.scenes[0].durationSec - said.scenes[0].durationSec, 0.03, label);
  }
  for (const { p, label } of versionsOf('steps', said).slice(1)) near(at(p), at(said), 0.02, `${label}: they are said before the walk`);
  // Somebody has set by hand when the words begin, which is while they walk.
  const free = filmOf({ words: 'Oh, hello.', does: [{ what: 'wait', seconds: 1 }, { what: 'walk', thing: 't3' }, { what: 'wait', seconds: 1 }] });
  const [way] = youOf(free).walks;
  free.scenes[0].sayAt = Math.round(((way.from + way.to) / 2) * 100) / 100;
  for (const { p, label } of versionsOf('steps', free).slice(1)) { const [w] = youOf(p).walks; near(at(p), (w.from + w.to) / 2, 0.05, label); }
  const silent = filmOf({ does: [{ what: 'walk', thing: 't3' }] });
  assert.ok(versionsOf('pause', silent).every(({ p }) => p.scenes[0].sayAt === undefined), 'where nobody speaks there is nothing to set');
});

test('Where somebody looks on their way: down once, or ahead all the time, at the same pace', () => {
  const film = filmOf({ does: [{ what: 'wait', seconds: 1 }, { what: 'walk', thing: 't3' }] });
  const [asIs, ahead] = versionsOf('gaze', film);
  assert.deepEqual([asIs.label, asIs.change, ahead.label], ['You look down on the way', {}, 'You keep looking ahead']);
  const lowest = (p) => Math.min(...youOf(p).looks.map((l) => l.down ?? 0));
  assert.ok(lowest(film) < -40, `they look at their own feet: ${lowest(film)}`);
  assert.ok(lowest(ahead.p) > -40, `${lowest(ahead.p)}`);
  assert.deepEqual([youOf(ahead.p).walks, ahead.p.scenes[0].durationSec], [youOf(film).walks, film.scenes[0].durationSec]);
  assert.deepEqual(differences(film, ahead.p), ['the movement']);
  // Somebody has chosen before that they never look down. Then that is the scene as it is, and the other one is the change.
  const [now, down] = versionsOf('gaze', ahead.p);
  assert.deepEqual([now.label, now.change, down.label], ['You keep looking ahead', {}, 'You look down for a moment']);
  const below = (p) => { const [from, to] = youOf(p).looks.filter((l, i, all) => l.down < -40 || all[i - 1]?.down < -40).map((l) => l.at); return to - from; };
  near(below(down.p), 0.8, 0.01, 'the eyes are up again after a moment');
  assert.ok(below(film) > 1.4, `${below(film)}: as long as usual, when nobody has said how long`);
  assert.deepEqual([youOf(down.p).walks, differences(ahead.p, down.p)], [youOf(film).walks, ['the movement']]);
  // Down for a moment already, as with the can in the hand on the way to the one who needs it: then the eyes are not up as it is.
  const [moment, up] = versionsOf('gaze', down.p);
  assert.deepEqual([moment.label, moment.change, up.label], ['You look down on the way', {}, 'You keep looking ahead']);
  assert.deepEqual(youOf(up.p), youOf(ahead.p));
  assert.equal(whyNotVary('gaze', filmOf({ does: [{ what: 'walk', thing: 't1', near: 1.8 }] })), 'The way is so short that you look at where you go all the time.');
  assert.equal(whyNotVary('gaze', filmOf({ does: [{ what: 'wait', seconds: 3 }] })), 'Nobody walks here.');
});

test('How long somebody looks at the viewer, and what comes after it stays as far behind it', () => {
  const film = filmOf({ does: [{ what: 'wait', seconds: 1 }, { what: 'looks', thing: 't3', seconds: 1.4 }, { what: 'looks', thing: 't3', at: 'ahead', seconds: 0.4 }, { what: 'wait', seconds: 1 }] });
  const all = versionsOf('glance', film);
  assert.deepEqual(all.map((v) => v.label), ['1.4 seconds', '2 seconds', '1 second'], 'the one that differs most comes first, and 1.5 seconds would look the same');
  const look = (p) => youOf(p).does.find((d) => d.what === 'looks' && d.at !== 'ahead');
  for (const [{ p, label }, by] of [[all[1], 0.6], [all[2], -0.4]]) {
    near(look(p).from, look(film).from, 0.01, `${label}: it begins at the same moment`);
    near(p.scenes[0].durationSec - film.scenes[0].durationSec, by, 0.03, label);
    assert.deepEqual(p.scenes[0].composite.you.does.map((a) => a.seconds), [1, 1.4 + by, 0.4, 1].map((n) => Math.round(n * 10) / 10), `${label}: only this one`);
    assert.deepEqual(differences(film, p), ['the movement', 'how long the scenes are']);
  }
  assert.equal(whyNotVary('glance', filmOf({ does: [{ what: 'walk', thing: 't3' }] })), 'Nobody looks at you for a moment here.');
});

test('How fast a vehicle drives away along the road, in real seconds, and the quiet after it is as long as before', () => {
  const film = filmOf({ does: [{ what: 'wait', seconds: 1 }, { what: 'drives', thing: 't2', way: 'road', pace: 4 }, { what: 'wait', seconds: 3 }] });
  const all = versionsOf('drive', film);
  const way = (p) => { const d = youOf(p).does.find((x) => x.what === 'drives'); return d.to - d.from; };
  assert.deepEqual(all.map((v) => v.label.split(',')[0]), ['As it is', 'Slower', 'Faster']);
  for (const { p, label } of all) near(Number(label.match(/gone after ([\d.]+) seconds$/)[1]), way(p), 0.06, label);
  const [now, slower, faster] = all.map(({ p }) => way(p));
  assert.ok(slower > now + 0.8 && faster < now - 0.5, [now, slower, faster].join());
  const quiet = (p) => p.scenes[0].durationSec - youOf(p).does.find((x) => x.what === 'drives').to;
  for (const { p, label } of all.slice(1)) near(quiet(p), quiet(film), 0.05, label);
  assert.equal(whyNotVary('drive', filmOf({ does: [{ what: 'drives', thing: 't2', seconds: 2 }] })), 'Nothing drives away along a road here.');
});

test('What would look the same in every version is not offered', () => {
  // The way to what somebody picks up is walked slower and faster too.
  const film = filmOf({ does: [{ what: 'take', thing: 't1' }, { what: 'wait', seconds: 1 }] });
  assert.ok(youOf(film).walks.length, 'they go there');
  const all = versionsOf('steps', film);
  assert.equal(all.length, 3);
  for (const { p, label } of all.slice(1)) assert.notDeepEqual(youOf(p), youOf(film), label);
  const ahead = (from) => { const p = structuredClone(from); p.scenes[0].composite.you.does[0].glance = false; return p; };
  assert.deepEqual(differences(film, ahead(film)), ['the movement']);
  // On a short way they never look down anyway, so nothing changes, although it stands in the list.
  const short = structuredClone(film);
  short.scenes[0].composite.things[0].keys[0].far = 2;
  assert.ok(youOf(short).walks.length, 'they go there as well');
  assert.deepEqual(differences(short, ahead(short)), []);
  assert.equal(whyNotVary('gaze', short), 'The way is so short that you look at where you go all the time.');
});

test('How much of the light of the place lies on everybody, and what can\'t be compared', () => {
  const film = filmOf({ does: [{ what: 'wait', seconds: 3 }] });
  const [, more, less] = versionsOf('light', film);
  assert.deepEqual([film, more.p, less.p].map((p) => Math.round(p.scenes[0].composite.light.much * 100)), [65, 95, 35]);
  assert.deepEqual([differences(film, more.p), differences(film, less.p)], [['the light on the pictures'], ['the light on the pictures']]);
  assert.match(whyNotVary('steps', film), /^Nobody walks/);
  const still = structuredClone(film);
  still.scenes[0].composite.camera = { kind: 'still', much: 1 };
  assert.match(whyNotVary('pause', still), /with your own eyes/);
  assert.equal(whyNotVary('light', still), null);
  assert.match(whyNotVary('light', { options: { kind: 'scenes' }, scenes: [{ narration: '' }] }), /from your own files/);
  assert.match(whyNotVary('camera', film), /your own eyes/);
});

test('The Lab makes a short test out of a longer film: it begins with the scene in which somebody walks', { skip: noBrowser }, async () => {
  const who = await add('wren', 'can', 'hill');
  const made = await ok('POST', '/api/composites', { title: 'Wren waits', uses: [{ profile: who.wren }, { profile: who.can }], background: { profile: who.hill }, seconds: 2 });
  const project = getProject(made.id);
  const c = project.scenes[0].composite;
  const [wren, can] = ['Wren', 'Red can'].map((name) => c.things.find((t) => t.name === name));
  delete wren.sway;
  Object.assign(wren, { keys: [{ t: 0, side: -0.3, far: 5.5 }], tall: 1.7, ignores: true });
  Object.assign(can, { keys: [{ t: 0, side: 1.4, far: 5 }], tall: 0.42 });
  const timed = (scene) => cleanScene({ ...scene, seconds: Math.ceil(planOf(project, scene).you.seconds * 10) / 10 });
  const first = timed(cleanScene({ ...c, things: [wren, can], camera: { kind: 'you' }, you: { does: [{ id: 'a', what: 'wait', seconds: 7 }] } }));
  const on = onwardFrom(project, first);
  const second = timed(cleanScene({ ...on, you: { ...on.you, does: [{ id: 'b', what: 'walk', thing: wren.id }, { id: 'c', what: 'wait', seconds: 1 }] } }));
  project.scenes = sanitizeScenes([first, second].map((composite, i) => ({ title: ['He is there', 'Up to him'][i], composite })));
  saveProject(project);
  const { variables } = await ok('GET', `/api/lab/variables?base=${project.id}`);
  const can_ = variables.filter((v) => !v.not).map((v) => v.id);
  for (const id of ['steps', 'pause', 'light']) assert.ok(can_.includes(id), `${id}: ${variables.find((v) => v.id === id).not}`);
  assert.equal(variables.find((v) => v.id === 'steps').takes.part, true);
  const { id } = await ok('POST', '/api/lab', { base: project.id, variable: 'steps', many: 2 });
  const job = await agreed(one('SELECT id FROM jobs WHERE experiment = ?', id).id);
  assert.equal(job.seen.length, 1, 'the scene is shown beside their pictures once, and not again for every version');
  assert.equal(job.state, 'done', job.error ?? job.note);
  assert.ok((await ok('GET', '/api/autopilot')).events.some((e) => /^Only \d+ seconds of "Wren waits" are compared, from scene 2 on\.$/.test(e.text)));
  const versions = (await ok('GET', `/api/lab/${id}`)).versions.map((v) => ({ ...v, p: getProject(v.project) }));
  assert.deepEqual(versions.map((v) => [v.label, v.p.scenes.map((s) => s.title)]).sort(), [['As it is', ['Up to him']], ['Slower', ['Up to him']]]);
  const long = (label) => versions.find((v) => v.label === label).p.exports.find((x) => x.film).durationSec;
  assert.ok(long('Slower') > long('As it is') + 0.5, `${long('Slower')} and ${long('As it is')}`);
  const after = getProject(project.id);
  assert.deepEqual([after.scenes, after.exports.length], [project.scenes, 0], 'their own film is not touched');
});
