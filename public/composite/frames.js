// The pictures of a movement, or of a film that is the background. They lie one after the other in one file, see pack in src/imports.js, and
// beside it is a list that says where each begins and how long it stays. Only the few that are needed next are fetched and unpacked.
import { pictureAt, startsOf } from './moves.js';

const AT_ONCE = 2 * 1024 * 1024; // bytes in one question
const KEEP = 24; // unpacked pictures, because each needs a few megabytes

export class Frames {
  static async open({ list, frames }) {
    const res = await fetch(list);
    if (!res.ok) throw new Error('the pictures of a movement are missing');
    return new Frames(frames, await res.json());
  }
  constructor(url, { width, height, frames }) {
    Object.assign(this, { url, width, height, frames });
    const { starts, long } = startsOf(frames.map(([, , seconds]) => seconds));
    Object.assign(this, { starts, seconds: long });
    this.packed = new Map(); // number -> promise of the PNG
    this.open = new Map(); // number -> the unpacked picture, the oldest first
    this.opening = new Map();
  }
  get count() { return this.frames.length; }
  // Which picture is shown after so many seconds of the movement, see pictureAt in moves.js.
  at(seconds, loop = 'again') { return pictureAt({ starts: this.starts, long: this.seconds }, seconds, loop); }
  // The PNG of one, together with those that come right after it.
  blob(i) {
    if (this.packed.has(i)) return this.packed.get(i);
    const from = this.frames[i][0];
    let to = i;
    while (to + 1 < this.count && !this.packed.has(to + 1) && this.frames[to + 1][0] + this.frames[to + 1][1] - from <= AT_ONCE) to += 1;
    const end = this.frames[to][0] + this.frames[to][1] - 1;
    const bytes = fetch(this.url, { headers: { range: `bytes=${from}-${end}` } }).then((r) => { if (!r.ok) throw new Error('the pictures of a movement are missing'); return r.arrayBuffer(); });
    bytes.catch(() => { for (let k = i; k <= to; k += 1) this.packed.delete(k); });
    for (let k = i; k <= to; k += 1) {
      const [at, size] = this.frames[k];
      const one = bytes.then((b) => new Blob([b.slice(at - from, at - from + size)]));
      one.catch(() => {});
      this.packed.set(k, one);
    }
    return this.packed.get(i);
  }
  async get(i) {
    const there = this.ready(i);
    if (there) return there;
    if (!this.opening.has(i)) this.opening.set(i, this.blob(i).then((b) => createImageBitmap(b, { premultiplyAlpha: 'premultiply' })).then((picture) => {
      this.open.set(i, picture);
      for (const [k, old] of this.open) { if (this.open.size <= KEEP) break; old.close?.(); this.open.delete(k); }
      return picture;
    }).finally(() => this.opening.delete(i)));
    return this.opening.get(i);
  }
  // The same without waiting: null while it is not there yet.
  ready(i) {
    const there = this.open.get(i);
    if (!there) return null;
    this.open.delete(i); // it is the newest again
    this.open.set(i, there);
    return there;
  }
  // For a preview: unpacks what comes next while the picture before is shown.
  soon(i, n = 4) { for (let k = 0; k < n; k += 1) this.get((i + k) % this.count).catch(() => {}); }
  close() { for (const p of this.open.values()) p.close?.(); this.open.clear(); this.packed.clear(); }
}
