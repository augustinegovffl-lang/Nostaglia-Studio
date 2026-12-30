// Storyboards: options, validation, prompts for the AI models, and a built-in template
// for when the local AI writer isn't available. No network.
import { cleanGuide } from './guide-words.js';
import crypto from 'node:crypto';
import { cleanStage } from '../public/stage-words.js';
import { cleanNotes } from '../public/film/choices.js';
import { cleanScene } from '../public/composite/plan.js';
import { newId } from './storage.js';
import { aroundFlat } from './approval/words.js';
import { nameIn } from './library.js';
import { cleanDirect, cleanStart, cleanWorld, directKey, isScenes, sceneClipPrompt } from './direct.js';
import { WAYS } from './ways.js';
import { kindOf } from './living.js';
import { BARE, cleanPlan } from './production/planner.js';
import { carriesCan, DEFAULT_LIGHT, heroClipPrompt, heroPicturePrompt, LIGHTS } from './nostalgia.js';

export const PALETTE = ['#c8553d', '#f28f3b', '#588b8b', '#2d4654', '#8c5383', '#d4a373', '#4a7c59'];

export const LIMITS = {
  minScenes: 1,
  maxScenes: 40,
  minDuration: 1,
  maxDuration: 5, // the longest clip planned for a 24 GB Mac
  maxIdea: 1500,
  maxText: 900,
  maxPrompt: 4000,
};

export const LOOKS = {
  film: {
    label: 'Realistic film', side: true, writer: 'a photorealistic film shot on 35mm, in the light of the hour in which it happens',
    prompt: 'Photorealistic, warm late afternoon light, 35mm lens, shallow depth of field, soft film grain.',
  },
  camcorder: { label: '90s home video', prompt: 'Looks like a frame from a 1990s family camcorder tape: soft focus, slightly washed colours, gentle video noise, natural room light.' },
  super8: { label: 'Super 8', prompt: 'Looks like Super 8 home movie film: warm faded colours, heavy fine grain, soft edges, glowing highlights.' },
  disposable: { label: 'Disposable camera', prompt: 'Looks like a late 1990s disposable camera photo: direct flash, strong colours, dark corners, visible grain.' },
  // Drawn and built worlds. These are the app's own designs, not those of an existing game or show.
  // place: the same style without its words about faces, for a picture with nobody in it. With "round eyes" a van got eyes.
  cartoon: {
    label: 'Cartoon',
    drawn: true,
    writer: 'a hand-drawn 2D cartoon with big expressive faces',
    prompt: 'Original hand-drawn 2D cartoon: clean bold outlines, flat bright colours, soft shading, round shapes, big expressive faces, simple painted background.',
    place: 'Original hand-drawn 2D cartoon: clean bold outlines, flat bright colours, soft shading, round shapes, simple painted background.',
  },
  // Styles for the star of a picture. Each one is clearly made, never a photo.
  clay: {
    label: 'Clay', drawn: true, solid: true, writer: 'stop-motion clay figures on small handmade sets',
    prompt: 'Original stop-motion clay animation: chunky modelling clay figures with visible fingerprints, round eyes, small handmade sets, soft studio light.',
    place: 'Original stop-motion clay animation: a small handmade set of modelling clay with visible fingerprints, soft studio light.',
  },
  film3d: {
    label: '3D animated film', drawn: true, solid: true, side: true, writer: 'a colourful 3D animated family film',
    prompt: 'Original 3D animated film for the cinema: stylised characters with big expressive eyes and simple rounded shapes, and a fine, real texture on every surface, soft bright light, rich colours.',
    place: 'Original 3D animated film for the cinema: simple rounded shapes, and a fine, real texture on every surface, soft bright light, rich colours.',
  },
  anime: {
    label: 'Anime', drawn: true, writer: 'hand-drawn Japanese-style animation',
    prompt: 'Original Japanese-style hand-drawn animation: clean ink lines, cel shading, large expressive eyes, detailed painted background.',
    place: 'Original Japanese-style hand-drawn animation: clean ink lines, cel shading, detailed painted background.',
  },
  comic: {
    label: 'Comic book', drawn: true, writer: 'a bold printed comic book',
    prompt: 'Original comic book art: thick ink outlines, flat bold colours, halftone dots, dramatic angles, one single full picture without panels or speech bubbles.',
  },
  puppet: {
    label: 'Puppets', drawn: true, solid: true, writer: 'felt hand puppets on a small stage set',
    prompt: 'Original felt and fleece hand puppets with yarn hair, button noses and wide mouths, stitched clothes, a small handmade stage set, soft studio light.',
    place: 'Original puppet stage: a small handmade set of felt, fleece and yarn with visible stitches, soft studio light.',
  },
  painting: {
    label: 'Painting', drawn: true, writer: 'a storybook painted in gouache',
    prompt: 'Original storybook painting in thick gouache: visible brush strokes, simplified shapes, warm colours, textured paper.',
  },
  pixel: {
    label: 'Pixel art', drawn: true, writer: 'detailed pixel art',
    prompt: 'Original detailed pixel art: large square pixels, limited bright palette, crisp edges, simple characters.',
    place: 'Original detailed pixel art: large square pixels, limited bright palette, crisp edges.',
  },
  real: {
    label: 'Real life', side: true, writer: 'Photorealistic, natural light, true-to-life colours and textures, like a frame from a well shot video',
    prompt: 'A real photograph, like a frame from a feature film: sharp and full of fine, natural detail, real, used surfaces and true-to-life colours.',
  },
  // Only for Cinematic Gaming Nostalgia. Its wording is in src/nostalgia.js.
  blend: { label: 'Cartoon hero in the real world', prompt: '' },
  // Filmed in 3D by the app itself, by a director that reads the story (src/town-director.js) and the film engine in public/film.
  town: { label: 'Film town (best)', drawn: true, stage: true, film: true },
  // Built in 3D by the app itself (public/stage.js), so characters look the same in every shot.
  toys: { label: 'Blocky 3D world', drawn: true, stage: true },
  cubes: { label: 'Cube 3D world', drawn: true, stage: true },
};

