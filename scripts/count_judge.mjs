// Counts how often Gemma notices what is wrong with a story, on stories whose fault is known because it was put in on purpose. Only checks
// that were counted may say how sure they are, see src/inspect/catalogue.js.
//
//   node scripts/count_judge.mjs out.jsonl [words.json] [--pairs] [--count]
//
// Ten finished stories of this app are damaged in three ways: with a dull first line, without their end, and with their lines in another
// order. Then it is asked what the inspector asks, about the good and about the damaged ones, and about five weak first lines. That is about 250
// short questions. Half of the stories come at the very end, so that it can be stopped earlier. Where it can, it says how sure it is instead of a
// word, see prefers in src/inspect/judge.js.
// --pairs: on top of that it chooses between two whole stories and between two ideas, one of them from the app and one dull (84 questions). That
// was counted on 29 December 2026 with other pairs already, see CHOSE in src/inspect/catalogue.js.
// words.json: { videos: [{ id, mode, lines }] }, what is heard in finished videos, which are judged on top of that (12 questions each).
// Every answer is written into out.jsonl right away, and a second start goes on where the first one stopped. --count: nothing is asked, only what
// is there already is counted.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { OWN_IDEAS } from '../src/autopilot/ideas.js';
import { heardLines, judgeStory, prefers, prefersStory, WHOLE } from '../src/inspect/judge.js';
import { ladderFor } from '../src/inspect/rules.js';
import { READY } from '../src/ready-stories.js';
import { withWriter } from '../src/writer.js';

const [out, extra] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const onlyCount = process.argv.includes('--count');
const pairs = process.argv.includes('--pairs');
if (!out) { console.error('Say where the answers go: node scripts/count_judge.mjs out.jsonl'); process.exit(1); }
const known = new Map(fs.existsSync(out) ? fs.readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((l) => l.key).map((l) => [l.key, l]) : []);
const write = (line) => fs.appendFileSync(out, `${JSON.stringify(line)}\n`);

// ---------- The stories and their faults ----------
// The same mix every time, so that two runs can be laid next to each other.
function mixed(lines, seed) {
  const all = [...lines];
  let n = seed;
  for (let i = all.length - 1; i > 0; i -= 1) { n = (n * 1103515245 + 12345) % 2147483648; const k = n % (i + 1); [all[i], all[k]] = [all[k], all[i]]; }
  return all;
}
const DULL = [ladderFor('town')[0], 'In this town, there is a rule that many people find unusual, and today I will tell you everything about it.'];
const WEAK = [...DULL, 'This is a story about a small town and the people who live in it.', 'Hello everybody, today we have a very interesting story about a town.', 'Let me tell you about a mayor who did something unusual one day.'];
// What the real Gemma wrote when it was only asked for "ideas". They are called dull here because nothing in them makes anybody curious.
const DULL_IDEAS = {
  cartoon: ['The gecko wants a juicy fly for breakfast, but clumsily knocks over a stack of colorful pebbles.', 'The sunflower needs more sunlight today, so it strains towards a tall building, blocking the window.',
    'The goldfish desires a new bubble stone, and accidentally releases all the water from its bowl.', 'The houseplant must absorb more moisture, and its roots tangle further with the terracotta pot.',
    'The robin wishes to find a worm for its chick, but startles it away with a sudden hop.', 'The earthworm needs to reach the surface, and gets stuck halfway in a discarded plastic cup.'],
  cinematic: ['The woman examines a chipped ceramic mug, wondering if she should replace it with a new one.', 'A boy traces the worn edges of a single, grey river stone, questioning where it came from.',
    'The elderly man carefully polishes a brass key, searching for the lock it once opened.', 'A young woman holds a faded blue button, wanting to know what garment it belonged to.',
    'The mechanic turns a small, rusted bolt, asking if it will hold the engine together.', 'A gardener gently touches a smooth, round river pebble, thinking about where it will sit.'],
};
const ideas = Object.entries(DULL_IDEAS).flatMap(([mode, dull]) => dull.map((text, n) => ({ key: `${mode} idea ${n + 1}`, good: OWN_IDEAS[mode][n], dull: text })));
const stories = Object.values(READY).map((lines, n) => ({
  id: `town-${n + 1}`, lines, cut: lines.slice(0, Math.round(lines.length * 0.7)), dull: [DULL[0], ...lines.slice(1)], mixed: [lines[0], ...mixed(lines.slice(1), n + 7)],
}));

