// The 100 points of a finished video. Each of the nine parts is made of a few criteria, and a criterion only counts when somebody or
// something has really looked at it. What nobody looked at gives no points and takes none: the report says "28 of 41 checked points", and
// never pretends that the other 59 were fine.
//
// The points say how well a video keeps to the rules of its kind, here on this Mac. They say nothing about how many people will watch it.
import { judgedSure } from './catalogue.js';
import { rulesFor, PARTS } from './rules.js';
import { wasMeasured } from './stage.js';

const share = (n) => Math.min(1, Math.max(0, n));
const round = (n, by = 10) => Math.round(n * by) / by;
const inside = (n, [from, to]) => (n >= from && n <= to ? 1 : share(1 - (n < from ? (from - n) / from : (n - to) / to) * 1.6));
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? null;

// [part, id, points, name, look(e, f, story, rules)]. look gives { share, sure, why } or null when nobody has looked. A share of null: it doesn't count for this
// video, and why says the reason.
//   e: gather.js   f: findings.js   story: judge.js
const clean = (f, sure, text) => (f.state === 'open' ? null : { share: f.state === 'fine' ? 1 : 0, sure: f.sure ?? sure, why: f.state === 'fine' ? text : f.items[0]?.text });
// Why it is fine, from whoever has looked at it. gemma: what is said when that was Gemma.
const says = (f, gemma) => (f.by === 'eyes' ? gemma : f.how ?? null);
// What the rules for scripts say about the words that were heard, see src/story. No fault in the words is no proof that a story is good, so
// this counts little, and it says so.
const byRules = (e, part, text) => {
  const p = e.script?.parts.find((x) => x.id === part);
  if (!p?.of) return null;
  const bad = p.evidence.filter((x) => x.good === false);
  return { share: p.points / p.of, sure: p.sure, why: bad.length ? bad.map((x) => x.text).slice(0, 2).join(' ') : text };
};
// What Gemma says about the story. When it was counted that it is wrong too often, it counts like something that nobody has looked at.
const judged = (id, share, usual, why) => { const sure = judgedSure(id, share >= 0.5 ? 'fine' : 'found', usual); return sure === null ? null : { share, sure, why }; };
const CRITERIA = [
  ['hook', 'words', 4, 'The first line', (e, f, story) => (story?.curious ? judged('hook', story.curious.points / story.curious.of, 0.4, `Gemma would stay for this line instead of ${story.curious.points} of ${story.curious.of} others, from dull to strong.`) : null)],
  ['hook', 'script', 3, 'What an opening needs', (e) => byRules(e, 'hook', 'The rules for first lines find no fault in it. That does not prove that anybody stays.')],
  ['hook', 'start', 2, 'It starts right away', (e, f, story, r) => { const { word } = e.opening; return word === null ? null : { share: word <= r.first ? 1 : share(1 - (word - r.first) / 2), sure: 0.95, why: `The first word comes after ${round(word)} seconds.` }; }],
  ['hook', 'change', 2, 'Something happens at once', (e, f, story, r) => { const { change } = e.opening; return change === null ? null : { share: change <= r.change ? 1 : share(1 - (change - r.change) / 3), sure: 0.8, why: change >= e.seen.seconds ? 'Nothing new is seen in the whole video.' : `Something new is seen after ${round(change)} seconds.` }; }],
  ['hook', 'person', 4, 'It makes you curious', (e) => said(e, 'hook')],
  ['story', 'worth', 3, 'Somebody would watch it to the end', (e, f, story) => (story?.worth?.trust ? { share: story.worth.points, sure: story.worth.trust, why: story.worth.yes ? 'Gemma would watch it to the end. What counts is how sure it is, next to stories that are known.' : `Gemma would not watch it to the end, because ${story.worth.why}.` } : null)],
  ['story', 'clear', 4, 'It can be followed', (e, f, story) => (story?.listener ? judged('story', 1 - story.listener.missing.length / story.listener.of, 0.6, story.listener.missing.length ? `Whoever only hears it can't say ${story.listener.missing.join(' or ')}.` : 'Whoever only hears it knows what it is about.') : null)],
  ['story', 'ending', 2, 'It ends well', (e, f, story) => (story?.ending ? judged('ending', story.ending.yes ? 1 : 0, 0.4, `Gemma says: ${story.ending.why}.`) : null)],
  ['story', 'script', 2, 'It is built like a story', (e) => byRules(e, 'story', 'The lines follow from each other, and the end uses what was there before. Whether it is a good story, words alone can\'t show.')],
  ['story', 'plan', 1, 'Everything in it fits together', (e, f) => clean(f.owner, 0.5, e.held ? f.owner.how : 'Nothing changes hands without a reason in the plan.')],
  ['story', 'person', 3, 'You like the story', (e) => said(e, 'story')],
  ['animation', 'alive', 4, 'Things really move', (e, f, story, r) => (f.zoom.state === 'open' ? null : { share: share(1 - Math.max(0, f.zoom.share - r.still) * 1.4), sure: 0.95, why: f.zoom.share ? `${Math.round(f.zoom.share * 100)} of 100 seconds are a still picture that is only zoomed.` : 'No part of it is only a still picture.' })],
  ['animation', 'smooth', 3, 'It moves smoothly', (e, f) => clean(f.frozen, 0.9, 'It never stands still and does not stutter.')],
  ['animation', 'steps', 3, 'Feet stay where they stand, and legs take turns', (e, f) => scenesSaid(e, 'move', 'You kept every scene.') ?? steps(e, f)],
  ['animation', 'body', 5, 'Bodies and hands', (e, f) => scenesSaid(e, 'move', 'You kept every scene.') ?? bodies(e, f)],
  ['character', 'once', 5, 'Everybody is there once', (e, f) => both(f.twice, f.stranger, says(f.twice, 'Gemma counted everybody once.'))],
  ['character', 'same', 3, 'Faces and clothes stay', (e, f) => (f.alike && f.alike.state !== 'open' ? clean(f.alike, 0.9, f.alike.how) : null) ?? both(f.face, f.clothes, says(f.face, 'Gemma saw the same faces and clothes.'))],
  ['character', 'things', 2, 'Everything planned is there', (e, f) => clean(f.gone, 0.7, says(f.gone, 'Gemma found everything that was planned.'))],
  ['feeling', 'left', 4, 'It leaves the wanted feeling', (e, f, story) => (story?.feeling && story.feeling.same !== null ? judged('feeling', story.feeling.same ? 1 : 0, 0.3, `Gemma is left with "${story.feeling.left}", and "${story.feeling.wanted}" was wanted.`) : null)],
  ['feeling', 'person', 6, 'It touches you', (e) => said(e, 'feeling')],
  ['voice', 'clear', 4, 'Every word is heard right', (e, f) => (f.said.right === undefined ? (f.said.state === 'found' ? { share: 0, sure: f.said.sure, why: f.said.items[0].text } : null) : { share: share((f.said.right - 0.6) / 0.35), sure: 0.7, why: `${Math.round(f.said.right * 100)} of 100 words were heard as they are written.` })],
  ['voice', 'fits', 2, 'It fits the pictures', (e, f) => clean(f.timing, 0.75, 'Every line is said over its own picture.')],
  ['voice', 'alive', 1, 'It rises and falls', (e, f) => (f.robot.state === 'open' ? null : { share: f.robot.state === 'fine' ? 1 : 0, sure: f.robot.sure, why: f.robot.items[0]?.text ?? 'The voice is louder and quieter from sentence to sentence.' })],
  ['voice', 'person', 3, 'You like the voice', (e) => said(e, 'voice')],
  ['look', 'seen', 2, 'Nothing is black and nothing flashes', (e, f) => both(f.black, f.flash, 'Every moment can be seen.')],
  ['look', 'light', 2, 'Light and colours stay', (e, f) => clean(f.light, 0.8, 'The light stays the same within a place.')],
  ['look', 'letters', 3, 'The words can be read', (e, f) => (e.captions === false && f.small.how ? { share: null, why: f.small.how } : both(f.small, f.covers, 'The words are large enough and cover nobody.'))],
  ['look', 'person', 3, 'You like the style', (e) => said(e, 'look')],
  ['editing', 'rhythm', 4, 'The pictures change at the right pace', (e, f, story, r) => {
    if (e.oneTake || e.oneGo) return { share: null, why: 'There is no cut in it, so nobody counts how long one picture stays.' };
    if (!r.shot) return null;
    const cuts = [0, ...e.seen.cuts, ...(e.changes ?? []), e.seen.seconds].sort((a, b) => a - b);
    const long = cuts.slice(1).map((at, i) => at - cuts[i]).filter((s) => s > 0.25);
    const usual = middle(long);
    return { share: inside(usual, r.shot), sure: 0.9, why: `One picture stays for about ${round(usual)} seconds. ${round(r.shot[0])} to ${round(r.shot[1])} are usual for this kind.` };
  }],
  ['editing', 'talk', 2, 'It is told at the right pace', (e, f, story, r) => {
    if (!r.words || (e.words ?? []).length < 6) return null;
    const spoken = e.words.reduce((n, w, i) => n + Math.min(0.7, (e.words[i + 1]?.start ?? w.end) - w.start), 0);
    const pace = e.words.length / spoken;
    return { share: inside(pace, r.words), sure: 0.9, why: `${round(pace)} words a second. ${r.words[0]} to ${r.words[1]} are usual for this kind.` };
  }],
  ['editing', 'script', 1, 'Short and long lines take turns', (e) => byRules(e, 'pacing', 'No line is too long, and something new comes in all the time.')],
  ['editing', 'breaks', 3, 'No picture jumps', (e, f) => (f.jump.state === 'open' ? null : { share: f.jump.state === 'fine' ? 1 : share(1 - f.jump.items.length / 3), sure: f.jump.sure, why: f.jump.items[0]?.text ?? 'It only changes where it should.' })],
  ['sound', 'mix', 3, 'It is mixed well', (e, f) => (f.mute.state === 'found' ? { share: 0, sure: f.mute.sure, why: f.mute.items[0].text } : f.mix.state === 'open' ? null : { share: f.mix.state === 'fine' ? 1 : share(1 - f.mix.items.length / 2), sure: f.mix.sure, why: f.mix.items[0]?.text ?? 'As loud as other videos, and nothing breaks up.' })],
  ['sound', 'person', 2, 'You like the sound', (e) => said(e, 'sound')],
];
function both(a, b, text) {
  const all = [a, b].filter((f) => f.state !== 'open');
  if (!all.length) return null;
  const bad = all.find((f) => f.state === 'found');
  return { share: all.filter((f) => f.state === 'fine').length / all.length, sure: Math.min(...all.map((f) => f.sure ?? 0.5)), why: bad ? bad.items[0]?.text : text };
}
// What a person answered about one part of this video, from 0 to 1, see src/autopilot/feedback.js.
const said = (e, part) => (e.opinion?.[part] === undefined ? null : { share: e.opinion[part], sure: 1, why: 'You said so.' });
function scenesSaid(e, mistake, text) {
  const all = (e.scenes ?? []).filter((s) => ['kept', 'wrong'].includes(s.review?.state) && s.review.by !== 'autopilot');
  if (!all.length || all.length < e.scenes.length) return null;
  const bad = all.filter((s) => s.review.state === 'wrong' && s.review.mistakes?.includes(mistake));
  return { share: 1 - bad.length / all.length, sure: 1, why: bad.length ? `You found something in ${bad.length} of ${all.length} scenes.` : text };
}

