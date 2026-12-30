// What the picture model and the video model are told about a meeting. Every sentence in here has a reason:
//   - image 1 is a frame of the 3D stage, so the camera, the place and the size of everything are decided already. The words only say what
//     each thing in view is made of.
//   - only what is in view is named. Words about the sky, for a look at the ground, once painted a red blot into a corner.
//   - the figure on the stage is called a placeholder, or the model keeps its face.
//   - stubble is told as skin with a few dots. Told as "grey stubble", it became a dark mask, and told as hair, a thick beard.
//   - no other frame of the same film goes along. Tried on 2026-12-29: with a wide view as image 3, the whole small jeep out of it was painted
//     into the big one, although the words said to take only its paint. What has to be the same in all pictures is told in the same words,
//     and their colours are brought together afterwards, see match in grade.js.
//   - somebody's own picture of the vehicle does go along since 2026-12-30, alone on its background. Before that the vehicle was only told in words, so it
//     could not look like theirs. The words say what it is for, and that the outline of the car on the stage stays, because the painting is laid onto it.
import { looksOf } from '../one-take-story.js';
import { madeAs, staysFlat, staysSame } from '../approval/ways.js';
import { aroundFlat, FLAT } from '../approval/words.js';
import { heroOf } from '../library.js';
import { NO_TEXT } from '../storyboard.js';

const capital = (t) => t[0].toUpperCase() + t.slice(1);
const asSentence = (t) => (t?.trim() ? `${capital(t.trim().replace(/[.!?]*$/, ''))}.` : null);
const an = (t) => `${/^[aeiou]/i.test(t) ? 'an' : 'a'} ${t}`;

