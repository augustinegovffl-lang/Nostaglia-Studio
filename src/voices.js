// Which voice speaks in which kind of video. Every kind has one of its own that fits it, so nobody has to choose and everybody can. They
// come from ElevenLabs. The free voices of this Mac only step in when ElevenLabs can't be asked, and then the video says so.
//
// options.voice of a video: '' for none, 'eleven:<id>' for one from ElevenLabs, or the name of a voice on this Mac. 'first' in the
// settings of a mode means: the one that fits.
import fs from 'node:fs';
import path from 'node:path';
import { delivery } from './delivery.js';
import { canPerform, changeKey, elevenStatus, ownVoices, perform, sampleOf, seanHere } from './elevenlabs.js';
import { dataDir, readJson, writeJson } from './storage.js';
import { fingerprint } from './storyboard.js';
import { heightOf, listVoices, NARRATOR, speakLines } from './voice.js';

// The voices that ElevenLabs promises to keep, with its own words for them. Its older ones (Will, Jessica, Brian and so on) stop on
// 31 December 2026: https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices, read on 28 December 2026.
const LASTING = {
  Warren: ['7QN34D2r3hCNwbOYIeK0', 'effortless and cool'],
  Lawrence: ['ktkP7Nsj67dw2zcplQYt', 'bright and informative'],
  Callum: ['fs2OqxduwXgp9foh2xjK', 'a husky trickster'],
  Jade: ['g7LVvkPWALzPxOQbF6OE', 'upbeat and natural'],
  Elowen: ['dvbL7qkNGZY1IqPGZAjM', 'an upbeat, modern narrator'],
  Baxter: ['jSuBIjxMKhqIfb0wCK1F', 'a dry, calm Australian'],
  Sawyer: ['8dEUmyPMdDdK91vboYih', 'a midnight storyteller'],
  Florence: ['22N9cF8z0o7y23njdyaY', 'an atmospheric storyteller'],
  Eldrin: ['6WwXjDDEMyNmFG95zycZ', 'a crisp British baritone'],
  Caleb: ['AaOhDHYJ1XLZk74lXhdE', 'a trusted guide'],
  Maisie: ['QtY3JBOUKEB5xzrRfOKc', 'a friendly, casual neighbour'],
  Eddie: ['l7kNoIfnJKPg7779LI2t', 'natural and helpful'],
  Darian: ['gOupLcAkjEnguROwi4oS', 'a warm, grounded storyteller'],
  Talia: ['OZ0L6eISlOejga3XjDFt', 'a warm, soft guide'],
  Wyatt: ['FrS6cKLB1wg4WYgPa9GW', 'a seasoned mentor'],
};
const SEAN = 'Sean';
// The first one speaks until somebody chooses another. All are chosen from their descriptions, only Sean by ear.
// lively: how freely the voice acts. pace: words a second below which a take is played a little faster.
export const VOICED = {
  town: { name: 'In This Town', fits: ['Warren', 'Callum', 'Lawrence'], lively: 0.65, pace: 3.1, line: 'In this town, the moon has a landlord, and tonight he wants the rent.' },
  cartoon: { name: 'Cartoon Shorts', fits: ['Jade', 'Callum', 'Baxter'], lively: 0.65, pace: 2.9, line: 'Nobody had told Otto that the race ended four hours ago.' },
  cinematic: { name: 'Cinematic Shorts', fits: ['Sawyer', 'Florence', 'Eldrin'], lively: 0.55, line: 'Ada turned the last radio on, and somebody said her name.' },
  pov: { name: 'First-Person POV', fits: ['Caleb', 'Maisie', 'Eddie'], lively: 0.55, line: 'We built that den in one afternoon, and we thought it would stand forever.' },
  gaming: { name: 'Cinematic Gaming Nostalgia', fits: [SEAN, 'Darian', 'Caleb'], lively: 0.5, line: "Hey, buddy. You don't remember me, do you?" },
  custom: { name: 'Scene Editor and Custom Creation', fits: ['Darian', 'Talia', 'Wyatt'], lively: 0.55, line: 'It was the last house on the street, and somebody had left the light on.' },
};

