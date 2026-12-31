// One scene of a film that somebody has set rules for (project.direction), looked at as soon as it is made. Nobody has to wait for the whole film to learn
// that its second scene is wrong:
//   alike    everybody and everything of somebody's own next to the picture that they gave, twice a second, see src/sight/alike.js
//   glance   whether the one look to the side can really be seen in the clip
//   joins    whether the clip begins with the picture on which the one before ended, and whether both are made in the same way
//   ground   whether the soil stands still, or goes from side to side with the wind, see ground.js
//   and every rule that the scene breaks already as it was put together, see direction.js
// What was measured is kept with the clip itself, so a scene that is made again has to be looked at again. It says where to look, and never says yes.
import path from 'node:path';
import { filmToSee, goesOnFrom, saidOf } from '../animate/along.js';
import { planNow } from '../approval/does.js';
import { olderIn, secondsOf, seenAsNow } from '../composite/film.js';
import { currentClip, mediaDir } from '../media.js';
import { stateOf } from '../review.js';
import { isOf, looksThen, readAlike, saying } from '../sight/alike.js';
import { givenIn } from '../sight/given.js';
import { canMeasure, measure, readNumbers } from '../sight/index.js';
import * as store from '../storage.js';
import { checkDirection, directionOf, glancesIn } from './direction.js';
import { groundIn, isShaking } from './ground.js';
import { meets } from './joints.js';

const once = (n) => Math.round(n * 10) / 10;
const STATE = { same: 'fine', changed: 'found', unsure: 'open', ok: 'fine', found: 'found' };

// What is said about the place where scene n goes over into the next one, see joints.js.
function meetingOf({ state, what, jump }, n) {
  if (what === 'drawn') return { state, text: `It goes on where scene ${n} ended, and nothing jumps. Only small things such as the grass look a little different, as after an update of the app. In the finished film they go over softly into each other.` };
  if (state === 'fine') return { state, text: `It begins with the picture on which scene ${n} ended.` };
  if (jump === null) return { state, text: `The app can't tell whether it begins with the picture on which scene ${n} ended. Look at it yourself.` };
  if (jump > 30) return { state, text: `It doesn't begin with the picture on which scene ${n} ended, so there is a cut between them.` };
  if (state === 'open') return { state, text: `There may be a small ${what === 'jump' ? 'jump' : 'change of the light'} where scene ${n} goes over into this one. Look at it yourself.` };
  return { state, text: what === 'jump' ? `Where scene ${n} goes over into this one the picture jumps a little.` : `Where scene ${n} goes over into this one something is suddenly brighter, darker or of another colour.` };
}

// What is said about the ground, see groundIn().
const groundSays = (g) => (isShaking(g) ? { state: 'found', at: once(g.at), text: `The ground itself moves at ${once(g.at)} seconds, as in an earthquake: ${g.moved} of ${g.of} pieces of it lie about ${Math.round(g.points)} points beside themselves. Only blades of grass may move. That is a mistake of the app, so tell Claude about it.` }
  : { state: 'fine', at: null, text: `The ground stands still, looked at in ${g.moments === 1 ? 'one moment' : `${g.moments} moments`} of the clip.` });

