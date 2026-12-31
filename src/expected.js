// Who and what should be in a scene, for everybody who looks whether it came out like that (eyes.js, review.js).
//
//   a planned scene          its plan says it, see src/production
//   somebody's own library   whoever and whatever of it is in the scene, and the words of the scene for everybody else
//   anything else            only words. Whoever they name should not be there twice, and more can't be told from them
//
// About a scene that begins with a picture that somebody brought, nobody knows who is in it. There the clip is compared with that picture (like). When
// the app has drawn it out of a scene of somebody's own files, it knows even who can be seen when, see src/animate/knows.js.
import path from 'node:path';
import { modelOf } from './assets.js';
import { isScenes } from './direct.js';
import { nameIn, usedIn } from './library.js';
import { kindOf, kindsIn } from './living.js';
import { MANY } from './production/planner.js';
import { howManyAre } from './production/words.js';
import { baseOf, castOf } from './scene-maker.js';
import { mediaDir } from './shot-files.js';
import { MOMENTS } from './sight/index.js';
import { fingerprint } from './storyboard.js';

const FEW = 2; // so many things of a scene are looked for
// What somebody is. kind: said already, or null for somebody's own character when nobody said what they are. A name such as "Robin" says nothing then.
export const kindIs = (person) => (person.kind !== undefined ? person.kind : kindOf(person.looks) ?? kindOf(person.name));
// Whether somebody may walk in a scene. In a crowd, or among those that nobody can count, somebody may.
const walking = (people, words) => (people === null ? MANY.test(words ?? '') : people.some((p) => ['person', 'robot'].includes(kindIs(p)) || p.kind === null));
// Whoever is only named in the words of a scene: [{ name, looks, said }]. They may be there in another way than one thinks ("he misses his
// dog"), so nobody looks for them. said: this comes from the words alone.
const named = (words) => kindsIn(words).map(({ word }) => ({ name: `the ${word.toLowerCase()}`, looks: word, said: true }));

// { people: [{ name, looks, kind, said }] or null when nobody can count them, things: [what to look for], own: { thing: { says, picture } },
//   walks: whether somebody may walk in it, loose: only the words are known,
//   alone: the only person in it, whose face and clothes can be compared, as { name, model, own } or null,
//   like: what a clip is compared with that begins with a picture of somebody, see below }
// own, for a thing out of somebody's library: words for it, see wordsFor, and the picture that they gave of it. Whoever can't find it in that picture
// doesn't know the words, and has nothing to say about the scene either.
// still: only the picture is looked at with which the scene begins. When it is theirs, nothing in it can be wrong.
export function expectedIn(project, scene, { still = false } = {}) {
  const { plan, visual } = scene;
  if (plan) {
    const looks = (name) => (project.assets ?? []).find((a) => a.kind === 'character' && a.name.toLowerCase() === name.toLowerCase())?.description ?? '';
    const crowded = MANY.test([plan.start, ...plan.things.map((t) => t.what)].join(' ')) || plan.who.some((name) => howManyAre(name, looks(name)));
    const people = crowded ? null : plan.who.map((name) => ({ name, looks: looks(name) }));
    const [one, two] = people ?? [];
    return { people, things: plan.things.map((t) => t.what).slice(0, FEW), own: {}, walks: walking(people, visual), loose: false, alone: one && !two && kindOf(one.looks) === 'person' ? { name: one.name, model: modelOf(project, one.name) } : null };
  }
  const known = still ? null : knownOf(project, scene);
  if (known) return filmedIn(project, scene, known);
  const like = still ? null : likeIt(project, scene);
  if ((project.uses ?? []).some(({ type }) => !['place', 'style'].includes(type))) return { ...ownIn(project, scene), ...(like && { like }) };
  const said = named(visual ?? '');
  const people = theirPicture(project, scene) || MANY.test(visual ?? '') || !said.length ? null : said;
  return { people, things: [], own: {}, walks: walking(people, visual), loose: true, alone: null, ...(like && { like }) };
}

