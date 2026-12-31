// Voices from ElevenLabs. They use credits of somebody's own plan, so they only work after they add their own key in the app. The app
// stops before the plan's credits run out, so a voice can't cost anything on top of the plan, and it has a limit a month of its own.
// Which voice speaks in which kind of video is in voices.js.
//
// The key is kept in <data>/elevenlabs.json, which only this user can read. It is never sent to the page, logged or put in an error.
// What is sent to ElevenLabs is only the text of the lines.
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { itTook, mayGoOnline, onlyHere, staysHere } from './alone.js';
import { dataDir, readJson, writeJson } from './storage.js';

export const MODEL = 'eleven_v4';
const SETTINGS = { stability: 0.5, similarity_boost: 0.75 };
const LIMIT = 100000; // letters a month through this app, about 60 to 90 videos, in case something ever keeps asking
const SPARE = 2; // a letter can cost more than one credit, so there has to be room for twice as many
const AGAIN = [2000, 8000]; // milliseconds to wait when it is busy

const home = () => process.env.NOSTALGIA_ELEVENLABS_URL || 'https://api.elevenlabs.io';
const keyFile = () => path.join(dataDir(), 'elevenlabs.json');
const usedFile = () => path.join(dataDir(), 'elevenlabs-used.json');
const creditsFile = () => path.join(dataDir(), 'elevenlabs-credits.json');
const saved = () => ({ key: '', voiceId: '', voiceName: '', ...readJson(keyFile(), {}) });
const month = (date) => `${date.getFullYear()}-${date.getMonth()}`;
const used = () => readJson(usedFile(), []);
const usedThisMonth = () => used().filter((u) => month(new Date(u.at)) === month(new Date())).reduce((n, u) => n + u.letters, 0);
const problem = (message, status = 400) => Object.assign(new Error(message), { status });
const STOPPED = 'it was stopped';

// What the page may know. Never the key itself. credits: { left, all, resets } as they were after the last take, or null.
export const elevenStatus = () => ({ ready: !!saved().key, letters: usedThisMonth(), limit: LIMIT, credits: readJson(creditsFile(), null), onlyHere: onlyHere() });
export const canPerform = () => !!saved().key && !staysHere('voice');
// Sean speaks in gaming videos. Augustin's own choice, by ear. He is found by name when the key is added.
export const seanHere = () => { const { voiceId: id, voiceName: name } = saved(); return id ? { id, name } : null; };

// What it calls a problem is in "status", and since 2026 also in "code", with other names. A key that was just made may do nothing at all.
const WRONG = [
  [/quota|insufficient_credits/i, 'your ElevenLabs plan has no credits left'],
  [/(missing|insufficient)_permissions/i, 'this key may not do everything that the voices need. On the page with your keys at ElevenLabs press the three dots beside it, then "Edit". Set Text to Speech to "Access", Voices to "Read" and User to "Access", and save it there. The key itself stays the same'],
  [/voice_limit|voice_add_edit/i, 'there is no room for another voice in your ElevenLabs account. Remove one under My Voices there'],
  [/unusual_activity/i, 'ElevenLabs has stopped the free plan of your account for now, because something looked unusual there, such as a VPN'],
  [/daily_generation_limit/i, 'ElevenLabs makes no more recordings for your plan today. It goes on tomorrow'],
  [/paid_plan|free_users|limited_access|subscription_required|feature_not_available|(model|voice)_access_denied/i, 'your ElevenLabs plan does not let an app use this voice. That needs one of their paid plans, or another voice under Voices'],
];
// In plain words, and without anything from the request. signal: somebody pressed Stop. paid: what was asked for has to be paid as soon as
// it has begun, so nobody hangs up after that.
async function ask(key, method, url, body, signal, { paid = false } = {}) {
  mayGoOnline('voice');
  for (let turn = 0; ; turn += 1) {
    if (signal?.aborted) throw problem(STOPPED);
    let res;
    try {
      res = await fetch(`${home()}${url}`, {
        method, headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.any([AbortSignal.timeout(180000), ...(signal && !paid ? [signal] : [])]),
      });
    } catch {
      throw problem('ElevenLabs could not be reached. Check the internet connection');
    }
    if (res.ok) return res;
    const { detail } = await res.json().catch(() => ({}));
    const what = typeof detail === 'string' ? detail : `${detail?.status || ''} ${detail?.code || ''}`;
    const known = WRONG.find(([sign]) => sign.test(what));
    if (known) throw Object.assign(problem(known[1]), { denied: /_permissions/i.test(what) });
    if (res.status === 401) throw problem('ElevenLabs did not accept the key');
    // It never began, so asking again costs nothing.
    if ([429, 503].includes(res.status) && turn < AGAIN.length) { await pause(AGAIN[turn], undefined, { signal }).catch(() => {}); continue; }
    if (res.status === 429) throw problem('ElevenLabs is busy. Try again in a minute');
    // Its own short name for the problem, such as "model_not_found", helps whoever has to find the reason.
    const name = [detail?.status, detail?.code].find((n) => /^[a-z]+(_[a-z]+)*$/.test(n ?? ''));
    throw Object.assign(problem(`ElevenLabs had a problem (${[res.status, name].filter(Boolean).join(', ')})`), { gone: res.status === 404 || /voice_(not_found|does_not_exist)/i.test(what) });
  }
}
const call = async (...request) => (await ask(...request)).json();

