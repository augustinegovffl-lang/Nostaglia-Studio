// Finished stories that come with the app, for ideas of the start page. They are written in exactly the form in which the writer answers,
// so they go through the same stages and the same checks as every other story. Somebody who asks for a new story gets one from the writer.
import { plain } from './words.js';

const CAP = 'a dark blue delivery cap that is much too large';
export const READY_PLANS = [
  {
    idea: 'A claymation short about a nervous cat on his first day as a delivery driver',
    shape: 'three',
    count: 8,
    story: `Title: Don't Push
Who: Biscuit = a small round orange cat with a cream belly and cream paws, big green eyes and ${CAP}
Also: Mrs. Plum = a tiny old lady with a grey bun, round glasses and a purple cardigan
Task: He has to deliver three glass vases, and he must not push them off anything
First: At the first house he lasts four seconds and pushes the vase off the table
Second: The second vase wears a seat belt in the van, and he still pushes it
Third: For the last one he sits on his own paws
Turn: Mrs. Plum claps, because forty cats live behind her and love it too
Ending: She orders ten vases a day, and the shop hires another cat

1. [dry] A glass shop hired a cat.
2. [strict] Biscuit got three vases and one rule: don't push them.
3. [flat] At the first house, he lasted four seconds.
4. [hopeful, then tired] The second one wore a seat belt. He still pushed it.
5. [determined] So for the last one, he sat on his own paws.
6. [very quiet] Then he pushed it with his nose.
7. [surprised] But Mrs. Plum clapped, because behind her sat forty cats.
8. [very dry] Now she orders ten vases a day, so the shop hired another cat.`,
    board: {
      places: [
        { name: 'the delivery van', looks: 'a quiet street with a small old-fashioned mint green delivery van, beside a glass shop whose window under a striped awning is full of glass vases, in warm morning light from the left' },
        { name: 'the hallway', looks: 'a narrow hallway with green striped wallpaper, a small round wooden table, a wooden chair and bright daylight from an open door on the left' },
        { name: 'the driver\'s cabin', looks: 'the front of a small mint green delivery van, seen through its wide windshield: two brown seats, a thin steering wheel, an open side window on the right and a quiet empty street behind it' },
        { name: 'the living room', looks: 'a cosy living room with a big flowery sofa, a round table with a white lace cloth, a standing lamp and soft light from a window on the right' },
      ],
      others: [{ name: 'the new cat', looks: `a tiny grey kitten with huge blue eyes and ${CAP}` }],
      scenes: [
        {
          line: 1, place: 'the delivery van', who: ['Biscuit'],
          things: [{ what: 'a tall thin glass vase', where: 'in both of Biscuit\'s front paws' }, { what: 'two more glass vases', where: 'loose on the roof of the van' }, { what: 'three brooms', where: 'leaning against the van' }],
          start: 'Biscuit stands in front of the van and hugs one tall thin glass vase with both front paws. His eyes are wide and nervous. Two more glass vases stand loose on the roof of the van behind him.',
          action: 'Biscuit holds the vase tighter and slowly looks down at it.', end: 'Biscuit stares at the vase in his paws with huge eyes.',
          size: 'medium', camera: 'still', why: 'the cat and the glass on the roof behind him belong in one look', feeling: 'very nervous', sound: 'glass that clinks softly',
        },
        {
          line: 2, place: 'the hallway', who: ['Biscuit'],
          things: [{ what: 'a tall thin glass vase', where: 'on the small round table, right in front of Biscuit\'s face' }],
          start: 'Biscuit sits at the small round table with his chin on the wood and stares at the tall thin glass vase that stands in front of him. One of his front paws lies flat on the table.',
          action: 'Biscuit\'s paw creeps slowly across the table towards the vase.', end: 'His paw touches the glass.',
          size: 'close', camera: 'push in', why: 'closer, because he can\'t resist it much longer', feeling: 'tempted', sound: 'a soft paw on wood',
        },
        {
          line: 3, place: 'the hallway', who: ['Biscuit'],
          things: [{ what: 'a tall thin glass vase', where: 'half over the edge of the small round table, against Biscuit\'s paw' }],
          start: 'Biscuit sits upright behind the small round table, which fills the bottom of the picture, and looks straight ahead with a perfectly calm face. One front paw is stretched out to the side against the tall thin empty glass vase. It stands at the very edge of the table, with half of its foot already in the air.',
          action: 'Biscuit pushes the vase over the edge with one paw and keeps looking straight ahead.', end: 'The table is empty, and his paw is still stretched out.',
          size: 'medium', camera: 'still', why: 'the joke is his calm face, so everything stands still', feeling: 'perfectly calm', sound: 'glass that shatters on the floor',
        },
        {
          line: 4, place: 'the driver\'s cabin', who: ['Biscuit'],
          things: [{ what: 'a second glass vase', where: 'on the seat next to Biscuit, with a seat belt across it' }],
          start: 'Seen from the front through the windshield, Biscuit sits at the steering wheel and looks at the road. On the seat next to him stands a second glass vase with a seat belt across it, right beside the open side window.',
          action: 'Biscuit\'s paw pushes the vase out of the open side window.', end: 'The seat next to him is empty, and the seat belt swings.',
          size: 'wide', camera: 'still', why: 'the whole van, so that everybody sees the empty street and the vase that wears a seat belt', feeling: 'innocent', sound: 'a small engine, and glass that breaks far away',
        },
        {
          line: 5, place: 'the living room', who: ['Biscuit'],
          things: [{ what: 'the last glass vase', where: 'in the middle of the round table with the white lace cloth' }],
          start: 'Biscuit sits at the round table with the white lace cloth. Both of his front paws are tucked away under his belly, and he looks at the last glass vase in the middle of the table with sweat on his forehead.',
          action: 'Biscuit presses his mouth together and rocks a little on his paws.', end: 'His nose comes closer to the vase.',
          size: 'medium', camera: 'still', why: 'the paws under his belly have to be seen', feeling: 'very determined', sound: 'a clock that ticks',
        },
        {
          line: 6, place: 'the living room', who: ['Biscuit'],
          things: [{ what: 'the last glass vase', where: 'at the edge of the round table, against Biscuit\'s nose' }],
          start: 'Biscuit leans far over the round table with his front paws still under his belly. His pink nose touches the last glass vase, which stands at the edge of the lace cloth.',
          action: 'Biscuit slowly pushes the vase over the edge with his nose.', end: 'His nose rests on the empty edge of the table.',
          size: 'close', camera: 'push in', why: 'closer, because it all depends on this nose', feeling: 'ashamed', sound: 'glass that slides over cloth, and then shatters',
        },
        {
          line: 7, place: 'the living room', who: ['Mrs. Plum'],
          things: [{ what: 'broken glass', where: 'on the carpet in front of Mrs. Plum' }, { what: 'forty cats of every colour', where: 'on the sofa, the shelves, the lamp and the curtain rail behind Mrs. Plum' }],
          start: 'Mrs. Plum stands in her living room with a wide smile and her hands apart. Forty cats of every colour sit close together on the sofa, the shelves and the curtain rail behind her, and all of them look at the broken glass on the carpet.',
          action: 'Mrs. Plum claps her hands.', end: 'Mrs. Plum beams, and all the cats lean forward.',
          size: 'wide', camera: 'still', why: 'all the cats have to fit into the picture', feeling: 'delighted', sound: 'one pair of hands that claps',
        },
        {
          line: 8, place: 'the delivery van', who: ['Biscuit', 'the new cat'],
          things: [{ what: 'a new glass vase', where: 'in both front paws of the new cat' }, { what: 'a whole pile of glass vases', where: 'loose on the roof of the van' }, { what: 'ten brooms', where: 'leaning against the van' }],
          start: 'The new cat stands in front of the van and hugs a new glass vase with both front paws. Biscuit sits next to the new cat and looks very proud. A whole pile of glass vases stands loose on the roof of the van behind them.',
          action: 'The new cat slowly looks down at the vase.', end: 'The new cat stares at the vase with huge eyes.',
          size: 'medium', camera: 'still', why: 'it is the first picture once more, with somebody new in it', feeling: 'proud', sound: 'glass that clinks softly',
        },
      ],
    },
  },
];

// Stories for other places than the start page, such as the first experiment of the AI Lab.
const MORE = [];
export const bringPlan = (plan) => { MORE.push(plan); return plan; };

// The finished story for an idea, when it has as many scenes as the video needs.
export const readyPlan = (idea, count) => [...READY_PLANS, ...MORE].find((p) => plain(p.idea) === plain(idea) && p.count === count) ?? null;
// Answers in the place of the writer: first the story, and then its storyboard.
export function readyWriter({ story, board }) {
  const answers = [story, JSON.stringify(board)];
  return async (prompt, read, look) => {
    const made = read(answers.shift());
    return { story: made, found: await look(made) };
  };
}
