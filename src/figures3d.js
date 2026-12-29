// Reads a 3D file (GLB or GLTF) without a browser, and says in plain words what is in it, what is missing, and why it can't be used.
import {
  aheadOf, bonesOf, clipsOf, creditOf, expressionsOf, extensionsOf, faceFor, FEELINGS, fingersOf, gazeFor, isBody, kindOfPicture, matricesOf, metresFor, missingOf, MOVES, namesOf, needsOf, opened, packed,
  problemOf, rolesOf,
} from '../public/figures/file3d.js';

const list = (x) => (Array.isArray(x) ? x : []);
const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const MOST = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

// bytes: the file. files: what lies beside a .gltf, { 'scene.bin': bytes, … }. Never throws: { ok, problem, needs, … }, and problem is one sentence for the
// person. needs: the names of the files that belong to it. lost: those of them that weren't given.
export function readFigure(bytes, { files = {} } = {}) {
  let first;
  try { first = opened(asBytes(bytes)).json; } catch (error) { return { ok: false, problem: error.message, needs: [], lost: [] }; }
  const needs = needsOf(first);
  const there = new Set(Object.keys(files).map((name) => name.split('/').at(-1).toLowerCase()));
  const lost = needs.filter((name) => !there.has(name.split('/').at(-1).toLowerCase()));
  const problem = problemOf(first);
  if (problem) return { ok: false, problem, needs, lost, extensions: extensionsOf(first), credit: creditOf(first) };
  let whole;
  try { whole = opened(packed(asBytes(bytes), Object.fromEntries(Object.entries(files).map(([name, data]) => [name, asBytes(data)])))); } catch (error) { return { ok: false, problem: error.message, needs, lost, extensions: extensionsOf(first), credit: creditOf(first) }; }
  const { json, bin } = whole;
  const [names, roles, shapes, clips] = [namesOf(json), rolesOf(json), expressionsOf(json), clipsOf(json)];
  const body = isBody(json, roles);
  const { size, triangles } = shapeOf(json, bin, aheadOf(json, roles));
  if (!size) return { ok: false, problem: 'There is no shape in this file that can be seen.', needs, lost, extensions: extensionsOf(first), credit: creditOf(first) };
  const feelings = Object.keys(FEELINGS).filter((f) => faceFor(shapes, f));
  const moves = body ? Object.keys(MOVES).filter((name) => !clips.some((c) => c.name === name)) : [];
  return {
    ok: true, problem: null, needs, lost, extensions: extensionsOf(first),
    clips, moves, bones: bonesOf(json), head: names[roles.head] ?? null, eyes: [roles.left.eye, roles.right.eye].filter((i) => i !== undefined).map((i) => names[i]), wheels: roles.wheels.map((i) => names[i]),
    expressions: shapes, feelings,
    can: {
      look: roles.head !== undefined, eyes: roles.left.eye !== undefined || roles.right.eye !== undefined || !!gazeFor(shapes), blink: !!faceFor(shapes, 'blink'), mouth: !!faceFor(shapes, 'mouth') || roles.jaw !== undefined,
      feelings: feelings.length > 0, move: clips.length > 0 || body, reach: body && [roles.left.hand, roles.right.hand].some((h) => h !== undefined),
      grip: [roles.left.hand, roles.right.hand].some((h) => fingersOf(json, h).fingers.length), roll: roles.wheels.length > 0,
    },
    size, metres: metresFor(size.y, body), triangles, pictures: picturesOf(json, bin), credit: creditOf(first), missing: missingOf(json, lost.filter((name) => !/\.bin$/i.test(name))),
  };
}
// Everything of it in one .glb, so that the page has one address for it. The file that was given stays as it is.
export const packFigure = (bytes, files = {}) => packed(asBytes(bytes), Object.fromEntries(Object.entries(files).map(([name, data]) => [name, asBytes(data)])));
const asBytes = (data) => (data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength));