// ---------- The people and the things ----------
const STUBBLE = /[,;]?\s*(?:\band\s+|\bwith\s+)?(?:\ban?\s+)?(?:\b(?:light|short|grey|gray|dark|black|brown|red|ginger|blond|slight|some|a bit of|little)\s+)*\b(?:stubble|stubbly(?: (?:beard|chin|jaw|cheeks))?|unshaven)\b/gi;
const hasStubble = (text) => /\b(stubbl\w*|unshaven)\b/i.test(text ?? '');
// What the hero looks like, without what is told in another way.
function looks(project) {
  const said = looksOf(project, { seated: true });
  return said ? said.replace(STUBBLE, '').replace(/^[\s,;]+/, '') : null;
}
// The same from far away: only what can be seen there. Told that a head of 25 points has a big nose and blue eyes, the painter made one huge eye.
const FACE = /\b(nose|eyes?|eyed|eyebrows?|brows?|lashes|mouth|lips?|smile|smiling|teeth|cheeks?|freckles?|freckled|face|faced|jaw|chin|ears?|beard|bearded|moustache|wrinkles?|look|glasses|shoes?|boots|sneakers|jeans|trousers|pants)\b/i;
function fromAfar(project, me) {
  const all = looks(project) ?? '';
  // "a small green robot with a hat" says what it is by itself.
  const it = /^\s*an?\s+(?!.*\b(?:man|woman|boy|girl|guy|lady|fellow)\b)([^,]{2,40}?)(?=\s*(?:,|\bwith\b|\bin\b|$))/i.exec(all)?.[1];
  const what = it ?? me.who.replace(/^the cartoon\s+/, '');
  const rest = all.replace(/^\s*an?\s+[^,]*?(?:\b(?:man|woman|boy|girl|guy|lady|fellow)\b|(?=,|\bwith\b|\bin\b|$))[\s,]*(?:(?:with|in|who has|who wears|wearing)\b)?\s*/i, '');
  const kept = rest.split(/,\s*|\s+and\s+(?=an?\s)/).flatMap((t) => (FACE.test(t) ? t.split(/\s+and\s+/) : [t])).map((t) => t.replace(/^and\s+/, '').trim()).filter((t) => t && !FACE.test(t));
  const has = kept.length > 1 ? `${kept.slice(0, -1).join(', ')} and ${kept.at(-1)}` : kept[0];
  return `a small ${what.replace(/^(small|little|tiny)\s+/i, '')}${has ? ` with ${has}` : ''}`;
}
// The jaw of a man is where the picture model likes to invent things.
function jaw(project, me) {
  if (!hasStubble(me.words) && !hasStubble(project.meeting?.note)) return null;
  return `${capital(me.his)} jaw has the same warm skin colour as ${me.his} cheeks, with only a few tiny, sparse dark dots on it, as two days after shaving.`;
}
// How the hero is told to the picture model. image: which picture shows him, or null.
function heroWords(project, me, image, does) {
  const star = heroOf(project);
  const said = looks(project);
  return [
    `The figure in image 1 is only a placeholder. In its place, on the same spot, just as large, in the same pose and turned the same way, is ${image ? `the character from image ${image}` : me.who}${said ? `: ${said}` : ''}.`,
    jaw(project, me),
    image && staysSame(star) ? `${capital(me.he)} is ${staysFlat(star) ? `${FLAT}, ` : ''}made in exactly the same style as in image ${image}: the same lines, the same surfaces and the same colours, and ${me.he} stands in the evening light around ${me.him}.`
      : star?.drawn ? `${capital(me.he)} stays a hand-drawn figure in a real place.`
      : `${capital(me.he)} is a three-dimensional figure as in a big animation film, with real cloth, real skin and real hair and no drawn outlines, and ${me.he} belongs into the real evening light around ${me.him}.`,
    does,
  ].filter(Boolean).join(' ');
}
// What is seen of his trousers over the door. When nobody named them, one picture out of three gave him brown ones instead of blue.
const trousers = (me) => {
  const said = (me.words ?? '').split(/[.,;]|\sand\s|\swith\s/).map((t) => t.trim().replace(/^(an?|the|his|her|in|wears|wearing)\s+/i, '')).find((t) => /\b(jeans|trousers|pants|overalls|dungarees)$/i.test(t) && t.split(/\s+/).length < 5);
  return said ? ` Over the door one sees a little of ${me.his} ${said}.` : '';
};
const LAYOUT = 'Image 1 is a rough 3D layout of a film frame, seen through the eyes of somebody who is there. Keep its camera, the place and the size of everything in it, and paint it as a real photograph with real materials, sharp and full of fine detail.';
// No word about the sun. "The sun itself stays outside the picture, far to the right" put it there, as a yellow disc on the hill, and in no
// other picture. The clouds are named, or they go.
const EVENING = 'It is a late evening under a deep red sky, with long, torn clouds in crimson and orange, exactly where they are in image 1. Low, warm orange light falls in from the right side and rolls over everything it touches, and the shadows are long and soft, exactly as bright or dark as in image 1.';
// For a look at the ground: the same light, word for word, but no sky, or a red blot comes into a corner. Without the word orange the earth became grey.
const LOW_SUN = 'Low, warm orange light falls in from the right side and rolls over everything it touches, over the grass, the earth and the hand, and the shadows are long and soft, exactly as bright or dark as in image 1.';
// Without a number: "five fingers" gave a hand from the side one more than there is to be seen.
const HAND = 'a real, photographed human hand with fine pores, thin veins, small folds over the knuckles and short nails';
const SWINGING = `${HAND}, relaxed and empty, the thumb and the index finger in front and the others half hidden behind them, every finger exactly where it is in image 1`;
const CLEAN = `No film grain, no blur. A clean, sharp picture. ${NO_TEXT}`;
const LAND = 'Around it are real rolling hills with real, dry, waving evening grass.';

// The car as somebody described it, without the person's own name for it. Without a word about dust or age: "old, dusty" made rust and
// chipped paint, and also "slightly dusty" laid grey dust over half a door.
const carWords = (me) => {
  const said = (me.about ?? '').split(/[.;]/)[0].replace(/^\s*(an?|the)\s+/i, '').replace(/^(small|big|little|large|open)\s+(?=\p{L}+\s)/iu, '$1, ').replace(/^((old|dusty|rusty|dirty)[\s,]+)+/i, '').trim();
  return an(said || `open ${me.colour ? `${me.colour} ` : ''}${me.kind}`);
};
// Fenders that nobody names become dark, rusty pipes, and a bonnet whose colour nobody names gets that of the sky above it.
const paintOf = (me) => `The ${me.kind}'s doors, bonnet and round fenders all have the same smooth, clean ${me.colour ? `${me.colour} ` : ''}paint.`;
// Somebody's own picture of it, as image n. What it says about paint and parts, the words don't say as well.
const theirCar = (me, n, { same, flat }) => `Image ${n} shows the ${me.kind} that stands there. The ${me.kind} in image 1 becomes exactly this one: the same colours in the same places, the same lamps, wheels, windows and other parts, ${same ? `made in exactly the same style as in image ${n}, with the same lines and the same surfaces${flat ? `, ${FLAT}` : ''}` : 'as a real one of metal, glass and rubber'}. It keeps the outline, the spot, the size and the direction that it has in image 1. Leave out the background of image ${n}.`;
// Not a word about glass, or it becomes a white, frosted board. The stage leaves the pane out as well, see draw in encounter.js.
const WINDSCREEN = 'Through the windscreen one sees the same grass as beside it.';

