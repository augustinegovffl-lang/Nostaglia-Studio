// Everything a 3D shot can contain. Shared by the page, the server and the AI story writer.
export const WORDS = {
  set: ['street', 'square', 'gym', 'field', 'hallway', 'classroom', 'canteen', 'shop', 'home', 'town'],
  camera: ['wide', 'medium', 'close', 'low', 'high'],
  do: ['stand', 'walk', 'tiptoe', 'run', 'jump', 'dance', 'wave', 'point', 'panic', 'cry', 'shout', 'whisper', 'cheer', 'salute',
    'throw', 'pop', 'fall', 'sit', 'sleep', 'shrug', 'look', 'breathe-in', 'breathe-out', 'hold-breath', 'offer', 'pant', 'six-seven'],
  // A big moment takes over the whole shot: who moves how, and the camera.
  moment: ['crash', 'chase', 'wall', 'rain', 'grab', 'dive', 'stare', 'six-seven', 'launch', 'door', 'appear'],
  face: ['happy', 'calm', 'shocked', 'scared', 'sad', 'angry', 'smug', 'puffed', 'sleepy'],
  spot: ['left', 'middle', 'right', 'back', 'hoop', 'balcony', 'van'],
  hold: ['ball', 'pineapple', 'pizza', 'umbrella', 'book', 'phone', 'cake', 'sandwich', 'cabbage'],
  prop: ['minivan', 'snail', 'goose', 'pigeon', 'dog', 'cat', 'bin', 'chair', 'blanket-ball', 'olive', 'smoke', 'cloud', 'sofa', 'bell', 'rabbit', 'cabbage', 'big-cake'],
  silly: ['tongue', 'teeth', 'wobbly'],
  hair: ['messy', 'short', 'curly', 'bob', 'plaits', 'mohican', 'fringe', 'bun', 'none'],
  top: ['plain', 'stripes', 'hoodie', 'coat', 'dungarees'],
  extra: ['glasses', 'bowtie', 'tiny-hat', 'moustache', 'headband', 'whistle', 'chef-hat', 'cap', 'crown'],
};

// When things hit in a moment, in seconds, so that the sounds land with the pictures.
export const MOMENT_TIMES = {
  crash: (seconds) => [seconds > 2.4 ? seconds * 0.62 : 0.5],
  chase: () => [0.1],
  wall: (seconds) => [seconds > 1.6 ? 0.75 : 0.55],
  rain: (seconds) => Array.from({ length: Math.min(9, Math.ceil(seconds / 0.42)) }, (_, i) => 0.15 + i * 0.42),
  grab: () => [0.6],
  dive: (seconds) => [Math.min(1.15, Math.max(0.8, seconds * 0.5))],
  stare: () => [],
  'six-seven': () => [],
  appear: (seconds) => [seconds > 2.4 ? seconds * 0.6 : 0.4],
  door: (seconds) => [0.25, Math.max(1.1, seconds - 0.65)],
  launch: (seconds) => [seconds > 2 ? 0.7 : 0.4],
};

// A moment needs time to be seen, also when its line is short.
export const MOMENT_SECONDS = { crash: 1.7, chase: 1.25, wall: 1.7, rain: 2.4, grab: 1.7, dive: 2.3, stare: 1.6, 'six-seven': 1.7, launch: 1.9, door: 2.3, appear: 1.4 };

const pick = (list, value, fallback) => (list.includes(value) ? value : fallback);
const colour = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback);
const list = (value) => (Array.isArray(value) ? value : []);
const name = (value) => (typeof value === 'string' && /^[a-z][a-z0-9-]{0,30}$/.test(value) ? value : null);

export function cleanCast(cast) {
  const entries = cast && typeof cast === 'object' ? Object.entries(cast) : [];
  return Object.fromEntries(entries.filter(([id]) => name(id)).slice(0, 16).map(([id, c]) => [id, {
    skin: colour(c?.skin, '#d99a6c'),
    hair: pick(WORDS.hair, c?.hair, 'short'),
    hairColour: colour(c?.hairColour, '#3a2a22'),
    top: pick(WORDS.top, c?.top, 'plain'),
    topColour: colour(c?.topColour, '#3f8fd2'),
    legs: colour(c?.legs, '#34406b'),
    ...(WORDS.silly.includes(c?.silly) && { silly: c.silly }), // a funny resting face
    grown: c?.grown === true,
    wide: c?.wide === true,
    extras: list(c?.extras).filter((x) => WORDS.extra.includes(x)).slice(0, 4),
  }]));
}

export function cleanStage(stage) {
  if (!stage || typeof stage !== 'object') stage = { actors: [{ who: 'narrator' }] };
  const crowd = Math.min(40, Math.max(0, Math.round(Number(stage.crowd?.count)) || 0));
  return {
    set: pick(WORDS.set, stage.set, 'street'),
    camera: pick(WORDS.camera, stage.camera, 'medium'),
    actors: list(stage.actors).filter((a) => name(a?.who)).slice(0, 5).map((a) => ({
      who: a.who,
      do: pick(WORDS.do, a.do, 'stand'),
      face: pick(WORDS.face, a.face, 'calm'),
      ...(WORDS.spot.includes(a.spot) && { spot: a.spot }),
      ...(WORDS.hold.includes(a.hold) && { hold: a.hold }),
    })),
    crowd: crowd ? { count: crowd, do: pick(WORDS.do, stage.crowd.do, 'stand'), face: pick(WORDS.face, stage.crowd.face, 'calm') } : null,
    ...(WORDS.moment.includes(stage.moment) && { moment: stage.moment }),
    props: list(stage.props).filter((p) => WORDS.prop.includes(p)).slice(0, 4),
  };
}
