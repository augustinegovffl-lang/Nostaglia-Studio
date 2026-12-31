// Whether a voice said what was written, and nothing twice. A voice that acts sometimes says the last word once more after a pause:
// "Wait... Otto? ... Otto?" was heard in a finished film, and nothing had compared what was said with what was written.
// So the moments at which somebody speaks are laid beside the written words, and what belongs to no word is cut out. No take is paid for again.
import { wordsOf } from '../public/film/timing.js';
import { RATE } from './mix.js';
import { spokenOnly } from './narration.js';

const STEP = 0.01; // seconds between two looks at the loudness
const BELOW = 24; // so much quieter than the voice itself, in dB, is a pause or a breath
const APART = 0.2; // a shorter silence can lie inside a word
const LEAST = 0.09; // a shorter sound is a click
const db = (v) => 20 * Math.log10(Math.max(v, 1e-6));
const round = (n) => Math.round(n * 1000) / 1000;

// When somebody speaks up: [{ from, to }] in seconds.
export function burstsIn(sound, rate = RATE) {
  const size = Math.round(rate * STEP);
  const loud = [];
  for (let i = 0; i + size <= sound.length; i += size) {
    let sum = 0;
    for (let k = i; k < i + size; k += 1) sum += sound[k] * sound[k];
    loud.push(Math.sqrt(sum / size));
  }
  if (!loud.length) return [];
  const calm = loud.map((_, i) => { const near = loud.slice(Math.max(0, i - 1), i + 2); return near.reduce((n, v) => n + v, 0) / near.length; });
  const top = db([...calm].sort((a, b) => b - a)[Math.floor(calm.length * 0.03)]);
  if (top < -50) return [];
  const found = [];
  calm.forEach((v, i) => {
    if (db(v) < top - BELOW) return;
    const last = found.at(-1);
    if (last && (i - last.to) * STEP < APART) last.to = i + 1;
    else found.push({ from: i, to: i + 1 });
  });
  return found.filter((b) => (b.to - b.from) * STEP >= LEAST).map((b) => ({ from: round(b.from * STEP), to: round(b.to * STEP) }));
}

const SOUNDS = /\[[^\]]*\b(?:laugh|chuckl|giggl|sigh|gasp|cough|sniff|sob|cr(?:y|ies)|breath|hum|whistl|groan|clear)/i; // directions that are heard themselves
const plain = (w) => String(w).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

// What is heard but written nowhere, as a part of burstsIn. text: what was asked for, with its directions. letters: the words with the
// times that the voice itself gives. listened: the words that somebody heard who listened to the take. Both can be missing.
export function tooMuch(sound, { text, letters = [], listened = [], rate = RATE }) {
  const written = wordsOf(spokenOnly(text)).map(plain);
  const bursts = burstsIn(sound, rate);
  if (bursts.length < 2 || !written.length || SOUNDS.test(text)) return [];
  const inside = (b, w) => Math.min(b.to, w.end) - Math.max(b.from, w.start) > 0.25 * Math.min(b.to - b.from, w.end - w.start);
  // Somebody listened, and the end was said twice.
  const more = listened.length - written.length;
  if (more > 0) {
    const said = listened.map((w) => plain(w.text));
    const again = said.slice(-more).join(' ');
    if (again === said.slice(-2 * more, -more).join(' ') && again === written.slice(-more).join(' ')) return bursts.filter((b) => listened.slice(-more).some((w) => inside(b, w)) && !listened.slice(0, -more).some((w) => inside(b, w)));
  }
  if (listened.length && more <= 0) return [];
  // More moments than words: every word has the first moment that fits, and what is left was written nowhere.
  if (bursts.length <= written.length) return [];
  const free = new Set(letters);
  const extra = letters.length ? bursts.filter((b) => { const mine = [...free].filter((w) => inside(b, w)); mine.forEach((w) => free.delete(w)); return !mine.length; }) : bursts.slice(written.length);
  return extra.length && extra.length < bursts.length ? extra : [];
}

// The take without them. At the end the voice runs out softly; in the middle the pause before stays as long as it was.
export function without(sound, extra, rate = RATE) {
  if (!extra.length) return sound;
  const all = burstsIn(sound, rate);
  const gone = (b) => extra.some((e) => e.from === b.from && e.to === b.to);
  const kept = all.filter((b) => !gone(b));
  if (!kept.length) return sound;
  const parts = [];
  let at = 0;
  for (const e of extra) {
    const next = kept.find((b) => b.from > e.to);
    if (!next) break;
    const before = [...kept].reverse().find((b) => b.to <= e.from);
    const [from, to] = [Math.max(at, Math.round(((before ? before.to : 0) + (before ? 0.12 : 0)) * rate)), Math.round(Math.max(0, next.from - Math.max(0.12, (before ? e.from - before.to : 0.12) - 0.12)) * rate)];
    if (to <= from) continue;
    parts.push(soft(sound.slice(at, from), rate, at > 0, true));
    at = to;
  }
  const last = kept.at(-1);
  const end = extra.some((e) => e.from > last.to) ? Math.min(sound.length, Math.round((last.to + 0.3) * rate)) : sound.length;
  parts.push(soft(sound.slice(at, Math.max(at, end)), rate, at > 0, end < sound.length));
  const whole = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((n, p) => { whole.set(p, n); return n + p.length; }, 0);
  return whole;
}
function soft(part, rate, begins, ends) {
  const p = Float32Array.from(part);
  const [a, b] = [Math.min(p.length, Math.round(0.02 * rate)), Math.min(p.length, Math.round(0.12 * rate))];
  if (begins) for (let i = 0; i < a; i += 1) p[i] *= i / a;
  if (ends) for (let i = 0; i < b; i += 1) p[p.length - 1 - i] *= i / b;
  return p;
}
