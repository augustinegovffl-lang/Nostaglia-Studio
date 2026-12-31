// Whether somebody's own character, vehicle or thing still looks like the picture that they gave of it, in a finished film or in a clip of the video AI.
// scripts/sight/alike.py lays that picture over the place where it is seen and compares lines, proportions and colours piece by piece, and this file says
// what its numbers mean. It needs no tool and no AI model, only the OpenCV that is here for the voices anyway.
//
// It can tell that as long as the same side is seen. Somebody who was painted anew, or who turns around, has other lines everywhere. Then it says so, and
// whether that is a good or a bad thing is for a person to say.
export const RATE = 2; // moments of a second that are looked at, when the scene knows where everything is
export const FOLLOWED = 4; // and when it has to be followed from one moment to the next

export const LIMITS = {
  fits: 0.55, // how well the pieces of the picture are found again, on average. Somebody else in the same place is below
  firm: 0.2, // how much of it has to be there without any doubt when the rest is not. Then something stands in front of it, or a part is another one
  same: 0.75, // how much of its lines is still there. Below it a part looks different, or something stands in front of it
  lines: 0.6, // when it fits badly: more of its lines than this are only there when just the colours are others. Of somebody else never more than 0.43
  bent: (size) => 0.006 + 0.6 / size, // how far its parts have moved against each other, of its longest side, which is so many points long here
  far: (size) => (size < 200 ? 0.6 : 0.4) / Math.min(420, size), // how far the worst of them is from where the scene has it: about half a point of what is looked at. The app draws a file as it is, so nothing is further away
  weak: 0.58, // how well the lines of its worst part have to fit, next to those of the rest. Another face on the same body is below. Dark trousers in the evening are just above
  seen: 0.3, // how much of it has to be seen. What is outside of the picture or behind something else is left out
  colours: 0.12, // how much of it has another colour than the light of the place explains
  painted: 0.2, // the same in what an AI has painted or filmed, which never meets a colour exactly. In one painting that looked right it was 0.124. Nobody has counted this one
  light: 3.5, // how much more of one colour that light may have. A red evening has twice as much, and a red can seems to have three times as much in it
  wide: 0.08, // how much wider or narrower than the scene has it
  small: 70, // points that its longest side has to have at least
  // One part of it, next to its own first good moment, so in the same light and from the same side
  part: 0.6, // how well its lines have to fit, next to those of the rest
  moved: 0.025, // how far it may have moved against the rest, of the longest side
  tint: 1.6, // how much more of one colour the light may have than in the beginning
  most: 0.6, // and how much of it has to be seen for that. Of a small part with only one colour nobody can tell which light lies on it
  looks: 0.75, // eyes that fit less than this look somewhere else than in the picture
};
// How often that was right at a single moment, see the README. Counted on 30 December 2026 on 84 pictures out of 28 scenes and on 12 short films, twice a
// second, that the app drew with six test files in three places: the right ones, and the same ones with a mistake put in. A person is asked about a part that
// differs, and that counts as noticed. Moments at which it said that it can't tell are not in these numbers, 23 of 403 right ones and 84 of 1,739 wrong ones.
export const COUNTED = {
  alike: { found: 1543, bad: 1655, wrong: 0, good: 380, what: 'pictures and moments of short films that the app drew out of six test files, right ones, and ones with a larger head, another head, other colours, melted lines or somebody else in the same place' },
};

const once = (n) => Math.round(n * 10) / 10;
const large = (text) => text[0].toUpperCase() + text.slice(1);
const short = (n) => (typeof n === 'number' ? Math.round(n * 1000) / 1000 : n);
const fine = (n) => (typeof n === 'number' ? Math.round(n * 1e5) / 1e5 : n);
const brief = (numbers) => numbers && Object.fromEntries(Object.entries(numbers).filter(([k]) => k !== 'parts').map(([k, v]) => [k, Array.isArray(v) ? v.map(fine) : k === 'away' || k === 'bent' ? fine(v) : short(v)]));

