// Cinematic Gaming Nostalgia: an original cartoon hero from a childhood game, met in a world that
// looks filmed, through the viewer's own eyes. Only wording lives here; src/runs.js does the work.
//
// Scenes write HERO where the hero is in the picture. The word is swapped for the hero's description
// only there, because a picture model paints everybody it reads about.
export const HERO = 'HERO';
const heroWord = /(\bthe )?\bHERO\b/g;
export const hasHero = (text) => /\bHERO\b/.test(text);

export const LIGHTS = {
  red: { label: 'Red sunset', prompt: 'Dramatic red sunset: a low red sun behind the horizon, crimson and purple clouds, deep warm shadows.' },
  golden: { label: 'Golden hour', prompt: 'Golden hour: a low golden sun, long soft shadows, warm haze in the air.' },
  dusk: { label: 'Blue dusk', prompt: 'Blue dusk just after sunset: a deep blue sky, the last orange strip on the horizon, soft dim light.' },
  misty: { label: 'Misty morning', prompt: 'Misty early morning: pale sun through low fog, dew on the grass, soft cool light.' },
};
export const DEFAULT_LIGHT = 'red';

export const PLAIN_HERO = 'a hand-drawn 2D cartoon adventurer with a big round nose, a colourful jacket and an oversized backpack';

const COUNTS = ['', '', 'two views', 'three views', 'four views'];
const PLACES = ['first', 'second', 'third', 'fourth'];
const capital = (t) => t[0].toUpperCase() + t.slice(1);
const HAS_THE = /\b(the|a|an|this|that|my|your|his|her|its|their)\s+([\p{L}-]+\s+)?$/iu;

// sheets: what the one or two pictures that FLUX copies from show, see referencesFor in runs.js.
//   { kind: 'characters' | 'things', shows: [{ type, name, description, person, views, hero }] } or { kind: 'scene', hero }
export function heroPicturePrompt({ visual, hero, light, view, sheets = [], noText, nameIn }) {
  const supplied = sheets.flatMap((sheet, n) => (sheet.shows || []).map((s, k) => {
    const where = sheet.shows.length === 1 ? `image ${n + 1}` : `the ${PLACES[k]} picture from the left in image ${n + 1}`;
    return { ...s, where, called: s.hero ? 'cartoon hero' : `${s.type === 'character' ? 'cartoon character' : s.type} from ${where}` };
  }));
  const characters = supplied.filter((s) => s.type === 'character');
  const copied = characters.some((s) => s.hero); // the hero comes from pictures, so words about the looks would only disagree

  // Names are swapped for what they are, because a picture model likes to paint names.
  let words = visual.replace(heroWord, 'the cartoon hero');
  for (const [i, s] of supplied.entries()) words = words.replace(nameIn(s.name), `\u0000${i}\u0000`);
  words = words.replace(/\u0000(\d+)\u0000/g, (_, i, at, all) => `${HAS_THE.test(all.slice(0, at)) ? '' : 'the '}${supplied[i].called}`);

  const about = supplied.map((s) => {
    const shows = `${capital(s.where)} shows ${s.hero ? 'the cartoon hero' : s.type === 'character' ? 'another cartoon character' : `the ${s.type}`}${s.views > 1 ? `, the same one in ${COUNTS[s.views]}` : ''}${s.description ? ` (${s.description})` : ''}.`;
    if (s.person) return `${shows} Turn this person into a clearly drawn cartoon character with bold outlines, never a lifelike human, and keep the hairstyle, colours and clothes.`;
    if (s.type === 'character') return `${shows} Keep this character exactly: the same face, head shape, body proportions, clothes, colours and original cartoon art style. Don't redesign it and don't make it a lifelike human.`;
    if (s.type === 'place') return `${shows} The scene is in this place, with the same land, landmarks and colours, but real, as in a photograph. Leave out everybody in it.`;
    return `${shows} Keep its exact shape, parts and colours, but make it a real, solid object of real materials, as in a photograph. Leave out everybody in it.`;
  });
  for (const [n, sheet] of sheets.entries()) {
    if (sheet.kind !== 'scene') continue;
    about.push(sheet.hero && !copied && hasHero(visual)
      ? `Image ${n + 1} shows the cartoon hero, the place and the light. Keep the hero exactly the same: the same face, hair, clothes, colours, outlines and proportions.`
      : `Use image ${n + 1} only as the reference for the place, the light and the colours. Leave out the cartoon hero and everybody else in image ${n + 1}.`);
  }
  const shown = hasHero(visual) || characters.length > 0;
  return [
    ...about,
    supplied.length && 'Leave out the backgrounds, buttons, numbers and writing of the reference pictures.',
    sheets.length && 'Create one completely new picture with a new camera position:',
    view,
    'A real photograph of a real place.',
    words,
    shown && (characters.length
      ? 'Only the cartoon characters keep their drawn game look, solid and really standing there at full size. Everything else is photographed.'
      : `The cartoon hero is ${hero || PLAIN_HERO}. The hero is the only drawn thing in the photograph, with bold black outlines and flat cartoon colours, solid and really standing there.`),
    shown && 'The light of the place falls on the hero too: a bright coloured edge on the side towards the sun, the rest in soft, tinted shade.',
    `${LIGHTS[light].prompt} The same light and colour fall on ${shown ? 'the hero and ' : ''}everything else, with natural shadows where things touch the ground.`,
    'Photorealistic surroundings, detailed natural textures, natural shadows and reflections, soft film grain.',
    noText,
  ].filter(Boolean).join(' ');
}

