// Lays the painted pictures over the stage, like a projector that shines them onto it from where the eyes were at that moment. So the bark of
// a painting stays on its tree while somebody walks past it, and between two paintings one goes over into the other on the things themselves.
//
// What is laid on is not the painting but what it has more than the stage in its colours, see leftOver in src/encounter/grade.js: a picture
// four times as wide. First what has to be added, as 128 + half of it. Then how much it is to be trusted there, because close to an edge the
// painting may lie a point or two beside the stage. Then the first one again for path and meadow, but soft: single blades of grass are other
// ones in every painting, and away from its own moment only the light on them is taken along. Then the first one again for everything else,
// clean up to its edges. What no painting shows stays grey, so nothing is added.
import * as THREE from 'three';

const NOTHING = 0.50196; // 128 of 255
const ALWAYS = 0.03; // how much the paintings count that are not the one before or the one after
const ENOUGH = 0.0004;
const OWN = 0.25; // seconds before and after its moment in which a painting is true up to its last edge
const smooth = (u) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };

const glsl = (keys, { moves = false, ground = false, speaks = false, before = '', bend = '' }) => {
  const each = (line) => Array.from({ length: keys }, (_, k) => line(k)).join('\n');
  return {
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      ${moves ? each((k) => `attribute vec4 was${k}; varying vec4 at${k};`) : 'varying vec3 at;'}
      varying vec3 here;
      ${before}
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        ${moves ? each((k) => `at${k} = was${k};`) : `
        vec4 still = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          still = instanceMatrix * still;
        #endif
        at = (modelMatrix * still).xyz;`}
        ${bend}
        #include <project_vertex>
        vec4 now = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          now = instanceMatrix * now;
        #endif
        here = (modelMatrix * now).xyz;
      }
    `,
    fragmentShader: `
      ${moves ? each((k) => `varying vec4 at${k};`) : 'varying vec3 at;'}
      varying vec3 here;
      ${each((k) => `uniform sampler2D picture${k}, deep${k}; uniform mat4 view${k}; uniform vec3 eye${k}; uniform float much${k}, own${k}, edge${k}${speaks ? `, like${k}` : ''};`)}
      uniform float near, far;
      vec4 sum = vec4(0.);
      // own: how near this is to the moment of the painting, where it is true up to its last edge. edge: how soft its border is here.
      void lay(sampler2D picture, sampler2D deep, mat4 view, vec3 eye, float much, float own, float edge, float like, vec4 at_) {
        vec3 p = at_.xyz;
        vec4 q = view * vec4(p, 1.);
        float facing = ${moves ? 'at_.w' : 'abs(dot(normalize(cross(dFdx(p), dFdy(p)) + 1e-12), normalize(eye - p)))'}; // how much the surface faced the eyes then
        if (q.w < near) return;
        vec2 uv = q.xy / q.w * .5 + .5;
        vec2 inside = min(uv, 1. - uv);
        float rim = smoothstep(0., edge, min(inside.x, inside.y) + .0008);
        // Behind something else at that moment, or in front of the eyes as now?
        float d = texture2D(deep, uv).r;
        float over = q.w - near * far / (far - d * (far - near));
        // How far apart two points of the same surface can be within one point of that picture, and a little more at its own moment.
        float slack = (.003 + q.w * (.0004 + .0009 * sqrt(max(0., 1. - facing * facing)) / max(facing, .05))) * (1. + 3. * own);
        // What is seen in the very moment of the painting was seen then.
        float seen = max(1. - smoothstep(1., 2., over / slack), smoothstep(.9, 1., own));
        // Painted from further away than it is seen now, it is less sharp.
        float close = min(1., length(here - cameraPosition) / max(length(p - eye), .01));
        vec2 at = vec2(clamp(uv.x, .0007, .9993) / 4., clamp(uv.y, .0004, .9996));
        vec3 full = texture2D(picture, at).rgb;
        float sure = texture2D(picture, at + vec2(.25, 0.)).r;
        ${ground ? `
        vec3 soft = texture2D(picture, at + vec2(.5, 0.)).rgb;
        float sharp = seen * rim * max(own, sure * smoothstep(.45, .85, close));
        sum += vec4(mix(soft, full, sharp), 1.) * much * mix(.12, 1., close * close) * mix(.25, 1., sure) * exp(-9. * length(max(-inside, 0.)));` : `
        full = mix(texture2D(picture, at + vec2(.75, 0.)).rgb, full, own);
        // What was only seen from the side is smeared, so there is less of it. Eyes and lips are other ones with every look and word, so a
        // painting only fits as long as they are nearly as they were.
        float amount = max(own, smoothstep(.1, .4, facing) * like);
        sum += vec4(mix(vec3(${NOTHING}), full, amount), 1.) * much * rim * seen * max(own, max(.02, sure) * max(.05, like) * mix(.12, 1., close * close) * smoothstep(.03, .35, facing));`}
      }
      void main() {
        ${each((k) => `lay(picture${k}, deep${k}, view${k}, eye${k}, much${k}, own${k}, edge${k}, ${speaks ? `like${k}` : '1.'}, ${moves ? `at${k}` : 'vec4(at, 1.)'});`)}
        gl_FragColor = vec4(mix(vec3(${NOTHING}), sum.rgb / max(sum.a, 1e-6), min(1., sum.a / ${ENOUGH})), 1.);
      }
    `,
  };
};

// r: the renderer. put(t) brings everything to where it is at a moment. owners: [[object, whose it is]], with 'land' for what never moves.
export function makePaint({ r, scene, camera, put, owners, land, clear }) {
  let keys = [];
  let was = new Map(); // where every point of a mesh was at the moment of each painting
  let dressed = new Map(); // the geometry of a mesh with these places
  let materials = null;
  let look = new Map(); // how eyes, lids and lips were at the moment of each painting
  let faces = new Map(); // and their materials
  const uniforms = {};

  const meshesOf = () => owners.flatMap(([o, name]) => { const list = []; o.traverse((m) => { if (m.isMesh) list.push([m, name]); }); return list; });
  // Whoever sits in the car belongs to himself, so the owners go from the outside to the inside.
  const whose = () => new Map(meshesOf());
  const isThere = (o) => !o || (o.visible && isThere(o.parent));
  const only = (work) => {
    const [sky, fog, shadows] = [land.dome.visible, scene.fog, r.shadowMap.enabled];
    const back = [];
    land.dome.visible = false;
    scene.fog = null;
    r.shadowMap.enabled = false;
    try {
      return work((o, key, value) => { back.push([o, key, o[key]]); o[key] = value; });
    } finally {
      for (const [o, key, value] of back.reverse()) o[key] = value;
      r.shadowMap.enabled = shadows;
      scene.fog = fog;
      land.dome.visible = sky;
    }
  };

  // How much every point of a surface faces the eyes, from 0 to 1, as the fourth number of its place. Smooth over ribs and folds.
  function facingOf(places, { index }, eye) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: (places.length / 4) * 3 }, (_, i) => places[Math.floor(i / 3) * 4 + (i % 3)]), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const [p, n] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < places.length / 4; i += 1) places[i * 4 + 3] = Math.abs(n.fromBufferAttribute(g.attributes.normal, i).dot(p.fromArray(places, i * 4).sub(eye).normalize()));
    g.dispose();
    return places;
  }
  // Where the corners of an eye, a lid or the lips are, seen from the head.
  function cornersOf(mesh) {
    let head = mesh;
    while (head.parent && !head.userData.head) head = head.parent;
    const here = new THREE.Matrix4().copy(head.matrixWorld).invert().multiply(mesh.matrixWorld);
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    return Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(here));
  }
  // The same material for every part of the face, but each with its own likeness.
  function faceOf(mesh) {
    if (!faces.has(mesh)) faces.set(mesh, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uniforms, ...Object.fromEntries(keys.map((_, k) => [`like${k}`, { value: 0 }])) }, ...glsl(keys.length, { moves: true, speaks: true }) }));
    const material = faces.get(mesh);
    const now = isThere(mesh) ? cornersOf(mesh) : null;
    look.get(mesh).forEach((then, k) => { material.uniforms[`like${k}`].value = now && then ? 1 - smooth((Math.max(...then.map((c, i) => c.distanceTo(now[i]))) - 0.004) / 0.008) : 0; });
    return material;
  }

  function forget() {
    for (const k of keys) { k.picture.dispose(); k.target.depthTexture.dispose(); k.target.dispose(); }
    for (const g of dressed.values()) g.made.dispose();
    for (const m of [...Object.values(materials ?? {}), ...faces.values()]) m.dispose();
    [keys, was, dressed, materials, look, faces] = [[], new Map(), new Map(), null, new Map(), new Map()];
  }

  // pictures: [{ at: seconds, url }]
  async function bring(pictures) {
    forget();
    const images = await Promise.all(pictures.map(({ url }) => new THREE.ImageLoader().loadAsync(url)));
    keys = pictures.map(({ at }, k) => {
      const picture = new THREE.Texture(images[k]);
      picture.minFilter = THREE.LinearFilter; // smaller copies would mix the four pictures at their edges
      picture.generateMipmaps = false;
      picture.needsUpdate = true;
      const [w, h] = [Math.round(images[k].width / 4), images[k].height];
      const target = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
      target.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      return { at, picture, target };
    });
    const v = new THREE.Vector3();
    for (const [k, key] of keys.entries()) {
      put(key.at);
      scene.updateMatrixWorld(true);
      camera.clearViewOffset();
      camera.updateMatrixWorld();
      key.view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      key.eye = camera.position.clone();
      only((set) => {
        for (const [mesh, name] of whose()) {
          if (clear([mesh.material].flat()[0])) set(mesh, 'visible', false);
          if (name === 'land') continue;
          const n = mesh.geometry.attributes.position.count;
          const places = new Float32Array(n * 4);
          // What wasn't there at that moment, like the inside of a closed mouth, was in the eyes themselves, where nothing is seen.
          const there = isThere(mesh);
          for (let i = 0; i < n; i += 1) (there ? mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld) : v.copy(key.eye)).toArray(places, i * 4);
          if (!was.has(mesh)) was.set(mesh, []);
          was.get(mesh)[k] = new THREE.BufferAttribute(facingOf(places, mesh.geometry, key.eye), 4);
          if (mesh.name === 'face') look.set(mesh, [...(look.get(mesh) ?? []), there ? cornersOf(mesh) : null]);
        }
        r.setRenderTarget(key.target);
        r.clear();
        r.render(scene, camera);
        r.setRenderTarget(null);
      });
      Object.assign(uniforms, { [`picture${k}`]: { value: key.picture }, [`deep${k}`]: { value: key.target.depthTexture }, [`view${k}`]: { value: key.view }, [`eye${k}`]: { value: key.eye }, [`much${k}`]: { value: 0 }, [`own${k}`]: { value: 0 }, [`edge${k}`]: { value: 0.1 } });
    }
    Object.assign(uniforms, { near: { value: camera.near }, far: { value: camera.far } });
    const material = (how, more = {}) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uniforms, ...more }, ...glsl(keys.length, how) });
    materials = { things: material({ moves: true }), ground: material({ ground: true }), grass: material({ ground: true, before: land.wind.words, bend: land.wind.bend }, land.wind.uniforms) };
  }

  // The same mesh with the places from then. The mouth is a new geometry for every face, so it is looked at each time.
  function withPlaces(mesh) {
    const g = mesh.geometry;
    const old = dressed.get(mesh);
    if (old?.of === g) return old.made;
    old?.made.dispose();
    const made = new THREE.BufferGeometry();
    made.setIndex(g.index);
    for (const name of ['position', 'skinIndex', 'skinWeight']) if (g.attributes[name]) made.setAttribute(name, g.attributes[name]);
    was.get(mesh).forEach((places, k) => made.setAttribute(`was${k}`, places));
    dressed.set(mesh, { of: g, made });
    return made;
  }

  // How much every painting counts at a moment: the one before and the one after it, and the others only where these two don't show a place.
  function weigh(t) {
    const list = [...keys.keys()].sort((a, b) => keys[a].at - keys[b].at);
    const after = list.findIndex((k) => keys[k].at > t);
    const [a, b] = after < 0 ? [list.at(-1), null] : after === 0 ? [list[0], null] : [list[after - 1], list[after]];
    const u = b === null ? 0 : (t - keys[a].at) / (keys[b].at - keys[a].at);
    const s = u * u * (3 - 2 * u);
    for (const k of list) {
      const moved = movedSince(keys[k]);
      uniforms[`much${k}`].value = Math.max(ALWAYS, k === a ? 1 - s : k === b ? s : 0);
      uniforms[`own${k}`].value = (1 - smooth(Math.abs(t - keys[k].at) / OWN)) * (1 - smooth(moved / 0.03));
      uniforms[`edge${k}`].value = Math.min(0.12, Math.max(0.001, moved * 1.5));
    }
  }
  // How far the view has moved since then, as a part of the picture.
  function movedSince({ view, eye }) {
    const back = view.clone().invert();
    const now = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let sum = 0;
    for (const x of [-0.8, 0, 0.8]) for (const y of [-0.8, 0, 0.8]) {
      const there = new THREE.Vector3(x, y, 0.5).applyMatrix4(back).sub(eye).setLength(4).add(eye); // four metres ahead of the eyes
      const p = new THREE.Vector4(there.x, there.y, there.z, 1).applyMatrix4(now);
      sum += p.w < 0.05 ? 1 : Math.min(1, Math.hypot(p.x / p.w - x, p.y / p.w - y) / 2);
    }
    return sum / 9;
  }

  function draw(t) {
    if (!keys.length) throw new Error('There are no paintings to lay on.');
    put(t);
    scene.updateMatrixWorld(true);
    camera.clearViewOffset();
    camera.updateMatrixWorld();
    weigh(t);
    only((set) => {
      for (const [mesh, name] of whose()) {
        if (clear([mesh.material].flat()[0])) { set(mesh, 'visible', false); continue; }
        const made = name === 'land' ? materials[mesh.name === 'grass' ? 'grass' : 'ground'] : mesh.name === 'face' ? faceOf(mesh) : materials.things;
        set(mesh, 'material', Array.isArray(mesh.material) ? mesh.material.map(() => made) : made);
        if (name !== 'land') set(mesh, 'geometry', withPlaces(mesh));
      }
      r.setRenderTarget(null);
      r.setClearColor(0x808080, 1);
      camera.clearViewOffset();
      r.clear();
      r.render(scene, camera);
      r.setClearColor(0, 1);
    });
  }
  return { bring, draw, forget };
}