const file = () => path.join(dataDir(), 'voices.json');
const saved = () => ({ chosen: {}, own: [], ...readJson(file(), {}) });
const fail = (status, message) => Object.assign(new Error(message), { status });

// ---------- One voice ----------
const MARK = 'eleven:';
export const isEleven = (voice) => typeof voice === 'string' && voice.startsWith(MARK);
export const elevenId = (voice) => voice.slice(MARK.length);
const known = () => [
  ...Object.entries(LASTING).map(([name, [id, like]]) => ({ id, name, like })),
  ...[seanHere()].filter(Boolean).map((v) => ({ ...v, name: SEAN, like: 'a young man close to tears' })),
  ...saved().own,
];
const byId = (id) => known().find((v) => v.id === id) ?? Object.values(saved().chosen).find((v) => v.id === id) ?? { id, name: 'A voice from ElevenLabs' };
// { id, name } for ElevenLabs, from options.voice.
export const elevenVoice = (voice) => { const { id, name } = byId(elevenId(voice)); return { id, name }; };
export const nameOf = (voice) => (isEleven(voice) ? byId(elevenId(voice)).name : voice);

// ---------- The voice of a kind of video ----------
export const kindOf = ({ options, setup, direction }) => {
  // direction: a meeting of somebody's own characters, see composite/meeting.js. It is the same kind of video, only its pictures are their own files.
  if (options.kind === 'nostalgia' || direction) return 'gaming';
  if (['story', 'star', 'own'].includes(options.kind) && !setup) return 'town';
  return Object.hasOwn(VOICED, setup?.base) ? setup.base : 'custom';
};
const fitting = (kind) => VOICED[kind].fits.map((name) => (name === SEAN ? seanHere() && { ...seanHere(), name: SEAN } : { id: LASTING[name][0], name })).filter(Boolean);
export const voiceOf = (kind) => saved().chosen[kind] ?? fitting(kind)[0];
export const isChosen = (kind) => Object.hasOwn(saved().chosen, kind); // by somebody, instead of the one that the app suggests
export const voiceFor = (kind) => MARK + voiceOf(Object.hasOwn(VOICED, kind) ? kind : 'custom').id;
// The gaming narrator, see narration.js.
export const narratorVoice = () => voiceOf('gaming');

// The voice that speaks in a video right now: the chosen one, or a free one that stepped in. project.spare: { voice, why }.
export const voiceNow = ({ options, spare }) => (isEleven(options.voice) && spare ? spare.voice : options.voice);
// The free one that steps in. The town keeps the voice that was chosen for it by ear, and the others get the best ones, see voice.js.
const STEPS_IN = { town: NARRATOR, cartoon: 'Bella (free)', cinematic: 'Heart (free)', pov: 'Michael (free)', gaming: 'Michael (free)', custom: 'Heart (free)' };
export async function spareVoice(kind, here) {
  const names = (here ?? await listVoices()).map((v) => v.name);
  return [saved().free?.[kind], STEPS_IN[kind], names[0]].find((name) => names.includes(name)) ?? '';
}
export const whyNot = (status = elevenStatus()) => (status.onlyHere ? '"Only on this Mac" is switched on' : 'ElevenLabs is not connected yet');

