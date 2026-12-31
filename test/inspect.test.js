// The inspector: what is measured in a finished video, what is only an opinion, what nobody has looked at, and the 100 points of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { ffmpeg } from './fake-ai.js';

const dir = sandbox();
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local');
const { clipProblems, measure, tonesOf } = await import('../src/checks.js');
const { CHECKS, choiceCounts, countedFor, JUDGED, judgedSure, sureOf } = await import('../src/inspect/catalogue.js');
const { findingsIn, nextToEachOther, opening } = await import('../src/inspect/findings.js');
const { lookAtFile } = await import('../src/inspect/gather.js');
const { heardLines, judgeStory, prefers, prefersStory, sameFeeling, yesOrNo } = await import('../src/inspect/judge.js');
const { asYou, howFarOff, scoreOf } = await import('../src/inspect/score.js');
const { PARTS } = await import('../src/inspect/rules.js');
const { eyesOf, lookBack, recorded } = await import('../src/inspect/known.js');
const { scriptIn } = await import('../src/inspect/index.js');
const { narratorPython } = await import('../src/local.js');
const { checkPlan } = await import('../public/composite/check.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
// What was counted about Gemma's opinions changes with every count. These tests are about what is made of the numbers.
for (const id of Object.keys(JUDGED)) JUDGED[id] = null;

// Words that are heard one after the other from a second on.
const heard = (text, from = 0.3, each = 0.3) => text.split(' ').map((w, i) => ({ text: w, start: Math.round((from + i * each) * 100) / 100, end: Math.round((from + i * each + each * 0.8) * 100) / 100 }));
const LINES = ['The mouse tried to carry a piano up the stairs.', 'So the piano carried the mouse down again.', 'Now the piano lives in the kitchen.'];
// A good little video in three scenes, as gather.js brings it together. change: what is different about it.
function video(change = {}) {
  const words = LINES.flatMap((line, i) => heard(line, i * 3 + 0.3, 0.25));
  const scene = (i) => ({ id: `s${i}`, n: i + 1, from: i * 3, to: (i + 1) * 3, line: LINES[i], still: false, plan: { place: 'the stairs' }, file: `${i}.mp4`, seen: { drift: { colour: 1, light: 2 } }, eyes: { moments: 3, hints: [] }, spoken: 2.4, review: null });
  const e = {
    seen: { seconds: 9, width: 1080, height: 1920, cuts: [3, 6], frozen: [], dark: [], flashes: [], jumps: [], repeats: 0.02, sound: { loudness: -14.5, peak: -1.5, silent: [] } },
    words, cutsKnown: true, cuts: [3, 6], shots: [0, 3, 6].map((from) => ({ from, to: from + 3, zoom: 1.02, slide: 0.05, own: 14, most: 20, flat: 0.1, sure: 0.9 })), changes: [],
    moments: Array.from({ length: 27 }, (_, i) => ({ at: i / 3, faces: [], words: [{ x: 0.3, y: 0.72, w: 0.4, h: 0.03, letters: 9, tall: 0.022 }] })),
    voice: { tone: 2, span: 6, phrases: 1, swell: 1.6, count: 8, voiced: 7, over: 20, rests: 0.4 },
    mode: 'cartoon', title: 'The piano', oneTake: false, town: false, captions: true, speaks: true, speaker: { name: 'Jade', free: false }, warnings: [], plan: [], melts: false, scenes: [0, 1, 2].map(scene), ...change,
  };
  e.opening = opening(e);
  e.script = scriptIn(e);
  return e;
}
const STORY = { heard: LINES, curious: { points: 3, of: 4, yes: true, why: '' }, listener: { answers: {}, of: 4, missing: [], bored: [] }, ending: { yes: true, why: 'something is different at the end' }, feeling: { wanted: 'warm', left: 'warmth', same: true } };
const stateOf = (e, story = STORY) => Object.fromEntries(Object.values(findingsIn(e, { story })).map((f) => [f.id, f.state]));

test('every one of the 32 checks gets an answer, and what nobody looked at is never called fine', () => {
  const all = findingsIn(video(), { story: STORY });
  assert.equal(Object.keys(all).length, 32);
  const open = Object.values(all).filter((f) => f.state === 'open').map((f) => f.id);
  assert.deepEqual(open.sort(), Object.keys(CHECKS).filter((id) => ['person', 'tool'].includes(CHECKS[id].by)).sort(), 'only what a person has to look at is open, as long as no tool is here');
  assert.ok(Object.values(all).filter((f) => f.state === 'open').every((f) => f.how && f.sure === null));
  assert.deepEqual(Object.values(all).filter((f) => f.state === 'found'), []);
  // Without the helpers, the model and the plan it says that nobody looked, and never that all is well.
  const bare = { ...video({ words: null, shots: null, moments: null, changes: null, voice: null, plan: null, cutsKnown: false, cuts: null }), scenes: [] };
  const none = stateOf(bare, null);
  for (const id of ['twice', 'stranger', 'face', 'clothes', 'gone', 'owner', 'zoom', 'small', 'covers', 'robot', 'said', 'timing', 'jump', 'light', 'story', 'ending']) assert.equal(none[id], 'open', id);
  assert.deepEqual(['black', 'flash', 'frozen', 'mute', 'mix'].map((id) => none[id]), ['fine', 'fine', 'fine', 'fine', 'fine'], 'these need nothing but the file');
});

test('faults in the picture and the sound are found, with the moment and the scene', () => {
  const seen = (more) => video({ seen: { ...video().seen, ...more } });
  const text = (e, id) => findingsIn(e, { story: STORY })[id].items.map((i) => `${i.n ?? '-'}: ${i.text}`);
  const still = video();
  Object.assign(still.shots[0], { flat: 0.95, zoom: 1.2, own: 2 });
  Object.assign(still.shots[1], { flat: 0.9, zoom: -1.15, own: 2 });
  assert.deepEqual(text(still, 'zoom'), ['1: From 0 to 3 seconds nothing moves by itself. It is a still picture that comes closer.', '2: From 3 to 6 seconds nothing moves by itself. It is a still picture that goes away.']);
  const clip = (moves, frozen = []) => ({ ...still, scenes: still.scenes.map((s, i) => (i ? s : { ...s, edited: true, seen: { ...s.seen, moves, frozen } })) });
  assert.deepEqual(text(clip(1.2), 'zoom').map((t) => t[0]), ['2'], 'a filmed scene that the app itself comes closer to is no still picture');
  assert.deepEqual([text(clip(0.1), 'zoom').length, text(clip(1.2, [{ from: 0, to: 2 }]), 'zoom').length], [2, 2], 'unless the clip itself stands still');
  still.shots[1].flat = 0.2;
  assert.equal(stateOf({ ...still, mode: 'cinematic' }).zoom, 'fine', 'a slow film may have one still picture of three');
  assert.deepEqual(text(seen({ frozen: [{ from: 4, to: 5.5 }] }), 'frozen'), ['2: The picture stands completely still from 4 to 5.5 seconds.']);
  assert.equal(stateOf(seen({ repeats: 0.4 })).frozen, 'found', 'it stutters');
  assert.equal(stateOf(seen({ dark: [{ from: 3.2, to: 5 }] })).black, 'found');
  assert.equal(findingsIn(seen({ dark: [{ from: 3.2, to: 5 }] })).black.stops, true, 'and with that it does not pass');
  assert.equal(stateOf(seen({ dark: [{ from: 3.2, to: 3.7 }] })).black, 'fine', 'half a second before a light goes on is a joke');
  const night = video({ words: [...heard('Then the light went out and it was completely dark', 2.5), ...heard('for the piano', 7)], seen: { ...video().seen, dark: [{ from: 3.2, to: 5 }] } });
  assert.equal(stateOf(night).black, 'fine', 'the story says so');
  assert.equal(stateOf(seen({ flashes: [3.05, 6.1] })).flash, 'fine', 'a cut is no flash');
  assert.equal(stateOf(seen({ flashes: [4.2] })).flash, 'found');
  // A strong one looks like a sudden cut to both measurements. After a cut the old picture doesn't come back.
  const strong = video({ seen: { ...video().seen, cuts: [3, 4.2, 4.3, 6], jumps: [4.2, 4.3], flashes: [4.2] }, changes: [4.2], sudden: [4.2] });
  assert.deepEqual([stateOf(strong).flash, stateOf(strong).jump], ['found', 'fine']);
  const cut = video({ seen: { ...video().seen, cuts: [3, 4.2, 6], jumps: [4.2] }, changes: [4.2], sudden: [4.2] });
  assert.deepEqual([stateOf(cut).flash, stateOf(cut).jump], ['fine', 'found']);
  assert.equal(stateOf(video({ changes: [4.4] })).jump, 'found', 'a picture that melts into another one in the middle of a scene');
  assert.equal(stateOf(video({ changes: [3.1] })).jump, 'fine', 'right at a cut');
  assert.equal(stateOf(video({ changes: [3.9], melts: true })).jump, 'fine', 'in a film whose places melt into each other');
  assert.deepEqual(text(video({ oneTake: true, cuts: [], scenes: [], changes: [4.4] }), 'jump'), ['-: At 4.4 seconds the picture melts into a different one, although this film is one long take.']);
  assert.deepEqual(text(video({ oneTake: true, cuts: [], scenes: [], changes: [4.4], sudden: [4.4] }), 'jump'), ['-: At 4.4 seconds the picture suddenly is a different one, although this film is one long take.']);
  assert.deepEqual(text(video({ changes: [4.4], sudden: [4.4] }), 'jump'), ['2: At 4.4 seconds the picture suddenly is a different one, where no cut was planned.']);
  assert.equal(stateOf(video({ cutsKnown: false, cuts: null, changes: [4.4], sudden: [4.4] })).jump, 'fine', 'where nobody knows the cuts, it is one of them');
  assert.equal(stateOf(seen({ flashes: [4.2] })).flash, 'found');
  assert.deepEqual([[4.2], [2, 4.2, 6.4], [4.1, 4.3, 4.5]].map((flashes) => stateOf({ ...seen({ flashes }), town: true }).flash), ['fine', 'fine', 'found'], 'in the town somebody takes a photo, and only flickering is a fault');
  assert.equal(stateOf(seen({ sound: null })).mute, 'found');
  assert.equal(findingsIn(seen({ sound: null })).mute.stops, true);
  assert.equal(stateOf(video({ words: [] })).mute, 'found', 'somebody should speak');
  assert.equal(stateOf(seen({ sound: { loudness: -26, peak: -9, silent: [] } })).mix, 'found');
  const quiet = (words) => seen({ sound: { loudness: -18.6, peak: -5, silent: [], words } });
  assert.deepEqual([undefined, -14, -20].map((words) => stateOf(quiet(words)).mix), ['found', 'fine', 'found'], 'with long quiet stretches around them, the words count');
  assert.deepEqual(text(quiet(-20), 'mix'), ['-: The words are quieter than those in other videos on a phone (-20 instead of about -14 LUFS).']);
  assert.equal(stateOf(video({ voice: { ...video().voice, over: 5 } })).mix, 'found', 'the voice drowns');
  const drift = video();
  drift.scenes[1].seen = { drift: { colour: 9, light: 2 } };
  assert.equal(stateOf(drift).light, 'found');
  // Where the light is worked out for the whole scene, only the viewer looks somewhere else.
  const walks = { ...drift, own: true, scenes: drift.scenes.map((s) => ({ ...s, measured: { moments: 30, found: [], doubles: [] } })) };
  assert.equal(stateOf(walks).light, 'fine');
  assert.equal(stateOf({ ...walks, scenes: walks.scenes.map((s) => ({ ...s, measured: null })) }).light, 'found', 'a clip from before was not measured');
  // The viewer looks up from their own hand to a face, quickly. For what measures the finished film that is another picture without a cut.
  const looksUp = (more) => stateOf({ ...walks, changes: [4.4], ...more }).jump;
  assert.deepEqual([looksUp(), looksUp({ changes: [4.4], sudden: [4.4], seen: { ...walks.seen, jumps: [4.4] } }), looksUp({ own: false }), looksUp({ scenes: walks.scenes.map((s) => ({ ...s, filmBehind: true })) })], ['fine', 'fine', 'found', 'found'], 'only a film of theirs that is the place may have a cut in it');
  // The app knows how much lighter the clip of the video AI gets, because the viewer turns towards the sun in the scene that it was made from.
  const lighter = (turns) => { const v = video(); Object.assign(v.scenes[1], { turns, seen: { drift: { light: 40, colour: 12 }, starts: { light: 90, u: 128, v: 128 }, ends: { light: 130, u: 121, v: 138 } } }); return stateOf(v).light; };
  assert.deepEqual([lighter(undefined), lighter({ light: 35, u: -8, v: 10 }), lighter({ light: 5, u: 0, v: 0 })], ['found', 'fine', 'found']);
});

test('the light of a clip may change as much as in the scene that it was made from', async () => {
  const seen = (light, u = 0, v = 0) => ({ seconds: 3, moves: 2, dark: [], frozen: [], jumps: [], flashes: [], drift: { light, colour: Math.hypot(u, v) }, starts: { light: 90, u: 128, v: 128 }, ends: { light: 90 + light, u: 128 + u, v: 128 + v } });
  const wrong = (turns, ...all) => all.map((s) => clipProblems(s, { seconds: 3, turns }).map((p) => p.what).join());
  assert.deepEqual(wrong(null, seen(30), seen(-30), seen(0, 6), seen(20, 3, 3)), ['colours', 'colours', 'colours', '']);
  // Towards the sun it gets lighter and warmer. Less of it is fine as well, but not the other way round, and not twice as much.
  const sun = { light: 30, u: -8, v: 10 };
  assert.deepEqual(wrong(sun, seen(30, -8, 10), seen(50, -8, 10), seen(0), seen(15, -4, 5)), ['', '', '', '']);
  assert.deepEqual(wrong(sun, seen(60, -8, 10), seen(-30), seen(30, 8, -10), seen(30, -16, 20)), Array(4).fill('colours'));
  // The numbers of the two pictures of a scene and those of a clip are the same ones.
  const [red, blue, clip] = ['red.png', 'blue.png', 'clip.mp4'].map((name) => path.join(dir, name));
  for (const [file, colour] of [[red, '0xb05040'], [blue, '0x405090']]) ffmpeg('-f', 'lavfi', '-i', `color=c=${colour}:s=336x624`, '-frames:v', '1', file);
  ffmpeg('-loop', '1', '-t', '1.5', '-i', red, '-loop', '1', '-t', '1.5', '-i', blue, '-filter_complex', '[0:v][1:v]concat=n=2:v=1,scale=out_color_matrix=bt709:out_range=tv,fps=24,format=yuv420p', '-colorspace', 'bt709', clip);
  const [a, b, { starts, ends }] = [await tonesOf(red), await tonesOf(blue), await measure(clip)];
  for (const key of ['light', 'u', 'v']) assert.ok(Math.abs(a[key] - starts[key]) < 2 && Math.abs(b[key] - ends[key]) < 2, `${key}: ${JSON.stringify([a, starts, b, ends])}`);
});

test('words on the screen and the voice are measured where they are', () => {
  const words = (w, more = {}) => video({ moments: video().moments.map((m) => ({ ...m, words: [{ ...m.words[0], ...w }] })), ...more });
  assert.equal(stateOf(words({ y: 0.46 })).covers, 'found', 'in the middle, where bodies are');
  assert.equal(stateOf(words({ y: 0.9 })).small, 'found', 'under the buttons of the apps');
  assert.equal(stateOf(words({ tall: 0.009 })).small, 'found');
  assert.equal(stateOf(words({ letters: 2 })).small, 'open', 'there should be words, and none were found');
  assert.equal(stateOf(words({ letters: 2 }, { captions: false })).small, 'fine');
  const face = video({ moments: video().moments.map((m, i) => ({ ...m, faces: i % 2 ? [{ x: 0.35, y: 0.65, w: 0.2, h: 0.12, sure: 0.9 }] : [] })) });
  assert.equal(stateOf(face).covers, 'found', 'on a face');
  const flat = findingsIn(video({ voice: { ...video().voice, swell: 0.7 } })).robot;
  assert.ok(flat.state === 'found' && flat.sure < 0.5, 'only a weak hint, and it says so');
  assert.equal(stateOf(video({ speaker: { name: 'Samantha', free: true } })).robot, 'found');
  // The listener writes some words in another way than the script. Only what was really said wrong counts.
  assert.deepEqual(nextToEachOther('Otto pays 3 crowns, there and then', heard('auto pays three crowns their and then')).filter((p) => !p.right), []);
  const wrong = video({ words: [...heard('The house tried to marry a banana up the stairs', 0.3, 0.25), ...heard(LINES[1], 3.3), ...heard(LINES[2], 6.3)] });
  const said = findingsIn(wrong, { story: STORY }).said;
  assert.deepEqual([said.state, said.items.map((i) => i.text)], ['found', ['"mouse" sounded like "house".', '"carry" sounded like "marry".', '"piano" sounded like "banana".']]);
  const late = video({ words: [...heard(LINES[0], 0.3, 0.42), ...heard(LINES[1], 4.4, 0.2), ...heard(LINES[2], 7.2)] });
  assert.deepEqual(findingsIn(late).timing.items.map((i) => i.n), [1], 'the words of the first scene go on into the second');
});

test('a pause that is too long between two lines is found, also when something else can be heard, and the scene before it is cut shorter', () => {
  const talk = (at) => LINES.flatMap((line, i) => heard(line, at[i], 0.2));
  const of = (e) => findingsIn(e, { story: STORY }).timing;
  const slow = of(video({ words: talk([0.2, 4.7, 7.2]) }));
  assert.deepEqual(slow.items.map((i) => [i.n, i.at, i.wants, i.text]), [[1, 2.16, 'shorter', 'After the words of scene 1 nobody says anything for 2.5 seconds.']]);
  assert.equal(of(video({ words: talk([0.2, 4.7, 7.2]), mode: 'cinematic' })).state, 'fine', 'a quiet film may take its time');
  // Nobody knows how long it is quiet when the listener missed the words next to it, and a scene without words is quiet on purpose.
  assert.equal(of(video({ words: talk([0.2, 4.7, 7.2]).filter((w) => w.text !== 'stairs.') })).state, 'fine');
  const middle = video({ words: [...heard(LINES[0], 0.2, 0.2), ...heard(LINES[2], 6.3, 0.2)] });
  middle.scenes[1].line = '';
  assert.equal(of(middle).state, 'fine');
});

// What the page measured in the 3D scene of the town while it drew each scene. found: one list for every scene.
const inTown = (found = [[], [], []], more = {}) => {
  const e = video({ town: true, mode: 'town', ...more });
  e.scenes = e.scenes.map((s, i) => ({ ...s, eyes: null, seen: { drift: null }, measured: found[i] && { moments: 30, found: found[i], doubles: [] } }));
  return e;
};
const fault = (kind, who, bad, times, at = 4.2) => ({ at, kind, who, bad, times, text: `${who} ${kind}` });

test('the town is measured in its own 3D scene, and only what is large and long enough is called a fault', () => {
  const e = inTown([[], [
    fault('sliding', 'guests-0-1', 0.26, 30, 4.4), fault('sliding', 'guests-0-2', 0.26, 30), fault('sliding', 'kevin', 0.3, 6, 4.6), // three who glide
    fault('sliding', 'grandma', 0.18, 1), fault('floating', 'mike', 0.08, 9), fault('collision', 'extra-1+extra-2', 0.1, 9), // too small or too short to be seen
    fault('camera blocked', 'kevin', 0.8, 2), fault('face not seen', 'kevin', 0.6, 1), // these were wrong whenever somebody looked
  ], [fault('caption over face', 'cow', 0.5, 12, 6.5), fault('collision', 'mayor+mike', 0.4, 8, 7), fault('floating', 'dad', 0.24, 12, 7.2), fault('frozen', 'chad', 0.7, 2, 8), fault('take', 'kid-1', 1, 1, 6)]]);
  const all = findingsIn(e);
  assert.deepEqual(all.feet.items, [{ text: 'Kevin and 2 others slide over the ground without walking at 4.2 seconds.', at: 4.2, scene: 's1', n: 2 }]);
  assert.deepEqual(['floating', 'touch', 'covers', 'frozen', 'walking'].map((id) => all[id].items.map((i) => i.text).join()), [
    'Dad floats above the ground at 7.2 seconds.', 'The mayor and Mike stand in each other at 7 seconds.', 'The words cover the face of the cow at 6.5 seconds.', 'Chad is as still as a photo at 8 seconds.',
    'Somebody in the background jumps in the middle of a shot at 6 seconds.']);
  assert.ok(all.touch.stops && !all.feet.stops, 'two people in each other keep a video from passing');
  assert.ok(['feet', 'hands', 'twice', 'gone'].every((id) => all[id].by === 'ruler'));
  assert.equal(all.covers.items[0].as, 'move', 'the director of the town can only be asked for another idea');
  // Two scenes of three have faults.
  const part = (x, id, f = findingsIn(x)) => scoreOf(x, f).parts.find((p) => p.id === 'animation').criteria.find((c) => c.id === id);
  const body = (x) => part(x, 'body');
  assert.deepEqual([part(e, 'steps').points, part(e, 'steps').of], [1, 3], 'somebody slides in one of them, and somebody jumps in another');
  assert.deepEqual([body(e).points, body(e).of], [3.3, 5]);
  // Without any, everything that the 3D scene can tell is checked.
  const good = inTown();
  const { hook, ...fine } = findingsIn(good);
  assert.match(hook.items[0].text, /does not give the rule of the town/, 'these lines are from another kind of video');
  assert.deepEqual(Object.values(fine).filter((f) => f.state === 'found'), []);
  assert.deepEqual(Object.values(fine).filter((f) => f.state === 'open').map((f) => f.id).sort(), ['ending', 'light', 'place', 'story', 'walking']);
  assert.deepEqual(['once', 'same', 'things'].map((id) => scoreOf(good, { hook, ...fine }).parts.find((p) => p.id === 'character').criteria.find((c) => c.id === id).points), [5, 3, 2]);
  // One scene was drawn before the page could measure, so nothing is said about any of them.
  const old = inTown([[], [], null]);
  assert.deepEqual(['feet', 'floating', 'touch', 'twice', 'gone', 'hands'].map((id) => findingsIn(old)[id].state), Array(6).fill('open'));
  assert.equal(body(old).of, 0);
  // Somebody who is there more than once can be a joke of the story.
  good.scenes[2].measured.doubles = [{ at: 6, who: 'mayor', times: 9 }];
  assert.match(findingsIn(good).twice.how, /^The mayor is there 9 times in scene 3/);
  // And what a person says counts more than all of this.
  good.scenes[0].review = { state: 'wrong', mistakes: ['move'], note: 'he walks like a robot' };
  assert.match(findingsIn(good).feet.items[0].text, /You said that something is wrong in scene 1: "he walks like a robot"/);
});

// Scenes of somebody's own files are drawn out of a plan, so what is wrong with them is worked out from it. scenes: who stands where in each of them.
const ownFiles = (scenes) => {
  const assets = { flat: { id: 'flat', kind: 'picture', width: 1600, height: 3200, box: [0, 0, 1, 1] }, body: { id: 'body', kind: 'model', figure: { moves: ['Stands', 'Walks'], can: {}, size: { x: 0.6, y: 1.8, z: 0.4 } } } };
  const e = video({ own: true, mode: 'composite' });
  e.scenes = e.scenes.map((s, i) => ({
    ...s, eyes: null, seen: { drift: null },
    measured: scenes[i] && checkPlan({ seconds: 3, view: { horizon: 0.45, eye: 1.6, fov: 55 }, camera: { kind: 'breath' }, background: { kind: 'picture' }, assets, things: scenes[i].map((t, n) => ({ id: `t${n}`, asset: 'flat', tall: 1.2, ...t })) }),
  }));
  return e;
};
const at = (side, far, t = 0, more = {}) => ({ t, side, far, ...more });

test('a scene of somebody\'s own files says itself who slides, who stands in somebody and who can\'t be seen', () => {
  const mossWalks = { name: 'Moss', asset: 'body', tall: 1.7, acts: { clip: 'Stands', walk: 'Walks' }, keys: [at(0, 5), at(0, 3.4, 2.4)] };
  const good = ownFiles([[{ name: 'Moss', keys: [at(0, 3)] }], [mossWalks], [{ name: 'Moss', keys: [at(-0.6, 4)] }, { name: 'Oil lamp', tall: 0.4, keys: [at(0.6, 3)] }]]);
  const of = (id) => findingsIn(good)[id];
  assert.deepEqual(['feet', 'floating', 'touch', 'gone', 'face', 'clothes', 'twice', 'stranger', 'hands', 'place'].filter((id) => of(id).state !== 'fine' || of(id).by !== 'ruler'), []);
  assert.match(of('feet').how, /^Worked out from where everybody stands at 108 moments/);
  assert.match(of('touch').how, /Whether a hand really holds a thing was not measured/, 'nobody claims more than was looked at');
  const bad = ownFiles([[{ name: 'Moss', keys: [at(-0.7, 4), at(0.7, 4, 1.5)] }], [mossWalks, { name: 'Oil lamp', tall: 0.4, keys: [at(9, 3)] }], [{ name: 'Moss', keys: [at(0, 4)] }, { name: 'Elias', keys: [at(0.1, 4.05)] }]]);
  const all = findingsIn(bad);
  assert.deepEqual(['feet', 'gone', 'touch'].map((id) => [all[id].state, ...all[id].items.map((i) => [i.n, i.at])]), [['found', [1, 0.08]], ['found', [2, 3]], ['found', [3, 6]]]);
  assert.match(all.feet.items[0].text, /^Moss is one flat picture, so it slides over the ground/);
  assert.match(all.gone.items[0].text, /^Oil lamp is never in the picture/);
  assert.match(all.touch.items[0].text, /^Moss and Elias stand at the same spot/);
  assert.ok(all.touch.stops, 'two people in each other keep a video from passing, whoever drew them');
  // A flat picture that is seen from the side makes a face in it narrow.
  const beside = ownFiles([[], [], []]);
  beside.scenes[1].measured.found.push({ kind: 'narrow', who: 'Rover', at: 0.5, times: 20, bad: 0.4, text: 'You see Rover from the side in this scene, and there the face looks up to 40 percent narrower than you drew it.' });
  assert.deepEqual([findingsIn(beside).proportions, findingsIn(good).proportions].map((f) => [f.state, f.items.map((i) => i.text)]), [['found', [beside.scenes[1].measured.found[0].text]], ['fine', []]]);
  // In a film without cuts everything stays where it is, and the viewer looks around. So a thing is only missing when no scene shows it.
  const lamp = (side) => ({ name: 'Oil lamp', tall: 0.4, keys: [at(side, 3)] });
  const round = (sides, more) => { const list = sides.map((side) => [{ name: 'Moss', keys: [at(-0.6, 4)] }, lamp(side)]); const e = Object.assign(ownFiles(list), { oneGo: true, ...more }); e.scenes.forEach((s, i) => { s.has = list[i].map((x) => x.name); }); return e; };
  const gone = (e) => { const { state, by, items } = findingsIn(e).gone; return [state, by, items.map((i) => i.n)]; };
  assert.deepEqual(gone(round([9, 9, 0.6])), ['fine', 'ruler', []]);
  assert.deepEqual(gone(round([9, 9, 9])), ['found', 'ruler', [1, 2, 3]]);
  assert.deepEqual(gone(round([9, 9, 0.6], { oneGo: false })), ['found', 'ruler', [1, 2]], 'after a cut somebody may have put it in the wrong place');
  // Whoever is named as having looked really has: nobody says that Gemma found everything when it never saw this video.
  const things = (e) => scoreOf(e, findingsIn(e)).parts.find((p) => p.id === 'character').criteria.find((c) => c.id === 'things').why;
  const all3 = round([9, 9, 9]);
  for (const s of all3.scenes) s.review = { state: 'kept' };
  assert.deepEqual([gone(all3), things(all3), things(round([9, 9, 0.6]))], [['fine', 'person', []], 'You kept the scenes that the app was not sure about.', 'Everybody and everything that you put into it is in the picture.']);
  const body = (e) => scoreOf(e, findingsIn(e)).parts.find((p) => p.id === 'animation').criteria.find((c) => c.id === 'body');
  assert.equal(body(good).points, body(good).of);
  assert.match(body(good).why, /^Worked out from where everybody stands/);
  assert.ok(body(bad).points < body(bad).of);
  // What the viewer should do there and can't, and what the scene has no time for, see public/composite/you.js.
  const mine = (seconds, does) => {
    const box = (id, type) => ({ id, kind: 'picture', name: id, width: 1600, height: 1600, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, original: [{ file: `${id}.png` }], from: { id, name: id, type } });
    const plan = planOf({ id: 'x', kit: { lamp: box('lamp', 'prop'), moss: box('moss', 'character') } }, cleanScene({ ...blankScene(), seconds, camera: { kind: 'you' }, things: [{ id: 't1', asset: 'lamp', name: 'Oil lamp', tall: 0.4, keys: [at(0.4, 2.2)] }, { id: 't2', asset: 'moss', name: 'Moss', tall: 1.6, keys: [at(-0.4, 4)] }], you: { does } }));
    const e = ownFiles([[], [], []]);
    e.scenes = e.scenes.map((s, i) => (i === 1 ? { ...s, measured: checkPlan(plan) } : s));
    return findingsIn(e).gone;
  };
  const gives = { id: 'a1', what: 'give', thing: 't1', to: 't2' };
  assert.deepEqual([mine(12, [gives]).state, mine(5, [gives]).state], ['fine', 'found']);
  assert.match(mine(5, [gives]).items[0].text, /^What you do takes [\d.]+ seconds, and the scene ends after 5\./);
  assert.match(mine(5, [{ id: 'a1', what: 'touch', thing: 'gone' }]).items[0].text, /^What you should touch is not in the scene any more\.$/);
  // Every scene has to be worked out. A clip from before that says nothing about any of them.
  const old = findingsIn(ownFiles([[], [], null]));
  assert.deepEqual(['feet', 'floating', 'touch', 'gone', 'face'].map((id) => old[id].state), Array(5).fill('open'));
  assert.doesNotMatch(old.face.how, /free tool/, 'and no download is recommended for something that no tool looks at');
});

test('what a person said about a scene counts more than what Gemma sees', () => {
  const twice = [{ what: 'twice', text: 'It sees two mice, and there should be one mouse.' }];
  const e = video();
  e.scenes[1].eyes.hints = twice;
  let f = findingsIn(e, { story: STORY });
  assert.deepEqual([f.twice.state, f.twice.stops, f.twice.items[0].n, f.stranger.state], ['found', true, 2, 'fine']);
  assert.equal(f.twice.sure, sureOf('twice', 'found'), 'as sure as it was on scenes that were counted before');
  e.scenes[1].review = { state: 'kept' };
  f = findingsIn(e, { story: STORY });
  assert.deepEqual([f.twice.state, f.twice.said], ['fine', true]);
  assert.equal(f.hands.state, 'open', 'the other scenes were not looked at yet');
  for (const s of e.scenes) s.review = { state: 'kept' };
  assert.equal(findingsIn(e).hands.state, 'fine');
  e.scenes[2].review = { state: 'wrong', mistakes: ['move'], note: 'the paw goes through the door' };
  f = findingsIn(e);
  assert.deepEqual([f.hands.state, f.hands.items[0].text], ['found', 'You said that something is wrong in scene 3: "the paw goes through the door"']);
  e.scenes[2].review.by = 'autopilot';
  assert.equal(findingsIn(e).hands.state, 'open', 'what the Autopilot noted is nobody\'s opinion');
});

test('how sure a check is comes from scenes that were counted, and a few of them never make it certain', () => {
  assert.deepEqual(countedFor('twice'), countedFor('stranger'));
  assert.ok(sureOf('twice', 'found') > 0.8 && sureOf('twice', 'found') < 1);
  assert.ok(sureOf('clothes', 'fine') < 0.65, 'it overlooks most changed clothes, so "fine" says little');
  assert.equal(countedFor('hands'), null);
});

test('what Gemma says about a story counts only as much as it was right when that was counted', () => {
  // Good at it: found 9 of 10 cut endings, and one false alarm in 10.
  const good = { ending: { found: 9, bad: 10, wrong: 1, good: 10 } };
  assert.ok(judgedSure('ending', 'found', 0.4, good) > 0.8 && judgedSure('ending', 'fine', 0.4, good) > 0.8);
  // No better than a coin, or never a fault found: its word is not worth a point.
  assert.equal(judgedSure('ending', 'found', 0.4, { ending: { found: 5, bad: 10, wrong: 5, good: 10 } }), null);
  assert.equal(judgedSure('ending', 'fine', 0.4, { ending: { found: 0, bad: 10, wrong: 0, good: 10 } }), null);
  assert.equal(judgedSure('ending', 'fine', 0.4, { ending: null }), 0.4, 'nobody has counted it yet');
  assert.deepEqual([choiceCounts('story', { story: null }), choiceCounts('story', { story: { right: 5, of: 10 } }), choiceCounts('story', { story: { right: 2, of: 10 } })], [1, 0, 0]);
  assert.ok(choiceCounts('story', { story: { right: 10, of: 10 } }) > 0.8);
  // In a report: no points, no fault and no "fine" from an opinion that is wrong too often.
  const before = { ...JUDGED };
  try {
    const e = video();
    const bad = { ...STORY, ending: { yes: false, why: 'it just stops' }, curious: { points: 0, of: 4, yes: false, why: 'dull' }, listener: { answers: {}, of: 4, missing: ['who it is about'], bored: [] } };
    const guess = { found: 1, bad: 10, wrong: 1, good: 10 };
    Object.assign(JUDGED, { hook: guess, story: guess, ending: guess, feeling: guess });
    const f = findingsIn(e, { story: bad });
    assert.deepEqual([f.hook, f.story, f.ending].map((x) => x.state), ['open', 'open', 'open']);
    assert.ok([f.hook, f.story, f.ending].every((x) => /wrong about this too often/.test(x.how)), JSON.stringify(f.ending));
    const none = scoreOf(e, f, { story: bad });
    assert.deepEqual(['hook', 'story'].flatMap((id) => none.parts.find((p) => p.id === id).criteria.filter((c) => ['words', 'clear', 'ending'].includes(c.id)).map((c) => c.of)), [0, 0, 0], 'like something that nobody has looked at');
    Object.assign(JUDGED, { hook: null, story: null, ending: { found: 10, bad: 10, wrong: 0, good: 10 }, feeling: null });
    const sure = findingsIn(e, { story: bad });
    assert.deepEqual([sure.ending.state, sure.ending.sure > 0.85, sure.story.state], ['found', true, 'found']);
  } finally { Object.assign(JUDGED, before); }
});

test('only what was looked at gives points, and one critical fault outweighs all of them', () => {
  const e = video();
  const all = scoreOf(e, findingsIn(e, { story: STORY }), { story: STORY });
  assert.equal(Object.values(PARTS).reduce((n, p) => n + p.most, 0), 100);
  assert.equal(all.parts.reduce((n, p) => n + p.most, 0), 100);
  assert.ok(all.of < 80 && all.of > 60, `without a person ${all.of} points can be checked`);
  assert.equal(all.percent, Math.round((all.points / all.of) * 100));
  assert.ok(all.percent > 90 && all.band === 'top', JSON.stringify([all.percent, all.band]));
  const body = all.parts.find((p) => p.id === 'animation').criteria.find((c) => c.id === 'body');
  assert.deepEqual([body.points, body.of, body.why], [0, 0, null], 'bodies were not judged by anybody');
  // The same video, only measured.
  const bare = scoreOf(e, findingsIn({ ...e, scenes: e.scenes.map((s) => ({ ...s, eyes: null })) }), {});
  assert.equal(bare.band, 'open', 'too little of it was checked');
  assert.ok(bare.open.includes('Characters stay the same') && bare.open.includes('Feeling'));
  // A video is no strong candidate only because it is made well. Somebody has to have judged its story.
  const town = inTown();
  const made = scoreOf(town, findingsIn(town));
  assert.ok(made.percent > 90 && made.of >= 50, JSON.stringify([made.percent, made.of]));
  assert.equal(made.band, 'made');
  const known = { ...town, opinion: { story: 1 } };
  assert.equal(scoreOf(known, findingsIn(known)).band, 'top');
  // Somebody is there twice, and everything else is perfect.
  e.scenes[1].eyes.hints = [{ what: 'twice', text: 'It sees two mice.' }];
  const twice = scoreOf(e, findingsIn(e, { story: STORY }), { story: STORY });
  assert.ok(twice.percent > 80 && twice.band === 'stops');
  assert.deepEqual(twice.stops.map((s) => s.id), ['twice']);
  // Somebody's own opinion fills what no machine can tell.
  const liked = video({ opinion: { hook: 1, story: 1, feeling: 0, voice: 1, look: 1, sound: 1 } });
  const mine = scoreOf(liked, findingsIn(liked, { story: STORY }), { story: STORY });
  assert.ok(mine.of > all.of + 15, `${mine.of} instead of ${all.of}`);
  assert.equal(mine.parts.find((p) => p.id === 'feeling').points, 4, 'six of ten points are gone because it did not touch them');
  // Limits and weights can be changed.
  assert.equal(scoreOf(e, findingsIn({ ...video() }, { story: STORY }), { story: STORY, limits: { top: 101, small: 80, scenes: 70, enough: 50 } }).band, 'small');
  const heavy = scoreOf(video(), findingsIn(video(), { story: STORY }), { story: STORY, weights: { ...Object.fromEntries(Object.entries(PARTS).map(([id, p]) => [id, p.most])), hook: 25, sound: 0, look: 5 } });
  assert.deepEqual([heavy.parts[0].most, heavy.parts.at(-1).of], [25, 0]);
});

test('each kind of video is measured with its own numbers', () => {
  const slow = video({ shots: [{ from: 0, to: 9, zoom: 1, slide: 0, own: 10, most: 12, flat: 0, sure: 0.9 }], seen: { ...video().seen, cuts: [4.5] }, cuts: [4.5] });
  const pace = (mode) => scoreOf({ ...slow, mode }, findingsIn({ ...slow, mode }), {}).parts.find((p) => p.id === 'editing').criteria.find((c) => c.id === 'rhythm');
  assert.ok(pace('town').points < pace('cinematic').points, 'what is calm in a film is slow in a town');
  assert.ok(pace('town').points < pace('scenes').points, 'somebody\'s own characters may take their time');
  assert.equal(scoreOf({ ...slow, mode: 'gaming', oneTake: true }, findingsIn({ ...slow, mode: 'gaming', oneTake: true }), {}).parts.find((p) => p.id === 'editing').criteria.find((c) => c.id === 'rhythm').of, 0, 'one long take has no cuts to count');
  // The same for a film out of somebody's own files in which every scene goes on where the one before ended, and the page says why.
  const go = { ...slow, mode: 'composite', oneGo: true, captions: false, moments: slow.moments?.map((m) => ({ ...m, words: [] })) ?? [] };
  const parts = Object.fromEntries(scoreOf(go, findingsIn(go), {}).parts.flatMap((p) => p.criteria.map((c) => [`${p.id} ${c.id}`, c])));
  assert.deepEqual([parts['editing rhythm'].of, parts['editing rhythm'].why], [0, 'There is no cut in it, so nobody counts how long one picture stays.']);
  assert.deepEqual([parts['look letters'].of, parts['look letters'].why], [0, 'There are no words on the screen.'], 'no points for words that are not there');
  // Somebody walks up to a camera that stands still: that is seen, although little moves from one picture to the next.
  const take = (more) => { const e = video({ mode: 'gaming', oneTake: true, words: null, speaks: false, captions: false, scenes: [], cuts: [], seen: { ...video().seen, seconds: 5, cuts: [] }, shots: [{ from: 0, to: 5, zoom: 1, slide: 0, own: 5, most: 12, flat: 0.2, sure: 1, ...more }] }); return [e.opening.change, findingsIn(e).hook.items.map((i) => i.text)]; };
  assert.deepEqual(take({ news: 1.42 }), [1.42, []]);
  assert.deepEqual(take({ news: null }), [5, ['Nothing new is seen in the first 5 seconds.']]);
  assert.deepEqual(take({}), take({ news: null }), 'a report from before that was measured keeps what it said');
});

test('where hardly anybody speaks, a long silence is no fault', () => {
  const words = [...heard(LINES[0], 0.3, 0.2), ...heard(LINES[1], 6.3, 0.2), ...heard(LINES[2], 12.3, 0.2)];
  const scenes = video().scenes.map((s, i) => ({ ...s, from: i * 6, to: (i + 1) * 6 }));
  const rests = (mode) => findingsIn(video({ mode, words, scenes, cuts: [6, 12], seen: { ...video().seen, seconds: 18, cuts: [6, 12] } }), { story: STORY }).timing;
  assert.match(rests('cartoon').items[0].text, /nobody says anything for/);
  assert.equal(rests('scenes').state, 'fine');
});

test('no picture makes up for a story that nobody would watch, but whoever watched it knows better than Gemma', () => {
  const report = (worth, change = {}) => {
    const e = { ...video(), ...change };
    const story = { ...STORY, ...(worth !== undefined && { worth }) };
    const f = findingsIn(e, { story });
    const s = scoreOf(e, f, { story });
    return { f: f.story, band: s.band, part: s.parts.find((p) => p.id === 'story').criteria.find((c) => c.id === 'worth') };
  };
  const dull = { yes: false, points: 0.1, why: 'it is only a list of things that can be seen', trust: 0.92 };
  const { f, band, part } = report(dull);
  assert.deepEqual([f.state, f.sure, f.items[0].text], ['found', 0.92, 'Gemma would not watch it to the end, because it is only a list of things that can be seen.']);
  assert.deepEqual([band, part.points, part.of], ['weak', 0.3, 3]);
  assert.notEqual(report(dull, { opinion: { story: 1 } }).band, 'weak');
  assert.notEqual(report({ ...dull, trust: 0.7 }).band, 'weak', 'not sure enough to do something because of it');
  assert.deepEqual([report({ yes: true, points: 0.9, trust: 0.92 }).band, report({ yes: true, points: 0.9, trust: 0.92 }).f.how], ['top', 'Gemma would watch it to the end.']);
  // Wrong too often in its test, or a writer that can't say it: that is said nowhere, and a story that can only be followed is no strong candidate.
  for (const nobody of [{ ...dull, trust: null }, null]) assert.deepEqual([report(nobody).f.state, report(nobody).band, report(nobody).part.of], ['fine', 'made', 0]);
  assert.equal(report(undefined).band, 'top', 'of a few seconds nobody asked');
});

test('Gemma only hears what is really said, and everything that is compared is asked in both orders', async () => {
  assert.deepEqual(['Yes.', 'no', 'No, yes', 'maybe', ''].map(yesOrNo), [true, false, false, null, null]);
  const asked = [];
  // One that always likes what comes first proves nothing.
  const words = async (q) => { if (q.which) return null; asked.push(q.user); return '1'; };
  assert.equal(await prefers(words, 'Which?', 'a', 'b'), null);
  assert.deepEqual(asked.map((q) => q.split('\n\n')), [['Video 1: a\nVideo 2: b', 'Which? Answer with one number, 1 or 2.'], ['Video 1: b\nVideo 2: a', 'Which? Answer with one number, 1 or 2.']]);
  assert.equal(await prefers(async (q) => (q.user.startsWith('Video 1: b') ? '1' : 'Video 2'), 'Which?', 'a', 'b'), 'b');
  // It names the first one both times, but how sure it is says what it really likes: -0.1 against -2.4 for a, -0.6 against -0.8 for b.
  const sure = (first, second) => { let n = 0; return Object.assign(async (q) => { n += 1; assert.deepEqual([q.which, q.max_tokens], [['1', '2'], 1]); return q.user.startsWith('Video 1: a') ? first : second; }, { times: () => n }); };
  for (const [first, second, better] of [[[-0.1, -2.4], [-0.6, -0.8], 'a'], [[-0.6, -0.8], [-0.1, -2.4], 'b'], [[-0.1, -2.4], [-0.2, -2.1], null]]) {
    const one = sure(first, second);
    assert.equal(await prefers(one, 'Which?', 'a', 'b'), better);
    assert.equal(one.times(), 2);
  }
  // Two whole stories are asked about with the words that the writer's own drafts are chosen with, by letter.
  const told = [];
  const letters = async (q) => { told.push(q); return q.which ? (q.user.startsWith('Story A\n1. good') ? [-0.1, -3] : [-0.3, -1]) : null; };
  assert.equal(await prefersStory(letters, ['good', 'end'], ['dull']), 'a');
  assert.deepEqual([told.length, told[0].which, told[0].user, told[1].user], [2, ['A', 'B'], 'Story A\n1. good\n2. end\n\nStory B\n1. dull', 'Story A\n1. dull\n\nStory B\n1. good\n2. end']);
  assert.equal(await prefersStory(async (q) => (q.which ? null : q.user.startsWith('Story A\n1. good') ? 'B' : 'A.'), ['good'], ['dull']), 'b', 'by the word, when it is the same story in both orders');
  // A writer that can't say it is asked for that only once.
  let tried = 0;
  const can = async (q) => { if (q.which) { tried += 1; return null; } return '1'; };
  for (let i = 0; i < 3; i += 1) assert.equal(await prefers(can, 'Which?', 'a', 'b'), null);
  assert.equal(tried, 1);
  const e = video();
  assert.deepEqual(heardLines(e), LINES);
  assert.equal(heardLines({ ...e, scenes: [] }).length, 3, 'without a plan, sentence by sentence');
  // The listener stutters or misses a word at the edge of a scene. Another sentence than the one in the script is another sentence.
  const slips = structuredClone(e);
  Object.assign(slips.words[1], { text: 'mousemouse' });
  assert.deepEqual(heardLines(slips), LINES);
  assert.deepEqual(heardLines({ ...slips, scenes: slips.scenes.map((s, i) => ({ ...s, line: i ? s.line : 'A cat bought a very old boat last year.' })) })[0], LINES[0].replace('mouse', 'mousemouse'));
  const questions = [];
  const ask = (rest = {}) => async (q) => {
    questions.push(q);
    if (q.system.includes('Two videos begin')) return q.user.indexOf('piano up the stairs."') < q.user.indexOf('Video 2') === !/five minutes/.test(q.user) ? '1' : '2';
    if (q.system.includes('with a few words each')) return 'Who: a mouse\nWant: to get a piano upstairs\nProblem: it is too heavy\nChange: not said\nBored: 2';
    if (q.system.includes('Is something different')) return rest.ends ?? 'Yes';
    if (q.system.includes('just stop in the middle')) return rest.stops ?? 'No';
    return 'Amused';
  };
  const said = await judgeStory(e, ask(), { feeling: 'funny' });
  assert.ok(said.curious.of === 4 && said.curious.points >= 0);
  assert.deepEqual([said.listener.missing.length, said.listener.bored, said.ending.yes, said.feeling.same], [1, [2], true, true]);
  assert.ok(questions.every((q) => !q.user.includes('the stairs"') || !/plan|script/i.test(q.user)));
  // The real Gemma goes on with whatever it reads last, so that is never the story.
  assert.ok(questions.filter((q) => /Answer with one/.test(q.system)).every((q) => /\? Answer with one (word|number)[^\n]*$/.test(q.user)));
  assert.equal((await judgeStory(e, ask({ stops: 'Yes' }), {})).ending, undefined, 'two answers that do not fit together are no answer');
  const short = await judgeStory(e, ask(), { test: true });
  assert.deepEqual([short.ending, short.listener.missing], [undefined, []], 'a few seconds of a longer story need no end');
  assert.match((await judgeStory({ ...e, words: [] }, ask())).why, /Nobody says anything/);
  // Where the viewer only says a few words to somebody in the picture, nobody can follow the story by hearing them. So Gemma is asked how the
  // first of these words sounds and what is left of it, and says nothing about the story.
  questions.length = 0;
  const met = await judgeStory({ ...e, mode: 'scenes' }, ask(), { feeling: 'funny', talks: true, watch: () => assert.fail('nobody can say that from a few words') });
  assert.deepEqual([met.listener, met.ending, met.worth, met.curious.of, met.feeling.same], [undefined, undefined, undefined, 4, true]);
  assert.ok(questions.length && !questions.some((q) => /with a few words each|Is something different|just stop in the middle/.test(q.system)));
  const report = findingsIn({ ...e, mode: 'scenes' }, { story: met });
  assert.deepEqual([report.story.state, report.ending.state, report.story.how], ['open', 'open', met.why]);
  assert.deepEqual([sameFeeling('amused', 'funny'), sameFeeling('scared', 'warm and tender'), sameFeeling('purple', 'warm')], [true, false, null]);
});

test('somebody\'s own numbers show how far the app is off, and two of them prove nothing', () => {
  assert.deepEqual(howFarOff([]), { ratings: 0, off: 0, usually: null });
  const [few, many] = [2, 12].map((n) => howFarOff(Array.from({ length: n }, () => ({ app: 80, you: 50 }))));
  assert.ok(few.off > -15 && many.off < -22, JSON.stringify([few, many]));
  assert.equal(asYou(80, many), 80 + many.off);
  assert.equal(asYou(null, many), null);
});

test('the inspector is checked against videos whose faults somebody wrote down before', async () => {
  const file = path.join(dir, 'known.mp4');
  ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=216x384:r=24:d=4', '-f', 'lavfi', '-i', 'sine=frequency=200:duration=4', '-shortest', '-pix_fmt', 'yuv420p', file);
  const being = (who, looks) => JSON.stringify([{ who, looks, where: 'left', size: 'large' }]);
  const line = (shot, k, type, answer) => JSON.stringify({ shot, k, type, answer, s: 2 });
  const answers = recorded(['a', 'b'].flatMap((shot) => [0, 1, 2].flatMap((k) => [
    line(shot, k, 'living', shot === 'a' ? being('cat', 'orange fur').replace(']', `,${being('cat', 'orange fur').slice(1)}`) : being('cat', 'orange fur')), line(shot, k, 'thing:a red can', shot === 'a' ? 'Yes' : 'No'),
  ])).join('\n'));
  const scene = (id, from, wrong, missing) => ({ id, video: 'v', from, to: from + 2, count: 1, main: { name: 'the cat', looks: 'an orange cat' }, wrong: { twice: wrong, stranger: false, look: false }, things: [{ what: 'a red can', missing }] });
  const labels = { videos: [{ id: 'v', title: 'Known', file, mode: 'cartoon' }, { id: 'w', title: 'Gone', file: `${file}.gone` }], scenes: [scene('a', 0, true, false), scene('b', 2, true, false)] };
  assert.equal(eyesOf(labels.scenes[0], answers(labels.scenes[0])).hints[0].what, 'twice');
  const report = await lookBack(labels, { answers, faults: { v: { black: false, mute: true } }, minutes: { picture: 1, clip: 1 } });
  const by = Object.fromEntries(report.checks.map((c) => [c.id, [c.found, c.bad, c.wrong, c.good]]));
  assert.deepEqual([by.who, by.gone, by.black, by.mute], [[1, 2, 0, 0], [0, 0, 1, 2], [0, 0, 0, 1], [0, 1, 0, 0]], 'found of those with it, and wrong of those without it');
  assert.equal(report.videos[1].gone, true);
  assert.deepEqual([report.videos[0].again, report.videos[0].repair.once, report.videos[0].repair.dollars], [2, 6, 0], 'two pictures and four seconds of clips');
});

const able = spawnSync('python3', ['-c', 'import cv2; assert int(cv2.__version__.split(".")[0]) >= 5']).status === 0;
test('in a real file it tells a zoomed picture from a moving one, sees where one melts into another, and finds the words', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  fs.writeFileSync(narratorPython(), '#!/bin/sh\nexec python3 "$@"\n', { mode: 0o755 });
  const [wall, other, file] = ['wall.png', 'other.png', 'real.mp4'].map((f) => path.join(dir, f));
  const [W, H] = [432, 768];
  ffmpeg('-f', 'lavfi', '-i', `color=0x406080:s=${W * 2}x${H * 2}`, '-vf', "geq=lum='120+60*sin(X/23)*cos(Y/31)+30*sin(X*Y/9000)':cb=110:cr=140", '-frames:v', '1', wall);
  ffmpeg('-f', 'lavfi', '-i', `color=0x806040:s=${W * 2}x${H * 2}`, '-vf', "geq=lum='100+70*cos(X/41)*sin(Y/17)+20*cos(X*Y/7000)':cb=140:cr=110", '-frames:v', '1', other);
  // Three seconds of a still picture that is only enlarged, a hard cut, and two pictures that melt into each other while a box crosses them.
  const letters = Array.from({ length: 9 }, (_, i) => `drawbox=x=${110 + i * 24}:y=560:w=20:h=28:color=black:t=fill,drawbox=x=${114 + i * 24}:y=564:w=12:h=20:color=white:t=fill`).join(',');
  ffmpeg('-loop', '1', '-t', '3', '-r', '24', '-i', wall, '-loop', '1', '-t', '3', '-r', '24', '-i', other, '-loop', '1', '-t', '3', '-r', '24', '-i', wall, '-f', 'lavfi', '-i', 'sine=frequency=220:duration=8.5',
    '-filter_complex', `[0:v]zoompan=z='1+0.1*on/24':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${W}x${H}:fps=24,setsar=1[a];[1:v]scale=${W}:${H},setsar=1,format=yuv420p[b];[2:v]scale=${W}:${H},hflip,setsar=1,format=yuv420p[c];[b][c]xfade=transition=fade:duration=0.5:offset=2.5[bc];[a]format=yuv420p[a1];[a1][bc]concat=n=2:v=1[v0];color=0xe03030:s=90x90:r=24:d=8.5[box];[v0][box]overlay=x='if(lt(t,3),-200,60+50*(t-3))':y=200:shortest=1,${letters}[v]`,
    '-map', '[v]', '-map', '3:a', '-t', '8.5', '-pix_fmt', 'yuv420p', '-crf', '16', file);
  const e = await lookAtFile(file, { cuts: [3] });
  assert.equal(e.shots.length, 3, JSON.stringify(e.shots));
  assert.ok(e.shots[0].flat > 0.7 && e.shots[0].zoom > 1.15, JSON.stringify(e.shots[0]));
  assert.ok(e.changes.length === 1 && Math.abs(e.changes[0] - 5.75) < 0.4, JSON.stringify(e.changes));
  assert.ok(e.moments.filter((m) => m.words.some((w) => w.letters >= 8 && Math.abs(w.y - 564 / H) < 0.02)).length > e.moments.length * 0.8, 'the row of letters is found');
  const f = findingsIn({ ...e, mode: 'cartoon', scenes: [], speaks: false, captions: true, cuts: [3], plan: null, opening: opening({ ...e, mode: 'cartoon' }) });
  assert.deepEqual([f.zoom.state, f.jump.state, f.small.state, f.mute.state], ['found', 'found', 'fine', 'fine'], JSON.stringify([f.zoom, f.jump, f.small]));
  assert.equal(e.shots[0].news, null, 'coming closer to a picture shows nothing new');
  // Somebody comes in from the side, slowly, and nothing else moves. From one picture to the next that is hardly anything.
  const walks = path.join(dir, 'walks.mp4');
  ffmpeg('-loop', '1', '-t', '4', '-r', '24', '-i', wall, '-f', 'lavfi', '-i', 'color=0xe0b020:s=170x460:r=24:d=4', '-filter_complex', `[0:v]scale=${W}:${H},setsar=1[a];[a][1:v]overlay=x='-170+90*t':y=300:shortest=1[v]`, '-map', '[v]', '-pix_fmt', 'yuv420p', '-crf', '16', walks);
  const look = async (name, from) => { const file = path.join(dir, name); ffmpeg(...from, '-pix_fmt', 'yuv420p', '-crf', '16', file); return lookAtFile(file, { cuts: [] }); };
  const [shot] = (await lookAtFile(walks, { cuts: [] })).shots;
  assert.ok(shot.own < 6 && shot.news > 0.5 && shot.news < 2.5, JSON.stringify(shot));
  // Coming up out of the dark is no news either, and hides no picture that stands still.
  const [faded] = (await look('faded.mp4', ['-loop', '1', '-t', '4', '-r', '24', '-i', wall, '-vf', `zoompan=z='1+0.08*on/24':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${W}x${H}:fps=24,setsar=1,fade=in:d=0.5`])).shots;
  assert.ok(faded.news === null && faded.flat > 0.7 && faded.from === 0, JSON.stringify(faded));
  // A cut that nobody announced is found, also between pictures of the same colours, and somebody who runs past is none.
  const [here, there] = [7, 11].map((seed) => { const picture = path.join(dir, `place-${seed}.png`); ffmpeg('-f', 'lavfi', '-i', 'color=0x607080:s=36x64', '-vf', `format=yuv444p,noise=c0s=100:c0f=u:all_seed=${seed},scale=${W}:${H}:flags=bicubic,setsar=1`, '-frames:v', '1', picture); return picture; });
  const cut = await look('cut.mp4', ['-loop', '1', '-t', '2', '-r', '24', '-i', here, '-loop', '1', '-t', '2', '-r', '24', '-i', there, '-filter_complex', '[0:v][1:v]concat=n=2:v=1[v]', '-map', '[v]']);
  assert.deepEqual([cut.changes, cut.sudden, cut.shots.length], [[2], [2], 2]);
  const runs = await look('runs.mp4', ['-loop', '1', '-t', '3', '-r', '24', '-i', here, '-f', 'lavfi', '-i', 'color=0xf0f0f0:s=330x600:r=24:d=3', '-filter_complex', "[0:v][1:v]overlay=x='-330+760*(t-1)':y=120:shortest=1[v]", '-map', '[v]']);
  assert.deepEqual([runs.changes, runs.sudden, runs.shots.length], [[], [], 1]);
});