// ---------- The five pictures ----------
// Whether the person's own clean picture of the hero goes along as image 2. In the other two he is tiny or not there at all.
const SHOWS_HIM = ['know', 'ask', 'see'];
export const wantsHero = (id) => SHOWS_HIM.includes(id);
// The same for their picture of the vehicle, which is in view in all of them but one.
const SHOWS_CAR = ['know', 'ask', 'see', 'walk'];
export const wantsCar = (id) => SHOWS_CAR.includes(id);

// What somebody wants to be different, or null when it has nothing to do with this picture. A wish about him would paint him into a look at
// the ground, and so would one about the sky.
const HIM = /\b(he|him|his|she|her|face|stubble|beard|nose|eyes?|eyebrows?|mouth|smiles?|hair|cap|hat|shirt)\b/i;
const FEET = /\b(shoes?|sneakers?|laces|feet|foot|leg|trousers|jeans)\b/i;
const MINE = /\b(my|mine|hands?|fingers?|sleeves?|cuffs?|jacket)\b/i;
const FAR = /\b(sky|clouds?|sun|sunset|hills?|jeep|car|truck|door|windscreen|paint)\b/i;
export function wishFor(id, note, name = null) {
  const wish = String(note ?? '').trim();
  if (!wish) return null;
  const him = HIM.test(wish) || (!!name && wish.toLowerCase().includes(name.toLowerCase()));
  const where = FEET.test(wish) && !him ? ['glance'] : MINE.test(wish) && !him ? ['ask', 'walk', 'glance'] : him ? SHOWS_HIM : FAR.test(wish) ? ['know', 'ask', 'see', 'walk'] : null;
  return !where || where.includes(id) ? wish : null;
}

