// The first story, ready to make: Augustin's "huss" idea with its approved script.
import { sanitizeScenes } from './storyboard.js';
import { paceStory } from './stories.js';

const KID = 'the narrator kid with messy orange hair, round green glasses and a mustard hoodie';
const MAYOR = 'the mayor, a wide man with a tiny purple hat, a huge grey moustache and a buttoned purple coat';
const BOW_TIE = 'new kid with a straight blond fringe, a white shirt and a green bow tie';
const TOWN = 'The town has crooked little houses on a hill and a teal water tower.';

const SHOTS = [
  ['In this town, every time you say "huss," a new kid pops out of thin air.', `The main street of a crooked little town. A surprised new girl with curly black hair, dark brown skin and blue striped pyjamas pops into the air out of a puff of white smoke, while ${KID} points at them calmly.`, 'The new kid pops out of the smoke and lands with a bounce. A loud pop.'],
  ['So nobody runs.', 'People tiptoe very slowly down a street, with a snail overtaking them.', 'Everyone takes one slow, careful step. Soft tiptoe sounds.'],
  ['Nobody plays sports.', 'An empty sports field with cobwebs on the goal, and a football wearing a tiny blanket.', 'The cobwebs sway. A lonely gust of wind.'],
  ['The gym teacher just whispers.', 'A huge muscular gym teacher with a red headband whispers behind one hand to a row of kids sitting perfectly still.', 'The teacher leans in and whispers. Quiet mumbling.'],
  ['The mayor said it once in 1998.', `${MAYOR} claps both hands over his own mouth on a small stage, with a puff of white smoke beside him.`, 'The mayor slaps his hands over his mouth. A pop.'],
  ['He now has a very full minivan.', `A small overstuffed minivan with cheerful kids squashed against every window, and ${MAYOR} at the wheel, looking tired.`, 'The minivan wobbles from side to side. Squeaky springs.'],
  ["Then there's me.", `${KID} stands alone in a school hallway holding a basketball, smiling nervously at us.`, 'The kid gives a small, awkward wave. A squeaky shoe.'],
  ['I have basketball tryouts today.', `${KID} looks up at an enormous basketball hoop in a school gym, looking very small.`, 'The kid gulps and looks up. One echoing bounce.'],
  ['I take one shot.', `${KID} jumps and throws a basketball towards the hoop, tongue sticking out.`, 'The ball leaves the hands and flies up. A whoosh.'],
  ['Huss.', `Close up of ${KID} breathing out hard with round cheeks and wide, horrified eyes.`, 'The kid breathes out hard and freezes. A puff of air.'],
  ['A kid lands on the hoop.', `A confused ${BOW_TIE} sits on top of a basketball hoop, in a puff of white smoke.`, 'The new kid lands on the hoop and it wobbles. A boing.'],
  ['I panic. Huss, huss, huss.', `${KID} panics with hands on cheeks while three puffs of white smoke burst open all around.`, 'Three puffs of smoke burst one after another. Pop, pop, pop.'],
  ["Now there's a full team.", `Five very different kids stand in a proud row in a school gym: a tall girl with red plaits and dungarees, a boy with a black mohican and a raincoat, a girl with curly black hair and blue striped pyjamas, a boy with a brown bowl cut holding a pineapple, and a tiny ${BOW_TIE}.`, 'All five kids puff out their chests. A squeak of shoes.'],
  ['And they all call me Coach.', `Five kids with different hair and clothes salute ${KID}, who wears a whistle that is much too big.`, 'The kids salute together. A tiny whistle peep.'],
  ['By lunch, the school is out of chairs.', 'A packed school canteen where kids sit on tables, on bins and on top of each other in wobbly towers.', 'A tower of kids sways slowly. Busy chatter.'],
  ['By dinner, the town is out of pizza.', 'A pizza cook with a tall hat cries over one last olive on an empty counter, with a huge crowd of kids at the window.', 'The olive rolls slowly across the counter. A sad sniff.'],
  ['The mayor yells, "Nobody breathe!"', `${MAYOR} shouts from the town hall balcony with both arms in the air, above a street full of kids.`, 'The mayor waves his arms. An echo across the street.'],
  ['The whole town holds its breath.', 'A crowded street of people and kids with puffed-out cheeks, all slowly turning red.', 'Everyone trembles, cheeks puffed. Total silence.'],
  ['Then one of the new kids looks up at me.', `The tiny ${BOW_TIE} looks up at ${KID}, with big innocent eyes.`, 'The tiny kid slowly looks up. A single blink.'],
  ['Takes a deep breath...', `Very close view of the tiny ${BOW_TIE} breathing in, chest swelling like a balloon, while ${KID} reaches out in panic behind.`, 'The chest swells bigger and bigger. A long breath in.'],
  ['And goes... "Huss."', 'The whole town seen from above, with hundreds of puffs of white smoke bursting open everywhere at once.', 'Smoke bursts open across the whole town. Hundreds of pops.'],
];

export const hussStory = (movement) => ({
  title: 'The Huss Town',
  people: TOWN,
  scenes: paceStory(sanitizeScenes(SHOTS.map(([narration, visual, motion], i) => ({ title: `Shot ${i + 1}`, narration, visual, motion }))), movement),
});
