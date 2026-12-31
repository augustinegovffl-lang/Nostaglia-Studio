// Stage 9, the continuity supervisor. Lays every scene next to the one before it: the end of one has to lead to the start of the next.
// Gets the storyboard. Gives what does not fit together.
import { content, fault, list, plain, root, shared, wordsIn } from './words.js';

const ON_BODY = /\b(hands?|arms?|paws?|wings?|claws?|heads?|backs?|shoulders?|necks?|shells?|mouths?|beaks?|laps?|pockets?|chests?|bell(y|ies)|waists?|ears?|fingers?|wears?|wearing|holds?|holding|carries|carrying|under (his|her|their|its) arm)\b/i;
const LET_GO = /\b(drops?|puts?|sets?|lays?|lets? go|loses?|gives?|hands? (it|over)|throws?|falls? (off|out|down)|slips?|leaves?|breaks?|eats?|steals?|snatch\w*|grabs?|takes? (it|off|away)|flies|blows?|rips?|tears?)\b/i;
const head = (what) => root(wordsIn(what).at(-1) ?? ''); // "a gold cup" is about a cup
const said = (thing, text) => content(text).has(head(thing.what));
const story = (p) => [p.action, p.end].join(' ');

// ---------- Who has what ----------
const GIVES = /\b(gives?|hands? (it|over|the|a|an|his|her|their|its|him|them)|passes?|throws?|offers?|returns?|brings?)\b/i;
const TAKES = /\b(takes?|grabs?|snatch(es)?|picks? up|catch(es)?|steals?|gets?|lifts?|puts? on|pulls? (on|out|off))\b/i;
const IT = /\b(it|them)\b/i;
const named = (name, text) => { const own = name.replace(/^(the|a|an) /i, ''); return new RegExp(`\\b${own.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b(?!['’]s)`, 'i').exec(text)?.index ?? -1; };
// Whoever wears, carries or holds something, or null when it only stands there.
const holder = (thing, people) => (ON_BODY.test(thing.where) ? people.find((w) => shared(w, thing.where).length) ?? null : null);
// Who has it after a scene in which "owner" had it at first.
function after(plan, thing, owner, people) {
  let has = owner;
  let spoken = false; // whether "it" can only mean this thing
  for (const part of story(plan).split(/(?<=[.!?])\s+|,\s+(?=and\b|then\b|but\b)/)) {
    const about = said(thing, part) || (spoken && IT.test(part));
    spoken = said(thing, part) || (spoken && about);
    if (!about) continue;
    const order = people.map((name) => ({ name, at: named(name, part) })).filter((m) => m.at >= 0).sort((a, b) => a.at - b.at).map((m) => m.name);
    if (GIVES.test(part) && order.length > 1) has = order.at(-1);
    else if (TAKES.test(part) && order.length) [has] = order;
    else if (LET_GO.test(part) && (!order.length || order[0] === has)) has = null;
  }
  return has;
}
// For every scene, who has which object when it starts and when it is over: [{ what, where, has, then }]. Objects from earlier scenes that
// nobody mentions are not in it.
export const ledger = (plans) => {
  const people = [...new Set(plans.flatMap((p) => p.who))];
  return plans.map((p) => p.things.map((thing) => { const has = holder(thing, people); return { ...thing, has, then: after(p, thing, has, people) }; }));
};