// How a writer is told the style. No full stop at the end, the sentence around it has one.
export const styleWords = (look) => (LOOKS[look].writer ?? LOOKS[look].prompt).replace(/[.\s]+$/, '');
// How the picture model is told the style. The light in it is meant for pictures that don't have their own: a street at night in "warm late
// afternoon light" is neither. words: everything else that is said about the picture. empty: nobody is in it.
const LIT = /\b(nights?|midnight|evening|dusk|twilight|dawn|sun(?!day)\w*|morning|noon|midday|moon\w*|stars|candle\w*|lamps?|lanterns?|neon|fluorescent|fire(light|place|works)?|torch\w*|flashlights?|headlights?|storm\w*|rain(y|ing|drops)?|snow(y|ing|fall|flakes)?|fog\w*|mist\w*|overcast|(grey|pale|cold|blue|golden|yellow|orange|pink|red|green) light(?! (blue|green|grey|brown|yellow|pink|wood\w*)\b)|(day)?light from)\b/i;
const ITS_LIGHT = /, (warm late afternoon|soft bright|soft studio|natural room) light/;
// side: light from one side gives a picture its depth. In pairs painted with the real picture AI, a flat white wall got evening sun and the
// shadow of the man in front of it. sheet: the clean picture of somebody, which every scene copies, so it has no light of its own.
const FROM_ONE_SIDE = ' The light comes from one side and rolls softly over everything it touches, and the shadows are long and soft.';
export function lookWords(look, words = '', { empty = false, sheet = false } = {}) {
  const all = (empty && LOOKS[look].place) || LOOKS[look].prompt;
  return (LIT.test(words) ? all.replace(ITS_LIGHT, '') : all) + (LOOKS[look].side && !sheet ? FROM_ONE_SIDE : '');
}
export const isStage = (options) => LOOKS[options.look].stage === true;
export const isFilm = (options) => LOOKS[options.look].film === true;
export const isDrawn = (o) => LOOKS[o.look].drawn === true;
// Made of clay, felt or a computer's shapes, and not of lines on paper.
const isSolid = (o) => LOOKS[o.look].solid === true;
// Told fast, with a high voice, whooshes and a tune, like the town shorts.
export const isShort = (options) => !['memory', 'nostalgia', 'scenes', 'composite'].includes(options.kind);
// Put together from files that somebody brought along, see src/composite/film.js.
export const isComposite = (options) => options.kind === 'composite';
export const NO_TEXT = 'No text, no captions, no logos.';