// ---------- One scene ----------
// Where the file of a clip is. in: the folder of a clip that is not in this film, see checkVersion().
const whereIs = (project) => (one) => path.join(one.in ?? mediaDir(project.id), one.file);
// How two clips meet. Where that can't be told, nobody knows it, see meetingOf().
const meet = (before, now) => meets(before, now).catch((err) => { console.error(`Two clips could not be laid next to each other: ${err.message}`); return { state: 'open', jump: null, light: null }; });
const versionOf = (project, scene, file) => project.media?.[scene.id]?.clips?.find((v) => v.file === file) ?? null;
// Looks at the clip of a scene as it is now and keeps what came out with it: [{ id, state: 'found' | 'fine' | 'open', text, at }]. Gives these rows, or null when
// there is no clip that fits the scene. file: another version of it that somebody can choose, such as a film of the video AI, see src/animate/along.js.
// keep: false when the scene is only tried out, see checkVersion().
export async function checkScene(project, sceneId, { onChild, file = null, keep = true } = {}) {
  const direction = directionOf(project);
  const i = project.scenes.findIndex((s) => s.id === sceneId);
  const scene = project.scenes[i];
  const clip = scene && (file ? versionOf(project, scene, file) : currentClip(project, scene));
  if (!clip) return null;
  const at = whereIs(project);
  const rows = [];
  // A look can break, because a program that it needs does. It is tried twice, and then the app says that it doesn't know. A look is a hint: it never keeps a film
  // from going on. Only whoever stops it in the middle is heard.
  let child = null;
  const watched = (now) => { child = now; onChild?.(now); };
  const tried = async (id, what, look, again = true) => {
    child = null;
    try { return rows.push(...(await look()).filter(Boolean)); } catch (err) {
      if (child?.killed) throw err;
      console.error(`Scene ${i + 1}, ${what}: ${err.message}`);
      return again ? tried(id, what, look, false) : rows.push({ id, state: 'open', at: null, text: `The app wanted to ${what}, and that didn't work (${err.message.slice(0, 160)}). Look at it yourself.` });
    }
  };
  if (scene.composite && canMeasure()) {
    await tried('alike', 'compare everybody with your pictures', async () => {
      const seconds = secondsOf(scene);
      const alike = givenIn(project, [{ scene, from: 0, to: seconds }]);
      const all = alike ? (await measure([{ id: scene.id, file: at(clip), seconds, faces: false, alike }], { onChild: watched })).get(scene.id).alike ?? [] : [];
      const read = all.map((a) => ({ a, r: readAlike(a, { still: isOf(a, direction?.driver) }) }));
      const told = saying(read).map(({ r }) => ({ id: 'alike', state: STATE[r.state], text: r.text, at: r.at }));
      // The one look to the side, when it is played here. The app draws the eyes itself, so it is only looked for when it should come.
      const [should] = direction ? glancesIn(project, scene) : [];
      if (!should || ['away', 'small'].includes(should.seen)) return told; // the rule about it says so already, see direction.js
      // Whoever is turned towards the viewer is compared on their own, so it is seen in one of the two, see given.js.
      const mine = read.filter(({ a }) => isOf(a, direction.driver)).sort((one, two) => !!two.a.aboard - !!one.a.aboard);
      const looks = mine.map(({ a }) => looksThen(a, should));
      const seen = looks.find(Boolean) ?? (looks.includes(false) ? false : null);
      if (seen) return [...told, { id: 'glance', state: 'fine', text: `${mine[looks.indexOf(seen)].a.name} looks to the side from ${once(seen.from)} to ${once(seen.to)} seconds, and then forward again.`, at: once(seen.from) }];
      return [...told, { id: 'glance', state: seen === false ? 'found' : 'open', text: seen === false ? 'The look to the side can\'t be seen in the clip.' : `The app can't see the eyes well enough to tell whether ${mine[0]?.a.name ?? 'the driver'} looks to the side. Look at it yourself.`, at: once(should.from) }];
    });
  } else if (clip.sight) {
    // The video AI has filmed it, and that clip was measured right after it.
    rows.push(...readNumbers(clip.sight).filter((r) => ['alike', 'twice', 'stranger', 'gone', 'who'].includes(r.what)).map((r) => ({ id: r.what === 'alike' ? 'alike' : 'who', state: STATE[r.state] ?? 'open', text: r.text, at: r.at })));
  }
  // Blades of grass move in the wind, and the soil under them never does. Only looked at in what the app has drawn: what the video AI films goes its own ways.
  // In a clip that shows it from elsewhere than today nobody knows where a spot of the ground has to be.
  if (scene.composite && !clip.along && seenAsNow(clip)) {
    await tried('ground', 'look whether the ground stands still', async () => {
      const ground = await groundIn(planNow(project, scene), at(clip), { onChild: watched });
      return [ground && { id: 'ground', ...groundSays(ground) }];
    });
  }
  // A film of the video AI goes on from the film of the scene before, also as long as nobody has decided between that one and the drawn scene.
  const last = i > 0 ? versionOf(project, project.scenes[i - 1], clip.along?.from) ?? currentClip(project, project.scenes[i - 1]) : null;
  if (last) rows.push({ id: 'joins', at: 0, ...meetingOf(await meet(at(last), at(clip)), i) });
  // The scene after it may be there already, made to go on from an earlier try of this one.
  const next = file ? null : project.scenes[i + 1];
  const after = next ? currentClip(project, next) : null;
  const onward = after?.beside ? { id: 'joins', at: 0, ...meetingOf(await meet(at(clip), at(after)), i + 1) } : null;
  if (!keep) return rows;
  // The clip may have been made again meanwhile, and then this is about another one.
  const now = store.getProject(project.id);
  const kept = (id, file) => now?.media?.[id]?.clips?.find((v) => v.file === file);
  const [same, then] = [kept(sceneId, clip.file), onward && kept(next.id, after.file)?.beside];
  if (same) same.beside = { at: new Date().toISOString(), rows, after: last?.file ?? null };
  if (then) { then.rows = [...then.rows.filter((r) => r.id !== 'joins'), onward]; then.after = clip.file; }
  if (same || then) store.saveProject(now);
  return rows;
}

