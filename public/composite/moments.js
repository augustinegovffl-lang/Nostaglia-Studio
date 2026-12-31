// How many moments one picture of the film is the average of.
//
// In a film everything that moves is soft along its way, because a picture is open for a while. Here it is the average of several moments instead, and the usual
// number of them is enough as long as nothing gets far. When somebody turns their head quickly, though, the whole place goes by sixty points while one picture
// is open. Then a blade of grass or the edge of a car is a few thin lines beside each other instead of one soft stripe. So a quick picture gets as many moments
// as it needs, and a calm one is drawn as quickly as before.
//
// Only numbers, so the tests can ask for it too.
import { clamp, toGroundFrom, toPictureFrom } from './moves.js';
import { eyesOf, isYou, whereOf, youOf } from './you.js';

export const ENOUGH = 1 / 60; // widths of the picture that something may get until the usual number is too small
export const MOST = 4; // times as many at most
const [ACROSS, DOWN] = [[0.04, 0.35, 0.65, 0.96], [0.04, 0.3, 0.5, 0.7, 0.96]]; // where on the screen the place is looked at
const NEAREST = 0.25; // metres. What is closer than that is a part of the viewer that nobody looks at

// How far something in the picture gets at most while it is open, in widths of the picture. open: in seconds. eyes: from where it is seen at a moment.
// hands: where the viewer's fingers are at a moment, as they are drawn, [{ side, far, above }]. Only what draws the body knows that exactly.
export function wayOf(plan, t, open, { aspect = 9 / 16, eyes = (at) => eyesOf(plan, at), hands = null } = {}) {
  if (plan.seen) return 0; // the place from another spot, which is no film
  const { view } = plan;
  const [a, b] = [Math.max(0, t - open / 2), t + open / 2];
  const [now, from, to] = [eyes(t), eyes(a), eyes(b)];
  const inside = ({ x, y, away }) => away > NEAREST && x > -0.1 && x < 1.1 && y > -0.1 && y < 1.1;
  let most = 0;
  const goes = (p, q = p) => {
    const [u, v] = [toPictureFrom(view, from, p, aspect), toPictureFrom(view, to, q, aspect)];
    if (Math.min(u.away, v.away) > NEAREST && (inside(u) || inside(v))) most = Math.max(most, Math.hypot(u.x - v.x, (u.y - v.y) / aspect));
  };
  for (const x of ACROSS) for (const y of DOWN) goes(toGroundFrom(view, now, x, y, aspect));
  for (const thing of plan.things) {
    const [p, q] = [whereOf(plan, thing, a), whereOf(plan, thing, b)];
    if (!p.seen && !q.seen) continue;
    const part = (w, up) => ({ side: w.side, far: w.far, above: (w.ground ?? 0) + w.above + up * w.tall });
    for (const up of [0, 0.5, 1]) goes(part(p, up), part(q, up));
  }
  // The viewer's own feet and hands. As long as nobody knows better, the hands swing at about the height of the hips, see body.js.
  if (isYou(plan)) {
    const [w, v] = [youOf(plan).body(a).walk, youOf(plan).body(b).walk];
    const { size } = plan.you;
    const hand = (m, out, swing) => { const [side, ahead] = [0.24 * out, 0.16 + 0.25 * swing]; return { side: m.x + (Math.cos(m.turn) * side + Math.sin(m.turn) * ahead) * size, far: -m.z + (Math.cos(m.turn) * ahead - Math.sin(m.turn) * side) * size, above: (0.86 + 0.08 * swing) * size }; };
    for (const [foot, arm, out] of [['right', 'armRight', 1], ['left', 'armLeft', -1]]) {
      const at = (m) => ({ side: m[foot].x, far: -m[foot].z, above: m[foot].up });
      goes(at(w), at(v));
      if (!hands) goes(hand(w, out, w[arm]), hand(v, out, v[arm]));
    }
    if (hands) { const [p, q] = [hands(a), hands(b)]; p.forEach((one, i) => goes(one, q[i])); }
  }
  return most;
}
// passes: the usual number. A single moment stays a single moment, for whoever only wants to see how it looks.
export const momentsOf = (plan, t, passes, open, more) => (passes > 1 ? Math.ceil(passes * clamp(wayOf(plan, t, open, more) / ENOUGH, 1, MOST)) : passes);
