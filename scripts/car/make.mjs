// Builds the whole car and writes it as one file.  node make.mjs <out folder> [rays]
import fs from 'node:fs'; import { CAR, LOOKS, parts } from './parts.mjs'; import { lightOn, SIDES, treeOf } from './bake.mjs';
const [out, many = '192'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const began = performance.now(); const note = (t) => console.log(`${((performance.now() - began) / 1000).toFixed(1)} s  ${t}`);
export const OPEN = [0, 24, 68]; // degrees of the door for which the light is worked out
const all = parts().map((p) => ({ ...p, ...p.mesh() }));
// What is inside of something else is never seen.
let gone = 0;
for (const p of all) {
  const others = all.filter((o) => o !== p && o.sdf && o.group === p.group);
  if (!others.length) continue;
  const n = p.pos.length / 3;
  const hidden = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) hidden[i] = others.some((o) => o.sdf(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]) < -0.0012) ? 1 : 0;
  const keep = [];
  for (let i = 0; i < p.index.length; i += 3) { const t = [p.index[i], p.index[i + 1], p.index[i + 2]]; if (t.every((v) => hidden[v])) gone += 1; else keep.push(...t); }
  const used = new Map(); const [pos, nor] = [[], []];
  p.index = Uint32Array.from(keep, (v) => { if (!used.has(v)) { used.set(v, pos.length / 3); pos.push(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]); nor.push(p.nor[v * 3], p.nor[v * 3 + 1], p.nor[v * 3 + 2]); } return used.get(v); });
  p.pos = Float32Array.from(pos); p.nor = Float32Array.from(nor);
}
const total = all.reduce((s, p) => s + p.pos.length / 3, 0);
note(`${all.length} parts, ${total} points, ${all.reduce((s, p) => s + p.index.length / 3, 0)} triangles, ${gone} that nobody sees are left out`);
let at = 0; for (const p of all) { p.first = at; at += p.pos.length / 3; }
const index = new Uint32Array(all.reduce((s, p) => s + p.index.length, 0)); const albedo = new Float32Array(index.length / 3);
{ let k = 0; for (const p of all) { const l = LOOKS[p.look]; const back = l.metal > 0.5 ? 0.5 : l.colour.reduce((a, b) => a + b) / 3 + 0.02; for (let i = 0; i < p.index.length; i += 1) { index[k + i] = p.index[i] + p.first; } for (let i = 0; i < p.index.length / 3; i += 1) albedo[k / 3 + i] = back; k += p.index.length; } }

// ---------- The light with the door shut, a little open and wide open ----------
// Points in the air as well, for whoever sits there: a grid, and for each of its points the light on six sides of a small cube.
export const AIR = { from: [-1.0, -0.86, -1.0], to: [0.44, 0.62, 0.72], size: [9, 9, 11] };
const air = []; for (let k = 0; k < AIR.size[2]; k += 1) for (let j = 0; j < AIR.size[1]; j += 1) for (let i = 0; i < AIR.size[0]; i += 1) air.push([i, j, k].map((v, c) => AIR.from[c] + ((AIR.to[c] - AIR.from[c]) * v) / (AIR.size[c] - 1)));
const six = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const airPos = Float32Array.from(air.flatMap((p) => six.flatMap(() => p))); const airNor = Float32Array.from(air.flatMap(() => six.flat()));
const lights = []; const airs = [];
for (const deg of OPEN) {
  const a = (deg * Math.PI) / 180; const [c, s] = [Math.cos(a), Math.sin(a)];
  const pos = new Float32Array(total * 3); const nor = new Float32Array(total * 3);
  for (const p of all) for (let i = 0; i < p.pos.length / 3; i += 1) {
    const k = (p.first + i) * 3; let [x, y, z, nx, ny, nz] = [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2], p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]];
    // It opens to the outside, its back end first: x goes to -z.
    if (p.group !== 'body') { const [dx, dz] = [x - CAR.hinge[0], z - CAR.hinge[1]]; [x, z] = [CAR.hinge[0] + dx * c + dz * s, CAR.hinge[1] - dx * s + dz * c]; [nx, nz] = [nx * c + nz * s, -nx * s + nz * c]; }
    pos.set([x, y, z], k); nor.set([nx, ny, nz], k);
  }
  const tri = new Float32Array(index.length * 3); for (let i = 0; i < index.length; i += 1) tri.set(pos.subarray(index[i] * 3, index[i] * 3 + 3), i * 3);
  const tree = treeOf(tri); note(`door at ${deg} degrees: ${tree.info.length / 2} boxes`);
  const one = await lightOn({ tree, pos, nor, index, albedo, many: Math.round(many / 2) }); note('straight light');
  const two = await lightOn({ tree, pos, nor, index, albedo, before: one, many: Number(many) }); note('and what is thrown back');
  lights.push(two);
  airs.push(await lightOn({ tree, pos: airPos, nor: airNor, index, albedo, before: two, many: Number(many) })); note('in the air');
}
// The arm of the side mirror begins behind its glass, and a round stump of it stuck out in front. The glass is a part of a ball: nothing of the arm is outside of it.
{ const { middle, round } = all.find((p) => p.ball).ball; const arm = all.find((p) => p.name === 'arm');
  const out_ = (v) => Math.hypot(...[0, 1, 2].map((k) => arm.pos[v * 3 + k] - middle[k])) > round - 0.0005;
  const stump = arm.index.map((v, i) => { const t = i - (i % 3); return [0, 1, 2].some((k) => out_(arm.index[t + k])) ? 1 : 0; });
  arm.index = arm.index.filter((v, i) => !stump[i]); note(`${stump.reduce((a, b) => a + b, 0) / 3} triangles of the arm that stuck out of the glass are left out`); }