const creditsLeft = async (key, signal) => {
  const { character_count: gone, character_limit: all, next_character_count_reset_unix: resets } = await call(key, 'GET', '/v1/user/subscription', undefined, signal);
  if (!Number.isFinite(gone) || !Number.isFinite(all)) throw problem('ElevenLabs did not say how many credits are left');
  writeJson(creditsFile(), { left: all - gone, all, resets: Number.isFinite(resets) ? new Date(resets * 1000).toISOString() : null });
  return all - gone;
};

// Whether the plan has room for so many letters, as far as that was known when it was asked last: { need, left, until }, or null when there is enough, or when nobody
// can know. until: when new credits come, or null.
export function tooFew(letters) {
  const { left, resets } = readJson(creditsFile(), null) ?? {};
  if (!Number.isFinite(left) || left >= letters * SPARE || (resets && new Date(resets) <= new Date())) return null;
  return { need: letters * SPARE, left, until: resets ?? null };
}

// Voices that somebody made or added themselves, and those of the public library, by name.
const mine = async (key, name) => (await call(key, 'GET', `/v2/voices?page_size=100${name ? `&search=${encodeURIComponent(name)}` : ''}`)).voices ?? [];
const inLibrary = async (key, name, signal) => (await call(key, 'GET', `/v1/shared-voices?page_size=30&search=${encodeURIComponent(name)}`, undefined, signal)).voices ?? [];
export const ownVoices = async () => (await mine(saved().key)).map((v) => ({ id: v.voice_id, name: v.name }));

// Add or remove the key. A new key is tried first, which uses no credits.
export async function changeKey({ key }) {
  const next = { key: String(key ?? '').trim(), voiceId: '', voiceName: '' };
  if (next.key) {
    if (!/^[\w-]{20,200}$/.test(next.key)) throw problem('That does not look like an ElevenLabs key. It usually starts with sk_.');
    try {
      await creditsLeft(next.key);
      const seans = (list) => list.filter((v) => /^Sean\b/i.test(v.name));
      const own = seans(await mine(next.key, 'Sean'));
      // One of the library costs the same only without a rate of its own.
      const sean = own.find((v) => /expressive/i.test(v.name)) || own[0] || seans(await inLibrary(next.key, 'Sean').catch(() => [])).find((v) => /expressive/i.test(v.name) && !(v.rate > 1));
      if (sean) Object.assign(next, { voiceId: sean.voice_id, voiceName: sean.name });
    } catch (err) {
      throw problem(`The key was not saved, because ${err.message}.${err.denied ? ' Then press Connect here once more.' : ''}`);
    }
  } else fs.rmSync(creditsFile(), { force: true });
  // Made private before the key is in it.
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.closeSync(fs.openSync(keyFile(), 'a', 0o600));
  fs.chmodSync(keyFile(), 0o600);
  fs.writeFileSync(keyFile(), JSON.stringify(next));
}

