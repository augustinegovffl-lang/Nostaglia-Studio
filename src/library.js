// Profiles that can be used again in any video: characters, vehicles, props, places and looks (style), each with the
// pictures somebody supplied. A video gets its own copy of the profiles it uses, so changing or deleting
// one later never changes a video that is finished.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './storage.js';
import { mediaDir } from './shot-files.js';
import { allWords, cleanLooks } from './approval/profile.js';
import { SORTS, waysOf } from './approval/ways.js';

export const TYPES = ['character', 'vehicle', 'prop', 'place', 'style'];
export const MAX_PICTURES = 8;
const root = () => path.join(store.dataDir(), 'library');
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export function profileDir(id) {
  if (!store.isValidId(id)) throw fail('That profile does not exist.', 404);
  return path.join(root(), id);
}
const fileOf = (id) => path.join(profileDir(id), 'profile.json');

export function needProfile(id) {
  const profile = store.readJson(fileOf(id), null);
  if (!profile) throw fail('That profile does not exist any more.', 404);
  return profile;
}

export function saveProfile(profile) {
  store.writeJson(fileOf(profile.id), profile);
  return profile;
}

export function listProfiles() {
  if (!fs.existsSync(root())) return [];
  return fs.readdirSync(root()).filter(store.isValidId).map((id) => store.readJson(fileOf(id), null)).filter(Boolean)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Scenes mention a profile by its name, so two can't share one.
function cleanName(value, id) {
  const name = text(value, 40);
  if (!/\p{L}/u.test(name)) throw fail('Give it a name first.');
  if (name.toUpperCase() === 'HERO') throw fail('HERO already means the main character. Choose another name.');
  if (listProfiles().some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) throw fail(`You already have something called ${name}. Choose another name.`);
  return name;
}

// person: the pictures are photos of a real person, who then becomes a drawn character.
// size: how big a thing really is, in words.
// drawn: the character stays a flat drawing with outlines. Otherwise it becomes a 3D figure.
// game: what belongs together, so that naming the character or the game brings in the vehicle, props and place too.
// looks: the words of the visual profile, such as { face, clothes, body }, see approval/profile.js.
export function createProfile({ type, name, description, person, drawn, size, game, looks }) {
  if (!TYPES.includes(type)) throw fail('Choose a character, vehicle, object, environment or visual style.');
  return saveProfile({ id: store.newId(), type, name: cleanName(name), description: text(description, 400), game: text(game, 60), size: text(size, 120), pictures: [], ...(type === 'character' && person === true && { person: true }), ...(type === 'character' && drawn === true && { drawn: true }), ...kept(cleanLooks(type, looks)), createdAt: new Date().toISOString() });
}

const kept = (looks) => (Object.keys(looks).length ? { looks } : {});
export function updateProfile(id, { name, description, drawn, size, game, type, looks }) {
  const profile = needProfile(id);
  if (type !== undefined && TYPES.includes(type)) profile.type = type;
  if (name !== undefined) profile.name = cleanName(name, id);
  if (description !== undefined) profile.description = text(description, 400);
  if (drawn !== undefined) profile.drawn = drawn === true;
  if (size !== undefined) profile.size = text(size, 120);
  if (game !== undefined) profile.game = text(game, 60);
  if (looks !== undefined) { delete profile.looks; Object.assign(profile, kept(cleanLooks(profile.type, looks))); }
  return saveProfile(profile);
}

export function checkRoom(id) {
  if (needProfile(id).pictures.length >= MAX_PICTURES) throw fail(`A profile can have ${MAX_PICTURES} pictures. Remove one first.`);
}
// Pictures that somebody gave are never thrown away by cropping, replacing or removing them. They go aside and can come back.
// now: the picture that stands in its place, such as the cropped one.
export const earlierDir = (id) => path.join(profileDir(id), 'earlier');
const setAside = (profile, file, now) => {
  const from = path.join(profileDir(profile.id), file);
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(earlierDir(profile.id), { recursive: true });
  fs.renameSync(from, path.join(earlierDir(profile.id), file));
  (profile.earlier ??= []).push({ file, ...(now && { now }) });
};
// instead: the picture whose place the new one takes, such as the uncropped one.
export function addPicture(id, file, instead) {
  const profile = needProfile(id);
  const at = profile.pictures.indexOf(instead);
  if (at < 0) profile.pictures.push(file);
  else {
    profile.pictures[at] = file;
    setAside(profile, instead, file);
  }
  return saveProfile(profile);
}

export function removePicture(id, file) {
  const profile = needProfile(id);
  if (!profile.pictures.includes(file)) throw fail('That picture does not exist any more.', 404);
  profile.pictures = profile.pictures.filter((f) => f !== file);
  setAside(profile, file);
  return saveProfile(profile);
}
const needEarlier = (profile, file) => {
  const one = profile.earlier?.find((e) => e.file === file);
  if (!one) throw fail('That picture does not exist any more.', 404);
  return one;
};
const without = (profile, file) => { profile.earlier = profile.earlier.filter((e) => e.file !== file); if (!profile.earlier.length) delete profile.earlier; };
// An uncropped picture takes its place back, and the cropped one goes aside. One that was removed comes back at the end.
export function bringPictureBack(id, file) {
  const profile = needProfile(id);
  const { now } = needEarlier(profile, file);
  const at = profile.pictures.indexOf(now);
  if (at < 0) checkRoom(id);
  without(profile, file);
  fs.renameSync(path.join(earlierDir(id), file), path.join(profileDir(id), file));
  if (at < 0) profile.pictures.push(file);
  else { profile.pictures[at] = file; setAside(profile, now, file); }
  return saveProfile(profile);
}
export function throwPictureAway(id, file) {
  const profile = needProfile(id);
  needEarlier(profile, file);
  without(profile, file);
  fs.rmSync(path.join(earlierDir(id), file), { force: true });
  return saveProfile(profile);
}

// Profiles that somebody prepared, in one file: { profiles: [{ type, name, description, game, pictures: [base64, ...] }] }.
// One that is already there, with the same name, gets the new pictures. clean(from, to) converts a picture.
export async function importProfiles(pack, clean) {
  const given = Array.isArray(pack?.profiles) ? pack.profiles.slice(0, 40) : [];
  if (!given.length) throw fail('There are no characters or things in that file.');
  const saved = [];
  for (const p of given) {
    const same = listProfiles().find((x) => x.name.toLowerCase() === text(p.name, 40).toLowerCase());
    if (same && same.type !== p.type) throw fail(`You already have something else called ${same.name}. Rename it first.`);
    const { id } = same ? updateProfile(same.id, p) : createProfile(p);
    const files = [];
    try {
      for (const data of (p.pictures || []).slice(0, MAX_PICTURES)) {
        const raw = path.join(profileDir(id), 'upload');
        const file = `ref-${store.newId()}.png`;
        fs.writeFileSync(raw, Buffer.from(String(data), 'base64'));
        try {
          await clean(raw, path.join(profileDir(id), file));
        } finally {
          fs.rmSync(raw, { force: true });
        }
        files.push(file);
      }
    } catch (err) {
      if (!same) deleteProfile(id);
      throw err;
    }
    if (files.length) for (const old of needProfile(id).pictures) removePicture(id, old);
    for (const file of files) addPicture(id, file);
    saved.push(needProfile(id));
  }
  return saved;
}

// Somebody's own files are in there, so deleting only takes it out of the library. It can be brought back until it is thrown away for good.
const aside = () => path.join(store.dataDir(), 'library-aside');
const asideDir = (id) => {
  const dir = path.join(aside(), store.isValidId(id) ? id : 'none');
  if (!fs.existsSync(path.join(dir, 'profile.json'))) throw fail('That profile does not exist any more.', 404);
  return dir;
};
export function deleteProfile(id) {
  const profile = needProfile(id);
  if (!profile.pictures.length && !profile.assets?.length) return fs.rmSync(profileDir(id), { recursive: true, force: true });
  fs.mkdirSync(aside(), { recursive: true });
  return fs.renameSync(profileDir(id), path.join(aside(), id));
}
export const listAside = () => (fs.existsSync(aside()) ? fs.readdirSync(aside()) : []).filter(store.isValidId).map((id) => store.readJson(path.join(aside(), id, 'profile.json'), null)).filter(Boolean)
  .map(({ id, type, name, pictures, assets = [] }) => ({ id, type, name, count: pictures.length + assets.length })).sort((a, b) => a.name.localeCompare(b.name));
export function bringProfileBack(id) {
  const dir = asideDir(id);
  const { name } = store.readJson(path.join(dir, 'profile.json'));
  const taken = new Set(listProfiles().map((p) => p.name.toLowerCase()));
  let free = name;
  for (let n = 2; taken.has(free.toLowerCase()); n += 1) free = `${name.slice(0, 36)} ${n}`;
  fs.mkdirSync(root(), { recursive: true });
  fs.renameSync(dir, profileDir(id));
  return free === name ? needProfile(id) : saveProfile({ ...needProfile(id), name: free });
}
export const throwProfileAway = (id) => fs.rmSync(asideDir(id), { recursive: true, force: true });

// ---------- From a prompt ----------
const says = (name, words) => !!name && nameIn(name).test(words);
const gameSaid = (game, words) => says(game, words) || (game?.split(' ').length > 2 && says(game.split(' ').slice(0, 2).join(' '), words));

// The profiles a prompt is about, the hero first. A character or a game brings in its vehicles, props and places. Without a
// character's name, the game's first character is the hero.
export function mentioned(words) {
  const all = listProfiles().filter((p) => p.pictures.length);
  const at = (p) => words.search(nameIn(p.name));
  const characters = all.filter((p) => p.type === 'character');
  const cast = characters.filter((p) => says(p.name, words)).sort((a, b) => at(a) - at(b));
  if (!cast.length) cast.push(...characters.filter((p) => gameSaid(p.game, words)).slice(0, 1));
  const games = new Set([...cast.map((p) => p.game), ...all.map((p) => p.game).filter((g) => gameSaid(g, words))].filter(Boolean));
  const things = all.filter((p) => p.type !== 'character' && (p.game ? games.has(p.game) : says(p.name, words)));
  return [...cast, ...things].map((p) => p.id);
}

// Who a prompt is about, for pictures that were added without saying so: "Bill from Hill Climb Racing" gives Bill and the game.
const NOT_NAMES = /^(I|I'm|I'll|I've|A|An|The|This|That|My|Me|He|She|It|They|We|You|His|Her|In|On|At|And|But|Then|When|While|Make|Create|Hey|Please|Can|Could|Give|Show|Nostalgia|Video|Cinematic|Gaming|Game|Let|Let's|Have|So|Also|Someone|Somebody)$/i;
export function whoIn(words) {
  const names = (words.match(/\p{Lu}[\p{L}\p{N}'’-]*(?:\s+\p{Lu}[\p{L}\p{N}'’-]*)*/gu) || [])
    .map((n) => n.split(/\s+/).filter((w, i) => i > 0 || !NOT_NAMES.test(w)).join(' ')).filter((n) => n && !NOT_NAMES.test(n));
  const game = names.find((n) => n.includes(' ') && new RegExp(`\\b(from|game|in)\\s+(the\\s+game\\s+)?${n}`, 'i').test(words)) || names.find((n) => n.split(' ').length > 2) || '';
  return { name: names.find((n) => n !== game) || 'My hero', game };
}

