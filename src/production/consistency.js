// Stage 4, the character and environment consistency manager. Keeps one description of everybody and every place, and one clean
// picture of each that all scenes copy from. They are kept with the added pictures and characters, see assets.js, marked "written".
// Gets the characters and places of the story. Gives their descriptions and reference pictures.
import { pictureOf } from '../assets.js';
import { alike, fault, howMany, isCrowd, list, shared } from './words.js';

const COLOURS = /\b(black|white|gr[ae]y|silver|gold(en)?|red|orange|yellow|green|blue|purple|violet|pink|brown|beige|tan|cream|turquoise|teal|navy|maroon|copper|blond(e)?|ginger|dark|pale|striped|spotted|plaid|checked)\b/i;
const named = (text, name) => ` ${text.toLowerCase()} `.includes(name.toLowerCase());

export default {
  id: 'consistency',
  name: 'Character and place keeper',
  gets: 'everybody and every place in the story, and your own pictures of them',
  gives: 'one description and one clean picture of each, which every scene copies',
  input: (project) => ({ scenes: project.scenes.map((s) => s.plan).filter(Boolean), visuals: project.scenes.map((s) => s.visual), pictures: project.options.sameLook !== false }),
  output: (project) => {
    const kept = (project.assets ?? []).filter((a) => ['character', 'place'].includes(a.kind));
    return project.story && kept.length ? kept.map((a) => ({ id: a.id, kind: a.kind, name: a.name, looks: a.description ?? '', own: !a.written, picture: pictureOf(a, project.options) ?? a.file ?? a.made?.file ?? null })) : null;
  },
  check({ scenes, visuals = [] }, all) {
    const found = [];
    const people = all.filter((a) => a.kind === 'character');
    const places = all.filter((a) => a.kind === 'place');
    // Somebody's own picture says more than words, and nobody looks at everybody in a crowd.
    for (const p of people.filter((a) => !a.own && !isCrowd(a.name, a.looks))) {
      if (howMany(p.looks) < 5 || !COLOURS.test(p.looks)) found.push(fault(`${p.name} is not described well enough to look the same twice: "${p.looks}" Name their size, their colours and one mark or piece of clothing.`));
    }
    for (const p of places) if (howMany(p.looks) < 6) found.push(fault(`The place "${p.name}" needs more than "${p.looks}". Say what stands there, its colours and where the light comes from.`));
    people.forEach((a, i) => people.slice(i + 1).forEach((b) => {
      if (!a.own && !b.own && howMany(a.looks) > 4 && alike(a.looks, b.looks) > 0.75) found.push(fault(`${a.name} and ${b.name} look almost the same, so nobody can tell them apart. Give one of them other colours.`));
    }));
    scenes.forEach((s, i) => {
      const strangers = s.who.filter((w) => !people.some((p) => p.name === w));
      if (strangers.length) found.push(fault(`${list(strangers)} in scene ${i + 1} ${strangers.length > 1 ? 'have' : 'has'} no description, so ${strangers.length > 1 ? 'they' : 'it'} would look different every time.`, { at: i }));
      if (s.who.length > 2) found.push(fault(`Scene ${i + 1} shows ${s.who.length} characters. A picture model mixes up more than two, so leave one out.`, { at: i }));
      if (s.place && !places.some((p) => p.name === s.place)) found.push(fault(`The place "${s.place}" in scene ${i + 1} has no description.`, { at: i }));
    });
    // A picture that describes somebody again in other words gives them two looks.
    visuals.forEach((text, i) => people.filter((p) => !p.own && named(text, p.name)).forEach((p) => {
      const again = text.match(new RegExp(`${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, (an?|the) [^,.]*`, 'i'))?.[0];
      if (again && howMany(again) > 5 && !shared(again.slice(p.name.length), p.looks).length) found.push(fault(`Scene ${i + 1} describes ${p.name} differently from the other scenes: "${again}"`, { at: i }));
    }));
    return found;
  },
};
