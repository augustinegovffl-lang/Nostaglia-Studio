// Measures in the scenes of a video what can be measured, without asking an AI for its opinion. What a tool gives are numbers: how much a face
// looks like the clean picture, how well a name fits something in the picture, how fast a foot moves over the ground. They are kept with the
// version of the scene, and only here it is decided what they mean, so a better limit also counts for what was measured before.
//
//   the colours of clothes   always, because nothing has to be fetched for it
//   faces, things, steps     when their tool is here, see tools.js
//
// Whatever comes out is a hint, the same as what Gemma says: it can't keep a scene and can't reject one.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { narratorPython } from '../local.js';
import { FFMPEG } from '../video.js';
import { COUNTED as COUNTED_ALIKE, readAlike, sumUp } from './alike.js';
import { filesHere, toolsHere } from './tools.js';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FINDER = path.join(here, 'models', 'face_detection_yunet_2023mar.onnx');
const PROGRAM = () => process.env.NOSTALGIA_SIGHT_PROGRAM || path.join(here, 'scripts', 'sight', 'measure.py');
export const canMeasure = () => fs.existsSync(narratorPython()) && fs.existsSync(FINDER);
export const MOMENTS = [0.15, 0.5, 0.85]; // the moments of a clip in which a thing is looked for

// ---------- What the numbers mean ----------
// Counted on 29 December 2026, see the README. found of bad: real faults that were noticed. wrong of good: scenes that were fine and were called
// wrong all the same.
export const COUNTED = {
  other: { found: 72, bad: 100, wrong: 0, good: 100, what: 'made-up videos in which another person took over some of the scenes, when there is nothing else to compare with' },
  less: { found: 91, bad: 100, wrong: 2, good: 100, what: 'the same made-up videos, with the other scenes to compare with' },
  changes: { found: 312, bad: 320, wrong: 1, good: 26, what: 'clips in which one face turns into another' },
  clothes: { found: 365, bad: 365, wrong: 1, good: 106, what: 'the same clothes in another colour, and in another light' },
  thing: { found: 11, bad: 12, wrong: 0, good: 20, what: 'the scenes of two finished videos' },
  feet: { found: 93, bad: 114, wrong: 1, good: 58, what: 'real walks out of films, and the same ones with a slide put in' },
  walk: { found: 17, bad: 18, wrong: 0, good: 23, what: 'real walks that are seen from the side, and the same ones with both legs made to move as one' },
  alike: COUNTED_ALIKE.alike,
  who: { found: 24, bad: 25, wrong: 0, good: 69, what: 'pictures of five drawn figures, right ones and wrong ones, the clips of two finished videos, and pictures of the viewer\'s own hands' },
};
export const LIMITS = {
  other: 0.75, // how much a face looks like the clean picture, as SFace and as DINOv2, added. Two different people are below
  usual: 0.55, less: 0.16, // in a video in which somebody usually looks like themselves this much, a scene that is so much below is odd
  same: 0.5, // from here on it is surely the same person
  stays: 0.75, // how much a face looks like itself in the worst second of a clip
  colours: 0.6, // how much of the colours of two pictures of the same clothes is the same
  thing: 0.2, sure: 0.3, // how well a name fits the best place of a picture. Between the two it can't be told
  there: 0.2, perhaps: 0.13, // how well the words for people, animals and figures fit somebody who is there, and somebody who may be there
  part: 0.7, // whoever is inside of the place of somebody else that much is a part of them, such as a head
  slides: 0.25, // how fast the calmer foot moves over the ground, in body heights a second
  against: 0.3, // from -1 for legs that take turns to 1 for legs that move as one
};
const once = (n) => Math.round(n * 10) / 10;

