// The app's second pair of eyes. Gemma 3, the free model that writes the stories on this Mac, can also see. It gets a few moments of a clip,
// one at a time, and says what is in them. It never hears what should be there, because it likes to agree. The app compares what it says
// with the plan of the scene.
//
// What can be measured is measured first, see src/sight/index.js, and Gemma is only asked for the rest.
//
// Whatever comes out is a hint for somebody who looks at the scene, and never more: it can't keep a scene, reject one or have one made again.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonIn, objectsOf } from './answers.js';
import { expectedIn, kindIs, knownOf } from './expected.js';
import { quiet } from './film.js';
import { kindOf, kindsIn } from './living.js';
import { localEnv, narratorPython, pythonPath, writerModelDir } from './local.js';
import { findFaces } from './look.js';
import { currentClip, currentPicture, isStill, mediaDir } from './media.js';
import { hasPreview } from './modes.js';
import { inOneTake } from './one-take.js';
import { list, sentence, wordsIn } from './production/words.js';
import { givenInClip } from './sight/given.js';
import { canMeasure, MOMENTS as AT, readNumbers } from './sight/index.js';
import { toolsHere } from './sight/tools.js';
import { isComposite, isStage } from './storyboard.js';
import { FFMPEG, run } from './video.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'look_closely.py');
const small = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);

// ---------- Who is who ----------
// What small models put into such a list although nobody asked for it. Hands, sleeves and knees are the viewer's own, in a first-person scene.
const NOBODY = /\b(flowers?|plants?|trees?|pots?|portraits?|paintings?|pictures?|posters?|statues?|photos?|frames?|bicycles?|cars?|vans?|jeeps?|vases?|boxes|box|packages?|hands?|arms?|sleeves?|fingers?|legs?|knees?|feet|foot|shoes?|unseen|none|nobody|nothing)\b/i;
// Somebody on the wall: "man, dark hair, framed portrait".
const PAINTED = /\b(portraits?|paintings?|posters?|photos?|photographs?|statues?|picture frames?)\b/i;
// What grows is no animal, whatever it is called: of dark grass the real Gemma says "an animal, green grass" now and then, and yes when it is asked for that one again.
const GROWS = /^\W*(?:(?:tall|short|long|dry|wet|wild|thick|dark|light|bright|pale|deep|green|brown|yellow|golden|red|orange|and)\W+)*(?:grass(?:es)?|leaves|foliage|bush(?:es)?|branches|weeds|reeds|hay|wheat|straw|field|meadow|hill(?:side|s)?)\W*$/i;
// What only somebody else has in a picture that is seen through the viewer's own eyes. Of themselves one sees hands, sleeves, legs and shoes, and never this.
const HEAD = /\b(\w*hair(?:ed)?|redhead|blonde?|brunette|bald|\w*beard(?:ed)?|moustache|mustache|stubble|heads?|faces?|eyes?|eyebrows?|nose|mouth|ears?|hats?|caps?|hood(?:ed)?|helmet|beanie|bonnet|\w*glasses)\b/i;
const NAMES = { person: ['person', 'people'], farm: ['farm animal', 'farm animals'], wild: ['wild animal', 'wild animals'], mouse: ['mouse', 'mice'], fish: ['fish', 'fish'], fox: ['fox', 'foxes'] };
const called = (kind, n) => { const [one, more] = NAMES[kind] ?? [kind, `${kind}s`]; return n === 1 ? `one ${one}` : `${['no', 'one', 'two', 'three', 'four', 'five'][n] ?? n} ${more}`; };

// ---------- What it is asked ----------
export const ASKS = {
  living: {
    most: 230,
    text: 'Look for living beings in this picture: people and animals, also one that is half hidden or cut off by the edge. Things, plants, food, pictures on a wall, statues and shadows don\'t count. List each being once, the largest first, at most five. Answer with JSON only: [{"who": "man, woman, child, cat, dog and so on", "looks": "hair or fur and clothes, with their colours, in at most ten words", "where": "left, middle or right", "size": "large, small or tiny"}]',
    // Asked for every one of them again. In a dark picture it makes up a small animal now and then, and says so when it is asked for that one.
    each: 'Can you see {who} in this picture? Answer with one word, yes or no.',
  },
  thing: { most: 4, text: (thing) => `Can you see ${thing} in this picture? Answer with one word, yes or no.` },
  // The only question about two pictures: the head that somebody should have, and the head in the scene, both cut out as large as they get.
  face: { most: 4, text: 'These are two heads from one film. Do both belong to the same character, with the same face? Answer with one word, yes or no.' },
};

