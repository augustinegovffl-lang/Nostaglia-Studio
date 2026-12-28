// The app's second pair of eyes. Gemma 3, the free model that writes the stories on this Mac, can also see. It gets a few moments of a clip,
// one at a time, and says what is in them. It never hears what should be there, because it likes to agree. The app compares what it says
// with the plan of the scene.
//
// Whatever comes out is a hint for somebody who looks at the scene, and never more: it can't keep a scene, reject one or have one made again.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonIn, objectsOf } from './answers.js';
import { quiet } from './film.js';
import { localEnv, pythonPath, writerModelDir } from './local.js';
import { currentClip, currentPicture, isStill, mediaDir } from './media.js';
import { inOneTake } from './one-take.js';
import { MANY } from './production/planner.js';
import { list, sentence, wordsIn } from './production/words.js';
import { isStage } from './storyboard.js';
import { FFMPEG, run } from './video.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'look_closely.py');
const small = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);

// ---------- Who is who ----------
// Living beings in the words of a model, as few kinds as possible. A man on a bicycle and "a figure in a grey suit" are both a person.
const KINDS = {
  person: /\b(m[ae]n|wom[ae]n|child(ren)?|boys?|girls?|persons?|people|humans?|kids?|bab(y|ies)|lad(y|ies)|guys?|toddlers?|teen\w*|adults?|grand(ma|pa|mother|father)|mother|father|mom|dad|driver|farmer|chef|officer|policem[ae]n|worker|king|queen|wizard|witch|knight|pirate|astronaut|clown)\b/i,
  cat: /\b(cats?|kittens?|tomcat|feline)\b/i, dog: /\b(dogs?|pupp(y|ies)|hound)\b/i,
  bird: /\b(birds?|pigeons?|doves?|gulls?|seagulls?|crows?|owls?|parrots?|sparrows?|ducks?|geese|goose|chickens?|hens?|roosters?|penguins?|eagles?)\b/i,
  rabbit: /\b(rabbits?|bunn(y|ies)|hares?)\b/i, mouse: /\b(mouse|mice|rats?|hamsters?|squirrels?)\b/i, bear: /\b(bears?|pandas?)\b/i,
  fox: /\b(fox(es)?|wol(f|ves))\b/i, horse: /\b(horses?|pon(y|ies)|donkeys?)\b/i, farm: /\b(cows?|pigs?|sheep|goats?|lambs?)\b/i,
  frog: /\b(frogs?|toads?|lizards?|turtles?|tortoises?|snakes?|crocodiles?|dinosaurs?|dragons?)\b/i, fish: /\b(fish(es)?|sharks?|octopus|whales?|dolphins?|crabs?)\b/i,
  snail: /\b(snails?|slugs?|worms?|caterpillars?|bees?|ants?|spiders?|beetles?|butterfl(y|ies)|insects?)\b/i,
  wild: /\b(lions?|tigers?|elephants?|monkeys?|apes?|giraffes?|zebras?|deer|kangaroos?|hedgehogs?|raccoons?|foxes|otters?|seals?)\b/i,
  robot: /\b(robots?|androids?)\b/i,
};
// What small models put into such a list although nobody asked for it.
const NOBODY = /\b(flowers?|plants?|trees?|pots?|portraits?|paintings?|pictures?|posters?|statues?|photos?|frames?|bicycles?|cars?|vans?|jeeps?|vases?|boxes|box|packages?|hands?|unseen|none|nobody|nothing)\b/i;
export const kindOf = (text) => {
  const at = Object.entries(KINDS).map(([kind, words]) => [kind, text.search(words)]).filter(([, n]) => n >= 0).sort((a, b) => a[1] - b[1]);
  return at[0]?.[0] ?? null;
};
const NAMES = { person: ['person', 'people'], farm: ['farm animal', 'farm animals'], wild: ['wild animal', 'wild animals'], mouse: ['mouse', 'mice'], fish: ['fish', 'fish'], fox: ['fox', 'foxes'] };
const called = (kind, n) => { const [one, more] = NAMES[kind] ?? [kind, `${kind}s`]; return n === 1 ? `one ${one}` : `${['no', 'one', 'two', 'three', 'four', 'five'][n] ?? n} ${more}`; };

