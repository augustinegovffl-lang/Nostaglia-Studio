// Storyboards: options, validation, prompts for the AI models, and a built-in template
// for when the local AI writer isn't available. No network.
import crypto from 'node:crypto';
import { newId } from './storage.js';

export const PALETTE = ['#c8553d', '#f28f3b', '#588b8b', '#2d4654', '#8c5383', '#d4a373', '#4a7c59'];

export const LIMITS = {
  minScenes: 1,
  maxScenes: 40,
  minDuration: 1,
  maxDuration: 5, // the longest clip planned for a 24 GB Mac
  maxIdea: 1500,
  maxText: 900,
};

export const LOOKS = {
  film: { label: 'Realistic film', prompt: 'Photorealistic, warm late afternoon light, 35mm lens, shallow depth of field, soft film grain.' },
  camcorder: { label: '90s home video', prompt: 'Looks like a frame from a 1990s family camcorder tape: soft focus, slightly washed colours, gentle video noise, natural room light.' },
  super8: { label: 'Super 8', prompt: 'Looks like Super 8 home movie film: warm faded colours, heavy fine grain, soft edges, glowing highlights.' },
  disposable: { label: 'Disposable camera', prompt: 'Looks like a late 1990s disposable camera photo: direct flash, strong colours, dark corners, visible grain.' },
  // Drawn and built worlds. These are the app's own designs, not those of an existing game or show.
  cartoon: {
    label: 'Cartoon',
    drawn: true,
    writer: 'a hand-drawn 2D cartoon with big expressive faces',
    prompt: 'Original hand-drawn 2D cartoon: clean bold outlines, flat bright colours, soft shading, round shapes, big expressive faces, simple painted background.',
  },
  toys: {
    label: 'Blocky toy world',
    drawn: true,
    writer: 'a 3D animated toy town where people are built from painted wooden blocks, with cube heads and box bodies',
    prompt: 'Original 3D animation where the whole world is built from painted wooden blocks with straight edges. Every person has a big cube head, flat front face with two painted dot eyes and a straight painted line for a mouth, no nose and no ears, a box body, straight square arms and legs with plain block ends instead of fingers, wooden peg joints, and hair made of a few square blocks. Clothes are painted flat onto the blocks. Houses, stepped roofs, trees, clouds, hills, cars, furniture and animals are boxes too. Nothing is round, soft or puffy. Light wood grain, clear bright colours, sunny light.',
    // Words alone gave round vinyl toys, so the picture model also gets an example to follow.
    example: 'style-toys.png',
  },
  cubes: {
    label: 'Cube world',
    drawn: true,
    writer: 'a 3D world built completely from cubes, where people, animals, trees and clouds are made of boxes',
    prompt: 'Original 3D animation of a world made of painted wooden cubes with chunky pixel patterns: stepped hills, box-shaped trees and clouds, people and animals built from boxes, colours in teal, coral and mustard, warm low sun.',
  },
};
const isDrawn = (o) => LOOKS[o.look].drawn === true;
const NO_TEXT = 'No text, no captions, no logos.';

export const DEFAULTS = {
  kind: 'memory', // or 'story': a funny "In this town" short
  movement: 'few', // in stories, how many shots use the slow video model: none, few or all
  effects: true, // stories only: whooshes and the built-in tune
  look: 'film',
  firstPerson: true,
  sameLook: true, // use the first picture as the reference for the others
  people: '',
  year: null, // when it happened; decides what the objects look like
  quality: 'full',
  voice: '', // name of a Mac voice, or empty for none
  captions: true,
};

