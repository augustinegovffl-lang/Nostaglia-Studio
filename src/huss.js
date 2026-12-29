// The first story, ready to make: Augustin's "huss" idea, with Patrick the rabbit and 67.
import { cleanCast } from '../public/stage-words.js';
import { readyScenes } from './ready-stories.js';
import { sanitizeScenes } from './storyboard.js';
import { HUSS, paceStory, STAR } from './stories.js';

const KID = 'the bald narrator kid with tiny black dot eyes, two big front teeth and a teal hoodie';
const MAYOR = 'the mayor, a wide man with a tiny purple hat, a huge grey moustache and a buttoned purple coat';
const BOW_TIE = 'new kid with a straight blond fringe, a white shirt and a green bow tie';
const TOWN = 'The town has crooked little houses on a hill and a teal water tower.';

const RABBIT = 'Patrick, a beige rabbit with heavy eyelids and one big tooth';
const SHOTS = [
  ['In this town, every time somebody goes "huss, huss, huss," a kid falls out of the sky.', `A colourful street. A kid in blue striped pyjamas crashes down from the sky and leaves a hole in the road, while ${KID} watches.`, 'The kid falls, hits the road and jumps up. A whistle and a crash.'],
  ['So nobody runs.', 'A girl with red plaits and a boy with a black mohican tiptoe down a street with terrified faces.', 'They tiptoe very slowly. Complete silence.'],
  ['Not even for the bus.', 'Four people at the roadside calmly watch a full yellow minivan drive off.', 'The minivan wobbles away. Nobody moves.'],
  ['The last man who jogged has forty-one sons.', 'A tired man with grey curly hair stands in front of a huge crowd of boys who all wave.', 'All the boys wave at once.'],
  ['I just wanted to feed my rabbit.', `${KID} kneels in a living room and holds out a cabbage to ${RABBIT}.`, 'The kid holds the cabbage out sweetly.'],
  ['"Patriiick."', `Close up of ${KID} smiling sweetly with a cabbage.`, 'The kid tilts their head and smiles.'],
  ['Patrick did not care.', `Extreme close up of ${RABBIT}, staring at nothing.`, 'He chews slowly. Silence.'],
  ['Then a goose stole the cabbage.', `A big white goose snatches the cabbage out of the hands of ${KID} next to ${RABBIT}.`, 'The goose flies off with the cabbage. A honk.'],
  ['So I chased it.', `${KID} runs down a street after a big white goose with a cabbage in its beak. Bins and people fly aside.`, 'A wild chase. Honking and crashing.'],
  ['Through the gym.', `${KID} chases a goose through a school gym. Chairs fly through the air.`, 'They race past. Things crash.'],
  ['Through a wedding.', `${KID} chases a goose past a giant wedding cake. The guests fly through the air.`, 'They race past the cake. Screams.'],
  ['Through a wall.', `${KID} bursts through a red brick wall and leaves a hole in the shape of a kid, next to a hole in the shape of a goose.`, 'Bricks fly everywhere. A huge crash.'],
  ['And I ran out of breath. "Huss, huss, huss."', `${KID} stands bent over on a town square, hands on knees, with bright red cheeks.`, 'The kid pants. Three puffs of air.'],
  ['A kid landed in the wedding cake.', `A ${BOW_TIE} crashes into a giant wedding cake. Cream flies everywhere.`, 'The cake explodes. A loud splat.'],
  ['He looked at me and said, "Dad?"', `Close up of a ${BOW_TIE}, covered in cream, with big hopeful eyes.`, 'He blinks hopefully.'],
  ['I said, "I\'m nine."', `Extreme close up of ${KID} with a completely blank face.`, 'The kid stares. Silence.'],
  ['So he helped me chase the goose.', `${KID} and a ${BOW_TIE} run after a goose with a cabbage. People fly aside.`, 'Both run. Honking and crashing.'],
  ['And he ran out of breath. "Huss, huss, huss."', `The ${BOW_TIE} stands bent over on a street, hands on knees, with bright red cheeks.`, 'He pants. Three puffs of air.'],
  ['It rained kids until lunch.', `Dozens of very different kids rain from the sky onto a street around ${KID}, who panics.`, 'Kids fall and pile up. Thuds.'],
  ['The teacher counted them. "Sixty-five... sixty-six..."', 'A tired teacher with grey curly hair and glasses counts kids in front of a packed classroom.', 'The teacher points at one kid after another.'],
  ['"SIX SEVEN!"', 'A whole classroom of kids holds both palms up and moves them up and down.', 'Everybody moves their hands up and down in time.'],
  ['The mayor yelled, "Stop doing that!"', `${MAYOR} yells from a balcony at a crowd.`, 'The mayor waves both arms.'],
  ['Then the mayor did it.', `${MAYOR} holds both palms up and moves them up and down with a proud smile.`, 'His hands go up and down.'],
  ['So I took them all home.', `${KID} walks down a street in front of a long line of very different kids.`, 'They all march in step. Many footsteps.'],
  ['My mom opened the door. Then she closed the door.', `A mother with a brown bun and glasses opens her red front door and stares at ${KID} and a huge crowd of kids.`, 'The door opens, and slams shut again. A bang.'],
  ['Then I saw the goose.', 'Extreme close up of a big white goose with a cabbage in its beak.', 'The camera creeps closer. Silence.'],
  ['But I got the cabbage back.', `${KID} dives through the air and lands flat on a goose on a sports field.`, 'A dive in slow motion. A thud and a honk.'],
  ['The whole town went quiet.', 'A big crowd on a town square holds its breath.', 'Nobody moves.'],
  ['"Patriiick."', `${KID} kneels and holds out a squashed cabbage to ${RABBIT}, watched by a crowd.`, 'The kid holds the cabbage out very slowly.'],
  ['And for the first time in his life, Patrick opened his mouth.', `Extreme close up of ${RABBIT}.`, 'The camera creeps closer. Silence.'],
  ['"Huss, huss, huss."', `Extreme close up of ${RABBIT} with his mouth open.`, 'The rabbit pants three times.'],
  ['Now we have a rabbit problem.', `Dozens of beige rabbits rain from the sky onto a street around ${KID}.`, 'Rabbits fall and pile up. Thuds.'],
];

