// The meeting that a gaming nostalgia video is about: who is met, in which car, what they look like on the 3D stage, and what happens from
// second to second. The viewer is somebody who is really there: they walk, look around, talk, and later help with their own hands. What
// happens is a list of actions for the memory of the scene, see public/encounter/memory.js, so nothing can happen that isn't possible.
import { castOf } from '../one-take-story.js';
import { heroOf, peopleOf } from '../library.js';
import { sitsIn, vehicleIn } from '../nostalgia.js';
import { direct } from '../../public/encounter/memory.js';
import { actOut } from '../../public/encounter/acting.js';

// ---------- Colours and clothes, out of somebody's words ----------
const TINTS = {
  red: '#a3201b', crimson: '#8c1822', orange: '#c4652a', yellow: '#cfa436', green: '#33663f', teal: '#23716f', turquoise: '#2b8a8a', blue: '#2f5c96', navy: '#22304f', purple: '#5a3a74', violet: '#5a3a74', pink: '#cc7b8c',
  brown: '#6a452b', beige: '#bfa988', white: '#e4ddd0', cream: '#dccfb2', grey: '#7d7a77', gray: '#7d7a77', silver: '#a3a19d', black: '#1c1b1e', golden: '#b98a3c', gold: '#b98a3c',
};
const HAIR = { ginger: '#a4521f', red: '#a4521f', orange: '#a4521f', blond: '#c39a50', blonde: '#c39a50', golden: '#c39a50', yellow: '#c39a50', brown: '#6b4227', dark: '#2c211b', black: '#1c1714', grey: '#8a8682', gray: '#8a8682', white: '#ddd8d0', silver: '#a9a6a2' };
const shade = (hex, by) => `#${[1, 3, 5].map((i) => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * by)).toString(16).padStart(2, '0')).join('')}`;
// The colour that is said of a thing in the same breath: "red cap" and "a red and black plaid shirt", but neither "grey stubble, red cap" nor
// "a blue cap and red shirt" for the wrong one of the two.
const THINGS = /\b(cap|hat|beanie|helmet|hood|hair|beard|stubble|moustache|nose|eyes?|eyebrows|skin|shirt|t-shirt|jumper|sweater|pullover|hoodie|jacket|coat|raincoat|vest|dress|overalls|dungarees|jeans|trousers|pants|shorts|shoes|sneakers|boots|scarf|gloves|belt|backpack)\b/giu;
function before(text, thing, tints) {
  for (const breath of text.split(/[,;.]/)) {
    const at = new RegExp(`\\b(?:${thing})\\b`, 'iu').exec(breath);
    if (!at) continue;
    const said = breath.slice(0, at.index);
    const other = [...said.matchAll(THINGS)].at(-1);
    const found = said.slice(other ? other.index + other[0].length : 0).toLowerCase().split(/[^\p{L}-]+/u).find((w) => tints[w]);
    if (found) return tints[found];
  }
  return null;
}
export function standIn(words) {
  const text = String(words ?? '');
  const cap = /\b(cap|hat|beanie|helmet|hood)\b/i.test(text);
  const checked = /\b(plaid|checked|checkered|chequered|tartan|flannel)\b/i.test(text);
  const cloth = before(text, 'shirt|t-shirt|jumper|sweater|pullover|hoodie|jacket|coat|raincoat|vest|dress|overalls|top', TINTS) ?? TINTS.blue;
  const hair = before(text, 'hair|fringe|tuft|curls', HAIR) ?? HAIR.brown;
  return {
    cap: cap ? before(text, 'cap|hat|beanie|helmet|hood', TINTS) ?? TINTS.grey : null,
    capBack: /\b(backwards?|back to front|turned (around|back))\b/i.test(text),
    ...(/\b(knit\w*|wool\w*|beanie|bobble)\b/i.test(text) && { knitted: true }),
    hair,
    // Only when it was said. A painting shows no hair where neither the words nor the character's own picture have any, and then that of the
    // stage would shine through between two paintings.
    ...(/\b(tuft|fringe|bangs|forelock|quiff|cowlick|(strands?|locks?|curls?) of (\p{L}+ )?hair)\b/iu.test(text) && { tuft: true }),
    beard: /\b(stubbl\w*|unshaven)\b/i.test(text) ? 'stubble' : /\b(beard|bearded)\b/i.test(text) ? 'full' : 'none',
    // A checked shirt has its colour, a dark one of the same, and thin light lines.
    shirt: checked ? { check: [cloth, shade(cloth, 0.36), '#d8cdb4'] } : { check: [cloth, shade(cloth, 0.92), shade(cloth, 1.06)] },
    trousers: before(text, 'jeans|trousers|pants|shorts|overalls|dungarees', TINTS) ?? '#46587a',
    ...(/\bblue eyes\b/i.test(text) && { eyes: '#4d7fae' }), ...(/\bgreen eyes\b/i.test(text) && { eyes: '#4f7d58' }), ...(/\bbrown eyes\b/i.test(text) && { eyes: '#5b3b26' }),
    ...(/\b(big|large|huge|round)\b[^,.;]*\bnose\b/i.test(text) && { nose: 1.15 }),
  };
}