// ---------- Clips that begin with somebody's picture ----------
// Who joins in, who goes away, and whoever comes out of nowhere. Then the first picture says too little about the rest of the clip.
const COMES = /\b(another|second|third|somebody|someone|friends?|crowds?|others|strangers?|visitors?|guests?|enters?|entering|appears?|appearing|arriv(es?|ing)|joins?|joining|multipl\w+|doubles?|splits?|cop(y|ies)|twins?|(comes?|coming|walks?|walking|runs?|running|jumps?|jumping|fl(y|ies|ying)|drives?|driving|steps?|stepping|rides?|riding) in(to)?)\b/i;
const GOES = /\b(leaves?|leaving|disappears?|vanish\w*|gone|(goes|going|walks?|walking|runs?|running|fl(y|ies|ying)|drives?|driving) (away|off|out))\b/i;
const OWN_EYES = /\b(my|pov|first[- ]person|own hands?|viewer)\b/i;
// What the clip of a scene is compared with that begins with a picture that somebody brought: { most: how many living beings its words name at least, own: whether it is
// seen through the viewer's own eyes, so that their hands may be in it }.
// Null for every other scene, and where the words bring somebody in or say that there are many. Who it was that began the clip is seen in its picture.
function likeIt(project, scene) {
  if (!theirPicture(project, scene)) return null;
  const text = `${scene.visual ?? ''} ${scene.motion ?? ''}`;
  if (MANY.test(text) || COMES.test(scene.motion ?? '')) return null;
  const cast = castOf(project, scene).filter((u) => u.type === 'character');
  if (cast.some((u) => howManyAre(u.name, u.description ?? ''))) return null;
  const rest = cast.reduce((t, u) => t.replace(nameIn(u.name), ' '), text);
  const own = OWN_EYES.test(text) || /\bI\b/.test(text) || (scene.direct?.hands ?? 'none') !== 'none';
  return { first: null, most: cast.length + named(rest).filter(({ looks }) => another(looks, rest)).length, ...(own && { own }) };
}
// What the app knew about a clip when it drew the picture that this begins with, or null: somebody has changed the scene since, so it may be about
// something else now. When the app makes a scene again, it only puts sentences in front of the movement, and none of them brings anybody in.
// Another face, or a reaction that comes later, changes nothing about who is there.
export function knownKey(project, scene) {
  const m = project.media?.[scene.id] ?? {};
  const { who, body, camera, hands, elsewhere } = scene.direct ?? {};
  return fingerprint([scene.start, scene.end ?? null, scene.visual, [who, body, camera, hands, elsewhere], scene.guide?.id ?? null, scene.durationSec, scene.start === 'mine' ? m.base?.crop : null, scene.end === 'mine' ? m.goal?.file : null]);
}
export function knownOf(project, scene) {
  const known = project.media?.[scene.id]?.knows;
  if (!known || known.key !== knownKey(project, scene) || !scene.motion.endsWith(known.motion)) return null;
  const front = scene.motion.slice(0, scene.motion.length - known.motion.length);
  if (kindsIn(front).length || COMES.test(front) || GOES.test(front) || project.uses?.some((u) => u.type === 'character' && nameIn(u.name).test(front))) return null;
  // A part of a longer scene goes on from the one before it.
  const before = known.after && project.scenes[project.scenes.indexOf(scene) - 1];
  return !known.after || (before?.id === known.after && knownOf(project, before)) ? known : null;
}
// How well somebody can be seen around a moment of the clip, 2 for clearly and 0 for not at all, see knows.js. A video model never does something in
// exactly the same second as the scene, so the seconds before and after count as well.
const AROUND = 0.2;
const seenAround = (seen, at) => { const tenth = seen.length - 1; return Math.min(...[...seen].filter((_, i) => Math.abs(i / tenth - at) < AROUND + 0.01).map(Number)); };
function filmedIn(project, scene, { who, first, own }) {
  const use = (w) => project.uses?.find((u) => u.id === w.profile) ?? null;
  const looks = (w) => use(w)?.description ?? '';
  const characters = who.filter((w) => w.type === 'character');
  const text = `${scene.visual ?? ''} ${scene.motion ?? ''}`;
  const people = characters.map((w) => ({ name: w.name, looks: looks(w), kind: kindOf(looks(w)) }));
  const clear = (w) => MOMENTS.map((at) => seenAround(w.seen, at) === 2);
  // A thing counts when it should be there most of the time. In the other moments nobody looks for it.
  const things = who.filter((w) => w.type !== 'character' && use(w)?.pictures?.length && clear(w).filter(Boolean).length > 1).filter((w, i, all) => all.findIndex((x) => x.profile === w.profile) === i).slice(0, FEW);
  const media = (file) => path.join(mediaDir(project.id), file);
  const [one] = people;
  // Of several who only come later nobody knows how many they are.
  const several = characters.some((w) => howManyAre(w.name, looks(w)) && w.seen[0] !== '2');
  return {
    people: several ? null : people, walks: walking(people, text) || walking(null, text),
    things: things.map((w) => yours(w.name)), own: Object.fromEntries(things.map((w) => [yours(w.name), { says: wordsFor(use(w)), picture: media(use(w).pictures[0]) }])),
    loose: false,
    alone: one && people.length === 1 && !use(characters[0])?.person && [null, 'person'].includes(one.kind) ? { name: one.name, ...(use(characters[0])?.pictures?.length > 0 && { model: use(characters[0]).pictures.map(media), own: true }) } : null,
    ...(!several && { like: {
      first, most: people.length, began: characters.filter((w) => w.seen[0] === '2').length, ...(own && { own }),
      // Who was there from the beginning and should still be there in each of the moments, and in which of them each thing should be there.
      stay: MOMENTS.map((_, k) => characters.filter((w) => w.seen[0] === '2' && clear(w)[k]).map((w) => w.name)),
      sees: things.map((w) => ({ began: w.seen[0] === '2', at: clear(w) })),
    } }),
  };
}

