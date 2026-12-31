// The automatic checks of an episode. They look at the real positions of everybody on every checked moment, so a fault is
// found before a single big picture is drawn. A check never changes anything; it says which shot, when, and what is wrong.
import * as THREE from 'three';
import { SOLE } from './people.js';
import { PARKED, inCar } from './places.js';
import { ground } from './town.js';
import { tooAlike } from './camera.js';
import { CAPTION, drawCaption } from './captions.js';
import { DANCES, MANNER, MOVES } from './moves.js';
import { FEELINGS } from './faces.js';
import { THINGS } from './things.js';
import { TRICKS } from './animals.js';

// In these moves the feet are meant to leave the ground, or the person is not standing at all.
const LOOSE = new Set([
  'sky-fall',
  'sky-snack',
  'falling',
  'trip',
  'slip',
  'faint',
  'get-up',
  'lie-flat',
  'lie-back',
  'rofl',
  'jump',
  'cheer',
  'dance',
  'run',
  'panic',
  'sit',
  'stand-up',
  'drive',
  'transform',
  'flinch',
  'wail',
  'cower',
  'gasp',
  'climb',
  'dive',
  'launch',
  'dangle',
  'slow-no',
  'beg',
  'row',
  'lean-out',
]);
// Whoever does this may well be on top of a car, or go right through one.
const ON_CARS = new Set(['sky-fall', 'sky-snack', 'falling', 'dangle', 'drive', 'dive', 'launch', 'climb', 'transform']);
const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const corner = [
  [-0.3, 0.48],
  [0.3, 0.48],
  [-0.3, -0.34],
  [0.3, -0.34],
];
const V = new THREE.Vector3();
const joints = (person) => ['chest', 'head', 'handR', 'handL'].map((n) => person.J[n].getWorldPosition(new THREE.Vector3()));
const lowest = (person) => Math.min(...['R', 'L'].map((q) => person.J[`foot${q}`].getWorldPosition(V).y));
const sole = (person, side) => corner.map(([x, z]) => person.J[`foot${side}`].localToWorld(V.set(x, -SOLE, z)).toArray());

// Names the engine doesn't know. It would quietly show somebody who just stands there, or a paper bag instead of the thing.
function strangeNames(shot, say) {
  const know = (list, name, what) => {
    for (const n of [name].flat()) if (n !== undefined && !list.includes(n)) say(`there is no ${what} called "${n}"`);
  };
  const moves = [...Object.keys(MOVES), ...Object.keys(MANNER)];
  const feelings = Object.keys(FEELINGS);
  const held = (list) => [list || []].flat().forEach((h) => know(THINGS, typeof h === 'string' ? h : h.kind, 'thing'));
  for (const p of [...(shot.people || []), ...(shot.crowds || [])]) {
    held(p.hold);
    for (const b of [p, ...(p.beats || [])]) {
      know(moves, b.do, 'move');
      know(moves, b.top, 'move');
      know(moves, b.arms, 'move');
      know(feelings, b.feel, 'face');
      know(Object.keys(DANCES), b.o?.style, 'dance');
    }
  }
  for (const a of [...(shot.animals || []), ...(shot.flocks || [])]) {
    const kind = a.kind || a.of || 'goose';
    held(a.hold);
    for (const b of [a, ...(a.beats || [])]) know(Object.keys(TRICKS[kind] || {}), b.do, `trick of a ${kind}`);
  }
  for (const t of shot.things || []) know(THINGS, t.kind, 'thing');
}