// Pictures that came with a prompt become one new character, who is the hero of that video.
export function heroForPrompt(project) {
  const { name, game } = whoIn(project.idea);
  const taken = new Set(listProfiles().map((p) => p.name.toLowerCase()));
  let free = name;
  for (let n = 2; taken.has(free.toLowerCase()); n += 1) free = `${name} ${n}`;
  return createProfile({ type: 'character', name: free, game });
}

// ---------- In a video ----------
// Copy a profile into a video, or bring the copy up to date. way: how the scenes may use its pictures, see src/approval/ways.js. A new one follows what was
// chosen for its kind of thing in this video. A copy that is brought up to date keeps its way, also when it has none because it is older than that.
export function useProfile(project, id) {
  const { type, name, person, drawn, size, pictures, ...profile } = needProfile(id);
  const description = allWords({ type, ...profile });
  if (!pictures.length) throw fail(`Add a picture of ${name} first.`);
  fs.mkdirSync(mediaDir(project.id), { recursive: true });
  for (const file of pictures) fs.copyFileSync(path.join(profileDir(id), file), path.join(mediaDir(project.id), file));
  const uses = project.uses ?? [];
  const had = uses.find((u) => u.id === id);
  const kind = waysOf(project)[type];
  // Somebody real never appears as if they had been filmed, so a photo of them can't stay as it is.
  const way = had ? had.way : !SORTS.includes(type) ? null : person && kind === 'preserve' ? 'adapt' : kind === 'create' && !description ? 'preserve' : kind;
  const copy = { id, type, name, description, ...(person && { person }), ...(drawn && { drawn }), ...(size && { size }), pictures, ...(way && { way }), ...(had?.words && { words: had.words }) };
  project.uses = uses.some((u) => u.id === id) ? uses.map((u) => (u.id === id ? copy : u)) : [...uses, copy];
}
// Somebody or something that was drawn for one video, and that they said yes to, for every other video too. The picture itself becomes a profile. asset: from
// project.assets, see assets.js. drawn: whether that video is a drawn one.
export function keepForOthers(project, { made, name, description, kind, sort = 'character' }, drawn) {
  if (!made || made.asks) throw fail(`Say yes to the picture of ${name} first.`);
  const all = listProfiles();
  const same = all.find((p) => p.from?.project === project.id && p.from.file === made.file);
  if (same) return same; // kept already
  const taken = new Set(all.map((p) => p.name.toLowerCase()));
  const called = /\p{L}/u.test(name) && name.toUpperCase() !== 'HERO' ? name.slice(0, 36) : 'My character';
  let free = called;
  for (let n = 2; taken.has(free.toLowerCase()); n += 1) free = `${called} ${n}`;
  const type = kind === 'place' ? 'place' : TYPES.includes(sort) ? sort : 'prop';
  const profile = createProfile({ type, name: free, description, drawn });
  const file = `ref-${store.newId()}.png`;
  fs.mkdirSync(profileDir(profile.id), { recursive: true });
  fs.copyFileSync(path.join(mediaDir(project.id), made.file), path.join(profileDir(profile.id), file));
  return saveProfile({ ...profile, pictures: [file], from: { project: project.id, file: made.file, yes: made.yes ?? new Date().toISOString() } });
}
export function stopUsing(project, id) {
  project.uses = (project.uses ?? []).filter((u) => u.id !== id);
}

