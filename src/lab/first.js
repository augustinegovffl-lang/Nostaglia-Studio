// The first experiment of the AI Lab. It comes finished with the app: one small story with its scenes, and three ways to begin it. So the first
// try is about the experiment, and not about whether the free writer has a good day. The story goes through the same stages and the same checks
// as every other one, see production/ready.js.
import { bringPlan } from '../production/ready.js';
import { plain } from '../production/words.js';

const COAT = 'a long blue coat that hangs open over his chest of straw';
const PLAN = bringPlan({
  idea: 'A scarecrow is so lonely that he starts to pay the crows to stay.',
  shape: 'plan',
  count: 8,
  story: `Title: Six Buttons
Who: Barley = a tall thin scarecrow on a wooden pole, with a round sack face, big gentle eyes, a stitched smile, a wide straw hat, brown mittens and ${COAT}
Also: Pip = a small round black crow with a yellow beak and one white feather on top of his head
Want: that the crows stay with him, because he is so lonely
Obstacle: every visit costs him one button of his coat, and he only has six
Worse: with the last button the crows are gone, and in the snow his coat will not close
Turn: in the night Pip comes back unpaid, and sits down where the last button used to be
Ending: by morning the crows sit in a row down his coat and keep it closed like buttons
Feeling: warm, close to tears

1. [dry, a little sad] A lonely scarecrow paid the crows to stay.
2. [businesslike] One visit cost Barley one button.
3. [very dry] By Sunday, there was a queue.
4. [soft] The last button went to Pip, who came every day.
5. [flat] When it was gone, so were the crows.
6. [cold, quiet] Then came the snow, and his coat would not close.
7. [very quiet] That night, Pip sat down where the last button used to be.
8. [warm, smiling] By morning, his coat was buttoned all the way up.`,
  board: {
    places: [
      { name: 'the straw field', looks: 'a wide golden field of cut straw on a low hill, with an old wooden fence right behind it, two round bales of straw, one tree with orange leaves and warm autumn light from the left' },
      { name: 'the field at night', looks: 'a wide field under deep snow at night, with an old wooden fence right behind it, one bare tree and bright blue moonlight from the right' },
      { name: 'the white field', looks: 'a wide field under fresh deep snow, with an old wooden fence right behind it, one bare tree and soft golden morning light from the left' },
    ],
    others: [],
    scenes: [
      {
        line: 1, place: 'the straw field', who: ['Barley', 'Pip'],
        things: [{ what: 'a large red button', where: 'in Barley\'s right mitten, close to Pip\'s beak' }],
        start: 'Pip sits on Barley\'s bent left arm, right in front of his face. Barley holds a large red button out to him in his right mitten and smiles hopefully. The other red buttons are down the edge of his open blue coat. Pip tilts his head and looks at the button.',
        action: 'Pip stretches his neck and takes the button into his beak.', end: 'Pip sits upright with the red button in his beak, and Barley smiles at him.',
        size: 'medium', camera: 'still', why: 'everybody has to see at once that a scarecrow pays a crow', feeling: 'hopeful', sound: 'a crow that caws once, and wind in dry straw',
      },
      {
        line: 2, place: 'the straw field', who: ['Barley'],
        things: [{ what: 'a row of large red buttons', where: 'down the edge of Barley\'s open blue coat' }],
        start: 'Barley has taken hold of the top one of the large red buttons on his open blue coat, right under his chin, and pulls at it with one mitten. Its thread is stretched tight. He looks down at it with one eye closed.',
        action: 'Barley pulls until the thread snaps and the button is in his mitten.', end: 'A loose thread hangs from his collar, and he looks at the button proudly.',
        size: 'close', camera: 'still', why: 'the button and his face belong in one look', feeling: 'brave', sound: 'a thread that snaps',
      },
      {
        line: 3, place: 'the straw field', who: ['Barley'],
        things: [{ what: 'a long queue of black crows', where: 'all along the wooden fence' }],
        start: 'A long queue of black crows sits on the old wooden fence behind Barley, side by side from one edge of the picture to the other, and all of them look at him. Barley stands in front of them with a red button in his mitten and looks back over his shoulder with huge eyes.',
        action: 'All the birds shuffle one step to the side, closer to Barley.', end: 'The first bird leans forward and opens its beak.',
        size: 'wide', camera: 'still', why: 'the joke is the length of the queue, so all of it has to be seen', feeling: 'overwhelmed', sound: 'many crows that caw',
      },
      {
        line: 4, place: 'the straw field', who: ['Barley', 'Pip'],
        things: [{ what: 'one last red button', where: 'in the middle of Barley\'s open mitten' }, { what: 'loose threads', where: 'down the edge of his open blue coat' }],
        start: 'Barley looks down at one last red button that lies in the middle of his open mitten. Pip sits on his other arm and looks up at his face. Loose threads hang down the edge of Barley\'s open blue coat.',
        action: 'Barley\'s mitten closes around the button for a moment and then opens for Pip.', end: 'The button lies free on his mitten, and his smile is very small.',
        size: 'medium', camera: 'push in', why: 'closer, because he gives away the last thing he has', feeling: 'sad and brave', sound: 'wind in dry straw',
      },
      {
        line: 5, place: 'the straw field', who: ['Barley'],
        things: [{ what: 'a few black birds', where: 'far away in the sky above the hill, small as dots' }],
        start: 'Barley stands small in the middle of the wide field in front of the empty fence, with both mittens open and empty. A few black birds fly far away in the sky above the hill, small as dots. He looks after them.',
        action: 'The birds disappear behind the hill, and Barley\'s arms sink slowly.', end: 'The sky is empty, and his head hangs down.',
        size: 'wide', camera: 'still', why: 'the empty field around him says it all', feeling: 'left behind', sound: 'crows that caw far away',
      },
      {
        line: 6, place: 'the field at night', who: ['Barley'],
        things: [{ what: 'thick snow', where: 'on Barley\'s hat and on both of his shoulders' }],
        start: 'Barley stands in the falling snow and holds his open blue coat together with both mittens. Thick snow lies on his hat and on his shoulders. His mouth is pressed together.',
        action: 'The wind blows the coat wide open, and Barley shivers.', end: 'The coat hangs open, and snow lands on the straw of his chest.',
        size: 'medium', camera: 'still', why: 'the coat that will not close has to be seen', feeling: 'freezing', sound: 'cold wind',
      },
      {
        line: 7, place: 'the field at night', who: ['Barley', 'Pip'],
        things: [{ what: 'the two edges of the blue coat', where: 'under Pip\'s feet, close together' }],
        start: 'Pip sits in the middle of Barley\'s chest and holds on to both edges of the open blue coat with his feet. Snow falls around them. Barley looks down at him with wide eyes.',
        action: 'Pip pulls the two edges of the coat together and fluffs up his feathers.', end: 'The coat is closed at that one spot, and Pip sits there like a round black button.',
        size: 'close', camera: 'push in', why: 'closer, because this is the moment when somebody stays', feeling: 'surprised', sound: 'small wings that flutter',
      },
      {
        line: 8, place: 'the white field', who: ['Barley', 'Pip'],
        things: [{ what: 'a row of round black birds', where: 'one below the other down the front of the closed blue coat, like buttons' }],
        start: 'Barley stands in the snow in his closed blue coat. A row of round black birds sits down the front of it, one below the other like buttons, and Pip sits at the very top, right under Barley\'s chin. Barley\'s eyes are closed, and he smiles.',
        action: 'Barley opens his eyes, looks down at the birds and lays both mittens around them.', end: 'All of them sit snug against his coat, and his smile is wide.',
        size: 'medium', camera: 'still', why: 'the whole row has to be seen, from his chin down', feeling: 'safe and warm', sound: 'small birds that coo softly',
      },
    ],
  },
});
const OPENINGS = ['He was hired to scare the crows. He paid them to stay.', 'Nobody visits a scarecrow for free.'];