// ---------- Who is met, and where ----------
// What the stage has: an open car with somebody at its wheel. Other vehicles and people on foot are still told in the older way.
const OPEN_CAR = /\b(jeep|car|pick-?up|truck|buggy|rover|vehicle|van|4x4|off-?roader|convertible|cabrio(let)?)\b/i;
const OTHER = /\b(motorbike|motorcycle|bike|bicycle|scooter|quad|tractor|boat|ship|train|plane|bus|horse|sleigh)\b/i;

export function meetingOf(project) {
  const first = project.scenes[0]?.visual ?? '';
  const vehicle = vehicleIn(first, project.uses);
  const profile = (project.uses ?? []).find((u) => u.type === 'vehicle' && u.name === vehicle) ?? (project.uses ?? []).find((u) => u.type === 'vehicle') ?? null;
  if (!vehicle || !sitsIn(first) || OTHER.test(vehicle) || (profile && OTHER.test(profile.name) && !OPEN_CAR.test(profile.name))) return null;
  if ((project.options.light ?? 'red') !== 'red') return null; // the stage only has this one evening so far
  const hero = heroOf(project);
  const cast = castOf(project);
  const words = `${hero?.description ?? peopleOf(project) ?? ''}`;
  const told = profile?.words ?? profile?.description;
  const about = `${told ?? ''}. ${first}`;
  const kind = OPEN_CAR.exec(vehicle)?.[0] ?? OPEN_CAR.exec(told ?? '')?.[0] ?? 'jeep';
  const paint = before(about, `${vehicle.replace(/[^\p{L}\d ]/gu, '.')}|${OPEN_CAR.source.slice(3, -3)}`, TINTS) ?? before(about, 'paint', TINTS);
  return {
    ...cast, name: cast.name ?? null, words, vehicle: vehicle.toLowerCase(), kind: /^(vehicle)$/i.test(kind) ? 'car' : kind.toLowerCase(), about: told ?? null, profile,
    colour: Object.keys(TINTS).find((name) => TINTS[name] === paint) ?? null,
    looks: { someone: standIn(words), car: { paint: paint ?? TINTS.red } },
  };
}

// What the viewer says when they recognize somebody. A name that is known makes it personal.
export const firstWords = (me) => `Wait... ${me.name ?? 'is that you'}?`;