// ---------- One file ----------
// Everything of one kind that moves together is one mesh.
const kinds = new Map(); for (const p of all) { const key = p.name === 'mirror' ? 'mirror' : `${p.group}-${p.look}${p.mirrored ? '-seen' : ''}`; if (!kinds.has(key)) kinds.set(key, []); kinds.get(key).push(p); }
const chunks = []; let size = 0; const lay = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); const here = size; chunks.push(b); size += b.length; const pad = (4 - (size % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); size += pad; } return here; };
const WIDE = 3.2; // metres that a whole number stands for
const meshes = [...kinds].map(([key, list]) => {
  const n = list.reduce((s, p) => s + p.pos.length / 3, 0);
  const [pos, nor, light, idx] = [new Int16Array(n * 4), new Int16Array(n * 4), new Uint8Array(n * SIDES * OPEN.length + 0), []];
  let v = 0;
  for (const p of list) {
    for (let i = 0; i < p.pos.length / 3; i += 1) {
      for (let k = 0; k < 3; k += 1) { pos[(v + i) * 4 + k] = Math.round((p.pos[i * 3 + k] / WIDE) * 32767); nor[(v + i) * 4 + k] = Math.round(p.nor[i * 3 + k] * 32767); }
      for (const [o, l] of lights.entries()) for (let k = 0; k < SIDES; k += 1) light[((v + i) * OPEN.length + o) * SIDES + k] = Math.round(Math.sqrt(Math.min(1, l[(p.first + i) * SIDES + k])) * 255);
    }
    for (const i of p.index) idx.push(i + v);
    v += p.pos.length / 3;
  }
  const small = n < 65536;
  return { key, group: list[0].group, look: list[0].look, mirrored: !!list[0].mirrored, parts: list.map((p) => p.name), points: n, many: idx.length, wide: small ? 2 : 4, pos: lay(pos), nor: lay(nor), light: lay(light), index: lay(small ? Uint16Array.from(idx) : Uint32Array.from(idx)), ...(list[0].ball && { ball: list[0].ball }) };
});
const airOut = new Uint8Array(air.length * 6 * SIDES * OPEN.length);
for (const [o, a] of airs.entries()) for (let i = 0; i < a.length; i += 1) airOut[o * a.length + i] = Math.round(Math.sqrt(Math.min(1, a[i])) * 255);
const head = { CAR, LOOKS, OPEN, WIDE, SIDES, AIR: { ...AIR, at: lay(airOut) }, meshes };
const json = Buffer.from(JSON.stringify(head)); const first = Buffer.alloc(8); first.writeUInt32LE(json.length + ((4 - (json.length % 4)) % 4), 0);
fs.writeFileSync(out + '/car.bin', Buffer.concat([first, Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]), ...chunks]));
note(`${(fs.statSync(out + '/car.bin').size / 1e6).toFixed(2)} MB`);
