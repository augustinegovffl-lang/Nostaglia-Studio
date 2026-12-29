// The production modes behind "New video". Each has its own settings, and nothing here is shared between two of them.
// Every video keeps its own copy of the settings it was made with, so changing a mode never changes an older video.
//
// A mode: what it is, which ways it can start, and the settings a new video begins with:
//   setup:   what the writer is told, in eight parts (characters, animation, places, camera, story, seconds, narration, and
//            the editing in options.pace)
//   options: the choices the picture, clip and sound steps already use, see DEFAULTS in storyboard.js
// "In this town" has its own director, cast and episode settings (src/town-*.js), so it has no setup.
import fs from 'node:fs';
import path from 'node:path';
import { scenesIn } from '../public/understand.js';
import { copyAssets } from './assets.js';
import { directionFor } from './production/direction.js';
import { sizeForNew } from './sizes.js';
import { isFilm, LOOKS } from './storyboard.js';
import { dataDir, newId, readJson, writeJson } from './storage.js';
import { NARRATOR } from './voice.js';
import { voiceFor } from './voices.js';

// Ways to start a video, by options.kind.
const IDEA = 'memory';
const PICTURE = 'star';
const CLIP = 'own';
const HERO = 'nostalgia';
const SCENES = 'scenes';
const REAL = ['real', 'film', 'camcorder', 'super8', 'disposable'];
const DRAWN = Object.keys(LOOKS).filter((id) => LOOKS[id].drawn && !LOOKS[id].stage);
const AI = Object.keys(LOOKS).filter((id) => !LOOKS[id].stage && id !== 'blend');
const FIRST = 'first'; // the voice that fits the mode, see voices.js

export const MODES = {
  town: {
    name: 'In This Town',
    line: 'A town with one strange rule',
    starts: ['story'],
    looks: Object.keys(LOOKS).filter((id) => id !== 'blend'),
  },
  // How these are written and made is in nostalgia.js and library.js. The settings only add to that.
  gaming: {
    name: 'Cinematic Gaming Nostalgia',
    line: 'A cartoon hero from a childhood game, in the real world',
    starts: [HERO],
    looks: ['blend'],
    what: 'videos in which somebody meets a cartoon hero from their childhood in the real world',
    ask: 'Who do you meet, and what do they need?',
    example: 'Bill from my old racing game runs out of gas on a hill, and I bring him the fuel can',
    options: { look: 'blend', light: 'red', firstPerson: true, movement: 'all', pace: 'calm', voice: '', captions: false },
    setup: { characters: '', animation: '', places: '', camera: '', story: '', narration: '', seconds: 30 },
  },
  pov: {
    name: 'First-Person POV',
    line: 'Something you remember, through your own eyes',
    starts: [IDEA],
    looks: AI,
    what: 'nostalgia videos',
    remembers: true,
    ask: 'What do you remember?',
    example: 'Building a blanket fort with my sister on a rainy Saturday, with flashlights and a stack of comics',
    options: { look: 'film', firstPerson: true, movement: 'all', pace: 'calm', voice: FIRST, captions: true },
    setup: {
      characters: '', animation: '', places: '', camera: 'Calm and close, at eye level.',
      story: 'A first line that makes people stop scrolling, a turn near the end, and a quiet last line.',
      narration: 'An adult remembering. Plain, specific and honest, never like an advert.',
      seconds: 30,
    },
  },
  cartoon: {
    name: 'Cartoon Shorts',
    line: 'Funny shorts in a drawn style',
    starts: [IDEA, PICTURE],
    looks: DRAWN,
    what: 'funny cartoon videos',
    ask: 'What happens?',
    example: 'A cartoon about a nervous penguin on his first day as a lifeguard, and nobody told him about the slide',
    options: { look: 'cartoon', firstPerson: false, movement: 'all', pace: 'quick', voice: FIRST, pitch: 1.4, captions: true },
    setup: {
      characters: 'One or two original characters with simple shapes that are easy to recognise.',
      animation: '', places: 'Bright, simple places with few things in the background.',
      camera: 'Close to the faces, at their eye level.',
      story: 'Something small goes wrong at once, and every try to fix it makes it bigger. The last line is a surprise that follows from the whole story.',
      narration: 'Quick and with a straight face, like a friend who still cannot believe that this happened.',
      seconds: 30,
    },
  },
  cinematic: {
    name: 'Cinematic Shorts',
    line: 'A small film that the camera watches',
    starts: [IDEA],
    looks: AI,
    what: 'cinematic films',
    ask: 'What is your film about?',
    example: 'A cinematic short about an old lighthouse keeper who turns on the light one last time, while a storm rolls in',
    options: { look: 'real', firstPerson: false, movement: 'all', pace: 'calm', voice: FIRST, captions: true },
    setup: {
      characters: '', animation: '',
      places: 'Real places with depth, weather and one clear source of light.',
      camera: 'Slow and steady, with one clear thing to look at.',
      story: 'One person wants one thing, something stands in the way, and the last picture shows what changed.',
      narration: 'Few words, calm and serious. The pictures tell most of the story.',
      seconds: 30,
    },
  },
  // Every scene starts from a picture and is directed, see direct.js.
  scenes: {
    name: 'Scene Editor',
    line: 'Your own characters and pictures, brought to life',
    starts: [SCENES],
    looks: AI,
    what: 'videos in which the viewer meets a character',
    ask: 'What happens between you and the character?',
    example: 'I find Moss waiting at the old bus stop. He slowly recognises me, and then he hugs me',
    options: { look: 'real', firstPerson: true, movement: 'all', pace: 'calm', voice: '', captions: false },
    setup: { characters: '', animation: '', places: '', camera: '', story: '', narration: '', seconds: 15 },
  },
  custom: {
    name: 'Custom Creation',
    line: 'Every choice is yours',
    starts: [IDEA, PICTURE, CLIP],
    looks: AI,
    what: 'videos',
    ask: 'What do you want to make?',
    example: 'Say what happens, who is in it and where it is',
    options: { look: 'real', firstPerson: false, movement: 'all', pace: 'calm', voice: '', captions: true },
    setup: { characters: '', animation: '', places: '', camera: '', story: '', narration: '', seconds: 30 },
  },
};