// Where something is when a scene is over, if its end says so: "The belt lies across Walter's belly, and he pats it."
const PLACE = /\b(in|on|onto|across|around|over|under|at|between|beside|behind|against|inside|above|below|next to)\b[^,.;!?]+/i;
function endsUp(thing, end) {
  const words = wordsIn(end);
  const at = words.findIndex((w) => root(w) === head(thing.what));
  if (at < 0) return null;
  const after = end.slice(end.indexOf(words[at], words.slice(0, at).reduce((n, w) => end.indexOf(w, n) + w.length, 0)) + words[at].length);
  return PLACE.exec(after.split(/[,.;!?]/)[0])?.[0].trim() ?? null;
}
// Whose hands are full in a scene has put down what they held before: "Walter holds the wheel with both paws."
const IN_HAND = /\b(hands?|paws?|claws?|wings?|fingers?|arms?)\b/i;
const BOTH = /\bboth\b(?: of)?(?: \p{L}+(?:['’]s)?){0,3} (?:hands|paws|claws|wings|arms)\b/iu;
const busy = (who, p) => p.start.split(/(?<=[.!?])\s+/).some((part) => BOTH.test(part) && (p.who.length < 2 || shared(who, part).length));
// How something that somebody had at the start of a scene is when the next one begins: { who, where }, or null when they don't have it any more.
function kept(thing, before, now) {
  if (thing.then && thing.then !== thing.has) return { who: thing.then, where: `in ${thing.then}'s hands` };
  if (!thing.has || LET_GO.test(story(before))) return null;
  const where = endsUp(thing, before.end) ?? thing.where.split(/,| and | while /)[0];
  // "The pot stands on the table" now, so nobody holds it any more.
  if (!ON_BODY.test(where) && !shared(thing.has, where).length) return null;
  return IN_HAND.test(where) && busy(thing.has, now) ? null : { who: thing.has, where };
}

// What somebody carries at the end of one scene is still there at the start of the next one in the same place, unless they let go of it.
// What they gave to somebody else is in the hands of that one.
export function carryOn(plans) {
  plans.forEach((p, i) => {
    const before = plans[i - 1];
    if (!before || before.place !== p.place) return;
    const all = ledger(plans)[i - 1];
    for (const thing of all) {
      if (p.things.length > 2 || p.things.some((t) => head(t.what) === head(thing.what)) || said(thing, p.start)) continue;
      const now = kept(thing, before, p);
      if (now && p.who.includes(now.who)) p.things.push({ what: thing.what, where: now.where });
    }
  });
  return plans;
}

export default {
  id: 'continuity',
  name: 'Continuity supervisor',
  gets: 'the start and the end of every scene, and where every object is',
  gives: 'what does not fit between one scene and the next',
  input: (project) => ({ lines: project.scenes.map((s) => s.narration || s.plan?.tells || '') }),
  output: (project) => (project.scenes.length && project.scenes.every((s) => s.plan) ? project.scenes.map((s) => s.plan) : null),
  check({ lines = [] }, plans) {
    const found = [];
    const had = new Map(); // for every object, who had it last and in which scene
    ledger(plans).forEach((things, i) => {
      for (const { what, has, then } of things) {
        const last = had.get(head(what));
        // The line may say it, or the start of the scene may show how it is just being taken.
        const told = said({ what }, lines[i] ?? '') || (said({ what }, plans[i].start) && (GIVES.test(plans[i].start) || TAKES.test(plans[i].start)));
        if (last?.who && has && last.who !== has && !told) found.push(fault(`${last.who} has "${what}" at the end of scene ${last.scene + 1}, and ${has} has it at the start of scene ${i + 1}, but nobody sees how it changes hands. Show that, or leave it with ${last.who}.`, { at: i }));
        had.set(head(what), { who: then, scene: i });
      }
    });
    plans.forEach((now, i) => {
      const before = plans[i - 1];
      if (!before) return;
      if (before.place === now.place) {
        for (const thing of now.things) {
          const then = before.things.find((t) => head(t.what) === head(thing.what));
          const moved = then && plain(then.where) !== plain(thing.where) && !shared(then.where, thing.where).length;
          // Somebody else who has it now is a mistake of its own, see above.
          const people = [...before.who, ...now.who];
          const other = moved && holder(then, people) && holder(thing, people) && holder(then, people) !== holder(thing, people);
          if (moved && !other && !said(thing, story(before)) && !said(thing, now.start)) found.push(fault(`"${thing.what}" is ${then.where} in scene ${i}, and ${thing.where} at the start of scene ${i + 1}, but nothing shows how it got there.`, { at: i }));
        }
        for (const thing of before.things) {
          const theirs = now.who.filter((w) => before.who.includes(w) && shared(w, thing.where).length);
          const has = theirs.length && holder(thing, before.who);
          const gone = has && kept({ ...thing, has, then: after(before, thing, has, before.who) }, before, now)?.who === has && !now.things.some((t) => head(t.what) === head(thing.what)) && !said(thing, now.start);
          if (gone) found.push(fault(`${list(theirs)} still ${theirs.length > 1 ? 'have' : 'has'} "${thing.what}" at the end of scene ${i}, and it is gone in scene ${i + 1}.`, { at: i }));
        }
        const strangers = now.who.filter((w) => !before.who.includes(w) && !plans.slice(0, i).some((p) => p.who.includes(w)) && !shared(w, [story(before), now.start, now.action, lines[i] ?? ''].join(' ')).length);
        if (strangers.length) found.push(fault(`${list(strangers)} ${strangers.length > 1 ? 'are' : 'is'} suddenly there in scene ${i + 1}. Show or say how they come in.`, { at: i }));
      } else if (plans.slice(0, i).some((p) => p.place === now.place) && plans[i + 1]?.place === before.place && plans.length > 4) {
        found.push(fault(`The story goes to "${now.place}" for scene ${i + 1} only and straight back again, which is hard to follow.`, { at: i }));
      }
    });
    return found;
  },
};