// ---------- For the page ----------
const asChoice = ({ id, name, like }) => ({ name: MARK + id, label: like ? `${name}, ${like}` : name, from: 'ElevenLabs' });
// Everything that can be chosen, and the one that fits each mode.
export async function voiceChoices() {
  const seen = new Set();
  const here = (await listVoices()).map((v) => ({ ...v, label: free(v), from: 'Free, on this Mac' }));
  return {
    voices: [...known().filter((v) => !seen.has(v.id) && seen.add(v.id)).map(asChoice), ...here],
    fitting: Object.fromEntries([...Object.keys(VOICED), 'scenes'].map((kind) => [kind, voiceFor(kind)])),
  };
}
const free = ({ name, label }) => (name === NARRATOR ? 'Town narrator, the older free voice' : label);
export async function voiceStatus() {
  const { chosen } = saved();
  const here = await listVoices();
  const spare = await Promise.all(Object.keys(VOICED).map((kind) => spareVoice(kind, here)));
  return {
    ...elevenStatus(),
    sean: !!seanHere(),
    kinds: Object.entries(VOICED).map(([id, { name, line }], n) => {
      const now = voiceOf(id);
      const others = [...fitting(id), ...saved().own, ...(chosen[id] ? [chosen[id]] : [])];
      return { id, name, line, now: now.id, choices: others.filter((v, i) => others.findIndex((o) => o.id === v.id) === i).map((v) => ({ id: v.id, name: v.name, like: byId(v.id).like ?? '' })), free: spare[n], frees: here.map((v) => ({ id: v.name, name: free(v) })) };
    }),
  };
}
export async function changeVoices({ key, kind, voice, refresh }) {
  if (key !== undefined) await changeKey({ key });
  if (kind !== undefined) {
    if (!Object.hasOwn(VOICED, kind)) throw fail(404, 'There is no such kind of video.');
    const { choices, frees } = (await voiceStatus()).kinds.find((k) => k.id === kind);
    const now = choices.find((v) => v.id === voice);
    if (now) writeJson(file(), { ...saved(), chosen: { ...saved().chosen, [kind]: { id: now.id, name: now.name } } });
    else if (frees.some((v) => v.id === voice)) writeJson(file(), { ...saved(), free: { ...saved().free, [kind]: voice } });
    else throw fail(404, 'That voice is not in the list any more.');
  }
  // What somebody added to their own voices on the ElevenLabs website can be chosen here too.
  if ((key || refresh) && canPerform()) {
    const own = await ownVoices().catch(() => null);
    const old = new Set([...Object.values(LASTING).map(([id]) => id), seanHere()?.id]);
    if (own) writeJson(file(), { ...saved(), own: own.filter((v) => !old.has(v.id)).slice(0, 40).map(({ id, name }) => ({ id, name: String(name).slice(0, 60) })) });
  }
  return voiceStatus();
}

// ---------- Listening before choosing ----------
const LONGEST = 160; // letters
export const heard = (name) => path.join(dataDir(), 'voices', path.basename(name));
// The free sample of a voice, or the voice saying a line, which uses a few credits. The same line is never paid for twice.
// kind: the kind of video, for a free voice, which sounds there as it does here.
export async function listenTo({ id, line = '', lively = 0.6, kind }) {
  const text = String(line).replace(/\s+/g, ' ').trim().slice(0, LONGEST);
  if ((await listVoices()).some((v) => v.name === id)) return listenHere(id, text, kind);
  const voice = byId(id);
  const target = heard(`${fingerprint('heard 1', id, text)}.mp3`);
  if (!text) await sampleOf(voice, target);
  else if (!fs.existsSync(target)) await perform(text, target, () => {}, voice, { lively });
  return path.basename(target);
}
async function listenHere(id, text, kind) {
  const quick = ['town', 'cartoon'].includes(kind);
  const pitch = heightOf(id, quick ? 1.4 : 1); // as high as these videos are at first
  const target = heard(`${fingerprint('here 1', id, text, pitch, quick)}.mp3`);
  if (!fs.existsSync(target)) {
    const workDir = `${target}-work`;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const pieces = kind === 'town' ? delivery({ text }, { at: 0, count: 12, magic: null, pitch }) : [{ text, pitch, speed: 1, gain: 0, pause: 0, swing: 0, lift: 0 }];
    await speakLines([{ pieces, target }], { voice: id, pitch, story: quick, workDir });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
  return path.basename(target);
}
