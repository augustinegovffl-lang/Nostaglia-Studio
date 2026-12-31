// One meeting, seen through the viewer's own eyes. It takes a finished timeline and draws any moment of it: as a picture, as a map of
// how far away everything is, or as flat colours that tell who is who. The painting and the filming AI work from these.
import * as THREE from 'three';
import { createFilm } from '../film/light.js';
import { loadHands } from './hand.js';
import { Viewer } from './body.js';
import { EVENING, makeLand } from './land.js';
import { CAR, makeCar } from './car.js';
import { BELOW, GRIP, makeCan, SPOUT } from './can.js';
import { HANDS, mixPose } from './hand.js';
import { makePaint, stageOf } from './paint.js';
import { softer } from './shadows.js';
import { Someone, planActs } from './someone.js';
import { clamp, ease, mix, planLooks, planWalk, reachEase } from './walk.js';
import { makeWays } from './ways.js';
import { carAt } from './where.js';

const RAD = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// How far away something is, as grey: near is white, the sky is black. far and near in metres.
const depthOf = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { near: { value: 0.45 }, power: { value: 0.6 } },
    vertexShader: `
      #include <common>
      #include <batching_pars_vertex>
      #include <skinning_pars_vertex>
      varying float deep;
      void main() {
        #include <batching_vertex>
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        deep = -mvPosition.z;
      }
    `,
    fragmentShader: `
      varying float deep;
      uniform float near, power;
      void main() {
        float k = pow(clamp(near / max(deep, 1e-3), 0., 1.), power);
        gl_FragColor = vec4(vec3(k), 1.);
      }
    `,
  });
// One flat colour, without any light.
const flatOf = (tint) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { tint: { value: tint } },
    vertexShader: `
      #include <common>
      #include <batching_pars_vertex>
      #include <skinning_pars_vertex>
      void main() {
        #include <batching_vertex>
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
      }
    `,
    fragmentShader: 'uniform vec3 tint; void main() { gl_FragColor = vec4(tint, 1.); }',
  });
// The number of a part as a colour, far enough from the others to be told apart. The server reads it with partOf in src/encounter/grade.js.
const numbered = (n, blue = 0) => new THREE.Vector3(((n & 7) * 32 + 16) / 255, ((n >> 3) * 32 + 16) / 255, blue / 255);
const SHADOWS = 'shadowmap_pars_fragment';
const usualShadows = THREE.ShaderChunk[SHADOWS];
// Blue on somebody's head, and on what moves in a face, so that a cap can be told from a shirt, and an eye from the skin around it. Glass gives far
// more.
const [HEAD, EYES, BROWS, MOUTH] = [8, 56, 72, 88];
const onHead = (mesh) => { for (let o = mesh; o; o = o.parent) if (o.userData.head) return true; return false; };
export const WHO = { land: 1, car: 2, someone: 3, viewer: 4, can: 5 };
// Which numbers the parts of each of them get. The server goes by SOMEONE in src/encounter/grade.js.
const FROM = { car: [4, 19], someone: [20, 47], viewer: [48, 55], can: [56, 62] };