const LISTED = 5; // the question asks for so many at most
const isAnimal = ({ kind }) => kind !== null && !['person', 'robot', 'any'].includes(kind);
// The beings of one answer: [{ kind, looks, where, size }], or null when there is no list in it. sure: what it said when it was asked for
// each of them again.
export function readLiving(answer, sure = {}) {
  const from = answer.indexOf('[');
  if (from < 0) return null;
  const whole = jsonIn(`{"all": ${answer.slice(from, answer.lastIndexOf(']') + 1) || '['}}`)?.all;
  // An answer that was cut off still names the ones before the cut.
  const all = Array.isArray(whole) ? whole : objectsOf(`{"all": ${answer.slice(from)}`, 'all', 'none');
  return all.filter((b) => b && typeof b === 'object').map((b) => ({ who: small(b.who), looks: small(b.looks), where: small(b.where).toLowerCase(), size: small(b.size).toLowerCase() }))
    .filter((b) => b.who && !NOBODY.test(b.who) && !PAINTED.test(b.looks) && !GROWS.test(b.looks) && !/\b(tiny)\b/.test(b.size) && readYes(sure[b.who.toLowerCase().replace(/^(an?|the) /, '')] ?? '') !== false).map((b) => ({ kind: kindOf(b.who), ...b }));
}
export const readYes = (answer) => (/^\W*yes\b/i.test(answer) ? true : /^\W*no\b/i.test(answer) ? false : null);
// It says yes easily, so its word is only whatever is a little likelier. How much likelier yes was than no (more, a logarithm, see
// scripts/look_closely.py) tells more. These are the limits: below them it counts as a no. 0 is what its word says.
export const LIMITS = { thing: 0, face: 0 };
const saysYes = (what, answer, more) => (Number.isFinite(more) ? more > LIMITS[what] : readYes(answer ?? '') ?? undefined);

// Who should be there against who was seen. people: [{ name, looks, kind, said }], see expected.js. said: only the words of the scene name them, so
// nobody is looked for because of that.
// Gives [{ what: 'twice' | 'stranger' | 'gone', kind, where, text }], and nothing when it is as planned.
export function whoIsWrong(people, seen) {
  const should = {};
  for (const p of people) { const kind = kindIs(p) ?? 'any'; should[kind] = (should[kind] ?? 0) + 1; }
  if (should.any) return seen.length > people.length ? [{ what: 'twice', kind: 'any', text: `It sees ${seen.length} living beings, and there should be ${people.length}.` }] : [];
  const there = {};
  for (const b of seen) there[b.kind ?? 'any'] = (there[b.kind ?? 'any'] ?? 0) + 1;
  const twice = Object.entries(should).filter(([kind, n]) => (there[kind] ?? 0) > n).map(([kind, n]) => ({ what: 'twice', kind, text: `It sees ${called(kind, there[kind])}, and there should be ${called(kind, n)}.` }));
  const strangers = Object.keys(there).filter((kind) => kind !== 'any' && !should[kind]).map((kind) => {
    const { who, looks, where } = seen.find((b) => b.kind === kind);
    return { what: 'stranger', kind, where, text: `It sees somebody who is not in the plan: ${[who, looks].filter(Boolean).join(', ')}.` };
  });
  const gone = people.filter((p) => !p.said && !there[kindIs(p)] && !there.any);
  return [...twice, ...strangers, ...(gone.length ? [{ what: 'gone', kind: list(gone.map((p) => p.name)), text: `It can't find ${list(gone.map((p) => p.name))}.` }] : [])];
}

