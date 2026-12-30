// The scene editor: a starting picture for every scene, made or supplied, and directions for how the character acts and how the
// viewer moves. Only wording and timing live here; src/scene-maker.js chooses the pictures and src/runs.js does the work.
import { beginsAs, BODIES, CAMERAS, cleanDirect, EYES, FACES, HANDS, PLAIN, reactionAt, STARTS, STRENGTHS, SWAYS, voiceAt } from '../public/scene-words.js';
import { needMotion } from './motions.js';
import { madeAs, staysFlat, staysSame } from './approval/ways.js';
import { FLAT } from './approval/words.js';

export { cleanDirect };
export const isScenes = (options) => options.kind === 'scenes';
export const cleanStart = (start) => (Object.hasOwn(STARTS, start) ? start : 'words');

// What is the same in the whole video, apart from the characters.
export const WORLD = { lighting: '', place: '', even: true, sway: 'none', finish: true };
export function cleanWorld(input, now) {
  const o = {};
  for (const [key, usual] of Object.entries(WORLD)) {
    const v = input[key];
    if (key === 'sway') o[key] = Object.hasOwn(SWAYS, v) ? v : now[key] ?? usual;
    else if (typeof usual === 'boolean') o[key] = typeof v === 'boolean' ? v : now[key] ?? usual;
    else o[key] = v === undefined ? now[key] ?? usual : String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
  }
  return o;
}

// ---------- Prompts ----------
const TILES = ['', 'one view', 'two views', 'three views', 'four views'];
const NTH = ['first', 'second', 'third', 'fourth'];
const capital = (t) => t[0].toUpperCase() + t.slice(1);
const sentence = (t) => (t && !/[.!?]$/.test(t.trim()) ? `${t.trim()}.` : t?.trim());
const FIGURE = 'It is a three-dimensional figure with real cloth, hair and skin or fur, and soft natural shading.';
const DRAWN = 'It is a flat, hand-drawn cartoon with ink outlines and flat colours.';
// Whoever stays as they are, see madeAs in src/approval/ways.js: the model hears in which picture their look is, and nothing about 3D or real cloth.
// flat: their picture is a flat drawing, which it has to be told as well, see FLAT in src/approval/words.js.
const AS_THERE = (where, flat = false) => `made in exactly the same style as in ${where}: the same lines, the same surfaces and the same colours${flat ? `. It is ${FLAT}` : ''}`;
const POV = 'First-person view at eye level, seen through the eyes of somebody who stands right there.';

// Names are swapped for "the character", because picture models like to paint names as writing.
export function calledBy(cast, nameIn) {
  const called = new Map();
  cast.forEach((c, i) => called.set(c.id, c.type === 'character' ? (i === 0 ? 'the character' : `the ${NTH[i] || 'other'} character`) : `the ${c.name.toLowerCase()}`));
  return (text) => cast.reduce((t, c) => t.replace(nameIn(c.name), called.get(c.id)), String(text || '')).replace(/\bthe the\b/gi, 'the').replace(/\bHERO\b/g, 'the character')
    .replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase());
}

// How the character looks at the start of the scene.
const posing = (d) => `The character has ${FACES[d.face].picture} and ${EYES[d.eyes].picture}.`;

