// The big moments of a story: somebody crashes out of the sky, a chase, a hole in a wall.
// A moment moves its own people and its own camera. Every one gives back update(t) and aim(t).
import { MOMENT_TIMES } from './stage-words.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const mix = (a, b, p) => a + (b - a) * p;
const between = (a, b, p) => a.map((v, i) => mix(v, b[i], p));
const random = (n) => { const x = Math.sin(n * 91.7 + 4.3) * 43758.5453; return x - Math.floor(x); };

export function createMoments({ THREE, block, group, paint, person, stranger, act, things, puff, isInside }) {
  const DUST = ['#e6dccb', '#cfc4b2', '#ffffff'];

  // Bits that fly off when something hits: up, out, down again, and one bounce.
  function debris(scene, [x, y, z], at, { colours = DUST, count = 22, size = 0.3, power = 6 } = {}) {
    const bits = Array.from({ length: count }, (_, i) => {
      const s = size * (0.5 + random(i + 3));
      return block(scene, [s, s, s], [0, 0, 0], colours[i % colours.length], s * 0.2);
    });
    return (t) => bits.forEach((b, i) => {
      const s = t - at;
      b.visible = s > 0 && s < 2.4;
      if (!b.visible) return;
      const turn = random(i) * Math.PI * 2;
      const out = power * (0.35 + 0.65 * random(i + 40));
      const up = power * (0.8 + 0.9 * random(i + 80));
      const height = y + up * s - 11 * s * s;
      b.position.set(x + Math.cos(turn) * out * Math.min(s, 0.9), Math.max(0.1, height), z + Math.sin(turn) * out * Math.min(s, 0.9) * 0.8);
      if (height > 0.1) b.rotation.set(s * 9 * random(i + 5), s * 7, s * 8 * random(i + 6));
      b.scale.setScalar(clamp((2.4 - s) * 2, 0.01, 1));
    });
  }

  // The camera jolts when something hits.
  const jolt = (t, at, power = 0.5) => (t < at ? 0 : power * Math.exp(-(t - at) * 6) * Math.sin((t - at) * 55));

  function put(a, t, { x = 0, y = 0, z = 0, turn = 0, tilt = 0, roll = 0, as = a.do, face = a.face } = {}) {
    const { root } = a.body;
    root.rotation.y = turn;
    const { up } = act(a.body, as, face, t);
    root.position.set(x, y + up, z);
    root.rotation.x += tilt;
    root.rotation.z += roll;
  }

  // Somebody tumbling through the air, turning around their middle instead of their feet.
  function tumble(a, t, { x, y, z, spin = 7, face = 'shocked' }) {
    act(a.body, 'panic', face, t);
    const { root } = a.body;
    const turn = spin * t;
    root.rotation.set(turn, 0.6, 0);
    root.position.set(x, y + 1.5 - Math.cos(turn) * 1.5, z - Math.sin(turn) * 1.5);
  }

  const heldBy = (a, name) => {
    const g = group(a.body.body, 0, 0.75, 1.05);
    things[name](g);
    return g;
  };
  const extra = (scene, n) => ({ body: person(scene, stranger(n), n), do: 'cheer', face: 'shocked' });
  const animalsOf = (shot) => shot.props.filter((p) => ['rabbit', 'goose', 'pigeon', 'dog', 'cat', 'snail'].includes(p));

  // Side by side, looking at what happens in the middle.
  function watchers(list, face = 'shocked') {
    return (t, at) => list.forEach((a, i) => {
      const side = i % 2 ? 1 : -1;
      const x = side * (1.25 + Math.floor(i / 2) * 1.2);
      const hop = t > at ? Math.max(0, Math.sin(clamp((t - at) / 0.35) * Math.PI)) * 0.7 : 0;
      put(a, t, { x, y: hop, z: -1.2, turn: -side * 0.6, as: t < at - 0.25 ? a.do : 'look', face: t < at - 0.25 ? a.face : face });
    });
  }

  return {
    // The first person comes down out of the sky and hits the ground, or the cake.
    crash({ scene, shot, actors, seconds }) {
      const [at] = MOMENT_TIMES.crash(seconds);
      const [star, ...rest] = actors.length ? actors : [extra(scene, 21)];
      const cake = shot.props.includes('big-cake') && group(scene);
      const layers = cake ? things['big-cake'](cake) : [];
      const top = cake ? 1.25 : 0;
      const hits = cake
        ? [debris(scene, [0, 2, 0.4], at, { colours: ['#ffffff', '#f7a8c4', '#ffe9b0', '#ffffff'], count: 46, size: 0.42, power: 7 })]
        : [debris(scene, [0, 0.2, 0], at, { colours: ['#6d7282', '#8a8f9c', '#4c5160', '#e6dccb'], count: 34, size: 0.4, power: 6.5 }), puff(scene, 0, 0.3, 0.2, at, 1.1, 2)];
      const cracks = cake ? [] : Array.from({ length: 11 }, (_, i) => {
        const turn = (i / 11) * Math.PI * 2;
        const slab = block(scene, [1, 0.24, 0.8], [Math.cos(turn) * 1.45, 0.12, Math.sin(turn) * 1.45], i % 2 ? '#5b6070' : '#7b8090', 0.05);
        slab.rotation.set(Math.sin(turn) * -0.5, -turn, Math.cos(turn) * 0.5);
        return slab;
      });
      const hole = cake ? null : block(scene, [2, 0.05, 2], [0, 0.05, 0], '#2d2a36', 0);
      const watch = watchers(rest);
      return {
        update(t) {
          hits.forEach((h) => h(t));
          for (const c of [...cracks, hole]) if (c) c.visible = t >= at;
          layers.forEach((l, i) => { l.scale.y = t < at ? 1 : 0.55 + 0.45 * Math.exp(-(t - at) * 9) + i * 0.08; if (i) l.visible = t < at || i < 2; });
          if (t < at) tumble(star, t, { x: 0, y: top + (at - t) * 24, z: 0, spin: 10 });
          else {
            // A moment stunned, then up with a hop as if nothing had happened.
            const s = t - at;
            const sat = s < 0.55;
            const out = smooth((s - 0.55) / 0.25);
            put(star, t, { y: cake ? top : mix(-0.35, 0, out) + Math.sin(out * Math.PI) * 0.5, z: cake ? 0.1 : 0, as: sat ? (cake ? 'cheer' : 'sit') : star.do === 'drop' ? 'stand' : star.do, face: sat ? 'shocked' : star.face, roll: Math.exp(-s * 5) * Math.sin(s * 22) * 0.25 });
            star.body.root.scale.y = star.body.root.scale.x * (1 - 0.4 * Math.exp(-s * 14));
          }
          watch(t, at);
        },
        aim(t) {
          // Look at the street first, then up, and follow the fall down.
          const down = Math.max(smooth((t - at + 0.45) / 0.4), at > 1 ? 1 - smooth((t - at + 1.15) / 0.45) : 0);
          const near = 1 - 0.18 * smooth((t - at - 0.3) / 0.5);
          return { from: between([1.4, 1.3, 9.6], [0.8, 2.6 + (cake ? 0.8 : 0), 7.8 * near], down), to: between([0, 7, -3], [0, cake ? 2.5 : 1.6, 0], down), shake: jolt(t, at, 0.6) };
        },
      };
    },

    // Everybody runs after the first animal, and whatever is in the way goes flying.
    chase({ scene, shot, actors, seconds }) {
      const inside = isInside(shot.set) || shot.set === 'square'; // too short to run towards us, so run past
      const runners = actors.length ? actors : [extra(scene, 21)];
      const animal = animalsOf(shot)[0];
      const prey = animal ? group(scene) : null;
      if (prey) {
        things[animal](prey);
        prey.scale.setScalar(1.15);
        const bite = shot.props.find((p) => p === 'cabbage');
        if (bite) { const g = group(prey, 0, 2.0, 1.25); things.cabbage(g); g.scale.setScalar(1.1); }
      }
      const length = inside ? 9 : 24;
      const speed = clamp(length / Math.max(1, seconds), inside ? 4.5 : 7, 12);
      const from = inside ? -8.5 : -28;
      const lead = prey ? (inside ? 2.1 : 3) : 0;
      const place = (t, back = 0) => from + 4 + speed * t - back;
      const in3d = (along, side) => (inside ? [along, 2.6 + side * 0.7] : [side, along]);
      const heading = inside ? Math.PI / 2 : 0;
      // Things and people that stand in the way, each hit when the first one gets there.
      const count = Math.ceil((speed * seconds) / 3.1);
      const wedding = shot.set === 'square';
      const blocks = Array.from({ length: count }, (_, i) => {
        const along = from + 8.5 + i * 3.1;
        const side = (i % 2 ? 1 : -1) * (inside ? 0.85 + random(i) * 0.5 : 1.45 + random(i) * 0.4);
        const [x, z] = in3d(along, side);
        const at = (along - from - 4 - lead * 0.4) / speed;
        const kind = i % 3;
        const who = kind !== 1 || wedding ? extra(scene, 50 + i) : null;
        const thing = who ? null : group(scene);
        if (thing) things[i % 2 ? 'bin' : 'chair'](thing);
        return { x, z, at, who, thing, out: inside ? (random(i + 9) - 0.5) * 3 : Math.sign(side) * (3 + random(i) * 2), i, dust: puff(scene, x, 1, z, at, 0.8, i) };
      });
      const cake = shot.props.includes('big-cake') ? group(scene, ...(inside ? [3, 0, 0] : [-2.2, 0, -4])) : null;
      if (cake) things['big-cake'](cake);
      return {
        update(t) {
          if (prey) {
            const [x, z] = in3d(place(t) + lead, Math.sin(t * 7) * 0.35);
            prey.position.set(x, Math.abs(Math.sin(t * 17)) * 0.45, z);
            prey.rotation.set(Math.sin(t * 34) * 0.12, heading + Math.sin(t * 9) * 0.25, Math.sin(t * 17) * 0.22);
          }
          runners.forEach((a, i) => {
            const [x, z] = in3d(place(t, i * 1.7), Math.sin(t * 6 + i) * 0.3 + (i % 2 ? 0.95 : i ? -0.95 : 0));
            put(a, t, { x, z, as: 'run', turn: heading, tilt: 0 });
            if (!i) a.body.arms.forEach((arm) => { arm.rotation.x = -1.55 + Math.sin(t * 20) * 0.12; });
          });
          for (const b of blocks) {
            const s = t - b.at;
            b.dust(t);
            // The camera backs away in front of the chase. What it hasn't passed yet would be in its way.
            (b.who?.body.root || b.thing).visible = inside || b.z < place(t) + 5.5;
            const flying = s > 0;
            const x = b.x + (flying ? b.out * s : 0);
            const y = flying ? Math.max(0, 9 * s - 10 * s * s) : 0;
            const z = b.z + (flying ? (inside ? -2 : 3) * s : 0);
            if (b.who) {
              if (flying && s < 0.9) tumble(b.who, s, { x, y, z, spin: 9 });
              else put(b.who, t, { x, y, z, turn: inside ? 0 : Math.PI * (random(b.i) > 0.5 ? 0.1 : -0.1), as: flying ? 'fall' : wedding ? 'dance' : 'stand', face: flying ? 'shocked' : 'happy' });
            } else {
              b.thing.position.set(x, y, z);
              b.thing.rotation.set(flying ? s * 8 : 0, b.i, flying ? s * 6 : 0);
            }
          }
        },
        aim(t) {
          const bump = Math.sin(t * 30) * 0.045;
          const along = place(t) + (prey ? 1 : 0);
          return inside
            ? { from: [along * 0.85 + 0.5, 2.4 + bump, 14.6], to: [along * 0.95, 1.9, 0], roll: Math.sin(t * 11) * 0.02 }
            : { from: [0.9, 2.3 + bump, along + 10], to: [0, 1.6, along - 1], roll: Math.sin(t * 9) * 0.03 };
        },
      };
    },

    // Straight through a brick wall. Everybody leaves a hole in their own shape.
    wall({ scene, shot, actors, seconds }) {
      const [at] = MOMENT_TIMES.wall(seconds);
      const animal = animalsOf(shot)[0];
      const prey = animal ? group(scene) : null;
      if (prey) {
        things[animal](prey);
        prey.scale.setScalar(1.25);
        if (shot.props.includes('cabbage')) { const g = group(prey, 0, 2.0, 1.25); things.cabbage(g); }
      }
      const runners = actors.length ? actors.slice(0, 3) : [extra(scene, 21)];
      const holes = [
        ...(prey ? [{ x: -1.75, at: at - 0.3, inside: (x, y) => (Math.abs(x) < 0.62 && y > 0.3 && y < 1.6) || (Math.abs(x) < 0.34 && y < 3) }] : []),
        ...runners.map((_, i) => ({
          x: prey ? 0.65 + i * 2.4 : i * 2.4 - (runners.length - 1) * 1.2, at: at + i * 0.3,
          inside: (x, y) => (Math.abs(x) < 0.68 && y < 2.45) || (Math.abs(x) < 0.5 && y < 3.35) || (Math.abs(x) < 1.75 && y > 1.7 && y < 2.4),
        })),
      ];
      const [w, h] = [0.56, 0.3];
      const bricks = [];
      for (let row = 0; row < 18; row += 1) for (let i = -9; i <= 9; i += 1) {
        const [x, y] = [(i + (row % 2) * 0.5) * w, (row + 0.5) * h];
        bricks.push({ x, y, hole: holes.find((o) => o.inside(x - o.x, y)), n: bricks.length });
      }
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(w - 0.04, h - 0.04, 0.5), paint('#ffffff'), bricks.length);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const colours = ['#d9604a', '#c9503e', '#e2725a', '#b84636'].map((c) => new THREE.Color(c));
      bricks.forEach((b) => mesh.setColorAt(b.n, colours[Math.floor(random(b.n) * 4)]));
      scene.add(mesh);
      const dust = holes.map((o, i) => puff(scene, o.x, 1.4, 0.6, o.at - 0.03, 0.75, i + 1));
      const one = new THREE.Object3D();
      return {
        update(t) {
          dust.forEach((d) => d(t));
          for (const b of bricks) {
            const s = b.hole ? t - b.hole.at : -1;
            one.position.set(b.x, b.y, 0);
            one.rotation.set(0, 0, 0);
            if (s > 0) {
              one.position.set(b.x + (b.x - b.hole.x) * s * 5 + (random(b.n) - 0.5) * s * 3, Math.max(0.14, b.y + (1 + random(b.n + 9) * 4) * s - 11 * s * s), Math.min(s, 0.8) * (4 + random(b.n + 4) * 7));
              if (one.position.y > 0.14) one.rotation.set(s * 9 * random(b.n), s * 5, s * 9);
            }
            one.updateMatrix();
            mesh.setMatrixAt(b.n, one.matrix);
          }
          mesh.instanceMatrix.needsUpdate = true;
          const run = (o) => (t - o.at) * 7;
          if (prey) {
            prey.position.set(holes[0].x - Math.max(0, run(holes[0])) * 0.06, Math.abs(Math.sin(t * 17)) * 0.35, run(holes[0]));
            prey.rotation.z = Math.sin(t * 17) * 0.2;
          }
          runners.forEach((a, i) => {
            const o = holes[i + (prey ? 1 : 0)];
            const z = run(o);
            put(a, t, { x: o.x + Math.max(0, z) * 0.1, z, as: 'run' });
            a.body.arms.forEach((arm, n) => { arm.rotation.set(z < 1.2 ? 0 : -1.5, 0, z < 1.2 ? (n ? 1.5 : -1.5) : 0); });
          });
        },
        aim: (t) => ({ from: [0.7, 1.7, 10.4], to: [0, 2.1, 0], shake: holes.reduce((sum, o) => sum + jolt(t, o.at, 0.35), 0) }),
      };
    },

    // It pours with people, or with the first animal, and they pile up.
    rain({ scene, shot, actors, seconds }) {
      const animal = animalsOf(shot)[0];
      const count = 34;
      const drops = Array.from({ length: count }, (_, i) => {
        const late = i / count;
        const at = 0.12 + late * Math.max(0.8, seconds - 0.7);
        let x = (random(i) - 0.5) * 7.6;
        const z = 1.4 - random(i + 60) * 7.5;
        if (Math.abs(x) < 1.35 && z > -1.6) x += Math.sign(x || 1) * 1.5;
        const g = animal ? group(scene) : null;
        if (g) { things[animal](g); g.scale.setScalar(1.05); }
        return { x, z, at, y: late * 1.1 * random(i + 7), g, who: g ? null : extra(scene, 70 + i), i, dust: i % 3 ? null : puff(scene, x, 0.6, z, at, 0.8, i) };
      });
      return {
        update(t) {
          actors.forEach((a, i) => put(a, t, { x: (i - (actors.length - 1) / 2) * 1.7, z: 0.6 }));
          for (const d of drops) {
            d.dust?.(t);
            const s = t - d.at;
            const y = s < 0 ? -s * 19 : d.y + Math.abs(Math.sin(s * 8)) * Math.exp(-s * 3.4) * 1.5;
            if (d.g) {
              d.g.position.set(d.x, y, d.z);
              d.g.rotation.set(s < 0 ? t * 7 : 0, random(d.i) * 6, s < 0 ? t * 4 : Math.exp(-s * 3) * Math.sin(s * 12) * 0.4);
            } else if (s < 0) tumble(d.who, t + d.i, { x: d.x, y, z: d.z, spin: 6 });
            else put(d.who, t, { x: d.x, y, z: d.z, turn: (random(d.i) - 0.5) * 1.6, as: ['sit', 'cheer', 'wave', 'dance'][d.i % 4], face: d.i % 2 ? 'happy' : 'shocked' });
          }
        },
        aim(t) {
          const p = smooth(t / Math.max(1.2, seconds));
          return { from: between([0.4, 1.7, 8.6], [1.2, 5.2, 12.4], p), to: between([0, 4.4, -2], [0, 2.2, -1], p), shake: Math.sin(t * 41) * 0.035 };
        },
      };
    },

    // An animal swoops in and takes what the first person holds out.
    grab({ scene, shot, actors }) {
      const [at] = MOMENT_TIMES.grab();
      const [star, ...rest] = actors.length ? actors : [extra(scene, 21)];
      const animals = animalsOf(shot);
      const thief = group(scene);
      things[animals.at(-1) || 'goose'](thief);
      const other = animals.length > 1 ? group(scene, 1.5, 0, 0.7) : null;
      if (other) { things[animals[0]](other); other.rotation.y = -0.7; }
      const loot = shot.props.find((p) => p === 'cabbage') || star.hold || 'cabbage';
      const mine = heldBy(star, loot);
      const theirs = group(thief, 0, 1.95, 1.2);
      things[loot](theirs);
      const watch = watchers(rest);
      return {
        update(t) {
          const s = (t - at) / 0.5;
          put(star, t, { x: -0.75, turn: 0.5, as: t < at ? 'offer' : t < at + 0.55 ? 'offer' : 'panic', face: t < at ? 'happy' : 'shocked' });
          star.body.elbows.forEach((e) => { if (t < at + 0.55) e.rotation.x = -0.3; });
          mine.visible = t < at;
          theirs.visible = t >= at;
          const p = clamp(s, -1.4, 3);
          thief.position.set(0.1 + p * 4.2, 0.5 + p * p * 1.5, 1.0 + Math.abs(p) * -0.6);
          thief.rotation.set(-0.15, Math.PI / 2, p * 0.35 + Math.sin(t * 26) * 0.12);
          if (other) other.userData.live?.(t);
          watch(t, at);
        },
        aim: (t) => ({ from: [0.5, 2.1, 7.4 - 0.5 * smooth(t)], to: [0.1, 1.5 + 0.4 * smooth((t - at) / 0.4), 0], shake: jolt(t, at, 0.22) }),
      };
    },

    // A long leap in slow motion, flat on top of the animal.
    dive({ scene, shot, actors, seconds }) {
      const [land] = MOMENT_TIMES.dive(seconds);
      const [star, ...rest] = actors.length ? actors : [extra(scene, 21)];
      const prey = group(scene, 0.9, 0, 0.3);
      things[animalsOf(shot)[0] || 'goose'](prey);
      const dust = [puff(scene, 0.6, 0.6, 0.6, land, 0.8, 4), debris(scene, [0.8, 0.6, 0.4], land, { colours: ['#ffffff'], count: 26, size: 0.22, power: 5 })];
      const prize = heldBy(star, shot.props.find((p) => p === 'cabbage') || 'cabbage');
      const watch = watchers(rest);
      return {
        update(t) {
          dust.forEach((d) => d(t));
          const p = clamp(t / land);
          const eased = p < 0.35 ? p * 1.3 : p < 0.8 ? 0.455 + (p - 0.35) * 0.62 : 0.734 + (p - 0.8) * 1.33; // slow in the middle
          const s = Math.max(0, t - land);
          const up = smooth((s - 0.45) / 0.3);
          if (up < 0.5) {
            put(star, t, { as: 'stand', face: s ? 'shocked' : 'angry' });
            star.body.arms.forEach((arm) => { arm.rotation.x = -2.9; });
            star.body.root.rotation.set(1.45 * smooth(eased * 4), 1.2, 0, 'YXZ');
            star.body.root.position.set(-4 + eased * 3.6, 0.55 + Math.sin(eased * Math.PI) * 2.3 + 0.25 * Math.exp(-s * 5) * Math.abs(Math.sin(s * 16)), 0.4);
          } else {
            star.body.root.rotation.order = 'XYZ';
            put(star, t, { x: 0, y: Math.sin(up * Math.PI) * 0.4, z: 1, as: 'cheer', face: 'happy' });
            star.body.arms.forEach((arm) => { arm.rotation.set(-2.9, 0, 0); });
          }
          prize.visible = up >= 0.5;
          prize.position.set(0, 2.45, 0.1);
          prey.scale.set(1 + (s ? 0.35 : 0), s ? 0.45 + 0.4 * up : 1, 1 + (s ? 0.2 : 0));
          prey.rotation.y = -0.7 + Math.sin(t * 12) * 0.12;
          prey.position.x = 0.9 + up * 1.1;
          watch(t, land);
        },
        aim: (t) => ({ from: [0.2, 1.7, 8.6 - 1.2 * smooth(t / land)], to: [mix(-0.5, 0.55, smooth(t / land)), mix(2, 1.7, smooth(t / land)), 0], shake: jolt(t, land, 0.45) }),
      };
    },

    // Nothing happens. The camera creeps closer and closer to one face.
    stare({ scene, shot, actors, seconds }) {
      const animal = animalsOf(shot)[0];
      const pet = animal ? group(scene, actors.length ? 0.95 : 0, 0, 0.5) : null;
      if (pet) { things[animal](pet); pet.scale.setScalar(1.2); pet.rotation.y = actors.length ? -0.25 : 0; }
      if (animal === 'goose' && shot.props.includes('cabbage')) { const g = group(pet, 0, 2.0, 1.25); things.cabbage(g); pet.rotation.y = -0.75; }
      if (actors[0]?.do === 'offer' && !actors[0].hold && shot.props.includes('cabbage')) heldBy(actors[0], 'cabbage');
      return {
        update(t) {
          pet?.userData.live?.(t);
          actors.forEach((a, i) => put(a, t, pet ? { x: -0.95 - i * 1.6, z: -0.1, turn: 0.75 } : { x: i * 1.9 }));
        },
        aim(t) {
          // In a short shot there is no time to creep up, so it starts close.
          const p = seconds < 1.9 ? 0.75 + 0.25 * smooth(t / 1.2) : smooth(t / (seconds * 0.95)) ** 1.2;
          const eye = pet ? [pet.position.x - (pet.rotation.y < -0.5 ? 0.75 : 0), animal === 'goose' ? 2.4 : 1.45, 0.8] : [0, 2.45, 0.2];
          return { from: between([eye[0] * 0.4 + 0.2, eye[1] + 0.7, 7.6], [eye[0] - (pet && actors.length ? 0.35 : 0), eye[1] + 0.2, eye[2] + 3.1], p), to: between([0, 1.35, 0], eye, p) };
        },
      };
    },

    // Everybody does the "six, seven" hands, and the camera nods along.
    'six-seven': ({ scene, actors }) => {
      const all = [...actors, ...Array.from({ length: Math.max(0, 23 - actors.length) }, (_, i) => extra(scene, 90 + i))];
      const digits = [[-0.8, ['111', '100', '111', '101', '111']], [0.8, ['111', '001', '010', '010', '010']]].map(([x, rows]) => {
        const g = group(scene, x, 0, 0.9);
        rows.forEach((row, y) => [...row].forEach((on, i) => on === '1' && block(g, [0.24, 0.24, 0.24], [(i - 1) * 0.24, (4 - y) * 0.24, 0], '#ffd34d', 0.05)));
        return g;
      });
      return {
        update(t) {
          digits.forEach((g, i) => { g.position.y = 3.55 + (i ? 1 : -1) * Math.sin(t * 9) * 0.3; g.scale.setScalar(Math.max(0.01, smooth(t / 0.18))); });
          all.forEach((a, i) => {
            const front = i < actors.length;
            const row = front ? 0 : 1 + Math.floor((i - actors.length) / 5);
            const x = front ? (i - (actors.length - 1) / 2) * 1.9 : (((i - actors.length) % 5) - 2) * 1.75 + (row % 2) * 0.7 - 0.35;
            put(a, t, { x, y: Math.abs(Math.sin(t * 9)) * 0.12, z: front ? 0.8 : -row * 1.7, as: 'six-seven', face: front ? a.face : 'happy' });
          });
        },
        aim: (t) => ({ from: [0.3, 3.1, 9.4 - Math.abs(Math.sin(t * 9)) * 0.7], to: [0, 2.3, -1], roll: Math.sin(t * 9) * 0.05 }),
      };
    },

    // Animals pop out of thin air, right next to somebody.
    appear({ scene, shot, actors, seconds }) {
      const [first] = MOMENT_TIMES.appear(seconds);
      const animals = animalsOf(shot);
      const spots = actors.length ? [[0.95, 0.7], [-1.35, 2], [0.5, 2.4], [-1.9, 0.4]] : animals.map((_, i) => [(i - (animals.length - 1) / 2) * 1.5, (i % 2) * 0.8]);
      const pets = animals.map((name, i) => {
        const [x, z] = spots[i];
        const at = first + i * 0.22;
        const g = group(scene);
        things[name](g);
        return { g, x, z, at, dust: puff(scene, x, 1, z + 0.3, at - 0.1, 0.75, i + 2) };
      });
      return {
        update(t) {
          actors.forEach((a, i) => {
            const hop = Math.max(0, Math.sin(clamp((t - first) / 0.3) * Math.PI)) * 0.35;
            put(a, t, { x: (animals.length ? -0.85 : 0) - i * 1.4, y: hop, z: -0.2 - i * 0.5, turn: t > first ? 0.5 : 0, face: t > first ? 'shocked' : a.face });
          });
          for (const p of pets) {
            p.dust(t);
            const s = t - p.at;
            p.g.visible = s > 0;
            p.g.scale.setScalar(Math.max(0.01, smooth(s / 0.14) * (1 + 0.25 * Math.exp(-s * 6) * Math.sin(s * 24))));
            p.g.position.set(p.x, Math.max(0, Math.sin(clamp(s / 0.35) * Math.PI)) * 0.9, p.z);
            p.g.rotation.y = -0.45 * Math.sign(p.x || 1) + Math.sin(t * 3 + p.x) * 0.12;
            p.g.userData.live?.(t);
          }
        },
        aim: (t) => ({ from: [0.3, 2.7, 8.8 - 0.6 * smooth(t / seconds)], to: [0, 1.55, 0], shake: jolt(t, first, 0.16) }),
      };
    },

    // Somebody opens their front door, sees who is there, and slams it shut.
    door({ scene, actors, seconds, shot }) {
      const [open, shut] = MOMENT_TIMES.door(seconds);
      const [host, ...guests] = actors.length ? actors : [extra(scene, 21)];
      const wall = '#4fc3c7';
      for (const s of [-1, 1]) block(scene, [3.4, 5, 0.4], [s * 2.75, 2.5, 0], wall);
      block(scene, [9, 2.6, 0.4], [0, 5.6, 0], wall);
      block(scene, [9.6, 0.5, 1.4], [0, 7, 0.3], '#24788f');
      block(scene, [9, 7, 0.1], [0, 3.5, -3.4], '#cfe6ff', 0);
      block(scene, [9, 0.1, 3.4], [0, 0.05, -1.7], '#dcb98a', 0);
      for (const s of [-1, 1]) block(scene, [0.24, 4.4, 0.6], [s * 1.08, 2.2, 0.02], '#ffffff');
      block(scene, [2.4, 0.24, 0.6], [0, 4.4, 0.02], '#ffffff');
      block(scene, [2.6, 0.2, 1], [0, 0.1, 0.7], '#e6dccb');
      const hinge = group(scene, -0.96, 0, 0.1);
      block(hinge, [1.92, 4.2, 0.2], [0.96, 2.2, 0], '#e8413c');
      block(hinge, [0.2, 0.2, 0.3], [1.68, 2.1, 0.08], '#ffd34d');
      for (const y of [1.2, 3.1]) block(hinge, [1.2, 1.2, 0.06], [0.96, y, 0.1], '#c93630');
      const crowd = Array.from({ length: Math.min(10, shot.crowd?.count || 0) }, (_, i) => ({ ...extra(scene, 90 + i), i }));
      return {
        update(t) {
          hinge.rotation.y = -1.9 * (smooth((t - open) / 0.35) - smooth((t - shut + 0.12) / 0.12)) + (t > shut ? Math.exp(-(t - shut) * 9) * Math.sin((t - shut) * 50) * 0.06 : 0);
          put(host, t, { z: -1.1, face: t < open + 0.5 ? 'happy' : host.face });
          guests.forEach((a, i) => put(a, t, { x: (i - (guests.length - 1) / 2) * 1.9, z: 2.6, turn: Math.PI }));
          crowd.forEach((a) => put(a, t, { x: ((a.i % 5) - 2) * 1.5 + (Math.floor(a.i / 5) % 2) * 0.6, z: 4.2 + Math.floor(a.i / 5) * 1.4, turn: Math.PI, as: 'wave', face: 'happy' }));
        },
        aim: (t) => ({ from: [1.1, 5.2 - smooth(t / seconds) * 0.5, 15.6 - smooth(t / seconds) * 1.4], to: [0, 2.1, 0], shake: jolt(t, shut, 0.35) }),
      };
    },

    // Boom: everybody goes up into the sky and gets very small.
    launch({ scene, actors, seconds }) {
      const [at] = MOMENT_TIMES.launch(seconds);
      const flyers = actors.length ? actors : [extra(scene, 21)];
      const bang = [puff(scene, 0, 0.8, 0.4, at, 1.3, 3), debris(scene, [0, 0.4, 0], at, { count: 40, size: 0.38, power: 8, colours: ['#ff8a3c', '#ffd34d', '#ffffff', '#8a8f9c'] })];
      const height = (t) => Math.max(0, t - at) * 15;
      return {
        update(t) {
          bang.forEach((b) => b(t));
          flyers.forEach((a, i) => {
            const x = (i - (flyers.length - 1) / 2) * 1.8;
            if (t < at) put(a, t, { x });
            else tumble(a, t - at, { x: x * (1 + (t - at)), y: height(t), z: -(t - at) * 3, spin: 6 + i });
          });
        },
        aim: (t) => ({ from: [0.6, 1.4, 9], to: [0, 1.8 + height(t) * 0.85, -(Math.max(0, t - at)) * 3], shake: jolt(t, at, 0.6) }),
      };
    },
  };
}
