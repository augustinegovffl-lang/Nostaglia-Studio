// The first story, ready to make: Augustin's "huss" idea with its approved script.
import { cleanCast } from '../public/stage-words.js';
import { sanitizeScenes } from './storyboard.js';
import { paceStory, STAR } from './stories.js';

const KID = 'the bald narrator kid with tiny black dot eyes, two big front teeth and a teal hoodie';
const MAYOR = 'the mayor, a wide man with a tiny purple hat, a huge grey moustache and a buttoned purple coat';
const BOW_TIE = 'new kid with a straight blond fringe, a white shirt and a green bow tie';
const TOWN = 'The town has crooked little houses on a hill and a teal water tower.';

const SHOTS = [
  ['In this town, every time you say "huss, huss, huss," a new kid pops out of thin air.', `The main street of a crooked little town. A surprised new girl with curly black hair, dark brown skin and blue striped pyjamas pops into the air out of a puff of white smoke, while ${KID} points at them calmly.`, 'The new kid pops out of the smoke and lands with a bounce. A loud pop.'],
  ['So nobody runs.', 'People tiptoe very slowly down a street, with a snail overtaking them.', 'Everyone takes one slow, careful step. Soft tiptoe sounds.'],
  ['Nobody plays sports.', 'An empty sports field with cobwebs on the goal, and a football wearing a tiny blanket.', 'The cobwebs sway. A lonely gust of wind.'],
  ['The gym teacher just whispers.', 'A huge muscular gym teacher with a red headband whispers behind one hand to a row of kids sitting perfectly still.', 'The teacher leans in and whispers. Quiet mumbling.'],
  ['The mayor said it once in 1998.', `${MAYOR} claps both hands over his own mouth on a small stage, with a puff of white smoke beside him.`, 'The mayor slaps his hands over his mouth. A pop.'],
  ['He now has a very full minivan.', `A small overstuffed minivan with cheerful kids squashed against every window, and ${MAYOR} at the wheel, looking tired.`, 'The minivan wobbles from side to side. Squeaky springs.'],
  ["Then there's me.", `${KID} stands alone in a school hallway holding a basketball, smiling nervously at us.`, 'The kid gives a small, awkward wave. A squeaky shoe.'],
  ['I have basketball tryouts today.', `${KID} looks up at an enormous basketball hoop in a school gym, looking very small.`, 'The kid gulps and looks up. One echoing bounce.'],
  ['I take one shot.', `${KID} jumps and throws a basketball towards the hoop, tongue sticking out.`, 'The ball leaves the hands and flies up. A whoosh.'],
  ['"Huss, huss, huss."', `Close up of ${KID} breathing out hard with round cheeks and wide, horrified eyes.`, 'The kid breathes out hard and freezes. A puff of air.'],
  ['A kid lands on the hoop.', `A confused ${BOW_TIE} sits on top of a basketball hoop, in a puff of white smoke.`, 'The new kid lands on the hoop and it wobbles. A boing.'],
  ['I panic. "Huss, huss, huss! Huss, huss, huss!"', `${KID} panics with hands on cheeks while three puffs of white smoke burst open all around.`, 'Three puffs of smoke burst one after another. Pop, pop, pop.'],
  ["Now there's a full team.", `Five very different kids stand in a proud row in a school gym: a tall girl with red plaits and dungarees, a boy with a black mohican and a raincoat, a girl with curly black hair and blue striped pyjamas, a boy with a brown bowl cut holding a pineapple, and a tiny ${BOW_TIE}.`, 'All five kids puff out their chests. A squeak of shoes.'],
  ['And they all call me Coach.', `Five kids with different hair and clothes salute ${KID}, who wears a whistle that is much too big.`, 'The kids salute together. A tiny whistle peep.'],
  ['So I take them home.', `${KID} walks down the street at the front of a long line of very different kids.`, 'They all walk in step. Many small footsteps.'],
  ['My mom opens the door.', 'A mother with a brown bun and glasses stares from her living room, with a huge crowd of kids in front of her.', 'She blinks once. A door creaks.'],
  ['She closes the door.', 'The same mother with a brown bun and glasses, very close, with a completely calm face.', 'She slowly closes the door. A click.'],
  ['I make one rule. "Nobody say huss, huss, huss!"', `${KID} points one finger up in a living room full of kids.`, 'The kid points. A puff of smoke bursts behind.'],
  ['A kid lands in the soup.', `The boy with a black mohican and a raincoat sits in an enormous bowl of soup in a living room, in a puff of smoke.`, 'Soup splashes everywhere. A plop.'],
  ['He asks for seconds.', 'The boy with a black mohican and a raincoat holds up an empty bowl with a proud smile.', 'He holds the bowl higher. A slurp.'],
  ['So we go to bed.', `${KID} and two kids in pyjamas yawn in a living room.`, 'All three yawn. Long yawns.'],
  ['My bed is up fourteen stairs.', `${KID} looks up at an endless staircase with a scared face.`, 'The kid looks up slowly. A deep echo.'],
  ['"Huss, huss, huss."', `Close up of ${KID} at the top of the stairs, out of breath with round cheeks.`, 'The kid pants. Three puffs of air.'],
  ["Now there's a line for my bed.", 'A very long line of sleepy kids through a living room.', 'The line shuffles forward. Soft snoring.'],
  ['By lunch, the school is out of chairs.', 'A packed school canteen where kids sit on tables, on bins and on top of each other in wobbly towers.', 'A tower of kids sways slowly. Busy chatter.'],
  ['The teacher is still calling names on Thursday.', 'A tired teacher with grey curly hair holds an endless paper list in front of a packed classroom.', 'The list unrolls across the floor. A tired mumble.'],
  ['By dinner, the town is out of pizza.', 'A pizza cook with a tall hat cries over one last olive on an empty counter, with a huge crowd of kids at the window.', 'The olive rolls slowly across the counter. A sad sniff.'],
  ['We all share one olive.', 'Four very different kids stare at one single olive on a table.', 'Everyone leans closer. Total silence.'],
  ['The mayor needs a second minivan.', `Two overstuffed minivans on a street, with ${MAYOR} at the wheel of the first.`, 'Both minivans wobble. Squeaky springs.'],
  ['So he yells, "Nobody breathe!"', `${MAYOR} shouts from the town hall balcony with both arms in the air, above a street full of kids.`, 'The mayor waves his arms. An echo across the street.'],
  ['The whole town holds its breath.', 'A crowded street of people and kids with puffed-out cheeks, all slowly turning red.', 'Everyone trembles, cheeks puffed. Total silence.'],
  ['Ten seconds.', 'The girl with red plaits and the boy with a brown bowl cut hold their breath, cheeks puffed.', 'Their cheeks tremble. A ticking clock.'],
  ['Twenty seconds.', `${MAYOR} holds his breath, very close, with a red face.`, 'His moustache trembles. A ticking clock.'],
  ['The gym teacher turns purple.', 'The huge gym teacher with a red headband holds his breath, completely purple in the face.', 'He wobbles. A quiet squeak.'],
  ["It's actually working.", `${KID} smiles at us in front of a street full of kids with puffed cheeks.`, 'The kid nods slowly. Silence.'],
  ['Then one of the new kids looks up at me.', `The tiny ${BOW_TIE} looks up at ${KID}, with big innocent eyes.`, 'The tiny kid slowly looks up. A single blink.'],
  ['Takes a deep breath...', `Very close view of the tiny ${BOW_TIE} breathing in, chest swelling like a balloon, while ${KID} reaches out in panic behind.`, 'The chest swells bigger and bigger. A long breath in.'],
  ['And goes... "Huss, huss, huss."', 'The whole town seen from above, with hundreds of puffs of white smoke bursting open everywhere at once.', 'Smoke bursts open across the whole town. Hundreds of pops.'],
];