// The same for a clip that began with a picture of somebody. Only what is different from that picture counts, because it was right: a robot that the model
// takes for a thing, or somebody in the background of a photo, is so in both.
//   most    how many living beings are in the clip at least, by the scene or by its words      began   how many of them can be seen in that picture
//   stay    the names of those who were there and should still be there now                    before, now   who it saw in the picture, and now
//   own     the clip is seen through the viewer's own eyes. Their own hands and legs are somebody for it, "a man in a brown jacket", and it also says yes when it is asked for him
//           again. But it never names a head then, and of everybody else it nearly always does.
export function whoIsNew({ most, began = null, stay = [], own = false }, before, now) {
  if (before.length >= LISTED) return []; // there may be more than it names
  const [first, seen] = [before, now].map((all) => (own ? all.filter((b) => isAnimal(b) || HEAD.test(b.looks ?? '')) : all));
  const should = began === null ? Math.max(most, first.length) : most + Math.max(0, first.length - began);
  const say = (n) => `${['no', 'one', 'two', 'three', 'four', 'five'][n] ?? n} living being${n === 1 ? '' : 's'}`;
  if (seen.length > should) {
    // Whoever has nobody of their kind in the first picture. A small animal is easily made up, and then it is another one in the next moment. A large one
    // next to an animal is that one once more, whatever it is called this time.
    const left = first.map((b) => b.kind);
    const other = seen.filter((b) => { const i = left.indexOf(b.kind); if (i >= 0) left.splice(i, 1); return i < 0; }).find((b) => isAnimal(b) && (b.size === 'small' || !first.some(isAnimal)));
    return other ? [{ what: 'stranger', kind: other.kind, where: other.where, text: `It sees somebody who is not in the scene: ${[other.who, other.looks].filter(Boolean).join(', ')}.` }]
      : [{ what: 'twice', kind: 'any', text: `It sees ${say(seen.length)}, and there should be ${should ? say(should).replace(/ living beings?$/, '') : 'nobody'}.` }];
  }
  // Whom it did not notice in the first picture, it can't miss.
  if (stay.length && first.length >= began && seen.length < stay.length) return [{ what: 'gone', kind: list(stay), text: seen.length ? `It sees ${say(seen.length)}, and ${list(stay)} should be there.` : `It can't find ${list(stay)}.` }];
  return [];
}

// Clothes and fur in the words of the plan against the words of the model: only a thing that both name in colours far apart counts. One
// and the same hoodie is teal, green and blue, and dark blue is black in the evening.
const COLOURS = {
  red: ['red'], orange: ['orange'], ginger: ['orange'], yellow: ['yellow'], gold: ['yellow', 'brown'], golden: ['yellow', 'brown'], green: ['green'], teal: ['green', 'blue'], mint: ['green', 'blue'], turquoise: ['green', 'blue'],
  blue: ['blue'], navy: ['blue', 'black'], purple: ['purple'], violet: ['purple'], pink: ['pink'], brown: ['brown'], beige: ['brown', 'white'], tan: ['brown'], black: ['black'], grey: ['grey'], gray: ['grey'], silver: ['grey'],
  white: ['white'], cream: ['white', 'yellow'],
};
const SHADES = { dark: ['black'], pale: ['white'], light: ['white'] }; // they make a colour wider, but are none on their own
const WORN = { shirt: 'top', plaid: 'top', jacket: 'top', coat: 'top', hoodie: 'top', sweater: 'top', jumper: 'top', cardigan: 'top', vest: 'top', dress: 'top', jeans: 'legs', trousers: 'legs', pants: 'legs', overalls: 'legs', skirt: 'legs', cap: 'head', hat: 'head', beanie: 'head', fur: 'fur', hair: 'hair', scarf: 'neck' };
export function worn(text) {
  const found = {};
  for (const piece of String(text ?? '').toLowerCase().split(/[,;.]| with /)) {
    const words = wordsIn(piece);
    words.forEach((w, i) => {
      const part = WORN[w];
      if (!part || found[part]) return;
      // Its colours are right before it, but not those of something else: "a red shirt and jeans" says nothing about the jeans.
      const [colours, shades] = [[], []];
      for (let n = i - 1; n >= 0 && n >= i - 4 && (WORN[words[n]] ?? part) === part; n -= 1) {
        colours.push(...(COLOURS[words[n]] ?? []));
        shades.push(...(SHADES[words[n]] ?? []));
      }
      if (colours.length) found[part] = [...colours, ...shades];
    });
  }
  return found;
}
const wrongOn = (person, one) => {
  const [should, is] = [worn(person.looks), worn(one.looks)];
  return Object.keys(should).filter((part) => is[part] && !is[part].some((c) => should[part].includes(c)));
};
// Who of those that it sees is who. Two men in one picture are told apart by what they wear, or the captain would be compared with the
// fisherman beside him. people: everybody who should be there. Gives the one it takes for this person, or null.
export function whichIs(person, seen, people = [person]) {
  const kind = kindIs(person);
  const [who, there] = [people.filter((p) => kindIs(p) === kind), seen.filter((b) => b.kind === kind)];
  if (!there.length) return seen.length === 1 ? seen[0] : null;
  let best = null;
  const pair = (n, taken, wrong) => {
    if (best && wrong >= best.wrong) return;
    if (n === who.length) { best = { wrong, taken }; return; }
    for (const b of there) if (!taken.includes(b)) pair(n + 1, [...taken, b], wrong + wrongOn(who[n], b).length);
    if (taken.filter((b) => !b).length < who.length - there.length) pair(n + 1, [...taken, null], wrong); // somebody is not in the picture
  };
  pair(0, [], 0);
  return best.taken[who.indexOf(person)] ?? null;
}
export function dressedWrong(person, seen, people) {
  const one = whichIs(person, seen, people);
  return one && wrongOn(person, one).length ? { what: 'look', text: `It sees ${person.name} like this: ${sentence(one.looks)}` } : null;
}

