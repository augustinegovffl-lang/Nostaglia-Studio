// The location scout. Before a shot is filmed it looks at it from the planned spot, in a tiny picture that only knows
// distances. When the face cannot be seen, or something stands right in front of the lens, other spots are tried and the
// best one is taken. So nobody has to check by hand where a parked car or a classmate gets in the way.
import * as THREE from 'three';
import { clamp, smooth } from './kit.js';
import { SIZES } from './framing.js';

const [W, H, NEAR, FAR, FACE] = [54, 96, 0.25, 900, 5]; // FACE: the layer of the faces that are looked for
const GOOD = 0.14; // a view this good is taken without looking any further
const POOR = 0.25; // a view worse than this is worth a longer walk
const CLOSER = { vast: 'wide', wide: 'full', full: 'medium', medium: 'close', close: 'tight', tight: 'tight', eyes: 'eyes' };

export function createScout(renderer, scene) {
  const target = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const [whole, front] = [THREE.DoubleSide, THREE.FrontSide].map(
    (side) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side }),
  );
  const camera = new THREE.PerspectiveCamera(30, W / H, NEAR, FAR);
  const dots = new Uint8Array(W * H * 4);
  const V = new THREE.Vector3();
  function depths(material, layer) {
    camera.layers.set(layer);
    scene.overrideMaterial = material;
    renderer.setRenderTarget(target);
    renderer.setClearColor('#ffffff', 1);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, W, H, dots);
    scene.overrideMaterial = null;
    const out = new Float32Array(W * H);
    for (let i = 0; i < out.length; i += 1) {
      const v = (dots[i * 4] + dots[i * 4 + 1] / 256 + dots[i * 4 + 2] / 65536) / 256;
      out[i] = v > 0.99607 && dots[i * 4] === 255 ? FAR : (NEAR * FAR) / (FAR - v * (FAR - NEAR));
    }
    return out;
  }
  return {
    // Glass, light beams and rain are looked through. Call this around a number of looks.
    clear(work) {
      const glass = [];
      scene.traverseVisible((o) => {
        if (o.isMesh && !o.userData.face && [o.material].flat()[0].transparent) {
          glass.push(o);
          o.visible = false;
        }
      });
      const shadows = renderer.shadowMap.autoUpdate;
      const auto = renderer.autoClear;
      renderer.shadowMap.autoUpdate = false;
      renderer.autoClear = false;
      try {
        return work();
      } finally {
        for (const o of glass) o.visible = true;
        renderer.shadowMap.autoUpdate = shadows;
        renderer.autoClear = auto;
        renderer.setRenderTarget(null);
      }
    },
    // How bad a view is: 0 is perfect, 1 is useless. stars: { meshes, head, back } of everybody who has to be seen (back: from
    // any side), points: places that nothing may stand in front of, such as the wall that is about to break.
    rate(view, stars, points = []) {
      camera.fov = view.lens;
      camera.position.set(...view.eye);
      camera.up.set(0, 1, 0);
      camera.lookAt(...view.aim);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      const all = depths(whole, 0);
      let bad = 0;
      let near = Math.hypot(...view.aim.map((v, i) => v - view.eye[i]));
      stars.forEach((star, n) => {
        for (const m of star.meshes) m.layers.enable(FACE);
        const face = depths(front, FACE);
        for (const m of star.meshes) m.layers.disable(FACE);
        let [there, seen, left, right, low, high] = [0, 0, 0, 0, H, 0];
        for (let i = 0; i < face.length; i += 1)
          if (face[i] < FAR) {
            const y = Math.floor(i / W);
            low = Math.min(low, y);
            high = Math.max(high, y);
          }
        // The mouth counts double: a hand in front of it spoils more than one in front of the forehead.
        for (let i = 0; i < face.length; i += 1) {
          const d = face[i];
          if (d >= FAR) continue;
          const y = Math.floor(i / W);
          const weight = y < (low + high) / 2 ? 1.7 : 1;
          there += weight;
          if (all[i] > d - 0.12 - d * 0.01) seen += weight;
          if (i % W === 0) left += 1;
          if (i % W === W - 1) right += 1;
        }
        const at = star.head.getWorldPosition(new THREE.Vector3());
        const to = camera.position.clone().sub(at);
        const far = to.length();
        if (!n) near = Math.min(near, far);
        const facing = V.set(0, 0, 1).transformDirection(star.head.matrixWorld).dot(to.normalize());
        const p = at.project(camera);
        const inside = Math.abs(p.x) < 0.92 && p.y > -0.8 && p.y < 0.96 && p.z < 1;
        const turned = star.back ? 1 : star.beast ? smooth((facing + 0.55) / 0.5) : smooth((facing - 0.12) / 0.5);
        const good = there > 3 && inside ? (seen / there) * turned : star.back && inside ? 1 : 0;
        const cut = Math.abs(left - right) > (high - low) * 0.3 && !star.back ? 0.45 : 0;
        /* half a face at the edge of the picture */ bad = Math.max(bad, 1 - good, cut);
      });
      if (points.length) {
        let free = 0;
        for (const q of points) {
          const p = V.set(...q);
          const d = -p.clone().applyMatrix4(camera.matrixWorldInverse).z;
          p.project(camera);
          const [x, y] = [Math.floor((p.x / 2 + 0.5) * W), Math.floor((p.y / 2 + 0.5) * H)];
          if (x >= 0 && x < W && y >= 0 && y < H && d > 0 && all[y * W + x] > d - 0.9) free += 1;
        }
        bad = Math.max(bad, (1 - free / points.length) * 0.9);
      }
      // Things close to the lens. The lower part of the picture may hold a shoulder or two.
      let close = 0;
      let sum = 0;
      const edge = Math.min(near * 0.45, 9);
      for (let y = 0; y < H; y += 1) {
        const weight = y < H * 0.3 ? 0.45 : 1;
        for (let x = 0; x < W; x += 1) {
          sum += weight;
          if (all[y * W + x] < edge) close += weight;
        }
      }
      return clamp(bad * 0.85 + 0.75 * smooth((close / sum - 0.06) / 0.34));
    },
    // Other places for a camera that is described by a side and a height, closest to the plan first.
    around(o) {
      const up = o.up ?? 4;
      if (o.eye) {
        const turn = (deg, rise = 0, by = 1) => {
          const spin = (eye, aim) => {
            const a = (deg * Math.PI) / 180;
            const [x, z] = [(eye[0] - aim[0]) * by, (eye[2] - aim[2]) * by];
            return [aim[0] + x * Math.cos(a) + z * Math.sin(a), eye[1] + rise, aim[2] - x * Math.sin(a) + z * Math.cos(a)];
          };
          return { eye: spin(o.eye, o.aim), ...(o.eyeTo && { eyeTo: spin(o.eyeTo, o.aimTo || o.aim) }) };
        };
        return [
          turn(16),
          turn(-16),
          turn(0, 1.6),
          turn(0, 0.4, 0.74),
          turn(34, 0.6),
          turn(-34, 0.6),
          turn(20, 1.6, 0.8),
          turn(-20, 1.6, 0.8),
        ];
      }
      if (o.from !== undefined)
        return [
          [28, 0],
          [-28, 0],
          [0, 9],
          [50, 3],
          [-50, 3],
          [24, 12],
          [-24, 12],
        ].map(([a, b]) => ({ from: o.from + a, up: up + b }));
      const side = o.side ?? 24;
      const s = side < 0 ? -1 : 1;
      const size = CLOSER[o.size] || o.size;
      return [
        { side: -side, up },
        { side: side * 0.4, up: up + 3 },
        { side: -side * 0.4, up: up + 3 },
        { side, up: up + 13 },
        { side: -side, up: up + 13 },
        { side: 62 * s, up: up + 4 },
        { side: -62 * s, up: up + 4 },
        { side: side * 0.5, up: up + 5, size, tall: undefined },
        { side: -side * 0.5, up: up + 5, size, tall: undefined },
        { side: 6 * s, up: up + 22 },
        { side: side * 0.5, up: 3, size: SIZES[size] ? 'tight' : size, tall: undefined },
      ];
    },
    // Places further from the plan, for when nothing near it will do: in front of what is in the way (closer, with a wider
    // lens, so just as much is seen), from the other side of the street, or from above.
    beyond(o) {
      if (o.from === undefined) return [];
      const lens = o.lens ?? SIZES[o.size]?.lens ?? SIZES.full.lens;
      return [
        [0, 2, 1.5],
        [26, 3, 1.5],
        [-26, 3, 1.5],
        [0, 5, 2],
        [180, 2, 1],
        [152, 4, 1.4],
        [-152, 4, 1.4],
        [84, 5, 1.5],
        [-84, 5, 1.5],
        [0, 30, 1],
      ].map(([turn, rise, by]) => ({ from: o.from + turn, up: (o.up ?? 4) + rise, lens: Math.min(74, lens * by) }));
    },
    GOOD,
    POOR,
    close() {
      target.dispose();
      whole.dispose();
      front.dispose();
    },
  };
}