// The same shots for the 3D looks.
const look = (skin, hair, hairColour, top, topColour, legs, extras = [], more = {}) => ({ skin, hair, hairColour, top, topColour, legs, extras, ...more });
const CAST = cleanCast({
  narrator: STAR,
  'first-kid': look('#75462c', 'curly', '#1f1a1c', 'stripes', '#2f8fe0', '#2f8fe0'),
  'bow-tie-kid': look('#ffdcb8', 'fringe', '#f3d264', 'plain', '#f7f7f2', '#54505e', ['bowtie']),
  mayor: look('#eab38c', 'none', '#8d8d99', 'coat', '#7a3fc4', '#3a3050', ['tiny-hat', 'moustache'], { grown: true, wide: true }),
  'red-kid': look('#f3c9a2', 'plaits', '#c4381f', 'dungarees', '#2f8fe0', '#2f8fe0'),
  'spiky-kid': look('#a86b43', 'mohican', '#1f1a26', 'plain', '#28b07a', '#54505e'),
  mom: look('#f3c9a2', 'bun', '#5b3a24', 'plain', '#f2b632', '#34406b', ['glasses'], { grown: true }),
  'tired-dad': look('#eab38c', 'curly', '#8d8d99', 'plain', '#e8413c', '#34406b', ['headband'], { grown: true }),
  teacher: look('#d99a6c', 'curly', '#b9b9c4', 'coat', '#28b07a', '#54505e', ['glasses'], { grown: true }),
});

