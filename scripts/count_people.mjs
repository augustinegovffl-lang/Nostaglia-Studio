// How often is Gemma right about who is in a picture, next to the picture that a clip began with? It counts answers that were written down before.
//
//   node scripts/count_people.mjs <answers.jsonl> <folder with pictures.json>
//
// answers.jsonl: for every picture { id, living: what it said about who is there, sure: { [who]: what it said when it was asked for that one } }, with
// the questions of src/eyes.js. pictures.json: [{ id, set, kind, there, known }]. A set is one clip: the picture that it began with (kind 'first'), good
// moments, and wrong ones. there: how many there really are. known: the app knows from the scene how many there should be. own: seen through the viewer's own eyes.
import fs from 'node:fs';
import path from 'node:path';
import { readLiving, whoIsNew } from '../src/eyes.js';

const [file, folder] = process.argv.slice(2);
if (!folder) { console.error('node scripts/count_people.mjs <answers.jsonl> <folder with pictures.json>'); process.exit(1); }
const pictures = JSON.parse(fs.readFileSync(path.join(folder, 'pictures.json'), 'utf8'));
const said = new Map(fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((a) => [a.id, readLiving(a.living, a.sure)]));
const short = (all) => (all ? all.map((b) => `${b.who}${b.size === 'small' ? ' small' : ''}`).join(' + ') || 'nobody' : 'nothing that can be read');
const tally = {};
for (const first of pictures.filter((p) => p.kind === 'first' && said.has(p.id))) {
  const began = said.get(first.id);
  console.log(`\n${first.set}: begins with ${first.there}, it sees ${short(began)}`);
  for (const p of pictures.filter((x) => x.set === first.set && x.kind !== 'first' && said.has(x.id))) {
    const seen = said.get(p.id);
    const like = first.known ? { ...(first.own && { own: true }), most: first.there, began: first.there, stay: Array.from({ length: first.there }, (_, i) => `somebody ${i + 1}`) } : { most: Math.min(1, first.there) };
    const wrong = began && seen ? whoIsNew(like, began, seen) : [];
    const t = (tally[`${first.known ? 'scenes that the app knows' : 'other clips'}, ${p.kind}`] ??= { pictures: 0, 'called wrong': 0 });
    t.pictures += 1;
    if (wrong.length) t['called wrong'] += 1;
    console.log(`  ${p.id} (${p.kind}, ${p.there} there): ${short(seen)}, so ${wrong.map((w) => w.what).join(' and ') || 'fine'}`);
  }
}
console.table(tally);