const STORY_PITCH = 1.4;
export const PERSON_LOOK = 'film3d';
const OTHER_3D = 'toys'; // for videos that the film look can't make
export const DEFAULTS = {
  kind: 'memory', // or 'story': a funny "In this town" short, 'star': a funny short about somebody in a picture,
  // 'own': a clip the person filmed, with a high voice, captions and music,
  // 'nostalgia': a cartoon hero in the real world, without narration (src/nostalgia.js),
  // 'scenes': the scene editor, where every scene starts from a picture and is directed (src/direct.js),
  // or 'composite': scenes put together from the person's own files, without any AI (src/composite/film.js)
  person: false, // the picture shows a real person, who is only ever shown as a made character
  movement: 'few', // in stories, how many shots use the slow video model: none, few or all
  effects: true, // stories only: whooshes
  tune: 'none', // the built-in music behind short videos: piano or none
  musicLevel: 'quiet', // quiet, normal or loud
  look: 'film',
  light: DEFAULT_LIGHT, // nostalgia only
  firstPerson: true,
  sameLook: true, // use the first picture as the reference for the others
  people: '',
  year: null, // when it happened; decides what the objects look like
  quality: 'full',
  voice: '', // name of a Mac voice, or empty for none
  pitch: 1, // how much higher the voice is played, 1 to 2
  captions: true,
  guided: true, // nostalgia only: when something is brought, tell the handover story (src/arc.js)
  place: false, // nostalgia only: one place for all scenes, also when they don't carry on from each other
  redraw: false, // nostalgia only: copy a redrawn hero as well as the person's own pictures
  approve: true, // nostalgia only: stop after the place, the character and the can, until somebody has approved them
  seed: null, // the seed for every picture and clip, or a new one each time
  detail: 'balanced', // nostalgia only: how large the pictures are that a scene copies from. best, balanced or fast
  narrator: false, // nostalgia and scenes only: the viewer talks to the hero (src/narration.js)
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

// For modes without a story of their own to fall back on: empty shots to fill in by hand.
export const blankStoryboard = (idea, count) => sanitizeScenes(Array.from({ length: count }, (_, i) => ({ title: `Shot ${i + 1}`, visual: idea })));

export const sceneTotal = (n) => clampInt(n, LIMITS.minScenes, LIMITS.maxScenes, 5);

// words: where they stand in this scene, or not at all. sound: "off" when only the voice is heard in it. cut: how many steps longer (or
// shorter) it stays. take: how often its line was said again.
function cleanEdit(edit) {
  const [cut, take] = [Math.round(Number(edit?.cut)) || 0, Math.round(Number(edit?.take)) || 0];
  const out = { ...(['higher', 'off'].includes(edit?.words) && { words: edit.words }), ...(['real', 'off'].includes(edit?.sound) && { sound: edit.sound }), ...(cut && { cut: Math.max(-3, Math.min(3, cut)) }), ...(take > 0 && { take: Math.min(99, take) }) };
  return Object.keys(out).length ? out : null;
}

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
      ...(text(s?.say, 80) && { say: text(s.say, 80) }), // how the voice says it, in a few words
      ...(cleanEdit(s?.edit) && { edit: cleanEdit(s.edit) }), // what only the editing decides, chosen in the review
      visual: text(s?.visual, LIMITS.maxText),
      motion: text(s?.motion, LIMITS.maxText),
      stage: cleanStage(s?.stage), // what is in the shot, for the 3D looks
      notes: cleanNotes(s?.notes), // what somebody changed by hand, for the film look
      ...(s?.plan && { plan: cleanPlan(s.plan) }), // its start, action and end, who is in it and where everything is, see src/production
      follows: s?.follows === true, // starts on the last frame of the shot before it, as one long take
      // Only in the scene editor: where the starting picture comes from, and how the scene is acted.
      ...(s?.start && { start: cleanStart(s.start), follows: s.start === 'follow', direct: cleanDirect(s.direct), ...(cleanGuide(s.guide) && { guide: cleanGuide(s.guide) }), ...(s.end === 'mine' && { end: 'mine' }) }), // guide: the movement that it follows. end: it ends on a picture of its own
      ...((s?.start || s?.composite) && Number.isFinite(s.sayAt) && { sayAt: clampNum(s.sayAt, 0, 60, 0.5) }), // when its words begin
      still: s?.still === true, // a picture that the app zooms, instead of a clip
      ...(s?.composite && { composite: cleanScene(s.composite) }), // what is put together in it, see public/composite/plan.js
      // Only when somebody set them: the exact words for the picture model, the seed, and which supplied pictures it copies.
      ...(text(s?.prompt, LIMITS.maxPrompt) && { prompt: text(s.prompt, LIMITS.maxPrompt) }),
      ...(cleanSeed(s?.seed) !== null && { seed: cleanSeed(s.seed) }),
      ...(Array.isArray(s?.refs) && { refs: [...new Set(s.refs)].filter((f) => /^[\w.-]+\.png$/.test(f)).slice(0, 3) }),
      ...(s?.mine === true && { mine: true }), // told by the person, so it is never written again
      durationSec: s?.composite ? cleanScene(s.composite).seconds : clampNum(s?.durationSec, LIMITS.minDuration, LIMITS.maxDuration, LIMITS.maxDuration),
      color: /^#[0-9a-fA-F]{6}$/.test(s?.color) ? s.color.toLowerCase() : PALETTE[i % PALETTE.length],
    };
  });
}