// ---------- Who is there ----------
// all: everybody that the tool found in one picture, [[how well the words fit, x, y, w, h, what it is]], the best first, see scripts/sight/things.py.
const within = ([, x, y, w, h], [, a, b, c, d]) => (Math.max(0, Math.min(x + w, a + c) - Math.max(x, a)) * Math.max(0, Math.min(y + h, b + d) - Math.max(y, b))) / (Math.min(w * h, c * d) || 1);
export const figuresIn = (all, least = LIMITS.there) => all.filter((f) => f[0] >= least).reduce((kept, f) => (kept.some((k) => within(f, k) > LIMITS.part) ? kept : [...kept, f]), []);
const isBeast = ([, , , , , what]) => /cat|animal/.test(what);
const NUMBERS = ['nobody', 'one', 'two', 'three', 'four', 'five', 'six'];
// "two robots and a cat"
function called(figures) {
  const names = [...new Set(figures.map((f) => f[5]))].map((name) => [name, figures.filter((f) => f[5] === name).length]);
  const said = names.map(([name, n]) => (n === 1 ? `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}` : `${NUMBERS[n] ?? n} ${name === 'person' ? 'people' : name.replace(/man$/, 'men').replace(/([^n])$/, '$1s')}`));
  return said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0] ?? 'nobody';
}
// Who is in a clip next to who was in the picture that it began with. seen: [that picture, each of the moments]. should: { most, began, stay }, the same as for
// Gemma, see whoIsNew in src/eyes.js. Somebody too many has to be there for sure, and somebody who is gone may not even be there perhaps. Between the
// two it can't be told.
function whoIsThere([first, ...moments], { most = 0, began = null, stay = [] }) {
  const [sure, perhaps] = [(all) => figuresIn(all), (all) => figuresIn(all, LIMITS.perhaps)];
  const should = began === null ? Math.max(most, perhaps(first).length) : most + Math.max(0, perhaps(first).length - began);
  const many = (all, test) => all.filter(test).length > all.length / 2;
  if (many(moments, (m) => sure(m).length > should)) {
    const those = sure(moments.find((m) => sure(m).length > should));
    // An animal where there was none is somebody else. Everybody else is easily called a man here and a robot there.
    const strange = those.some(isBeast) !== perhaps(first).some(isBeast) && those.some(isBeast);
    return { what: strange ? 'stranger' : 'twice', state: 'found', value: those.length, text: `The app sees ${called(those)} here, and there should be ${should ? `only ${NUMBERS[should] ?? should}` : 'nobody'}.` };
  }
  // Whom it does not see in the picture that is right, it can't miss.
  const could = moments.map((m, k) => ({ m, stay: stay[k] ?? [] })).filter((x) => x.stay.length);
  const [sees, known] = [sure(first).length >= (began ?? 0), began !== null && could.length > 1 && sure(first).length >= began];
  const gone = could.filter((x) => perhaps(x.m).length < x.stay.length);
  if (known && gone.length > could.length / 2) {
    const [{ m, stay: names }] = gone;
    return { what: 'gone', state: 'found', value: perhaps(m).length, text: perhaps(m).length ? `The app only sees ${called(perhaps(m))} here, and ${names.join(' and ')} should be there.` : `The app can't find ${names.join(' and ')} here.` };
  }
  const clear = sees && moments.every((m) => perhaps(m).length <= should) && could.every((x) => sure(x.m).length >= x.stay.length);
  return { what: 'who', state: clear ? 'ok' : 'unsure', value: null, text: clear ? 'Nobody is there twice, and nobody is gone.' : 'Somebody may be there who should not be, or may be gone. The app can\'t tell.' };
}