// A voice of the public library joins the account with the first request for it. Should that not work, it is added here.
async function adopt(key, { id, name }, signal) {
  const found = (await inLibrary(key, name.split(/[\s,]/)[0], signal)).find((v) => v.voice_id === id);
  if (!found) throw problem(`${name} is not at ElevenLabs any more. Choose another voice under Voices`);
  try {
    return (await call(key, 'POST', `/v1/voices/add/${encodeURIComponent(found.public_owner_id)}/${encodeURIComponent(id)}`, { new_name: found.name }, signal)).voice_id || id;
  } catch (err) {
    throw err.denied ? problem(`${name} is not in your voices yet, and this key may not add anybody. Open Voices on the ElevenLabs website, find "${found.name}" and add it to My Voices`) : err;
  }
}

// The takes that are on their way, by the file that they go to.
const onTheWay = new Map();
// Says the whole text in one go, so the feeling builds from line to line. Saves the sound, and gives when each letter is heard, if
// ElevenLabs says so, and how many credits it took. The same goes into the file notes, when there is one. voice: { id, name }.
// lively: how freely it acts, from 0 to 1.
// A take is paid for from the moment it begins. So Stop only ends the waiting: the take still arrives, and the next try finds it.
export async function perform(text, target, onStop = () => {}, voice = seanHere(), { lively = 0.5, notes = null } = {}) {
  mayGoOnline('voice');
  const { key } = saved();
  if (!key || !voice) throw problem('ElevenLabs is not connected yet');
  const stop = new AbortController();
  onStop(() => stop.abort());
  let take = onTheWay.get(target);
  if (!take) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    take = order({ key, text, target, notes, voice, lively }, stop.signal).finally(() => onTheWay.delete(target));
    onTheWay.set(target, take);
  }
  return Promise.race([take, new Promise((_, reject) => { stop.signal.addEventListener('abort', () => reject(problem(STOPPED)), { once: true }); })]);
}
async function order({ key, text, target, notes, voice, lively }, signal) {
  if (usedThisMonth() + text.length > LIMIT) throw problem(`the voices have reached the app's own limit of ${LIMIT.toLocaleString('en-US')} letters this month`);
  const left = await creditsLeft(key, signal);
  if (left < text.length * SPARE) throw problem('your ElevenLabs plan has too few credits left this month');
  // Counted before asking, because a take that gets lost on the way is used up too.
  writeJson(usedFile(), [...used(), { letters: text.length, at: new Date().toISOString() }].slice(-2000));
  const say = (id) => ask(key, 'POST', `/v1/text-to-speech/${encodeURIComponent(id)}/with-timestamps?output_format=mp3_44100_128`, { text, model_id: MODEL, voice_settings: { ...SETTINGS, stability: 1 - lively } }, signal, { paid: true });
  const res = await say(voice.id).catch(async (err) => { if (!err.gone) throw err; return say(await adopt(key, voice, signal)); });
  const { audio_base64: sound, alignment } = await res.json();
  if (!sound) throw problem('ElevenLabs sent no sound');
  const credits = Number(res.headers.get('character-cost')) || text.length;
  itTook({ credits });
  writeJson(creditsFile(), { ...readJson(creditsFile(), {}), left: left - credits });
  const made = { ...alignment, credits };
  if (!fs.existsSync(path.dirname(target))) return made; // the video was deleted meanwhile
  fs.writeFileSync(target, Buffer.from(sound, 'base64'));
  if (notes) fs.writeFileSync(notes, JSON.stringify(made));
  return made;
}

// The sample that ElevenLabs offers for a voice. Listening to it costs nothing. The page gets it from here, so it never asks anybody else.
export async function sampleOf({ id, name }, target) {
  if (fs.existsSync(target)) return target;
  const { key } = saved();
  if (!key) throw problem('ElevenLabs is not connected yet');
  const found = (await inLibrary(key, name.split(/[\s,]/)[0]).catch(() => [])).find((v) => v.voice_id === id) || await call(key, 'GET', `/v1/voices/${encodeURIComponent(id)}`);
  const url = String(found?.preview_url || '');
  if (!url.startsWith('https://') && !url.startsWith(home())) throw problem('ElevenLabs has no sample of this voice', 404);
  mayGoOnline('voice');
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch(() => null);
  const sound = res?.ok && Buffer.from(await res.arrayBuffer());
  if (!sound || sound.length > 8e6) throw problem('The sample could not be loaded. Check the internet connection');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, sound);
  return target;
}