// Scenes of the person's own files are put together by hand, so they have no writer, no style and no settings to begin with. Their own pages
// open them, and they are not one of the kinds that the app can think up.
export const BY_HAND = { composite: { name: 'My own characters', line: 'Your files, placed, moved and lit by you', starts: ['composite'], looks: ['real'] } };

const TEXTS = ['characters', 'animation', 'places', 'camera', 'story', 'narration'];
export const CHOICES = ['look', 'firstPerson', 'movement', 'light', 'pace', 'voice', 'pitch', 'captions', 'narrator', 'effects', 'year', 'quality', 'sameLook', 'guided', 'redraw', 'approve', 'detail'];
const LENGTH = { least: 5, most: 90 };
const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function cleanSetup(input = {}, now = {}) {
  const setup = { ...now };
  for (const key of TEXTS) if (input?.[key] !== undefined || setup[key] === undefined) setup[key] = clean(input?.[key], 500);
  const seconds = Math.round(Number(input?.seconds));
  if (Number.isFinite(seconds) && input.seconds) setup.seconds = Math.min(LENGTH.most, Math.max(LENGTH.least, seconds));
  setup.seconds ??= 30;
  return setup;
}
const only = (options = {}) => Object.fromEntries(CHOICES.filter((k) => options?.[k] !== undefined).map((k) => [k, options[k]]));

// ---------- What the person saved: their own usual settings, presets, and categories ----------
const file = () => path.join(dataDir(), 'modes.json');
// Settings from before every mode had a voice of its own hold the only one there was. They get the one that fits, once: whoever chooses
// the old one after that keeps it.
const VOICES = 2;
const fitted = (settings) => (settings.options?.voice === NARRATOR ? { ...settings, options: { ...settings.options, voice: FIRST } } : settings);
function saved() {
  const all = { usual: {}, presets: [], ...readJson(file(), {}) };
  if (all.voices === VOICES) return all;
  return { ...all, voices: VOICES, usual: Object.fromEntries(Object.entries(all.usual).map(([id, s]) => [id, fitted(s)])), presets: all.presets.map(fitted) };
}
// The voice that fits stays that, also when another one is chosen for the mode later.
const asFitting = (options, base) => (options.voice === voiceFor(base) ? { ...options, voice: FIRST } : options);
const presetDir = (id) => path.join(dataDir(), 'presets', id);

const fail = (status, message) => Object.assign(new Error(message), { status });
const presetOf = (id) => saved().presets.find((p) => p.id === id);

// A category is a preset that is shown next to the six modes. Its rules come from the mode it was made in.
export function modeOf(id) {
  if (Object.hasOwn(MODES, id)) return { id, base: id, ...MODES[id] };
  if (Object.hasOwn(BY_HAND, id)) return { id, base: id, ...BY_HAND[id] };
  const own = presetOf(id);
  return own?.category ? { ...MODES[own.base], ...own, starts: [own.kind], own: true } : null;
}