const BEATS = [
  ['The hook', (idea) => `Remember ${idea}?`, 'the first glimpse of it, up close', 'Hands slowly reach towards it. Quiet room sound.'],
  ['The setting', () => 'It always started the same way.', 'the whole place where it happened, seen from the doorway', 'A slow step forward into the room. Soft footsteps.'],
  ['The details', () => 'The little things nobody else noticed.', 'small worn objects from that time on a table', 'Dust drifts through the light. A clock ticks.'],
  ['The moment', () => 'And for a second, everything felt simple.', 'the single most memorable moment', 'A slow push in. Warm, quiet sound.'],
  ['The company', () => 'Someone was always there with you.', 'a friend sitting beside you, seen from the side', 'The friend turns and smiles. Soft laughter.'],
  ['The ritual', () => 'You knew every step by heart.', 'hands in the middle of doing it', 'The hands move calmly and surely. Small clicks and rustles.'],
  ['The light', () => 'The afternoon felt endless.', 'low sunlight through a window onto the floor', 'Curtains sway a little. Birds outside.'],
  ['The sound', () => 'You could hear it from the next room.', 'a hallway leading to a glowing open door', 'A slow walk towards the glow. Muffled sound grows clearer.'],
  ['The end of the day', () => 'Then somebody called you home.', 'the street outside at dusk with porch lights on', 'The lights flicker on one by one. Crickets.'],
  ['The quiet', () => 'You never knew it was the last time.', 'the same place, now empty and still', 'Nothing moves except dust in the light. Silence.'],
  ['The return', (idea) => `We grew up. But ${idea} never really left.`, 'the same thing today, a little faded', 'Hands pick it up gently. A soft breath.'],
];
const LAST = ['Call back', () => 'Who was there with you?', 'a wide last look back at the whole scene', 'The camera slowly drifts away. The sound fades.'];

export function cleanIdea(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.maxIdea);
}

export function generateStoryboard(rawIdea, sceneCount = 5) {
  const idea = cleanIdea(rawIdea);
  if (!idea) throw new Error('idea is required');
  const count = sceneTotal(sceneCount);
  // The hook always comes first and the closing beat last.
  const beats = count >= 2 ? [...BEATS.slice(0, count - 1), LAST] : [BEATS[0]];
  const short = idea.length > 80 ? 'those days' : idea.replace(/[.!?]+$/, '');
  return sanitizeScenes(beats.map(([title, narration, visual, motion]) => ({
    title,
    narration: narration(short),
    visual: `${idea}: ${visual}.`,
    motion,
    durationSec: LIMITS.maxDuration,
  })));
}

export const sceneTotal = (n) => clampInt(n, LIMITS.minScenes, LIMITS.maxScenes, 5);

// Validate and normalise scenes coming from the browser or the AI writer.
export function sanitizeScenes(scenes) {
  if (!Array.isArray(scenes)) throw new Error('scenes must be an array');
  if (scenes.length > LIMITS.maxScenes) throw new Error(`at most ${LIMITS.maxScenes} scenes`);
  const seen = new Set();
  return scenes.map((s, i) => {
    let id = typeof s?.id === 'string' && /^[a-z0-9-]{1,64}$/.test(s.id) ? s.id : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    return {
      id,
      title: text(s?.title, 80) || `Shot ${i + 1}`,
      narration: text(s?.narration, 400),
      visual: text(s?.visual, LIMITS.maxText),
      motion: text(s?.motion, LIMITS.maxText),
      still: s?.still === true, // a picture that the app zooms, instead of a clip
      durationSec: clampNum(s?.durationSec, LIMITS.minDuration, LIMITS.maxDuration, LIMITS.maxDuration),
      color: /^#[0-9a-fA-F]{6}$/.test(s?.color) ? s.color.toLowerCase() : PALETTE[i % PALETTE.length],
    };
  });
}

// Merge options from the browser over the current ones, ignoring anything invalid.
export function sanitizeOptions(input = {}, current = {}) {
  const o = { ...DEFAULTS, ...current };
  if (Object.hasOwn(LOOKS, input.look)) o.look = input.look;
  if (['memory', 'story'].includes(input.kind)) o.kind = input.kind;
  if (['none', 'few', 'all'].includes(input.movement)) o.movement = input.movement;
  if (['full', 'draft'].includes(input.quality)) o.quality = input.quality;
  for (const key of ['firstPerson', 'sameLook', 'captions', 'effects']) {
    if (typeof input[key] === 'boolean') o[key] = input[key];
  }
  if (input.year !== undefined) o.year = cleanYear(input.year);
  if (input.people !== undefined) o.people = text(input.people, LIMITS.maxText);
  if (typeof input.voice === 'string' && !input.voice.startsWith('-')) o.voice = text(input.voice, 80);
  return o;
}

// ---------- Prompts ----------
export function cleanYear(value) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1900 && year <= 2030 ? year : null;
}
export const yearIn = (text) => cleanYear(/\b(19\d\d|20[0-3]\d)\b/.exec(text)?.[1]);

function pointOfView(options, visual) {
  if (!options.firstPerson) return '';
  // Half-seen hands and legs come out misshapen, so show hands clearly or not at all.
  const hands = /\bhands?\b/i.test(visual)
    ? `The viewer's own hands are in the lower middle of the picture, in sharp focus, ${isDrawn(options) ? 'in the same drawn style as everything else' : 'natural and complete, with five fingers each and sleeves at the wrists'}.`
    : "None of the viewer's own body is in the picture.";
  return `First-person view through the viewer's own eyes, at eye level. ${hands} The viewer's face and legs are never seen.`;
}