// numbers: what measure() gave for one version of a scene, with who: the name of the only person in it. things: the names that were looked for.
// Gives [{ what, state: 'ok' | 'found' | 'unsure', at, value, text, by, since, name }]. what:
//   face      they look like somebody else, or less like themselves than in the other scenes
//   changes   their face changes while the clip runs             clothes   the colours of their clothes are other ones, or change
//   thing     something that should be there (name) can't be found feet      a foot on the ground slides
//   walk      the legs don't take turns
//   twice, stranger, gone   somebody more than in the picture that the clip began with, or less     who   as many as there should be
//   alike     one of somebody's own characters or things (name) doesn't look like the picture that they gave of it any more
// at is a second of the clip, or null when it is about all of it.
export function readNumbers(numbers, { who = numbers?.who ?? 'the character', things = Object.keys(numbers?.things ?? {}) } = {}) {
  if (!numbers) return [];
  const { faces, body } = numbers;
  const said = [];
  const Who = `${who[0].toUpperCase()}${who.slice(1)}`; // at the beginning of a sentence
  const say = (what, state, text, { at = null, value = null, by = null, since = null, name, how } = {}) => said.push({ what, state, at, value, text, by, since, ...(name && { name }), ...(how && { how }) });
  if (faces?.face !== undefined && faces.face !== null) {
    const { face, looks, first, usual, fits } = faces;
    const far = looks !== null && looks !== undefined && face + looks < LIMITS.other;
    // A picture that somebody gave of their own character may be a drawing, and the video shows a 3D figure. Then every scene is far from it. So that
    // only counts when another scene of the video does look like the picture.
    const other = far && (!numbers.given || fits >= LIMITS.other);
    const less = usual >= LIMITS.usual && face < usual - LIMITS.less;
    // A scene that begins with the right face goes wrong while it moves, so the picture that it began with is not to blame.
    const since = first !== null && first !== undefined ? (first > face + 0.15 ? 'later' : 'start') : null;
    if (other || less) say('face', 'found', other ? `${Who} looks like somebody else here.` : `${Who} looks less like themselves here than in the other scenes.`, { value: face, by: other ? 'other' : 'less', since });
    else {
      const right = face >= LIMITS.same || (usual >= LIMITS.usual && face >= usual - LIMITS.less / 2);
      say('face', right ? 'ok' : 'unsure', right ? `${Who} has their own face.` : far ? `${Who} looks different here than in your picture. The app can't tell whether that is another face, or only another way of drawing it.` : `The face of ${who} was seen too little, or from a side that says too little.`, { value: face });
    }
  } else if (numbers.by?.includes('faces') && numbers.model) say('face', 'unsure', `${Who} never looks into the camera long enough to compare the face.`);
  if (faces?.stays) {
    const [value, at] = faces.stays;
    if (value < LIMITS.stays) say('changes', 'found', `A face changes at ${once(at)} seconds.`, { at, value, by: 'changes', since: 'later' });
    else say('changes', 'ok', 'Every face stays the same through the clip.', { value });
  }
  // The colours in the clip itself say more than those of the clean picture, because the light is the same one.
  const [wears, dressed] = [faces?.wears ?? null, faces?.colours ?? null];
  if (wears && wears[0] < LIMITS.colours) say('clothes', 'found', `The clothes change their colour at ${once(wears[1])} seconds.`, { at: wears[1], value: wears[0], by: 'clothes', since: 'later' });
  else if (dressed !== null && dressed < LIMITS.colours) say('clothes', 'found', `The clothes of ${who} have other colours here.`, { value: dressed, by: 'clothes', since: 'start' });
  else if (wears || dressed !== null) say('clothes', 'ok', 'The colours of the clothes stay the same.', { value: wears?.[0] ?? dressed });
  for (const name of things) {
    const each = numbers.things?.[name];
    if (!each?.length) continue;
    const value = Math.max(...each);
    if (value < LIMITS.thing) say('thing', 'found', `The app can't find ${name}.`, { value, by: 'thing', name });
    else say('thing', value >= LIMITS.sure ? 'ok' : 'unsure', value >= LIMITS.sure ? `${name[0].toUpperCase()}${name.slice(1)} is there.` : `Something could be ${name}, or not.`, { value, name });
  }
  if (numbers.beings?.length > 1) {
    const { what, state, value, text } = whoIsThere(numbers.beings, numbers.should ?? {});
    say(what, state, text, { value, ...(state === 'found' && { by: 'who', since: 'later' }) });
  }
  // Next to the pictures that somebody gave of their own characters and things, see alike.js.
  for (const one of numbers.alike ?? []) {
    const { state, what, at, kept, of, text } = readAlike(one);
    say('alike', state === 'same' ? 'ok' : state === 'changed' ? 'found' : 'unsure', text, { at, value: of ? kept / of : null, name: one.name, ...(state === 'changed' && { by: 'alike', since: at > 0.3 ? 'later' : 'start' }), ...(what && { how: what }) });
  }
  if (body) {
    const { slides, turns, feet } = body;
    if (slides && slides.usual > LIMITS.slides) say('feet', 'found', 'A foot that stands on the ground slides over it.', { at: slides.at, value: slides.usual, by: 'feet', since: 'later' });
    else say('feet', slides ? 'ok' : 'unsure', slides ? 'The feet stay where they stand.' : feet ? 'The feet or the ground could not be followed long enough.' : 'No feet can be seen.', { value: slides?.usual ?? null });
    if (turns && turns.against > LIMITS.against) say('walk', 'found', 'The legs move together instead of taking turns.', { value: turns.against, by: 'walk', since: 'later' });
    else say('walk', turns ? 'ok' : 'unsure', turns ? 'The legs take turns.' : 'Nobody walks past the camera, so the steps can\'t be told.', { value: turns?.against ?? null });
  }
  return said;
}