// ---------- What happens ----------
// The story in its nine beats. Only the first three are directed so far; the others are told here so that somebody knows where it goes.
export const beatsOf = (me) => {
  const who = me.name ?? 'your hero';
  return [
    ['discovery', `You walk through the evening hills. Your hands swing empty, and you glance at your shoes.`],
    ['approach', `You look up. Somebody sits in a ${me.vehicle} that won't start.`],
    ['recognition', `You slow down and stop. "${firstWords(me)}" ${who} looks up and knows you.`],
    ['interaction', `You talk a little, like old friends who haven't seen each other for years.`],
    ['problem', `The tank is empty, and night is coming.`],
    ['solution', `You turn to your right and see a fuel can in the grass. You walk over, bend down and pick it up.`],
    ['help', `You come back, open the fuel cap and pour. ${who} watches you.`],
    ['connection', `${who} doesn't know what to say, and that says it all.`],
    ['farewell', `The engine starts. ${who} waves and drives into the evening.`],
  ].map(([id, text], i) => ({ id, text, filmed: i < 3 }));
};

// Seconds 0 to 8. The viewer is already walking when it begins, and the hero is busy with his own trouble long before anybody comes: he
// tries the engine twice and gives up. He hears the voice first, then he looks, and only then he knows who it is.
export function opening(me, { line = firstWords(me) } = {}) {
  return {
    seconds: 8,
    setting: {
      viewer: { at: [0.92, 9.35] },
      car: { at: [0.05, 0], turn: 16, fuel: 0 },
      someone: { name: me.name ?? undefined, in: 'car', feeling: 'tired' },
      // It lies there from the start, but far to the right, where nobody looks yet.
      things: { can: { called: 'fuel can', at: [3.6, 1.2] } },
    },
    beats: [
      { name: 'discovery', does: [
        { who: 'viewer', what: 'walk', to: 'someone', already: true, seconds: 5.95, stop: 1.75, points: [[0.92, 9.35], [0.36, 7.1], [0.05, 4.6], [-0.1, 2.05]] },
        { who: 'viewer', what: 'glance', with: true, wait: 0.3, seconds: 1.32 },
        { who: 'someone', what: 'try', with: true, earliest: 1.3 },
      ] },
      { name: 'approach', does: [
        { who: 'viewer', what: 'look', at: 'car', with: true, earliest: 1.62, over: 0.85 },
        { who: 'viewer', what: 'look', at: 'someone', earliest: 2.8, over: 0.8 },
        { who: 'someone', what: 'try', with: true, earliest: 3.35, seconds: 0.63 },
        { who: 'someone', what: 'sink', earliest: 4.05 },
      ] },
      { name: 'recognition', does: [
        { who: 'viewer', what: 'say', words: line, quiet: true, with: true, earliest: 5.3, seconds: 1.65 },
        { who: 'viewer', what: 'raise', how: 'asking', with: true, earliest: 5.4, seconds: 2.15 },
        { who: 'someone', what: 'notice', with: true, earliest: 6.25 },
        { who: 'someone', what: 'recognize', earliest: 7.12 },
      ] },
    ],
  };
}

