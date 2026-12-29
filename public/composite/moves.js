// Where everything in a scene is at a moment, and from where it is seen. Only numbers, no drawing, so the app, the page and the tests all go by
// the same ones.
//
// The world is measured in metres: side to the right of the viewer, far away from them, above the ground. The view says where the ground would
// end in the picture (horizon, 0 at the top and 1 at the bottom), how high the eyes are, and how wide they see. That is enough to know how large
// somebody is at every spot: whoever goes further away gets smaller by himself.
export const RAD = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const soft = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
export const NEAR = 0.35; // nothing comes closer than that, in metres
export const FAR = 80; // where the ground ends and the background stands

// How many picture heights one metre is at one metre away.
export const focal = (view) => 0.5 / Math.tan((view.fov * RAD) / 2);

// ---------- Between the world and the picture ----------
// Both from 0 to 1, from the top left. aspect: width by height.
export const toPicture = (view, { side, far, above = 0 }, aspect) => ({ x: 0.5 + (focal(view) * side) / (far * aspect), y: view.horizon + (focal(view) * (view.eye - above)) / far });
// The spot on the ground below a point of the picture. Above the horizon there is no ground, so that gives the furthest one.
export function toGround(view, x, y, aspect) {
  const down = Math.max(y - view.horizon, (focal(view) * view.eye) / FAR);
  const far = clamp((focal(view) * view.eye) / down, NEAR, FAR);
  return { side: ((x - 0.5) * aspect * far) / focal(view), far };
}
// How high something is in the picture that is this tall and this far away.
export const highAt = (view, tall, far) => (focal(view) * tall) / far;

// ---------- Somebody or something in the scene ----------
// keys: the spots it passes, [{ t, side, far, above, tall }], in the order of their times. way: steady walks at one speed, smooth starts and
// stops gently.
export function thingAt(thing, t) {
  const { keys } = thing;
  let i = keys.findLastIndex((k) => k.t <= t);
  if (i < 0) i = 0;
  const [a, b] = [keys[i], keys[i + 1]];
  const over = b && b.t > a.t ? clamp((t - a.t) / (b.t - a.t)) : 0;
  const k = thing.way === 'steady' ? over : soft(over);
  const between = (key, usual = 0) => mix(a[key] ?? usual, (b ?? a)[key] ?? a[key] ?? usual, k);
  let gone = 0;
  for (let n = 1; n <= i; n += 1) gone += Math.hypot(keys[n].side - keys[n - 1].side, keys[n].far - keys[n - 1].far);
  const leg = b ? Math.hypot(b.side - a.side, b.far - a.far) : 0;
  return { side: between('side'), far: Math.max(NEAR, between('far', 4)), above: between('above'), tall: between('tall', thing.tall), gone: gone + leg * k, seen: seenAt(thing, t), goes: b && over > 0 && over < 1 ? { side: b.side - a.side, far: b.far - a.far } : null };
}
// from, to: when it is there at all. It comes and goes within a few pictures, so nothing flickers.
const FADE = 0.12;
export const seenAt = ({ from = null, to = null }, t) => Math.min(from === null ? 1 : clamp((t - from) / FADE + 0.5), to === null ? 1 : clamp((to - t) / FADE + 0.5));
// How many seconds of its movement have passed. stride: how many metres it goes with one round of the movement, so that feet never slide.
export function phaseAt(thing, seconds, t) {
  const play = thing.play ?? {};
  if (play.stride > 0 && seconds > 0) return (thingAt(thing, t).gone / play.stride) * seconds + (play.from ?? 0);
  return Math.max(0, t - (play.wait ?? 0)) * (play.speed ?? 1) + (play.from ?? 0);
}

// ---------- The viewer ----------
// Where the eyes are, compared with the place from which the background was seen: x, y, z in metres (z forward), turns in degrees.
export const CAMERAS = {
  still: 'Stands still',
  breath: 'Your own eyes: you stand and breathe',
  walk: 'Your own eyes: you walk towards it',
  push: 'Goes in slowly',
  turn: 'You look from one side to the other',
  own: 'My own way',
};
const STEP = 0.72; // metres
export function eyesAt(camera, t, seconds) {
  const { kind = 'still', much = 1 } = camera ?? {};
  const p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  if (kind === 'still') return p;
  // Nobody ever stands completely still. Slow waves that never line up.
  const calm = (a, b, c) => Math.sin(t * a + c) * 0.6 + Math.sin(t * b + c * 1.7) * 0.4;
  if (kind === 'breath' || kind === 'walk') {
    Object.assign(p, { x: 0.006 * calm(0.9, 0.53, 1) * much, y: 0.005 * Math.sin((t * 2 * Math.PI) / 3.8) * much, yaw: 0.35 * calm(0.47, 0.83, 2) * much, pitch: 0.28 * calm(0.61, 0.39, 4) * much, roll: 0.12 * calm(0.33, 0.71, 5) * much });
  }
  if (kind === 'walk') {
    const go = camera.go ?? 1.5; // metres in all
    const [from, to] = [camera.from ?? 0.4, camera.to ?? Math.max(1, seconds - 0.4)];
    const k = clamp((t - from) / Math.max(0.1, to - from));
    // It takes a step to get going, and one to stop.
    const run = Math.min(0.3, 0.6 / Math.max(0.6, to - from));
    const eased = k < run ? (k * k) / (2 * run) : k > 1 - run ? 1 - run - ((1 - k) ** 2) / (2 * run) : k - run / 2;
    p.z = (go * eased) / (1 - run);
    const speed = clamp(Math.min(k, 1 - k) / run);
    const phase = (p.z / STEP) * Math.PI; // one step
    p.y += 0.022 * much * speed * -Math.abs(Math.sin(phase)) + 0.012 * much * speed;
    p.x += 0.014 * much * speed * Math.sin(phase);
    p.roll += 0.35 * much * speed * Math.sin(phase);
    p.pitch += 0.25 * much * speed * Math.cos(phase * 2);
  } else if (kind === 'push') p.z = (camera.go ?? 1) * soft(t / Math.max(0.1, seconds));
  else if (kind === 'turn') p.yaw += mix(camera.a ?? -8, camera.b ?? 8, soft(t / Math.max(0.1, seconds)));
  else if (kind === 'own') {
    const keys = camera.keys?.length ? camera.keys : [{ t: 0 }];
    let i = keys.findLastIndex((k) => k.t <= t);
    if (i < 0) i = 0;
    const [a, b] = [keys[i], keys[i + 1] ?? keys[i]];
    const k = b.t > a.t ? soft((t - a.t) / (b.t - a.t)) : 0;
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'roll']) p[key] = mix(a[key] ?? 0, b[key] ?? 0, k);
  }
  return p;
}