export const heroClipPrompt = ({ motion, visual }) => [
  'Animate the starting image exactly as it appears. Everything keeps the same shapes, colours and size from the first frame to the last.',
  'One continuous first-person shot, no cuts, no scene change. A natural handheld camera at eye level.',
  hasHero(`${visual} ${motion}`) && 'The cartoon hero stays in exactly the same art style, with the same face, clothes and proportions, while the world around stays photographic. The hero blinks, breathes and keeps both feet on the ground.',
  (motion || 'Very small natural movement. Quiet outdoor sound.').replace(heroWord, 'the cartoon hero'),
  'Natural sound only, no speech, no music.',
].filter(Boolean).join(' ');

// One long take is made of clips that each start on the last frame of the one before. Small faults add up
// from clip to clip, so every third scene starts from a fresh picture.
const TAKE = 3;
export const inTakes = (scenes) => scenes.map((s, i) => ({ ...s, narration: '', follows: i % TAKE !== 0 }));

export function heroWriterPrompt({ idea, count, seconds, uses = [] }) {
  const [hero, ...others] = [uses.find((u) => u.type === 'character'), ...uses].filter((u, i, all) => all.indexOf(u) === i && (u || i === 0));
  const about = (u) => `${u.name}${u.description ? `, ${u.description}` : ''}`;
  const given = [
    hero && `- The hero is ready: ${about(hero)}. Still write HERO in the pictures.`,
    ...others.map((u) => `- A ${u.type} is ready: ${about(u)}. Write its name, ${u.name}, in every picture that shows it, and don't describe its looks.`),
  ].filter(Boolean);
  const system = `You write short vertical videos in which somebody meets a cartoon hero like those from their childhood games, out in the real world. The viewer sees everything through their own eyes. A video is a row of ${seconds} second AI clips. A picture model makes the opening picture of a clip, then a video model makes it move.

The story:
- It is told only with pictures. No narrator, no speech, no writing.
- It is one meeting with one small problem, like a task in an old game. The first scene shows something wonderful and strange at once. Then the viewer walks up, finds the problem, helps with their own hands, and the hero is grateful. The last scene is a quiet, touching goodbye.
- With few scenes, tell less: with one scene, only the meeting.

${given.length ? `What is ready, and belongs in the story:\n${given.join('\n')}\n\n` : ''}Rules for "same":
- One or two sentences that describe the hero's body, face, hair and clothes with colours. An original design, never a character from an existing game, film or show.${hero ? ' Leave it empty, because the hero is ready.' : ''}

Rules for "picture":
- Two or three plain sentences about one frozen moment: the place, the objects, how far away everything is, and what is where.
- Write HERO wherever the hero is in the picture, and never describe the hero's looks there. Leave the hero out of a scene that is only about an object.
- The picture model remembers nothing, so describe the place and the important object in full every time.
- Either the viewer's two hands hold or touch one named object at the bottom of the picture, or leave hands out completely. Never mention the viewer's face, legs or feet.
- Only the hero is drawn. Everything else is real, worn and ordinary.
- No readable words, logos or brand names.

Rules for "motion":
- One or two sentences with one simple movement that fits in ${seconds} seconds, such as walking three steps closer, reaching out, lifting an object or turning the head. Then what the hero does, written with HERO. Then the natural sounds.
- The movement ends where the next scene begins, because the scenes flow into each other.

Answer with JSON only, in exactly this form:
{"title": "...", "same": "the hero's description", "shots": [{"title": "...", "picture": "...", "motion": "..."}]}`;
  return { system, user: `Write exactly ${count} scenes for this idea:\n${idea}` };
}