// ---------- Looking at the scenes of a video ----------
// What the hints of one kind are noted as in the review, see public/review-words.js.
export const NOTED = { twice: 'twice', stranger: 'twice', gone: 'twice', thing: 'twice', look: 'look', face: 'look', changes: 'look', feet: 'move', walk: 'move', alike: 'look' };

// Whether this Mac has it: the free writer, whose files hold the eyes too.
export const canLook = () => !!writerModelDir() && fs.existsSync(pythonPath());
// Nobody can be there twice in what the page draws itself, and a film in one take has a checker of its own.
export const isForEyes = (project) => project.scenes.length > 0 && !isStage(project.options) && !isComposite(project.options) && !inOneTake(project);
// What there is of a scene to look at: { version, still }. After a quick preview that is the painted picture, so somebody who is there twice is
// noticed before the long work of filming.
function shown(project, scene) {
  const clip = isStill(project, scene) ? null : currentClip(project, scene);
  const painted = !clip && (isStill(project, scene) || hasPreview(project));
  return { version: clip ?? (painted ? currentPicture(project, scene) : null), still: painted };
}
// The scenes on screen, or the pictures that they begin with before anything is filmed (pictures): [{ scene, still, version }].
const onScreen = (project, { pictures = false } = {}) => (isForEyes(project) ? project.scenes : []).map((scene) => ({ scene, ...(pictures ? { still: true, version: currentPicture(project, scene) } : shown(project, scene)) })).filter(({ version }) => version);
const secondsOf = (scene, version) => version.seen?.seconds ?? scene.durationSec;
// How a thing is called when somebody is asked about it. "Betsy" is a name that only its owner knows.
const wordsOf = (own, name) => own[name]?.says.at(-1) ?? name;
// The scenes that Gemma has not seen yet, and what it is asked about them: [{ scene, file, still, seconds, planned, asks, model, first }].
// planned: who and what should be there, see expected.js. model: the clean picture of a person who is there alone, whose face can be compared,
// or all pictures that somebody gave of their own character. first: the picture with which the clip began, when it is compared with that one.
// pictures: the pictures that the scenes begin with, before anything is filmed. One picture says less than three moments of a clip: counted
// on 24 good pictures it saw somebody too many in 4, but it found 20 of 22 wrong ones, and a new picture takes much less time than a clip.
const beganWith = (project, version, like) => (like && [like.first ?? version.picture].find((file) => file && fs.existsSync(path.join(mediaDir(project.id), file)))) || null;
export const unseen = (project, how) => onScreen(project, how).filter(({ version }) => !version.eyes).map(({ scene, still, version }) => {
  const all = expectedIn(project, scene, { still });
  const first = beganWith(project, version, all.like);
  // What was looked for by a tool is not asked again.
  const asked = all.things.map((name) => !version.sight?.things?.[name]);
  const planned = { ...all, things: all.things.filter((_, i) => asked[i]), like: first ? { ...all.like, sees: all.like.sees?.filter((_, i) => asked[i]) } : null };
  const asks = [...(planned.people || planned.like ? [{ id: 'living', ...ASKS.living }] : []), ...planned.things.map((t, k) => ({ id: `thing ${k}`, text: ASKS.thing.text(wordsOf(planned.own, t)), most: ASKS.thing.most }))];
  return { scene, still, file: version.file, seconds: secondsOf(scene, version), planned, asks, model: planned.alone?.model, ...(first && { first }) };
}).filter((s) => s.asks.length);
// The scenes that can still be measured, as measure() in src/sight/index.js takes them, with { scene, who }. Whoever is in one of them is
// compared with all other scenes that have the same person, so those come along (only), and what is known about them is worked out again.
// A tool that was fetched later looks at everything once more.
export function unmeasured(project, how) {
  if (!canMeasure()) return [];
  const tools = toolsHere();
  const all = onScreen(project, how).map(({ scene, still, version }) => {
    const { things, own, alone: one, walks, like } = expectedIn(project, scene, { still });
    const first = beganWith(project, version, like); // whoever is in it is counted, and then in the clip
    // Everybody's own picture is laid over the clip, from where the scene has it in the beginning.
    const alike = still ? null : givenInClip(knownOf(project, scene)?.given, secondsOf(scene, version), mediaDir(project.id));
    return { id: scene.id, scene, file: version.file, still, seconds: secondsOf(scene, version), model: one?.model, given: one?.own === true, who: one?.name ?? null, things, own, ...(first && { first: path.join(mediaDir(project.id), first), should: { most: like.most, began: like.began ?? null, stay: like.stay ?? [] } }), feet: !still && walks, ...(alike && { alike }), only: !!version.sight && tools.every((t) => version.sight.by.includes(t)) };
  });
  // Where one of somebody's own things was found already, the words for it are good ones, see scripts/sight/things.py.
  const seen = (name) => Math.max(0, ...onScreen(project, how).flatMap(({ version }) => version.sight?.things?.[name] ?? []));
  for (const s of all) for (const [name, known] of Object.entries(s.own)) known.seen = seen(name);
  const same = (a, b) => String(a.model) === String(b.model);
  const fresh = all.filter((s) => !s.only);
  return fresh.length ? all.filter((s) => !s.only || (s.model && fresh.some((f) => f.model && same(f, s)))) : [];
}
// The scenes at which the app has not looked yet, although it could, with those first that Gemma has not seen: a set of their ids.
export const leftToSee = (project, how) => new Set([...(canLook() ? unseen(project, how) : []), ...unmeasured(project, how).filter((c) => !c.only)].map((s) => s.scene.id));

