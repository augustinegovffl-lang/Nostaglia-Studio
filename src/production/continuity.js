// Stage 9, the continuity supervisor. Lays every scene next to the one before it: the end of one has to lead to the start of the next.
// Gets the storyboard. Gives what does not fit together.
import { content, fault, list, plain, root, shared, wordsIn } from './words.js';

const ON_BODY = /\b(hands?|arms?|paws?|wings?|claws?|heads?|backs?|shoulders?|necks?|shells?|mouths?|beaks?|laps?|pockets?|wears?|wearing|holds?|holding|carries|carrying|under (his|her|their|its) arm)\b/i;
const LET_GO = /\b(drops?|puts?|sets?|lays?|lets? go|loses?|gives?|hands? (it|over)|throws?|falls? (off|out|down)|slips?|leaves?|breaks?|eats?|steals?|snatch\w*|grabs?|takes? (it|off|away)|flies|blows?|rips?|tears?)\b/i;
const head = (what) => root(wordsIn(what).at(-1) ?? ''); // "a gold cup" is about a cup
const said = (thing, text) => content(text).has(head(thing.what));
const story = (p) => [p.action, p.end].join(' ');

// What somebody carries at the end of one scene is still there at the start of the next one in the same place, unless they let go of it.
export function carryOn(plans) {
  plans.forEach((p, i) => {
    const before = plans[i - 1];
    if (!before || before.place !== p.place) return;
    for (const thing of before.things) {
      const theirs = p.who.filter((w) => before.who.includes(w) && shared(w, thing.where).length);
      if (!theirs.length || !ON_BODY.test(thing.where) || LET_GO.test(story(before)) || p.things.length > 2) continue;
      if (!p.things.some((t) => head(t.what) === head(thing.what)) && !said(thing, p.start)) p.things.push({ ...thing });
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
    plans.forEach((now, i) => {
      const before = plans[i - 1];
      if (!before) return;
      if (before.place === now.place) {
        for (const thing of now.things) {
          const then = before.things.find((t) => head(t.what) === head(thing.what));
          const moved = then && plain(then.where) !== plain(thing.where) && !shared(then.where, thing.where).length;
          if (moved && !said(thing, story(before)) && !said(thing, now.start)) found.push(fault(`"${thing.what}" is ${then.where} in scene ${i}, and ${thing.where} at the start of scene ${i + 1}, but nothing shows how it got there.`, { at: i }));
        }
        for (const thing of before.things) {
          const theirs = now.who.filter((w) => before.who.includes(w) && shared(w, thing.where).length);
          const gone = theirs.length && ON_BODY.test(thing.where) && !LET_GO.test(story(before)) && !now.things.some((t) => head(t.what) === head(thing.what)) && !said(thing, now.start);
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