// ---------- What it is asked ----------
export const ASKS = {
  living: {
    most: 230,
    text: 'Look for living beings in this picture: people and animals, also one that is half hidden or cut off by the edge. Things, plants, food, pictures on a wall, statues and shadows don\'t count. List each being once, the largest first, at most five. Answer with JSON only: [{"who": "man, woman, child, cat, dog and so on", "looks": "hair or fur and clothes, with their colours, in at most ten words", "where": "left, middle or right", "size": "large, small or tiny"}]',
  },
  thing: { most: 4, text: (thing) => `Can you see ${thing} in this picture? Answer with one word, yes or no.` },
};

// The beings of one answer: [{ kind, looks, where, size }], or null when there is no list in it.
export function readLiving(answer) {
  const from = answer.indexOf('[');
  if (from < 0) return null;
  const whole = jsonIn(`{"all": ${answer.slice(from, answer.lastIndexOf(']') + 1) || '['}}`)?.all;
  // An answer that was cut off still names the ones before the cut.
  const all = Array.isArray(whole) ? whole : objectsOf(`{"all": ${answer.slice(from)}`, 'all', 'none');
  return all.filter((b) => b && typeof b === 'object').map((b) => ({ who: small(b.who), looks: small(b.looks), where: small(b.where), size: small(b.size).toLowerCase() }))
    .filter((b) => b.who && !NOBODY.test(b.who) && !/\b(tiny)\b/.test(b.size)).map((b) => ({ kind: kindOf(b.who), ...b }));
}
export const readYes = (answer) => (/^\W*yes\b/i.test(answer) ? true : /^\W*no\b/i.test(answer) ? false : null);

// Who should be there against who was seen. people: [{ name, looks }] from the plan.
// Gives { what: 'twice' | 'stranger' | 'gone', text } or null.
export function whoIsWrong(people, seen) {
  const should = {};
  for (const p of people) { const kind = kindOf(p.looks) ?? kindOf(p.name) ?? 'any'; should[kind] = (should[kind] ?? 0) + 1; }
  if (should.any) return seen.length > people.length ? { what: 'twice', text: `It sees ${seen.length} living beings, and there should be ${people.length}.` } : null;
  const there = {};
  for (const b of seen) there[b.kind ?? 'any'] = (there[b.kind ?? 'any'] ?? 0) + 1;
  for (const [kind, n] of Object.entries(should)) if ((there[kind] ?? 0) > n) return { what: 'twice', text: `It sees ${called(kind, there[kind])}, and there should be ${called(kind, n)}.` };
  const other = seen.find((b) => b.kind && !should[b.kind]);
  if (other) return { what: 'stranger', text: `It sees somebody who is not in the plan: ${[other.who, other.looks].filter(Boolean).join(', ')}.` };
  const gone = people.filter((p) => !there[kindOf(p.looks) ?? kindOf(p.name)] && !there.any);
  return gone.length ? { what: 'gone', text: `It can't find ${list(gone.map((p) => p.name))}.` } : null;
}