export function checkEpisode(episode, { every = 3, only = null } = {}) {
  const found = [];
  const say = (shot, at, kind, what, bad = 1) => {
    const same = found.find((f) => f.shot === shot && f.kind === kind && f.who === what.who);
    if (same) {
      if (bad > same.bad) Object.assign(same, { at: round(at), text: what.text, bad });
      same.times += 1;
    } else found.push({ shot, at: round(at), kind, who: what.who, text: what.text, bad, times: 1 });
  };
  const { plan, fps } = episode;
  plan.shots.forEach((shot, i) => {
    if (only && !only.includes(i + 1)) return;
    strangeNames(shot, (text) => say(i + 1, shot.from, 'unknown name', { who: text, text }, 2));
    const set = episode.setOf(i);
    const first = Math.ceil(shot.from * fps);
    const last = Math.ceil(shot.to * fps) - 1;
    const main = [shot.camera?.focus, shot.camera?.on].flat().filter((id) => typeof id === 'string' && set.actors.has(id));
    const ago = shot.continues && i ? episode.setOf(i - 1) : null;
    // Two lines of one take: nobody jumps, vanishes or is suddenly there when the second one begins.
    if (ago) {
      for (const [id, a] of ago.actors) {
        const b = set.actors.get(id);
        const size = a.spec.extra ? 0.5 : 1;
        if (!b && a.spec.gone === undefined)
          say(i + 1, shot.from, 'take', { who: id, text: `${id} is gone in the middle of a take` }, size);
        if (!b || a.animal || a.away || LOOSE.has(a.doing(ago.long)) || LOOSE.has(b.doing(0))) continue;
        a.show(ago.long - 1 / fps, null);
        const was = joints(a.person);
        b.show(0, null);
        const far = Math.max(...joints(b.person).map((p, n) => p.distanceTo(was[n]) * (n < 2 ? 1 : 0.5)));
        if (far > 0.45)
          say(
            i + 1,
            shot.from,
            'take',
            { who: id, text: `${id} jumps in the middle of a take (${a.doing(ago.long)}, ${b.doing(0)})` },
            size,
          );
      }
      for (const [id, b] of set.actors)
        if (!ago.actors.has(id) && b.spec.appear === undefined)
          say(i + 1, shot.from, 'take', { who: id, text: `${id} is suddenly there in the middle of a take` }, b.spec.extra ? 0.5 : 1);
    }
    const before = new Map();
    const latest = new Map();
    const jumped = new Map(); // who is in the air, or was a moment ago in the same take
    if (ago) for (const [id, a] of ago.actors) if (LOOSE.has(a.doing(ago.long))) jumped.set(id, 0);
    let seen = 0;
    let hidden = 0;
    for (let f = first; f <= last; f += every) {
      const t = f / fps;
      const k = t - shot.from;
      const spots = [];
      for (const a of set.actors.values()) {
        if (a.animal || a.away) continue;
        a.show(k, null);
        const move = a.doing(k);
        const held = a.spec.at?.length > 2;
        const floor = held ? a.spec.at[1] : shot.place ? 0 : null;
        const chest = a.person.J.chest.getWorldPosition(new THREE.Vector3());
        spots.push([a, chest, move]);
        // Nobody stands as still as a photo, and nobody is suddenly somewhere else.
        const body = joints(a.person);
        const old = latest.get(a.id);
        const still = old && body.every((p, n) => p.distanceTo(old.body[n]) < 0.006);
        latest.set(a.id, { chest, move, body: still ? old.body : body, since: still ? old.since : k });
        if (still && k - old.since > 1.2)
          say(i + 1, t, 'frozen', { who: a.id, text: `${a.id} is as still as a photo (${move})` }, a.spec.extra ? 0.2 : 0.7);
        const far = old ? chest.distanceTo(old.chest) : 0;
        if ((far * fps) / every > 24 && !LOOSE.has(move) && !LOOSE.has(old.move))
          say(i + 1, t, 'sudden jump', { who: a.id, text: `${a.id} is suddenly ${round(far / 2, 1)} m further on (${move})` }, 1);
        if (LOOSE.has(move) || a.spec.steady === false || a.spec.lift || a.spec.rides) {
          before.delete(a.id);
          jumped.set(a.id, k);
          continue;
        }
        if (k - (jumped.get(a.id) ?? -9) < 0.35) continue; // still coming down
        // Feet on the ground: not under it, not above it, and not sliding while they carry somebody.
        const feet = ['R', 'L'].map((q) => sole(a.person, q));
        const gaps = feet.map((c) => Math.min(...c.map((p) => p[1] - (floor ?? ground(p[0], p[2])))));
        const low = Math.min(...gaps);
        const size = a.spec.extra ? 0.5 : 1;
        if (low > 0.07)
          say(i + 1, t, 'floating', { who: a.id, text: `${a.id} floats ${round(low * 50, 0)} cm above the ground (${move})` }, low * size);
        if (low < -0.09)
          say(i + 1, t, 'sinking', { who: a.id, text: `${a.id} is ${round(-low * 50, 0)} cm in the ground (${move})` }, -low * size);
        const was = before.get(a.id);
        if (was && was.move === move)
          feet.forEach((c, n) => {
            if (Math.abs(gaps[n]) > 0.03 || Math.abs(was.gaps[n]) > 0.03) return;
            const steps = c.map((p, m) => Math.hypot(p[0] - was.feet[n][m][0], p[2] - was.feet[n][m][2]));
            const slide = Math.min(...steps) / (every / fps);
            if (slide > 0.45)
              say(
                i + 1,
                t,
                'sliding',
                { who: a.id, text: `a foot of ${a.id} slides over the ground (${move}, ${round(slide * 0.5, 1)} m a second)` },
                slide * size * 0.3,
              );
          });
        before.set(a.id, { move, feet, gaps });
      }
      // Nobody stands inside somebody else.
      for (let x = 0; x < spots.length; x += 1)
        for (let y = x + 1; y < spots.length; y += 1) {
          const [[a, p], [b, q]] = [spots[x], spots[y]];
          if (Math.abs(p.y - q.y) > 2) continue;
          const room =
            0.5 * ((a.person.look.wide ?? 1) * (a.person.look.size ?? 1) + (b.person.look.wide ?? 1) * (b.person.look.size ?? 1));
          const gap = Math.hypot(p.x - q.x, p.z - q.z);
          if (gap < room)
            say(
              i + 1,
              t,
              'collision',
              { who: [a.id, b.id].sort().join('+'), text: `${a.id} and ${b.id} stand in each other` },
              (room - gap) * (a.spec.extra && b.spec.extra ? 0.4 : 1),
            );
        }
      // Nobody stands in a car, unless they sit in it or lie on it.
      const cars = [...set.cars]
        .filter(([, c]) => c.y < 1.5) // Grandma may be carrying it
        .map(([id, c]) => {
          const p = c.path.at(k);
          return [id, c.spec.kind || 'hatch', [p.x, p.z], c.turnAt(p)];
        });
      if (!shot.place) for (const [kind, , x, z, face] of PARKED) cars.push(['a parked car', kind, [x, z], (face * Math.PI) / 180]);
      for (const [a, p, move] of spots) {
        if (a.spec.rides || ON_CARS.has(move)) continue;
        for (const [id, kind, at, turn] of cars) {
          const deep = inCar(p.x, p.z, kind, at, turn);
          if (deep > 0.1 && lowest(a.person) < 0.9)
            say(i + 1, t, 'in a car', { who: `${a.id}+${id}`, text: `${a.id} stands inside ${id} (${move})` }, a.spec.extra ? 0.5 : 1.2);
        }
      }
      // The face the shot is about has to be in the picture, and no caption may lie over it.
      if (main.length) {
        seen += 1;
        const faces = episode.facesAt(t);
        const face = faces.find((x) => x.id === main[0]);
        if (!face || face.left < -0.06 || face.right > 1.06 || face.top < -0.06 || face.bottom > 1) hidden += 1;
        const box = caption(episode, t);
        if (box)
          for (const x of faces)
            if (
              x.weight >= 1 &&
              Math.min(x.bottom, box.bottom) - Math.max(x.top, box.top) > (x.bottom - x.top) * 0.18 &&
              Math.min(x.right, box.right) - Math.max(x.left, box.left) > (x.right - x.left) * 0.25
            ) {
              say(i + 1, t, 'caption over face', { who: x.id, text: `the words "${box.text}" cover the face of ${x.id}` }, 0.5);
            }
      }
    }
    if (seen && hidden / seen > 0.45)
      say(
        i + 1,
        shot.from,
        'face not seen',
        {
          who: main[0],
          text: `${main[0]} is the subject, but the face is outside the picture ${Math.round((100 * hidden) / seen)}% of the time`,
        },
        0.6,
      );
    // Is something in front of the camera?
    if (main.length)
      for (const part of [0.25, 0.75]) {
        const k = part * set.long;
        const view = set.view(k);
        const actor = set.actors.get(main[0]);
        actor.show(k, null);
        const head = actor.person
          ? actor.person.J.head.localToWorld(new THREE.Vector3(0, 0.66 * actor.person.S.head, 0))
          : new THREE.Vector3(...actor.spot(k).at);
        const eye = new THREE.Vector3(...view.eye);
        const ray = new THREE.Raycaster(eye, head.clone().sub(eye).normalize(), 0.3, eye.distanceTo(head) - 1.1);
        set.town.root.updateMatrixWorld(true);
        const hits = ray
          .intersectObject(set.town.root, true)
          .filter((h) => h.object.visible && !h.object.material.transparent && h.object.name !== 'sky');
        if (hits.length)
          say(
            i + 1,
            shot.from + k,
            'camera blocked',
            {
              who: main[0],
              text: `something of the town stands between the camera and ${main[0]}, ${round(hits[0].distance, 1)} in front of it`,
            },
            0.8,
          );
      }
    if (i && !shot.continues && tooAlike(plan.shots[i - 1].camera, shot.camera))
      say(i + 1, shot.from, 'same angle', { who: '', text: 'the camera stands almost where it stood in the shot before' }, 0.4);
    if (shot.to - shot.from > 4.2 && ![shot.camera?.then || []].flat().length)
      say(i + 1, shot.from, 'long shot', { who: '', text: `${round(shot.to - shot.from, 1)} seconds without a new view` }, 0.3);
  });
  // Captions: inside the part of the screen that apps leave free, and long enough on screen to read.
  for (const g of episode.groups) {
    const text = g.words.map((w) => w.text).join(' ');
    const i = g.shot + 1;
    if (only && !only.includes(i)) continue;
    const box = caption(episode, g.words[g.words.length - 1].start + 0.01);
    if (box && (box.top < CAPTION.safe.top - 0.03 || box.bottom > CAPTION.safe.bottom + 0.035))
      say(i, g.start, 'caption outside', { who: text, text: `"${text}" is outside the safe part of the screen` }, 0.6);
    if (g.words.length > 5) say(i, g.start, 'caption long', { who: text, text: `"${text}" is ${g.words.length} words` }, 0.3);
    if (g.end - g.start < 0.16)
      say(i, g.start, 'caption short', { who: text, text: `"${text}" is on screen for ${round(g.end - g.start)} s` }, 0.2);
  }
  return found.sort((a, b) => b.bad - a.bad).map((f) => ({ ...f, bad: round(f.bad) }));
}
// The same for one part of an episode while the app draws it, short enough to be kept with the clip. from, to: seconds. It looks ten times a
// second.
// moments: how many were looked at. found: see above. doubles: somebody who is in a shot more than once, which can be a joke of the story.
export function measurePart(episode, { from, to, every = Math.max(1, Math.round(episode.fps / 10)) }) {
  const only = episode.plan.shots.flatMap((s, i) => (s.from < to - 0.02 && s.to > from + 0.02 ? [i + 1] : []));
  let moments = 0;
  const doubles = [];
  for (const n of only) {
    const shot = episode.plan.shots[n - 1];
    moments += Math.ceil((Math.ceil(shot.to * episode.fps) - Math.ceil(shot.from * episode.fps)) / every);
    const times = new Map();
    for (const a of episode.setOf(n - 1).actors.values())
      if (a.person && !a.spec.extra && !a.away) times.set(a.spec.who, (times.get(a.spec.who) ?? 0) + 1);
    for (const [who, many] of times) if (many > 1) doubles.push({ at: round(shot.from), who, times: many });
  }
  return { moments, found: checkEpisode(episode, { every, only }), doubles };
}
const paper = typeof document === 'undefined' ? null : document.createElement('canvas');
function caption(episode, t) {
  const [W, H] = episode.size;
  if (paper.width !== W) {
    paper.width = W;
    paper.height = H;
  }
  const i = episode.shotAt(t);
  return drawCaption(paper.getContext('2d'), episode.groups, t, { W, H, y: episode.captionAt(i) });
}
