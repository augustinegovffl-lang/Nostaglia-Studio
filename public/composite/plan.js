// What a composed scene is made of, in the form that is saved, and how the drawing gets it. The server and the page go by the same rules here.
//
// A scene: { seconds, background, view, light, camera, things, front, sound }, see engine.js for what each of them does, and sound.js for what is
// heard. The files behind it are in the kit of the video: its own copies from the library, see copyAsset in src/shelf.js.
import { alongFilm, facesOf, goAlong, goodSpot, movesItself } from './along.js';
import { cleanCap } from './cap.js';
import { CAMERAS, clamp, cropOf, highAt, toGround, widthOf } from './moves.js';
import { leadOf } from './led.js';
import { GROUNDS, PLACES } from './sound.js';
import { MOST_NEARER, viewKey } from './nearer.js';
import { bodyFor, DOES, tell } from './you.js';

export { widthOf };
export const MOST_SECONDS = 60;
export const VIEW = { horizon: 0.42, eye: 1.6, fov: 55 };
export const MOST_SWAY = 10; // how much more than a calm one the viewer's head can sway, see swayOf in you.js
export const LIGHT = { side: 40, high: 35, shadow: 0.5, blur: 0.5, much: 0.65, bright: 0, warm: 0, haze: 0.15, grain: 1 };
export const blankScene = () => ({ seconds: 8, background: { colour: '#7d8790' }, view: { ...VIEW }, light: { ...LIGHT }, camera: { kind: 'breath', much: 1 }, things: [], front: [] });

const number = (v, least, most, usual) => (Number.isFinite(Number(v)) && v !== null && v !== '' && typeof v !== 'boolean' ? clamp(Math.round(Number(v) * 1e5) / 1e5, least, most) : usual);
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const one = (v, list, usual) => (list.includes(v) ? v : usual);
const id = (v) => (/^[a-z0-9-]{1,40}$/.test(v ?? '') ? v : null);
const only = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const LOOPS = ['again', 'back', 'once'];