export const FIRST = {
  title: 'The first experiment is ready',
  about: 'A lonely scarecrow and the crows that he pays to stay. One story with three different first lines, about 8 seconds each. The pictures and clips are made once and are the same in all three, so you only judge the beginning.',
  mode: 'cartoon', variable: 'hook', many: 1 + OPENINGS.length, idea: PLAN.idea, look: 'film3d',
  // For the guess how long it takes: two characters, a place and three scenes, and what is filmed of them.
  needs: { pictures: 6, seconds: 10 },
  // What the voice of a plan is asked to say, in letters: three scenes, and the first of them twice more. Each letter is one credit.
  letters: PLAN.story.split('\n\n')[1].split('\n').slice(0, 3).join('').length + OPENINGS.join('').length + 2 * '[dry, a little sad] '.length,
};
// What this story is called, or null for every other one.
export const storyName = (idea) => (plain(idea ?? '') === plain(PLAN.idea) ? /^Title: (.+)$/m.exec(PLAN.story)[1] : null);
// The other ways to begin this story, or null for every other one. first: the line that it begins with now.
const ALL = [/^1\. \[[^\]]*\] (.+)$/m.exec(PLAN.story)[1], ...OPENINGS];
export const openingsFor = ({ idea, first = ALL[0] }) => (plain(idea ?? '') === plain(PLAN.idea) && ALL.includes(first) ? ALL.filter((text) => text !== first) : null);