const standard = (mode) => ({ setup: mode.setup, options: mode.options });
function startOf(mode) {
  if (mode.base === 'town') return mode.own ? { options: mode.options, episode: mode.episode } : { options: {} };
  if (mode.own) return standard(mode);
  const mine = saved().usual[mode.id];
  return mine ? { setup: cleanSetup(mine.setup, mode.setup), options: { ...mode.options, ...only(mine.options) } } : standard(mode);
}

export function listModes() {
  const { usual, presets } = saved();
  const modes = [...Object.keys(MODES), ...presets.filter((p) => p.category).map((p) => p.id)].map(modeOf);
  return {
    modes: modes.map((m) => ({
      id: m.id, base: m.base, name: m.name, line: m.line, starts: m.starts, looks: m.looks, ask: m.ask, example: m.example, own: !!m.own,
      settings: startOf(m), changed: !!usual[m.id], assets: (m.assets || []).map(({ name }) => name),
    })),
    presets: presets.filter((p) => !p.category).map(({ id, name, mode, base, kind, setup, options, episode, assets = [] }) => ({ id, name, mode, base, kind, settings: { setup, options, episode }, assets: assets.map((a) => a.name) })),
  };
}

// The settings every new video in a mode starts with, or null for the ones it came with.
export function saveUsual(id, settings) {
  const mode = Object.hasOwn(MODES, id) && id !== 'town' ? modeOf(id) : null;
  if (!mode) throw fail(404, 'This mode has no settings of its own here.');
  const all = saved();
  if (settings) all.usual[id] = { setup: cleanSetup(settings.setup, mode.setup), options: asFitting(only(settings.options), mode.base) };
  else delete all.usual[id];
  writeJson(file(), all);
  return listModes();
}

// Save settings under a name, with the characters and pictures of the video they come from.
export function savePreset({ name, category = false, mode: from, kind, setup, options, episode }, project) {
  const mode = modeOf(project ? project.mode || (project.options.kind === 'story' ? 'town' : 'custom') : from);
  if (!mode || Object.hasOwn(BY_HAND, mode.id)) throw fail(400, 'Choose a mode first.');
  const title = clean(name, 40);
  if (!title) throw fail(400, 'Give it a name first.');
  const all = saved();
  if (all.presets.some((p) => p.name.toLowerCase() === title.toLowerCase()) || Object.values(MODES).some((m) => m.name.toLowerCase() === title.toLowerCase())) throw fail(409, 'That name is already used. Choose another one.');
  const source = project || { options: { kind, ...options }, setup, episode };
  const id = `my-${newId().slice(0, 8)}`;
  const preset = {
    id, name: title, category: category === true, mode: mode.id, base: mode.base, line: mode.own ? mode.line : `Your own, from ${mode.name}`,
    kind: mode.starts.includes(source.options.kind) || project ? source.options.kind : mode.starts[0],
    options: { ...asFitting(only(source.options), mode.base), ...(mode.base === 'town' && { tune: source.options.tune, musicLevel: source.options.musicLevel }) },
    ...(mode.base === 'town' ? { episode: source.episode } : { setup: cleanSetup(source.setup, mode.setup) }),
  };
  if (project?.assets?.length) preset.assets = copyAssets(project.assets, path.join(dataDir(), 'projects', project.id, 'media'), presetDir(id));
  all.presets.push(preset);
  writeJson(file(), all);
  return { ...listModes(), saved: id };
}

export function deletePreset(id) {
  const all = saved();
  if (!all.presets.some((p) => p.id === id)) throw fail(404, 'That preset no longer exists.');
  writeJson(file(), { ...all, presets: all.presets.filter((p) => p.id !== id) });
  fs.rmSync(presetDir(id), { recursive: true, force: true });
  return listModes();
}