// What seems odd in a scene, when it says so for most of the moments: [{ what, text }]. moments: [{ living, sure, things }], its answers in
// its own words, and more: how sure it was about each of the things. face: what it said about the face of somebody who is there alone, next to
// the one that they should have, and faceMore: how sure it was about that. first: the same as a moment, about the picture with which the clip began.
export function hintsFrom({ people, things, loose = false, like = null }, moments, face = '', faceMore = null, first = null) {
  const most = (all) => { const said = all.filter((x) => x !== undefined); return (test) => said.length > 0 && said.filter(test).length > said.length / 2; };
  const read = (m) => (people || like ? readLiving(m?.living ?? '', m?.sure) ?? undefined : undefined);
  const [seen, began] = [moments.map(read), like ? read(first) : undefined];
  const wrong = seen.map((s, k) => (like ? s && began && whoIsNew({ ...like, stay: like.stay?.[k] }, began, s) : s && whoIsWrong(people, s)));
  // Moments in which nobody has to be there any more say nothing about who is gone, and a single one is not enough.
  const could = (w) => { if (w.what !== 'gone' || !like) return wrong; const some = wrong.map((x, k) => (like.stay[k].length ? x : undefined)); return some.filter(Boolean).length > 1 ? some : []; };
  // Somebody it makes up is a dog here and a cat there. Somebody who is really there stays the same, or stays in the same place: a beaver is
  // easily a dog in the next moment.
  const same = (a) => (b) => a.what === b.what && (a.kind === b.kind || (a.what === 'stranger' && isAnimal(a) && isAnimal(b) && a.where === b.where));
  // since: a clip that is still right in the first moment goes wrong while it moves, so the picture that it began with is not to blame.
  const since = (all, test) => { if (like) return { since: 'later' }; const said = all.filter((x) => x !== undefined); return said.length > 1 && !test(said[0]) ? { since: 'later' } : {}; };
  const hints = wrong.flatMap((all) => all ?? []).filter((w, n, all) => all.findIndex(same(w)) === n && (!loose || w.what === 'twice') && most(could(w))((there) => there?.some(same(w)))).map((w) => ({ ...w, ...since(wrong, (there) => there?.some(same(w))) }));
  if (!hints.length && people && !loose) {
    for (const person of people) {
      if (like && (!began || dressedWrong(person, began, people))) continue; // it calls their clothes something else from the beginning
      const dressed = seen.map((s) => s && dressedWrong(person, s, people));
      if (most(dressed)((d) => d?.what === 'look')) hints.push({ ...dressed.find(Boolean), ...since(dressed, (d) => d?.what === 'look') });
    }
    if (!hints.length && saysYes('face', face, faceMore) === false) hints.push({ what: 'face', text: `It thinks that ${people[0].name} has another face here.` });
  }
  things.forEach((thing, n) => {
    const sees = like?.sees?.[n];
    if (sees?.began && saysYes('thing', first?.things?.[n], first?.more?.[n]) === false) return; // it doesn't even find it in the picture that is right
    const there = moments.map((m, k) => (sees && !sees.at[k] ? undefined : saysYes('thing', m.things?.[n], m.more?.[n])));
    if (most(there)((yes) => yes === false)) hints.push({ what: 'thing', text: `It can't find ${thing}.`, ...since(there, (yes) => yes === false) });
  });
  return hints;
}