// All nine beats, from the first step to the wave at the end. The 3D stage can play them, so that it is known that nothing impossible is
// planned and how the whole thing feels. Only the opening is painted and filmed until somebody likes it.
export function whole(me, { line = firstWords(me) } = {}) {
  const { seconds, beats, setting, ...first } = opening(me, { line });
  const say = (words, more) => ({ who: 'viewer', what: 'say', words, ...more });
  return {
    ...first, setting,
    beats: [
      ...beats,
      { name: 'interaction', does: [
        say('Oh man... it really is you.', { quiet: true, earliest: seconds + 0.5 }),
        { who: 'someone', what: 'feel', mood: 'happy', with: true, wait: 0.7 },
        { who: 'someone', what: 'answer', how: 'yes', wait: 0.5 },
      ] },
      { name: 'problem', does: [
        { who: 'viewer', what: 'look', at: 'bonnet', wait: 0.5 },
        say('Out of gas?', { quiet: true, with: true, wait: 0.7 }),
        { who: 'viewer', what: 'look', at: 'someone', with: true, wait: 1.1 },
        { who: 'someone', what: 'feel', mood: 'tired', with: true, wait: 0.2 },
        { who: 'someone', what: 'answer', how: 'yes', with: true, wait: 0.5 },
      ] },
      { name: 'solution', does: [
        { who: 'viewer', what: 'look', at: 'can', wait: 0.7, over: 1.1, seconds: 1.5 },
        say('Hold on...', { quiet: true, with: true, wait: 1 }),
        { who: 'viewer', what: 'walk', to: 'can', wait: -0.4 },
        { who: 'viewer', what: 'take', thing: 'can' },
        say('Ha... it\'s full.', { with: true, wait: 2.1 }),
      ] },
      { name: 'help', does: [
        { who: 'viewer', what: 'walk', to: 'cap', wait: 0.2 },
        { who: 'viewer', what: 'open', thing: 'cap' },
        { who: 'viewer', what: 'pour', thing: 'can', seconds: 7.6 },
        { who: 'viewer', what: 'look', at: 'someone', with: true, wait: 3.2 },
        say('You still drive this old thing...', { quiet: true, with: true, wait: 0.3 }),
        { who: 'someone', what: 'feel', mood: 'happy', with: true, wait: 1.2 },
        { who: 'viewer', what: 'look', at: 'cap', wait: 0.2 },
        { who: 'viewer', what: 'close', thing: 'cap' },
        { who: 'viewer', what: 'put', thing: 'can' },
      ] },
      { name: 'connection', does: [
        { who: 'viewer', what: 'walk', to: 'door' },
        { who: 'viewer', what: 'touch', at: 'someone', seconds: 3 },
        say('I missed you, man.', { quiet: true, with: true, wait: 0.7 }),
        { who: 'someone', what: 'feel', mood: 'moved', with: true, wait: 0.9 },
      ] },
      { name: 'farewell', does: [
        { who: 'someone', what: 'try', wait: 0.5 },
        { who: 'viewer', what: 'back', wait: 0.4 },
        { who: 'someone', what: 'wave', wait: 0.2 },
        { who: 'someone', what: 'drive', wait: -0.4, seconds: 7 },
        { who: 'viewer', what: 'raise', how: 'wave', with: true, wait: 1.2, seconds: 3 },
      ] },
    ],
  };
}

// ---------- The pictures and the clips ----------
export const FPS = 24; // the video model's own pace. Afterwards the movement is made twice as smooth
// The moments that are painted before anything is filmed, by the number of their picture. They are the ones that show something new.
export const MOMENTS = [
  { id: 'walk', frame: 0, title: 'You walk' },
  { id: 'glance', frame: 25, title: 'Your shoes' },
  { id: 'see', frame: 70, title: 'You see somebody' },
  { id: 'ask', frame: 148, title: 'You ask' },
  { id: 'know', frame: 192, title: 'You are recognized' },
];
// The order in which they are painted: the closest one first, because it shows everybody in full, and the others go by it.
export const ORDER = ['know', 'ask', 'see', 'walk', 'glance'];
// It is filmed in pieces, because the memory of a Mac is not endless. Each one begins with the last pictures of the one before, so the
// movement just goes on.
const PIECE = 96;
const CARRY = 8;
export function piecesOf(frames) {
  const many = Math.max(1, Math.round((frames - 1) / PIECE));
  return Array.from({ length: many }, (_, i) => ({ id: `part-${i + 1}`, from: i ? i * PIECE - CARRY : 0, to: i === many - 1 ? frames - 1 : (i + 1) * PIECE, carry: i ? CARRY + 1 : 0 }));
}

// Everything about the first scene: what is wrong with it, if anything, its timeline for the stage, and how long it is.
export function sceneOf(project, { line, seed = 7 } = {}) {
  const me = meetingOf(project);
  if (!me) return null;
  const story = opening(me, { ...(line && { line }) });
  const directed = direct(story);
  const plan = actOut(directed, { looks: me.looks, seed });
  return { me, story, directed, plan, problems: directed.problems, frames: story.seconds * FPS + 1 };
}
