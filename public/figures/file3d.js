// What is in a 3D file (glTF 2.0, as .glb or .gltf): its parts, movements, face, size and who made it, and what is missing, in plain words. It only
// reads, so the server (src/figures3d.js) and the page (figure3d.js) say the same about a file, with the same names.
const GLB = 0x46546c67; // "glTF"
const [JSON_PART, BIN_PART] = [0x4e4f534a, 0x004e4942];
const said = (message) => Object.assign(new Error(message), { status: 400 });
const list = (value) => (Array.isArray(value) ? value : []);

// ---------- Opening a file ----------
// What somebody may choose by mistake, and what they can do about it.
const OTHERS = [
  [/^Kaydara FBX|^; FBX/, 'This is an FBX file. The app reads GLB and GLTF. Blender can turn it into one: File > Import > FBX, then File > Export > glTF 2.0.'],
  [/^BLENDER|^\x28\xb5\x2f\xfd/, 'This is a Blender project. Open it in Blender and choose File > Export > glTF 2.0, then take the .glb file.'],
  [/^PK\x03\x04[^]*?\.usd/, 'This is a USDZ file from Apple. The app reads GLB and GLTF. Blender can turn it into one: File > Import > USD, then File > Export > glTF 2.0.'],
  [/^PK\x03\x04/, 'This is a ZIP file. Open it first, then choose the .glb file inside, or the .gltf file together with everything beside it.'],
  [/^(#[^\n]*\n|\s)*(mtllib|o|g|v) \S/, 'This is an OBJ file, which can’t hold a skeleton or a movement. The app reads GLB and GLTF. Blender can turn it into one: File > Import > Wavefront, then File > Export > glTF 2.0.'],
  [/^ply\s|^solid\s/, 'This file only holds a shape without colours. The app reads GLB and GLTF.'],
  [/^\x89PNG|^\xff\xd8\xff|^RIFF|^GIF8/, 'This is a picture and not a 3D file.'],
];
const asBytes = (data) => (data instanceof Uint8Array ? data : new Uint8Array(data));

// bytes: an ArrayBuffer, a Uint8Array or a Buffer. Gives { json, bin }: the description of the file and the numbers that lie beside it in a .glb.
// Throws one sentence that somebody can do something with.
export function opened(data) {
  const bytes = asBytes(data);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12) throw said('This file is empty.');
  let [json, bin] = [null, null];
  if (view.getUint32(0, true) === GLB) {
    if (view.getUint32(4, true) !== 2) throw said('This is an old kind of GLB file (version 1). Save it again as glTF 2.0, for example with Blender.');
    if (view.getUint32(8, true) > bytes.length) throw said('This file ends in the middle. Download it or save it once more.');
    for (let at = 12; at + 8 <= bytes.length;) {
      const [long, kind] = [view.getUint32(at, true), view.getUint32(at + 4, true)];
      const part = bytes.subarray(at + 8, at + 8 + long);
      if (kind === JSON_PART && !json) json = part;
      if (kind === BIN_PART && !bin) bin = part;
      at += 8 + long + ((4 - (long % 4)) % 4);
    }
    if (!json) throw said('This GLB file has nothing in it that the app can read.');
  } else {
    const start = Array.from(bytes.subarray(0, 600), (b) => String.fromCharCode(b)).join('');
    if (!/^(\xef\xbb\xbf)?\s*\{/.test(start)) throw said(OTHERS.find(([looks]) => looks.test(start))?.[1] ?? 'The app can’t read this file. It reads 3D files in the formats GLB and GLTF.');
    json = bytes;
  }
  try { json = JSON.parse(new TextDecoder().decode(json).replace(/^\ufeff/, '')); } catch { throw said('This 3D file is broken: its description can’t be read. Download it or save it once more.'); }
  if (!json?.asset || !list(json.nodes).length) throw said('There is no 3D object in this file.');
  if (!/^2\b/.test(String(json.asset.version))) throw said('This is an old kind of GLTF file. Save it again as glTF 2.0, for example with Blender.');
  return { json, bin };
}

// The files that have to lie beside a .gltf, as they are called there.
const inside = (uri) => /^data:/i.test(uri);
export const needsOf = (json) => [...new Set([...list(json.buffers), ...list(json.images)].map((x) => x.uri).filter((uri) => uri && !inside(uri)).map((uri) => { try { return decodeURIComponent(uri); } catch { return uri; } }))];

// Puts everything that a file needs into one: files is { 'scene.bin': bytes, 'textures/skin.png': bytes }. Gives the bytes of a .glb. The file itself
// stays as it is. What isn't there is left out, see missingOf().
export function packed(data, files = {}) {
  const { json: from, bin } = opened(data);
  const json = structuredClone(from);
  const lying = Object.entries(files).map(([name, bytes]) => [name.replace(/^\.?\//, '').toLowerCase(), asBytes(bytes)]);
  // The browser hands over single files without their folder.
  const find = (uri) => {
    if (inside(uri)) return fromText(uri);
    let name = uri;
    try { name = decodeURIComponent(uri); } catch { /* as it stands there */ }
    name = name.replace(/^\.?\//, '').toLowerCase();
    return (lying.find(([n]) => n === name) ?? lying.find(([n]) => n.split('/').at(-1) === name.split('/').at(-1)))?.[1] ?? null;
  };
  const parts = [];
  let size = 0;
  const add = (bytes) => { const at = size; const gap = (4 - (bytes.length % 4)) % 4; parts.push(bytes, new Uint8Array(gap)); size += bytes.length + gap; return at; };
  const starts = list(json.buffers).map((buffer, i) => {
    const bytes = buffer.uri ? find(buffer.uri) : i === 0 ? bin : null;
    if (!bytes) throw said(buffer.uri ? `A file is missing that belongs to this one: ${needsOf({ buffers: [buffer] })[0] ?? 'its shapes'}. Choose both together.` : 'The shapes are missing in this file. Save it once more.');
    return add(bytes.subarray(0, buffer.byteLength ?? bytes.length));
  });
  json.bufferViews = list(json.bufferViews).map((view) => ({ ...view, buffer: 0, byteOffset: (view.byteOffset ?? 0) + (starts[view.buffer] ?? 0) }));
  for (const image of list(json.images)) {
    if (!image.uri) continue;
    const bytes = find(image.uri);
    if (!bytes) { image.lost = true; continue; }
    image.bufferView = json.bufferViews.push({ buffer: 0, byteOffset: add(bytes), byteLength: bytes.length }) - 1;
    image.mimeType ??= kindOfPicture(bytes);
    delete image.uri;
  }
  json.buffers = [{ byteLength: size }];
  if (!json.bufferViews.length) delete json.bufferViews;
  withoutLost(json);
  const words = new TextEncoder().encode(JSON.stringify(json));
  const text = new Uint8Array(words.length + ((4 - (words.length % 4)) % 4)).fill(0x20);
  text.set(words);
  const all = new Uint8Array(12 + 8 + text.length + 8 + size);
  const view = new DataView(all.buffer);
  [GLB, 2, all.length, text.length, JSON_PART].forEach((n, i) => view.setUint32(i * 4, n, true));
  all.set(text, 20);
  view.setUint32(20 + text.length, size, true);
  view.setUint32(24 + text.length, BIN_PART, true);
  let at = 28 + text.length;
  for (const part of parts) { all.set(part, at); at += part.length; }
  return all;
}
function fromText(uri) {
  const [, kind, words] = /^data:([^,]*),([^]*)$/i.exec(uri) ?? [];
  if (kind === undefined) return null;
  if (!/;base64/i.test(kind)) return new TextEncoder().encode(decodeURIComponent(words));
  const raw = atob(words.replace(/\s/g, ''));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
// A surface whose picture is missing keeps its colour.
function withoutLost(json) {
  const gone = new Set(list(json.textures).map((t, i) => (list(json.images)[t.source]?.lost ? i : -1)).filter((i) => i >= 0));
  if (gone.size) {
    const clean = (x) => { for (const [key, value] of Object.entries(x ?? {})) if (value && typeof value === 'object') { if (/Texture$/.test(key) && gone.has(value.index)) delete x[key]; else clean(value); } };
    list(json.materials).forEach(clean);
  }
  for (const image of list(json.images)) if (image.lost) { delete image.lost; delete image.uri; image.bufferView = 0; image.mimeType = 'image/png'; image.extras = { lost: true }; }
}

// ---------- Its parts ----------
// Every part by its name in the file. Two with the same name are "Arm" and "Arm (2)".
function named(all, otherwise) {
  const used = new Map();
  return list(all).map((x, i) => {
    const name = String(x?.name ?? '').trim() || `${otherwise} ${i + 1}`;
    const n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    return n > 1 ? `${name} (${n})` : name;
  });
}
export const namesOf = (json) => named(json.nodes, 'Part');
const jointsOf = (json) => new Set(list(json.skins).flatMap((s) => list(s.joints)));
export function parentsOf(json) {
  const above = [];
  list(json.nodes).forEach((node, i) => list(node.children).forEach((child) => { above[child] = i; }));
  return above;
}
// What can be turned: the bones of the skeleton, or the single parts of something that has none, such as the wheels of a car.
export function bonesOf(json) {
  const [names, joints] = [namesOf(json), jointsOf(json)];
  return names.filter((_, i) => (joints.size ? joints.has(i) || (json.nodes[i].mesh !== undefined && json.nodes[i].skin === undefined) : json.nodes[i].name));
}

// "mixamorig:LeftForeArm", "forearm.L", "DEF-forearm.L", "Bip01 L Forearm" and "lForearmBend" are the same part of a body.
const PREFIX = new Set(['mixamorig', 'bip', 'def', 'org', 'mch', 'jnt', 'joint', 'bone', 'j', 'c', 'cc', 'base', 'character', 'rig', 'sk', 'b', 'adj', 'sec', 'armature', 'bind', 'skin', 'ctrl', 'geo', 'mesh', 'node']);
const END = /^(end|top|nub|tip|tail|site|effector|target|pole|ik|twist|roll|share|helper|socket|attach|hold)$/;
const FINGER = /^(thumb|index|middle|ring|pinky|little|finger|digit|metacarpal|carpal)/;
const ROLES = [
  ['wheel', (w, t) => /\b(wheel|tire|tyre)s?\b/.test(t) && !/steer|arch|house|well|cover|spare/.test(t)],
  ['steering', (w, t) => /steer|\bhandlebars?\b/.test(t)],
  ['eye', (w) => /^eyes?(ball)?$/.test(w[0]) && w.length === 1],
  ['jaw', (w) => /^(jaw|mandible)$/.test(w[0])],
  ['head', (w) => w.length === 1 && /^(head|skull)$/.test(w[0])],
  ['neck', (w) => /^neck/.test(w[0])],
  ['fore', (w, t) => /^(fore ?arm|lower ?arm|elbow|ulna|forearm ?bend)\b/.test(t)],
  ['upper', (w, t) => /^(upper ?arm|up ?arm|arm|shldr|shldr bend|humerus|bicep)$/.test(t)],
  ['collar', (w, t) => /^(shoulder|clavicle|collar)\b/.test(t)],
  ['hand', (w) => /^(hand|wrist|palm)$/.test(w[0]) && w.length === 1],
  ['toe', (w) => /^(toes?|ball|toebase)$/.test(w[0])],
  ['foot', (w) => /^(foot|ankle)$/.test(w[0])],
  ['shin', (w, t) => /^(calf|shin|knee|tibia|lower ?leg|leg)$/.test(t)],
  ['thigh', (w, t) => /^(thigh|thigh bend|up ?leg|upper ?leg|femur)$/.test(t)],
  ['hips', (w) => /^(hips?|pelvis)$/.test(w[0]) && w.length === 1],
  ['chest', (w, t) => /^(chest|upper ?chest|torso|abdomen|spine)\b/.test(t)],
];
// { role, side }, side is 'left' or 'right' of whoever it is, or null.
export function roleOf(name) {
  const cut = String(name).replace(/ \(\d+\)$/, '').split(/[:|]/).at(-1);
  const all = cut.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g)?.map((w) => w.toLowerCase()) ?? [];
  const side = all.some((w) => w === 'l' || w === 'left') ? 'left' : all.some((w) => w === 'r' || w === 'right') ? 'right' : null;
  const words = all.filter((w, i) => !/^\d+$/.test(w) && !/^(l|r|left|right)$/.test(w) && !(PREFIX.has(w) && i < all.length - 1));
  if (!words.length || words.some((w) => END.test(w) || FINGER.test(w))) return null;
  const text = words.join(' ');
  const role = ROLES.find(([, is]) => is(words, text))?.[0];
  return role ? { role, side } : null;
}
// Which part is which: { head, neck, jaw, hips, chest: [], left: { upper, fore, hand, thigh, shin, foot, toe, eye, collar }, right: { … }, wheels: [] },
// each one the number of the part. The first one from the top counts, so a second head on a string of beads doesn't.
export function rolesOf(json) {
  const [names, joints, above] = [namesOf(json), jointsOf(json), parentsOf(json)];
  const depth = (i) => { let n = 0; for (let k = i; above[k] !== undefined && n < 200; k = above[k]) n += 1; return n; };
  const found = { chest: [], wheels: [], left: {}, right: {} };
  const order = names.map((_, i) => i).filter((i) => !joints.size || joints.has(i) || json.nodes[i].mesh !== undefined).sort((a, b) => depth(a) - depth(b) || a - b);
  for (const i of order) {
    const is = roleOf(names[i]);
    if (!is) continue;
    const { role, side } = is;
    if (role === 'wheel') found.wheels.push(i);
    else if (role === 'chest') found.chest.push(i);
    else if (['head', 'neck', 'jaw', 'hips', 'steering'].includes(role)) found[role] ??= i;
    else if (side) found[side][role] ??= i;
  }
  // The standard for characters, VRM, says it itself.
  const bones = json.extensions?.VRMC_vrm?.humanoid?.humanBones ?? Object.fromEntries(list(json.extensions?.VRM?.humanoid?.humanBones).map((b) => [b.bone, b]));
  const VRM = { upperArm: 'upper', lowerArm: 'fore', hand: 'hand', upperLeg: 'thigh', lowerLeg: 'shin', foot: 'foot', toes: 'toe', eye: 'eye', shoulder: 'collar' };
  for (const [bone, { node }] of Object.entries(bones)) {
    if (!Number.isInteger(node)) continue;
    const [, side, part] = /^(left|right)([A-Z].*)$/.exec(bone) ?? [];
    const role = part && VRM[part[0].toLowerCase() + part.slice(1)];
    if (role) found[side][role] = node;
    else if (['head', 'neck', 'jaw', 'hips'].includes(bone)) found[bone] = node;
  }
  if (found.hips === undefined && found.left.thigh !== undefined && joints.has(above[found.left.thigh])) found.hips = above[found.left.thigh];
  return found;
}
// A skeleton with two arms and two legs that hang together, that can be taught to walk. Some files have all their bones side by side: those can't.
export function isBody(json, { left, right } = rolesOf(json)) {
  const above = parentsOf(json);
  const under = (part, over) => { for (let i = above[part]; i !== undefined; i = above[i]) if (i === over) return true; return false; };
  return [left, right].every((s) => [['upper', 'fore'], ['thigh', 'shin'], ['shin', 'foot']].every(([over, part]) => s[over] !== undefined && s[part] !== undefined && under(s[part], s[over]))
    && (s.hand === undefined || under(s.hand, s.fore)));
}
// The fingers of a hand, each one from the hand outwards: { thumb: [bones], fingers: [[bones], …] }.
export function fingersOf(json, hand) {
  const [names, joints] = [namesOf(json), jointsOf(json)];
  const found = { thumb: [], fingers: [] };
  const follow = (i, chain) => {
    const next = list(json.nodes[i].children).filter((c) => joints.has(c));
    if (next.length) { for (const c of next) follow(c, [...chain, c]); return; }
    const from = chain.findIndex((c) => /thumb|index|middle|ring|pink(y|ie)|little|finger|digit/i.test(names[c]) && !/metacarp|carpal|palm/i.test(names[c]));
    if (from < 0) return;
    const bones = chain.slice(from, from + 3);
    if (/thumb|finger[ _]?0$/i.test(names[bones[0]])) found.thumb = bones; else found.fingers.push(bones);
  };
  if (hand !== undefined) follow(hand, []);
  return found;
}

// ---------- What the app can teach it ----------
// Two steps take so many seconds, a foot goes so far to the front and to the back (in lengths of the leg), and is on the ground for this share of the time.
export const STEPS = { seconds: 1.1, far: 0.36, down: 0.6 };
// The movements for a body that has none of its own (moves3d.js). seconds: how long until it begins again. pace: how fast it goes forward, in lengths of its
// legs a second.
export const MOVES = {
  Stands: { seconds: 12 },
  Walks: { seconds: STEPS.seconds, pace: (2 * STEPS.far) / STEPS.down / STEPS.seconds },
  'Waves goodbye': { seconds: 1.6 },
  'Reaches forward': { seconds: 1.2 },
  Sits: { seconds: 12 },
  'Sits at a steering wheel': { seconds: 12 },
  'Kneels down': { seconds: 1.6 },
};

// ---------- Where everything is ----------
// Matrices as in the file: sixteen numbers, column after column.
const times = (a, b) => Array.from({ length: 16 }, (_, i) => { const [c, r] = [Math.floor(i / 4), i % 4]; return a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; });
function matrixOf({ matrix, translation: [x, y, z] = [0, 0, 0], rotation: [a, b, c, d] = [0, 0, 0, 1], scale: [i, j, k] = [1, 1, 1] }) {
  return matrix ?? [(1 - 2 * (b * b + c * c)) * i, 2 * (a * b + c * d) * i, 2 * (a * c - b * d) * i, 0, 2 * (a * b - c * d) * j, (1 - 2 * (a * a + c * c)) * j, 2 * (b * c + a * d) * j, 0,
    2 * (a * c + b * d) * k, 2 * (b * c - a * d) * k, (1 - 2 * (a * a + b * b)) * k, 0, x, y, z, 1];
}
// Where each part of the scene lies, by its number. A part that isn't in the scene has none.
export function matricesOf(json) {
  const found = [];
  const walk = (i, above) => { if (found[i] || !json.nodes[i]) return; found[i] = above ? times(above, matrixOf(json.nodes[i])) : matrixOf(json.nodes[i]); for (const child of list(json.nodes[i].children)) walk(child, found[i]); };
  for (const i of list(json.scenes?.[json.scene ?? 0]?.nodes)) walk(i, null);
  return found;
}
// Where it looks in the file, in degrees from +z and to its left: from heel to toe, else from what is left and right of it, else from the back wheels to
// the front ones. Always a quarter of a turn, 0 when nothing tells.
export function aheadOf(json, roles = rolesOf(json)) {
  const { left, right, head, wheels } = roles;
  const at = matricesOf(json).map((m) => [m[12], m[14]]);
  const way = [0, 0];
  const add = (a, b, one = true) => { if (!at[a] || !at[b]) return; const [x, z] = [at[a][0] - at[b][0], at[a][1] - at[b][1]]; const long = one ? Math.hypot(x, z) : 1; if (long > 1e-9) { way[0] += x / long; way[1] += z / long; } };
  for (const s of [left, right]) add(s.toe, s.foot);
  if (Math.hypot(...way) < 1e-4) {
    way.fill(0);
    for (const role of ['thigh', 'upper', 'eye', 'foot', 'hand']) add(left[role], right[role]);
    way.splice(0, 2, -way[1], way[0]);
  }
  if (Math.hypot(...way) < 1e-4 && wheels.length >= 4) {
    way.fill(0);
    const names = namesOf(json);
    const share = (i) => (/front|vorn|avant|(^|[^a-z])f[lr]?([^a-z]|$)/i.test(names[i]) ? 1 : /rear|back|(^|[^a-z])[rb][lr]?([^a-z]|$)/i.test(names[i]) ? -1 : 0);
    const [front, rear] = [wheels.filter((i) => share(i) > 0 && at[i]), wheels.filter((i) => share(i) < 0 && at[i])];
    for (const a of front) for (const b of rear) add(a, b, false);
  }
  if (Math.hypot(...way) < 1e-4 || (head === undefined && !wheels.length && left.toe === undefined && left.thigh === undefined)) return 0;
  return Math.round(Math.atan2(way[0], way[1]) / (Math.PI / 2)) * 90;
}
// Some programs count in centimetres or inches. How many metres one of its units most likely is, for a body of this height.
export const metresFor = (tall, body) => (!body || (tall > 0.3 && tall < 5) ? 1 : [0.01, 0.0254, 0.001, 0.3048, 100].find((m) => tall * m > 0.8 && tall * m < 2.6) ?? 1);

// ---------- Its movements and its face ----------
// "Armature|walk_cycle|BaseLayer" is a walk cycle. A name that only says which program made it is no name.
function labelOf(name, i) {
  const said = name.split('|').map((part) => part.trim()).filter((part) => part && !/^(armature|rig|root|scene|animation|anim|mixamo\.com|(base ?)?layer ?\d*|take ?\d*)$/i.test(part)).at(-1);
  const words = said?.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : `Movement ${i + 1}`;
}
export function clipsOf(json) {
  return named(json.animations, 'Movement').map((name, i) => ({
    name, label: labelOf(name, i), seconds: Math.max(0, ...list(json.animations[i].samplers).map((s) => json.accessors?.[s.input]?.max?.[0] ?? 0)),
  }));
}
// The shapes that a face (or anything else) can take, for every mesh: [['smile', 'blink'], …]
export const shapesOf = (json) => list(json.meshes).map((mesh) => {
  const names = mesh.extras?.targetNames ?? mesh.primitives?.[0]?.extras?.targetNames;
  return list(mesh.primitives?.[0]?.targets).map((_, i) => String(list(names)[i] ?? `Shape ${i + 1}`));
});
// Looks that were put together out of several shapes (VRM): { happy: [{ mesh, shape, much }] }
export function looksIn(json) {
  const found = {};
  const { VRMC_vrm: one, VRM: old } = json.extensions ?? {};
  for (const [name, { morphTargetBinds }] of Object.entries({ ...one?.expressions?.preset, ...one?.expressions?.custom })) {
    found[name] = list(morphTargetBinds).map((b) => ({ mesh: json.nodes[b.node]?.mesh, shape: b.index, much: b.weight ?? 1 }));
  }
  for (const { name, presetName, binds } of list(old?.blendShapeMaster?.blendShapeGroups)) {
    found[presetName && presetName !== 'unknown' ? presetName : name] = list(binds).map((b) => ({ mesh: b.mesh, shape: b.index, much: (b.weight ?? 100) / 100 }));
  }
  return Object.fromEntries(Object.entries(found).filter(([, binds]) => binds.length));
}
export const expressionsOf = (json) => [...new Set([...Object.keys(looksIn(json)), ...shapesOf(json).flat()])];

// The same thing is called differently from maker to maker. Each side of the face by itself, or both together.
const SMALL = (name) => name.toLowerCase().replace(/^.*[.:](?=\w)/, '').replace(/[^a-z]/g, '');
const both = (is) => ({ test: (n) => is.test(n) });
const FACE = {
  blink: [both(/^(?:eyes?)?blink(?:s|ing|both|left|right|l|r|eyes?)?$|^eyes?clos(?:e|ed)(?:l|r|left|right)?$|^close(?:d)?eyes?$/)],
  mouth: [both(/^jawopen$|^mouthopen$|^openmouth$|^visemeaa$|^aa?$|^vowela$|^talk$|^mouthah?$/)],
};
// A feeling out of the 52 shapes that most scanned and made faces have (ARKit), or one that the file knows by itself.
export const FEELINGS = {
  happy: { own: /^(happy|joy|smile|smiling|fun|happiness|grin)$/, made: { mouthSmile: 0.75, cheekSquint: 0.45, eyeSquint: 0.2, mouthDimple: 0.2, browInnerUp: 0.1 } },
  sad: { own: /^(sad|sorrow|sadness|frown|unhappy)$/, made: { mouthFrown: 0.7, browInnerUp: 0.85, mouthShrugLower: 0.25, eyeSquint: 0.25, mouthPucker: 0.05 } },
  angry: { own: /^(angry|anger|mad|rage)$/, made: { browDown: 0.95, eyeSquint: 0.45, mouthPress: 0.5, noseSneer: 0.45, mouthFrown: 0.3 } },
  surprised: { own: /^(surprised?|surprise|shocked|astonished)$/, made: { browInnerUp: 0.8, browOuterUp: 0.9, eyeWide: 0.8, jawOpen: 0.3 } },
  scared: { own: /^(scared|fear|afraid|terrified)$/, made: { browInnerUp: 1, browOuterUp: 0.3, eyeWide: 0.8, mouthStretch: 0.6, jawOpen: 0.12 } },
};
const sided = (name) => [name, `${name}Left`, `${name}Right`, `${name}_L`, `${name}_R`].map(SMALL);
// Which shapes make a blink, an open mouth or a feeling: { shapeName: how much }, or null when the face can't do it.
export function faceFor(names, wanted) {
  const small = names.map((n) => [n, SMALL(n)]);
  if (FACE[wanted]) { const hits = small.filter(([, n]) => FACE[wanted].some((is) => is.test(n))); return hits.length ? Object.fromEntries(hits.map(([n]) => [n, 1])) : null; }
  const feeling = FEELINGS[wanted];
  if (!feeling) return null;
  const own = small.find(([, n]) => feeling.own.test(n));
  if (own) return { [own[0]]: 1 };
  const made = Object.entries(feeling.made).flatMap(([part, much]) => small.filter(([, n]) => sided(part).includes(n)).map(([n]) => [n, much]));
  return new Set(made.map(([n]) => SMALL(n).replace(/(left|right|l|r)$/, ''))).size >= 2 ? Object.fromEntries(made) : null;
}
// The shapes that turn the eyes, for faces without bones in them: { left: { in, out, up, down }, right: { … } } or { yaw: …, pitch: … } for both together.
export function gazeFor(names) {
  const small = new Map(names.map((n) => [SMALL(n), n]));
  const one = (side) => Object.fromEntries(['In', 'Out', 'Up', 'Down'].map((way) => [way.toLowerCase(), small.get(`eyelook${way}${side}`.toLowerCase())]).filter(([, n]) => n));
  const [left, right] = [one('Left'), one('Right')];
  if (left.in && left.out && right.in && right.out) return { left, right };
  const all = Object.fromEntries(['Left', 'Right', 'Up', 'Down'].map((way) => [way.toLowerCase(), small.get(`look${way}`.toLowerCase()) ?? small.get(`eyeslook${way}`.toLowerCase())]).filter(([, n]) => n));
  return all.left && all.right ? { all } : null;
}

// ---------- Who made it ----------
export function creditOf(json) {
  const [{ extras = {}, copyright, generator }, one, old] = [json.asset ?? {}, json.extensions?.VRMC_vrm?.meta, json.extensions?.VRM?.meta];
  const text = (v) => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, 300) || undefined;
  const credit = {
    title: text(extras.title) ?? text(one?.name) ?? text(old?.title),
    author: text(extras.author) ?? text(one?.authors) ?? text(old?.author),
    license: text(extras.license) ?? text(one?.licenseUrl) ?? (old?.licenseName && text(`${old.licenseName}`)) ?? text(copyright),
    source: text(extras.source) ?? text(one?.references) ?? text(old?.reference),
    madeWith: text(generator),
  };
  return Object.fromEntries(Object.entries(credit).filter(([, v]) => v));
}

// ---------- What is missing ----------
const KNOWN = new Set(['KHR_binary_glTF', 'KHR_lights_punctual', 'KHR_materials_clearcoat', 'KHR_materials_diffuse_roughness', 'KHR_materials_dispersion', 'KHR_materials_ior',
  'KHR_materials_sheen', 'KHR_materials_specular', 'KHR_materials_transmission', 'KHR_materials_iridescence', 'KHR_materials_anisotropy', 'KHR_materials_unlit', 'KHR_materials_volume',
  'KHR_texture_transform', 'KHR_mesh_quantization', 'KHR_materials_emissive_strength', 'EXT_materials_bump', 'EXT_texture_webp', 'EXT_texture_avif', 'EXT_mesh_gpu_instancing',
  'KHR_materials_pbrSpecularGlossiness', 'VRM', 'VRMC_vrm', 'VRMC_springBone', 'VRMC_materials_mtoon', 'VRMC_node_constraint', 'KHR_xmp_json_ld', 'KHR_xmp', 'KHR_node_visibility']);
const AGAIN = 'Open it in Blender (free) and choose File > Export > glTF 2.0';
const PACKED = {
  KHR_draco_mesh_compression: `The shapes in this file are packed with Draco, which the app can’t unpack yet. ${AGAIN}, without the tick at "Compression".`,
  EXT_meshopt_compression: `The shapes in this file are packed with Meshopt, which the app can’t unpack yet. ${AGAIN}, without the tick at "Compression".`,
  KHR_meshopt_compression: `The shapes in this file are packed with Meshopt, which the app can’t unpack yet. ${AGAIN}, without the tick at "Compression".`,
  KHR_texture_basisu: `The pictures on this figure are stored as KTX2, which the app can’t open yet. ${AGAIN}, with PNG or JPEG at "Images".`,
};
export const extensionsOf = (json) => [...new Set([...list(json.extensionsUsed), ...list(json.extensionsRequired)])];
// Why a file can't be used at all, as one sentence, or null.
export function problemOf(json) {
  const must = list(json.extensionsRequired);
  const why = must.find((x) => PACKED[x]);
  if (why) return PACKED[why];
  const strange = must.find((x) => !KNOWN.has(x));
  if (strange) return `This file needs something that the app doesn’t know (${strange}). ${AGAIN}, then choose that file.`;
  if (!list(json.meshes).some((m) => list(m.primitives).length) || !list(json.nodes).some((n) => n.mesh !== undefined)) return 'There is no shape in this file that can be seen, only a skeleton or a movement.';
  return null;
}
// What it can't do, so that nobody looks for it. lost: names of files that belong to it and weren't chosen.
export function missingOf(json, lost = []) {
  const [roles, shapes, clips, joints] = [rolesOf(json), expressionsOf(json), clipsOf(json), jointsOf(json)];
  const eyes = roles.left.eye !== undefined || roles.right.eye !== undefined || !!gazeFor(shapes);
  const thing = !joints.size && roles.head === undefined && !shapes.length; // a car or a can has no face to miss
  return [
    ...lost.map((name) => `A picture for its surface is missing: ${name}. Choose it together with the file, or that part stays in one plain colour.`),
    !joints.size && !clips.length && !roles.wheels.length && 'It has no skeleton and no movement of its own. It can be moved, turned and made larger or smaller as a whole.',
    joints.size > 0 && !clips.length && (isBody(json, roles) ? 'It has a skeleton, but no movement of its own. The app can make it stand, walk, wave, reach for something, sit and kneel.' : 'It has a skeleton, but no movement of its own, and the app doesn’t recognise arms and legs in it. Single parts can be turned by hand.'),
    !thing && roles.head === undefined && 'The app can’t find its head, so it can’t look at something by itself.',
    !thing && !eyes && 'The eyes can’t move by themselves: the file has no bones and no shapes for them. The head can turn.',
    !thing && !faceFor(shapes, 'blink') && 'It can’t blink: the file has no shape for closed eyes.',
    !thing && !Object.keys(FEELINGS).some((f) => faceFor(shapes, f)) && 'The face can’t change: the file has no shapes for a smile or a frown.',
    ...extensionsOf(json).filter((x) => PACKED[x] && !list(json.extensionsRequired).includes(x)).map(() => 'Some of its pictures or shapes are stored in a way that the app can’t open, and the simpler ones in the file are used.'),
  ].filter(Boolean);
}

// An older way to describe colours, which three.js doesn't know any more. Without this, everything would be white.
export function withColours(json) {
  if (!extensionsOf(json).includes('KHR_materials_pbrSpecularGlossiness')) return json;
  const next = structuredClone(json);
  for (const material of list(next.materials)) {
    const old = material.extensions?.KHR_materials_pbrSpecularGlossiness;
    if (!old || material.pbrMetallicRoughness?.baseColorTexture) continue;
    material.pbrMetallicRoughness = {
      baseColorFactor: old.diffuseFactor ?? [1, 1, 1, 1], ...(old.diffuseTexture && { baseColorTexture: old.diffuseTexture }),
      metallicFactor: 0, roughnessFactor: 1 - (old.glossinessFactor ?? 0.5) * (old.specularGlossinessTexture ? 0.6 : 1),
    };
    delete material.extensions.KHR_materials_pbrSpecularGlossiness;
  }
  for (const key of ['extensionsUsed', 'extensionsRequired']) if (next[key]) { next[key] = next[key].filter((x) => x !== 'KHR_materials_pbrSpecularGlossiness'); if (!next[key].length) delete next[key]; }
  return next;
}
export function kindOfPicture(bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x52 && bytes[8] === 0x57) return 'image/webp';
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[8] === 0x61) return 'image/avif';
  if (bytes[0] === 0xab && bytes[1] === 0x4b) return 'image/ktx2';
  return 'image/png';
}
