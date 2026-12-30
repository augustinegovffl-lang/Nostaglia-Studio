// Every choice in the scene editor, for the page and for the prompts, and when things happen inside a scene.
// label: what the page shows. picture: how it looks in the starting picture. clip: what the video model is told.
// says: words in somebody's own sentence that mean this choice.
// CHAR stands for the character. Picture models paint what a prompt forbids, so nothing here says what must not be there.
// shown: a choice that says what can be seen in a picture already, or in somebody's own words. The writer never gets these to choose from.

export const FACES = {
  calm: { label: 'Calm', picture: 'a calm, open face', clip: 'a calm, open face', says: /\bcalm|peaceful|relaxed\b/i },
  happy: { label: 'Warm smile', picture: 'a warm, gentle smile', clip: 'a warm smile that reaches the eyes', says: /\bsmil\w*|happy|happily|glad\b/i },
  joy: { label: 'Overjoyed', picture: 'a huge, delighted smile and shining eyes', clip: 'pure joy, with a huge smile and shining eyes', says: /\boverjoyed|joy(ful)?|delight\w*|excited|laugh\w*\b/i },
  surprised: { label: 'Surprised', picture: 'wide eyes and raised eyebrows', clip: 'surprise: the eyes go wide and the eyebrows rise', says: /\bsurpris\w*|shock\w*|amazed|stunned|can'?t believe\b/i },
  hopeful: { label: 'Hopeful', picture: 'hopeful raised eyebrows and a small careful smile', clip: 'hope: the eyebrows lift and a small careful smile appears', says: /\bhope\w*\b/i },
  sad: { label: 'Sad', picture: 'sad, lowered eyebrows and downturned lips', clip: 'sadness: the eyebrows sink and the lips turn down', says: /\bsad\w*|upset|heartbroken|disappointed\b/i },
  tears: { label: 'Close to tears', picture: 'glistening, wet eyes', clip: 'being close to tears: the eyes fill and glisten and the lower lip trembles', says: /\btears?|tear(y|ful)|cry\w*|cries|crying|weep\w*\b/i },
  worried: { label: 'Worried', picture: 'worried, drawn-together eyebrows', clip: 'worry: the eyebrows draw together', says: /\bworr\w*|scared|afraid|nervous\w*|anxious\b/i },
  shy: { label: 'Shy', picture: 'a shy half smile with the chin lowered', clip: 'shyness: the chin lowers and a half smile appears', says: /\bshy\w*|bashful|embarrass\w*\b/i },
  proud: { label: 'Proud', picture: 'a proud smile with the chin up', clip: 'pride: the chin lifts and a quiet smile spreads', says: /\bproud\w*\b/i },
  recognises: { label: 'Recognises you', picture: 'a searching look with slightly narrowed eyes', clip: 'slow recognition: the eyes search, then widen, then soften', says: /\brecogni[sz]e\w*|remembers? me\b/i },
  // For somebody whose face nobody has described, such as a character out of somebody's own files.
  same: { label: 'As in the picture', picture: 'the look on the face that it has in the supplied pictures', clip: 'the same look on the face as in the first picture', shown: true },
};

export const EYES = {
  me: { label: 'At you', picture: 'looks straight into the camera', clip: 'keeps looking straight into the camera', says: /\b(looks?|stares?|gaz\w+) (straight |right |up |back )?(at|into) (me|the camera|my eyes)|eye contact\b/i },
  down: { label: 'Down', picture: 'looks down at the ground', clip: 'keeps the eyes on the ground', says: /\blooks? down\b/i },
  away: { label: 'Into the distance', picture: 'looks past the camera into the distance', clip: 'looks past the camera into the distance', says: /\blooks? (away|into the distance)\b/i },
  meets: { label: 'Down first, then at you', picture: 'looks down at the ground', clip: 'looks down first, then slowly raises the eyes and looks straight into the camera', says: /\blooks? up( at me)?\b|raises? (his|her|their|its) (eyes|head)/i },
  notices: { label: 'To the side first, then at you', picture: 'looks to the side, past the camera', clip: 'looks to the side first, then notices the camera and looks straight into it', says: /\bnotices? me\b/i },
  same: { label: 'As in the picture', picture: 'looks the same way as in the supplied pictures', clip: 'keeps looking the same way as in the first picture', shown: true },
};

export const BODIES = {
  still: { label: 'Stands still and breathes', clip: 'stands in place and breathes, with tiny natural shifts of weight' },
  nod: { label: 'Nods slowly', clip: 'nods slowly', says: /\bnod\w*\b/i },
  tilt: { label: 'Tilts the head', clip: 'slowly tilts the head to one side', says: /\btilt\w*\b/i },
  wave: { label: 'Waves', clip: 'lifts one hand and waves', says: /\bwav(e|es|ing)\b(?! (back )?(at|to) (him|her|them|it))/i },
  heart: { label: 'Hand on the heart', clip: 'slowly lifts one hand and lays it on the chest, over the heart', says: /\bhand (on|to|over) (his|her|their|its|the) (heart|chest)\b/i },
  closer: { label: 'Walks up to you', clip: 'walks slowly towards the camera and stops an arm\'s length away', says: /\b(walks?|comes?|steps?) (slowly )?(up to me|closer|towards? me|over to me)\b/i },
  runs: { label: 'Runs to you', clip: 'runs towards the camera with open arms and stops right in front of it', says: /\bruns? (up )?(to|towards?|at) me\b/i },
  reach: { label: 'Reaches out a hand', clip: 'reaches one open hand out towards the camera', says: /\breach\w* (out|for me)|holds? out (a|his|her|their|its) (hand|paw)\b/i },
  takes: { label: 'Takes your hand', clip: 'gently takes hold of the hand in front of the camera and holds it', hand: true, says: /\b(takes?|holds?|grabs?) my hand\b/i },
  hug: { label: 'Hugs you', clip: 'steps close, wraps both arms around the camera and rests the head beside it', says: /\bhugs?|hugging|embrac\w*\b/i },
  sits: { label: 'Sits down', clip: 'slowly sits down', says: /\bsits? down|sits\b/i },
  shoulders: { label: 'Shoulders sink', clip: 'lets the shoulders sink with a long breath out', says: /\bshoulders|sighs?|slump\w*\b/i },
  wipes: { label: 'Wipes away a tear', clip: 'wipes one eye with the back of a hand', says: /\bwipes?\b/i },
  points: { label: 'Points at something', clip: 'turns and points at something further away, then looks back', says: /\bpoint(s|ing)?\b/i },
  gives: { label: 'Gives you something', clip: 'holds something small out towards the camera in both hands', says: /\b(gives?|hands?|offers?) me\b/i },
  jumps: { label: 'Jumps for joy', clip: 'jumps once for joy and lands softly', says: /\bjump\w*\b/i },
  turns: { label: 'Turns to you', clip: 'turns round slowly until the whole face can be seen', says: /\bturns? (around|round|to me|towards? me)\b/i },
  leaves: { label: 'Walks away', clip: 'turns and walks slowly away, and looks back once over one shoulder', says: /\b(walks?|goes|runs?) away|leaves\b/i },
  // The movement stands in somebody's own words, and nothing is added that would say something else.
  told: { label: 'Only what I describe', clip: '', shown: true },
};

export const CAMERAS = {
  stand: { label: 'You stand still', clip: 'The camera is the eyes of somebody who stands still: a gentle natural sway from breathing, with tiny unplanned corrections of the head.', sway: 'stand' },
  walk: { label: 'You walk closer', clip: 'The camera is the eyes of somebody who walks slowly forward, three unhurried steps, with a light bob on every step.', sway: 'walk', says: /\bI (slowly )?(walk|come|step|move)\b(?! (back|away))/i },
  back: { label: 'You step back', clip: 'The camera is the eyes of somebody who takes two slow steps backwards, with a light bob on every step.', sway: 'walk', says: /\bI (slowly )?(step|walk|move) (back|away)\b/i },
  run: { label: 'You run closer', clip: 'The camera is the eyes of somebody who runs forward, with strong quick bobs, and then slows down and stops.', sway: 'run', says: /\bI (quickly )?run\b/i },
  kneel: { label: 'You kneel down', clip: 'The camera is the eyes of somebody who kneels down: it sinks slowly to the height of the character\'s face and then stays there, breathing.', sway: 'stand', says: /\bI (slowly )?(kneel|crouch|bend) ?(down)?\b/i },
  sit: { label: 'You sit down next to them', clip: 'The camera is the eyes of somebody who sits down beside the character: it sinks slowly and turns a little to the side, towards the face.', sway: 'stand', says: /\bI (slowly )?sit\b/i },
  lean: { label: 'You lean in', clip: 'The camera is the eyes of somebody who leans in slowly, until the face fills more of the picture.', sway: 'stand', says: /\bI (slowly )?lean\b/i },
  look: { label: 'You look around', clip: 'The camera is the eyes of somebody who looks slowly to one side, takes in the place, and then looks back.', sway: 'stand', says: /\bI (slowly )?look (a)?round\b/i },
  up: { label: 'You look up', clip: 'The camera is the eyes of somebody who slowly raises the head, from low in front of them up to the character\'s face.', sway: 'stand', says: /\bI (slowly )?(look|raise my (head|eyes)) up\b/i },
  seat: { label: 'You sit in your car', clip: 'The camera is the eyes of somebody who sits in a parked car and looks out of its open side window: a gentle natural sway from breathing, with tiny unplanned corrections of the head.', sway: 'stand', shown: true },
  out: { label: 'You get out of your car', clip: 'The camera is the eyes of somebody who gets out of a car, in one movement: it looks down at the inside of the door, moves out through the open door, sees the ground outside, rises to the height of a standing person and looks up again.', sway: 'walk', shown: true },
  over: { label: 'You look over to the other side', clip: 'The camera is the eyes of somebody who slowly turns the head from one side to the other, and stays there.', sway: 'stand', shown: true },
  follow: { label: 'You follow them with your eyes', clip: 'The camera is the eyes of somebody who turns the head to keep the character in the middle of the view.', sway: 'stand', says: /\bI (follow|watch)\b/i },
};

export const HANDS = {
  none: { label: 'Not in the picture' },
  reach: { label: 'Reach out', picture: 'One bare hand and forearm of the photographer reach into the picture from the lower right, complete and natural.', clip: 'The hand of the viewer reaches slowly forward from the bottom of the picture.', says: /\bI (slowly |gently )?(reach|hold) out|I reach\b/i },
  offer: { label: 'Hold something out', picture: 'The photographer\'s own two bare hands hold the object out at the bottom edge of the picture, large, close and in sharp focus.', clip: 'The viewer\'s two hands hold the object out, steady, with a slight natural tremble.', says: /\bI (give|hand|bring|offer|hold)\b(?! out my hand)/i },
  wave: { label: 'Wave', picture: 'One bare hand of the photographer is raised at the lower right edge of the picture, palm forward.', clip: 'The viewer\'s hand waves gently at the edge of the picture, then sinks out of view.', says: /\bI wave\b/i },
  touch: { label: 'Touch their shoulder', picture: 'One bare hand and forearm of the photographer reach towards the character\'s shoulder.', clip: 'The viewer\'s hand comes to rest softly on the character\'s shoulder.', says: /\bI (touch|pat|stroke|put my hand on)\b/i },
};

export const STRENGTHS = {
  small: { label: 'Small and held back', clip: 'All of the acting is small, restrained and believable, as in a quiet film.', says: /\b(barely|slightly|subtl\w+|a little)\b/i },
  clear: { label: 'Clear and natural', clip: 'The acting is clear and natural.' },
  big: { label: 'Big, like a cartoon', clip: 'The acting is big, lively and easy to read.', says: /\b(hugely|wildly|over the top|exaggerat\w+)\b/i },
};

export const WHENS = {
  after: 'When you have finished speaking',
  during: 'While you are speaking',
  before: 'First, and then you speak',
};

export const STARTS = {
  words: 'Make a new picture from my words',
  mine: 'Start from my own picture, exactly as it is',
  blend: 'Put my character into my own picture',
  follow: 'Carry on from the last moment of the scene before',
};

export const LIGHTINGS = {
  '': 'Leave it to the pictures',
  'Low red-orange sunset light from the left, long soft shadows falling to the right, glowing clouds.': 'Red sunset',
  'Golden hour: low warm sunlight from the left, long soft shadows, light haze in the air.': 'Golden hour',
  'Soft, even daylight under a bright overcast sky, gentle shadows, true-to-life colours.': 'Soft daylight',
  'Blue dusk just after sunset: deep blue sky, one warm lamp nearby, soft dim light.': 'Blue dusk',
  'Night: cool moonlight from above, one warm light in the distance, deep soft shadows.': 'Night',
  'Warm evening lamp light inside a room, dark corners, soft shadows.': 'Warm room',
  'Pale morning mist, soft cool light, a white sun low on the left.': 'Misty morning',
};

export const SWAYS = { none: 'As the video model made it', soft: 'A little more alive', strong: 'Clearly handheld' };

// A whole moment between the viewer and the character with one press.
export const MOMENTS = {
  meet: { label: 'First meeting', set: { face: 'calm', then: 'surprised', eyes: 'meets', body: 'turns', camera: 'walk', hands: 'none', strength: 'clear', when: 'before' } },
  known: { label: 'They remember you', set: { face: 'recognises', then: 'joy', eyes: 'me', body: 'heart', camera: 'stand', hands: 'none', strength: 'small', when: 'after' } },
  sorry: { label: 'You say sorry', set: { face: 'sad', then: 'tears', eyes: 'meets', body: 'shoulders', camera: 'kneel', hands: 'none', strength: 'small', when: 'after' } },
  comfort: { label: 'You comfort them', set: { face: 'tears', then: 'hopeful', eyes: 'meets', body: 'wipes', camera: 'kneel', hands: 'touch', strength: 'small', when: 'during' } },
  gift: { label: 'You give them something', set: { face: 'surprised', then: 'joy', eyes: 'me', body: 'reach', camera: 'stand', hands: 'offer', strength: 'clear', when: 'after' } },
  hug: { label: 'A hug', set: { face: 'happy', then: 'joy', eyes: 'me', body: 'hug', camera: 'stand', hands: 'none', strength: 'clear', when: 'after' } },
  hand: { label: 'Hand in hand', set: { face: 'shy', then: 'happy', eyes: 'meets', body: 'takes', camera: 'stand', hands: 'reach', strength: 'small', when: 'during' } },
  bye: { label: 'Goodbye', set: { face: 'happy', then: 'tears', eyes: 'me', body: 'leaves', camera: 'stand', hands: 'wave', strength: 'small', when: 'after' } },
};

export const CHOICES = { face: FACES, then: FACES, eyes: EYES, body: BODIES, camera: CAMERAS, hands: HANDS, strength: STRENGTHS, when: WHENS };
export const PLAIN = { face: 'calm', then: 'happy', eyes: 'me', body: 'still', camera: 'stand', hands: 'none', strength: 'clear', when: 'after' };

// How a new scene begins. A character that is used exactly as it is in somebody's own pictures keeps its own face until they choose another one, so that
// nobody tells a sad drawing to smile. uses: from project.uses. who: as in cleanDirect. Everybody else begins calm and then smiles.
const AS_THEIRS = { face: 'same', then: 'same', eyes: 'same' };
export function beginsAs(uses = [], who = '') {
  const all = uses.filter((u) => u.type === 'character');
  const main = all.find((u) => u.id === who) ?? all[0];
  return { ...PLAIN, ...(who !== 'nobody' && main?.way === 'preserve' && AS_THEIRS) };
}
// The scene after another one goes on in the mood in which that one ended.
export function goesOnAs(last, uses) {
  const begins = beginsAs(uses, last.who);
  const own = begins.face === 'same';
  return { ...begins, face: last.then, ...(own && { then: last.then }), who: last.who };
}

const between = (v, least, most) => Math.round(Math.min(most, Math.max(least, v)) * 10) / 10;

// who: the id of the character in this scene, '' for the first one, or 'nobody'. elsewhere: another place than the scenes before.
// at: the second of the reaction, or null to work it out from the words. nudge: moves the voice, in seconds, without making the clip again.
export function cleanDirect(input = {}) {
  const from = input && typeof input === 'object' ? input : {};
  const d = Object.fromEntries(Object.entries(CHOICES).map(([key, list]) => [key, Object.hasOwn(list, from[key]) ? from[key] : PLAIN[key]]));
  d.who = typeof from.who === 'string' && /^[a-z0-9-]{1,64}$/.test(from.who) ? from.who : '';
  d.elsewhere = from.elsewhere === true;
  d.at = from.at !== null && from.at !== '' && Number.isFinite(Number(from.at ?? NaN)) ? between(Number(from.at), 0.5, 4.5) : null;
  d.nudge = Number.isFinite(Number(from.nudge)) ? between(Number(from.nudge), -2, 2) : 0;
  return d;
}

// The choices that a sentence such as "he looks sad, then smiles while I kneel down" is about. The first feeling is how the
// scene starts, and the last one is what it turns into.
export function readDirection(text) {
  const said = String(text || '');
  const found = {};
  const feelings = Object.entries(FACES).filter(([, f]) => f.says).map(([id, f]) => [id, said.search(f.says)]).filter(([, at]) => at >= 0).sort((a, b) => a[1] - b[1]);
  if (feelings.length) found.then = feelings.at(-1)[0];
  if (feelings.length > 1) found.face = feelings[0][0];
  for (const [key, list] of Object.entries({ eyes: EYES, body: BODIES, camera: CAMERAS, hands: HANDS, strength: STRENGTHS })) {
    // The most special choice is the one whose words come last in the list.
    const hit = Object.entries(list).filter(([, c]) => c.says?.test(said)).at(-1);
    if (hit) [found[key]] = hit;
  }
  return found;
}

// ---------- When things happen in a scene ----------
export const spoken = (line) => String(line || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
// Slow and with room to breathe, for as long as nothing has been recorded.
export const guessSeconds = (line) => { const words = spoken(line).split(' ').filter(Boolean).length; return words ? Math.round((words / 2.4 + 0.3) * 10) / 10 : 0; };
const EARLIEST = 0.3;
const BREATH = 0.25; // between the last word and the reaction

// The second at which the character reacts. The clip is made for it.
export function reactionAt(scene) {
  const { direct: d, durationSec: length, narration } = scene;
  const latest = Math.max(0.5, length - 1.2);
  if (d.at !== null) return Math.min(d.at, latest);
  const words = guessSeconds(narration);
  if (!words) return Math.min(1, latest);
  return between({ after: EARLIEST + words + BREATH, during: EARLIEST + words / 2, before: 0.8 }[d.when], 0.5, latest);
}
// The second at which the voice starts, so that the reaction lands on its moment. voice: its real length, once there is one.
export function voiceAt(scene, voice) {
  const { direct: d } = scene;
  const at = reactionAt(scene);
  const start = { after: at - BREATH - voice, during: at - voice / 2, before: at + 1 }[d.when];
  return Math.max(0, Math.round((Math.max(EARLIEST, start) + d.nudge) * 100) / 100);
}