// Merge options from the browser over the current ones, ignoring anything invalid.
export function sanitizeOptions(input = {}, current = {}) {
  const o = { ...DEFAULTS, ...current };
  // "In this town" shorts are known for a fast, high voice, so new stories start with one.
  if (['story', 'star', 'own'].includes(input.kind) && current.pitch === undefined) o.pitch = STORY_PITCH;
  // Nobody talks over a nostalgia video unless they ask for it.
  if (['nostalgia', 'scenes', 'composite'].includes(input.kind) && current.captions === undefined) o.captions = false;
  if (Object.hasOwn(LOOKS, input.look)) o.look = input.look;
  if (Object.hasOwn(LIGHTS, input.light)) o.light = input.light;
  if (['memory', 'story', 'star', 'own', 'nostalgia', 'scenes', 'composite'].includes(input.kind)) o.kind = input.kind;
  if (['none', 'few', 'all'].includes(input.movement)) o.movement = input.movement;
  if (['calm', 'quick'].includes(input.pace)) o.pace = input.pace; // only in videos made in a mode; otherwise the kind decides
  if (['quiet', 'normal', 'loud'].includes(input.musicLevel)) o.musicLevel = input.musicLevel;
  if (['piano', 'none'].includes(input.tune)) o.tune = input.tune;
  if (['draft', 'full', 'crisp', 'sharp', 'fine', 'finest'].includes(input.quality)) o.quality = input.quality; // CLIP_SIZES in comfy.js
  for (const key of ['firstPerson', 'sameLook', 'captions', 'effects', 'person', 'narrator', 'guided', 'redraw', 'approve', 'place']) {
    if (typeof input[key] === 'boolean') o[key] = input[key];
  }
  if (Number(input.pitch) >= 1 && Number(input.pitch) <= 2) o.pitch = Number(input.pitch);
  if (['best', 'balanced', 'fast'].includes(input.detail)) o.detail = input.detail;
  if (Object.hasOwn(WAYS, input.way)) o.way = input.way;
  if (input.seed !== undefined) o.seed = cleanSeed(input.seed);
  if (input.year !== undefined) o.year = cleanYear(input.year);
  if (input.people !== undefined) o.people = text(input.people, LIMITS.maxText);
  if (isShort(o)) o.firstPerson = false;
  // Nothing in it is painted, so it has no style of its own.
  if (isComposite(o)) Object.assign(o, { look: 'real', firstPerson: true });
  if (o.kind === 'nostalgia') Object.assign(o, { look: 'blend', firstPerson: true });
  else {
    if (!isScenes(o)) o.narrator = false;
    if (o.look === 'blend') o.look = DEFAULTS.look;
  }
  if (isScenes(o)) {
    o.firstPerson = true;
    if (isStage(o)) o.look = 'real';
    Object.assign(o, cleanWorld(input, current));
  }
  // The film town has its own people, so it only tells "In this town" stories.
  if (isFilm(o) && o.kind !== 'story') o.look = o.kind === 'memory' ? DEFAULTS.look : OTHER_3D;
  // A real person never appears as if filmed, whatever the page asks for.
  if (current.person) o.person = true;
  if (o.person && !isDrawn(o)) o.look = PERSON_LOOK;
  // What a mode says about the style and the camera, for the picture and clip models.
  for (const key of ['style', 'camera']) if (input[key] !== undefined) o[key] = text(input[key], 500);
  if (typeof input.voice === 'string' && !input.voice.startsWith('-')) o.voice = text(input.voice, 80);
  if (o.narrator) o.voice = ''; // one voice at a time
  return o;
}