// ---------- How much memory it takes ----------
let most = 0;
const watch = setInterval(() => {
  const rows = spawnSync('ps', ['-axo', 'pid=,ppid=,rss='], { encoding: 'utf8' }).stdout.trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
  const mine = new Set([process.pid]);
  for (let more = true; more;) { more = false; for (const [pid, from] of rows) if (mine.has(from) && !mine.has(pid)) { mine.add(pid); more = true; } }
  most = Math.max(most, rows.filter(([pid]) => mine.has(pid) && pid !== process.pid).reduce((n, [, , kb]) => n + kb, 0) / 2 ** 20);
}, 3000);

// ---------- Asking ----------
const began = Date.now();
let asked = 0;
let stop = null;
process.on('SIGINT', () => { stop?.(); process.exit(1); });
await withWriter((how) => { stop = how; }, async (free) => {
  const ask = async (prompt) => { asked += 1; const from = Date.now(); const answer = await free.ask(prompt); write({ asked: prompt.system?.slice(0, 90), answer: String(answer).slice(0, 400), seconds: Math.round((Date.now() - from) / 100) / 10 }); return answer; };
  const once = async (key, work) => {
    if (known.has(key) || onlyCount) return;
    const result = await work();
    known.set(key, { key, ...result });
    write({ key, ...result });
    console.log(`${Math.round((Date.now() - began) / 1000)} s  ${key}  ${JSON.stringify(result).slice(0, 180)}`);
  };
  const film = (lines, mode = 'town') => ({ mode, words: lines.flatMap((l, i) => l.split(' ').map((text, k) => ({ text, start: i * 3 + k / 10, end: i * 3 + k / 10 + 0.1 }))), scenes: lines.map((_, i) => ({ from: i * 3, to: i * 3 + 3 })) });
  const aboutStories = async (some) => { for (const s of some) {
    if (heardLines(film(s.lines)).length !== s.lines.length) throw new Error('the lines got mixed up');
    for (const [n, dull] of DULL.entries()) await once(`${s.id} opening ${n + 1}`, async () => ({ wants: 'a', got: await prefers(ask, WHOLE.opening, `"${s.lines[0]}"`, `"${dull}"`) }));
    await once(`${s.id} whole`, async () => ({ story: await judgeStory(film(s.lines), ask, { feeling: 'funny' }) }));
    await once(`${s.id} cut`, async () => ({ story: await judgeStory(film(s.cut), ask, { only: ['ending'] }) }));
    await once(`${s.id} mixed`, async () => ({ story: await judgeStory(film(s.mixed), ask, { only: ['listener'] }) }));
    for (const how of pairs ? ['cut', 'dull', 'mixed'] : []) await once(`${s.id} next to ${how}`, async () => ({ wants: 'a', got: await prefersStory(ask, s.lines, s[how]) }));
  } };
  await aboutStories(stories.slice(0, 5));
  for (const [n, line] of WEAK.entries()) await once(`weak first line ${n + 1}`, async () => ({ line, story: await judgeStory(film([line]), ask, { only: ['curious'] }) }));
  for (const { key, good, dull } of pairs ? ideas : []) await once(key, async () => ({ wants: 'a', good, dull, got: await prefers(ask, WHOLE.idea, good, dull) }));
  for (const v of extra ? JSON.parse(fs.readFileSync(extra, 'utf8')).videos : []) await once(`video ${v.id}`, async () => ({ story: await judgeStory(film(v.lines, v.mode), ask, { feeling: v.feeling ?? null }) }));
  await aboutStories(stories.slice(5));
});
clearInterval(watch);