const a = (who, does = 'stand', face = 'calm', more = {}) => ({ who, do: does, face, ...more });
const STAGES = [
  { set: 'street', camera: 'medium', moment: 'crash', actors: [a('first-kid', 'cheer', 'happy'), a('narrator', 'point', 'calm'), a('red-kid', 'stand', 'happy')] },
  { set: 'street', camera: 'medium', actors: [a('red-kid', 'tiptoe', 'scared'), a('spiky-kid', 'tiptoe', 'scared')] },
  { set: 'street', camera: 'medium', actors: [a('mayor', 'stand', 'calm', { spot: 'van' })], props: ['minivan'] },
  { set: 'street', camera: 'medium', actors: [a('tired-dad', 'stand', 'sleepy')], crowd: { count: 28, do: 'wave', face: 'happy' } },
  { set: 'home', camera: 'medium', actors: [a('narrator', 'offer', 'happy', { hold: 'cabbage' })], props: ['rabbit'] },
  { set: 'home', camera: 'close', actors: [a('narrator', 'offer', 'happy', { hold: 'cabbage' })] },
  { set: 'home', camera: 'close', moment: 'stare', actors: [], props: ['rabbit'] },
  { set: 'street', camera: 'medium', moment: 'grab', actors: [a('narrator', 'offer', 'happy')], props: ['rabbit', 'goose', 'cabbage'] },
  { set: 'street', camera: 'medium', moment: 'chase', actors: [a('narrator', 'run', 'angry')], props: ['goose', 'cabbage'] },
  { set: 'gym', camera: 'medium', moment: 'chase', actors: [a('narrator', 'run', 'angry')], props: ['goose', 'cabbage'] },
  { set: 'square', camera: 'medium', moment: 'chase', actors: [a('narrator', 'run', 'angry')], props: ['goose', 'cabbage', 'big-cake'] },
  { set: 'street', camera: 'medium', moment: 'wall', actors: [a('narrator', 'run', 'angry')], props: ['goose', 'cabbage'] },
  { set: 'square', camera: 'medium', actors: [a('narrator', 'pant', 'puffed')] },
  { set: 'square', camera: 'medium', moment: 'crash', actors: [a('bow-tie-kid', 'drop', 'happy'), a('narrator', 'stand', 'scared')], props: ['big-cake'] },
  { set: 'square', camera: 'close', actors: [a('bow-tie-kid', 'stand', 'happy')] },
  { set: 'square', camera: 'close', moment: 'stare', actors: [a('narrator', 'stand', 'calm')] },
  { set: 'street', camera: 'medium', moment: 'chase', actors: [a('narrator', 'run', 'angry'), a('bow-tie-kid', 'run', 'happy')], props: ['goose', 'cabbage'] },
  { set: 'street', camera: 'medium', actors: [a('bow-tie-kid', 'pant', 'puffed')] },
  { set: 'street', camera: 'medium', moment: 'rain', actors: [a('narrator', 'panic', 'scared')] },
  { set: 'classroom', camera: 'medium', actors: [a('teacher', 'point', 'sleepy')], crowd: { count: 12, do: 'stand', face: 'happy' } },
  { set: 'classroom', camera: 'medium', moment: 'six-seven', actors: [a('red-kid', 'six-seven', 'happy')] },
  { set: 'square', camera: 'medium', actors: [a('mayor', 'shout', 'angry', { spot: 'balcony' })], crowd: { count: 10, do: 'six-seven', face: 'happy' } },
  { set: 'square', camera: 'medium', actors: [a('mayor', 'six-seven', 'smug')] },
  { set: 'street', camera: 'medium', actors: [a('narrator', 'walk', 'scared'), a('bow-tie-kid', 'walk', 'happy')], crowd: { count: 20, do: 'walk', face: 'happy' } },
  { set: 'street', camera: 'medium', moment: 'door', actors: [a('mom', 'stand', 'shocked'), a('narrator', 'wave', 'happy')], crowd: { count: 20, do: 'wave', face: 'happy' } },
  { set: 'field', camera: 'close', moment: 'stare', actors: [], props: ['goose', 'cabbage'] },
  { set: 'field', camera: 'medium', moment: 'dive', actors: [a('narrator', 'run', 'angry')], props: ['goose', 'cabbage'] },
  { set: 'square', camera: 'medium', crowd: { count: 20, do: 'hold-breath', face: 'puffed' } },
  { set: 'square', camera: 'medium', actors: [a('narrator', 'offer', 'happy', { hold: 'cabbage' })], props: ['rabbit'], crowd: { count: 12, do: 'hold-breath', face: 'puffed' } },
  { set: 'square', camera: 'close', moment: 'stare', actors: [], props: ['rabbit'], crowd: { count: 12, do: 'hold-breath', face: 'puffed' } },
  { set: 'square', camera: 'close', moment: 'stare', actors: [], props: ['rabbit'] },
  { set: 'street', camera: 'medium', moment: 'rain', actors: [a('narrator', 'cry', 'sad')], props: ['rabbit'] },
];

// How the voice says each line is written down with the other finished stories. film: a director reads what to show out of the words, and
// that looks better than the stages above, which the two older 3D looks need.
const SAID = readyScenes(HUSS);
const shot = ([narration, visual, motion], i) => ({ title: `Shot ${i + 1}`, narration, say: SAID[i].say, visual, motion, stage: STAGES[i] });

export const hussStory = (movement, { film = false } = {}) => ({
  title: 'The Huss Town',
  cast: film ? {} : CAST,
  people: TOWN,
  scenes: paceStory(sanitizeScenes(film ? SAID : SHOTS.map(shot)), movement),
});