// Quick videos follow the voice, with big words and hard cuts. Calm ones let a clip play to its end.
export const isQuick = (o) => (o.pace ? o.pace === 'quick' : isShort(o));

// ---------- Prompts ----------
function cleanSeed(value) {
  const seed = Number(value);
  return value !== null && value !== '' && Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31 ? seed : null;
}
export function cleanYear(value) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1900 && year <= 2030 ? year : null;
}
const TENS = ['thirties', 'forties', 'fifties', 'sixties', 'seventies', 'eighties', 'nineties'];
const DECADE = new RegExp(`(?<!\\b(?:my|his|her|their)\\s+(?:(?:early|mid|late)[ -])?)(?:\\b(early|mid|late)[ -])?(?<!\\w)['’]?((?:19|20)?\\d0['’]?s|${TENS.join('|')})\\b`, 'i');
// The year that a text is about: "1994", "the summer of '94", "the late 80s" or "the seventies". A decade counts as the year in its middle,
// or as one near its start or end when the text says so. "In her eighties" is an age.
export function yearIn(text) {
  const [, year, short] = /\b(19\d\d|20[0-3]\d)\b(?!(?<=0)['’]s\b)|(?<!\S)['’](\d\d)\b/.exec(text) ?? [];
  if (year || short) return cleanYear(year ?? (short > 30 ? 1900 : 2000) + Number(short));
  const [, when, decade] = DECADE.exec(text) ?? [];
  if (!decade) return null;
  const n = parseInt(decade, 10);
  const first = n >= 1900 ? n : n >= 30 ? 1900 + n : 1930 + 10 * TENS.indexOf(decade.toLowerCase());
  return n < 30 ? null : cleanYear(first + ({ early: 2, late: 8 }[when?.toLowerCase()] ?? 5));
}

// How many of the viewer's own hands a scene shows. "In his hand" and "my grandfather's hands" are somebody else's, and so are those in "Ben
// holds up one hand". The viewer's are "my hands", and hands in a sentence that has nobody else before them: "Two hands unwrap a chocolate bar."
const SOMEBODYS = /(?:\b(?:his|her|their|its)|(?<!viewer)['’]s) (?:\p{L}+ ){0,2}hands?\b|\bin hand\b|-hands?\b|\bhand(?:-| (?:side|mirror|towel|puppet|brush|cart|bell|saw|pump)\b)/giu;
const HANDS_OVER = /(?<!\b(?:my|the|own|left|right|other|one|two|both|small|open|bare) )\bhands? (?=(?:me|him|her|us|them|it|over|out|back|an?|the|my|his|their|your|our)\b)/gi;
const SOMEBODY = /\b(he|she|they|who|wife|husband|son|(grand)?parents?|mum|friends?|neighbou?rs?|strangers?|somebody|someone|everybody|everyone)\b/i;
const ONE_OF = /\bone of (my|the viewer['’]s)(?: \p{L}+)? hands\b/giu;
export function ownHands(visual, who = []) {
  const mine = [];
  for (const part of visual.replace(/\b(Mrs?|Ms|Dr)\./g, '$1').split(/(?<=[.!?;])\s+/)) {
    const text = part.replace(SOMEBODYS, ' ').replace(HANDS_OVER, ' ').replace(ONE_OF, '$1 hand').replace(/\bhuman (?=hand)/gi, '');
    for (const { 0: word, index } of text.matchAll(/\b(?:hand|fist)s?\b/gi)) {
      const before = text.slice(0, index);
      const [, own] = /\b(?:my|viewer['’]s) ((?:\p{L}+ |\p{L}+-\p{L}+ |, ){0,4})$/iu.exec(before) ?? [];
      const others = kindOf(before) || SOMEBODY.test(before) || who.some((n) => before.toLowerCase().includes(n.replace(/\./g, '').toLowerCase()));
      const me = /\bI\b((?!.*\bI\b).*)$/.exec(before);
      if (own !== undefined ? !kindOf(own) && !SOMEBODY.test(own) : me ? !/\b(who|he|she|they)\b/.test(me[1]) : !others) mine.push(`${/\b(left|right|other|second)(?: \p{L}+)? $/iu.exec(before)?.[1] ?? ''} ${word}${text.slice(index + word.length)}`.toLowerCase());
    }
  }
  if (!mine.length) return 0;
  const both = mine.some((m) => /^\S* (?:hand|fist)s\b/.test(m) || /^(other|second) /.test(m) || /\bin the other\b(?! \p{L})/u.test(m)) || (mine.some((m) => m.startsWith('left ')) && mine.some((m) => m.startsWith('right ')));
  return both ? 2 : 1;
}
const LEGS = /\b(shoes?|boots?|sneakers?|slippers?|sandals|feet|foot|legs?|trousers|socks?)\b/i;
const MY_LEGS = new RegExp(`\\bmy\\b[^.!?]*${LEGS.source}`, 'i');
// sleeve: what the viewer wears in this story, see sleeveOf in production/planner.js. Without a plan it is only some sleeve.
function pointOfView(options, visual, who, sleeve) {
  if (!options.firstPerson) return '';
  // Half-seen hands come out misshapen, so they are shown clearly or not named at all. After "the viewer's legs are never seen", two knees
  // stood in the picture.
  const count = ownHands(visual, who);
  // Told whose eyes these are, the picture model made the shoes of somebody else, under a blanket, the viewer's own, or added those as well.
  if (!count && who?.length === 0 && LEGS.test(visual) && !MY_LEGS.test(visual)) return '';
  if (count && sleeve) {
    const worn = sleeve === BARE ? (count === 1 ? 'a bare forearm' : 'bare forearms') : `${sleeve} at ${count === 1 ? 'the' : 'each'} wrist`;
    const [come, are] = count === 1 ? ['hand comes', 'a real, photographed hand'] : ['two hands come', 'real, photographed hands'];
    return `First-person view through the viewer's own eyes, at eye level. The viewer's own ${come} into the picture from below, in sharp focus${isDrawn(options) ? `, in the same ${isSolid(options) ? '' : 'drawn '}style as everything else, with ${worn}`
      : `: ${are} with smooth, natural skin, faint pores, small soft folds over the knuckles and short, clean nails, with ${worn}`}.`;
  }
  const [are, how] = count === 1 ? ['hand is', 'with a sleeve at the wrist'] : ['hands are', 'with five fingers each and sleeves at the wrists'];
  const hands = count && `The viewer's own ${are} in the lower middle of the picture, in sharp focus, ${isDrawn(options) ? `in the same ${isSolid(options) ? '' : 'drawn '}style as everything else` : `natural and complete, ${how}`}.`;
  return ["First-person view through the viewer's own eyes, at eye level.", hands].filter(Boolean).join(' ');
}

// Picture models draw today's version of an object unless told what it looked like then.
const THEN = [
  { word: /\b(tv|television|telly)\b/i, until: 1964, looks: 'The television is a small black-and-white set in a wooden cabinet.' },
  { word: /\b(tv|television|telly)\b/i, from: 1965, until: 2004, looks: 'The television is a heavy, bulky tube set with a deep plastic back, a thick frame and a small curved glass screen.' },
  { word: /\b(video ?games?|game console|console|controllers?|gamepads?)\b/i, from: 1983, until: 2004, looks: 'The game console is a plain plastic box with corded controllers. The television is switched on and glowing with a simple made-up game of blocky coloured shapes.' },
  { word: /\b(computer|pc|monitor)\b/i, from: 1983, until: 2003, looks: 'The computer is a beige desktop with a deep, bulky tube monitor.' },
  { word: /\b(phone|telephone)\b/i, until: 1999, looks: 'The telephone is a landline with a coiled cord.' },
];

export function period(year, visual) {
  if (!year) return '';
  const objects = THEN.filter((t) => t.word.test(visual) && year >= (t.from ?? 0) && year <= t.until).map((t) => t.looks);
  // "Everything in the room or street" put a boat into a street.
  return [`The year is ${year}. Everything there is ordinary, used and from that time.`, ...objects].join(' ');
}

// flat: somebody's own flat drawings that go along, [{ name, image, sort }], see aroundFlat in approval/words.js.
export function picturePrompt(scene, options, withReference, sheets, flat = []) {
  if (options.kind === 'nostalgia') {
    return heroPicturePrompt({ visual: scene.visual, hero: options.people, light: options.light, sheets, nameIn, noText: NO_TEXT });
  }
  const reference = typeof withReference === 'string' ? withReference : withReference && options.kind === 'star'
    ? 'Image 1 shows the main character. Keep them exactly as recognisable as in image 1: the same face, hair, colours, markings, clothes and proportions. Leave out the background of image 1. Create a completely new picture:'
    : withReference && options.kind === 'story'
    ? 'Use image 1 only as the reference for the art style, the town and anyone described again here. Leave out everyone else from image 1. Create a completely new picture with a new camera position:'
    : withReference ? 'Use image 1 only as the reference for the people, their clothing, the period and the colours. Create a completely new picture with a new camera position:'
    : '';
  // Anyone mentioned here turns up in the picture, so stories describe people only in their own shots.
  const only = isShort(options) ? 'Only the people and animals described here are in the picture, and people with different descriptions look clearly different from each other.' : '';
  // The word STAR itself would end up painted on things.
  const visual = options.kind === 'star' ? scene.visual.replace(/(\bthe )?\bSTAR\b/g, 'the character from image 1') : scene.visual;
  // With nobody else in it, the look is told without its figures, or clay figures would stand beside a drawing.
  const alone = flat.some((f) => f.sort === 'character') && !(scene.plan?.who ?? []).some((w) => !flat.some((f) => f.name === w));
  const style = aroundFlat(flat, options.look, lookWords(options.look, scene.plan ? `${reference} ${visual}` : '', { empty: scene.plan?.who.length === 0 || alone }));
  return [reference, pointOfView(options, visual, scene.plan?.who, scene.plan?.sleeve), visual, only, scene.plan?.today ? '' : period(options.year, scene.visual), options.people && `Always the same: ${options.people}`, style, options.style, NO_TEXT]
    .filter(Boolean).join(' ');
}

// The star of the user's picture, redrawn once in the chosen style. Every shot copies this one.
export const starPrompt = (options) => [
  options.person
    ? 'Turn the person in image 1 into an original made character. Keep what makes them easy to recognise: the same hairstyle and hair colour, the same skin colour, the same expression and the same clothes in the same colours. Add nothing to the face or head that image 1 does not show.'
    : 'Show the main subject of image 1 again, easy to recognise: the same colours, markings, shape, clothes and details.',
  'Only this one subject, the whole of it from top to bottom, in the middle, facing the viewer, on a plain light background.',
  LOOKS[options.look].prompt, NO_TEXT,
].join(' ');

// One mistake in a finished picture is put right, and everything else in it stays as it is. A new picture would bring new mistakes. order: how
// that one thing looks when it is right, see oneThing in writer.js. people: how many people the order is about, see sameAgain in assets.js. Then
// their faces and clothes are what changes.
export const touchPrompt = (order, people = 0, look = '') => [
  `Image 1 is a frame of a film. Keep the whole picture exactly as it is: the place, the size, the outline and the pose of everything in it, ${people ? '' : 'the faces, the clothes, '}the light and the colours.`,
  `Change only ${people > 1 ? `these ${people} things` : 'one thing'} in it: ${order.trim().replace(/[^.!?]$/, '$&.')}`, look, NO_TEXT,
].filter(Boolean).join(' ');

// What somebody drew over is covered with plain grey, see src/wipe.js. instead: what should be there now, in their words. where: where in the picture
// that is, when it is near an edge. All of it was tried with the real model: without it a cat that should sleep on a roof lay on the street, "in the
// place of the grey shape" gave a cat on a grey board, and "at the bottom" for something in the middle gave a grey street.
export const wipePrompt = (instead, where = '') => {
  const now = instead && `${instead.trim().replace(/[^.!?]$/, '$&.')} It has the same light and the same style as everything around it.`;
  return [
    `Image 1 is a frame of a film, and a plain grey shape ${where ? `${where} ` : ''}covers one part of it. Paint the same frame without the grey shape.`,
    now && !where ? `Where it was, this is seen now: ${now}`
      : 'Where it was, the picture simply goes on, with the same things, the same light and the same colours as all around it.',
    now && where && `And exactly there, ${where} of the picture, is now this: ${now}`,
    'Everything else stays exactly as it is in image 1: the place, the people, the faces, the clothes, every object, the light, the colours and the camera.', NO_TEXT,
  ].filter(Boolean).join(' ');
};

// Told only "bigger", FLUX changes almost nothing, so it is said how a larger thing looks. shown: what image 2 shows, if there is one.
const LARGER = /\b(bigger|larger|huge|giant|too small|life[- ]?sized?|full[- ]?sized?)\b|\bbig\b(?! (smile|grin|hug|wave|eyes))/i;
export const editPrompt = (instruction, shown) => [
  `Change image 1: ${instruction.trim().replace(/[^.!?]$/, '$&.')}`,
  LARGER.test(instruction) && 'What has to be larger is clearly larger than in image 1, at least twice as wide, closer to the camera, and it covers what is behind it.',
  shown && `Image 2 shows the ${shown}. Copy its shape, parts and colours from there.`,
  'The change is easy to see. Keep everything else in image 1 the same: people, faces, clothing, place, light and camera position.', NO_TEXT,
].filter(Boolean).join(' ');

export const clipPrompt = (scene, options, next) => (isScenes(options) ? sceneClipPrompt(scene, options) : options.kind === 'nostalgia' ? heroClipPrompt(scene, next) : [
  // A scene with nobody in it does not hear of faces and hands, because a video model shows what it reads.
  `Animate the starting image exactly as it appears. Everything keeps the same ${scene.plan?.who.length === 0 && !/\bhands?\b/i.test(scene.visual) ? '' : 'faces, hands, '}colours, shapes and size from the first frame to the last.`,
  'One continuous shot, no cuts, no scene change.',
  // "Clay" or "stop-motion" would make the video model skip pictures, as such films do. Told "lively", it jumped from pose to pose in a short
  // scene, and the face melted on the way.
  isDrawn(options) ? isSolid(options) ? 'Smooth 3D cartoon animation: every movement is fluid and continuous, with soft motion blur. Everything keeps the look and the materials of the starting image.' : 'Smooth cartoon animation in exactly the same drawn style: every movement is fluid and continuous.' : '',
  // A scene that was planned already says how the camera moves.
  options.firstPerson ? 'First-person view at eye level with a gentle natural breathing sway.' : options.camera || /\bthe camera\b/i.test(scene.motion) ? '' : 'Slow, steady camera.',
  options.camera && `Camera: ${options.camera}`,
  scene.motion || 'Very small natural movement. Quiet room sound.',
  isDrawn(options) ? 'Playful matching sounds, no speech, no music.' : 'Natural sound only, no speech, no music.',
].filter(Boolean).join(' '));

// Fingerprints of what a picture or clip was made from. A changed one needs making again.
export const fingerprint = (...parts) => crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 16);
export const pictureKey = (scene, o, star, uses = [], place = null) => fingerprint(
  scene.visual, o.people, o.look, o.firstPerson, o.sameLook, ...(star ? [star] : []),
  ...(o.year ? [o.year] : []), // pictures from before years existed stay valid
  ...(o.style ? [{ style: o.style }] : []),
  ...(o.firstPerson && scene.plan?.sleeve ? [{ sleeve: scene.plan.sleeve }] : []),
  ...(o.kind === 'nostalgia' ? [o.light, uses.map((u) => [u.name, u.description, u.person, !!u.drawn, u.size, u.pictures, ...(u.way ? [u.way] : [])]), ...(carriesCan(scene.visual) ? ['full-size can'] : []), ...(place ? [{ place }] : [])] : []),
);
// next: the picture that the clip ends on, in one long take.
export const clipKey = (scene, o, pictureFile, next) => fingerprint(pictureFile, ...(next ? [{ next }] : []), scene.motion, scene.durationSec, o.quality, o.firstPerson, ...(o.camera ? [o.camera] : []), ...(isScenes(o) ? [directKey(scene)] : []), ...(scene.guide ? [scene.guide] : []));

export const stageKey = (scene, o, cast, seconds) => fingerprint('stage 3', scene.stage, cast, o.look, seconds);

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