// sheet: { image, cast: [{ type, name, description, person, drawn, size, views }] } for the picture with the supplied characters and things.
export function aboutSheet({ image, cast }) {
  let tile = 0;
  const all = cast.reduce((n, c) => n + c.views, 0);
  return cast.map((c, i) => {
    const where = all === c.views ? `image ${image}` : c.views > 1 ? `the ${TILES[c.views].replace(' views', '')} pictures from the ${tile ? `${NTH[tile]} one on` : 'left'} in image ${image}` : `the ${NTH[tile]} picture from the left in image ${image}`;
    tile += c.views;
    const more = c.description ? ` (${c.description})` : '';
    if (c.type !== 'character') return `${capital(where)} shows the ${c.name.toLowerCase()}${more}. Keep its shape, parts and colours, ${staysSame(c) ? `${AS_THERE(where, staysFlat(c))}${c.size ? '' : ','}` : 'as a real, solid object'}${c.size ? `, life-sized, ${c.size}` : ' in its real size'}.`;
    const who = i ? `the ${NTH[i]} character` : 'the character';
    const shows = `${capital(where)} ${all > 1 && c.views > 1 ? 'show' : 'shows'} ${who}${c.views > 1 ? `, the same one in ${TILES[c.views]}` : ''}${more}.`;
    const kept = c.person ? 'Turn this person into a clearly made-up character with simple, exaggerated shapes, and keep the hairstyle, colours and clothes.'
      : 'Keep this character exactly: the same face, head shape, body proportions, clothes, markings and colours.';
    return `${shows} ${kept} ${{ same: `It is ${AS_THERE(where, staysFlat(c))}.`, flat: `It is ${AS_THERE(where)}. ${DRAWN}`, drawn: DRAWN, real: FIGURE }[madeAs(c)]}`;
  }).join(' ');
}

// base: the number of the person's own picture. sheet: see above. place: { image, saved } shows the place, from the library or an earlier scene.
// place.same: it stays as it is in their picture. anew: the words for a character that is made without any picture. flat: the names of flat drawings of theirs
// that are put into their own picture.
const listedAll = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
export function scenePicturePrompt({ scene, options, look, base, sheet, place, style, says, anew = '', noText, flat = [] }) {
  const d = scene.direct;
  const characters = sheet?.cast.filter((c) => c.type === 'character') ?? [];
  const acting = d.who === 'nobody' ? '' : `${anew ? `The character is ${anew}. ` : ''}${posing(d)}`;
  const hands = says(HANDS[d.hands].picture);
  if (base) {
    return [
      `Image ${base} is a finished picture of a place. Keep its place, framing, objects, light and colours exactly as they are.`,
      sheet ? `Add ${sheet.cast.length > characters.length ? listedAll(sheet.cast.map((c) => says(c.name).replace(/^T/, 't'))) : characters.length > 1 ? 'the characters' : 'the character'} to it once, really standing there at a natural size, ${characters.length ? 'with the feet on the ground, ' : ''}lit by the same light and with a real shadow.` : '',
      sentence(says(scene.visual)), acting, hands, sheet && aboutSheet(sheet),
      flat.length > 0 && `${capital(listedAll(flat))} ${flat.length > 1 ? 'are flat 2D drawings, exactly as they are' : 'is a flat 2D drawing, exactly as it is'} drawn in image ${sheet.image}. Everything else looks as it does in image ${base}.`, noText,
    ].filter(Boolean).join(' ');
  }
  return [
    POV,
    sentence(says(scene.visual)), acting, hands,
    !d.elsewhere && options.place && `The place: ${sentence(says(options.place))}`,
    options.lighting && `The light: ${sentence(options.lighting)} It falls on everything in the same way, with natural shadows.`,
    sheet && `${aboutSheet(sheet)} Leave the backgrounds of image ${sheet.image} out.`,
    place && (place.saved ? `Image ${place.image} shows the place. ${place.same ? `The place in the new picture is exactly this one: the same shapes, buildings, ground and things in the same places, ${AS_THERE(`image ${place.image}`)}.` : 'Use its shapes, buildings and ground.'}`
      : `Image ${place.image} shows the same place a moment earlier. Use its surroundings, light and colours, seen from a new camera position${characters.length ? '' : ', and leave out everybody in it'}.`),
    style && `Image ${style.image} shows only the look: take the light, the colours and the mood from it, and none of the things or people in it.`,
    (sheet || place || style) && 'Create one completely new picture.',
    look, options.style, noText,
  ].filter(Boolean).join(' ');
}