// Whoever measured the steps, a tool in the clips or the 3D scene of the town, where it is known where every foot is, see stage.js. A scene
// with a fault takes its share of the points.
function steps(e, f) {
  const all = [f.feet, f.walking].filter((x) => x.state !== 'open');
  if (!all.length || !e.scenes?.length) return null;
  const bad = all.flatMap((x) => (x.state === 'found' ? x.items : []));
  return { share: 1 - new Set(bad.map((i) => i.scene)).size / e.scenes.length, sure: Math.min(...all.map((x) => x.sure ?? 0.5)), why: bad[0]?.text ?? all[0].how };
}
// The same for whole bodies, only out of a scene that the app draws: the 3D scene of the town, or one of somebody's own files.
function bodies(e, f) {
  if (!wasMeasured(e)) return null;
  const bad = ['floating', 'touch'].flatMap((id) => (f[id].state === 'found' ? f[id].items : []));
  return { share: 1 - new Set(bad.map((i) => i.scene)).size / e.scenes.length, sure: 0.85, why: bad[0]?.text ?? `${e.own ? 'Worked out from where everybody stands' : 'Measured in the 3D scene'}: nobody floats or stands in somebody else.` };
}

// ---------- The report ----------
// Where a video belongs by its points. Somebody can change the limits. enough: how many of the 100 points have to be checked before a
// video gets a band at all, which is half of them. Without a person and without the opinions of Gemma about the story, 54 can be checked in
// a few seconds of a painted video, and 42 in the town, whose characters nobody looks at.
export const USUAL_LIMITS = { top: 90, small: 80, scenes: 70, enough: 50 };
// From here on what Gemma thinks of a story is trusted enough to do something because of it. It is worked out from stories whose worth or whose
// faults are known, see catalogue.js. Below that a weakness is only said.
export const SURE = 0.75;
// made: enough points for the best band, but only for how it is made. Nobody has judged the story yet, so it is no candidate for anything.
export const BANDS = {
  made: { name: 'Well made', about: 'Nothing wrong was measured. Nobody has judged its story yet, so it is no strong candidate.' },
  top: { name: 'Strong candidate', about: 'Saved as one of the best.' }, small: { name: 'Small weaknesses', about: 'The small things are repaired.' }, scenes: { name: 'Some scenes need work', about: 'The scenes with mistakes are made again.' },
  weak: { name: 'Too weak', about: 'It needs another story or other pictures.' }, stops: { name: 'Does not pass', about: 'Something in it is so wrong that no points make up for it.' }, open: { name: 'Not checked enough', about: 'Too little of it was checked to say anything.' },
};
// weights: { hook: 15, … } when somebody has changed how much each part counts for this kind of video.
export function scoreOf(e, f, { story = null, weights = null, limits = USUAL_LIMITS } = {}) {
  const rules = rulesFor(e.mode);
  const parts = Object.entries(PARTS).map(([id, { name, most }]) => {
    const own = CRITERIA.filter(([part]) => part === id);
    const scale = (weights?.[id] ?? most) / own.reduce((n, [, , points]) => n + points, 0);
    const all = own.map(([, key, points, label, look]) => { const r = look(e, f, story, rules); return { id: key, name: label, most: round(points * scale), ...(r && r.share !== null ? { points: round(r.share * points * scale), of: round(points * scale), sure: round(r.sure, 100), why: r.why } : { points: 0, of: 0, sure: null, why: r?.why ?? null }) }; });
    const [points, of] = ['points', 'of'].map((k) => round(all.reduce((n, c) => n + c[k], 0)));
    return { id, name, most: weights?.[id] ?? most, points, of, sure: of ? round(all.reduce((n, c) => n + (c.sure ?? 0) * c.of, 0) / of, 100) : null, criteria: all };
  });
  const [points, of] = ['points', 'of'].map((k) => round(parts.reduce((n, p) => n + p[k], 0)));
  const percent = of ? Math.round((points / of) * 100) : null;
  const stops = Object.values(f).filter((x) => x.stops).map((x) => ({ id: x.id, name: x.name, text: x.items[0]?.text ?? null, sure: x.sure }));
  // Somebody has to have judged the story of a strong candidate: a person, or Gemma once it has passed its test. Of a few seconds nobody can say
  // more than that they can be followed.
  const told = parts.find((p) => p.id === 'story').criteria.some((c) => c.of && (['worth', 'person'].includes(c.id) || (c.id === 'clear' && story?.worth === undefined)));
  // No picture makes up for a story that nobody would watch, unless the person who watched it liked it.
  const dull = story?.worth?.yes === false && story.worth.trust >= SURE && !(e.opinion?.story >= 0.5);
  const band = stops.length ? 'stops' : of < limits.enough ? 'open' : dull ? 'weak' : percent >= limits.top ? (told ? 'top' : 'made') : percent >= limits.small ? 'small' : percent >= limits.scenes ? 'scenes' : 'weak';
  return { points, of, percent, band, stops, sure: of ? round(parts.reduce((n, p) => n + (p.sure ?? 0) * p.of, 0) / of, 100) : null, parts, open: parts.filter((p) => !p.of).map((p) => p.name) };
}

// The points in a few words. While most of the video was not looked at there is no number for the whole: "28 of the 30 points that could be
// checked" is no 93 of 100. possible: how many points could be checked. percent: null when that is too little.
export const inWords = ({ percent, possible }) => (percent === null ? `Only ${Math.round(possible ?? 0)} of 100 points could be checked, too few for a number` : `${Math.round(percent)} of 100 points for what was checked`);

// ---------- What a person thinks next to what the app thinks ----------
// pairs: [{ app, you }], both from 0 to 100, of the same videos. The average difference is pulled towards zero while there are only a few,
// because two opinions prove nothing yet.
export function howFarOff(pairs) {
  const all = pairs.filter((p) => Number.isFinite(p.app) && Number.isFinite(p.you));
  if (!all.length) return { ratings: 0, off: 0, usually: null };
  const off = all.reduce((n, p) => n + p.you - p.app, 0) / (all.length + 3);
  return { ratings: all.length, off: Math.round(off), usually: Math.round(all.reduce((n, p) => n + Math.abs(p.you - share((p.app + off) / 100) * 100), 0) / all.length) };
}
export const asYou = (percent, { off }) => (percent === null ? null : Math.round(share((percent + off) / 100) * 100));
