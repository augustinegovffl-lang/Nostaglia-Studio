// The story of a meeting in which the viewer brings something: sad, surprised, relieved, touched. A small writer model leaves out
// the very moment that it is about, the handover, so the moments are fixed here and only the title, the hero and the narrator's
// lines are written. Every picture is what the film looks like when its scene begins. The feelings go from loneliness over disbelief and
// recognition to relief and happiness, and stay small. How far away HERO is decides how close the camera comes, see viewFor in nostalgia.js.
import { CAN, hasHero } from './nostalgia.js';

const CARRY = (t) => `The viewer's two hands hold the ${t} by its handle.`;

const CLIMBS = (t, v) => `Then HERO turns round, walks back to the ${v} and climbs into the driver's seat.`;

// into: how the film gets to this picture when the moment before it in this list is not told.
// rank: with fewer scenes, the ones with the lowest numbers are told. fuel: only for a fuel can. drive: only with a vehicle.
const BEATS = [
  { rank: 1, title: 'Out of luck', picture: (t, v) => `The ${v} has stopped on the track, seen from the side. HERO stands beside it, about four metres away, all alone, with hanging shoulders and tired, lonely eyes, and looks down at the ground, like somebody who has waited for years. ${CARRY(t)}`,
    motion: () => `HERO breathes out slowly, then hears somebody, lifts the head and looks over. Soft wind, one footstep in the grass.` },
  { rank: 12, title: 'What went wrong', picture: (t, v) => `HERO stands beside the ${v}, about three metres away, with both palms turned up, a helpless shrug and sad eyebrows. ${CARRY(t)}`,
    motion: () => 'HERO points at the vehicle with one hand and slowly shakes the head. Soft wind.' },
  { rank: 5, title: 'He sees it', picture: (t) => `HERO stands about three metres away with the head up and looks into the lens in quiet disbelief: the brows a little raised, the lips just parted, holding the breath. ${CARRY(t)}`,
    motion: () => `HERO stands still, blinks twice, and then takes two careful steps closer. Two footsteps in the grass.` },
  { rank: 18, title: 'Is it real?', picture: (t) => `HERO stands about two metres away and rubs both eyes with the fists. ${CARRY(t)}`,
    motion: () => 'HERO lowers the fists, looks again and starts to believe it. Soft wind.' },
  { rank: 8, title: 'Closer', picture: (t) => `HERO stands about two metres away, both hands half lifted, and the first sign of recognition in the eyes. ${CARRY(t)}`,
    motion: (t) => `The viewer's arm slowly holds the ${t} out. HERO comes one step closer and reaches for it with both hands. A light metal creak.` },
  { rank: 4, title: 'From hand to hand', into: (t) => `The viewer holds the ${t} out, and HERO walks up and takes hold of it with both hands.`, picture: (t) => `HERO stands one metre away, large in the picture, leans forward and reaches out with both hands towards the lens, and the eyes have softened, because HERO knows who this is. ${CARRY(t)}`,
    motion: (t) => `For a moment both hold the ${t}. Then the viewer's fist opens and lets go, sinks out of the picture, and HERO pulls the ${t} close with both arms. Liquid sloshes softly.` },
  { rank: 2, title: 'In his arms', into: (t) => `The viewer holds the ${t} out. HERO walks up, takes it with both hands and pulls it to the chest. The viewer's empty hand sinks out of the picture.`, picture: (t) => `HERO stands about one and a half metres away, holds the ${t} with both arms against the chest and looks down at it with relief: the shoulders have dropped, the eyes are soft and the lips are pressed together.`,
    motion: (t) => `HERO hugs the ${t} tighter, swallows, and slowly looks up into the lens. The face softens, and the beginning of a smile shows.` },
  { rank: 3, title: 'Thank you', picture: () => 'An intimate close-up of HERO, who looks straight into the lens with shining eyes and a small, warm, happy smile.',
    motion: () => 'HERO nods slowly, the smile grows a little, and the eyes close for a moment. Soft wind, a quiet happy sigh.' },
  { rank: 13, title: 'A laugh', picture: () => 'HERO stands about two metres away, wipes one cheek with the back of a hand and laughs quietly with closed eyes.',
    motion: () => 'HERO shakes the head, laughing without a sound, and breathes out. Soft wind.' },
  { rank: 9, title: 'Hand on the heart', picture: (t) => `HERO stands about two metres away with one hand on the heart and a warm smile. The ${t} stands on the grass right beside HERO and reaches up to the knees.`,
    motion: () => 'HERO presses the hand to the heart and bows the head a little. Soft wind.' },
  { rank: 14, title: 'Shake on it', picture: () => 'HERO stands one metre away and holds out one open hand towards the lens, smiling.',
    motion: () => 'HERO keeps the hand held out and gives one firm nod. Soft wind.' },
  { rank: 15, title: 'The same sunset', picture: () => 'HERO stands about two metres away, turned half to the side, and looks at the sky with a calm smile.',
    motion: () => 'HERO breathes in deeply, then turns the head and smiles into the lens. Wind in the grass.' },
  { rank: 7, title: 'Filling up', into: (t, v) => `Then HERO turns round, carries the ${t} to the ${v} and lifts it.`, needs: 'fuel', picture: (t, v) => `HERO stands at the side of the ${v}, about three metres away, tilts the ${t} with both hands and pours from it into the ${v}, smiling.`,
    motion: () => 'HERO keeps pouring, then lifts the can upright and looks back over one shoulder with a grin. Liquid gurgles.' },
  { rank: 16, title: 'All done', picture: (t, v) => `HERO stands beside the ${v}, about three metres away, with one hand flat on it, and smiles proudly.`,
    motion: () => 'HERO pats the vehicle twice and climbs into the driver\'s seat. Two soft thumps on metal.' },
  { rank: 11, title: 'Please start', into: CLIMBS, picture: (t, v) => `HERO sits at the steering wheel of the ${v}, about three metres away, with closed eyes and crossed fingers.`,
    motion: () => 'HERO turns the key. The engine coughs, then runs, and HERO opens the eyes and breathes out with a relieved smile.' },
  { rank: 6, title: 'It runs', into: CLIMBS, picture: (t, v) => `HERO sits at the steering wheel of the ${v}, about three metres away, both hands on the wheel, and looks into the lens with a calm, happy smile.`,
    motion: (t, v) => `HERO lifts one hand from the wheel and waves. Then the ${v} slowly rolls forward along the track with HERO at the wheel. The engine hums.` },
  { rank: 10, title: 'Goodbye', picture: (t, v) => `The ${v} is on the track about ten metres away, seen from behind. HERO sits at its steering wheel, turned round to the lens, with one arm high in the air.`,
    motion: (t, v) => `HERO waves, turns to the front and drives the ${v} slowly away along the track. The engine gets quieter.` },
  { rank: 17, title: 'Over the hill', picture: (t, v) => `The ${v} is small on the ridge of the hill against the sky, and HERO sits at its steering wheel with one arm raised.`,
    motion: (t, v) => `HERO drives the ${v} over the ridge, waving all the way, until both are gone. Only the wind is left.` },
];