// How large it is in the file, turned so that it looks along z, and of how many triangles it is made.
function shapeOf(json, bin, ahead) {
  const [least, most] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  let triangles = 0;
  const places = matricesOf(json);
  places.forEach((place, i) => {
    const node = json.nodes[i];
    if (!place || node.mesh === undefined) return;
    const skin = json.skins?.[node.skin];
    // What has a skeleton lies where its bones are, whatever its own part says.
    const lies = skin ? after(places[skin.joints[0]], numbersOf(json, bin, skin.inverseBindMatrices, 1)) : place;
    for (const { attributes, indices, mode = 4 } of list(json.meshes[node.mesh]?.primitives)) {
      const spots = json.accessors?.[attributes?.POSITION];
      if (!spots || !lies) continue;
      const count = indices === undefined ? spots.count : json.accessors[indices]?.count ?? 0;
      triangles += mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0;
      const by = spots.normalized ? MOST[spots.componentType] ?? 1 : 1;
      const [a, b] = [list(spots.min), list(spots.max)];
      if (a.length < 3 || b.length < 3) continue;
      for (let c = 0; c < 8; c += 1) {
        const v = [0, 1, 2].map((k) => ((c >> k) & 1 ? b : a)[k] / by);
        for (let k = 0; k < 3; k += 1) { const w = lies[k] * v[0] + lies[4 + k] * v[1] + lies[8 + k] * v[2] + lies[12 + k]; least[k] = Math.min(least[k], w); most[k] = Math.max(most[k], w); }
      }
    }
  });
  if (!Number.isFinite(least[0])) return { size: null, triangles: 0 };
  const [x, y, z] = most.map((v, k) => v - least[k]);
  const across = Math.round(ahead / 90) % 2 !== 0;
  return { size: { x: across ? z : x, y, z: across ? x : z }, triangles: Math.round(triangles) };
}
const after = (a, b) => a && (b ? Array.from({ length: 16 }, (_, i) => { const [c, r] = [Math.floor(i / 4), i % 4]; return a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; }) : a);
// The first few entries of a list of decimal numbers in the file, one after the other.
function numbersOf(json, bin, accessor, entries) {
  const a = json.accessors?.[accessor];
  const view = json.bufferViews?.[a?.bufferView];
  if (!view || a.componentType !== 5126 || !bin) return null;
  const long = WIDE[a.type] * entries;
  const from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  if (from + long * 4 > bin.byteLength) return null;
  const data = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  return Array.from({ length: long }, (_, i) => data.getFloat32(from + i * 4, true));
}

// The pictures that lie on it: { name, kind, width, height, bytes }.
function picturesOf(json, bin) {
  return list(json.images).map((image, i) => {
    const view = json.bufferViews?.[image.bufferView];
    if (!view || !bin || image.extras?.lost) return null;
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    return { name: String(image.name ?? '') || `Picture ${i + 1}`, kind: kindOfPicture(bytes), ...widthOf(bytes), bytes: bytes.length };
  }).filter(Boolean);
}
function widthOf(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const nothing = { width: null, height: null };
  try {
    switch (kindOfPicture(bytes)) {
      case 'image/png': return { width: data.getUint32(16), height: data.getUint32(20) };
      case 'image/jpeg':
        for (let at = 2; at + 9 < bytes.length;) {
          if (bytes[at] !== 0xff) { at += 1; continue; }
          const mark = bytes[at + 1];
          if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return { width: data.getUint16(at + 7), height: data.getUint16(at + 5) };
          at += mark === 0xff ? 1 : (mark >= 0xd0 && mark <= 0xd9) || mark === 1 ? 2 : 2 + data.getUint16(at + 2);
        }
        return nothing;
      case 'image/webp': {
        const kind = String.fromCharCode(...bytes.subarray(12, 16));
        if (kind === 'VP8X') return { width: 1 + (data.getUint32(24, true) & 0xffffff), height: 1 + (data.getUint32(27, true) & 0xffffff) };
        if (kind === 'VP8L') { const n = data.getUint32(21, true); return { width: 1 + (n & 0x3fff), height: 1 + ((n >>> 14) & 0x3fff) }; }
        return { width: data.getUint16(26, true) & 0x3fff, height: data.getUint16(28, true) & 0x3fff };
      }
      case 'image/ktx2': return { width: data.getUint32(20, true), height: data.getUint32(24, true) };
      default: return nothing;
    }
  } catch { return nothing; }
}