function cleanKeys(keys, tall) {
  const all = (Array.isArray(keys) ? keys : []).slice(0, 24).map((k) => only({ t: number(k?.t, 0, MOST_SECONDS, 0), side: number(k?.side, -60, 60, 0), far: number(k?.far, 0.35, 80, 4), above: number(k?.above, -5, 40, undefined), tall: number(k?.tall, 0.02, 40, undefined) })).sort((a, b) => a.t - b.t);
  return all.length ? all : [{ t: 0, side: 0, far: Math.max(1.5, tall * 2.4) }];
}
// What a 3D figure does: which movement, where it looks, and its face, see public/figures/figure3d.js. then: what it does from later moments on.
function cleanActs(a) {
  if (!a || typeof a !== 'object') return undefined;
  // walk: its movement for going somewhere. turns: it looks where it goes. alive: false keeps it from blinking.
  const later = (Array.isArray(a.then) ? a.then : []).slice(0, 24).map((k) => ({ t: number(k?.t, 0.05, MOST_SECONDS, 1), ...cleanDoing(k) })).sort((x, y) => x.t - y.t);
  return only({ ...cleanDoing(a), walk: a.walk ? text(a.walk, 120) : undefined, turns: a.turns === true || undefined, alive: a.alive === false ? false : undefined, then: later.length ? later : undefined });
}
function cleanDoing(a) {
  if (!a || typeof a !== 'object') return {};
  const numbers = (o, least, most, max = 80) => Object.fromEntries(Object.entries(o ?? {}).slice(0, max).map(([k, v]) => [text(k, 80), number(v, least, most, 0)]).filter(([k]) => k));
  return only({
    clip: a.clip === undefined ? undefined : text(a.clip, 120), speed: number(a.speed, 0.05, 5, undefined), loop: one(a.loop, LOOPS, undefined),
    watch: a.watch === true || undefined, // it looks at the viewer
    blink: number(a.blink, 0, 1, undefined), mouth: number(a.mouth, 0, 1, undefined), grip: number(a.grip, 0, 1, undefined), feeling: a.feeling && numbers(a.feeling, 0, 1, 20),
    look: a.look && { yaw: number(a.look.yaw, -90, 90, 0), pitch: number(a.look.pitch, -60, 60, 0), much: number(a.look.much, 0, 1, 1) },
    eyes: a.eyes && { yaw: number(a.eyes.yaw, -45, 45, 0), pitch: number(a.eyes.pitch, -35, 35, 0) },
    expression: a.expression && numbers(a.expression, 0, 1),
    bones: a.bones && Object.fromEntries(Object.entries(a.bones).slice(0, 80).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [text(k, 80), [0, 1, 2].map((i) => number(v[i], -180, 180, 0))])),
  });
}
// Where the eyes of a flat picture look, see eyes.js: x and y from -1 to 1, and 0 is straight ahead. Without them they look as in the picture.
function cleanLooks(e) {
  if (!e || typeof e !== 'object') return undefined;
  const keys = (Array.isArray(e.keys) ? e.keys : []).slice(0, 24).map((k) => only({ t: number(k?.t, 0, MOST_SECONDS, 0), x: number(k?.x, -1, 1, undefined), y: number(k?.y, -1, 1, undefined), lid: number(k?.lid, 0, 1, 0) || undefined })).sort((a, b) => a.t - b.t);
  return keys.length || e.blinks ? only({ keys: keys.length ? keys : undefined, blinks: e.blinks === true || undefined }) : undefined;
}
const cleanShade = (s) => { const kept = only({ much: number(s.much, 0, 2, undefined), long: number(s.long, 0, 3, undefined), soft: number(s.soft, 0, 1, undefined) }); return Object.keys(kept).length ? kept : undefined; };
function cleanThing(t) {
  if (!id(t?.id) || !id(t.asset)) return null;
  const tall = number(t.tall, 0.02, 40, 1.7);
  return only({
    id: t.id, asset: t.asset, name: text(t.name, 60) || 'Something', tall, keys: cleanKeys(t.keys, tall), way: one(t.way, ['steady', 'smooth'], undefined), turn: t.turn === true || undefined,
    // slope: the ground below it rises to the right, in degrees, and it stands on it like that. yaw: how far it is turned in depth, its right side further
    // away. tip: how far its top leans back. shade: its shadow, much, long and soft compared with the others.
    slope: number(t.slope, -40, 40, 0) || undefined, yaw: number(t.yaw, -75, 75, 0) || undefined, tip: number(t.tip, -45, 45, 0) || undefined,
    shade: t.shade && cleanShade(t.shade),
    cap: cleanCap(t.cap), // the cap of its tank, which the app lays over its picture
    lean: number(t.lean, -180, 180, undefined), sway: t.sway && { much: number(t.sway.much, 0, 30, 1), every: number(t.sway.every, 0.3, 20, 4) },
    play: t.play && only({ speed: number(t.play.speed, 0.05, 8, undefined), loop: one(t.play.loop, LOOPS, undefined), from: number(t.play.from, 0, 600, undefined), wait: number(t.play.wait, 0, MOST_SECONDS, undefined), stride: number(t.play.stride, 0, 40, undefined) }),
    from: number(t.from, 0, MOST_SECONDS, undefined), to: number(t.to, 0, MOST_SECONDS, undefined),
    look: t.look && only({ bright: number(t.look.bright, -1, 1, undefined), warm: number(t.look.warm, -1, 1, undefined), much: number(t.look.much, 0, 1, undefined), shape: number(t.look.shape, 0, 1, undefined), wrap: number(t.look.wrap, 0, 1, undefined), haze: number(t.look.haze, 0, 1, undefined), soft: number(t.look.soft, 0, 5, undefined), facing: number(t.look.facing, -180, 180, undefined), asIs: t.look.asIs === true || undefined }),
    sound: typeof t.sound === 'boolean' ? t.sound : undefined, shadow: t.shadow === false ? false : undefined, mirror: number(t.mirror, 0, 1, undefined), sink: number(t.sink, 0, 1, undefined), grass: t.grass === true || undefined, rolls: one(t.rolls, [-1, 1], undefined), glides: t.glides === true || undefined,
    acts: cleanActs(t.acts), eyes: cleanLooks(t.eyes),
    ignores: t.ignores === true || undefined, // it doesn't turn along with the viewer
    flat: t.flat === true || undefined, // and whoever sits in it is seen as flat as its picture, also from the side, see towards.js
    loose: t.loose === true || undefined, // the app has put it there, before it knew how the camera of the film moves, see joinFilm
    by: id(t.by?.who) && t.by.who !== t.id ? { who: t.by.who, hand: one(t.by.hand, ['right', 'left'], 'right') } : undefined, // somebody has it in their hand
  });
}
// Nobody is there any more who has it, so it stands on the ground.
export const letGo = ({ by, ...t }) => ({ ...t, keys: t.keys.map(({ above, ...k }) => k) });
// What the viewer does in the scene, one thing after the other, and how they come into it, see you.js. start: where they stand in the beginning, and
// where they look, when a scene goes on from the one before, and has: what is in their hands then.
function cleanYou(y, seconds) {
  if (!y || typeof y !== 'object') return undefined;
  const seen = new Set();
  const does = (Array.isArray(y.does) ? y.does : []).slice(0, 40).map((a) => (id(a?.id) && !seen.has(a.id) && seen.add(a.id) && Object.hasOwn(DOES, a.what) ? only({
    id: a.id, what: a.what, thing: id(a.thing) ?? undefined, to: a.to && typeof a.to === 'object' ? { side: number(a.to.side, -60, 60, 0), far: number(a.to.far, -20, 78, 3) } : id(a.to) ?? undefined,
    spot: a.spot && { x: number(a.spot.x, 0, 1, 0.5), y: number(a.spot.y, 0, 1, 0.5) }, near: number(a.near, 0.3, 12, undefined), seconds: number(a.seconds, 0.2, 30, undefined), hand: one(a.hand, ['right', 'left'], undefined),
    at: one(a.at, ['feet', 'ahead', 'you', 'left', 'right', 'picture'], undefined), way: one(a.way, ['left', 'right', 'away', 'closer', 'road'], undefined), then: one(a.then, ['stays'], undefined), glance: a.glance === false ? false : number(a.glance, 0.3, 3, undefined), sees: a.what === 'walk' ? one(a.sees, ['hands'], undefined) : undefined, lid: number(a.lid, 0, 1, undefined),
    pace: number(a.pace, 0.4, a.what === 'drives' ? 12 : 3, undefined), wait: a.wait === false ? false : undefined, still: a.still === true || undefined, early: number(a.early, 0, 10, 0) || undefined, runs: (a.what === 'say' && a.runs === true) || undefined, upTo: a.what === 'say' ? number(a.upTo, 0, 1, undefined) || undefined : undefined,
  }) : null)).filter(Boolean);
  const has = only({ right: id(y.has?.right) ?? undefined, left: id(y.has?.left) ?? undefined });
  const start = y.start && only({ side: number(y.start.side, -60, 60, 0), far: number(y.start.far, -20, 78, 0), turn: number(y.start.turn, -180, 180, 0), yaw: number(y.start.yaw, -180, 180, undefined), pitch: number(y.start.pitch, -89, 89, undefined), since: number(y.start.since, 0, 3600, undefined), used: number(y.start.used, 0, 1, undefined) || undefined });
  // Their own car: which of its doors they sit at, and whether they have already got out.
  const car = y.car && typeof y.car === 'object' ? only({ side: one(y.car.side, ['right', 'left'], 'right'), out: y.car.out === true || undefined }) : undefined;
  // The scene after it may have begun at another moment of the film than the one at which this one ends now. Then wind and breath go a little slower or faster in
  // here. So much slower that it would look like slow motion is too much, and then the grass may rather jump a little.
  const runs = (number(y.until, 0, 3600, NaN) - (start?.since ?? 0)) / seconds;
  const until = runs >= 0.5 && runs <= 2 && Math.abs(runs - 1) * seconds > 0.02 ? y.until : undefined;
  const lands = ['yaw', 'pitch', 'used'].every((k) => Number.isFinite(y.lands?.[k])) ? { yaw: number(y.lands.yaw, -540, 540, 0), pitch: number(y.lands.pitch, -90, 90, 0), used: number(y.lands.used, 0, 1, 0) } : undefined;
  // From where to where the eyes are on a calm way that the scene before has begun, or the next one ends, see steady.js.
  const spot = (p) => (['x', 'y', 'z', 'yaw', 'pitch'].every((k) => Number.isFinite(p?.[k])) ? { x: number(p.x, -80, 80, 0), y: number(p.y, -3, 3, 0), z: number(p.z, -80, 80, 0), yaw: number(p.yaw, -540, 540, 0), pitch: number(p.pitch, -90, 90, 0) } : undefined);
  const ground = only({ from: spot(y.ground?.from), to: spot(y.ground?.to) });
  return only({ does, wait: number(y.wait, 0, 20, undefined), stay: number(y.stay, -0.6, 30, undefined), start, has: Object.keys(has).length ? has : undefined, car, until, lands, ground: Object.keys(ground).length ? ground : undefined });
}
// What is heard. The names of recordings are checked where they are put together, see src/composite/sound.js.
function cleanSound(s) {
  if (!s || typeof s !== 'object') return undefined;
  const hits = (Array.isArray(s.hits) ? s.hits : []).slice(0, 40).map((h) => (id(h?.id) && /^[a-z0-9-]{1,40}$/.test(h.name ?? '') ? only({ id: h.id, t: number(h.t, 0, MOST_SECONDS, 0), name: h.name, who: id(h.who) ?? undefined, loud: number(h.loud, 0, 3, undefined), to: number(h.to, 0, MOST_SECONDS, undefined) }) : null)).filter(Boolean);
  const kept = only({ place: s.place === 'own' || Object.hasOwn(PLACES, s.place ?? '') ? s.place : undefined, loud: number(s.loud, 0, 3, undefined), steps: Object.hasOwn(GROUNDS, s.steps ?? '') && s.steps !== 'grass' ? s.steps : undefined, hits: hits.length ? hits : undefined });
  return Object.keys(kept).length ? kept : undefined;
}
// The scene comes out of the dark, and goes into it at its end: in and out, both in seconds.
function cleanFade(f) {
  const kept = only({ in: number(f?.in, 0, 10, 0) || undefined, out: number(f?.out, 0, 10, 0) || undefined });
  return Object.keys(kept).length ? kept : undefined;
}
// How much of a scene is seen and heard at a moment, from 0 to 1.
export function shownAt({ fade, seconds }, t) {
  if (!fade) return 1;
  const part = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
  return Math.min(fade.in ? part(t / fade.in) : 1, fade.out ? part((seconds - t) / fade.out) : 1);
}
// The same place from other spots, see nearer.js. of: the view of the place for which they were painted, because with another one they don't fit.
function cleanNearer(list) {
  const kept = (Array.isArray(list) ? list : []).filter((n) => /^nearer-[\w-]+\.(png|webp)$/.test(n?.file ?? '')).slice(0, MOST_NEARER).map((n) => ({
    file: n.file, x: number(n.x, -60, 60, 0), y: number(n.y, -6, 6, 0), z: number(n.z, -20, 78, 0), yaw: number(n.yaw, -180, 180, 0), pitch: number(n.pitch, -89, 89, 0),
    fov: number(n.fov, 12, 120, VIEW.fov), width: number(n.width, 16, 8192, 832), height: number(n.height, 16, 8192, 1472), of: text(n.of, 200),
    ...(['left', 'right'].includes(n.on) && { on: n.on }), // it is the outermost one on that side, and goes on beyond its edge
    ...(['left', 'right'].includes(n.joins) && { joins: n.joins }), // it goes on beside that edge of the first picture, see joinsOf
    ...(n.above === false && { above: false }), // it gives no ground to the others, see above.js
  }));
  return kept.length ? kept : undefined;
}
export function cleanScene(s) {
  const blank = blankScene();
  if (!s || typeof s !== 'object') return blank;
  const b = s.background ?? {};
  const [v, l, c] = [s.view ?? {}, s.light ?? {}, s.camera ?? {}];
  const seen = new Set();
  const own = (x) => x && !seen.has(x.id) && seen.add(x.id);
  const sound = cleanSound(s.sound);
  const you = cleanYou(s.you, number(s.seconds, 1, MOST_SECONDS, blank.seconds));
  const fade = cleanFade(s.fade);
  const led = c.kind === 'led' ? cleanLed(c) : null;
  return {
    seconds: number(s.seconds, 1, MOST_SECONDS, blank.seconds),
    background: id(b.asset) ? only({ asset: b.asset, zoom: number(b.zoom, 1, 6, 1), x: number(b.x, 0, 1, 0.5), y: number(b.y, 0, 1, 0.5), from: number(b.from, 0, 600, undefined), speed: number(b.speed, 0.05, 8, undefined), loop: one(b.loop, LOOPS, undefined), wind: number(b.wind, 0, 1, undefined) || undefined, nearer: cleanNearer(b.nearer) })
      : { colour: /^#[0-9a-fA-F]{6}$/.test(b.colour) ? b.colour.toLowerCase() : blank.background.colour },
    // The horizon can be outside of the picture when somebody looks far down or up.
    view: { horizon: number(v.horizon, -1.5, 2.5, VIEW.horizon), eye: number(v.eye, 0.1, 40, VIEW.eye), fov: number(v.fov, 12, 110, VIEW.fov) },
    light: { side: number(l.side, -180, 180, LIGHT.side), high: number(l.high, 4, 88, LIGHT.high), ...Object.fromEntries(['shadow', 'blur', 'much', 'haze'].map((k) => [k, number(l[k], 0, 1, LIGHT[k])])), ...Object.fromEntries(['bright', 'warm'].map((k) => [k, number(l[k], -1, 1, 0)])), grain: number(l.grain, 0, 3, 1),
      // The viewer's own car can get more or less of it than everybody outside.
      ...(l.car && typeof l.car === 'object' && { car: { much: number(l.car.much, 0, 1, 0.65), bright: number(l.car.bright, -1, 1, 0) } }) },
    camera: led ?? only({ kind: one(c.kind === 'led' ? 'still' : c.kind, Object.keys(CAMERAS), 'still'), much: number(c.much, 0, c.kind === 'you' ? MOST_SWAY : 3, 1), hands: c.kind === 'you' && c.hands === 'drawn' ? 'drawn' : undefined, go: number(c.go, -4, 12, undefined), from: number(c.from, 0, MOST_SECONDS, undefined), to: number(c.to, 0, MOST_SECONDS, undefined), a: number(c.a, -45, 45, undefined), b: number(c.b, -45, 45, undefined), of: id(c.of) ?? undefined, tip: number(c.tip, -30, 30, undefined) || undefined,
      keys: Array.isArray(c.keys) ? c.keys.slice(0, 16).map((k) => ({ t: number(k?.t, 0, MOST_SECONDS, 0), ...Object.fromEntries([['x', 6], ['y', 6], ['z', 12], ['yaw', 60], ['pitch', 50], ['roll', 45]].map(([key, m]) => [key, number(k?.[key], -m, m, 0)])) })).sort((a, z) => a.t - z.t) : undefined }),
    things: (Array.isArray(s.things) ? s.things : []).slice(0, 24).map(cleanThing).filter(own).map((t, _, all) => (t.by && !all.some((x) => x.id === t.by.who) ? letGo(t) : t)),
    // What of the background stands in front of everybody who is further away than it: a picture of only that, where it is (box) and where it
    // touches the ground (foot), both in parts of the whole background. far: only when somebody has said it, otherwise its foot does.
    front: (Array.isArray(s.front) ? s.front : []).slice(0, 12).map((f) => (id(f?.id) && /^front-[\w-]+\.png$/.test(f.file ?? '') ? only({ id: f.id, file: f.file, name: text(f.name, 60) || 'In front', box: [0, 1, 2, 3].map((i) => number(f.box?.[i], 0, 1, i > 1 ? 1 : 0)), foot: { x: number(f.foot?.x, 0, 1, 0.5), y: number(f.foot?.y, 0, 1, 1) }, far: number(f.far, 0.35, 80, undefined) }) : null)).filter(own),
    ...(sound && { sound }), ...(you && { you }), ...(fade && { fade }),
  };
}

// The way of somebody's eyes, see led.js.
function cleanLed(c) {
  const eyes = (Array.isArray(c.eyes) ? c.eyes : []).slice(0, MOST_SECONDS * 24 + 1).map((e) => [6, 6, 12, 180, 89, 60].map((most, i) => number(e?.[i], -most, most, 0)));
  if (eyes.length < 2) return null;
  const hands = (Array.isArray(c.hands) ? c.hands : []).slice(0, 8).map((h) => ({ hand: one(h?.hand, ['right', 'left'], 'right'), how: 'wave', at: number(h?.at, 0, MOST_SECONDS, 0), to: number(h?.to, 0, MOST_SECONDS, 0) })).filter((h) => h.to > h.at);
  return only({ kind: 'led', of: id(c.of) ?? undefined, eyes, body: c.body === false ? false : undefined, hands: hands.length ? hands : undefined });
}

// How far away a part of the background stands: where its lowest point touches the ground. What goes on below the picture is at least as near as
// the lowest ground that is seen, and what hangs down from above, such as a branch, is near too.
export function farOf(f, { background, view }, size, aspect = 9 / 16) {
  if (f.far !== undefined) return f.far;
  const [x, y, w, h] = cropOf(background, size, aspect);
  const low = (f.foot.y - y) / h;
  if (low < view.horizon + 0.01 && f.box[1] <= y + 0.01) return 2;
  return toGround(view, (f.foot.x - x) / w, Math.min(1, low), aspect).far;
}

const MOST_STANDS = 8; // things that stand at a place by themselves, see stands.js
// What else is known about its place: further pictures of it, those of this scene and those that came with the place, the road through it, what stands there, and how its picture
// goes on beyond its left edge. All of that only fits the place as it was seen when it was measured, see viewKey.
function beyond(video, scene, back, at) {
  const key = viewKey(scene);
  const [own, came] = [scene.background.nearer, back?.nearer].map((list) => (list ?? []).filter((n) => n.of === key));
  const list = [
    ...own.map((n) => ({ ...n, url: `/files/${video.id}/media/${n.file}` })),
    ...came.map((n) => ({ ...n, url: at(back.id, n.file), ...(n.front && { front: { ...n.front, url: at(back.id, n.front.file) } }) })),
  ].slice(0, MOST_NEARER);
  const stands = (back?.stands ?? []).filter((x) => x.of === key).slice(0, MOST_STANDS).map((x) => ({ ...x, url: at(back.id, x.file) }));
  return { nearer: list.length ? list : undefined, ...(back?.road?.of === key && { road: back.road }), ...(stands.length && { stands }), ...(back?.edges?.of === key && { edges: back.edges }) };
}
// The scene as the drawing needs it: with the addresses of its files. video: { id, kit }
// older: with the head as it was moved before clips said where they end. Only for whoever wants to know where such a clip ends, see src/composite/begins.js.
export function planOf(video, scene, { older = false } = {}) {
  const kit = video.kit ?? {};
  const at = (asset, file) => `/files/${video.id}/kit/${asset}/${file}`;
  const show = (a) => ({ ...a, urls: { original: at(a.id, a.shown ?? a.whole ?? a.original[0].file), ...(a.made && { frames: at(a.id, a.made.file), list: at(a.id, a.made.list) }), ...(a.layers && { who: at(a.id, a.layers.who.file), in: at(a.id, a.layers.in.file) }) } });
  const back = kit[scene.background.asset];
  const things = scene.things.filter((t) => kit[t.asset]);
  // Along with the camera of the film, once the app knows its way. Until then the camera stands still.
  const along = scene.camera.kind === 'film' ? alongFilm(scene, back) ?? { camera: { kind: 'still' } } : null;
  const plan = {
    seconds: scene.seconds, view: scene.view, light: scene.light, camera: scene.camera, ...along, things, ...(scene.sound && { sound: scene.sound }), ...(scene.fade && { fade: scene.fade }), ...(older && { older }),
    assets: Object.fromEntries([...new Set(things.map((t) => t.asset))].map((key) => [key, show(kit[key])])),
    background: !back ? { kind: 'colour', colour: scene.background.colour ?? '#7d8790' } : { ...scene.background, kind: back.made ? 'film' : 'picture', width: back.width, height: back.height, ...(back.made ? { list: at(back.id, back.made.list), frames: at(back.id, back.made.file), loop: scene.background.loop ?? back.loop ?? 'once', moves: (!!back.way && movesItself(back.way, scene.background)) || undefined, ...(back.speaks && { speaks: true, hushed: !!back.hushed }) } : { url: show(back).urls.original }), ...beyond(video, scene, back, at) },
    front: !back || back.made ? [] : (scene.front ?? []).map((f) => ({ ...f, far: farOf(f, scene, [back.width, back.height]), url: `/files/${video.id}/media/${f.file}` })),
  };
  if (along?.view) plan.things = things.map((t) => (kit[t.asset].kind === 'model' ? t : { ...t, faces: facesOf(plan, t) }));
  if (scene.camera.kind === 'led') return scene.camera.body === false ? plan : { ...plan, you: leadOf(plan, bodyFor(plan.view)) };
  if (scene.camera.kind !== 'you') return plan;
  // What the viewer does there is played through once. What it does to the things is worked into them, so everybody who draws or hears them knows it.
  const you = tell({ ...plan, you: scene.you ?? { does: [] } });
  return { ...plan, you, things: things.map((t) => ({ ...t, ...you.changes[t.id] })) };
}

// Somebody new in a scene: where there is room, at the size they really have, and not in the middle of somebody else. film: what is known about the film
// in the background, for a scene that goes along with its camera.
export function placeNew(scene, asset, { aspect = 9 / 16, name, film = null } = {}) {
  const { view } = scene;
  const tall = asset.tall ?? 1.7;
  const [wide, deep] = [widthOf(asset, tall), asset.figure ? widthOf(asset, tall, 90) : 0];
  // About as large as one would look at them: a bit more than a third of the picture, but standing on ground that can be seen.
  const wanted = Math.max(highAt(view, tall, 1) / 0.38, highAt(view, wide, 1) / aspect / 0.55) + deep / 2;
  const least = toGround(view, 0.5, 0.95, aspect).far + deep / 2;
  // Not almost at the horizon, unless it is so wide that it needs the room.
  const most = Math.max(toGround(view, 0.5, Math.min(0.97, view.horizon + 0.12), aspect).far + deep, highAt(view, wide, 1) / aspect / 0.9 + deep / 2);
  const far = clamp(wanted, least, Math.max(least, most));
  // Beside whoever is there already, and as far as it goes with all of itself in the picture.
  const taken = scene.things.map((t) => ({ side: t.keys[0].side, half: t.tall * 0.2 }));
  const room = Math.max(0, (0.46 * aspect * (far - deep / 2)) / highAt(view, 1, 1) - wide / 2);
  const free = (x) => Math.min(9, ...taken.map((t) => Math.abs(t.side - x) - t.half));
  const side = [0, -0.4, 0.4, -0.7, 0.7, -1, 1].map((x) => x * room).sort((a, b) => free(b) - free(a))[0];
  const round = (v) => Math.round(v * 100) / 100;
  const along = film ? alongFilm(scene, film, aspect) : null;
  const spot = along ? goodSpot(along, scene.seconds, { tall, wide, deep, others: scene.things }, aspect) : { side: taken.length ? side : 0, far };
  let n = 1;
  while (scene.things.some((t) => t.id === `t${n}`)) n += 1;
  return { id: `t${n}`, asset: asset.id, name: name ?? asset.from?.name ?? asset.name, tall, keys: [{ t: 0, side: round(spot.side), far: round(spot.far) }], ...(film && !film.way && scene.camera.kind === 'film' && { loose: true }), ...((asset.wheels?.length || asset.figure?.can.roll) && { rolls: 1 }), ...(asset.figure && { acts: usualActs(asset.figure) }), ...(asset.eyes?.length && { eyes: { blinks: true } }), ...(asset.last ?? {}) };
}
// From now on along with the camera of its film, see goAlong in along.js. Whoever the app has put there itself, before it knew how that moves, and nobody
// has moved since, gets a place that fits it.
export function joinFilm(scene, kit, aspect = 9 / 16) {
  const film = kit[scene.background.asset];
  const next = goAlong(scene, film, aspect);
  if (next === scene || !next.things.some((x) => x.loose)) return next;
  const here = next.things.filter((x) => !x.loose);
  for (const x of next.things) if (x.loose) here.push({ ...x, ...(kit[x.asset] && { keys: placeNew({ ...next, things: here }, { ...kit[x.asset], tall: x.tall }, { aspect, film }).keys }) });
  return { ...next, things: next.things.map((x) => { const { loose, ...y } = here.find((h) => h.id === x.id); return y; }) };
}
// What somebody out of a 3D file does before anybody has chosen: the movement of the file, or standing there. And which one it has for walking.
export function usualActs({ clips = [], moves = [], can = {} }) {
  const called = (what) => clips.find((c) => what.test(c.label ?? c.name))?.name;
  const walk = called(/\bwalk/i) ?? called(/\b(run|jog)/i) ?? moves.find((m) => m === 'Walks');
  const others = clips.filter((c) => !/walk|run|jog|t.?pose|bind/i.test(c.label ?? c.name));
  const clip = called(/\b(idle|stand|breath)/i) ?? (clips.length === 1 && others.length ? others[0].name : moves.includes('Stands') ? 'Stands' : (others[0] ?? clips[0])?.name);
  return { ...(clip && { clip }), ...(walk && { walk }), ...((walk || can.roll) && { turns: true }) };
}
