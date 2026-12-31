// What a new idea begins with. Asked for "ideas", the free writer writes what it has read most often: somebody looks at a cup and wonders.
// So the app draws a few words by itself, a hero, an object and a place, a small habit, and the writer only has to think up what goes wrong
// with exactly these. That is also why two nights never begin with the same ideas.
//
// The heroes are such that the eyes of the app know them (living.js), and each of them has something in its nature that gets in its way.
import { content, shared } from '../production/words.js';

const HEROES = [
  'an owl', 'a rooster', 'a penguin', 'an ostrich', 'a peacock', 'a flamingo', 'a pelican', 'a pigeon', 'a parrot', 'a very old turkey', 'a nervous hen',
  'a mole', 'a hedgehog', 'a porcupine', 'a skunk', 'a sloth', 'a giraffe', 'an elephant', 'a kangaroo', 'a camel', 'a koala', 'a hippo', 'a rhino', 'a raccoon', 'a squirrel', 'a beaver', 'a walrus',
  'a bull', 'a sheep', 'a goat', 'a pig', 'a stubborn donkey', 'a cheetah', 'a lion', 'a wolf', 'a bear', 'a cat', 'a dog', 'a hamster', 'a mouse', 'a rabbit',
  'a whale', 'a shark', 'an octopus', 'a crab', 'a frog', 'a snake', 'a crocodile', 'a very small dragon', 'a dinosaur', 'a tortoise',
  'a snail', 'a caterpillar', 'a bee', 'an ant', 'a spider', 'a beetle', 'a robot', 'a snowman', 'a knight', 'a pirate', 'a wizard', 'a king', 'an astronaut', 'a clown', 'a baby',
];
const OBJECTS = [
  'a red umbrella', 'a key', 'a telephone', 'a child\'s glove', 'a photograph', 'a cup', 'a chess piece', 'a violin', 'a birdcage', 'a train ticket', 'a bell', 'a coat', 'a suitcase', 'a wristwatch', 'a music box',
  'a letter', 'a wedding ring', 'a map', 'a pair of glasses', 'a notebook', 'a compass', 'a film reel', 'a chair', 'a cassette', 'a postcard', 'a box of matches', 'a mirror', 'a paper boat', 'a lantern', 'a pair of shoes',
  'a radio', 'a hat', 'a button', 'a teapot', 'a painting', 'a door handle', 'a scarf', 'a bicycle bell', 'a jigsaw piece', 'a typewriter',
];
const PLACES = [
  'on a night train', 'in a closed cinema', 'on a small island', 'in a museum after closing time', 'in a repair shop', 'in a snowed-in post office', 'in a hotel out of season', 'on a ferry', 'in a lighthouse', 'in a library',
  'in an empty swimming pool', 'in a bakery before dawn', 'at a petrol station in the desert', 'in a lost property office', 'in a theatre with the lights off', 'at a mountain station', 'in a laundrette at night', 'in a fishing harbour',
  'in a greenhouse in winter', 'in an old lift', 'at a fairground in the rain', 'in a clock tower', 'in a school during the holidays', 'in a train tunnel', 'in a village shop', 'in a flooded cellar', 'at a border crossing', 'on a frozen lake',
  'in a photo studio', 'in a barber shop', 'at a bus stop in the fog', 'in an attic', 'in a tailor\'s shop', 'on a roof', 'in a hospital corridor at night', 'at a level crossing',
];
const PEOPLE = [
  'my grandmother', 'my grandfather', 'my mother', 'my father', 'my older brother', 'my older sister', 'my little brother', 'my little sister', 'my best friend', 'my uncle', 'my aunt', 'my cousin', 'my teacher',
  'the girl next door', 'the boy across the street', 'the man from the corner shop', 'the woman who drove the school bus', 'our neighbour',
];
const THINGS = [
  'a jar of buttons', 'a torch', 'a chess board', 'a bus ticket', 'a paper plane', 'an old car', 'a record player', 'a walkie-talkie', 'a ladder', 'a snow globe', 'a photo booth', 'a box of chalk', 'a rowing boat', 'a cassette recorder',
  'the kitchen table', 'a garden shed', 'a pair of skates', 'a tree house', 'a tin of biscuits', 'a kite', 'a telescope', 'a jigsaw puzzle', 'a lemonade stand', 'a bicycle', 'a piano', 'a fishing rod', 'a toy train', 'a camera', 'a big coat',
  'a hammock', 'a jar of coins', 'a cinema ticket', 'a yellow raincoat', 'a garden hose', 'a deck of cards', 'a globe', 'a doorbell', 'a sledge', 'a pinball machine', 'a video tape', 'an ice cream van', 'a set of walnuts', 'a bunk bed', 'a swing',
];
const HABITS = [
  'yawning', 'saying "I am fine"', 'dropping a spoon', 'being one minute late', 'whistling', 'forgetting somebody\'s name', 'getting the hiccups', 'complaining about the weather', 'closing a door too loudly', 'changing your mind', 'borrowing a pen',
  'winking', 'humming a song', 'saying "maybe"', 'laughing too loudly', 'pointing at something', 'counting out loud', 'opening an umbrella', 'skipping breakfast', 'telling a secret', 'snoring', 'asking what time it is', 'looking into a mirror',
  'jumping the queue', 'ringing a doorbell', 'blushing', 'walking backwards', 'licking a spoon', 'wearing odd socks', 'crossing your arms', 'saying goodbye twice', 'leaving a light on', 'folding a newspaper', 'peeling a banana', 'scratching your nose',
  'putting your hands in your pockets', 'eating the last biscuit', 'saying thank you', 'talking in your sleep', 'losing a button', 'taking a photo', 'talking to a dog', 'running for the bus', 'singing in the shower', 'apologising', 'guessing', 'daydreaming',
];
const MINE = [
  'at my front door', 'in my kitchen at night', 'in the garden behind my house', 'on the roof of my house', 'at my bus stop', 'in the back seat of my car', 'on my sofa', 'in my old classroom', 'in my tree house', 'in the lift of my house',
];
// one: what the idea is about, and never twice. two: what is drawn on top of it. what: how the list is called.
export const SPARKS = {
  cartoon: { what: 'heroes', each: 'hero', one: HEROES },
  cinematic: { what: 'objects and places', each: 'object', one: OBJECTS, two: PLACES },
  pov: { what: 'people and things', each: 'thing', one: THINGS, two: PEOPLE, turned: true },
  town: { what: 'small things that people do without thinking', each: 'thing', one: HABITS },
  scenes: { what: 'objects and places', each: 'object', one: OBJECTS, two: [...PLACES, ...MINE] },
};

const drawn = (list, count, random) => { const rest = [...list]; return Array.from({ length: Math.min(count, rest.length) }, () => rest.splice(Math.min(rest.length - 1, Math.floor(random() * rest.length)), 1)[0]); };
// known: the ideas that were there before. Whatever one of them was about is left out, as long as there is enough else.
// own: things out of somebody's library. One of them takes the place of an object, so that they are there now and then.
export function draw(mode, count = 6, { known = [], random = Math.random, own = [] } = {}) {
  const { one, two, turned } = SPARKS[mode] ?? SPARKS.cartoon;
  const used = (spark) => known.some((k) => shared(spark, k).length === content(spark).size);
  const fresh = one.filter((spark) => !used(spark));
  const [first, second] = [drawn(fresh.length >= count ? fresh : one, count, random), two ? drawn(two, count, random) : []];
  const theirs = drawn(own.filter((spark) => !used(spark)), 1, random);
  first.splice(first.length - theirs.length, theirs.length, ...theirs);
  return first.map((spark, i) => (!two ? spark : turned ? `${second[i]}, ${spark}` : `${spark}, ${second[i]}`));
}