// The same for a version of a scene that is not in the film, see src/lab/film.js. project: the film as it would be with it, so that every rule counts for it too.
// How it ends is told as well, because the scene after it may be there already. Nothing is written down.
export async function checkVersion(project, sceneId, { onChild } = {}) {
  const i = project.scenes.findIndex((s) => s.id === sceneId);
  const [clip] = project.media[sceneId].clips;
  const rows = await checkScene(project, sceneId, { onChild, file: clip.file, keep: false });
  const after = project.scenes[i + 1] && currentClip(project, project.scenes[i + 1]);
  const { state } = after ? await meet(whereIs(project)(clip), whereIs(project)(after)) : {};
  if (state) rows.push({ id: 'onward', state, at: null, text: state === 'fine' ? `It ends with the picture on which scene ${i + 2} begins.` : state === 'found' ? `Scene ${i + 2} goes on from the way this one ends now. With this version it would have to be made again.` : `The app can't tell whether scene ${i + 2} still goes on from it without a jump.` });
  return [...brokenIn(project).filter((r) => r.scene === sceneId).map(({ scene, ...r }) => r), ...rows];
}

// What was measured in a clip of scene i, when before is the clip that comes right before it in the film. Where that is another one than the clip it was compared
// with, nothing is known about the place where the two meet, and the whole film is looked at there once more when it is joined.
function rowsOf(i, clip, before) {
  const { rows = [], after } = clip?.beside ?? {};
  const known = rows.filter((r) => r.id !== 'joins' || after === undefined || !before || after === before.file);
  if (!clip || !before) return known;
  // What the video AI has filmed never looks quite like what the app has drawn. In the finished video one changes over into the other, see src/animate/soft.js.
  const look = 'In the finished video one goes over into the other within a second. Look there whether the grass and the light change too much.';
  if (!!clip.along !== !!before.along) return [...known, { id: 'joins', state: 'open', at: 0, text: clip.along ? `Here a film of the video AI begins, and scene ${i} is drawn by the app. ${look}` : `This one is drawn by the app, and scene ${i} is a film of the video AI. ${look}` }];
  return clip.along && !goesOnFrom(clip, before) ? [...known, { id: 'joins', state: 'open', at: 0, text: `It goes on from an earlier film of scene ${i}. Look in the finished video whether the two meet.` }] : known;
}
// The same for the film that somebody can take for a scene, see src/animate/along.js, before they have chosen it. The one before it may still be open too.
export function filmRows(project, sceneId) {
  const i = project.scenes.findIndex((s) => s.id === sceneId);
  const [film, last] = [filmToSee(project, project.scenes[i]), i ? project.scenes[i - 1] : null];
  if (!film) return [];
  const before = last && (saidOf(project, last)?.what === 'drawn' ? currentClip(project, last) : filmToSee(project, last) ?? currentClip(project, last));
  return rowsOf(i, film, before);
}
// Every rule that a scene breaks as it stands in the plan: [{ id, state, text, at, scene }]. What was measured in its clip stands there already, see rowsOf().
const brokenIn = (project) => (checkDirection(project)?.rules ?? []).filter((r) => r.state === 'found' && r.by !== 'clips').flatMap((r) => r.items.filter((x) => x.scene).map((x) => ({ id: r.id, state: 'found', text: x.text, at: null, scene: x.scene })));
// How far every scene of the film is, for whoever makes them one after the other: [{ scene, n, name, state, file, checked, rows, note }]. state:
//   new      not made yet                 changed   made, and changed since then
//   look     made, and it waits for a yes          kept   somebody has said yes to exactly this clip          wrong   somebody has said what is wrong
// checked: when it was looked at, or null. rows: what was measured then, and every rule that the scene breaks as it stands in the plan. older: what of it the app draws better
// now than when it was made, see olderIn() in src/composite/film.js.
export function scenesNow(project) {
  const broken = brokenIn(project);
  return project.scenes.map((scene, i) => {
    const clip = currentClip(project, scene);
    const said = stateOf(project, scene).state;
    const older = olderIn(project, scene, clip);
    const rows = [...broken.filter((r) => r.scene === scene.id).map(({ scene: _, ...r }) => r), ...rowsOf(i, clip, i ? currentClip(project, project.scenes[i - 1]) : null)];
    return {
      scene: scene.id, n: i + 1, name: scene.title || `Scene ${i + 1}`, state: !clip ? (project.media?.[scene.id]?.clips?.length ? 'changed' : 'new') : said === 'kept' ? 'kept' : said === 'wrong' ? 'wrong' : 'look',
      file: clip?.file ?? null, checked: clip?.beside?.at ?? null, rows, seconds: scene.composite ? planNow(project, scene).seconds : scene.durationSec, ...(older && { older }),
    };
  });
}