// ---------- A new video ----------
// What a new video starts with: its mode, then a preset, then what was changed in the form.
export function startIn({ mode: id, preset: presetId, setup, options = {} }) {
  const mode = Object.hasOwn(BY_HAND, id) ? null : modeOf(id);
  if (!mode) throw fail(400, 'Choose what kind of video you want first.');
  const preset = presetId ? presetOf(presetId) : null;
  if (presetId && !preset) throw fail(404, 'That preset no longer exists.');
  const from = preset || startOf(mode);
  const kind = mode.starts.includes(options.kind) ? options.kind : mode.starts[0];
  const chosen = { ...from.options, ...options, kind };
  // The clip size that somebody chose after measuring this Mac, see src/sizes.js.
  if (sizeForNew() && chosen.quality !== 'draft') chosen.quality = sizeForNew();
  const looks = looksFor(mode, kind);
  if (mode.base !== 'town' && !looks.includes(chosen.look)) chosen.look = looks[0];
  return {
    mode: mode.id,
    options: chosen,
    ...(mode.base !== 'town' && kind !== CLIP && { setup: { ...cleanSetup(setup, cleanSetup(from.setup, mode.setup)), base: mode.base } }),
    ...(from.episode && { episode: from.episode }),
    copy: [preset, mode.own && mode].filter((p) => p?.assets?.length).map((p) => ({ assets: p.assets, dir: presetDir(p.id) })),
  };
}
// The style and the camera of a mode also count for the picture and clip models, so they travel with the options.
export function withSetup(options, setup) {
  if (setup) Object.assign(options, { style: setup.animation, camera: setup.camera });
  return options;
}
// The older 3D worlds can show the star of a picture, but not a free idea.
export const looksFor = (mode, kind) => (kind === PICTURE ? [...mode.looks, ...Object.keys(LOOKS).filter((id) => LOOKS[id].stage && !LOOKS[id].film)] : mode.looks);

// How many shots fit, and how long each of them is.
export function planShots({ seconds }, { kind, pace }) {
  if (kind === PICTURE) return { count: Math.max(5, Math.min(40, Math.round(seconds / 1.5))), each: null };
  const count = scenesIn(seconds, pace);
  return { count, each: Math.max(1, Math.round((seconds / count) * 10) / 10) };
}

// ---------- What the writer is told ----------
const words = (seconds) => Math.max(3, Math.floor(seconds * 2.2));
// One whole sentence that a voice can say in the time of one scene. A quick video follows the voice, so there it may fill the scene.
const sentenceIn = (seconds, pace, talk) => (pace === 'quick' ? { least: Math.max(4, Math.round(seconds * 1.9)), most: Math.max(6, Math.round(seconds * 3)) } : { least: Math.max(4, Math.round(seconds * 1.2)), most: Math.max(6, Math.floor(seconds * (talk ?? 2.3))) });
// How this kind of video is directed, for a video with a story of its own. Null for all others: the town, a hero of gaming nostalgia, a
// picture that somebody turned into a video, the scene editor, and videos from before the modes. They are directed somewhere else.
export const directionOf = ({ options, setup }) => (options.kind === IDEA && setup && !LOOKS[options.look].stage ? directionFor({ base: setup.base, firstPerson: options.firstPerson, quick: options.pace === 'quick' }) : null);
// Which videos begin with a quick preview, to judge the story by. In the town it is a small version of the whole film. Every other video
// that is directed here shows its painted pictures, with the voice, the sounds and the words, before anything is filmed.
export const hasPreview = (project) => isFilm(project.options) || !!directionOf(project);
export const isSilent = (options) => !options.voice && !options.captions && !options.narrator;
export function writerBrief(setup, options, assets = []) {
  const { what, remembers = false } = MODES[setup.base] || MODES.custom;
  const { each } = planShots(setup, options);
  const direction = directionOf({ options, setup });
  const cast = assets.filter((a) => a.kind === 'character');
  const parts = [['The characters', 'characters'], ['The style', 'animation'], ['The places', 'places'], ['The camera', 'camera'], ['The story', 'story']].filter(([, key]) => setup[key]);
  const inWords = ([name, key]) => `- ${name}: ${setup[key]}`;
  const names = cast.length ? [`- Use these characters, and write their names exactly like this every time they are seen: ${cast.map((a) => (a.description ? `${a.name} (${a.description})` : a.name)).join('; ')}.`] : [];
  const wishes = [...parts.map(inWords), ...(options.narrator && setup.narration ? [`- How the narrator sounds: ${setup.narration}`] : []), ...names];
  // Of these, what somebody wrote themselves about what happens. The rest every video of this kind has in common.
  const own = [...parts.filter(([, key]) => ['characters', 'places', 'story'].includes(key) && setup[key] !== MODES[setup.base]?.setup[key]).map(inWords), ...names];
  return { mode: setup.base, what, remembers, seconds: each || 5, words: options.narrator ? 7 : words(each || 5), silent: isSilent(options), voice: setup.narration, wishes, own, direction, ...sentenceIn(each || 5, options.pace, direction?.talk), cast: cast.map((a) => ({ name: a.name, looks: a.description })) };
}
