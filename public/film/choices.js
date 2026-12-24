// What somebody can choose by hand for one line of a story, in plain words. The page shows these lists, the director follows
// them (src/town-director.js), and what is not chosen stays the director's decision. Only words, so it works in Node and in the page.

// name -> [place in public/film/places.js, inside, what the page calls it]
export const PLACE = {
  street: ['street', false, 'On the street'],
  house: ['home', false, "In front of Kevin's house"],
  crossing: ['crossing', false, 'At the crossing'],
  'bus-stop': ['bus stop', false, 'At the bus stop'],
  'shopping-street': ['shops', false, 'In the shopping street'],
  square: ['square', false, 'On the town square'],
  park: ['park', false, 'In the park'],
  'school-yard': ['school', false, 'In front of the school'],
  'police-yard': ['police', false, 'In front of the police station'],
  'hospital-yard': ['hospital', false, 'In front of the hospital'],
  'water-tower': ['water tower', false, 'On the water tower'],
  'living-room': ['home', true, 'Living room'],
  kitchen: ['kitchen', true, 'Kitchen'],
  bedroom: ['bedroom', true, 'Bedroom'],
  classroom: ['classroom', true, 'Classroom'],
  hallway: ['hallway', true, 'School hallway'],
  canteen: ['canteen', true, 'School canteen'],
  gym: ['gym', true, 'School gym'],
  shop: ['shop', true, 'Supermarket'],
  diner: ['diner', true, 'Diner'],
  police: ['police', true, 'Inside the police station'],
  hospital: ['hospital', true, 'Inside the hospital'],
  office: ['office', true, "The mayor's office"],
  club: ['club', true, 'Nightclub'],
};

export const LIGHT = { morning: 'Morning', day: 'Daytime', golden: 'Low golden sun', dusk: 'Evening', night: 'Night', rain: 'Rain' };

export const WHO = {
  kevin: 'Kevin', mike: 'Mike', mom: 'Mom', dad: 'Dad', grandma: 'Grandma', mayor: 'The mayor', greg: 'Officer Greg', chad: 'Chad', dave: 'Homeless Dave',
  teacher: 'A teacher', doctor: 'A doctor', king: 'A king', judge: 'A judge', baker: 'A baker', uncle: 'An uncle', aunt: 'An aunt', neighbour: 'A neighbour', man: 'A man', woman: 'A woman', kid: 'A boy', girl: 'A girl',
  rabbit: 'A rabbit', goose: 'A goose', pigeon: 'A pigeon', dog: 'A dog', cat: 'A cat', cow: 'A cow', snail: 'A snail',
};

// name of the move -> [what the page calls it, how the face looks with it, more]. go: somebody travels. seat: on a chair, when there is one.
export const DOES = {
  stand: ['Just stands there', 'deadpan'],
  walk: ['Walks by', 'calm', { go: true }], run: ['Runs', 'panic', { go: true }], creep: ['Sneaks', 'suspicious', { go: true }], march: ['Marches', 'stern', { go: true }],
  dance: ['Dances', 'laugh'], jump: ['Jumps', 'happy'], cheer: ['Cheers', 'happy'], clap: ['Claps', 'happy'], wave: ['Waves', 'happy'], flex: ['Shows off muscles', 'smug'], salute: ['Salutes', 'stern'],
  point: ['Points', 'stern'], nod: ['Nods', 'wise'], 'shake-head': ['Shakes the head', 'stern'], shrug: ['Shrugs', 'bored'], think: ['Thinks', 'confused'], folded: ['Folds the arms', 'stern'], 'hands-on-hips': ['Hands on the hips', 'stern'],
  stop: ['Holds up a hand: stop', 'stern'], facepalm: ['Hand on the forehead', 'worried'], whisper: ['Whispers', 'suspicious'], argue: ['Argues', 'angry'], scream: ['Screams', 'scream'],
  laugh: ['Laughs', 'laugh'], rofl: ['Rolls on the floor laughing', 'laugh'], cry: ['Cries', 'cry'], wail: ['Cries out loud', 'cry'], gasp: ['Gasps', 'shocked'], cower: ['Hides in fear', 'scared'], 'hands-on-head': ['Hands on the head', 'panic'],
  faint: ['Faints', 'dizzy'], trip: ['Trips and falls', 'shocked'], slip: ['Slips and falls', 'shocked'], pant: ['Is out of breath', 'huss'], 'hold-breath': ['Holds the breath', 'puffed'],
  sit: ['Sits', 'calm', { seat: true }], slump: ['Falls asleep standing', 'sleepy'], eat: ['Eats', 'happy', { hold: 'sandwich' }], drink: ['Drinks', 'calm', { hold: 'cup' }], phone: ['Is on the phone', 'worried', { hold: 'phone' }],
  write: ['Writes something down', 'stern', { hold: ['tickets', 'pen'] }], 'hold-up': ['Holds something up', 'proud'], offer: ['Kneels and holds something out', 'hopeful'], carry: ['Carries something heavy', 'worried'],
  'rain-money': ['Throws money', 'smug'], 'six-seven': ['6 7 hands', 'smug'], 'hands-up': ['Hands up', 'scared'], cuffed: ['Gets arrested', 'scared', { arrest: true }], transform: ['Changes into somebody else', 'shocked'], 'look-up': ['Looks up at the sky', 'shocked'],
};

