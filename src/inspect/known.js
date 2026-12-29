// How good is the inspector itself? It looks at finished videos in which somebody has written down before what is wrong and what is not, and
// counts for every kind of fault how many it finds, how many it misses, and how often it sees one where there is none. Without this nobody
// may say that a check works.
//
// labels: { videos: [{ id, title, file }], scenes: [{ id, video, from, to, moments, main, count, wrong, things }], breaks } as in the
// project's files. Neither they nor the videos are part of the app.
import fs from 'node:fs';
import { hintsFrom } from '../eyes.js';
import { TRIES } from '../tries.js';
import { sureOf } from './catalogue.js';
import { findingsIn, opening } from './findings.js';
import { lookAtFile } from './gather.js';

// Gemma's answers that were written down once, so that everything after them can be counted again without asking it again.
export function recorded(lines) {
  const rows = lines.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return (scene) => {
    const mine = rows.filter((r) => r.shot === scene.id);
    const answer = (k, type) => mine.find((r) => r.k === k && r.type === type)?.answer;
    return {
      seconds: mine.reduce((n, r) => n + (r.s ?? 0), 0),
      moments: [0, 1, 2].filter((k) => mine.some((r) => r.k === k && r.type === 'living')).map((k) => ({
        living: answer(k, 'living'), sure: Object.fromEntries(mine.filter((r) => r.k === k && r.type.startsWith('sure:')).map((r) => [r.type.slice(5), r.answer])),
        things: (scene.things ?? []).map((t) => answer(k, `thing:${t.what}`)),
      })),
    };
  };
}
// What Gemma's answers mean for one of these scenes, worked out in exactly the way in which the app does it.
export function eyesOf(scene, { moments }) {
  if (!moments.length) return null;
  const people = scene.count === 0 ? [] : [scene.main];
  return { moments: moments.length, hints: hintsFrom({ people, things: (scene.things ?? []).map((t) => t.what) }, moments) };
}

const counts = () => ({ found: [], missed: [], wrong: [], right: [] });
// bad: whether the fault is really there. said: whether the inspector says so. Undefined or null: nobody knows, or it did not say.
function note(tally, id, bad, said, name) {
  if (bad === undefined || bad === null || said === null || said === undefined) return;
  (tally[id] ??= counts())[bad ? (said ? 'found' : 'missed') : (said ? 'wrong' : 'right')].push(name);
}

// answers(scene): what Gemma said about it, see recorded(), or null when it was not asked. faults: what somebody knows about whole videos:
// { video: { check: true or false } }. minutes: how long this Mac takes to make a picture and a second of a clip, for what a repair costs.
export async function lookBack(labels, { answers = null, faults = {}, minutes = { picture: null, clip: null }, say = () => {}, onChild } = {}) {
  const tally = {};
  const videos = [];
  for (const video of labels.videos) {
    if (!fs.existsSync(video.file)) { videos.push({ id: video.id, title: video.title, gone: true }); continue; }
    say(`Looking at ${video.title}`);
    const began = Date.now();
    const e = await lookAtFile(video.file, { onChild });
    const took = (Date.now() - began) / 1000;
    let asked = 0;
    const scenes = labels.scenes.filter((s) => s.video === video.id).map((s, i) => {
      const said = answers?.(s);
      asked += said?.seconds ?? 0;
      return { id: s.id, n: i + 1, from: s.from, to: s.to, line: '', still: false, plan: null, eyes: said ? eyesOf(s, said) : null, review: null, label: s };
    });
    Object.assign(e, { mode: video.mode ?? null, scenes, oneTake: video.oneTake === true, town: video.mode === 'town', speaks: video.speaks, captions: video.captions });
    e.opening = opening(e);
    const f = findingsIn(e);
    for (const s of scenes.filter((x) => x.eyes)) {
      const has = (...kinds) => s.eyes.hints.some((h) => kinds.includes(h.what));
      const { wrong, things = [], count } = s.label;
      const anybody = wrong.twice === undefined && wrong.stranger === undefined ? undefined : !!(wrong.twice || wrong.stranger);
      note(tally, 'who', wrong.twice || wrong.stranger ? true : wrong.twice === false && wrong.stranger !== true ? anybody : undefined, has('twice', 'stranger'), s.id);
      if (count) note(tally, 'clothes', wrong.look, has('look'), s.id);
      things.forEach((t) => note(tally, 'gone', t.missing, s.eyes.hints.some((h) => h.what === 'thing' && h.text.includes(t.what)), `${s.id}: ${t.what}`));
    }
    for (const [id, bad] of Object.entries(faults[video.id] ?? {})) note(tally, id, bad, f[id].state === 'open' ? null : f[id].state === 'found', video.id);
    // What it would take to make every scene with a fault once more, and at most.
    const again = scenes.filter((s) => s.eyes?.hints.length || f.zoom.items.some((i) => i.scene === s.id));
    const seconds = again.reduce((n, s) => n + Math.min(5, s.to - s.from), 0);
    const once = minutes.picture && minutes.clip ? again.length * minutes.picture + seconds * minutes.clip : null;
    videos.push({ id: video.id, title: video.title, took, asked, findings: f, evidence: e, again: again.length, repair: { pictures: again.length, seconds: Math.round(seconds), once, most: once && once * TRIES, dollars: 0 } });
  }
  return { videos, checks: Object.entries(tally).map(([id, t]) => ({ id, found: t.found.length, bad: t.found.length + t.missed.length, wrong: t.wrong.length, good: t.wrong.length + t.right.length, names: t, sure: sureOf(id, 'found') })) };
}