// ---------- What came out ----------
const get = (name) => stories.map((s) => known.get(`${s.id} ${name}`)).filter(Boolean);
const count = (name, list, is) => console.log(`${name}: ${list.filter(is).length} of ${list.length}`);
console.log('');
for (const [n] of DULL.entries()) count(`Prefers the real first line to a dull one (${n + 1})`, get(`opening ${n + 1}`), (r) => r.got === 'a');
console.log(`Points of the real first lines on the ladder: ${get('whole').map((r) => r.story.curious?.points).join(', ')} of 4`);
const weak = WEAK.map((_, n) => known.get(`weak first line ${n + 1}`)).filter(Boolean);
console.log(`Points of the weak first lines on the ladder: ${weak.map((r) => r.story.curious?.points).join(', ')} of 4`);
count('Would stay for a real first line', get('whole'), (r) => r.story.curious?.yes === true);
count('Would not stay for a weak first line', weak, (r) => r.story.curious?.yes === false);
count('Says that a good story has an end', get('whole'), (r) => r.story.ending?.yes === true);
count('Says that a story without its end has none', get('cut'), (r) => r.story.ending?.yes === false);
// How much more likely yes is than no. When the good and the cut ones don't overlap, a limit between them is better than the word.
for (const [is, name] of [['ends', 'something is different at the end'], ['stops', 'it just stops in the middle']]) console.log(`How sure it is that ${name}: ${['whole', 'cut'].map((how) => `${how} ${get(how).map((r) => r.story.sure?.[is] ?? '?').join(', ')}`).join(' | ')}`);
count('Understands a good story', get('whole'), (r) => r.story.listener?.missing.length === 0);
count('Is lost when the lines are mixed', get('mixed'), (r) => (r.story.listener?.missing.length ?? 1) > 0);
count('Is left with the wanted feeling', get('whole'), (r) => r.story.feeling?.same === true);
for (const how of ['cut', 'dull', 'mixed']) if (get(`next to ${how}`).length) count(`Prefers the whole story to the one that is ${how}`, get(`next to ${how}`), (r) => r.got === 'a');
const twoIdeas = ideas.map(({ key }) => known.get(key)).filter(Boolean);
if (twoIdeas.length) count('Prefers an idea of the app to a dull one', twoIdeas, (r) => r.got === 'a');
// What goes into src/inspect/catalogue.js. It overlooked a fault, or it saw one where there is none.
const both = (bad, good, is) => ({ found: bad.filter(is).length, bad: bad.length, wrong: good.filter(is).length, good: good.length });
const chose = (list) => ({ right: list.filter((r) => r.got === 'a').length, of: list.filter((r) => r.got).length, asked: list.length });
console.log('JUDGED', JSON.stringify({
  hook: both(weak, get('whole'), (r) => r.story.curious?.yes === false), story: both(get('mixed'), get('whole'), (r) => (r.story.listener?.missing.length ?? 0) > 0),
  ending: both(get('cut').filter((r) => r.story.ending), get('whole').filter((r) => r.story.ending), (r) => r.story.ending.yes === false),
}));
console.log('CHOSE', JSON.stringify({ opening: chose([...get('opening 1'), ...get('opening 2')]), ...(twoIdeas.length && { story: chose(['cut', 'dull', 'mixed'].flatMap((how) => get(`next to ${how}`))), idea: chose(twoIdeas) }) }));
const summary = { asked, minutes: Math.round((Date.now() - began) / 6000) / 10, memory: `${Math.round(most * 10) / 10} GB` };
console.log(JSON.stringify(summary));
if (!onlyCount) write({ summary });