// Clothes and fur in the words of the plan against the words of the model: only a thing that both name in other colours counts.
const COLOURS = { red: 'red', orange: 'orange', ginger: 'orange', yellow: 'yellow', gold: 'yellow', golden: 'yellow', green: 'green', teal: 'green', mint: 'green', turquoise: 'blue', blue: 'blue', navy: 'blue', purple: 'purple', violet: 'purple', pink: 'pink', brown: 'brown', beige: 'brown', tan: 'brown', black: 'black', grey: 'grey', gray: 'grey', silver: 'grey', white: 'white', cream: 'white' };
const WORN = { shirt: 'top', plaid: 'top', jacket: 'top', coat: 'top', hoodie: 'top', sweater: 'top', jumper: 'top', cardigan: 'top', vest: 'top', dress: 'top', jeans: 'legs', trousers: 'legs', pants: 'legs', overalls: 'legs', skirt: 'legs', cap: 'head', hat: 'head', beanie: 'head', fur: 'fur', hair: 'hair', scarf: 'neck' };
export function worn(text) {
  const found = {};
  const words = wordsIn(text).map((w) => w.toLowerCase());
  words.forEach((w, i) => {
    const part = WORN[w];
    if (!part || found[part]) return;
    const colours = words.slice(Math.max(0, i - 3), i).map((c) => COLOURS[c]).filter(Boolean);
    if (colours.length) found[part] = colours;
  });
  return found;
}
export function dressedWrong(person, seen) {
  const kind = kindOf(person.looks) ?? kindOf(person.name);
  const one = seen.find((b) => b.kind === kind) ?? (seen.length === 1 ? seen[0] : null);
  if (!one) return null;
  const [should, is] = [worn(person.looks), worn(one.looks)];
  const wrong = Object.keys(should).filter((part) => is[part] && !is[part].some((c) => should[part].includes(c)));
  return wrong.length ? { what: 'look', text: `It sees ${person.name} like this: ${sentence(one.looks)}` } : null;
}

// ---------- Looking at the scenes of a video ----------
// What the hints of one kind are noted as in the review, see public/review-words.js.
export const NOTED = { twice: 'twice', stranger: 'twice', gone: 'twice', thing: 'twice', look: 'look' };
const AT = [0.15, 0.5, 0.85]; // the moments of a clip that it sees

// Whether this Mac has it: the free writer, whose files hold the eyes too.
export const canLook = () => !!writerModelDir() && fs.existsSync(pythonPath());
// Nobody can be there twice in what the page draws itself, and a film in one take has a checker of its own.
export const isForEyes = (project) => !isStage(project.options) && !inOneTake(project);
const shown = (project, scene) => (isStill(project, scene) ? currentPicture(project, scene) : currentClip(project, scene));
// The scenes on screen that it has not seen yet: [{ scene, file, still, seconds }].
export const unseen = (project) => (isForEyes(project) ? project.scenes : []).map((scene) => ({ scene, still: isStill(project, scene), version: shown(project, scene) }))
  .filter(({ version }) => version && !version.eyes).map(({ scene, still, version }) => ({ scene, still, file: version.file, seconds: version.seen?.seconds ?? scene.durationSec }));

// Who and what should be there. A crowd can't be counted, so nobody is looked for in one.
function plannedIn(project, { plan, visual }) {
  const looks = (name) => (project.assets ?? []).find((a) => a.kind === 'character' && a.name.toLowerCase() === name.toLowerCase())?.description ?? '';
  return {
    people: plan && !MANY.test([plan.start, ...plan.things.map((t) => t.what)].join(' ')) ? plan.who.map((name) => ({ name, looks: looks(name) })) : null,
    things: (plan?.things ?? []).map((t) => t.what).slice(0, 2), visual,
  };
}

// What seems odd in a scene, when it says so for most of the moments: [{ what, text }]. moments: [{ living, things }], its answers in its
// own words.
export function hintsFrom({ people, things }, moments) {
  const most = (all) => { const said = all.filter((x) => x !== undefined); return (test) => said.length > 0 && said.filter(test).length > said.length / 2; };
  const seen = moments.map((m) => (people ? readLiving(m.living ?? '') ?? undefined : undefined));
  const wrong = seen.map((s) => s && whoIsWrong(people, s));
  const hints = ['twice', 'stranger', 'gone'].filter((what) => most(wrong)((w) => w?.what === what)).map((what) => wrong.find((w) => w?.what === what));
  if (!hints.length && people) {
    for (const person of people) {
      const dressed = seen.map((s) => s && dressedWrong(person, s));
      if (most(dressed)((d) => d?.what === 'look')) hints.push(dressed.find(Boolean));
    }
  }
  things.forEach((thing, n) => {
    if (most(moments.map((m) => readYes(m.things?.[n] ?? '') ?? undefined))((yes) => yes === false)) hints.push({ what: 'thing', text: `It can't find ${thing}.` });
  });
  return hints;
}