// Puts the character right again after it has changed a little: image 1 is the picture, image 2 shows the character.
export const matchPrompt = (cast) => `Redraw only the character in image 1, so that it is exactly the one in image 2. ${aboutSheet({ image: 2, cast })} Keep the pose, the expression, the size and the position of the character, and everything else in image 1, exactly as they are.`;

const seconds = (n) => { const r = Math.round(n * 2) / 2; return r <= 1 ? 'one second' : `${String(r).replace('.5', ' and a half').trim()} seconds`; };
export function sceneClipPrompt(scene, options) {
  const d = scene.direct;
  const at = reactionAt(scene);
  const alone = d.who === 'nobody';
  const talk = scene.motion.trim();
  const told = !BODIES[d.body].clip; // the movement stands in motion, in somebody's own words
  const held = d.then === d.face && (told || d.body === 'still'); // one look from the first picture to the last
  return [
    'Animate the starting image exactly as it appears, as one continuous first-person shot without cuts.',
    scene.guide ? needMotion(scene.guide.id).says : CAMERAS[d.camera].clip,
    options.camera && sentence(options.camera),
    !alone && 'The character keeps exactly the same face, body proportions, clothes, colours and art style from the first frame to the last, blinks and breathes.',
    !alone && (held ? `The character ${told ? 'has' : `${BODIES.still.clip}, with`} ${FACES[d.face].clip}, and ${EYES[d.eyes].clip}.` : [
      at >= 1 && `At first, the character has ${FACES[d.face].shown ? FACES[d.face].clip : FACES[d.face].picture}${told ? '' : ', listens and hardly moves'}.`,
      `${at >= 1 ? `After about ${seconds(at)}, the face changes to` : 'Right away, the face changes to'} ${FACES[d.then].clip}. The character ${told ? '' : `${BODIES[d.body].clip}, and `}${EYES[d.eyes].clip}.`,
    ].filter(Boolean).join(' ')),
    !alone && STRENGTHS[d.strength].clip,
    !(scene.guide && needMotion(scene.guide.id).hand) && HANDS[d.hands].clip,
    sentence(talk),
    'The place, the light, the shadows and the colours stay the same from the first frame to the last.',
    `Natural sound of the place only, no speech, no music.${alone ? '' : ' The character\'s mouth stays closed.'}`,
  ].filter(Boolean).join(' ');
}

// What a clip was made for. Where the voice starts is left out, because it is only mixed over the clip.
export const directKey = (scene) => { const { nudge, at, when, elsewhere, who, ...d } = scene.direct; return [d, who === 'nobody', reactionAt(scene)]; };
export const poseKey = ({ direct: d }) => [d.face, d.eyes, d.hands, d.who, d.elsewhere];

// Gives when each line starts in the whole video, and how long the last scene has to stay, like placeLines in narration.js.
const REST = 0.4;
const AFTER = 1.2;
export const placeByReaction = (scenes) => (lines, clips) => {
  let scene = 0;
  let free = 0;
  const at = lines.map((voice, i) => {
    const start = voice ? Math.max(scene + (scenes[i].sayAt ?? voiceAt(scenes[i], voice)), free) : null; // sayAt: somebody has set it, see placeAsSet
    if (voice) free = start + voice + REST;
    scene += clips[i];
    return start;
  });
  const until = Math.max(0, ...at.map((start, i) => (start === null ? 0 : start + lines[i])));
  const beforeLast = clips.slice(0, -1).reduce((n, s) => n + s, 0);
  return { at, last: until ? Math.max(clips.at(-1), until + AFTER - beforeLast) : clips.at(-1) };
};

// The same for scenes that somebody put together themselves: every line begins when they said, or half a second into its scene.
export const placeAsSet = (scenes) => (lines, clips) => {
  let scene = 0;
  let free = 0;
  const at = lines.map((voice, i) => {
    const start = voice ? Math.max(scene + (scenes[i].sayAt ?? 0.5), free) : null;
    if (voice) free = start + voice + 0.2;
    scene += clips[i];
    return start;
  });
  const until = Math.max(0, ...at.map((start, i) => (start === null ? 0 : start + lines[i])));
  const beforeLast = clips.slice(0, -1).reduce((n, s) => n + s, 0);
  return { at, last: until ? Math.max(clips.at(-1), until + 0.3 - beforeLast) : clips.at(-1) };
};