// ---------- Measuring ----------
// clips: [{ id, file, still, seconds, model, things, feet }], see scripts/sight/measure.py. model: the clean picture of the only person in it, or
// all pictures that somebody gave of their own character (given). own: what is known about things out of somebody's own library, see expected.js.
// feet: whether somebody may walk in it. alike: where somebody's own pictures are seen in it, see given.js. first: the picture that it began with, when everybody in it has to be counted, and should: how many there should
// be, see whoIsThere. only: a clip that is only there so that others can be compared with it. The scenes of one video come together, because a face is
// compared with the other scenes too.
// told(id, numbers): called when everything about a clip is known. Its numbers say in "by" which tools were used.
export function measure(clips, { onChild = () => {}, told = () => {}, onPart = () => {} } = {}) {
  const tools = toolsHere();
  const parts = (c) => [...(c.faces === false ? [] : ['faces']), ...(tools.includes('things') && (c.things?.length || c.first) && !c.only ? ['things'] : []), ...(tools.includes('body') && c.feet && !c.still && !c.only ? ['body'] : []), ...(c.alike && !c.only ? ['alike'] : [])];
  const waits = new Map(clips.map((c) => [c.id, new Set(parts(c))]));
  const numbers = new Map(clips.map((c) => [c.id, { by: tools, model: !!c.model, ...(c.given && { given: true }) }]));
  const job = {
    ffmpeg: FFMPEG(), finder: FINDER, ...filesHere(), moments: MOMENTS, cores: Math.max(1, os.availableParallelism() - 2), own: Object.assign({}, ...clips.map((c) => c.own ?? {})),
    clips: clips.map((c) => ({ id: c.id, file: path.resolve(c.file), still: !!c.still, seconds: c.seconds ?? null, model: c.model ?? null, things: c.only ? [] : c.things ?? [], ...(c.first && !c.only && { first: path.resolve(c.first) }), feet: !!c.feet && !c.only, ...(c.faces === false && { faces: false }), ...(c.alike && !c.only && { alike: { rate: c.alike.rate, all: c.alike.all.map(({ file, eyes, at, made, seated }) => ({ file: path.resolve(file), eyes, search: !!made, at: at.map(([n, corners, front, , flat]) => [n, corners, front, ...(flat ? [flat] : [])]), ...(seated && { seated }) })) } }) })),
  };
  return new Promise((resolve, reject) => {
    const child = spawn(narratorPython(), [PROGRAM()], { stdio: ['pipe', 'pipe', 'pipe'] });
    onChild(child);
    const timer = setTimeout(() => child.kill('SIGKILL'), 60 * 60 * 1000);
    let [line, err] = ['', ''];
    const take = ({ id, part, failed, ...now }) => {
      const clip = clips.find((c) => c.id === id);
      if (!clip) return;
      const all = numbers.get(id);
      if (failed) { all.failed = { ...all.failed, [part]: failed }; console.error(`${part}: ${failed}`); }
      else if (part === 'alike') all.alike = now.alike.map((moments, i) => sumUp(clip.alike.all[i], moments, clip.alike.rate));
      // Null: the tool doesn't know the words for it, so it has nothing to say.
      else all[part] = part === 'things' ? Object.fromEntries((clip.things ?? []).map((name, i) => [name, now.found[i]]).filter(([, found]) => found)) : now;
      if (now.beings) Object.assign(all, { beings: now.beings, should: clip.should ?? {} });
      onPart(id, part);
      waits.get(id).delete(part);
      if (!waits.get(id).size) told(id, all);
    };
    child.stdout.setEncoding('utf8').on('data', (d) => {
      const lines = (line + d).split('\n');
      line = lines.pop();
      for (const l of lines) if (l.startsWith('{')) take(JSON.parse(l));
    });
    child.stderr.setEncoding('utf8').on('data', (d) => { err = (err + d).slice(-2000); });
    child.stdin.on('error', () => {}); // the close handler reports what went wrong
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(numbers);
      else reject(new Error(`The scenes could not be measured: ${err.trim().split('\n').pop() || `code ${code}`}`));
    });
    child.stdin.end(JSON.stringify(job));
  });
}

// One clip on its own, for whoever has just made it. Gives what readNumbers gives, or null when nothing here can measure.
//   file, seconds   the clip        still   it is a single picture        model   the clean picture of the only person in it, or several
//   given   whether somebody gave that picture themselves, so that it may be drawn in another way than the clip
//   who     their name              things  the names of what should be there, at most a few     feet   whether somebody may walk in it
//   others  more clips or pictures with the same person, [{ file, seconds, still }], so that there is more to compare the face with
//   first, should   the picture that it began with, to count who is there, and { most, began, stay }: how many there should be, see whoIsThere
export async function measureClip({ file, seconds = null, still = false, model = null, given = false, who, things = [], feet = !still, others = [], first = null, should = {} }, { onChild } = {}) {
  if (!canMeasure()) return null;
  const clips = [{ id: 'clip', file, seconds, still, model, given, things, feet, ...(first && { first, should }) }, ...others.map((o, i) => ({ ...o, id: `other ${i}`, model, given, only: true }))];
  const numbers = (await measure(clips, { onChild })).get('clip');
  return readNumbers(numbers, { who, things });
}