// Shows it the scenes, one after the other, and says what it thinks of each as soon as it is through with that scene.
//   onScene(scene)          it begins with this one
//   found(scene, file, eyes)   { at, moments, hints }
export async function lookThroughScenes(project, scenes, { onChild, check, onScene, found }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-eyes-'));
  try {
    const looks = [];
    for (const [n, { scene, file, still, seconds }] of scenes.entries()) {
      const planned = plannedIn(project, scene);
      const asks = [...(planned.people ? [{ id: 'living', ...ASKS.living }] : []), ...planned.things.map((t, k) => ({ id: `thing ${k}`, text: ASKS.thing.text(t), most: ASKS.thing.most }))];
      Object.assign(scenes[n], { planned, moments: (still ? [0] : AT).map(() => ({ things: [] })), left: 0 });
      if (!asks.length) continue;
      for (const [k, share] of (still ? [0] : AT).entries()) {
        check();
        const picture = path.join(dir, `${n}-${k}.png`);
        const from = path.join(mediaDir(project.id), file);
        await run(FFMPEG(), [...quiet, ...(still ? [] : ['-ss', (seconds * share).toFixed(2)]), '-i', from, '-frames:v', '1', picture]);
        looks.push({ id: `${n} ${k}`, pictures: [picture], asks });
        scenes[n].left += asks.length;
      }
    }
    const done = (s) => found(s.scene, s.file, { at: new Date().toISOString(), moments: s.moments.length, hints: hintsFrom(s.planned, s.moments) });
    for (const s of scenes) if (!s.left) done(s);
    let current = null;
    const begins = (n) => { if (n !== current && scenes[n]) { current = n; onScene(scenes[n].scene); } };
    if (looks.length) begins(Number(looks[0].id.split(' ')[0]));
    if (looks.length) await answersTo({ model: writerModelDir(), looks }, onChild, ({ look, ask, answer }) => {
      const [n, k] = look.split(' ').map(Number);
      begins(n);
      const s = scenes[n];
      if (ask === 'living') s.moments[k].living = answer;
      else s.moments[k].things[Number(ask.split(' ')[1])] = answer;
      s.left -= 1;
      if (!s.left) done(s);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function answersTo(job, onChild, onAnswer) {
  return new Promise((resolve, reject) => {
    const child = spawn(pythonPath(), [SCRIPT], { env: localEnv(), stdio: ['pipe', 'pipe', 'pipe'] });
    onChild(child);
    const timer = setTimeout(() => child.kill('SIGKILL'), 60 * 60 * 1000);
    let [line, err] = ['', ''];
    child.stdout.setEncoding('utf8').on('data', (d) => {
      const lines = (line + d).split('\n');
      line = lines.pop();
      for (const l of lines) if (l.startsWith('{')) onAnswer(JSON.parse(l));
    });
    child.stderr.setEncoding('utf8').on('data', (d) => { err = (err + d).slice(-2000); });
    child.stdin.on('error', () => {}); // the close handler reports what went wrong
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`Gemma could not look: ${err.trim().split('\n').pop() || `code ${code}`}`));
    });
    child.stdin.end(JSON.stringify(job));
  });
}

// ---------- How often it was right ----------
// What it said about a scene, against what somebody said who looked at it: { of: the file, twice, look }, each 'right', 'false' (it saw a
// mistake that isn't there), 'missed' or 'clean'. Null for a scene that it never saw.
export function wasRight(project, scene, { state, mistakes = [], old = false }) {
  const { eyes, file } = shown(project, scene) ?? {};
  if (!eyes || old || !['kept', 'wrong'].includes(state)) return null;
  const said = (id) => eyes.hints.some((h) => NOTED[h.what] === id);
  return { of: file, ...Object.fromEntries([...new Set(Object.values(NOTED))].map((id) => [id, mistakes.includes(id) ? (said(id) ? 'right' : 'missed') : said(id) ? 'false' : 'clean'])) };
}
// Its hints for a scene as the page shows them: null while it has not seen the scene, or [{ id: how it is noted, text }].
export const hintsOf = (project, scene) => shown(project, scene)?.eyes?.hints.map(({ what, text }) => ({ id: NOTED[what], text })) ?? null;