// ---------- Writing ----------
const listed = (all) => Object.entries(all).filter(([, c]) => !c.shown).map(([id, c]) => `${id} (${(c.label ?? c).toLowerCase()})`).join(', ');
export function sceneWriterPrompt({ idea, count, seconds: each, uses = [], opening = false, words = 0, brief }) {
  const system = `You write short vertical videos in which the viewer meets a character. The viewer sees everything through their own eyes. A video is a row of ${each} second AI clips. A picture model makes the opening picture of a clip, then a video model makes it move.

${uses.length ? `What is ready, and belongs in the story. Write the names exactly like this, and don't describe their looks:\n${uses.map((u) => `- ${u.type}: ${u.name}${u.description ? `, ${u.description}` : ''}`).join('\n')}\n\n` : ''}${opening ? 'The opening picture of the first scene is ready, so the first scene happens in it.\n\n' : ''}${brief?.wishes.length ? `What this video needs:\n${brief.wishes.join('\n')}\n\n` : ''}Rules:
- "picture": two or three plain sentences about one frozen moment: the place, the objects, where the character is and how far away. The picture model remembers nothing, so describe the place every time. No readable words. Leave the light out.
- "motion": one sentence with one simple movement that fits in ${each} seconds, and the natural sounds. Nobody in the picture speaks.
- "direct": how it is acted. Choose from these words only:
  face, how it starts, and then, what it turns into: ${listed(FACES)}
  eyes: ${listed(EYES)}
  body: ${listed(BODIES)}
  camera, what the viewer does: ${listed(CAMERAS)}
  hands, the viewer's hands: ${listed(HANDS)}
- The feelings follow from each other: a scene starts with the face that the scene before ended with.
- "line": ${words ? `what the viewer softly says to the character, at most ${words} words. Plain, short, honest. Every line causes the reaction in its scene. Some scenes may have an empty line.` : 'always empty.'}
- "same": the place and what is in it, in one or two sentences.

Answer with JSON only, in exactly this form:
{"title": "...", "same": "...", "shots": [{"title": "...", "picture": "...", "motion": "...", "direct": {"face": "calm", "then": "surprised", "eyes": "me", "body": "turns", "camera": "walk", "hands": "none"}, "line": "..."}]}`;
  return { system, user: `Write exactly ${count} scenes for this idea:\n${idea}` };
}

// Small faults add up when a scene starts on the last picture of the one before, so every third one starts fresh.
const TAKE = 3;
export function setStarts(scenes, opening, hasCharacter) {
  return scenes.map((s, i) => {
    const start = i === 0 && opening ? (hasCharacter ? 'blend' : 'mine') : i % TAKE ? 'follow' : 'words';
    return { ...s, start, follows: start === 'follow', direct: cleanDirect(s.direct) };
  });
}
export const blankScene = () => ({ title: 'Scene 1', visual: '', motion: '', start: 'mine', direct: { ...PLAIN }, durationSec: 5 });
// The first character has come into a video. Scenes that nobody has touched yet begin with that character's own face, see beginsAs. A scene in which something
// was chosen or that has a picture stays as it is. before: project.uses, as it was.
export function beginWithTheirs(project, before = []) {
  if (!isScenes(project.options) || before.some((u) => u.type === 'character')) return;
  const plain = JSON.stringify(cleanDirect(PLAIN));
  const filmed = ({ id }) => { const { pictures = [], clips = [] } = project.media?.[id] ?? {}; return pictures.length + clips.length > 0; };
  for (const scene of project.scenes) {
    if (JSON.stringify(cleanDirect(scene.direct)) === plain && !filmed(scene)) scene.direct = { ...scene.direct, ...beginsAs(project.uses) };
  }
}