// What is kept of the numbers of one picture in one clip: those of every moment, and for every part of it how it was next to the first good moment.
//   one       what givenIn in given.js says about it      moments   [[second, next to the given picture, next to its own first good moment], ...] of alike.py
// Gives { asset, name, sort, made, marked, moments, parts: [[column, row, how high up, [[how well it fits, how far it moved] or null at each moment]], ...] },
// with only those parts that ever differ. A moment is marked as hidden when something may have been in front of it of which nobody knows where it was.
export function sumUp({ at, file, eyes, seated, ...one }, moments, rate = RATE) {
  const hidden = new Set(at.filter((a) => a[3]).map(([n]) => n));
  const all = new Map();
  moments.forEach(([, , then], i) => { for (const [column, row, fits, off, high] of then?.parts ?? []) { const key = `${column} ${row}`; if (!all.has(key)) all.set(key, [column, row, short(high), moments.map(() => null)]); all.get(key)[3][i] = [short(fits), short(off)]; } });
  const differs = (m) => m && (m[0] < LIMITS.part || m[1] > LIMITS.moved);
  return {
    ...one, marked: eyes.length > 0, moments: moments.map(([second, now, then]) => [short(second), now && { ...brief(now), ...(hidden.has(Math.round(second * rate)) && { hidden: true }) }, brief(then)]),
    parts: [...all.values()].filter(([, , , each]) => each.some(differs)),
  };
}

// Whether these numbers are about that picture, or about whoever sits in it, see givenIn in given.js.
export const isOf = (one, asset) => !!asset && (one.asset === asset || one.aboard === asset);

// What is wrong at one moment, the worst first, as { what, value, high }, or null. high: how high up on it that is, from 0 at the top to 1. numbers: of one
// moment, see told() in alike.py. made: an AI has made it. "unsure" when it can't be told at that moment.
export function wrongIn(n, made = false) {
  if (!n || n.size < LIMITS.small || n.seen < LIMITS.seen) return { what: 'unsure' };
  if (n.fits === null) return { what: 'unsure', plain: true };
  const [weak, high] = n.weak ?? [1, null];
  const part = { what: 'part', value: weak, high: weak < LIMITS.weak ? high : null };
  const other = weak < LIMITS.weak || (n.same !== null && n.same < LIMITS.same);
  if (n.hidden && (other || n.fits < LIMITS.fits)) return { what: 'unsure' };
  const tinted = (n.colours !== null && n.colours > (made ? LIMITS.painted : LIMITS.colours)) || n.tint > LIMITS.light;
  const colours = { what: 'colours', value: n.colours, high: null };
  // In other colours nothing fits well either, but then its lines are still there. Of somebody else they never are.
  if (n.fits < LIMITS.fits) return n.firm >= LIMITS.firm ? part : tinted && n.same > LIMITS.lines ? colours : { what: 'other', value: n.fits, high: null };
  if (n.far && n.far[0] > LIMITS.far(n.size)) return { what: 'bent', value: n.far[0], high: n.far[1] };
  if (n.bent !== null && n.bent > LIMITS.bent(n.size)) return { what: 'bent', value: n.bent, high: null };
  if (n.should && Math.abs(Math.log(n.wide / n.should)) > LIMITS.wide) return { what: 'wide', value: n.wide / n.should, high: null };
  if (tinted) return colours;
  return other ? part : null;
}
// The stretches of time in which something is so, as [from, to] of the moments, when it is so at two of them in a row or the clip has only one.
function stretches(times, is) {
  const all = [];
  let from = null;
  times.forEach((_, i) => { if (is(i)) from ??= i; if (from !== null && (!is(i) || i === times.length - 1)) { const to = is(i) ? i : i - 1; if (to > from || times.length === 1) all.push([from, to]); from = null; } });
  return all;
}
// When its eyes look somewhere else than in the picture: [{ from, to }] in seconds, or null when the eyes are not marked or too small.
export function looksIn({ moments }) {
  const seen = moments.filter(([, now]) => typeof now?.eyes === 'number');
  if (seen.length < 3) return null;
  const usual = seen.map(([, now]) => now.eyes).sort((a, b) => b - a)[Math.floor(seen.length * 0.3)];
  const aside = ([, now]) => now.eyes < Math.min(LIMITS.looks, usual - 0.15);
  const all = [];
  seen.forEach((m, i) => { if (!aside(m)) return; if (i && aside(seen[i - 1])) all.at(-1).to = m[0]; else all.push({ from: m[0], to: m[0] }); });
  return all;
}