export async function createEncounter(canvas, plan, { width = 540, height = 960, grass = 1, sunMap = 2048, skyMap = 512 } = {}) {
  await loadHands();
  const film = createFilm(canvas, { width, height, sunMap, skyMap });
  const scene = new THREE.Scene();
  const seconds = plan.seconds;
  const walks = plan.viewer.walks || [];
  const paths = walks.flatMap((w) => w.points);
  const [cx, cz] = plan.car?.at || [0, 0];
  const turned = (plan.car?.turn ?? 18) * RAD;
  const wheels = [[-1.1, 0.68], [1.08, 0.68], [-1.1, -0.68], [1.08, -0.68]].map(([x, z]) => [cx + x * Math.cos(turned) + z * Math.sin(turned), cz - x * Math.sin(turned) + z * Math.cos(turned), 0.34]);
  const trail = plan.land?.trail || [...paths, [paths[paths.length - 1][0], paths[paths.length - 1][1] - 0.9]];
  // Where the can stands, no grass grows through it.
  const stands = [plan.can?.at, ...(plan.can?.acts ?? []).map((a) => a.to)].filter(Array.isArray).map(([x, z]) => [x, z, 0.17]);
  const land = makeLand(scene, { path: trail, grass, bare: wheels, seed: plan.seed || 7, without: stands });
  const lights = film.lightUp(scene, EVENING, { reach: 8, target: [0, 0, 4] });
  lights.dome.visible = false; // the land brings its own sky
  // What the bright ground and the sky behind the viewer give back, so that a face against the evening can be read.
  const fill = new THREE.DirectionalLight('#ffab86', 0.7);
  fill.position.set(2.5, 3.2, 12);
  scene.add(fill, fill.target);

  const car = plan.car ? makeCar(scene, { ...plan.car.look, at: [cx, land.height(cx, cz), cz], turn: plan.car.turn ?? 18 }) : null;
  const seat = new THREE.Group();
  if (car) {
    seat.position.set(...CAR.seat);
    seat.rotation.y = Math.PI / 2;
    car.body.add(seat);
  } else scene.add(seat);
  const man = plan.someone ? new Someone(seat, plan.someone.look) : null;
  const act = plan.someone ? planActs(plan.someone.acts, { seed: plan.seed || 3, seconds }) : null;
  const can = plan.can ? makeCan(scene, plan.can.look) : null;
  const viewer = new Viewer(scene, plan.viewer.look);
  const walk = planWalk({ walks, turns: plan.viewer.turns, seconds, tall: plan.viewer.look?.tall });
  const camera = new THREE.PerspectiveCamera(plan.viewer.fov ?? 78, width / height, 0.03, 900);
  const outside = new THREE.PerspectiveCamera(40, width / height, 0.05, 900);

  const track = (list, t, key, start = 0) => {
    // a number that moves from one wanted value to the next
    let v = start;
    for (const a of list || []) if (a[key] !== undefined && t >= a.at) v = mix(v, a[key], a.over === 0 ? 1 : reachEase((t - a.at) / (a.over ?? 0.5)));
    return v;
  };
  const places = {
    someone: () => (man ? man.eyePoint() : [0, 1.4, 0]),
    car: () => (car ? car.point([-0.2, 1.05, 0.5]) : [0, 1, 0]),
    door: () => (car ? car.point('lean') : [0, 1, 0]),
    cap: () => (car ? car.point('cap') : [0, 1, 0]),
    bonnet: () => (car ? car.point('bonnet') : [0, 1, 0]),
    can: (t) => canSeen(t),
    shoulder: () => (man ? man.root.localToWorld(V(-0.185, 0.41, 0)).toArray() : [0, 1.4, 0]),
  };
  // Where the eyes find the can. Worked out from the plan alone, because where the hand is depends on where the head looks.
  function canSeen(t) {
    if (!plan.can) return [2, 0.3, 2];
    const on = ([x, z]) => [x, land.height(x, z) + 0.2, z];
    let p = on(plan.can.at);
    for (const a of plan.can.acts ?? []) {
      if (t < a.at) break;
      if (a.held !== undefined) continue;
      const w = walk.at(t);
      const goal = a.to === 'hang' ? [w.x + 0.14 * Math.cos(w.turn) + 0.36 * Math.sin(w.turn), land.height(w.x, w.z) + 0.5, w.z + 0.14 * Math.sin(w.turn) - 0.36 * Math.cos(w.turn)] : a.to === 'pour' ? places.cap() : on(a.to);
      p = p.map((v, i) => mix(v, goal[i], reachEase((t - a.at) / (a.over ?? 1))));
    }
    return p;
  }
  const look = planLooks(plan.viewer.looks, (name, t) => (places[name] || places.someone)(t));

  // Where the eyes are and which way they look, and a place or a direction as they see it: [to the right, up, ahead].
  const sight = { eye: [0, 0, 0], yaw: 0 };
  const seenFrom = ([side, up, ahead], [x, y, z] = [0, 0, 0]) => [x + Math.cos(sight.yaw) * side + Math.sin(sight.yaw) * ahead, y + up, z + Math.sin(sight.yaw) * side - Math.cos(sight.yaw) * ahead];

  function hands(t) {
    const out = {};
    for (const side of ['right', 'left']) {
      const list = plan.viewer.hands?.[side] || [];
      let job = null;
      for (const h of list) {
        if (t < h.at) break;
        const u = reachEase((t - h.at) / (h.over ?? 0.6));
        if (h.to === 'can') {
          // It opens on the way, and closes when it is there.
          const { at, along, back } = grasp(side, canNow.pose, 0);
          job = { at, along, back, fist: true, much: u, pose: mixPose(HANDS.open, HANDS.grip, ease((u - 0.86) / 0.14)), close: ease(u * 1.6) };
          continue;
        }
        const view = h.to === 'view' && seenFrom; // held up into the view, wherever the eyes go: a wave
        const at = h.to == null ? null : Array.isArray(h.to) ? h.to : view ? view(h.near, sight.eye) : places[h.to]();
        const to = at && h.off ? at.map((v, i) => v + h.off[i]) : at;
        const twist = mix(job?.turn?.[1] ?? 0, h.twist ?? 0, u);
        if (!to) job = job && u < 1 ? { ...job, much: (job.much ?? 1) * (1 - u) } : null; // back to hanging
        else job = { at: job && (job.much ?? 1) > 0.5 ? job.at.map((v, i) => mix(v, to[i], u)) : to, much: job && (job.much ?? 1) > 0.5 ? 1 : u, pose: h.pose, close: h.close === undefined ? u : u * h.close, back: view ? view(h.back) : h.back, along: view ? view(h.along) : h.along, ...(twist && { turn: [0, twist, 0] }) };
      }
      if (job) out[side] = job;
    }
    return out;
  }

  // ---------- The can: on the ground, in a hand, over the opening of the tank ----------
  // It is always in one place. What a hand holds hangs from it and pulls it down, and while it is poured the hands follow the can.
  const UP = V(0, 1, 0);
  const matrix = (x, y, p) => new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y)).setPosition(p);
  const turnedTo = (x, y, own, to) => { const m = matrix(x, y, V()); return m.setPosition(V().copy(to).sub(own.clone().applyMatrix4(m))); };
  const onGround = ([x, z], turn = 0) => matrix(V(Math.cos(turn), 0, -Math.sin(turn)), UP, V(x, land.height(x, z) - 0.006, z));
  const hanging = (side, w) => {
    const front = V(Math.sin(w.turn), 0, -Math.cos(w.turn));
    const swing = 0.16 * (side === 'right' ? w.armRight : w.armLeft); // it swings along, less than the arm
    return turnedTo(front.clone().multiplyScalar(Math.cos(swing)).addScaledVector(UP, Math.sin(swing)), UP.clone().multiplyScalar(Math.cos(swing)).addScaledVector(front, -Math.sin(swing)), GRIP, viewer.fist(side));
  };
  const pouring = (empty) => {
    const at = V(...car.point('cap'));
    const into = at.clone().sub(V(...car.point([CAR.cap[0], CAR.cap[1], CAR.cap[2] + 1]))).setY(0).normalize();
    const down = mix(38, 58, empty) * RAD; // the emptier it is, the further it has to be tipped
    return turnedTo(into.clone().multiplyScalar(Math.cos(down)).addScaledVector(UP, -Math.sin(down)), UP.clone().multiplyScalar(Math.cos(down)).addScaledVector(into, Math.sin(down)), SPOUT, at.addScaledVector(into, -0.02).addScaledVector(UP, 0.035));
  };
  const parts = () => [V(), new THREE.Quaternion(), V()];
  const [here, there, quat] = [parts(), parts(), new THREE.Quaternion()];
  const between = (a, b, u) => {
    a.decompose(...here);
    b.decompose(...there);
    return new THREE.Matrix4().compose(here[0].lerp(there[0], u), quat.slerpQuaternions(here[1], there[1], u), V(1, 1, 1));
  };
  // { pose, held: the hand that has it, since, pours: 0 to 1, free: it only hangs }
  let canNow = plan.can ? { pose: onGround(plan.can.at, plan.can.turn) } : null;
  function canAt(t, w) {
    let [pose, held, since, pours, free] = [onGround(plan.can.at, plan.can.turn), null, 0, 0, false];
    for (const a of plan.can.acts ?? []) {
      if (t < a.at) break;
      if (a.held !== undefined) { [held, since] = [a.held, a.at]; continue; }
      const u = reachEase((t - a.at) / (a.over ?? 1));
      const goal = a.to === 'hang' ? hanging(held ?? 'right', w) : a.to === 'pour' ? pouring(track(plan.car.acts, t, 'poured')) : onGround(a.to, a.turn);
      pose = u >= 1 ? goal : between(pose, goal, u);
      pours = mix(pours, a.to === 'pour' ? 1 : 0, u);
      free = a.to === 'hang' && u >= 1;
    }
    return { pose, held, since, pours, free };
  }
  // How a hand takes the handle: the thumb towards the spout. Tipped forward, the hand comes from the side, or the wrist would have to break.
  function grasp(side, pose, pours) {
    const [thumb, above] = [V(), V()];
    pose.extractBasis(thumb, above, V());
    const right = V().crossVectors(thumb, above);
    const a = 58 * RAD * pours;
    const from = above.multiplyScalar(Math.cos(a)).addScaledVector(right, Math.sin(a) * (side === 'right' ? 1 : -1)); // where the wrist is
    return { at: GRIP.clone().applyMatrix4(pose).toArray(), along: from.clone().negate().toArray(), back: V().crossVectors(thumb, from).multiplyScalar(side === 'right' ? 1 : -1).toArray() };
  }
  // The other hand carries it from below while it is poured.
  function supports(side, pose, much) {
    const [ahead, above] = [V(), V()];
    pose.extractBasis(ahead, above, V());
    const right = V().crossVectors(ahead, above);
    const along = ahead.multiplyScalar(0.62).addScaledVector(right, side === 'left' ? 0.78 : -0.78).normalize();
    const at = BELOW.clone().applyMatrix4(pose).addScaledVector(along, -0.085).addScaledVector(above, -0.03);
    return { at: at.toArray(), along: along.toArray(), back: above.clone().negate().toArray(), pose: 'open', much, close: much };
  }

  const carState = (t) => ({ shake: track(plan.car.acts, t, 'shake'), light: track(plan.car.acts, t, 'light', plan.car.light ?? 0.75), fuel: track(plan.car.acts, t, 'fuel'), capOff: track(plan.car.acts, t, 'capOff') });
  let now = 0;
  function put(t) {
    now = t;
    const w = walk.at(t);
    land.update(t, [w.right, w.left].map((f) => [f.x, f.up, f.z]));
    if (car) {
      const drives = carAt(plan.car, t);
      const place = drives.rolled ? { at: [drives.at[0], land.height(...drives.at), drives.at[1]], turn: drives.turn } : null;
      if (place || car.left) car.set(t, { ...carState(t), rolled: drives.rolled, turn: drives.steer, dip: drives.leans, place: place ?? { at: [cx, land.height(cx, cz), cz], turn: plan.car.turn ?? 18 } });
      else car.set(t, carState(t));
      car.left = !!place;
    }
    const eye0 = [w.x, land.height(w.x, w.z) + 1.64, w.z];
    if (man) {
      seat.updateWorldMatrix(true, false);
      const local = seat.worldToLocal(V(...eye0)).sub(V(0, 0.62, 0));
      const to = { yaw: Math.atan2(local.x, -local.z) / RAD, pitch: Math.atan2(local.y, Math.hypot(local.x, local.z)) / RAD };
      const a = act(t, to);
      const back = (p) => seat.worldToLocal(V(...p)).toArray();
      for (const side of ['right', 'left']) {
        const h = a.hands[side];
        // On the wheel, unless the story gives the hand something else to do.
        const rim = back(car.steerPoint(side === 'right' ? 0.95 : -0.95));
        if (!h) a.hands[side] = { at: rim, pose: 'grip', back: [side === 'right' ? 0.3 : -0.3, 0.9, -0.25] };
        else a.hands[side] = { ...h, at: h.at.map((v, i) => mix(rim[i], v, h.much ?? 1)) };
      }
      man.set(a);
    }
    const body = { t, walk: w, look: look(t, eye0, w.turn), ground: land.height, crouch: track(plan.viewer.body, t, 'crouch'), lean: track(plan.viewer.body, t, 'lean') };
    Object.assign(sight, { eye: eye0, yaw: body.look.yaw });
    let seen;
    if (can) {
      // First the body as it is without the can in the way, then the can, then the hands at it.
      const before = canAt(t, w);
      const side = before.held;
      const pull = side ? { [side]: ease((t - before.since) / 0.4) } : {};
      const more = { ...body, holds: pull, heavy: pull };
      viewer.set({ ...more, hands: {} });
      canNow = canAt(t, w);
      const jobs = hands(t);
      if (side && !canNow.free) jobs[side] = { ...grasp(side, canNow.pose, canNow.pours), fist: true, much: 1, pose: 'grip', close: 1 };
      else if (side) delete jobs[side];
      if (canNow.pours > 0.02) { const other = side === 'right' ? 'left' : 'right'; jobs[other] = supports(other, canNow.pose, ease(canNow.pours * 1.15)); }
      seen = viewer.set({ ...more, hands: jobs });
      // An arm that is too short brings the can closer instead of letting it float.
      if (side) canNow.pose.setPosition(V().setFromMatrixPosition(canNow.pose).add(viewer.fist(side)).sub(GRIP.clone().applyMatrix4(canNow.pose)));
      can.set(canNow.pose);
    } else seen = viewer.set({ ...body, hands: hands(t) });
    camera.position.copy(seen.eye);
    camera.quaternion.copy(seen.gaze);
    return w;
  }

  const plain = depthOf();
  // The flat materials of the two views that only tell what is where. who: whose it is. parts: every material for itself, so that skin,
  // cloth, paint and path can be told apart. What is behind glass counts, and where glass is in front of it there is blue in the colour.
  const owners = [[land.group, 'land'], [car?.root, 'car'], [man?.root, 'someone'], [viewer.object, 'viewer'], [can?.root, 'can']].filter(([o]) => o);
  const clear = (m) => m.transparent && m.opacity < 0.5;
  const panes = [];
  car?.root.traverse((o) => { if (o.isMesh && clear([o.material].flat()[0])) panes.push(o); });
  const flats = {
    who: () => {
      const made = Object.fromEntries(Object.entries(WHO).map(([name, n]) => [name, flatOf(numbered(n))]));
      return (mesh, m, name) => made[name];
    },
    parts: () => {
      const land_ = land.flatGround([1, 2, 3].map(numbered));
      const stones = flatOf(numbered(1));
      const mine = {}; // the same denim on two people counts as two things, and both hands of somebody as one
      return (mesh, m, name) => {
        if (name === 'land') return mesh === land.ground ? land_ : stones;
        const key = `${name} ${m.name || m.uuid}`;
        const [first, last] = FROM[name];
        const many = (mine[name] ??= new Map());
        if (!many.has(key)) many.set(key, { n: Math.min(last, first + many.size) });
        const part = many.get(key);
        const blue = mesh.name === 'face' ? (mesh.userData.mouth ? MOUTH : mesh.userData.brow ? BROWS : EYES) : onHead(mesh) ? HEAD : 0;
        return (part[blue] ??= flatOf(numbered(part.n, blue)));
      };
    },
  };
  const ready = {};
  const pane = new THREE.MeshBasicMaterial({ color: 0x0000ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const all = () => ({ r: film.renderer, scene, camera, put, land, clear, ...stageOf({ r: film.renderer, scene, owners, land }) });
  let paint = null; // the painted pictures, once they were brought
  let ways = null;

  // mode: 'picture', 'depth' (how far away everything is), 'who' (whose it is), 'parts' (what it is made of), 'painted' (what the painted
  // pictures have more than the stage, laid onto everything, see paint.js) or 'ways' (where everything was at the moment other, see ways.js).
  // glass: false leaves the panes out. The picture model paints a pane that it sees as a white board, and an open frame as clear glass.
  // from: another camera, { from: [x, y, z], to: [x, y, z] }, for looking at it from outside.
  function draw(t, { mode = 'picture', passes = 8, shutter = 1 / 72, from, to, fov, withGrass = true, focus, glass = true, other } = {}) {
    if (from) {
      outside.position.set(...from);
      outside.lookAt(...(to || [0, 1, 0]));
      outside.fov = fov || 40;
      outside.updateProjectionMatrix();
    }
    const eye = from ? outside : camera;
    viewer.object.visible = true;
    for (const pane of panes) pane.visible = glass || mode !== 'picture';
    if (mode === 'picture') {
      const w = walk.at(t);
      lights.frame([mix(w.x, cx, 0.5), 0, mix(w.z, cz, 0.5)], 3 + 0.62 * Math.hypot(w.x - cx, w.z - cz));
      THREE.ShaderChunk[SHADOWS] = softer(usualShadows); // only while the stage is drawn, other films keep theirs
      try {
        film.draw(t, { scene, camera: eye, passes, shutter, lights, update: put, aperture: focus ? 0.006 : 0, focus: focus || 10 });
      } finally {
        THREE.ShaderChunk[SHADOWS] = usualShadows;
      }
      return canvas;
    }
    if (mode === 'painted') { paint.draw(t); return canvas; }
    if (mode === 'ways') { (ways ??= makeWays(all()))(t, other); return canvas; }
    put(t);
    const r = film.renderer;
    const [sky, fog, shadows] = [land.dome.visible, scene.fog, r.shadowMap.enabled];
    land.dome.visible = false;
    scene.fog = null;
    r.shadowMap.enabled = false;
    const back = []; // what has to be put back afterwards
    const set = (o, key, value) => { back.push([o, key, o[key]]); o[key] = value; };
    if (mode === 'depth') {
      scene.overrideMaterial = plain;
      land.group.traverse((o) => { if (o.name === 'grass') set(o, 'visible', withGrass); });
    } else {
      const flat = (ready[mode] ??= flats[mode]());
      // Whoever sits in the car belongs to himself, so the owners go from the outside to the inside.
      const whose = new Map();
      for (const [o, name] of owners) o.traverse((m) => { if (m.isMesh) whose.set(m, name); });
      for (const [mesh, name] of whose) {
        const glass = clear([mesh.material].flat()[0]);
        if (glass && mode === 'parts') set(mesh, 'material', pane);
        else if (mesh.name === 'grass' || mesh === land.dome || glass) set(mesh, 'visible', false);
        else set(mesh, 'material', Array.isArray(mesh.material) ? mesh.material.map((m) => flat(mesh, m, name)) : flat(mesh, mesh.material, name));
      }
    }
    r.setRenderTarget(null);
    r.setClearColor(0, 1);
    eye.clearViewOffset();
    r.clear();
    r.render(scene, eye);
    scene.overrideMaterial = null;
    for (const [o, key, value] of back.reverse()) o[key] = value;
    r.shadowMap.enabled = shadows;
    land.dome.visible = sky;
    scene.fog = fog;
    return canvas;
  }

  return {
    seconds,
    walk,
    draw,
    // pictures: [{ at: seconds, url }], what leftOver in src/encounter/grade.js made of the paintings. They have to be there before 'painted'.
    async bring(pictures) {
      paint ??= makePaint(all());
      await paint.bring(pictures);
    },
    // What is where at a moment, for sound, tests and the memory of the scene.
    facts(t) {
      put(t);
      return {
        eye: viewer.eye.toArray(),
        gaze: viewer.gaze.toArray(),
        hands: { right: viewer.wrists.right.toArray(), left: viewer.wrists.left.toArray() },
        someone: man?.eyePoint(),
        can: can?.root.getWorldPosition(V()).toArray(),
        speed: walk.speed(t),
      };
    },
    get now() {
      return now;
    },
    close: () => film.close(),
  };
}
export { clamp };