// The same shots for the 3D looks.
const look = (skin, hair, hairColour, top, topColour, legs, extras = [], more = {}) => ({ skin, hair, hairColour, top, topColour, legs, extras, ...more });
const CAST = cleanCast({
  narrator: STAR,
  'first-kid': look('#75462c', 'curly', '#1f1a1c', 'stripes', '#2f8fe0', '#2f8fe0'),
  'bow-tie-kid': look('#ffdcb8', 'fringe', '#f3d264', 'plain', '#f7f7f2', '#54505e', ['bowtie']),
  mayor: look('#eab38c', 'none', '#8d8d99', 'coat', '#7a3fc4', '#3a3050', ['tiny-hat', 'moustache'], { grown: true, wide: true }),
  'gym-teacher': look('#a86b43', 'short', '#2b211d', 'plain', '#2f8fe0', '#e8413c', ['headband', 'whistle'], { grown: true, wide: true }),
  'red-kid': look('#f3c9a2', 'plaits', '#c4381f', 'dungarees', '#2f8fe0', '#2f8fe0'),
  'spiky-kid': look('#a86b43', 'mohican', '#1f1a26', 'plain', '#28b07a', '#54505e'),
  'pineapple-kid': look('#d99a6c', 'bob', '#5b3a24', 'plain', '#e35aa0', '#34406b'),
  mom: look('#f3c9a2', 'bun', '#5b3a24', 'plain', '#f2b632', '#34406b', ['glasses'], { grown: true }),
  teacher: look('#d99a6c', 'curly', '#b9b9c4', 'coat', '#28b07a', '#54505e', ['glasses'], { grown: true }),
  'purple-teacher': look('#8a4fc0', 'short', '#2b211d', 'plain', '#2f8fe0', '#e8413c', ['headband', 'whistle'], { grown: true, wide: true }),
  cook: look('#eab38c', 'short', '#2b211d', 'coat', '#ffffff', '#54505e', ['chef-hat'], { grown: true }),
});