const VEHICLE = /\b(jeep|pick-?up|truck|car|van|bus|buggy|tractor|motorbike|motorcycle|scooter|boat|rover)\b/i;
export const ARC_SCENES = BEATS.length;
export function arcFor({ idea, brought, uses, count }) {
  if (!brought || count > ARC_SCENES) return null;
  const vehicle = uses.find((u) => u.type === 'vehicle')?.name ?? VEHICLE.exec(idea)?.[0].toLowerCase() ?? 'old car';
  const fuel = CAN.test(brought.name);
  return BEATS.filter((b) => fuel || b.needs !== 'fuel').sort((a, b) => a.rank - b.rank).slice(0, count)
    .sort((a, b) => BEATS.indexOf(a) - BEATS.indexOf(b))
    .map((b, i, all) => {
      const next = all[i + 1];
      const leap = next?.into && BEATS.indexOf(next) - BEATS.indexOf(b) > 1 && next.into(brought.name, vehicle);
      return { title: b.title, visual: b.picture(brought.name, vehicle), motion: [b.motion(brought.name, vehicle), leap].filter(Boolean).join(' ') };
    });
}

// Claude may tell it in its own way, as long as the hero is seen with the thing in the end.
const says = (thing) => new RegExp(`\\bHERO\\b[^.]*\\b(hold|hug|carr|clutch|cradle)[^.]*\\b${thing.replace(/[^\p{L}\d ]/gu, '.')}`, 'iu');
export const handsOver = (scenes, brought) => scenes.some((s) => hasHero(s.visual) && says(brought.name).test(s.visual));

// The written scenes with the fixed moments in them. The first keeps the place that the writer chose, when it has a sentence of its own.
export function tellArc(scenes, arc) {
  const place = scenes[0]?.visual.match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim())
    .find((s) => !hasHero(s) && !/\b(viewer|hands?|holds?|sky|sun|light)\b/i.test(s) && !CAN.test(s));
  return arc.map((beat, i) => ({ ...scenes[i], ...beat, visual: `${i === 0 ? `${place ?? 'A dirt track crosses a steep, grassy hillside.'} ` : ''}${beat.visual}` }));
}