// Shows it the scenes, as unseen gives them, one after the other, and says what it thinks of each as soon as it is through with that scene.
//   onScene(scene)          it begins with this one
//   found(scene, file, eyes)   { at, moments, hints, more }. more: how sure it was, { things: [[of each moment]], face }, to count better limits from later.
//                              saw: whom it saw in the picture that a clip began with, and then in each moment, to see later how steady its counting is
const namesIn = (moment) => (readLiving(moment?.living ?? '', moment?.sure) ?? []).map((b) => [b.size, b.who].filter(Boolean).join(' '));
export async function lookThroughScenes(project, scenes, { onChild, check, onScene, found }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-eyes-'));
  try {
    const looks = [];
    const empty = () => ({ things: [], more: [] });
    for (const [n, { file, still, seconds, asks, first }] of scenes.entries()) {
      const at = still ? [0] : AT;
      Object.assign(scenes[n], { moments: at.map(empty), left: (at.length + (first ? 1 : 0)) * asks.length, ...(first && { began: empty() }) });
      if (first) looks.push({ id: `${n} first`, pictures: [path.join(mediaDir(project.id), first)], asks });
      for (const [k, share] of at.entries()) {
        check();
        const picture = path.join(dir, `${n}-${k}.png`);
        const from = path.join(mediaDir(project.id), file);
        await run(FFMPEG(), [...quiet, ...(still ? [] : ['-ss', (seconds * share).toFixed(2)]), '-i', from, '-frames:v', '1', picture]);
        looks.push({ id: `${n} ${k}`, pictures: [picture], asks });
      }
    }
    await addFaces(scenes, looks, dir);
    check();
    // Somebody's own things have names that it may never have heard. So it is asked first whether it sees them in the picture that shows them. When
    // it doesn't, its answers about the scenes say nothing.
    const [own, knows] = [Object.assign({}, ...scenes.map((s) => s.planned.own)), new Set()];
    const names = Object.keys(own).filter((name) => scenes.some((s) => s.planned.things.includes(name)));
    looks.unshift(...names.map((name, i) => ({ id: `own ${i}`, pictures: [own[name].picture], asks: [{ id: 'thing 0', text: ASKS.thing.text(wordsOf(own, name)), most: ASKS.thing.most }] })));
    let current = null;
    const begins = (n) => { if (n !== current && scenes[n]) { current = n; onScene(scenes[n].scene); } };
    begins(0);
    await answersTo({ model: writerModelDir(), looks }, onChild, ({ look, ask, answer, sure, more = null }) => {
      const [n, k] = look.split(' ').map(Number);
      if (look.startsWith('own ')) { if (saysYes('thing', answer, more)) knows.add(names[k]); return; }
      begins(n);
      const s = scenes[n];
      const moment = look.endsWith(' first') ? s.began : s.moments[k];
      if (ask === 'face') Object.assign(s, { face: answer, faceMore: more });
      else if (ask === 'living') Object.assign(moment, { living: answer, sure });
      else {
        moment.things[Number(ask.split(' ')[1])] = answer;
        moment.more[Number(ask.split(' ')[1])] = more;
      }
      s.left -= 1;
      if (s.left) return;
      s.planned.things.forEach((name, i) => { if (own[name] && !knows.has(name)) for (const m of s.moments) { delete m.things[i]; delete m.more[i]; } });
      found(s.scene, s.file, {
        at: new Date().toISOString(), moments: s.moments.length, hints: hintsFrom(s.planned, s.moments, s.face, s.faceMore, s.began), ...(s.planned.like && { like: true, saw: [s.began, ...s.moments].map(namesIn) }),
        ...(s.planned.things.length || s.face ? { more: { things: s.planned.things.map((_, i) => s.moments.map((m) => m.more[i] ?? null)), face: s.faceMore ?? null } } : {}),
      });
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Puts one more look behind those of every scene with a model: the head from the clean picture, next to the head in the scene. A face that
// turns into another one does so towards the end, so the last moment with a face counts. It is left out where the face finder is not sure:
// a wheel, or somebody far away in the background, is no face to compare.
const [SURE, GIVEN] = [0.85, 0.5];
export async function addFaces(scenes, looks, dir) {
  const alone = scenes.map((s, n) => ({ ...s, n, moments: looks.filter((l) => l.id.startsWith(`${n} `) && l.id !== `${n} first`).map((l) => l.pictures[0]) })).filter((s) => s.model);
  if (!alone.length || !fs.existsSync(narratorPython())) return;
  const files = [...new Set(alone.flatMap((s) => [s.model, s.moments].flat()))];
  try {
    const found = await findFaces(files, { least: GIVEN });
    const largest = (faces) => faces.sort((a, b) => b.w * b.h - a.w * a.h)[0];
    // Several pictures are those that somebody gave of their own character. They show nobody else, so the finder may be less sure of a drawn face.
    const faceIn = (file) => largest([file].flat().map((one) => largest(found[files.indexOf(one)].filter((f) => f.sure >= (Array.isArray(file) ? GIVEN : SURE) && f.w >= 0.05).map((f) => ({ ...f, file: one })))).filter(Boolean));
    // The head and the shoulders: a square around the face, as far as the picture goes.
    const headOf = async ({ x, y, w, h, file }, name) => {
      const head = path.join(dir, `${name}.png`);
      const half = `1.25*max(${w}*iw,${h}*ih)`;
      const [across, down] = [`${x + w / 2}*iw`, `${y + h * 0.62}*ih`];
      const [left, top] = [`max(0,${across}-${half})`, `max(0,${down}-${half})`];
      await run(FFMPEG(), [...quiet, '-i', file, '-vf', `crop='min(iw,${across}+${half})-${left}':'min(ih,${down}+${half})-${top}':'${left}':'${top}',scale=640:-2:flags=bicubic`, '-frames:v', '1', head]);
      return head;
    };
    const heads = new Map();
    for (const { n, model, moments } of alone) {
      const [should, is] = [faceIn(model), moments.map(faceIn).findLast(Boolean)];
      if (!should || !is) continue;
      if (!heads.has(should.file)) heads.set(should.file, await headOf(should, `model-${heads.size}`));
      const last = looks.findLastIndex((l) => l.id.startsWith(`${n} `));
      looks.splice(last + 1, 0, { id: `${n} face`, pictures: [heads.get(should.file), await headOf(is, `${n}-face`)], asks: [{ id: 'face', ...ASKS.face }] });
      scenes[n].left += 1;
    }
  } catch (err) {
    console.error(err); // then nobody's face is compared
  }
}

function answersTo(job, onChild, onAnswer) {
  return new Promise((resolve, reject) => {
    const child = spawn(pythonPath(), [SCRIPT], { env: localEnv(), stdio: ['pipe', 'pipe', 'pipe'] });
    onChild(child);
    const timer = setTimeout(() => child.kill('SIGKILL'), 60 * 60 * 1000);
    let [line, err] = ['', ''];
    child.stdout.setEncoding('utf8').on('data', (d) => {
      const lines = (line + d).split('\n');
      line = lines.pop();
      for (const l of lines) if (l.startsWith('{')) onAnswer(JSON.parse(l));
    });
    child.stderr.setEncoding('utf8').on('data', (d) => { err = (err + d).slice(-2000); });
    child.stdin.on('error', () => {}); // the close handler reports what went wrong
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`Gemma could not look: ${err.trim().split('\n').pop() || `code ${code}`}`));
    });
    child.stdin.end(JSON.stringify(job));
  });
}