// Picture models draw today's version of an object unless told what it looked like then.
const THEN = [
  { word: /\b(tv|television|telly)\b/i, until: 1964, looks: 'The television is a small black-and-white set in a wooden cabinet.' },
  { word: /\b(tv|television|telly)\b/i, from: 1965, until: 2004, looks: 'The television is a heavy, bulky tube set with a deep plastic back, a thick frame and a small curved glass screen.' },
  { word: /\b(video ?games?|game console|console|controllers?|gamepads?)\b/i, from: 1983, until: 2004, looks: 'The game console is a plain plastic box with corded controllers. The television is switched on and glowing with a simple made-up game of blocky coloured shapes.' },
  { word: /\b(computer|pc|monitor)\b/i, from: 1983, until: 2003, looks: 'The computer is a beige desktop with a deep, bulky tube monitor.' },
  { word: /\b(phone|telephone)\b/i, until: 1999, looks: 'The telephone is a landline with a coiled cord.' },
];

function period(year, visual) {
  if (!year) return '';
  const objects = THEN.filter((t) => t.word.test(visual) && year >= (t.from ?? 0) && year <= t.until).map((t) => t.looks);
  return [`The year is ${year}. Everything in the room or street is ordinary, used and from that time.`, ...objects].join(' ');
}

export function picturePrompt(scene, options, withReference) {
  const { example } = LOOKS[options.look];
  const reference = example
    ? `Image 1 is only an example of how everything is built: the same block shapes, flat painted faces, joints, block houses, block trees and light. Do not copy its people, clothes or places. ${withReference ? 'Image 2 shows how the people and the town of this story look. Leave out anyone in it who is not described again here. ' : ''}Create a completely new picture with a new camera position, built exactly like image 1:`
    : withReference && options.kind === 'story'
    ? 'Use image 1 only as the reference for the art style, the town and anyone described again here. Leave out everyone else from image 1. Create a completely new picture with a new camera position:'
    : withReference ? 'Use image 1 only as the reference for the people, their clothing, the period and the colours. Create a completely new picture with a new camera position:'
    : '';
  // Anyone mentioned here turns up in the picture, so stories describe people only in their own shots.
  const only = options.kind === 'story' ? 'Only the people and animals described here are in the picture, and people with different descriptions look clearly different from each other.' : '';
  return [reference, pointOfView(options, scene.visual), scene.visual, only, period(options.year, scene.visual), options.people && `Always the same: ${options.people}`, LOOKS[options.look].prompt, NO_TEXT]
    .filter(Boolean).join(' ');
}

export const editPrompt = (instruction) =>
  `${instruction} Keep everything else in image 1 exactly the same: people, faces, hands, clothing, place, light and framing. ${NO_TEXT}`;

export const clipPrompt = (scene, options) => [
  'Animate the starting image exactly as it appears. Everything keeps the same faces, hands, colours, shapes and size from the first frame to the last.',
  'One continuous shot, no cuts, no scene change.',
  isDrawn(options) ? 'Lively, smooth cartoon animation in exactly the same drawn style.' : '',
  options.firstPerson ? 'First-person view at eye level with a gentle natural breathing sway.' : 'Slow, steady camera.',
  scene.motion || 'Very small natural movement. Quiet room sound.',
  isDrawn(options) ? 'Playful matching sounds, no speech, no music.' : 'Natural sound only, no speech, no music.',
].filter(Boolean).join(' ');

// Fingerprints of what a picture or clip was made from. A changed one needs making again.
export const fingerprint = (...parts) => crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 16);
export const pictureKey = (scene, o) => fingerprint(
  scene.visual, o.people, LOOKS[o.look].example ? `${o.look} 2` : o.look, o.firstPerson, o.sameLook,
  ...(o.year ? [o.year] : []), // pictures from before years existed stay valid
);
export const clipKey = (scene, o, pictureFile) => fingerprint(pictureFile, scene.motion, scene.durationSec, o.quality, o.firstPerson);

export function totalDuration(scenes) {
  return scenes.reduce((sum, s) => sum + s.durationSec, 0);
}

function text(v, max) {
  return String(v ?? '').trim().slice(0, max);
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
}

function clampInt(v, min, max, fallback) {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
