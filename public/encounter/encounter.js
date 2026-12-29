// One meeting, seen through the viewer's own eyes. It takes a finished timeline and draws any moment of it: as a picture, as a map of
// how far away everything is, or as flat colours that tell who is who. The painting and the filming AI work from these.
import * as THREE from 'three';
import { createFilm } from '../film/light.js';
import { loadHands } from './hand.js';
import { Viewer } from './body.js';
import { EVENING, makeLand } from './land.js';
import { CAR, makeCar } from './car.js';
import { makeCan } from './can.js';
import { Someone, planActs } from './someone.js';
import { clamp, mix, planLooks, planWalk, reachEase } from './walk.js';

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
const numbered = (n) => new THREE.Vector3(((n & 7) * 32 + 16) / 255, ((n >> 3) * 32 + 16) / 255, 0);
export const WHO = { land: 1, car: 2, someone: 3, viewer: 4, can: 5 };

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
  const land = makeLand(scene, { path: trail, grass, bare: wheels, seed: plan.seed || 7 });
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
  const walk = planWalk({ walks, seconds, tall: plan.viewer.look?.tall });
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
    can: () => (can ? can.root.getWorldPosition(V()).toArray() : [2, 0.3, 2]),
  };
  const look = planLooks(plan.viewer.looks, (name, t) => (places[name] || places.someone)(t));

  function hands(t) {
    const out = {};
    for (const side of ['right', 'left']) {
      const list = plan.viewer.hands?.[side] || [];
      let job = null;
      for (const h of list) {
        if (t < h.at) break;
        const u = reachEase((t - h.at) / (h.over ?? 0.6));
        const to = h.to == null ? null : Array.isArray(h.to) ? h.to : (h.grip ? can.grip() : places[h.to]());
        if (!to) job = job && u < 1 ? { ...job, much: (job.much ?? 1) * (1 - u) } : null; // back to hanging
        else job = { at: job && (job.much ?? 1) > 0.5 ? job.at.map((v, i) => mix(v, to[i], u)) : to, much: job && (job.much ?? 1) > 0.5 ? 1 : u, pose: h.pose, close: h.close === undefined ? u : u * h.close, back: h.back, along: h.along };
      }
      if (job) out[side] = job;
    }
    return out;
  }

  let now = 0;
  function put(t) {
    now = t;
    const w = walk.at(t);
    land.update(t, [w.right, w.left].map((f) => [f.x, f.up, f.z]));
    if (car) car.set(t, { shake: track(plan.car.acts, t, 'shake'), light: track(plan.car.acts, t, 'light', plan.car.light ?? 0.75), fuel: track(plan.car.acts, t, 'fuel'), turn: track(plan.car.acts, t, 'steer'), rolled: track(plan.car.acts, t, 'rolled'), capOff: track(plan.car.acts, t, 'capOff') });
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
    const l = look(t, eye0, w.turn);
    const seen = viewer.set({ t, walk: w, look: l, ground: land.height, hands: hands(t), crouch: track(plan.viewer.body, t, 'crouch'), lean: track(plan.viewer.body, t, 'lean') });
    camera.position.copy(seen.eye);
    camera.quaternion.copy(seen.gaze);
    return w;
  }

  const plain = depthOf();
  // The flat materials of the two views that only tell what is where. who: whose it is. parts: every material for itself, so that skin,
  // cloth, paint and path can be told apart. Glass is left out, because what is behind it counts.
  const owners = [[land.group, 'land'], [car?.root, 'car'], [man?.root, 'someone'], [viewer.object, 'viewer'], [can?.root, 'can']].filter(([o]) => o);
  const clear = (m) => m.transparent && m.opacity < 0.5;
  const flats = {
    who: () => {
      const made = Object.fromEntries(Object.entries(WHO).map(([name, n]) => [name, flatOf(numbered(n))]));
      return (mesh, m, name) => made[name];
    },
    parts: () => {
      const land_ = land.flatGround([1, 2, 3].map(numbered));
      const stones = flatOf(numbered(1));
      const made = new Map();
      return (mesh, m, name) => {
        if (name === 'land') return mesh === land.ground ? land_ : stones;
        if (!made.has(m)) made.set(m, flatOf(numbered(Math.min(63, 4 + made.size))));
        return made.get(m);
      };
    },
  };
  const ready = {};

  // mode: 'picture', 'depth' (how far away everything is), 'who' (whose it is) or 'parts' (what it is made of).
  // from: another camera, { from: [x, y, z], to: [x, y, z] }, for looking at it from outside.
  function draw(t, { mode = 'picture', passes = 8, shutter = 1 / 72, from, to, fov, withGrass = true, focus } = {}) {
    if (from) {
      outside.position.set(...from);
      outside.lookAt(...(to || [0, 1, 0]));
      outside.fov = fov || 40;
      outside.updateProjectionMatrix();
    }
    const eye = from ? outside : camera;
    viewer.object.visible = true;
    if (mode === 'picture') {
      const w = walk.at(t);
      lights.frame([mix(w.x, cx, 0.5), 0, mix(w.z, cz, 0.5)], 3 + 0.62 * Math.hypot(w.x - cx, w.z - cz));
      film.draw(t, { scene, camera: eye, passes, shutter, lights, update: put, aperture: focus ? 0.006 : 0, focus: focus || 10 });
      return canvas;
    }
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
        if (mesh.name === 'grass' || mesh === land.dome || clear([mesh.material].flat()[0])) set(mesh, 'visible', false);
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
