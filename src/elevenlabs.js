// The emotional narrator, an ElevenLabs voice. It uses credits of somebody's own plan, so it only works after they add their own key
// in the app. It stops before the plan's credits run out, so it can't cost anything on top of the plan, and it has a limit a month.
//
// The key is kept in <data>/elevenlabs.json, which only this user can read. It is never sent to the page, logged or put in an error.
// What is sent to ElevenLabs is only the text of the narrator's lines.
import fs from 'node:fs';
import path from 'node:path';
import { mayGoOnline, onlyHere } from './alone.js';
import { dataDir, readJson, writeJson } from './storage.js';

export const MODEL = 'eleven_v4';
const VOICE = 'Sean'; // "Sean - Expressive and Conversational"
const SETTINGS = { stability: 0.5, similarity_boost: 0.75 };
const LIMIT = 30000; // letters a month through this app, about 50 videos
const SPARE = 2; // a letter can cost more than one credit, so there has to be room for twice as many

const keyFile = () => path.join(dataDir(), 'elevenlabs.json');
const usedFile = () => path.join(dataDir(), 'elevenlabs-used.json');
const saved = () => ({ key: '', voiceId: '', voiceName: '', ...readJson(keyFile(), {}) });
const month = (date) => `${date.getFullYear()}-${date.getMonth()}`;
const used = () => readJson(usedFile(), []);
const usedThisMonth = () => used().filter((u) => month(new Date(u.at)) === month(new Date())).reduce((n, u) => n + u.letters, 0);
const problem = (message, status = 400) => Object.assign(new Error(message), { status });

// What the page may know. Never the key itself.
export const narratorStatus = () => {
  const { key, voiceName } = saved();
  return { ready: !!key, voice: voiceName, letters: usedThisMonth(), limit: LIMIT, onlyHere: onlyHere() };
};
export const canPerform = () => !!saved().key && !onlyHere();
export const narratorVoice = () => saved().voiceId;

// In plain words, and without anything from the request.
async function call(key, method, url, body, signal) {
  mayGoOnline();
  let res;
  try {
    res = await fetch(`${process.env.NOSTALGIA_ELEVENLABS_URL || 'https://api.elevenlabs.io'}${url}`, {
      method, headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.any([AbortSignal.timeout(180000), ...(signal ? [signal] : [])]),
    });
  } catch {
    throw problem('ElevenLabs could not be reached. Check the internet connection');
  }
  if (res.ok) return res.json();
  const { detail } = await res.json().catch(() => ({}));
  const what = `${detail?.status || ''} ${detail?.code || ''}`;
  if (/quota/i.test(what)) throw problem('your ElevenLabs plan has no credits left');
  if (/missing_permissions/i.test(what)) throw problem('this key may not do everything the narrator needs. Give it access to Text to Speech, and to read Voices and User');
  if (res.status === 401 || res.status === 403) throw problem('ElevenLabs did not accept the key');
  if (res.status === 429) throw problem('ElevenLabs is busy. Try again in a minute');
  throw problem(`ElevenLabs had a problem (${res.status})`);
}

const creditsLeft = async (key, signal) => {
  const { character_count: gone, character_limit: all } = await call(key, 'GET', '/v1/user/subscription', undefined, signal);
  if (!Number.isFinite(gone) || !Number.isFinite(all)) throw problem('ElevenLabs did not say how many credits are left');
  return all - gone;
};

// Add or remove the key. A new key is tried first, which uses no credits.
export async function changeNarrator({ key }) {
  const next = { key: String(key ?? '').trim(), voiceId: '', voiceName: '' };
  if (next.key) {
    if (!/^[\w-]{20,200}$/.test(next.key)) throw problem('That does not look like an ElevenLabs key. It usually starts with sk_.');
    try {
      await creditsLeft(next.key);
      const { voices = [] } = await call(next.key, 'GET', `/v2/voices?page_size=100&search=${VOICE}`);
      const seans = voices.filter((v) => new RegExp(`^${VOICE}\\b`, 'i').test(v.name));
      const voice = seans.find((v) => /expressive/i.test(v.name)) || seans[0];
      if (!voice) throw problem(`${VOICE} is not in your own voices yet. On the ElevenLabs website, open Voices, find "${VOICE} - Expressive and Conversational" and add it to My Voices. Then try again`);
      Object.assign(next, { voiceId: voice.voice_id, voiceName: voice.name });
    } catch (err) {
      throw problem(`The key was not saved, because ${err.message}.`);
    }
  }
  // Made private before the key is in it.
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.closeSync(fs.openSync(keyFile(), 'a', 0o600));
  fs.chmodSync(keyFile(), 0o600);
  fs.writeFileSync(keyFile(), JSON.stringify(next));
  return narratorStatus();
}

// Says the whole text in one go, so the feeling builds from line to line. Saves the sound and gives back when each letter is heard, if
// ElevenLabs says so.
export async function perform(text, target, onStop = () => {}) {
  mayGoOnline();
  const { key, voiceId } = saved();
  if (!key) throw problem('ElevenLabs is not connected yet');
  if (usedThisMonth() + text.length > LIMIT) throw problem(`the narrator has reached the app's own limit of ${LIMIT.toLocaleString('en-US')} letters this month`);
  const stop = new AbortController();
  onStop(() => stop.abort());
  if ((await creditsLeft(key, stop.signal)) < text.length * SPARE) throw problem('your ElevenLabs plan has too few credits left this month');
  // Counted before asking, because a take that gets lost on the way is used up too.
  writeJson(usedFile(), [...used(), { letters: text.length, at: new Date().toISOString() }].slice(-2000));
  const { audio_base64: sound, alignment } = await call(key, 'POST', `/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`, { text, model_id: MODEL, voice_settings: SETTINGS }, stop.signal);
  if (!sound) throw problem('ElevenLabs sent no sound');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, Buffer.from(sound, 'base64'));
  return alignment;
}