// Whether a look that was measured is the one that was planned: it is at the same time, give or take half a second.
const isThat = (look, planned) => look.from < planned.to + 0.5 && look.to > planned.from - 0.5;
const middleOf = (all) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)];
// Whether its eyes go to the side when they should: { from, to } in seconds, false when they don't, or null when that can't be told. should: { from, to } of the
// plan. Whoever looks past the viewer moves the pupils only a part of the way, and then the eyes still fit the picture nearly as well as before. So what counts is
// that they fit less well for as long as the look takes than right before and after it, and by much more than what differs there from one moment to the next.
// Tried on a test film on 30 December 2026: the look came out, and none of 70 other stretches of it did as long as the car stood there.
export function looksThen({ moments }, should) {
  const seen = moments.filter(([t, now]) => typeof now?.eyes === 'number' && t > should.from - 3 && t < should.to + 3).map(([t, now]) => ({ t, eyes: now.eyes }));
  const during = seen.filter(({ t }) => t >= should.from + 0.1 && t <= should.to - 0.1);
  const around = seen.filter(({ t }) => t < should.from - 0.1 || t > should.to + 0.3);
  const clear = looksIn({ moments })?.find((l) => isThat(l, should) && (l.to > l.from || during.length < 3)); // eyes that are closed for one moment only have blinked
  if (clear) return clear;
  if (!during.length || around.length < 3) return null;
  const usual = middleOf(around.map((m) => m.eyes));
  const less = usual - middleOf(during.map((m) => m.eyes));
  if (less < Math.max(0.03, 4 * middleOf(around.map((m) => Math.abs(m.eyes - usual))))) return false;
  const aside = during.filter((m) => m.eyes < usual - less / 2);
  return { from: aside[0].t, to: aside.at(-1).t };
}