export const FEELS = {
  calm: 'Calm', deadpan: 'Straight face', happy: 'Happy', laugh: 'Laughing', sweet: 'Sweet', proud: 'Proud', smug: 'Smug', hopeful: 'Hopeful', wise: 'Wise', bored: 'Bored', sleepy: 'Sleepy', confused: 'Confused', suspicious: 'Suspicious', stern: 'Stern',
  angry: 'Angry', yell: 'Yelling', shocked: 'Shocked', worried: 'Worried', scared: 'Scared', panic: 'In a panic', sad: 'Sad', cry: 'Crying', dizzy: 'Dizzy', puffed: 'Puffed cheeks',
};

export const HOLDS = {
  none: 'Nothing', phone: 'Phone', sandwich: 'Sandwich', pizza: 'Pizza', soup: 'Soup', cup: 'Cup', cereal: 'Cereal', cake: 'Cake', cabbage: 'Cabbage', pineapple: 'Pineapple', umbrella: 'Umbrella', cash: 'Money', moneybag: 'Bag of money',
  briefcase: 'Briefcase', bag: 'Shopping bag', newspaper: 'Newspaper', clipboard: 'Clipboard', tickets: 'Police tickets', megaphone: 'Megaphone', stopsign: 'Stop sign', ball: 'Ball', balloon: 'Balloon',
};

export const CLOSENESS = { eyes: 'Only the eyes', tight: 'Very close', close: 'Close', medium: 'Down to the waist', full: 'The whole body', wide: 'Far away' };

export const MOMENT = {
  none: 'No big moment', crash: 'Falls from the sky', chase: 'A chase', wall: 'Runs through a wall', rain: 'It rains people or animals', grab: 'Something gets stolen', dive: 'Slow motion dive', launch: 'An explosion', stare: 'A long bored stare',
  door: 'A door slams shut', appear: 'Somebody pops up', bump: 'Two people bump into each other', ram: 'A car drives into a shop', drive: 'Drives a car', bus: 'Runs for the bus', climb: 'Climbs the water tower', press: 'Pushes the switch', lights: 'All the lights go on',
  moon: 'The moon looks down', 'six-seven': 'Everybody does 6 7',
};

export const CROWD = { 0: 'Nobody else', 6: 'A few people', 12: 'A crowd', 20: 'A big crowd' };

const LISTS = { place: PLACE, light: LIGHT, who: WHO, do: DOES, feel: FEELS, hold: HOLDS, camera: CLOSENESS, moment: MOMENT };

// Keeps what is in the lists. again: how many times somebody asked for another way to film it.
export function cleanNotes(notes) {
  const out = {};
  for (const [key, list] of Object.entries(LISTS)) if (typeof notes?.[key] === 'string' && Object.hasOwn(list, notes[key])) out[key] = notes[key];
  if (notes?.crowd !== undefined && notes.crowd !== null && Object.hasOwn(CROWD, String(notes.crowd))) out.crowd = Number(notes.crowd);
  const again = Math.round(Number(notes?.again) || 0);
  if (again > 0) out.again = Math.min(999, again);
  return Object.keys(out).length ? out : null;
}