// shown: there is a picture of the hero, as image 2. theirs: a picture of the vehicle goes along too, after that one: { same, flat }, whether it stays as it is there, and is a flat drawing.
// note: what somebody wants to be different, wherever it belongs. wish: the same for this very picture.
export function paintWords(project, me, id, { shown = false, theirs = null, note = '', wish: own = '' } = {}) {
  const hero = shown && wantsHero(id) ? 2 : null;
  const car = carWords(me);
  const car3 = hero ? 3 : 2;
  // Their own flat drawings in a place that looks real, see src/approval/words.js.
  const drawn = [hero && staysFlat(heroOf(project)) && { name: 'the character', image: hero }, theirs?.flat && wantsCar(id) && { name: `the ${me.kind}`, image: car3 }].filter(Boolean);
  const paint = [theirs && wantsCar(id) ? theirCar(me, car3, theirs) : paintOf(me), aroundFlat(drawn, 'real', 'A real photograph, sharp and full of fine detail.')].filter((t, i) => t && (!i || drawn.length)).join(' ');
  const drop = hero ? `Leave out the background of image ${hero}.` : null;
  const wish = asSentence(own || wishFor(id, note, me.name));
  const one = `There is one character and one ${me.kind} in the picture.`;
  const words = {
    know: () => [LAYOUT, heroWords(project, me, hero, `${capital(me.he)} sits in ${car}, behind its closed door, both hands on the steering wheel, and looks straight into the camera. ${capital(me.he)} has just recognized an old friend: ${me.his} eyebrows are raised, ${me.his} eyes are wide and shine, and a small, moved smile begins.${trousers(me)}`), paint, LAND, EVENING, one, wish, drop, CLEAN],
    ask: () => [LAYOUT, heroWords(project, me, hero, `${capital(me.he)} sits in ${car}, behind its closed door. ${capital(me.his)} head is lowered and ${me.his} tired, sad eyes look down at the steering wheel. ${capital(me.he)} hasn't noticed anybody yet.`), paint,
      `In front, at the bottom right, the viewer's own right hand comes up, half open, as if to ask something: ${HAND}, each finger as in image 1, with the cuff of a dark olive canvas jacket.`, LAND, EVENING, `There is one character, one ${me.kind} and one hand of the viewer in the picture.`, wish, drop, CLEAN],
    see: () => [LAYOUT, heroWords(project, me, hero, `${capital(me.he)} sits at the wheel and looks down at the dashboard. The car is ${car}, and it stands on a dirt road.`), paint, `${WINDSCREEN} A narrow footpath of dry earth leads through the grass to the ${me.kind}.`, LAND, EVENING, one, wish, drop, CLEAN],
    walk: () => [LAYOUT, `Somebody walks along a narrow footpath toward ${an(me.kind)}. The path is real, dry, trodden earth with small stones between real, dry evening grass, every blade sharp. At the bottom left the walker's own left hand swings into the picture: ${SWINGING}. Further away stands ${car}.`, paint,
      `${capital(fromAfar(project, me))} sits in it at the wheel, seen from the side exactly as in image 1, with ${me.his} head bowed.`, EVENING, one, wish, CLEAN],
    glance: () => [LAYOUT, `Somebody walks and looks down at his own feet. The narrow footpath is real, dry, trodden earth with small stones, and beside it stands real, dry evening grass, every blade sharp. At the left edge the walker's own left hand swings forward: ${SWINGING}. At the bottom the walker's own right leg in blue jeans with a real dark canvas shoe with white laces and a white rubber toe steps on the path, and at the bottom left the knee of the other leg, in the same blue jeans, just comes into view. The picture shows only the ground.`, LOW_SUN, wish, CLEAN],
  };
  return words[id]().filter(Boolean).join(' ');
}

// ---------- The film ----------
// What the video model is told. Where everybody goes and what they do is in the rough film that it follows, so the words tell what everything
// is made of, and what can be heard is made by the app. way: 'real', for the add-on that turns a rough film into a real one, and 'depth'
// for the one that reads how far away everything is.
export function filmWords(project, me, piece, { way = 'real', note = '' } = {}) {
  const said = looks(project);
  const kind = { drawn: 'a hand-drawn', flat: 'a hand-drawn', same: 'an', real: 'a three-dimensional' }[madeAs(heroOf(project))];
  const first = piece.from === 0;
  const begin = way === 'real' ? '3DREAL. Make it photorealistic. ' : '';
  const him = `${capital(me.who)} is ${kind} animation film character${said ? `: ${said}` : ''}. ${jaw(project, me) ?? ''}`.trim();
  const car = carWords(me);
  return begin + [
    'A single continuous first-person shot through the eyes of somebody who walks through open hills in the last, deep red light of the evening.',
    first ? `The walk goes along a narrow path of dry, trodden earth with small stones, between dry evening grass. The walker's own bare hands swing past, empty and relaxed, with real skin, fine creases and short nails. The view drops to the ground for a moment: a leg in blue jeans and a dark canvas shoe with white laces step on the path. Then the view lifts to ${car} on a dirt road.`
      : `The steps get slower and stop beside ${car}. The walker's own right hand comes up at the bottom of the view, half open, with real skin, fine creases and the cuff of a dark olive canvas jacket.`,
    him,
    first ? `${capital(me.he)} sits at the wheel, turns the key and looks down.` : `${capital(me.his)} head is lowered over the steering wheel. Then ${me.he} hears something, looks up straight into the camera, ${me.his} eyebrows rise, and ${me.he} begins to smile.`,
    asSentence(note),
    'Everything around is real: smooth, clean metal, single blades of grass in the wind, a burning evening sky over rolling hills, low orange light and long soft shadows. The camera moves like the head of somebody who walks. Smooth, natural movement, sharp and full of fine detail.',
  ].filter(Boolean).join(' ');
}
