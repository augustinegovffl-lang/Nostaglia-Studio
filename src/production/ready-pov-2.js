// More finished stories for First-Person POV, see ready.js.
const BALL = 'an old black and white soccer ball';
const NOTEBOOK = 'a small worn red notebook';

export default [
  {
    idea: 'I remember how my big brother stood in goal for me every summer evening in 1993, because he said he liked it',
    shape: 'always',
    count: 6,
    story: `Title: The Goalie
Who: my brother = a boy of twelve with short red hair, freckles, a green T-shirt, blue shorts and big brown goalie gloves
Always: Every summer evening we played soccer against our garage door, and my brother was the goalie
Rule: He said that he liked it back there, so I was always the one who got to shoot
Day: One evening the ball hit him right in the nose, and he stayed in the goal
Unseen: He hated it, and he never told me
Ending: At his wedding he rolled our old ball to me and told me why he did it
Feeling: warm and funny, and then it catches you

1. [warm] Every evening, my brother Danny was the goalie, and I got to shoot.
2. [imitating him, casual] "I like it back here," he always said.
3. [wincing, amused] Even when the ball hit him right in the nose.
4. [proud] So that summer, I scored a hundred goals.
5. [older, soft] At his wedding, I asked him why he liked it so much.
6. [quiet, with a smile] "I hated it," he said. "But you were scared of the ball."`,
    board: {
      sleeve: 'bare',
      year: 1993,
      places: [
        { name: 'our driveway', looks: 'a concrete driveway in front of a wide white garage door with grey ball marks on it, with a green hedge on the left and golden evening sun from the right' },
        { name: 'the wedding', looks: 'a garden at night with a long table with a white tablecloth, white flowers and candles on it, and strings of warm light bulbs in the trees above it' },
      ],
      others: [{ name: 'my grown-up brother', looks: 'a tall man of thirty-five with short red hair, freckles, a short red beard, a black suit and a white flower on his jacket' }],
      scenes: [
        {
          line: 1, place: 'our driveway', who: ['my brother'],
          things: [{ what: BALL, where: 'on the concrete, right in front of me' }],
          start: `My brother stands in front of the wide white garage door with his knees bent and both big brown goalie gloves up. ${BALL[0].toUpperCase()}${BALL.slice(1)} lies on the concrete right in front of me.`,
          action: 'My brother claps his big brown gloves together.', end: 'My brother bends his knees and waits for the ball.',
          size: 'medium', camera: 'push in', why: 'closer, because I am about to shoot', feeling: 'ready', sound: 'gloves that clap',
        },
        {
          line: 2, place: 'our driveway', who: ['my brother'],
          things: [],
          start: 'My brother leans on the wide white garage door with crossed arms and grins at me. His red hair sticks to his forehead, and one of his cheeks is dusty.',
          action: 'My brother shrugs his shoulders.', end: 'My brother grins and looks away to the side.',
          size: 'close', camera: 'still', why: 'the lie is in his face, and I did not see it', feeling: 'casual', sound: 'crickets in the hedge',
        },
        {
          line: 3, place: 'our driveway', who: ['my brother'],
          things: [{ what: BALL, where: 'on the concrete beside my brother' }],
          start: `My brother sits on the concrete in front of the garage door and holds one big brown glove over his nose. ${BALL[0].toUpperCase()}${BALL.slice(1)} rolls away beside him, and he holds his other glove up with the thumb in the air.`,
          action: 'My brother nods with watering eyes.', end: 'My brother still holds his thumb up.',
          size: 'medium', camera: 'still', why: 'the nose and the thumb belong in one look', feeling: 'brave', sound: 'a ball that thuds',
        },
        {
          line: 4, place: 'our driveway', who: ['my brother'],
          things: [{ what: BALL, where: 'at the bottom of the garage door, behind my brother' }],
          start: `My two small hands are up in the golden evening air in front of me. Behind them my brother lies flat on the concrete, and ${BALL} lies at the bottom of the garage door behind him.`,
          action: 'My two small hands shake in the air.', end: 'My hands are still up, and my brother lies on the concrete and laughs.',
          size: 'wide', camera: 'still', why: 'from where I stood, I had just won the World Cup', feeling: 'happy', sound: 'a child that laughs',
        },
        {
          line: 5, place: 'the wedding', who: ['my grown-up brother'], today: true, sleeve: 'the white cuff of a shirt under a dark suit jacket',
          things: [{ what: BALL, where: 'on the white tablecloth, right in front of my grown-up brother' }],
          start: `My grown-up brother sits at the long wedding table under the warm light bulbs. ${BALL[0].toUpperCase()}${BALL.slice(1)} lies on the white tablecloth in front of him, and he looks down at it and smiles.`,
          action: 'My grown-up brother lays one hand on the old ball.', end: 'My grown-up brother looks up at me.',
          size: 'medium', camera: 'push in', why: 'closer, because I ask him something', feeling: 'thoughtful', sound: 'many quiet voices',
        },
        {
          line: 6, place: 'the wedding', who: ['my grown-up brother'], today: true, sleeve: 'the white cuff of a shirt under a dark suit jacket',
          things: [{ what: BALL, where: 'under both hands of my grown-up brother, on the white tablecloth' }],
          start: `My grown-up brother looks right at me with wet eyes and a small grin. Both of his hands lie on ${BALL} on the white tablecloth between us.`,
          action: 'My grown-up brother rolls the old ball over the table to me.', end: 'The ball stops against my hand.',
          size: 'close', camera: 'still', why: 'he says it, and nothing may distract from him', feeling: 'touched', sound: 'glasses that clink softly',
        },
      ],
    },
  },
  {
    idea: 'I remember how my mom marked my height on the kitchen door every birthday, until the year she needed a chair',
    shape: 'always',
    count: 6,
    story: `Title: No Tiptoes
Who: Mom = a small slim woman of thirty-five with short brown curls, brown eyes and a green sweater
Always: Every birthday, Mom marked my height on the kitchen door with a yellow pencil
Rule: No tiptoes, and she always saw it
Day: When I turned sixteen, she had to stand on a chair for it
Unseen: Nobody knew that it was the last line on that door
Ending: She sold the house, and the door leans in her new living room and leads nowhere
Feeling: warm and light, and then it catches you

1. [warm] Every birthday, my mom marked my height on the kitchen door.
2. [imitating her, strict] There was only one rule: no tiptoes. She always saw it.
3. [smiling] Until I turned sixteen, and she needed a chair.
4. [quieter] Then I moved out, and the pencil stayed in its drawer.
5. [older] Last spring, she sold the house, and left everything behind.
6. [very soft] Except the door. It's in her new living room, and leads nowhere.`,
    board: {
      year: 1996,
      places: [
        { name: 'our kitchen', looks: 'a small kitchen with yellow cupboards and a white wooden door with a brass handle, in warm afternoon light from a window on the left' },
        { name: 'the empty kitchen', looks: 'a small kitchen with yellow cupboards and brown moving boxes on the floor, an open doorway with two bare brass hinges on its white frame, and pale morning light from a window on the left' },
        { name: 'her new living room', looks: 'a small bright living room of an apartment with a grey sofa, a big green plant, white walls and warm afternoon light from a window on the left' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'our kitchen', who: [],
          things: [{ what: 'a row of short pencil lines, one above the other', where: 'on the white wooden door, right in front of me' }],
          start: 'The white wooden kitchen door is right in front of me. A row of short pencil lines runs up along its edge, one above the other, and my small hand lies flat on the door beside the lowest line.',
          action: 'My small hand slides up to the highest pencil line.', end: 'My small hand rests beside the highest pencil line.',
          size: 'medium', camera: 'tilt up', why: 'up along all the years, one line after the other', feeling: 'proud', sound: 'a pencil on wood',
        },
        {
          line: 2, place: 'our kitchen', who: ['Mom'],
          things: [{ what: 'a short yellow pencil', where: 'in one of Mom\'s hands' }],
          start: 'Mom bends down right in front of me with a short yellow pencil in one hand and looks at my feet. One of her eyebrows is up, and the corners of her mouth are laughing already.',
          action: 'Mom slowly shakes her head.', end: 'Mom looks me in the eyes and laughs.',
          size: 'close', camera: 'still', why: 'she is strict and she laughs, and both are in her face', feeling: 'strict', sound: 'a woman who laughs',
        },
        {
          line: 3, place: 'our kitchen', who: ['Mom'],
          things: [{ what: 'an old wooden kitchen chair', where: 'under Mom\'s feet, in front of the white door' }, { what: 'a short yellow pencil', where: 'in one of Mom\'s hands' }],
          start: 'Mom stands on an old wooden kitchen chair in front of the white door and reaches up with a short yellow pencil. She looks at me over her shoulder and laughs.',
          action: 'Mom draws a short line on the door, high above the others.', end: 'Mom looks at the new line with her head to one side.',
          size: 'wide', camera: 'still', why: 'the chair has to be seen, because it says how tall I am', feeling: 'happy', sound: 'a chair that creaks',
        },
        {
          line: 4, place: 'our kitchen', who: [], sleeve: 'the cuff of a grey knitted sweater',
          things: [{ what: 'a short yellow pencil', where: 'in an open kitchen drawer, among a ball of string and old keys' }],
          start: 'An open kitchen drawer is right in front of me. A short yellow pencil lies in it among a ball of string and old keys, and my grown-up hand rests on the edge of the drawer.',
          action: 'My hand slowly pushes the drawer shut.', end: 'The drawer is closed, and my hand lies on it.',
          size: 'close', camera: 'still', why: 'the one small thing that is left waiting', feeling: 'quiet', sound: 'a drawer that closes',
        },
        {
          line: 5, place: 'the empty kitchen', who: [], today: true,
          things: [{ what: 'brown moving boxes', where: 'on the floor, along the yellow cupboards' }],
          start: 'The small kitchen is full of brown moving boxes. Right in front of me is an open doorway, and two bare brass hinges hang on its white frame in the pale morning light.',
          action: 'Dust slowly floats through the pale morning light.', end: 'The dust sinks down in front of the open doorway.',
          size: 'wide', camera: 'pan right', why: 'over the boxes to the two hinges, where something is missing', feeling: 'melancholy', sound: 'slow footsteps',
        },
        {
          line: 6, place: 'her new living room', who: [], today: true,
          things: [{ what: 'the old white kitchen door with a row of short pencil lines', where: 'against the white wall, between the grey sofa and the big green plant' }],
          start: 'The old white kitchen door leans against the white wall between the grey sofa and the big green plant. A row of short pencil lines runs up along its edge, one above the other, and my grown-up hand lies flat on the door beside the lowest line.',
          action: 'My hand slides up to the highest pencil line.', end: 'My hand rests beside the highest pencil line.',
          size: 'medium', camera: 'still', why: 'the picture stands still, and only my hand goes up along all the years once more', feeling: 'touched', sound: 'a wall clock that ticks',
        },
      ],
    },
  },
  {
    idea: 'I remember the man from the corner store, who wrote down everything that I could not pay for in 1987',
    shape: 'always',
    count: 6,
    story: `Title: The Red Notebook
Who: Mr. Russo = a round man of fifty with a bald head, a thick black mustache and a green apron
Always: Mr. Russo from the corner store wrote down everything I owed him in a red notebook
Rule: I could pay him when I was big
Day: Thirty years later he closed the store, and he gave me the notebook
Unseen: He had crossed out every line on the day he wrote it
Ending: The red notebook lies open on his empty counter, and there is nothing to pay
Feeling: warm and light, and then very quiet

1. [warm] Mr. Russo from the corner store wrote down everything I owed him.
2. [like a list] A soda for fifty cents. Two comics. Gum, almost every day.
3. [imitating him, kind] "You pay me when you're big," he always said.
4. [older] Thirty years later, he closed the store and gave me the notebook.
5. [determined] So I opened my wallet, because I wanted to pay for everything.
6. [very quiet] But every line was crossed out. "Paid," he'd written. "With a thank-you."`,
    board: {
      year: 1987,
      places: [
        { name: 'the corner store', looks: 'a small crowded corner store with a dark wooden counter, big glass jars full of colourful candy on it, shelves full of cans and boxes behind it and warm afternoon light from a shop window on the left' },
        { name: 'the closed store', looks: 'a small old corner store with a dark wooden counter, bare wooden shelves behind it, brown moving boxes on the floor and pale daylight from a shop window on the left' },
      ],
      others: [{ name: 'old Mr. Russo', looks: 'a round old man of eighty with a bald head, a thick white mustache and a grey cardigan' }],
      scenes: [
        {
          line: 1, place: 'the corner store', who: ['Mr. Russo'],
          things: [{ what: 'a small red notebook', where: 'on the dark wooden counter, under Mr. Russo\'s hand' }],
          start: 'The dark wooden counter is as high as my eyes. Mr. Russo leans on it right above me, holds a short pencil over a small red notebook and looks down at me with a wink.',
          action: 'Mr. Russo writes one line into the small red notebook.', end: 'Mr. Russo looks up from the notebook and smiles.',
          size: 'medium', camera: 'push in', why: 'closer to the little red book that everything is about', feeling: 'friendly', sound: 'a pencil on paper',
        },
        {
          line: 2, place: 'the corner store', who: [],
          things: [{ what: 'a green glass bottle of soda', where: 'on the dark wooden counter' }, { what: 'two colourful comic books', where: 'on the counter beside the bottle' }, { what: 'a small pile of pink gum', where: 'on the counter, under my small hand' }],
          start: 'A green glass bottle of soda, two colourful comic books and a small pile of pink gum lie on the dark wooden counter, right at the height of my eyes. My small hand lies on the pink gum.',
          action: 'My small hand pushes the pink gum over the counter.', end: 'The pink gum lies beside the green bottle.',
          size: 'close', camera: 'still', why: 'three small things that were my whole world', feeling: 'excited', sound: 'a glass bottle that clinks',
        },
        {
          line: 3, place: 'the corner store', who: ['Mr. Russo'],
          things: [{ what: 'a small brown paper bag', where: 'in one of Mr. Russo\'s hands, held down to me' }],
          start: 'Mr. Russo bends far over the dark wooden counter and holds a small brown paper bag down to me. His eyes are friendly, and a short pencil sits behind his ear.',
          action: 'Mr. Russo winks at me.', end: 'Mr. Russo smiles, and the brown paper bag is close to me.',
          size: 'close', camera: 'still', why: 'for a child this is the kindest face in town', feeling: 'kind', sound: 'a paper bag that rustles',
        },
        {
          line: 4, place: 'the closed store', who: ['old Mr. Russo'], today: true,
          things: [{ what: NOTEBOOK, where: 'in both hands of old Mr. Russo, held out to me' }],
          start: `Old Mr. Russo stands behind the dark wooden counter in front of the bare wooden shelves. He holds ${NOTEBOOK} out to me with both hands, and his eyes are friendly.`,
          action: 'Old Mr. Russo lays the red notebook on the counter in front of me.', end: 'The red notebook lies on the counter, and old Mr. Russo nods.',
          size: 'medium', camera: 'push in', why: 'closer, because we know this little red book', feeling: 'calm', sound: 'a small bell above a door',
        },
        {
          line: 5, place: 'the closed store', who: [], today: true,
          things: [{ what: 'an open brown wallet full of money', where: 'in my two hands, over the counter' }, { what: NOTEBOOK, where: 'on the dark wooden counter, right in front of me' }],
          start: `My two hands hold an open brown wallet full of money over the dark wooden counter. ${NOTEBOOK[0].toUpperCase()}${NOTEBOOK.slice(1)} lies on the counter right in front of me.`,
          action: 'My two hands open the wallet wider.', end: 'My two hands stop over the red notebook.',
          size: 'close', camera: 'still', why: 'I am big now, so I want to pay', feeling: 'determined', sound: 'coins that clink',
        },
        {
          line: 6, place: 'the closed store', who: ['old Mr. Russo'], today: true,
          things: [{ what: `${NOTEBOOK}, open, with thick pencil lines through every page`, where: 'on the dark wooden counter, right in front of me' }],
          start: `${NOTEBOOK[0].toUpperCase()}${NOTEBOOK.slice(1)} lies open on the dark wooden counter right in front of me, with thick pencil lines through both pages. Behind the counter stands old Mr. Russo with his arms on the wood and smiles under his white mustache.`,
          action: 'Old Mr. Russo slowly closes the red notebook with one hand.', end: 'His hand rests on the closed red notebook.',
          size: 'medium', camera: 'still', why: 'the pages and the man who wrote them belong in one look', feeling: 'warm', sound: 'a wall clock that ticks',
        },
      ],
    },
  },
];