// Whoever or whatever is made anew keeps their pictures out of the video. They are told in words instead, which stand behind the name.
export const usesOf = (project) => (project.uses ?? []).filter((u) => u.way !== 'create');
export const madeAnew = (project) => (project.uses ?? []).filter((u) => u.way === 'create').map((u) => ({ ...u, words: String(u.words || u.description || '').replace(/[\s.!?]*$/, '').replace(/[.!?]\s+/g, ', ') })).filter((u) => u.words);
export const tellAnew = (project, words) => madeAnew(project).reduce((t, u) => {
  let said = false;
  const told = t.replace(nameIn(u.name), (name) => (said ? name : (said = true, `${name} (${u.words})`)));
  return said || u.type !== 'place' ? told : `${told} The place is ${u.words}.`; // every scene happens there, also when it doesn't say so
}, String(words ?? ''));
// The words about the hero, when there is no picture to go by.
export const peopleOf = (project) => madeAnew(project).find((u) => u.type === 'character')?.words ?? project.options.people;

export const heroOf = (project) => usesOf(project).find((u) => u.type === 'character') || null;

// Which profiles belong in a scene: the hero where it says HERO, everything else where its name is written.
// With only one place, every scene happens there. A visual style counts for all of them.
export const nameIn = (name) => new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu');
export function usedIn(project, scene) {
  const uses = usesOf(project);
  const hero = heroOf(project);
  const places = uses.filter((u) => u.type === 'place');
  return uses.filter((u) => (u === hero && /\bHERO\b/.test(scene.visual)) || nameIn(u.name).test(scene.visual) || (places.length === 1 && u === places[0]) || u.type === 'style');
}
