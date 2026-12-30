// What the viewer's own feet and clothes sound like. Only numbers, so the page, the server and a test mean the same. All of it are real recordings, see
// town/sounds/library.json.
//
// A place can say where a road runs through it: background.road = { line: [[side, far], ...], wide }, in metres. A foot that lands on the road lands on
// earth, and every other one in the grass beside it.

// Never the same recording twice in a row, and the same order every time, so nothing sounds different when a clip is made again.
const GRASS = ['step-grass-2', 'step-grass-5', 'step-grass-3', 'step-grass-6', 'step-grass-4', 'step-grass-1'];
const EARTH = ['step-dirt-1', 'step-dirt-3', 'step-dirt-5', 'step-dirt-2', 'step-dirt-4'];
// names, how much louder in dB, and above how many Hz it gets quieter: the steps on earth were recorded on small stones, and a dirt road crunches less.
export const STEPS = { grass: { names: GRASS, gain: -5 }, earth: { names: EARTH, gain: -1, soft: 2600 }, stones: { names: EARTH, gain: 0 } };

// How far a point is from a line through points, in metres.
function awayFrom(line, [x, y]) {
  let least = Infinity;
  for (let i = 1; i < line.length; i += 1) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const [dx, dy] = [bx - ax, by - ay];
    const long = dx * dx + dy * dy;
    const u = long ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / long)) : 0;
    least = Math.min(least, Math.hypot(x - ax - dx * u, y - ay - dy * u));
  }
  return least;
}
export const onRoad = (road, side, far) => !!road?.line?.length && awayFrom(road.line, [side, far]) <= (road.wide ?? 3) / 2;
// On what a foot lands: 'grass', 'earth' or 'stones'. chosen: what the scene says.
export const underFoot = (road, chosen, foot) => (chosen === 'stones' ? 'stones' : foot && onRoad(road, foot.side, foot.far) ? 'earth' : 'grass');

// ---------- Clothes ----------
// They are heard softly, about 5 dB below the wind, when somebody moves a lot: getting up out of the car, bending down, coming up again, reaching out. back: [{ at, crouch, lean, over }],
// how the back bends in the scene. leaves: { at, seconds } of the car. Gives [{ t, name, loud }], beside the viewer.
const BENDS = 0.08; // metres that the eyes get lower, or 8 degrees: less than that makes no sound
export function clothesOf({ back = [], leaves = null, reaches = [] }) {
  const found = [];
  if (leaves) {
    const k = leaves.seconds / 4.9;
    found.push({ t: leaves.at + 0.35 * k, name: 'cloth-1', loud: 0.11 }, { t: leaves.at + 2.55 * k, name: 'cloth-2', loud: 0.11 }, { t: leaves.at + 3.2 * k, name: 'cloth-up', loud: 0.14 });
  }
  let was = { crouch: 0, lean: 0 };
  for (const b of back) {
    const much = Math.max(Math.abs((b.crouch ?? was.crouch) - was.crouch) / BENDS, Math.abs((b.lean ?? was.lean) - was.lean) / 8);
    const down = (b.crouch ?? 0) > was.crouch || (b.lean ?? 0) > was.lean;
    was = { crouch: b.crouch ?? was.crouch, lean: b.lean ?? was.lean };
    if (much < 1) continue;
    // It is loudest in the middle of the movement, where it is fastest.
    found.push({ t: b.at + 0.32 * (b.over ?? 1), name: down ? 'cloth-2' : 'cloth-1', loud: Math.min(0.13, 0.06 + 0.015 * much) });
  }
  for (const at of reaches) if (!found.some((f) => Math.abs(f.t - at) < 0.5)) found.push({ t: at, name: 'cloth-1', loud: 0.06 });
  return found.filter((f) => f.t >= 0).sort((a, b) => a.t - b.t).map((f) => ({ ...f, t: Math.round(f.t * 1000) / 1000 }));
}