const a = (who, does = 'stand', face = 'calm', more = {}) => ({ who, do: does, face, ...more });
const STAGES = [
  { set: 'street', camera: 'medium', actors: [a('narrator', 'point', 'calm', { spot: 'left' }), a('first-kid', 'pop', 'shocked', { spot: 'right' })] },
  { set: 'street', camera: 'medium', actors: [a('red-kid', 'tiptoe', 'scared'), a('spiky-kid', 'tiptoe', 'scared')], props: ['snail'] },
  { set: 'field', camera: 'medium', props: ['blanket-ball'] },
  { set: 'gym', camera: 'medium', actors: [a('gym-teacher', 'whisper', 'calm', { spot: 'right' }), a('pineapple-kid', 'stand', 'scared', { spot: 'left' })] },
  { set: 'square', camera: 'close', actors: [a('mayor', 'breathe-out', 'shocked')] },
  { set: 'street', camera: 'medium', actors: [a('mayor', 'stand', 'sleepy', { spot: 'van' })], props: ['minivan'] },
  { set: 'hallway', camera: 'medium', actors: [a('narrator', 'wave', 'happy')] },
  { set: 'gym', camera: 'low', actors: [a('narrator', 'stand', 'scared', { hold: 'ball', spot: 'left' })] },
  { set: 'gym', camera: 'wide', actors: [a('narrator', 'throw', 'happy', { hold: 'ball' })] },
  { set: 'gym', camera: 'close', actors: [a('narrator', 'breathe-out', 'shocked')] },
  { set: 'gym', camera: 'medium', actors: [a('bow-tie-kid', 'sit', 'shocked', { spot: 'hoop' })] },
  { set: 'gym', camera: 'medium', actors: [a('narrator', 'panic', 'scared')], props: ['smoke'] },
  { set: 'gym', camera: 'medium', actors: [a('red-kid', 'cheer', 'happy'), a('spiky-kid', 'stand', 'smug'), a('bow-tie-kid', 'wave', 'happy'), a('pineapple-kid', 'stand', 'happy', { hold: 'pineapple' }), a('first-kid', 'cheer', 'happy')] },
  { set: 'gym', camera: 'medium', actors: [a('first-kid', 'salute', 'happy', { spot: 'left' }), a('narrator', 'shrug', 'scared', { spot: 'middle' }), a('red-kid', 'salute', 'happy', { spot: 'right' })] },
  { set: 'street', camera: 'medium', actors: [a('narrator', 'walk', 'scared', { spot: 'left' }), a('first-kid', 'walk', 'happy', { spot: 'middle' }), a('red-kid', 'walk', 'happy', { spot: 'right' })], crowd: { count: 8, do: 'walk', face: 'happy' } },
  { set: 'home', camera: 'medium', actors: [a('mom', 'stand', 'shocked', { spot: 'left' }), a('narrator', 'wave', 'scared', { spot: 'right' })] },
  { set: 'home', camera: 'close', actors: [a('mom', 'stand', 'calm')] },
  { set: 'home', camera: 'medium', actors: [a('narrator', 'point', 'angry')] },
  { set: 'home', camera: 'medium', actors: [a('spiky-kid', 'pop', 'shocked')], props: ['smoke'] },
  { set: 'home', camera: 'close', actors: [a('spiky-kid', 'stand', 'happy')] },
  { set: 'home', camera: 'medium', actors: [a('red-kid', 'stand', 'sleepy', { spot: 'left' }), a('narrator', 'walk', 'sleepy', { spot: 'middle' }), a('first-kid', 'stand', 'sleepy', { spot: 'right' })] },
  { set: 'hallway', camera: 'low', actors: [a('narrator', 'look', 'scared')] },
  { set: 'hallway', camera: 'close', actors: [a('narrator', 'breathe-out', 'shocked')] },
  { set: 'hallway', camera: 'medium', actors: [a('narrator', 'cry', 'sad', { spot: 'left' }), a('bow-tie-kid', 'stand', 'sleepy', { spot: 'right' })], crowd: { count: 10, do: 'stand', face: 'sleepy' } },
  { set: 'canteen', camera: 'medium', crowd: { count: 20, do: 'cheer', face: 'happy' } },
  { set: 'classroom', camera: 'medium', actors: [a('teacher', 'stand', 'sleepy', { hold: 'book' })] },
  { set: 'shop', camera: 'medium', actors: [a('cook', 'cry', 'sad')], crowd: { count: 10, do: 'stand', face: 'sad' }, props: ['olive'] },
  { set: 'canteen', camera: 'medium', actors: [a('red-kid', 'look', 'sad', { spot: 'left' }), a('pineapple-kid', 'look', 'sad', { spot: 'right' })], props: ['olive'] },
  { set: 'street', camera: 'medium', actors: [a('mayor', 'stand', 'angry', { spot: 'van' })], props: ['minivan', 'minivan'] },
  { set: 'square', camera: 'medium', actors: [a('mayor', 'shout', 'angry', { spot: 'balcony' })], crowd: { count: 15, do: 'stand', face: 'scared' } },
  { set: 'street', camera: 'medium', crowd: { count: 20, do: 'hold-breath', face: 'puffed' } },
  { set: 'street', camera: 'medium', actors: [a('red-kid', 'hold-breath', 'puffed', { spot: 'left' }), a('pineapple-kid', 'hold-breath', 'puffed', { spot: 'right' })] },
  { set: 'square', camera: 'close', actors: [a('mayor', 'hold-breath', 'puffed')] },
  { set: 'street', camera: 'close', actors: [a('purple-teacher', 'hold-breath', 'puffed')] },
  { set: 'street', camera: 'medium', actors: [a('narrator', 'stand', 'smug')], crowd: { count: 12, do: 'hold-breath', face: 'puffed' } },
  { set: 'street', camera: 'close', actors: [a('bow-tie-kid', 'look', 'calm')] },
  { set: 'street', camera: 'medium', actors: [a('bow-tie-kid', 'breathe-in', 'calm', { spot: 'left' }), a('narrator', 'panic', 'shocked', { spot: 'right' })] },
  { set: 'town', camera: 'high', props: ['smoke'] },
];

export const hussStory = (movement) => ({
  title: 'The Huss Town',
  cast: CAST,
  people: TOWN,
  scenes: paceStory(sanitizeScenes(SHOTS.map(([narration, visual, motion], i) => ({ title: `Shot ${i + 1}`, narration, visual, motion, stage: STAGES[i] }))), movement),
});