// For whoever has pictures of their own, without a video: looks: [{ id, pictures: [files], asks: [{ id, text, most }] }]. Gives every answer.
export async function askEyes(looks, onChild = () => {}) {
  const answers = [];
  await answersTo({ model: writerModelDir(), looks }, onChild, (a) => answers.push(a));
  return answers;
}

// ---------- How often it was right ----------
// What was said about a scene, against what somebody said who looked at it: { of: the file, twice, look, move }, each 'right', 'false' (it saw a
// mistake that isn't there), 'missed' or 'clean'. Null for a scene that it never saw.
export function wasRight(project, scene, { state, mistakes = [], old = false }) {
  const { version } = shown(project, scene);
  if (!version || (!version.eyes && !version.sight) || old || !['kept', 'wrong'].includes(state)) return null;
  const hints = hintsIn(version);
  const said = (id) => hints.some((h) => NOTED[h.what] === id);
  // A movement can be wrong in many ways that nobody here looks for, so that counts only when something was said about it.
  const kinds = [...new Set(Object.values(NOTED))].filter((id) => (id === 'move' ? said(id) : version.eyes || said(id)));
  return { of: version.file, ...Object.fromEntries(kinds.map((id) => [id, mistakes.includes(id) ? (said(id) ? 'right' : 'missed') : said(id) ? 'false' : 'clean'])) };
}
const WHO = ['twice', 'stranger', 'gone', 'who'];
// Everything that seems odd in one version of a scene, what was measured and what Gemma said: [{ what, text, since, at, by }]. by: how it was
// measured, a name in COUNTED of src/sight/index.js, or nothing. When a tool has looked for a thing, or has counted who is there, it counts and not Gemma,
// because it was right more often. Of a face both count: the tool goes through the whole clip, and Gemma notices smaller mistakes.
export function hintsIn(version) {
  const told = readNumbers(version?.sight);
  const measured = told.filter((r) => r.state === 'found').map(({ what, text, since, by, at }) => ({ what: what === 'clothes' ? 'look' : what, text, ...(since && { since }), ...(at !== null && { at }), by: by ?? what }));
  const looked = Object.keys(version?.sight?.things ?? {});
  const counted = told.some((r) => WHO.includes(r.what) && r.state !== 'unsure');
  const both = (h) => (h.what === 'thing' && looked.some((name) => h.text.includes(name))) || (counted && WHO.includes(h.what)) || (['face', 'look'].includes(h.what) && measured.some((m) => m.what === h.what));
  return [...(version?.eyes?.hints ?? []).filter((h) => !both(h)), ...measured];
}
// The same for a scene as the page shows it: null while nobody has looked at it, or [{ id: how it is noted, text, by }].
export function hintsOf(project, scene) {
  const { version } = shown(project, scene);
  return version?.eyes || version?.sight ? hintsIn(version).map(({ what, text, by = null }) => ({ id: NOTED[what], text, by })) : null;
}
// Who has looked at a scene: { gemma, fine: [what was measured in it and is right, in words] }.
const ABOUT = { face: 'the face', changes: 'the face', clothes: 'the colours of the clothes', feet: 'the feet', walk: 'the steps', who: 'how many are there', alike: 'your own pictures' };
export function lookedAt(project, scene) {
  const { version } = shown(project, scene);
  const said = (state) => new Set(readNumbers(version?.sight).filter((r) => r.state === state).map(({ what, name }) => (what === 'alike' ? `that ${name} looks like your picture` : name ?? ABOUT[what])));
  const odd = said('found');
  return { gemma: !!version?.eyes, fine: [...said('ok')].filter((name) => !odd.has(name)) };
}
