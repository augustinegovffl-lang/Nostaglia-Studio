// The movements that come with the app. Each says where the viewer's eyes are at every moment and what the viewer's own hand does, so the
// video model can be shown the movement instead of only being told about it. All of them were made for this app: the eyes from how people
// walk and look, the hands from the app's own 3D hand (public/motion/). Only the last one was measured: it is the way of the camera in the
// first reference video, as numbers. Nothing of what that video shows is in here.
//
//   eyes(p, t, seconds)   p from 0 to 1 through the clip, t in seconds: [forward, yaw, pitch, up, roll], see scripts/guide_film.py
//   hand     { sheet, from, to }: which hand, and in which part of the clip it is there. meets: when it touches something
//   direct   the choices of the scene editor that mean the same, see public/scene-words.js
//   says     the same movement in words, for the video model
//   can      what a guide holds here at all: 'camera', 'steps', 'hand'. Everything else of it stays words
import fs from 'node:fs';
import { cleanDirect } from '../public/scene-words.js';

const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const part = (p, a, b) => ease((p - a) / (b - a));
const wave = (t, perSecond, shift = 0) => Math.sin((t * perSecond + shift) * Math.PI * 2);
const PACE = 1.8; // steps a second when nobody hurries

// Somebody who stands still still breathes and never holds the head quite still.
const alive = (t) => [0, 0.35 * wave(t, 0.23) + 0.15 * wave(t, 0.61, 0.3), 0.25 * wave(t, 0.31, 0.2), 0.004 * wave(t, 0.27), 0.15 * wave(t, 0.19, 0.4)];
// The head goes up and down with every step, and to the side with every second one. much: 1 while walking, 0 while standing.
const steps = (t, much, pace = PACE) => [0, 0.45 * wave(t, pace / 2) * much, 0.35 * wave(t, pace, 0.2) * much, 0.022 * wave(t, pace) * much, 0.5 * wave(t, pace / 2, 0.15) * much];
const sum = (...all) => all.reduce((a, b) => a.map((v, i) => v + b[i]));
// Walking: slowly off, evenly on, slowly to a stop. Gives how far, 0 to 1, and how much somebody walks right now.
function walked(p, stop = 0.85) {
  const [a, b] = [0.12, 0.2];
  const q = clamp(p / stop);
  const top = 1 / (1 - a / 2 - b / 2);
  const far = q < a ? (top * q * q) / (2 * a) : q < 1 - b ? top * (q - a / 2) : 1 - (top * (1 - q) ** 2) / (2 * b);
  return [far, q < a ? q / a : q > 1 - b ? (1 - q) / b : 1];
}