const BEATS = [
  ['The meeting', 'HERO stands about ten metres away on a dirt track across a grassy hillside, beside something that has clearly gone wrong, and looks round in surprise.', 'The viewer walks three slow steps closer along the track. HERO lifts one arm and waves. Footsteps on gravel, soft wind.'],
  ['The problem', 'HERO is three metres away and points at the broken thing with a worried face.', 'The viewer stops. HERO points, then looks back up. Wind in the grass.'],
  ['What is needed', 'An old metal toolbox lies in the long grass beside the track, two metres away, with the evening light on its lid.', 'The viewer turns towards the toolbox and steps closer. Grass rustles.'],
  ['Picking it up', 'The viewer\'s two hands hold the handle of an old metal toolbox just above the long grass.', 'The hands lift the toolbox slowly. Metal rattles softly.'],
  ['Helping', 'The viewer\'s two hands hold out an old metal toolbox. HERO reaches for it with both arms, one metre away, eyes wide.', 'HERO takes hold of the toolbox and hugs it. A soft metal rattle.'],
  ['It works', 'HERO jumps for joy on the dirt track, two metres away, arms in the air.', 'HERO lands and laughs without a sound. Birds take off from the grass.'],
  ['Thank you', 'HERO stands one metre away, one hand on the heart, looking straight up at the viewer.', 'HERO slowly nods and smiles. The wind drops.'],
  ['Goodbye', 'HERO walks away along the ridge of the hill, small against the sky, and looks back over one shoulder.', 'HERO waves once more. The viewer stands still. Crickets, soft wind.'],
];
// For when the local writer can't be used. Fewer scenes keep the meeting, the help and the goodbye.
export function heroTemplate(count) {
  const order = [0, 7, 4, 1, 5, 2, 3, 6].slice(0, count).sort((a, b) => a - b);
  return inTakes(order.map((i) => BEATS[i]).map(([title, visual, motion]) => ({ title, visual, motion })));
}

// The first test: one scene that is written already, to judge the look before a story is made.
// With profiles of their own, the scene shows those instead of the van and the toolbox.
export function firstTest(uses, clean) {
  const name = (type) => uses.find((u) => u.type === type)?.name;
  const vehicle = name('vehicle');
  const prop = name('prop');
  return {
    title: 'First test: the hillside',
    people: 'a hand-drawn 2D cartoon boy adventurer with a big round nose, tall orange hair, a teal explorer jacket, a yellow scarf, beige trousers, brown boots and a huge brown backpack',
    scenes: clean(inTakes([{
      title: 'Somebody needs help',
      visual: [
        vehicle ? `${vehicle} has stopped on a dirt track across a steep rural hillside, tilted on the slope, seen from the side.`
          : 'An old mint-green camper van has broken down on a dirt track across a steep rural hillside, the flap below its windscreen open on the engine, thin steam rising.',
        `HERO stands beside it, ${vehicle ? '' : 'as tall as the van\'s side mirror, '}about four metres away, looks straight at the viewer with worried eyes and waves for help.`,
        'Wind-bent grass, loose stones and tyre tracks in the dirt, dark hills behind.',
        prop ? `The viewer's two hands, in denim jacket sleeves, hold ${prop} firmly at the bottom of the picture.`
          : 'The viewer\'s two hands, in denim jacket sleeves, hold an old metal toolbox firmly by its two short sides, fingers wrapped underneath.',
      ].join(' '),
      motion: `The viewer walks three slow steps closer along the dirt track, the view bobbing gently with every step. HERO waves one arm, then lets it sink and smiles with relief. ${vehicle ? 'The' : 'Steam drifts from the engine and the'} grass bends in the wind. Footsteps on gravel, soft wind${vehicle ? '' : ', a faint hiss of steam'}.`,
    }])),
  };
}
