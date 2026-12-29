// The pictures that a film in one take goes through when the viewer walks up to the hero, see one-take.js. Every part ends on one of
// them, and they are painted before anything is filmed, each out of the one before: the first picture seen from close by, the surprise, the
// can, the smile, and the wave goodbye in the first picture again. So the place, the car and the hero are the same in all of them, somebody
// can look at them first, and the video model never has to make up how something looks.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { asBefore, canWatch, peopleIn, watchClip } from './clip-check.js';
import { EXACT, quiet, topOf } from './film.js';
import { heroOf } from './library.js';
import { mediaDir } from './media.js';
import { aimPrompt, castOf } from './one-take-story.js';
import { canAlone, prepareRefs, wholeOf } from './parts.js';
import { colourLike, keepHead, keepPlace } from './pixels.js';
import { fingerprint } from './storyboard.js';
import { TRIES } from './tries.js';
import { FFMPEG, run } from './video.js';

export const PICTURE = { width: 1008, height: 1792 };
const { width: W, height: H } = PICTURE;
const at = (project, file) => path.join(mediaDir(project.id), file);
const has = (project, file) => !!file && fs.existsSync(at(project, file));
const near = (v, least, most) => Math.min(most, Math.max(least, v));

// ---------- Looking at a painted picture ----------
// A painted picture next to the one that it was painted on, or null when nothing can look at them here. hero: see watchClip.
export const compare = (project, frame, file, hero, more) => watchClip({ pictures: [frame, file].map((f) => at(project, f)), hero, covered: true, ...more });
// Whether the painted hero has the film's face, and the head from the film on the painted body, if it fits.
export const sameFace = ({ frames }) => { const [a, b] = frames.map((f) => peopleIn(f)[0]?.other ?? 0); return b < asBefore(a); };
export const putBack = (project, file, frame, { frames }) => keepHead(at(project, file), at(project, frame), at(project, file), peopleIn(frames[0])[0], PICTURE);
const samePlace = (seen) => (seen.frames[1].place ?? 1) >= 0.8;
// Somebody in the same spot and the same place, in the clothes that the hero should wear, and nobody else.
export function looksRight(seen) {
  const [before, now] = seen.frames.map((f) => peopleIn(f));
  if (now.length > Math.max(1, before.length) || !samePlace(seen)) return false;
  // Not every face is one that the finder knows. Only one that was there before must not be missing.
  if (!before.length || !now.length) return !before.length;
  const [a, b] = [before[0], now[0]];
  const moved = Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
  return moved < 0.12 && b.h / a.h > 0.7 && b.h / a.h < 1.4 && (b.wears ?? 0) < 1;
}

// The can alone: cut out of the person's own picture, or the app's drawing.
const CAN_ALONE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'can.png');
export async function canPicture(project) {
  const drawn = 'can-drawing.png';
  const own = await canAlone(project);
  if (!own && !has(project, drawn)) fs.copyFileSync(CAN_ALONE, at(project, drawn));
  return (await prepareRefs(project, [own?.file ?? drawn], 1))[0];
}

// ---------- Closer ----------
// How large the hero's face is when the viewer stands in front of him, as a part of the picture's height, and where its middle is then.
// Much further enlarged, too little would be left to paint on.
const CLOSE = { face: 0.205, x: 0.47, y: 0.36, least: 1.3, most: 2.4 };
// How much closer the camera creeps while only the look on the face changes. A clip in which the camera moves flows much better.
const CREEP = 1.07;

// Where the hero's face is in a picture, { x, y, w, h } as parts of it, or null.
const faceIn = async (project, file) => {
  const seen = await watchClip({ pictures: [at(project, file)], hero: at(project, file) });
  return seen && (peopleIn(seen.frames[0])[0] ?? seen.hero);
};
// A part of a picture, as large as the whole. at: where the middle of the face comes to lie. Returns the file.
async function closer(project, file, { face, zoom, x, y }) {
  const [w, h] = [1 / zoom, 1 / zoom];
  const [left, top] = [near(face.x + face.w / 2 - x * w, 0, 1 - w), near(face.y + face.h / 2 - y * h, 0, 1 - h)];
  const name = `closer-${fingerprint(file, zoom, left, top)}.png`;
  if (!has(project, name)) {
    const [wide, high] = [W * zoom, H * zoom].map((v) => Math.round(v / 2) * 2);
    await run(FFMPEG(), [...quiet, '-i', at(project, file), '-vf', `scale=${wide}:${high}:force_original_aspect_ratio=increase:${EXACT},crop=${wide}:${high},crop=${W}:${H}:${Math.round(left * wide)}:${Math.round(top * high)},setsar=1,unsharp=7:7:${(0.35 * (zoom - 1)).toFixed(2)}:7:7:0`, '-frames:v', '1', at(project, name)]);
  }
  return name;
}