const HIGH = ['the upper part', 'the middle', 'the lower part'];
const partOf = (high) => (typeof high === 'number' ? HIGH[Math.max(0, Math.min(2, Math.floor(high * 3)))] : 'a part');
const WORDS = {
  other: (name) => `${name} doesn't look like your picture`,
  bent: (name, v, high) => `the proportions of ${name} are not those of your picture${high === null ? '' : `, most of all in ${partOf(high)}`}`,
  wide: (name, v) => `${name} is ${v > 1 ? 'wider' : 'narrower'} than in your picture`,
  colours: (name) => `${name} has other colours than in your picture`,
  part: (name, v, high) => `${partOf(high)} of ${name} looks different from your picture, or something stands in front of it`,
};
// What the light of the place does to the colours of the picture, as in "darker and redder", or null when they are seen about as they are in it. A person sees that
// at once, so nobody should read there that the colours are the same and nothing else.
function lightOn(told) {
  const usual = (what) => { const all = told.map((m) => m.now?.[what]).filter((v) => typeof v === 'number').sort((a, b) => a - b); return all.length ? all[Math.floor(all.length / 2)] : 1; };
  const [bright, red] = [usual('bright'), usual('red')];
  return [bright < 0.7 ? 'darker' : bright > 1.4 ? 'brighter' : null, red > 1.5 ? 'redder' : red < 0.67 ? 'bluer' : null].filter(Boolean).join(' and ') || null;
}
// A film of the video AI goes its own way, so nobody knows when something of theirs should be seen in it. told: the moments that can be told. Says when it is seen
// as in its picture, and when it isn't any more.
const inWords = (all) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all.join(''));
function comesAndGoes(name, told, since) {
  const fits = stretches(told, (i) => !told[i].wrong).map((s) => s.map((i) => told[i].at));
  const why = 'It is out of the picture or turned, or it looks different.';
  if (!fits.length) return `The app doesn't find your picture of ${name} in it at two moments in a row. ${why}`;
  if (fits.length === 1 && fits[0][0] < since) return `From ${once(since)} seconds on the app doesn't find your picture of ${name} in it any more. ${why}`;
  const seen = `${large(name)} looks like your picture ${inWords(fits.map(([a, b]) => `from ${once(a)} to ${once(b)}`))} seconds.`;
  return `${seen} ${fits.at(-1)[1] === told.at(-1).at ? `${fits.length > 1 ? 'In between' : 'Before that'} the app doesn't find it: it was out of the picture or turned, or it looked different.` : `After that the app doesn't find it any more. ${why}`}`;
}
// one: what sumUp gives. sure: whether the scene knows where it should be, because the app put it there itself. Then a moment in which it can't be found is
// a fault, and in a clip of the video AI (made) it may only have moved. still: whether nothing of it may move, not even a hand. single: whether it is one picture
// and no clip, so that there are no seconds in it.
// Gives { name, state: 'same' | 'changed' | 'unsure', what, at, kept, of, text }. kept of so many moments it looked like the picture.
export function readAlike(one, { sure = !one.made, still = false, single = false } = {}) {
  const { name, moments, parts = [] } = one;
  const Who = large(name);
  const all = moments.map(([at, now, then]) => ({ at, wrong: wrongIn(now, one.made), now, then }));
  const told = all.filter((m) => m.wrong?.what !== 'unsure');
  const say = (what, at, ...more) => { const text = `${WORDS[what](name, ...more)}.`; return single ? large(text) : `At ${once(at)} seconds ${text}`; };
  const answer = (state, what, at, text) => ({ name, state, what, at, kept: told.filter((m) => !m.wrong).length, of: told.length, text });
  if (!told.length) return answer('unsure', null, null, all.some((m) => m.wrong.plain) ? `${Who} is so plain that the app finds no lines to compare. Look at it yourself.` : `${Who} is seen too small, too little or too dark to compare it with your picture.`);
  const lasting = (is) => { const [first] = stretches(told, (i) => is(told[i])); return first ? told[first[0]] : null; };
  // What is wrong at one moment only may be a hand that passes in front of it. Whoever has changed stays that way for longer.
  const wrong = lasting((m) => m.wrong && m.wrong.what !== 'part');
  if (wrong) {
    const { what, value, high } = wrong.wrong;
    // Whoever walks, turns or bends down in a clip has other lines and other proportions than in the picture, and that is no fault.
    if (sure || still || what === 'colours') return answer('changed', what, wrong.at, say(what, wrong.at, value, high));
    return answer('unsure', what, wrong.at, single ? `Your picture of ${name} doesn't fit over this one. ${Who} is seen in another way here, or looks different.` : comesAndGoes(name, told, wrong.at));
  }
  const light = lasting((m) => m.then?.tint > LIMITS.tint && m.now.seen >= LIMITS.most);
  if (light) return answer('changed', 'light', light.at, `The colour of ${name} changes at ${once(light.at)} seconds.`);
  // One part of it next to how it was in the beginning.
  const other = parts.map(([, , high, each]) => ({ high, bad: stretches(each, (i) => each[i] && (each[i][0] < LIMITS.part || each[i][1] > LIMITS.moved))[0] })).filter((p) => p.bad);
  if (other.length > 1) {
    const at = moments[Math.min(...other.map((p) => p.bad[0]))][0];
    const middle = other.reduce((n, p) => n + p.high, 0) / other.length;
    return answer(still ? 'changed' : 'unsure', 'moves', at, `From ${once(at)} seconds on ${partOf(middle)} of ${name} is not as it was in the beginning. ${still ? 'It moves, or it looks different, and it should keep still.' : 'It moves, or it looks different.'}`);
  }
  // The app knows what stands in front of it, and leaves that out. Only a hand of the viewer it doesn't know to a hair, so a person looks at it, unless
  // nothing of it may change at all.
  const part = lasting((m) => m.wrong?.what === 'part');
  if (part) return answer(still && !sure ? 'changed' : 'unsure', 'part', part.at, say('part', part.at, part.wrong.value, part.wrong.high));
  const right = told.filter((m) => !m.wrong).length;
  const when = single ? '' : ` at ${right === told.length ? (told.length === 1 ? 'the one moment' : `all ${told.length} moments`) : `${right} of ${told.length} moments`} that ${told.length === 1 ? 'was' : 'were'} compared`;
  const lit = lightOn(told);
  return answer('same', null, null, `${Who} looks like your picture: the same lines${lit ? ' and proportions' : ', proportions and colours'}${when}${lit ? `, and the same colours in the light of this place, which makes them ${lit}` : ''}.`);
}
// Whoever sits in a vehicle is compared on their own as well, see given.js. Where nothing can be told about that, the picture of both has said what there is to say, and
// one sentence more would read as if it said the opposite. all: [{ a, r }], what sumUp gives and what readAlike makes of it. Gives those that say something of their own.
export const saying = (all) => all.filter(({ a, r }) => !a.aboard || r.of > 0 || !all.some((x) => x.a.asset === a.aboard));
