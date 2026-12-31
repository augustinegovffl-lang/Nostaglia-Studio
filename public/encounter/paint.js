// Lays the painted pictures over the stage, like a projector that shines them onto it from where the eyes were at that moment. So the bark of
// a painting stays on its tree while somebody walks past it, and between two paintings one goes over into the other on the things themselves.
//
// What is laid on is not the painting but what it has more than the stage in its colours, see leftOver in src/encounter/grade.js: a picture
// eight times as wide. First what has to be added, as 128 + half of it. Then how much it is to be trusted there, because close to an edge the
// painting may lie a point or two beside the stage: red for what is seen, green for what is behind the viewer's own hands and legs, and blue
// is how close these are. Then the first one again for path and meadow, but soft: single blades of grass are other ones in every painting,
// and away from its own moment only the light on them is taken along. Then the first one again for everything else, clean up to its edges.
// Then once more as if the viewer had no body, so that a hand that moves on leaves no hole in the door behind it. Then only the fine folds
// and pores of that body, for when it is held in another way than it was painted, and somebody's brows, clean up to their edges. Then only
// what is fine on somebody, for when he has turned away from the light in which he was painted. And last only what is soft on him, which
// goes on behind the things in front of him. Where eyes, brows and lips are, the clean ones have the skin behind them. What no painting
// shows stays grey, so nothing is added.
import * as THREE from 'three';

const NOTHING = 0.50196; // 128 of 255
const ALWAYS = 0.03; // how much the paintings count that are not the one before or the one after
const ENOUGH = 0.0004;
const OWN = 0.25; // seconds before and after its moment in which a painting is true up to its last edge
const smooth = (u) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };

const WIDE = 8; // so many pictures beside each other
const GRASS = 0.25; // how much a meadow is to be trusted beside its own moment, as in src/encounter/grade.js
const FAR_OFF = [9, 22]; // from so many metres on it is trusted like everything else
// mine: the viewer's own hands and legs, which are in front of everything else.
// speaks: eyes, lids and lips. brow: a brow, which moves on the skin as it is.
// round: somebody's head and body. The evening light lies on one side of them, and it doesn't turn along with them.
const glsl = (keys, { moves = false, ground = false, speaks = false, brow = false, mine = false, round = false, before = '', bend = '' }) => {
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
      ${each((k) => `uniform sampler2D picture${k}, deep${k}; uniform mat4 view${k}; uniform vec3 eye${k}; uniform float much${k}, own${k}, edge${k}${speaks || round || mine ? `, like${k}` : ''}${round ? `, held${k}` : ''};`)}
      uniform float near, far;
      vec3 colour[${keys}];
      float weight[${keys}], inner[${keys}];
      // own: how near this is to the moment of the painting, where it is true up to its last edge. edge: how soft its border is here.
      void lay(int k, sampler2D picture, sampler2D deep, mat4 view, vec3 eye, float much, float own, float edge, float like, float held, vec4 at_) {
        weight[k] = 0.;
        inner[k] = 0.;
        vec3 p = at_.xyz;
        vec4 q = view * vec4(p, 1.);
        float facing = ${moves ? 'at_.w' : 'abs(dot(normalize(cross(dFdx(p), dFdy(p)) + 1e-12), normalize(eye - p)))'}; // how much the surface faced the eyes then
        if (q.w < near) return;
        vec2 uv = q.xy / q.w * .5 + .5;
        vec2 inside = min(uv, 1. - uv);
        float rim = smoothstep(0., edge, min(inside.x, inside.y) + .0008);
        // How far apart two points of the same surface can be within one point of that picture, and a little more at its own moment.
        float slack = (.003 + q.w * (.0004 + .0009 * sqrt(max(0., 1. - facing * facing)) / max(facing, .05))) * (1. + 3. * own);
        // Behind something else at that moment, or in front of the eyes as now? Asked of the four points around it, or it would end in steps.
        vec2 size = vec2(textureSize(deep, 0));
        vec2 grid = uv * size - .5;
        vec2 part = fract(grid);
        float seen = 0.;
        for (int i = 0; i < 4; i++) {
          vec2 next = vec2(i == 1 || i == 3 ? 1. : 0., i > 1 ? 1. : 0.);
          float d = texture2D(deep, (floor(grid) + .5 + next) / size).r;
          float over = q.w - near * far / (far - d * (far - near));
          vec2 share = mix(1. - part, part, next);
          seen += share.x * share.y * (1. - smoothstep(1., 2., over / slack));
        }
        // What is seen in the very moment of the painting was seen then.
        seen = max(seen, smoothstep(.9, 1., own));
        // Painted from further away than it is seen now, it is less sharp.
        float close = min(1., length(here - cameraPosition) / max(length(p - eye), .01));
        vec2 at = vec2(clamp(uv.x, .0007, .9993) / ${WIDE}., clamp(uv.y, .0004, .9996));
        vec3 full = texture2D(picture, at).rgb;
        vec3 trust = texture2D(picture, at + vec2(${1 / WIDE}, 0.)).rgb;
        float sure = trust.${mine ? 'r' : 'g'};
        ${mine ? '' : `// Beside the viewer's hand the painting is only true in its very moment. Then the hand moves on, and what was behind it is plain.
        own *= mix(1., smoothstep(.96, 1., own), trust.b);`}
        ${ground ? `
        vec3 soft = texture2D(picture, at + vec2(${2 / WIDE}, 0.)).rgb;
        sure *= 1. - trust.b; // the ground beside a hand or a shoe
        // Between a thing and the ground beside its outline the numbers of both are mixed, so the least of those around counts.
        vec2 next = 1.5 / vec2(textureSize(picture, 0));
        for (int i = 0; i < 4; i++) sure = min(sure, texture2D(picture, at + vec2(${1 / WIDE}, 0.) + next * vec2(i == 0 ? -1. : i == 1 ? 1. : 0., i == 2 ? -1. : i == 3 ? 1. : 0.)).g);
        // Blades that are close move in the wind and in front of each other, so the server trusts a meadow little. On far hills nobody sees
        // that: there the painted ground stays as it was painted, or it would only look real for the moment of each painting.
        sure = mix(sure, min(1., sure * ${1 / GRASS}.), smoothstep(${FAR_OFF[0]}., ${FAR_OFF[1]}., length(p - eye)));
        sure *= seen * rim; // what stood behind something then counts as little as what is beside its outline, or that outline stays on the hill
        colour[k] = mix(soft, full, max(own * seen * rim, sure * smoothstep(.45, .85, close)));
        weight[k] = much * mix(.12, 1., close * close) * mix(.25, 1., sure) * exp(-9. * length(max(-inside, 0.)));
        inner[k] = 1.;` : `
        // Eyes and lips are either exactly the painted ones or those of the stage. Cleaned up to their edges they would be neither.
        vec3 plain = ${speaks ? 'full' : `texture2D(picture, at + vec2(${(brow ? 5 : mine ? 3 : 4) / WIDE}, 0.)).rgb`};
        ${round ? `// Painted eyes are a little larger than those of the stage. The skin around them only shows that as long as they stay as they are.
        plain = mix(plain, texture2D(picture, at + vec2(${3 / WIDE}, 0.)).rgb, like * (1. - trust.b));
        // When he has turned since, the light of that moment isn't true any more, and a painting that shows him as he is now counts more.
        plain = mix(texture2D(picture, at + vec2(${6 / WIDE}, 0.)).rgb, plain, held);
        like = 1.;` : ''}
        ${mine ? `// The light on a hand belongs to how it was held then. When it has turned since, only its skin is taken along, not the shades on it.
        plain = mix(texture2D(picture, at + vec2(${5 / WIDE}, 0.)).rgb, plain, like);
        like = 1.;` : ''}
        full = mix(plain, full, own);
        // What was only seen from the side is smeared, so there is less of it. Eyes and lips are other ones with every look and word, so a
        // painting only fits as long as they are nearly as they were.
        float amount = max(own, smoothstep(${round || speaks || brow ? '.22, .6' : '.1, .4'}, facing) * like);
        colour[k] = mix(vec3(${NOTHING}), full, amount);
        // A face from far away is never painted so exactly that it fits one from close by.
        float sharp = ${round ? 'max(.005, smoothstep(.3, .8, close))' : 'mix(.12, 1., close * close)'};
        weight[k] = much * step(1e-5, rim * seen) * max(own, max(.02, sure) * max(.05, ${round ? 'held' : 'like'}) * sharp * smoothstep(.03, .35, facing));
        inner[k] = rim * seen * max(own, smoothstep(0., .8, sure)); // beside what stood in front of it then it ends as softly as at its border
        ${round ? `// As long as he is turned as then, he goes on behind the frame of a window as he is beside it.
        colour[k] = mix(mix(vec3(${NOTHING}), texture2D(picture, at + vec2(${7 / WIDE}, 0.)).rgb, held), colour[k], inner[k]);
        inner[k] = mix(inner[k], 1., held);
        weight[k] = max(weight[k], much * .05 * held * rim);` : ''}`}
      }
      void main() {
        ${each((k) => `lay(${k}, picture${k}, deep${k}, view${k}, eye${k}, much${k}, own${k}, edge${k}, ${speaks || round || mine ? `like${k}` : '1.'}, ${round ? `held${k}` : '1.'}, ${moves ? `at${k}` : 'vec4(at, 1.)'});`)}
        float all = 0.;
        for (int k = 0; k < ${keys}; k++) all += weight[k];
        vec3 sum = vec3(0.);
        float share = 0.;
        for (int k = 0; k < ${keys}; k++) {
          float part = weight[k] / max(all, 1e-6);
          sum += colour[k] * part * inner[k];
          share += part * inner[k];
          // At its border a painting goes over softly into what one sees there without it: what the others show of this place, or nothing.
          vec3 theirs = vec3(0.);
          float others = 0.;
          for (int j = 0; j < ${keys}; j++) {
            float w = j == k ? 0. : weight[j] * inner[j];
            theirs += colour[j] * w;
            others += w;
          }
          float rest = part * (1. - inner[k]) / max(others, ${ENOUGH});
          sum += theirs * rest;
          share += others * rest;
        }
        gl_FragColor = vec4(mix(vec3(${NOTHING}), sum + vec3(${NOTHING}) * (1. - share), min(1., all / ${ENOUGH})), 1.);
      }
    `,
  };
};

// What has to be known of a stage to draw it in another way. owners: [[object, whose it is]], with 'land' for what never moves.
export function stageOf({ r, scene, owners, land }) {
  const meshesOf = () => owners.flatMap(([o, name]) => { const list = []; o.traverse((m) => { if (m.isMesh) list.push([m, name]); }); return list; });
  // Whoever sits in the car belongs to himself, so the owners go from the outside to the inside.
  const whose = () => new Map(meshesOf());
  const isThere = (o) => !o || (o.visible && isThere(o.parent));
  // Without sky, haze and shadows. work gets a way to change something of the stage, and all of it is as before afterwards.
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
  return { whose, isThere, only };
}

// r: the renderer. put(t) brings everything to where it is at a moment. The rest is what stageOf knows.
export function makePaint({ r, scene, camera, put, land, clear, whose, isThere, only }) {
  let keys = [];
  let was = new Map(); // where every point of a mesh was at the moment of each painting
  let dressed = new Map(); // the geometry of a mesh with these places
  let materials = null;
  let look = new Map(); // how eyes, lids and lips were at the moment of each painting
  let faces = new Map(); // and their materials
  let [mine, his] = [new Map(), new Map()]; // those of the viewer's own hands and legs, and those of somebody
  let open = {}; // how much somebody's eyes are as then, for the skin around them
  let body = {}; // how far away everything is with the viewer's own body and with eyes, brows and lips, which nothing but these has to know
  const uniforms = {};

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
    if (mesh.userData.brow) return materials.brow;
    if (!faces.has(mesh)) faces.set(mesh, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uniforms, ...body, ...Object.fromEntries(keys.map((_, k) => [`like${k}`, { value: 0 }])) }, ...glsl(keys.length, { moves: true, speaks: true }) }));
    const material = faces.get(mesh);
    faceThen(mesh).forEach((like, k) => { material.uniforms[`like${k}`].value = like; });
    return material;
  }
  // How much it looks now as it did at the moment of each painting, from 0 to 1. An eye that is open further shows what no painting knows.
  function likeThen(mesh) {
    const now = isThere(mesh) ? cornersOf(mesh) : null;
    return look.get(mesh).map((then) => (now && then ? 1 - smooth((Math.max(...then.map((c, i) => c.distanceTo(now[i]))) - 0.004) / 0.008) : 0));
  }
  function faceThen(mesh) {
    const own = likeThen(mesh);
    if (mesh.userData.shuts || mesh.userData.mouth) return own;
    const lids = [...look.keys()].filter((m) => m.userData.up !== undefined && m.parent === (mesh.parent.userData.ball ? mesh.parent.parent : mesh.parent)).map(likeThen);
    return own.map((like, k) => Math.min(like, ...lids.map((l) => l[k])));
  }

  // How much something is held now as at the moment of each painting, from 0 to 1: a few lines from one end of it to another, and how far
  // they have turned since.
  const LINES = 12;
  function heldAs(mesh) {
    const n = mesh.geometry.attributes.position.count;
    const lines = Array.from({ length: LINES }, (_, i) => [Math.floor((i * n) / LINES), Math.floor((((i * 5) % LINES) * n) / LINES + n / 2) % n]).filter(([a, b]) => a !== b);
    const place = (i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
    const now = lines.map(([a, b]) => place(b).sub(place(a)));
    return was.get(mesh).map(({ array }) => {
      const then = lines.map(([a, b]) => new THREE.Vector3().fromArray(array, b * 4).sub(new THREE.Vector3().fromArray(array, a * 4)));
      const turned = then.reduce((sum, v, i) => sum + (v.lengthSq() && now[i].lengthSq() ? v.angleTo(now[i]) : 0), 0) / lines.length;
      return 1 - smooth((turned - 0.1) / 0.4);
    });
  }
  // A material for each of these, because each of them is held in its own way.
  function heldOf(mesh, all, name, how, more = {}) {
    if (!all.has(mesh)) all.set(mesh, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uniforms, ...more, ...Object.fromEntries(keys.map((_, k) => [`${name}${k}`, { value: 0 }])) }, ...glsl(keys.length, { moves: true, ...how }) }));
    const material = all.get(mesh);
    heldAs(mesh).forEach((held, k) => { material.uniforms[`${name}${k}`].value = held; });
    return material;
  }

  function forget() {
    for (const k of keys) { k.picture.dispose(); for (const target of [k.target, k.behind]) { target.depthTexture.dispose(); target.dispose(); } }
    for (const g of dressed.values()) g.made.dispose();
    for (const m of [...Object.values(materials ?? {}), ...faces.values(), ...mine.values(), ...his.values()]) m.dispose();
    [keys, was, dressed, materials, look, faces, mine, his, body, open] = [[], new Map(), new Map(), null, new Map(), new Map(), new Map(), new Map(), {}, {}];
  }

  // pictures: [{ at: seconds, url }]
  async function bring(pictures) {
    forget();
    const images = await Promise.all(pictures.map(({ url }) => new THREE.ImageLoader().loadAsync(url)));
    keys = pictures.map(({ at }, k) => {
      const picture = new THREE.Texture(images[k]);
      picture.minFilter = THREE.LinearFilter; // smaller copies would mix the pictures at their edges
      picture.generateMipmaps = false;
      picture.needsUpdate = true;
      const [w, h] = [Math.round(images[k].width / WIDE), images[k].height];
      const [target, behind] = [0, 1].map(() => {
        const made = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
        made.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
        return made;
      });
      return { at, picture, target, behind }; // behind: how far away everything is without these, so that what is behind them counts as seen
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
        for (const target of [key.target, key.behind]) {
          if (target === key.behind) for (const [mesh, name] of whose()) if (name === 'viewer' || mesh.name === 'face') set(mesh, 'visible', false);
          r.setRenderTarget(target);
          r.clear();
          r.render(scene, camera);
        }
        r.setRenderTarget(null);
      });
      body[`deep${k}`] = { value: key.target.depthTexture };
      Object.assign(uniforms, { [`picture${k}`]: { value: key.picture }, [`deep${k}`]: { value: key.behind.depthTexture }, [`view${k}`]: { value: key.view }, [`eye${k}`]: { value: key.eye }, [`much${k}`]: { value: 0 }, [`own${k}`]: { value: 0 }, [`edge${k}`]: { value: 0.1 } });
    }
    Object.assign(uniforms, { near: { value: camera.near }, far: { value: camera.far } });
    const material = (how, more = {}) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uniforms, ...more }, ...glsl(keys.length, how) });
    open = Object.fromEntries(keys.map((_, k) => [`like${k}`, { value: 0 }]));
    materials = { things: material({ moves: true }), brow: material({ moves: true, brow: true }, body), ground: material({ ground: true }), grass: material({ ground: true, before: land.wind.words, bend: land.wind.bend }, land.wind.uniforms) };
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
      uniforms[`edge${k}`].value = Math.max(0.001, 0.2 * smooth(moved / 0.02));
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
    const lids = [...look.keys()].filter((mesh) => mesh.userData.shuts).map(likeThen);
    keys.forEach((_, k) => { open[`like${k}`].value = lids.length ? Math.min(...lids.map((l) => l[k])) : 1; });
    only((set) => {
      for (const [mesh, name] of whose()) {
        if (clear([mesh.material].flat()[0])) { set(mesh, 'visible', false); continue; }
        const made = name === 'land' ? materials[mesh.name === 'grass' ? 'grass' : 'ground'] : mesh.name === 'face' ? faceOf(mesh) : name === 'viewer' ? heldOf(mesh, mine, 'like', { mine: true }, body) : name === 'someone' ? heldOf(mesh, his, 'held', { round: true }, open) : materials.things;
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