// ---------- Painting ----------
// The hero in the person's own picture. Of somebody who sits in a car only the upper half, because a model that sees legs paints them.
export async function heroPicture(project, seated) {
  const star = heroOf(project);
  const whole = star && !star.person ? await wholeOf(project) : null;
  if (whole && seated) {
    const half = `half-${fingerprint(whole)}.png`;
    if (!has(project, half)) await topOf(at(project, whole), at(project, half), 0.56);
    return half;
  }
  const own = whole ?? star?.pictures.find((f) => has(project, f));
  return own && !star.person ? whole ?? (await prepareRefs(project, [own], 1))[0] : null;
}

// The picture that a part goes through at its end.
//   part    the part, see storyOf. ends: 'enlarged', 'look', 'thing' or 'first'
//   from    what it goes on from: the first picture of the film, without the viewer's hand, or the picture of the part before
//   brings  whether the viewer has a can for the hero
// Returns { file, base, made }: file is null when none came out right. Then base, on which it was to be painted, is what the next picture
// goes on from, and the clip has to end without one. Seen from close by, base itself will do: it is right, only not as sharp.
export async function paintAim({ project, part, from, brings, paint, tell, seed }) {
  const who = castOf(project).name ?? 'your hero';
  const enlarged = part.ends === 'enlarged';
  const face = await faceIn(project, from);
  // Without a face, such as an animal's, it is only as much closer as looks right for nearly everybody.
  const spot = face ?? { x: 0.35, y: 0.32, w: 0.3, h: CLOSE.face / 1.5 };
  const zoom = enlarged ? near(CLOSE.face / spot.h, CLOSE.least, CLOSE.most) : part.ends === 'look' ? CREEP : 1;
  const base = await closer(project, from, { face: spot, zoom, x: enlarged ? CLOSE.x : spot.x + spot.w / 2, y: enlarged ? CLOSE.y : spot.y + spot.h / 2 });

  const [can, own] = [brings && part.holds && part.ends !== 'look' ? await canPicture(project) : null, enlarged ? await heroPicture(project, part.seated) : null];
  const refs = [base, ...(can ? [can] : []), ...(own ? [own] : [])];
  const prompt = aimPrompt(project, part.id, { brings, hero: !!own });
  const what = { enlarged: `${who} from close by`, look: `the look on ${who}'s face`, thing: `how ${who} holds the can`, first: `how ${who} waves goodbye` }[part.ends];
  for (let n = 0; n < TRIES; n += 1) {
    const raw = `aim-raw-${part.id}-${Date.now()}.png`;
    const made = await paint(n ? `Painting ${what} once more, because the last picture was not right` : `Painting ${what}`, { prompt, from: refs, seed: seed + n, ...PICTURE }, raw);
    tell('Looking at the picture');
    const file = raw.replace('-raw', '');
    if (await settle({ project, part, raw, file, base, holds: !!can })) return { file, base, made };
  }
  return { file: enlarged ? base : null, base, made: null };
}

// Keeps from a painted picture only what should be new in it, and says whether that came out right.
async function settle({ project, part, raw, file, base, holds }) {
  const [painted, below, target] = [raw, base, file].map((f) => at(project, f));
  // The model likes to turn a red evening into a bright day, so the light and the colours come from the picture before. Seen from another
  // spot, those of one thing would land on another.
  const view = canWatch() ? await compare(project, base, raw, below) : null;
  if (view && !samePlace(view)) return false;
  // From close by, everything is painted anew, because everything has to get sharp. Nothing large is new there, so the light can come from
  // nearer. Later only the hero and the can are new.
  await colourLike(painted, below, target, PICTURE, part.ends === 'enlarged' ? 0.12 : 0.25);
  if (part.ends === 'thing' || part.ends === 'first') {
    const face = view && peopleIn(view.frames[0])[0];
    if ((await keepPlace(target, below, target, { face, size: PICTURE })).share > 0.6) return false; // hardly anything is still the place
  }
  if (!canWatch()) return true;
  const seen = await compare(project, base, file, below, { ...(holds && { dressed: below, chest: false, last: target }) });
  if (!seen) return true;
  if (!looksRight(seen)) return false;
  if (part.ends === 'look') {
    if (seen.frames[1].moves < SAME_LOOK || !similar(seen)) return false;
    // Nothing but the head is new. On a body that was painted again as well, the can or the sleeves would change a little.
    const [now] = peopleIn(seen.frames[1]);
    if (now) await keepHead(below, target, target, now, PICTURE);
    return true;
  }
  if (holds && seen.frames[1].there === undefined) return false;
  // A small face says little about how it looks from close by. Whoever looks at the picture sees that better.
  if (part.ends !== 'thing') return part.ends === 'enlarged' || similar(seen);
  return sameFace(seen) || putBack(project, file, base, seen);
}
// When the most that changes in a picture is less than this, in levels, the look on the face is still the one from before.
const SAME_LOOK = 9;
// A new look alone takes the face up to 1.25 away from the one before, and somebody looks at every picture before anything is filmed. So
// only what is clearly somebody else is painted again.
const similar = ({ frames }) => (peopleIn(frames[1])[0]?.other ?? 0) < 1.5;