test('a voice that only says a few words is told from an engine that hums all the time', { skip: !able && 'this computer has no OpenCV 5' }, () => {
  const [RATE, LONG] = [16000, 26];
  const words = [2, 8, 14, 20].flatMap((at) => [0, 0.4, 0.8].map((later) => [at + later, at + later + 0.3]));
  const data = Buffer.alloc(44 + 2 * RATE * LONG);
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(2 * RATE, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(data.length - 44, 40);
  const tone = (turn, loud) => loud * (Math.sin(turn) + 0.5 * Math.sin(2 * turn) + 0.3 * Math.sin(3 * turn));
  let [turn, seed] = [0, 7];
  for (let i = 0; i < RATE * LONG; i += 1) {
    const t = i / RATE;
    seed = (seed * 48271) % 2147483647; // the wind
    const word = words.find(([from, to]) => t >= from && t < to);
    turn += (2 * Math.PI * (word ? 140 + 60 * Math.sin(3 * t) : 0)) / RATE; // a voice goes up and down
    data.writeInt16LE(Math.round(32767 * (0.004 * (seed / 1073741823 - 1) + tone(2 * Math.PI * 95 * t, 0.006) + (word ? tone(turn, 0.18) : 0))), 44 + 2 * i);
  }
  const [sound, film] = ['hums.wav', 'hums.mp4'].map((f) => path.join(dir, f));
  fs.writeFileSync(sound, data);
  ffmpeg('-f', 'lavfi', '-i', 'color=0x406080:s=90x160:r=12:d=1', '-pix_fmt', 'yuv420p', film);
  const heardAt = (said) => JSON.parse(spawnSync('python3', [new URL('../scripts/inspect_video.py', import.meta.url).pathname], { input: JSON.stringify({ file: film, ffmpeg: process.env.FFMPEG_PATH || 'ffmpeg', width: 90, height: 160, cuts: [], faces: null, sound, said }), encoding: 'utf8' }).stdout.trim().split('\n').pop()).voice;
  const voice = heardAt(words);
  assert.ok(voice.over > 20, `the voice is far above what is behind it, ${JSON.stringify(voice)}`);
  assert.ok(voice.voiced > 3 && voice.voiced < 7, `only the words are the voice, ${JSON.stringify(voice)}`);
  assert.ok(heardAt(null).voiced > 20, 'where nobody knows the words, everything with a tone counts');
});

test('In a film out of own files the plan of its scenes says who has what, and one mistake is told once', () => {
  const owner = (held) => findingsIn(video({ own: true, plan: null, held: { all: [], lost: [], told: false, ...held } })).owner;
  const can = { name: 'Fuel can', hand: 'right', from: 4.1, to: null, then: null };
  const lost = [{ n: 3, at: 6, text: 'The Fuel can is no longer in your right hand when scene 3 begins.' }];
  assert.deepEqual([owner({ all: [can] }).state, owner({ all: [can] }).how], ['fine', 'Your right hand takes the Fuel can at 4.1 seconds, and has it until the end.']);
  assert.match(owner({ all: [{ ...can, to: 7.5, then: 'give' }] }).how, /, and gives it away at 7\.5\.$/);
  assert.deepEqual([owner({}).state, owner({}).how], ['open', 'Nobody takes anything in this video.'], 'what was not in it gets no points');
  assert.deepEqual([owner({ all: [can], lost }).state, owner({ all: [can], lost }).items.map((i) => [i.n, i.at])], ['found', [[3, 6]]]);
  assert.equal(owner({ all: [can], lost, told: true }).state, 'open', 'the direction of the film names it already');
  const e = video({ own: true, plan: null, held: { all: [can], lost: [], told: true } });
  const plan = scoreOf(e, findingsIn(e, { story: STORY }), { story: STORY }).parts.find((p) => p.id === 'story').criteria.find((c) => c.id === 'plan');
  assert.deepEqual([plan.points, plan.why], [plan.of, 'Your right hand takes the Fuel can at 4.1 seconds, and has it until the end.']);
});