export const LIBRARY = {
  walk: {
    name: 'First-person walking', can: ['camera', 'steps', 'hand'], hand: { sheet: 'swing', from: 0, to: 1, steps: true }, steps: PACE,
    direct: { camera: 'walk' }, says: 'The camera is the eyes of somebody who walks forward at an easy pace, with a light bob on every step, and the hands swing in and out of view at the bottom.',
    eyes: (p, t) => { const [far, much] = walked(p, 1.02); return sum([0.42 * far, 0, 0, 0, 0], steps(t, Math.max(0.6, much)), alive(t)); },
  },
  door: {
    name: 'Opening a car door', can: ['camera', 'hand'], hand: { sheet: 'door', from: 0.12, to: 1, meets: 0.5 },
    direct: { camera: 'stand', hands: 'reach' }, says: 'The right hand of the viewer reaches forward, closes around the door handle and pulls the door open towards the viewer.',
    eyes: (p, t) => sum([0.06 * part(p, 0, 0.4) - 0.09 * part(p, 0.62, 1), 5 * part(p, 0.6, 1), 7 * part(p, 0.05, 0.35) - 5 * part(p, 0.7, 1), 0, 0], alive(t)),
  },
  look: {
    name: 'Looking left and right', can: ['camera'],
    direct: { camera: 'look' }, says: 'The camera is the eyes of somebody who turns the head slowly to the left, rests, turns to the right, rests, and looks ahead again.',
    eyes: (p, t) => sum([0, -13 * part(p, 0.06, 0.28) + 26 * part(p, 0.4, 0.68) - 13 * part(p, 0.8, 1), 0.8 * wave(p, 1), 0, 0], alive(t)),
  },
  reach: {
    name: 'Reaching for an object', can: ['camera', 'hand'], hand: { sheet: 'reach', from: 0.1, to: 1, meets: 0.72 },
    direct: { camera: 'stand', hands: 'reach' }, says: 'The right hand of the viewer reaches slowly forward with open fingers and closes around the object.',
    eyes: (p, t) => sum([0.1 * part(p, 0.2, 0.75), 0, 4 * part(p, 0.05, 0.4), -0.05 * part(p, 0.2, 0.75), 0], alive(t)),
  },
  pick: {
    name: 'Picking up an object', can: ['camera', 'hand'], hand: { sheet: 'pick', from: 0.15, to: 1, meets: 0.57 },
    direct: { camera: 'stand', hands: 'reach' }, says: 'The viewer looks down, the right hand closes around the object, lifts it and holds it in front of the eyes.',
    eyes: (p, t) => sum([0, 0, 13 * part(p, 0, 0.35) - 11 * part(p, 0.62, 1), -0.28 * part(p, 0.05, 0.45) + 0.26 * part(p, 0.62, 1), 0], alive(t)),
  },
  give: {
    name: 'Handing someone an object', can: ['camera', 'hand'], hand: { sheet: 'give', from: 0.08, to: 1, meets: 0.62 },
    direct: { camera: 'stand', hands: 'offer', eyes: 'meets' }, says: 'The hand of the viewer holds the object out, waits until it is taken, opens, and sinks out of view.',
    eyes: (p, t) => sum([0.07 * part(p, 0.05, 0.4), 0, 4 * part(p, 0.05, 0.35) - 4 * part(p, 0.7, 0.95), 0, 0], alive(t)),
  },
  wave: {
    name: 'Waving goodbye', can: ['camera', 'hand'], hand: { sheet: 'wave', from: 0.1, to: 0.95 },
    direct: { camera: 'back', hands: 'wave', body: 'wave' }, says: 'The hand of the viewer rises into view, waves slowly, and sinks again, while the viewer takes a small step back.',
    eyes: (p, t) => sum([-0.08 * part(p, 0.55, 1), 0, 0, 0, 0], steps(t, 0.4 * part(p, 0.55, 0.7) * (1 - part(p, 0.9, 1))), alive(t)),
  },
  approach: {
    name: 'Approaching a character', can: ['camera', 'steps'], steps: PACE,
    direct: { camera: 'walk', eyes: 'me', then: 'recognises' }, says: 'The camera is the eyes of somebody who walks up to the character, gets slower over the last two steps, stops, and stands still.',
    eyes: (p, t) => { const [far, much] = walked(p, 0.72); return sum([0.55 * far, 0, 0, 0, 0], steps(t, much), alive(t)); },
  },
  kneel: {
    name: 'Kneeling down', can: ['camera'],
    direct: { camera: 'kneel' }, says: 'The camera is the eyes of somebody who kneels down: it sinks slowly, tips forward a little on the way, and comes to rest low.',
    eyes: (p, t) => sum([0.12 * part(p, 0.1, 0.7), 0, 6 * part(p, 0.05, 0.4) - 9 * part(p, 0.45, 0.85), -0.62 * part(p, 0.12, 0.75) + 0.02 * part(p, 0.75, 0.9), 1.6 * part(p, 0.15, 0.4) - 1.6 * part(p, 0.5, 0.8)], alive(t)),
  },
  react: {
    name: 'Emotional character reactions', can: ['camera'],
    direct: { camera: 'stand', eyes: 'meets', face: 'sad', then: 'tears', body: 'heart', strength: 'small' }, says: 'The viewer stands quite still and only breathes, while the feeling grows slowly in the face of the character.',
    eyes: (p, t) => sum([0.05 * part(p, 0.35, 1), 0, 0, 0, 0], alive(t)),
  },
};
const measured = JSON.parse(fs.readFileSync(new URL('./motion-data/step-down.json', import.meta.url), 'utf8'));
LIBRARY['step-down'] = {
  name: 'Step down, stop, look up (from your first video)', can: ['camera'], measured: true, path: measured.eyes, view: measured.view, sure: measured.sure, seconds: 8,
  direct: { camera: 'walk', hands: 'wave' }, says: 'The camera is the eyes of somebody who first stands still, then walks a few steps to the left and looks down at the own feet while stepping down, stands still and looks down for a moment, then lifts the head, swings it to the right, and comes to rest.',
  eyes: (p, t) => { const all = measured.eyes; const e = all[Math.min(all.length - 1, Math.round(t * 24))]; return [(e[2] - all[0][2]) / 3, e[3] - all[0][3], all[0][4] - e[4], e[1], e[5]]; },
};
for (const [id, m] of Object.entries(LIBRARY)) {
  Object.assign(m, { id, from: 'library' });
  const known = cleanDirect(m.direct);
  for (const [key, value] of Object.entries(m.direct)) if (known[key] !== value) throw new Error(`${id}: there is no ${key} "${value}"`);
}
