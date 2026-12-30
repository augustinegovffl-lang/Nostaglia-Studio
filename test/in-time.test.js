// A scene that has become longer or shorter while the one after it is there already. Somebody who only stands still breathes, and their head moves a little, and
// the wind goes through the grass. All of that goes by the time of the film, so it has to be at the same moment where two scenes meet, or the picture jumps.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ownLibrary } from './own-library.js';

const { ok, add } = await ownLibrary(test);
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { filmTime, focal, RAD } = await import('../public/composite/moves.js');
const { eyesOf } = await import('../public/composite/you.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { goesOn, goOnAgain, inTime, nextStart } = await import('../public/composite/stories.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { getProject, saveProject } = await import('../src/storage.js');

const picture = (id, name, type) => ({ id, name, kind: 'picture', original: [{ file: `${id}.png` }], width: 400, height: 500, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, from: { id: `p-${id}`, name, type } });
const kit = { ned: picture('ned', 'Paper figure', 'character'), can: picture('can', 'Plain canister', 'prop'), hill: { ...picture('hill', 'A hill', 'place'), width: 1080, height: 1920 }, field: { ...picture('field', 'A field', 'place'), width: 1080, height: 1920 } };
const long = (scene, more = 0) => ({ ...scene, seconds: Math.round((Math.ceil(planOf({ kit }, scene).you.seconds * 10) / 10 + more) * 100) / 100 });
// Three scenes of one movement: they look for a moment, walk up to somebody, and stand there.
function film() {
  const first = long(cleanScene({ ...blankScene(), background: { asset: 'hill', wind: 1 }, camera: { kind: 'you' }, things: [{ id: 't1', asset: 'ned', name: 'Ned', tall: 1.7, keys: [{ t: 0, side: 0.4, far: 7 }] }, { id: 't2', asset: 'can', name: 'Canister', tall: 0.4, keys: [{ t: 0, side: 1.4, far: 5 }] }], you: { does: [{ id: 'a', what: 'wait', seconds: 3 }] } }));
  const next = (from, does) => { const on = onwardFrom({ kit }, from); return cleanScene(long(cleanScene({ ...on, seconds: 60, you: { ...on.you, does } }))); };
  const second = next(first, [{ id: 'b', what: 'walk', to: 't1', near: 2.5 }]);
  return { kit, scenes: [first, second, next(second, [{ id: 'c', what: 'wait', seconds: 5 }])].map((composite, i) => ({ id: `s${i + 1}`, composite })) };
}
// How far the picture jumps where scene i goes over into the next one, in points of a picture that is 1080 wide. What is four metres away counts.
function jump({ scenes }, i) {
  const [a, b] = [planOf({ kit }, scenes[i].composite), planOf({ kit }, scenes[i + 1].composite)];
  const [one, two, f] = [eyesOf(a, a.seconds), eyesOf(b, 0), focal(a.view) * 1920];
  return Math.hypot((one.yaw - two.yaw) * RAD * f + ((one.x - two.x) / 4) * f, (one.pitch - two.pitch) * RAD * f + ((one.y - two.y) / 4) * f);
}
// The same scene, only that they stand there so much longer at its end.
const longer = (scene, more) => cleanScene({ ...scene, seconds: scene.seconds + more, you: { ...scene.you, stay: (scene.you.stay ?? 0) + more } });

test('Where a scene has another length now, the next one still begins exactly where it ends', () => {
  const jumps = [];
  for (const i of [0, 1]) for (const more of [0.4, 1, 1.7, 2.5]) {
    const project = film();
    assert.ok(jump(project, i) < 0.5 && goesOn(project, i + 1), 'before anything is changed');
    const { since } = project.scenes[i + 1].composite.you.start;
    assert.equal(nextStart(project, i), project.scenes[i + 1].composite.you.start);
    project.scenes[i].composite = longer(project.scenes[i].composite, more);
    jumps.push(jump(project, i));
    assert.equal(goesOn(project, i + 1), false, 'nobody has taken care of it yet');
    project.scenes[i].composite = inTime(project, i);
    const plan = planOf(project, project.scenes[i].composite);
    assert.equal(project.scenes[i].composite.you.until, since);
    assert.ok(Math.abs(filmTime(plan.you, plan.seconds) - since) < 1e-6 && filmTime(plan.you, 0) === (plan.you.since ?? 0), 'it begins at the same moment of the film as before, and ends at the same one');
    assert.ok(jump(project, i) < 0.5, `${more} seconds more in scene ${i + 1}: it jumps by ${jump(project, i)} points`);
    assert.equal(goesOn(project, i + 1), true);
    assert.deepEqual(inTime(project, i), project.scenes[i].composite, 'and that is all that there is to do');
  }
  assert.ok(Math.max(...jumps) > 5, `without it one would see a jump: ${jumps.map((n) => n.toFixed(1))}`);
});

test('Nothing is changed where nothing has to be, and wind and breath never become slow motion', () => {
  const project = film();
  for (const i of [0, 1, 2]) assert.deepEqual(inTime(project, i), project.scenes[i].composite);
  assert.equal(nextStart(project, 2), null, 'nothing comes after the last one');
  const [first] = project.scenes;
  const was = structuredClone(first.composite);
  // As long as before again, and it is the very same scene as before, so its clip still fits it.
  first.composite = longer(was, 1);
  first.composite = inTime(project, 0);
  assert.ok(first.composite.you.until);
  first.composite = inTime(project, 0, cleanScene({ ...first.composite, seconds: was.seconds, you: { ...first.composite.you, stay: was.you.stay } }));
  assert.deepEqual(first.composite, was);
  // Three times as long is too much. Then the next one has to go on from there again, and it says so.
  first.composite = longer(was, was.seconds * 2);
  first.composite = inTime(project, 0);
  assert.deepEqual([first.composite.you.until, goesOn(project, 1)], [undefined, false]);
  project.scenes[1].composite = goOnAgain(project, 1);
  assert.deepEqual([goesOn(project, 1), project.scenes[1].composite.you.start.since], [true, Math.round(first.composite.seconds * 1000) / 1000]);
  assert.equal(goesOn(project, 2), false, 'that one ends later now than the last one has begun, and no wind blows backwards');
  // After a small change the one in the middle takes all of it, and the last one stays as it is.
  const other = film();
  other.scenes[0].composite = longer(other.scenes[0].composite, 1);
  other.scenes[1].composite = goOnAgain(other, 1);
  assert.deepEqual([other.scenes[0].composite.you.until, other.scenes[1].composite.you.until, goesOn(other, 1), goesOn(other, 2)], [undefined, other.scenes[2].composite.you.start.since, true, true]);
  assert.ok(jump(other, 0) < 0.5 && jump(other, 1) < 0.5);
  // At another place it is meant as a cut, and a scene that nobody walks through has no time of the film.
  project.scenes[1].composite.background.asset = 'field';
  assert.equal(nextStart(project, 0), null);
  assert.equal(inTime({ kit, scenes: [{ composite: blankScene() }, project.scenes[1]] }, 0).you, undefined);
});

test('The app does that by itself when somebody saves the scene, and the page of the scene in the same way', async () => {
  const who = await add('wren', 'hill');
  const { id } = await ok('POST', '/api/composites', { title: 'Longer', uses: [{ profile: who.wren }], background: { profile: who.hill }, seconds: 2 });
  const project = getProject(id);
  const [thing] = project.scenes[0].composite.things;
  const all = (scene) => cleanScene({ ...scene, seconds: Math.ceil(planOf(project, scene).you.seconds * 10) / 10 });
  const one = all(cleanScene({ ...project.scenes[0].composite, camera: { kind: 'you' }, you: { does: [{ id: 'a', what: 'walk', to: thing.id, near: 2 }] } }));
  const on = onwardFrom(project, one);
  project.scenes = sanitizeScenes([{ title: 'Over there', composite: one }, { title: 'And then', composite: all(cleanScene({ ...on, you: { ...on.you, does: [{ id: 'b', what: 'wait', seconds: 2 }] } })) }]);
  saveProject(project);
  const { since } = project.scenes[1].composite.you.start;
  const change = async (composite) => { const p = getProject(id); return (await ok('PUT', `/api/projects/${id}`, { part: true, scenes: p.scenes.map((s, i) => ({ id: s.id, ...(i === 0 && { composite, durationSec: composite.seconds }) })) })).scenes; };
  const now = longer(one, 1.2);
  const [first, second] = await change(now);
  assert.equal(first.composite.you.until, since);
  assert.deepEqual(second.composite, project.scenes[1].composite, 'the next one stays as it is');
  // Were the two not the same, the page would take its own one for a change that isn't saved yet.
  assert.equal(JSON.stringify(first.composite), JSON.stringify(inTime(project, 0, now)));
  const [again] = await change(one);
  assert.deepEqual(again.composite, project.scenes[0].composite);
  // Another sound changes nothing that is seen, also not where the next one was put together by an older version of the app, for other eyes. Another length does.
  const older = getProject(id);
  older.scenes[1].composite.you.start.used = 0.3;
  saveProject(older);
  const [heard] = await change({ ...one, sound: { ...one.sound, place: 'rain' } });
  assert.deepEqual([heard.composite.sound.place, heard.composite.you], ['rain', one.you]);
  assert.equal((await change(now))[0].composite.you.lands.used, 0.3);
});