// ---------- Somebody's own characters and things ----------
// The picture that somebody brought for a scene to begin with, also when it carries on from a scene that has one: { face, asIs }, or null. Nobody
// knows who else is in it. asIs: it is taken as it is, and nothing of the library was painted into it.
function theirPicture(project, scene) {
  if (!isScenes(project.options)) return null;
  let i = project.scenes.indexOf(scene);
  while (i > 0 && project.scenes[i].start === 'follow') i -= 1;
  const from = project.scenes[Math.max(0, i)];
  const base = baseOf(project, from);
  return base && { face: base.face !== false, asIs: from.start === 'mine' };
}
// "An old man waves" is somebody else than Bill. "The man smiles" is about Bill, when he is a man or when nobody said what he is.
const another = (word, text) => new RegExp(`\\b(an?|another|one|some)\\s+([\\w-]+\\s+){0,3}${word}\\b`, 'i').test(text);
const article = (words) => (/^[aeiou]/i.test(words) ? 'an' : 'a');
const HOW = /\b(red|orange|yellow|green|teal|turquoise|blue|purple|violet|pink|brown|beige|black|grey|gray|silver|white|cream|gold|golden|copper|brass|wooden|rusty)\b/i;
// What somebody's own thing is for whoever has never heard its name, in a few different words, because one of them finds it and another one doesn't:
// "Fuel can", "a red metal can with a black cap" gives "a fuel can", "a red fuel can" and "a red metal can". "Betsy" is a name that nobody knows, but
// "an old red van" is a van. The last one says the most.
export function wordsFor({ name, description }) {
  const only = name.replace(/^[\p{L}\p{N}.-]+(['’]s|s['’])\s+/u, '').replace(/^(an?|the|my|our)\s+/i, '').toLowerCase(); // "Bill's Jeep" is a jeep
  const first = String(description ?? '').split(/[,.;:(]/)[0].trim().toLowerCase();
  const colour = HOW.exec(first)?.[0];
  const short = first.replace(/\s+(with|without|that|which|who|and|on|in|at|from)\b.*$/, '');
  return [...new Set([`${article(only)} ${only}`, colour && !only.includes(colour) && `${article(colour)} ${colour} ${only}`, /^(an?|the)\s+\S+\s+\S+/.test(short) && short.split(' ').length <= 9 && short].filter(Boolean))];
}
const yours = (name) => (/^(my|our|the|an?)\s|^[\p{L}\p{N}.-]+(['’]s|s['’])\s/iu.test(name) ? name : `your ${name}`);

function ownIn(project, scene) {
  const scened = isScenes(project.options);
  const cast = (scened ? castOf(project, scene) : usedIn(project, scene)).filter(({ type }) => !['place', 'style'].includes(type));
  const text = `${scene.visual ?? ''} ${scened ? scene.motion ?? '' : ''}`;
  const who = cast.filter((u) => u.type === 'character').map((u) => ({ name: u.name, looks: u.description ?? '', kind: kindOf(u.description ?? '') }));
  const kinds = who.map((p) => p.kind);
  const rest = cast.reduce((t, u) => t.replace(nameIn(u.name), ' '), text);
  const others = named(rest).filter(({ looks }) => another(looks, rest) || !(kinds.includes(kindOf(looks)) || (kinds.includes(null) && kindOf(looks) === 'person')));
  const theirs = theirPicture(project, scene);
  // Without a picture of a thing nobody could tell whether its words are understood, so it isn't looked for.
  const things = theirs?.asIs ? [] : cast.filter((u) => u.type !== 'character' && u.pictures?.length).slice(0, FEW).map((u) => [yours(u.name), u]);
  const [one] = who;
  // A photo of a real person becomes a made-up character, who looks different on purpose.
  const { person: real, pictures = [] } = project.uses.find((u) => u.name === one?.name) ?? {};
  const media = (file) => path.join(mediaDir(project.id), file);
  const people = theirs || MANY.test(text) || who.some((p) => howManyAre(p.name, p.looks)) ? null : [...who, ...others];
  return {
    people, walks: walking([...who, ...others], text) || walking(null, text),
    things: things.map(([name]) => name),
    own: Object.fromEntries(things.map(([name, u]) => [name, { says: wordsFor(u), picture: media(u.pictures[0]) }])),
    loose: false,
    alone: one && who.length === 1 && !others.length && !real && !theirs?.asIs && !theirs?.face && [null, 'person'].includes(one.kind) ? { name: one.name, ...(pictures.length > 0 && { model: pictures.map(media), own: true }) } : null,
  };
}
