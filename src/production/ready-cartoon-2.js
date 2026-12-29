// More finished stories for Cartoon Shorts, see ready.js.
export default [
  {
    idea: 'A claymation short about a little hedgehog who wants to hug his grandmother at the station, and she takes one step back',
    shape: 'plan',
    count: 8,
    story: `Title: One Step Back
Who: Hector = a small round brown hedgehog with a cream coloured face and belly, short dark brown spikes and a yellow scarf
Also: Grandma = a plump old grey hedgehog with long silver spikes, round glasses, a purple coat and a small green hat
Want: Hector wants to hug his grandma, after a whole year
Obstacle: When he opens his arms, she takes one step back
Worse: He thinks it is because of his spikes, so he comes back with a pillow, and she goes even further away
Turn: She never wanted to get away from him, she only needs a running start
Ending: She hugs him so hard that the pillow explodes

1. [warm, excited] Hector the hedgehog hadn't hugged his grandma in a whole year.
2. [happy, then puzzled] He opened his arms. But she took one step back.
3. [small] It's always the spikes, he thought.
4. [determined] So he borrowed the thickest pillow from the sleeping car.
5. [hopeful, then crushed] He tried again. She took three more steps back.
6. [very quiet] "It's okay, Grandma," he said. "We can just wave."
7. [loud, astonished] "Wave?" said Grandma. "I need a running start!"
8. [laughing] And she hugged him so hard that the pillow exploded.`,
    board: {
      places: [
        { name: 'the platform', looks: 'an old train platform under a glass roof in soft morning light from the left, with a green wooden bench, a big round clock on an iron post and a dark green train beside it' },
        { name: 'the sleeping car', looks: 'the inside of an old sleeping car of a train, with two narrow beds with white sheets, dark red walls, a small window with a yellow curtain and warm lamp light' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the platform', who: ['Hector'],
          things: [{ what: 'a red heart-shaped balloon on a string', where: 'above Hector\'s head, with its string in one of his paws' }],
          start: 'Hector stands on the platform on the tips of his toes. He holds the string of a red heart-shaped balloon in one paw, and the balloon floats above his head. His eyes are huge and shining.',
          action: 'Hector rocks up and down on the tips of his toes.', end: 'Hector stands still and looks along the train with a huge smile.',
          size: 'medium', camera: 'push in', why: 'closer, because a whole year of waiting is in his face', feeling: 'excited', sound: 'a train that stops',
        },
        {
          line: 2, place: 'the platform', who: ['Hector', 'Grandma'],
          things: [{ what: 'a red heart-shaped balloon on a string', where: 'above Hector, with its string in one of his paws' }, { what: 'a flowered travel bag', where: 'in one of Grandma\'s paws' }],
          start: 'Hector stands on the left side of the platform with both arms wide open and a huge smile, and the red heart-shaped balloon floats above him. Grandma stands on the right side, three steps away from him, with a flowered travel bag in one paw.',
          action: 'Grandma takes one step back.', end: 'Grandma stands a little further away, and Hector\'s arms are still wide open.',
          size: 'wide', camera: 'still', why: 'the gap between the two is what everybody has to see', feeling: 'overjoyed', sound: 'one step on stone',
        },
        {
          line: 3, place: 'the platform', who: ['Hector'],
          things: [{ what: 'a red heart-shaped balloon', where: 'right behind Hector, against the tip of one of his spikes' }],
          start: 'Hector looks over his shoulder at the short dark brown spikes on his back. The red heart-shaped balloon floats right behind him and touches the tip of one spike. His mouth is small and worried.',
          action: 'The red balloon bursts on the spike.', end: 'A small red scrap of the balloon hangs on the spike, and Hector\'s shoulders sink.',
          size: 'close', camera: 'still', why: 'one spike and one balloon say everything', feeling: 'sad', sound: 'a balloon that pops',
        },
        {
          line: 4, place: 'the sleeping car', who: ['Hector'],
          things: [{ what: 'a thick white pillow, as big as Hector', where: 'in both of Hector\'s arms' }],
          start: 'Hector stands between the two narrow beds of the sleeping car and hugs a thick white pillow, which is as big as he is, with both arms. His eyes look over the top of it.',
          action: 'Hector squeezes the thick pillow and nods.', end: 'Hector holds the pillow in front of his belly like a shield.',
          size: 'medium', camera: 'still', why: 'the pillow has to look bigger than he is', feeling: 'determined', sound: 'an old bed that creaks',
        },
        {
          line: 5, place: 'the platform', who: ['Hector', 'Grandma'],
          things: [{ what: 'a thick white pillow', where: 'in both of Hector\'s arms, in front of his belly' }, { what: 'a flowered travel bag', where: 'in one of Grandma\'s paws' }],
          start: 'Hector stands on the left side of the platform and holds a thick white pillow in front of his belly with both arms. His eyes look over it, full of hope. Grandma stands far away on the right side, beside the green bench, with her flowered travel bag in one paw.',
          action: 'Grandma takes three small steps back.', end: 'Grandma stands at the far right end of the platform.',
          size: 'wide', camera: 'still', why: 'it is the same picture once more, and the gap is twice as wide', feeling: 'hopeful', sound: 'three steps on stone',
        },
        {
          line: 6, place: 'the platform', who: ['Hector'],
          things: [{ what: 'a thick white pillow', where: 'under one of Hector\'s arms' }],
          start: 'Hector stands on the platform with the thick white pillow under one arm. His head hangs down, one tear rolls over his cheek, and he lifts one small paw a little.',
          action: 'Hector waves with one small paw.', end: 'His paw sinks, and he looks at the ground.',
          size: 'close', camera: 'push in', why: 'closer, because he tries so hard not to cry', feeling: 'very sad', sound: 'a soft wind',
        },
        {
          line: 7, place: 'the platform', who: ['Grandma'],
          things: [{ what: 'a flowered travel bag', where: 'on the green bench beside Grandma' }],
          start: 'Grandma stands beside the green bench, bent far forward like a runner at the start of a race, with both fists up and one foot far behind her. Her eyes flash behind her round glasses, and her flowered travel bag stands on the bench.',
          action: 'Grandma scrapes over the ground with her back foot, like a bull.', end: 'Grandma leans even further forward and is about to run.',
          size: 'medium', camera: 'push in', why: 'closer, because nobody has ever seen her like this', feeling: 'very determined', sound: 'a shoe that is scraping over stone',
        },
        {
          line: 8, place: 'the platform', who: ['Hector', 'Grandma'],
          things: [{ what: 'a thick white pillow with a long rip in it', where: 'squeezed flat between Hector and Grandma' }, { what: 'white feathers', where: 'in the air all around them' }],
          start: 'Grandma hugs Hector tightly in the middle of the platform. Both of them have their eyes closed and smile, and the thick white pillow is squeezed flat between them, with a long rip in it. White feathers float in the air all around them.',
          action: 'White feathers burst out of the pillow and sink down around them like snow.', end: 'Both stand in a cloud of white feathers and hold each other.',
          size: 'medium', camera: 'still', why: 'they have waited a whole year, so the camera waits too', feeling: 'happy', sound: 'cloth that rips',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a rooster who moves in with a night nurse and has promised to be quiet at sunrise',
    shape: 'three',
    count: 8,
    story: `Title: No Crowing
Who: Roger = a tall proud white rooster with a big red comb, a long dark green tail and a blue striped pajama jacket
Also: Nina = a small grey koala with round fluffy ears, tired eyes and a light blue nurse's dress with a white apron
Task: He has to be quiet when the sun comes up, or he loses his room
First: He holds his beak shut with both wings, and it comes out anyway
Second: He hides his head in a soup pot, and that makes it louder
Third: He shuts all the curtains, and then he opens the fridge, and its light looks like the sun
Turn: On the evening on which he has to leave, Nina's alarm clock is broken, and the sun is just going down
Ending: He wakes her at sunset every day, and she is never late again

1. [cheerful, then strict] Roger found the perfect room. One rule: no crowing.
2. [soft] Because Nina worked nights, and slept when the sun came up.
3. [strained] The first morning, he held his beak shut. It came out anyway.
4. [hollow, dry] The second morning, he used a soup pot. It got louder.
5. [sneaky, then shocked] The third morning, he closed the curtains. Then he opened the fridge.
6. [very quiet] So that evening, he packed his little suitcase.
7. [suddenly alarmed] But Nina's alarm clock was broken, and her shift was about to start.
8. [bright, proud] Now he crows at sunset. And Nina is never late.`,
    board: {
      places: [
        { name: 'the hallway', looks: 'the narrow hallway of a small apartment, with an open wooden front door on the left, coat hooks on a yellow wall, a striped rug and warm evening light through the door' },
        { name: 'the bedroom', looks: 'a small bedroom with a wooden bed with a thick blue blanket, a small bedside table and a big open window on the right with white curtains, and the orange sun low over the roofs of a town in the window' },
        { name: 'the kitchen', looks: 'a small kitchen with mint green cupboards, a round wooden table, an old cream coloured fridge and a window on the left with a bright pink morning sky over the roofs' },
        { name: 'the dark kitchen', looks: 'a small kitchen at night with mint green cupboards, an old cream coloured fridge and thick closed curtains in front of the window, almost dark, with a little pale blue light' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the hallway', who: ['Roger', 'Nina'],
          things: [{ what: 'a small brown suitcase', where: 'in one of Roger\'s wings' }],
          start: 'Roger stands in the open front door with a small brown suitcase in one wing and a big smile. Nina stands in front of him on the striped rug and holds up one finger with a strict face.',
          action: 'Nina slowly wags her finger.', end: 'Roger lays one wing on his chest, as if he promised it.',
          size: 'medium', camera: 'still', why: 'both have to be seen, because one of them promises something', feeling: 'friendly', sound: 'a door that opens',
        },
        {
          line: 2, place: 'the bedroom', who: ['Nina'],
          things: [{ what: 'a red alarm clock', where: 'on the small bedside table' }],
          start: 'Nina lies on her back in the wooden bed under the thick blue blanket and sleeps with her mouth a little open. A red alarm clock stands on the small bedside table beside her, and behind her the orange sun stands low in the window.',
          action: 'The thick blue blanket slowly rises and sinks.', end: 'Nina sleeps deeply.',
          size: 'medium', camera: 'push in', why: 'slowly closer, so that nobody wakes her', feeling: 'peaceful', sound: 'somebody who snores',
        },
        {
          line: 3, place: 'the kitchen', who: ['Roger'],
          things: [],
          start: 'Roger sits at the round wooden table in the kitchen and presses his beak shut with both wings. His cheeks are blown up like two balloons, his eyes are huge, and the sky in the window behind him is bright pink.',
          action: 'Roger\'s cheeks swell up more and more.', end: 'Roger\'s whole body trembles, and his eyes look at the ceiling.',
          size: 'close', camera: 'push in', why: 'closer, because it is about to burst out of him', feeling: 'strained', sound: 'a rooster that crows',
        },
        {
          line: 4, place: 'the kitchen', who: ['Roger'],
          things: [{ what: 'a big copper soup pot', where: 'upside down over Roger\'s whole head' }],
          start: 'Roger stands in the middle of the kitchen with a big copper soup pot upside down over his whole head. Under the pot his neck and his blue striped pajama jacket can be seen, and his wings are stretched out to both sides.',
          action: 'The copper pot trembles on his head like a bell.', end: 'The pot hangs crooked on his head, and his wings sink.',
          size: 'wide', camera: 'still', why: 'the joke is the pot, so everything else stands still', feeling: 'embarrassed', sound: 'a pot that clangs',
        },
        {
          line: 5, place: 'the dark kitchen', who: ['Roger'],
          things: [{ what: 'the open door of the old cream coloured fridge', where: 'right in front of Roger, with bright yellow light behind it' }],
          start: 'Roger stands in the dark kitchen in front of the open old fridge. Bright yellow light shines out of the fridge onto his face, like a sunrise. His eyes are wide open, and so is his beak.',
          action: 'Roger stretches his neck and opens his beak as wide as he can.', end: 'Roger crows into the open fridge with his eyes closed.',
          size: 'medium', camera: 'still', why: 'the only light in the room comes out of the fridge, and it has to look like the sun', feeling: 'overwhelmed', sound: 'a rooster that crows',
        },
        {
          line: 6, place: 'the hallway', who: ['Roger'],
          things: [{ what: 'a small brown suitcase', where: 'on the striped rug in front of Roger, half closed' }],
          start: 'Roger kneels on the striped rug in the hallway in front of his small brown suitcase, which is half closed. His head hangs down, and his big red comb hangs over one eye.',
          action: 'Roger pushes the lid of the suitcase down with one wing.', end: 'The suitcase is closed, and Roger looks back over his shoulder.',
          size: 'close', camera: 'push in', why: 'closer, because he does not want to go', feeling: 'sad', sound: 'a latch that clicks',
        },
        {
          line: 7, place: 'the bedroom', who: ['Roger', 'Nina'],
          things: [{ what: 'a broken red alarm clock with a loose spring', where: 'on the small bedside table' }],
          start: 'Nina sleeps in the wooden bed under the thick blue blanket. Roger stands beside the bed, right next to his small brown suitcase, and stares at the broken red alarm clock on the bedside table, with huge eyes. The orange sun stands low in the window behind him.',
          action: 'Roger slowly turns his head from the clock to the sun in the window.', end: 'Roger looks at the orange sun and takes a deep breath.',
          size: 'wide', camera: 'still', why: 'the clock, the sleeping nurse and the sun belong in one look', feeling: 'alarmed', sound: 'somebody who snores',
        },
        {
          line: 8, place: 'the bedroom', who: ['Roger', 'Nina'],
          things: [{ what: 'a cup of coffee', where: 'in one of Nina\'s paws' }],
          start: 'Roger stands on the windowsill of the bedroom in front of the low orange sun, with his chest out and his beak wide open. Nina sits upright in the wooden bed beside him with a cup of coffee in one paw and a big smile.',
          action: 'Roger stretches his neck and crows.', end: 'Nina lifts her cup to him, and Roger looks very proud.',
          size: 'medium', camera: 'still', why: 'what lost him the room is now what he is there for, so both are in the picture', feeling: 'proud', sound: 'a rooster that crows',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a beaver who has to guard a wooden bridge all night, and nobody has thought of his dinner',
    shape: 'plan',
    count: 8,
    story: `Title: The Night Guard
Who: Bob = a chubby brown beaver with two big white front teeth, a wide flat tail and a dark blue guard's cap
Want: Bob wants to guard the bridge until the morning, so that no thief crosses it
Obstacle: Nobody has given him anything to eat, and the bridge is made of wood
Worse: First he only licks the railing, and in the end one single plank is left
Turn: A thief who knows the bridge comes running over it in the dark
Ending: Bob gets a medal made of wood, and he eats that as well

1. [dry] Bob the beaver had one job: no thief crosses the wooden bridge.
2. [practical] But nobody had thought about his dinner.
3. [tempted] At ten o'clock, he just licked the railing.
4. [deadpan] At eleven, there was no railing.
5. [guilty, small] By four, the bridge was one last plank.
6. [fast, tense] Then a thief came running, with all the town's gold.
7. [flat] He knew the bridge. He didn't know Bob.
8. [very dry] So Bob got a wooden medal. It was delicious.`,
    board: {
      places: [
        { name: 'the wooden bridge', looks: 'a small old wooden bridge with a carved railing over a dark slow river at night, with green reeds on both banks, a yellow lantern on a post on the left and pale blue moonlight' },
        { name: 'the bare bridge', looks: 'a flat bridge of old wooden boards over a dark slow river at night, with a row of short bitten stumps along each side, green reeds on both banks, a yellow lantern on a post on the left and pale blue moonlight' },
        { name: 'the last plank', looks: 'a dark slow river at night with one single narrow wooden plank across it, two short posts on each bank, heaps of light wood chips in the grass, a yellow lantern on a post on the left and pale blue moonlight' },
        { name: 'the town square', looks: 'a small town square with a round stone fountain, colourful half-timbered houses and warm morning sun from the left' },
      ],
      others: [
        { name: 'the thief', looks: 'a thin grey raccoon with black fur around his eyes, a black and white striped sweater and a small black cap' },
        { name: 'the mayor', looks: 'a tall thin white goat with a long beard, a black top hat and a golden chain' },
      ],
      scenes: [
        {
          line: 1, place: 'the wooden bridge', who: ['Bob'],
          things: [{ what: 'a small silver whistle on a cord', where: 'in one of Bob\'s paws' }],
          start: 'Bob stands in the middle of the wooden bridge like a soldier, with his chest out and a small silver whistle in one paw. The yellow lantern shines on him from the left, and the carved railing runs along behind him.',
          action: 'Bob proudly lifts his chin.', end: 'Bob stands perfectly straight and looks into the night.',
          size: 'medium', camera: 'push in', why: 'closer, because he takes this job very seriously', feeling: 'proud', sound: 'a river at night',
        },
        {
          line: 2, place: 'the wooden bridge', who: ['Bob'],
          things: [{ what: 'an open red lunch box', where: 'in both of Bob\'s paws, upside down' }],
          start: 'Bob sits on the boards of the wooden bridge and holds an open red lunch box upside down with both paws. One single crumb falls out of it, and he looks at the crumb with a sad face.',
          action: 'Bob shakes the red lunch box.', end: 'Bob looks up from the crumb to the wooden railing.',
          size: 'wide', camera: 'still', why: 'the box, the crumb and the railing have to be in one look', feeling: 'hungry', sound: 'crickets at night',
        },
        {
          line: 3, place: 'the wooden bridge', who: ['Bob'],
          things: [{ what: 'the carved wooden railing', where: 'right in front of Bob\'s mouth' }],
          start: 'Bob holds on to the carved wooden railing with both paws, and the tip of his pink tongue touches the wood. His eyes look to the side, as if somebody could see him.',
          action: 'Bob licks slowly along the railing.', end: 'Bob smacks his lips, and his eyes get bigger.',
          size: 'close', camera: 'push in', why: 'closer, because this is where it starts', feeling: 'tempted', sound: 'wood that creaks softly',
        },
        {
          line: 4, place: 'the bare bridge', who: ['Bob'],
          things: [{ what: 'a short piece of carved wood', where: 'in Bob\'s mouth' }, { what: 'light wood chips', where: 'on the boards around Bob' }],
          start: 'Bob sits in the middle of the bare bridge with a round belly and looks straight ahead with a perfectly calm face. A short piece of carved wood sticks out of his mouth, and light wood chips lie on the boards around him.',
          action: 'Bob chews slowly, and the piece of wood gets shorter.', end: 'The piece of wood has disappeared in his mouth, and Bob looks straight ahead.',
          size: 'medium', camera: 'still', why: 'the joke is his calm face, so everything stands still', feeling: 'perfectly calm', sound: 'somebody who chews crunchy wood',
        },
        {
          line: 5, place: 'the last plank', who: ['Bob'],
          things: [{ what: 'one narrow wooden plank', where: 'under Bob, from one bank of the river to the other' }],
          start: 'Bob sits with a huge round belly in the middle of one narrow wooden plank, which lies across the dark river and bends deeply under him. He holds his cap with both paws and looks guilty.',
          action: 'The plank slowly sways up and down under Bob.', end: 'The plank is still, and Bob looks down at the water.',
          size: 'wide', camera: 'still', why: 'the whole river and one plank, so that everybody sees what he has done', feeling: 'guilty', sound: 'wood that creaks loudly',
        },
        {
          line: 6, place: 'the last plank', who: ['the thief'],
          things: [{ what: 'a big brown sack full of golden cups', where: 'over the thief\'s shoulder' }],
          start: 'The thief runs through the high grass on the bank of the dark river with a big brown sack over his shoulder. Golden cups stick out of the sack and shine in the moonlight, and he looks back with a grin.',
          action: 'The thief runs along the river as fast as he can.', end: 'The thief looks ahead again and grins.',
          size: 'medium', camera: 'follow', why: 'the camera runs along with him, so nobody has time to think', feeling: 'sly', sound: 'fast steps on grass',
        },
        {
          line: 7, place: 'the last plank', who: ['the thief', 'Bob'],
          things: [{ what: 'golden cups', where: 'in the air all around the thief' }],
          start: 'The thief hangs in the air right over the dark river, with his arms and legs spread wide and huge eyes. Golden cups fly through the air all around him. Bob sits on the narrow plank on the left with his big belly and looks at him.',
          action: 'The thief falls straight down into the river.', end: 'A big ring of water spreads where the thief was, and Bob looks at it.',
          size: 'wide', camera: 'still', why: 'for one moment he hangs there and understands it', feeling: 'shocked', sound: 'a big splash',
        },
        {
          line: 8, place: 'the town square', who: ['Bob', 'the mayor'],
          things: [{ what: 'a big round wooden medal with a bite taken out of it', where: 'on a red ribbon around Bob\'s neck' }],
          start: 'Bob stands in the sunny town square with his chest out and full cheeks. A big round wooden medal hangs on a red ribbon around his neck, with a bite taken out of it. The mayor stands beside him and stares at the medal with raised eyebrows.',
          action: 'Bob chews slowly and looks straight ahead.', end: 'Bob swallows, and the mayor\'s mouth stands open.',
          size: 'medium', camera: 'still', why: 'his calm face once more, and beside it somebody who has seen it', feeling: 'very satisfied', sound: 'somebody who crunches wood',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a proud mail pigeon who can\'t read and has one very important letter to deliver',
    shape: 'plan',
    count: 8,
    story: `Title: Terrible Handwriting
Who: Paul = a small plump grey pigeon with a shiny green neck, a red mailman's cap and a brown leather bag
Also: Poppy = a tiny brown mouse girl with big ears and a yellow raincoat
Want: Paul wants to deliver one very important letter today
Obstacle: He can't read the name on it, and he is too proud to say so
Worse: He asks everybody in town if it is theirs, and it belongs to nobody
Turn: He tells the truth for the first time, to a little mouse who can read
Ending: The letter is for him, a seat in reading class, because his boss had always known

1. [proud] Paul the mail pigeon has never lost a letter.
2. [like a secret] But nobody knows his secret: he can't read.
3. [a little too casual] "Terrible handwriting," he told the baker. "Is this yours?"
4. [faster] It wasn't for the baker. Or the barber. Or the bear.
5. [very tired] So at midnight, in the rain, he gave up.
6. [barely a whisper] "I can't read," he told a little mouse.
7. [surprised, soft] "It says Paul," she said. "Isn't that you?"
8. [warm, smiling] It was a seat in reading class. His boss had always known.`,
    board: {
      places: [
        { name: 'the rooftop', looks: 'the flat roof of an old post office above a colourful town, with a small red door, two brick chimneys and a clear blue morning sky' },
        { name: 'the bakery', looks: 'a small bakery with a wooden counter full of golden bread, white tiles on the wall and warm yellow light from the oven behind it' },
        { name: 'the green door', looks: 'a big round green front door in an old stone wall, with one stone step in front of it, a small lamp above it and warm evening light from the right' },
        { name: 'the rainy street', looks: 'a narrow old street at night in the rain, with wet shiny cobblestones, dark houses and one street lamp with warm yellow light in the middle' },
        { name: 'the classroom', looks: 'a small classroom with a green blackboard, one small wooden desk, shelves with colourful books and bright daylight from a window on the left' },
      ],
      others: [
        { name: 'the baker', looks: 'a big pink pig with a tall white baker\'s hat and a white apron' },
        { name: 'the bear', looks: 'a huge brown bear in a blue striped bathrobe' },
        { name: 'the boss', looks: 'a small old brown owl with thick round glasses and a red mailman\'s cap' },
      ],
      scenes: [
        {
          line: 1, place: 'the rooftop', who: ['Paul'],
          things: [{ what: 'a white envelope with a big red seal', where: 'in one of Paul\'s wings' }],
          start: 'Paul stands on the flat roof in front of the small red door with his chest out. He holds a white envelope with a big red seal in one wing, and his brown leather bag hangs at his side.',
          action: 'Paul lifts the envelope high above his head.', end: 'Paul holds the envelope up like a golden cup and looks very proud.',
          size: 'medium', camera: 'push in', why: 'closer, because this letter is his whole pride', feeling: 'proud', sound: 'a pigeon that coos',
        },
        {
          line: 2, place: 'the rooftop', who: ['Paul'],
          things: [{ what: 'a white envelope with a big red seal', where: 'in both of Paul\'s wings, right in front of his beak' }],
          start: 'Paul holds a white envelope with a big red seal right in front of his beak with both wings and stares at it with one eye shut. Drops of sweat stand on his forehead.',
          action: 'Paul slowly turns the envelope upside down.', end: 'Paul stares at the envelope with the other eye shut.',
          size: 'close', camera: 'still', why: 'so close that nobody but us can see it', feeling: 'nervous', sound: 'paper that rustles',
        },
        {
          line: 3, place: 'the bakery', who: ['Paul', 'the baker'],
          things: [{ what: 'a white envelope with a big red seal', where: 'in one of Paul\'s wings, held out to the baker' }],
          start: 'Paul stands on the wooden counter among the golden bread, leans on one elbow and holds a white envelope with a big red seal out to the baker. The baker bends down to it with flour on his nose.',
          action: 'The baker slowly shakes his head.', end: 'Paul looks away to the side and whistles.',
          size: 'medium', camera: 'still', why: 'the lie is in his face, and the baker is right beside it', feeling: 'casual', sound: 'a small bell above a door',
        },
        {
          line: 4, place: 'the green door', who: ['Paul', 'the bear'],
          things: [{ what: 'a white envelope with a big red seal', where: 'in one of Paul\'s wings, held up to the bear' }],
          start: 'Paul stands on the stone step in front of the round green door and holds a white envelope with a big red seal up as high as he can. The huge bear fills the whole door in his blue striped bathrobe and bends down to it with one eye shut.',
          action: 'The bear slowly shakes his big head.', end: 'Paul\'s wing with the envelope sinks to his side.',
          size: 'medium', camera: 'still', why: 'the biggest one comes last, and he has to fill the door', feeling: 'hopeful', sound: 'a door that creaks',
        },
        {
          line: 5, place: 'the rainy street', who: ['Paul'],
          things: [{ what: 'a white envelope with a big red seal', where: 'on the wet cobblestones in front of Paul\'s feet' }],
          start: 'Paul sits on the wet cobblestones under the street lamp with both wings around his knees. Rain drips from his red cap, and the white envelope with the big red seal lies in front of his feet.',
          action: 'Paul\'s head slowly sinks onto his knees.', end: 'Paul\'s forehead rests on his knees.',
          size: 'wide', camera: 'push in', why: 'he is very small in this street, and then we go to him', feeling: 'very tired', sound: 'soft rain',
        },
        {
          line: 6, place: 'the rainy street', who: ['Paul', 'Poppy'],
          things: [{ what: 'a small red umbrella', where: 'in both of Poppy\'s paws' }, { what: 'a white envelope with a big red seal', where: 'on the wet cobblestones between Paul and Poppy' }],
          start: 'Poppy stands in front of Paul under the street lamp and holds a small red umbrella over him with both paws. Paul looks up at her with wet eyes, and the white envelope with the big red seal lies on the cobblestones between them.',
          action: 'Paul pushes the envelope over the stones to Poppy with one wing.', end: 'The envelope lies in front of Poppy\'s feet, and Paul looks at the ground.',
          size: 'medium', camera: 'still', why: 'he says it for the first time, and somebody small is there', feeling: 'ashamed', sound: 'soft rain on an umbrella',
        },
        {
          line: 7, place: 'the rainy street', who: ['Paul', 'Poppy'],
          things: [{ what: 'a white envelope with a big red seal', where: 'in one of Poppy\'s paws, up in the light of the street lamp' }, { what: 'a small red umbrella', where: 'in Poppy\'s other paw' }],
          start: 'Poppy holds the white envelope with the big red seal up into the light of the street lamp with one paw, and her small red umbrella with the other. She smiles at Paul, who sits in front of her with his beak open.',
          action: 'Paul slowly points at himself with one wing.', end: 'Paul looks at the envelope with huge eyes, and Poppy nods.',
          size: 'close', camera: 'push in', why: 'closer, because everything turns round in this moment', feeling: 'amazed', sound: 'soft rain',
        },
        {
          line: 8, place: 'the classroom', who: ['Paul', 'the boss'],
          things: [{ what: 'a big open picture book', where: 'on the small wooden desk in front of Paul' }],
          start: 'Paul sits at the small wooden desk in the bright classroom with a big open picture book in front of him, and one of his wings lies on a page. The boss stands beside the green blackboard with a piece of chalk and smiles at him.',
          action: 'Paul moves the tip of his wing along the page.', end: 'Paul looks up from the book and beams.',
          size: 'medium', camera: 'still', why: 'he has arrived, so the picture is calm', feeling: 'happy', sound: 'chalk on a blackboard',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a giraffe who rents the cheapest room in town, and it is under the stairs',
    shape: 'plan',
    count: 8,
    story: `Title: Under the Stairs
Who: Gerald = a very tall thin yellow giraffe with brown spots, long eyelashes and a small red bow tie
Also: Mrs. Bloom = a small round old lady with white curls, big round glasses, a pink apron and blue slippers
Want: Gerald wants a room that he can pay for
Obstacle: The cheapest room is under the stairs, and he is a giraffe
Worse: In his sleep his neck gets longer and longer, out the door and up the stairs, until his head lies in front of a stranger's door
Turn: Mrs. Bloom isn't angry, because she always eats alone too
Ending: He keeps the cheapest room in town, and he never eats alone again

1. [cheerful] Gerald rented the cheapest room in town. It was under the stairs.
2. [flat] But Gerald was a giraffe. A tall one.
3. [strained] So the first night, he slept folded up like a lawn chair.
4. [sleepy] The second night, his neck slid out the door and up the stairs.
5. [startled] On the third floor, Mrs. Bloom opened her door. There was a head.
6. [very polite] "Sorry," said the head. "I live downstairs."
7. [warm] She looked at him for a while. Then she got a second bowl.
8. [happy] Still the cheapest room in town, but he never eats alone.`,
    board: {
      places: [
        { name: 'the bottom of the stairs', looks: 'the ground floor of an old apartment house, with a wooden staircase that goes up on the right, one tiny crooked wooden door under it, green walls and a warm lamp on the wall' },
        { name: 'the tiny room', looks: 'a tiny low room under a staircase, with a slanted ceiling of wooden steps, a small mattress with a blue blanket on the floor, a bare light bulb and green walls' },
        { name: 'the third floor', looks: 'a landing on the third floor of an old apartment house, with an open blue door on the left, a round red doormat, the end of a wooden staircase on the right and warm light from the apartment behind the door' },
        { name: 'the kitchen', looks: 'a small cosy kitchen with a round table with a red checkered cloth, an old white stove, flowered curtains, an open door on the left and warm lamp light' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the bottom of the stairs', who: ['Gerald'],
          things: [{ what: 'a small golden key', where: 'in one of Gerald\'s hooves' }, { what: 'a small red suitcase', where: 'on the floor beside Gerald' }],
          start: 'Gerald stands in front of the tiny crooked door under the stairs, which only comes up to his knees. His long neck is bent under the ceiling, and he holds up a small golden key in one hoof with a proud smile. A small red suitcase stands on the floor beside him.',
          action: 'Gerald dangles the small golden key.', end: 'Gerald looks down at the tiny door, and his smile gets smaller.',
          size: 'medium', camera: 'push in', why: 'closer, until everybody has understood how small this door is', feeling: 'proud', sound: 'keys that jingle',
        },
        {
          line: 2, place: 'the tiny room', who: ['Gerald'],
          things: [],
          start: 'Gerald sits squeezed into the tiny low room with his knees beside his ears. His long neck is bent twice under the slanted ceiling, and he looks straight ahead with a perfectly calm face.',
          action: 'Gerald blinks slowly.', end: 'Gerald looks straight ahead, and the light bulb swings above his head.',
          size: 'close', camera: 'still', why: 'the joke is his calm face, so everything stands still', feeling: 'perfectly calm', sound: 'wood that creaks',
        },
        {
          line: 3, place: 'the tiny room', who: ['Gerald'],
          things: [{ what: 'a small blue blanket', where: 'over Gerald\'s belly' }],
          start: 'Gerald lies on the small mattress, folded up like a chair, with his long legs against the slanted ceiling and his neck wound around them. A small blue blanket lies over his belly, and one of his eyes is open.',
          action: 'One of Gerald\'s long legs slowly slides down the wall.', end: 'His leg lies on the floor, and Gerald closes his eyes.',
          size: 'wide', camera: 'still', why: 'all of him and the whole room, because the two don\'t fit', feeling: 'uncomfortable', sound: 'an old bed that creaks',
        },
        {
          line: 4, place: 'the bottom of the stairs', who: ['Gerald'],
          things: [{ what: 'Gerald\'s very long yellow neck with brown spots', where: 'out of the tiny open door and up over the wooden steps' }],
          start: 'It is night. The tiny crooked door under the stairs stands open, and Gerald\'s very long yellow neck with brown spots comes out of it and winds up over the wooden steps. His sleeping head lies on one of the steps, with a peaceful smile.',
          action: 'Gerald\'s head slides one step further up the stairs.', end: 'His head lies on the next step, and he sleeps on.',
          size: 'wide', camera: 'pan right', why: 'along the neck, from the door to the head, because it does not end', feeling: 'peaceful', sound: 'somebody who snores',
        },
        {
          line: 5, place: 'the third floor', who: ['Mrs. Bloom', 'Gerald'],
          things: [{ what: 'Gerald\'s big sleeping head on its long yellow neck', where: 'on the round red doormat, right in front of Mrs. Bloom\'s blue slippers' }, { what: 'a wooden spoon', where: 'in one of Mrs. Bloom\'s hands' }],
          start: 'Mrs. Bloom stands in her open blue door with a wooden spoon in one hand and both eyebrows up. On the round red doormat, right in front of her blue slippers, lies Gerald\'s big sleeping head. His long yellow neck with brown spots comes up the stairs behind it.',
          action: 'Gerald opens his eyes.', end: 'Gerald looks up at Mrs. Bloom, and she looks down at him.',
          size: 'medium', camera: 'still', why: 'two who have never met, and only a doormat between them', feeling: 'startled', sound: 'a door that opens',
        },
        {
          line: 6, place: 'the third floor', who: ['Gerald'],
          things: [{ what: 'a round red doormat', where: 'under Gerald\'s chin' }],
          start: 'Gerald\'s head lies with its chin on the round red doormat and looks up with big ashamed eyes. His ears hang down, and his cheeks are pink.',
          action: 'Gerald smiles shyly, and his ears come up.', end: 'Gerald looks up with a small crooked smile.',
          size: 'close', camera: 'push in', why: 'closer, because nobody has ever said sorry like this', feeling: 'ashamed', sound: 'a clock that ticks',
        },
        {
          line: 7, place: 'the kitchen', who: ['Mrs. Bloom'],
          things: [{ what: 'a white bowl', where: 'in one of Mrs. Bloom\'s hands' }, { what: 'a big steaming pot of orange soup', where: 'on the old white stove' }, { what: 'another white bowl, full of orange soup', where: 'on the round table' }],
          start: 'Mrs. Bloom stands at the old white stove in front of a big steaming pot and holds a white bowl in one hand. Another white bowl, full of orange soup, stands on the round table with the red checkered cloth behind her.',
          action: 'Mrs. Bloom pours soup into the white bowl with a big ladle.', end: 'The second bowl is full, and Mrs. Bloom smiles.',
          size: 'medium', camera: 'still', why: 'the second bowl is her answer, so it has to be seen', feeling: 'friendly', sound: 'somebody who pours soup',
        },
        {
          line: 8, place: 'the kitchen', who: ['Gerald', 'Mrs. Bloom'],
          things: [{ what: 'two white bowls of orange soup', where: 'on the round table, one in front of Mrs. Bloom and one in front of Gerald' }],
          start: 'Mrs. Bloom sits at the round table with the red checkered cloth and laughs. Gerald\'s head on its long yellow neck comes in through the open door on the left and hangs over the table beside her. Two white bowls of orange soup stand in front of them.',
          action: 'Gerald slurps from his bowl.', end: 'Gerald lifts his head with soup on his nose, and Mrs. Bloom laughs.',
          size: 'wide', camera: 'still', why: 'his neck comes in from outside, and still everybody has room', feeling: 'happy', sound: 'somebody who slurps soup',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a skunk with the hiccups who gets stuck in an elevator with a perfume seller',
    shape: 'plan',
    count: 8,
    story: `Title: Between Floors
Who: Stanley = a small chubby black skunk with a wide white stripe from his nose to the tip of his bushy tail, and a green bow tie
Also: Coco = a tall elegant white poodle with a violet dress and a big violet hat with yellow flowers on it
Want: Stanley only wants to get to the fifth floor without a hiccup
Obstacle: The elevator gets stuck, and a perfume seller is in it
Worse: Every hiccup smells worse, and she sprays every perfume that she has against it
Turn: When the door opens, everybody wants to buy the smell that came out of it
Ending: They make it together now, and every bottle needs one hiccup

1. [dry] Stanley the skunk had the hiccups. That's bad for everybody.
2. [flat] Then his elevator got stuck, with a perfume seller in it.
3. [short, then very dry] Hic. The flowers on her hat gave up.
4. [desperate] So he held his breath. He stood on his head. Hic.
5. [frantic] She sprayed roses. She sprayed lemons. She sprayed everything she had.
6. [slow, tense] After two hours, the elevator door finally opened.
7. [amazed] But the lady outside sniffed and said, "I'll take ten bottles."
8. [very dry] Now they make it together. Every bottle needs one hiccup.`,
    board: {
      places: [
        { name: 'the elevator', looks: 'the inside of a small old elevator with dark red walls, a golden folding gate, a round mirror on the back wall and one warm lamp in the ceiling' },
        { name: 'the lobby', looks: 'the lobby of an elegant old hotel, with a white marble floor, a golden elevator door in a dark red wall, a big palm in a pot and warm light' },
        { name: 'the perfume shop', looks: 'an elegant little perfume shop with shelves full of small glass bottles, a white marble counter and soft pink light from a window on the left' },
      ],
      others: [{ name: 'the lady', looks: 'a round elegant grey cat with a pearl necklace and a green coat' }],
      scenes: [
        {
          line: 1, place: 'the elevator', who: ['Stanley'],
          things: [{ what: 'a small green cloud', where: 'behind Stanley\'s bushy tail' }],
          start: 'Stanley stands in the small elevator and holds his mouth shut with both paws. His eyes are huge, his bushy tail stands straight up, and a small green cloud floats behind it.',
          action: 'Stanley\'s whole body jumps with a hiccup.', end: 'Stanley looks over his shoulder at the small green cloud.',
          size: 'medium', camera: 'push in', why: 'closer, because the next one is already on its way', feeling: 'worried', sound: 'a small pop',
        },
        {
          line: 2, place: 'the elevator', who: ['Stanley', 'Coco'],
          things: [{ what: 'an open black case full of small glass bottles', where: 'on the floor in front of Coco' }],
          start: 'Stanley stands on the left side of the small elevator with his back against the dark red wall. Coco stands on the right side, very close to him, with her nose up in the air and an open black case full of small glass bottles on the floor in front of her.',
          action: 'The whole elevator shakes once and stops.', end: 'Stanley and Coco look up at the lamp in the ceiling.',
          size: 'wide', camera: 'still', why: 'both of them and four walls, so that everybody sees that nobody can get away', feeling: 'frightened', sound: 'metal that clangs',
        },
        {
          line: 3, place: 'the elevator', who: ['Coco'],
          things: [{ what: 'a small green cloud', where: 'in the air around Coco\'s big violet hat' }],
          start: 'Coco stands in the elevator and holds her nose with one paw. A small green cloud floats around her big violet hat, and the yellow flowers on the hat begin to hang down.',
          action: 'The yellow flowers on her hat sink down, one after the other.', end: 'All the flowers hang over the edge of the hat, right in front of Coco\'s eyes.',
          size: 'close', camera: 'still', why: 'the flowers say it for her', feeling: 'disgusted', sound: 'a small pop',
        },
        {
          line: 4, place: 'the elevator', who: ['Stanley', 'Coco'],
          things: [{ what: 'a small green cloud', where: 'in the air above Stanley' }],
          start: 'Stanley stands in the middle of the elevator with big blown up cheeks and presses both paws on his mouth. Coco stands behind him, close to the dark red wall, and stares at him.',
          action: 'Stanley\'s whole body jumps with a hiccup.', end: 'Stanley looks up, and a small green cloud rises above him.',
          size: 'medium', camera: 'still', why: 'he tries everything, and she can only watch', feeling: 'desperate', sound: 'a small pop',
        },
        {
          line: 5, place: 'the elevator', who: ['Coco', 'Stanley'],
          things: [{ what: 'two perfume bottles', where: 'one in each of Coco\'s paws' }, { what: 'pink and yellow perfume clouds', where: 'in the air all around Coco and Stanley' }],
          start: 'Coco stands in the middle of the elevator with a perfume bottle in each paw and a wild look in her eyes. Pink and yellow perfume clouds fill the air all around her, and Stanley sits on the floor in front of her with his eyes shut.',
          action: 'Coco sprays with both bottles at the same time.', end: 'The pink and yellow clouds mix with the green one.',
          size: 'wide', camera: 'push in', why: 'the clouds have to mix right in front of our eyes', feeling: 'frantic', sound: 'a soft whoosh',
        },
        {
          line: 6, place: 'the lobby', who: ['Stanley', 'Coco'],
          things: [{ what: 'a big golden shimmering cloud', where: 'out of the open elevator door, around Stanley and Coco' }],
          start: 'The golden elevator door in the lobby stands open. Stanley and Coco sit side by side on the floor of the elevator, tired and with their fur in a mess, and a big golden shimmering cloud comes out of the door around them.',
          action: 'The golden cloud slowly rolls out over the marble floor.', end: 'The golden cloud fills the whole lobby.',
          size: 'wide', camera: 'still', why: 'the cloud needs room, because it walks out before they do', feeling: 'exhausted', sound: 'a bell that dings',
        },
        {
          line: 7, place: 'the lobby', who: ['the lady'],
          things: [{ what: 'a thin golden cloud', where: 'around the lady\'s nose' }, { what: 'an open purse', where: 'in one of the lady\'s paws' }],
          start: 'The lady stands in the lobby with her eyes closed and her nose up in a thin golden cloud, and smiles as if she dreamed. She holds an open purse in one paw.',
          action: 'The lady breathes in deeply through her nose.', end: 'The lady opens her eyes and reaches into her purse.',
          size: 'close', camera: 'push in', why: 'closer, because her nose decides how this ends', feeling: 'enchanted', sound: 'somebody who breathes in',
        },
        {
          line: 8, place: 'the perfume shop', who: ['Stanley', 'Coco'],
          things: [{ what: 'a small open glass bottle', where: 'in both of Coco\'s paws, behind Stanley\'s bushy tail' }, { what: 'a long row of small green glass bottles', where: 'on the white marble counter' }],
          start: 'Stanley stands on the white marble counter of the perfume shop with his chest out and his bushy tail straight up. Coco stands behind him and holds a small open glass bottle right behind his tail. A long row of small green glass bottles stands on the counter.',
          action: 'Stanley\'s whole body jumps with a hiccup.', end: 'A small green cloud slips into the bottle, and Coco closes it with one paw.',
          size: 'medium', camera: 'still', why: 'the whole business in one picture', feeling: 'proud', sound: 'a small pop',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a knight who sneaks to the sleeping king with a birthday cake, and his armor squeaks with every step',
    shape: 'plan',
    count: 8,
    story: `Title: Good Knight
Who: Sir Albert = a short round man with a big red mustache, in shiny silver armor and a silver helmet with a blue feather
Also: King Bernard = a fat old king with a long white beard, a golden crown and a red nightgown
Want: Sir Albert wants to put a birthday cake beside the bed of the king before he wakes up
Obstacle: His armor squeaks with every step
Worse: He greases his armor with the frosting, and then there is no cake left
Turn: The king wakes up and finds the frosting on the armor
Ending: The king has never had a better cake, and he says "Good knight"

1. [whispering] It was midnight, and Sir Albert had a surprise for the king.
2. [whispering, then flat] A birthday cake. But his armor squeaked with every step.
3. [very tense] Squeak. The king moved, so Sir Albert pretended to be a lamp.
4. [an idea] He needed oil. All he had was frosting.
5. [sneaky] So he frosted his knees, his elbows and both feet.
6. [proud, very quiet] It worked. Not one squeak, all the way to the bed.
7. [horrified] But then he looked at the plate. Only the candle was left.
8. [sleepy, happy] The king licked the armor and smiled. "Good knight."`,
    board: {
      places: [
        { name: 'the castle hallway', looks: 'a long castle hallway at night with grey stone walls, a red carpet, one tall wooden door at the end and pale blue moonlight from high windows on the left' },
        { name: 'the king\'s bedroom', looks: 'a big castle bedroom at night with a huge wooden bed with red curtains and a thick white blanket, grey stone walls and pale blue moonlight from a tall window on the left' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the castle hallway', who: ['Sir Albert'],
          things: [{ what: 'a big white birthday cake with one burning candle', where: 'on a silver plate in both of Sir Albert\'s hands' }],
          start: 'Sir Albert stands on the red carpet in the dark castle hallway and holds a silver plate with a big white birthday cake in both hands. One burning candle on the cake lights up his face, and he smiles under his big red mustache.',
          action: 'Sir Albert lifts one foot very slowly.', end: 'His foot hangs in the air, and he holds his breath.',
          size: 'close', camera: 'push in', why: 'closer, because he has a secret', feeling: 'excited', sound: 'a clock that ticks',
        },
        {
          line: 2, place: 'the castle hallway', who: ['Sir Albert'],
          things: [{ what: 'a big white birthday cake with one burning candle', where: 'on a silver plate in both of Sir Albert\'s hands' }],
          start: 'Sir Albert stands on one leg on the red carpet and balances the silver plate with the big white birthday cake on both hands. His other foot in its silver iron shoe hangs right above the carpet, and he looks down at his silver knee with wide eyes.',
          action: 'Sir Albert slowly sets his silver shoe down on the carpet.', end: 'Sir Albert stands on both feet, and his silver knee trembles.',
          size: 'medium', camera: 'still', why: 'the knee and his face have to be in one look', feeling: 'nervous', sound: 'a door that squeaks',
        },
        {
          line: 3, place: 'the king\'s bedroom', who: ['Sir Albert', 'King Bernard'],
          things: [{ what: 'a big white birthday cake with one burning candle', where: 'on a silver plate on top of Sir Albert\'s helmet' }],
          start: 'Sir Albert stands beside the huge bed, straight and stiff like a floor lamp, with his arms at his sides and his eyes wide open. The silver plate with the white birthday cake and its burning candle stands on top of his helmet. King Bernard lies in the bed and sleeps.',
          action: 'King Bernard rolls over in his sleep.', end: 'King Bernard lies on his other side, and Sir Albert stands perfectly still.',
          size: 'wide', camera: 'still', why: 'a good lamp does not move, and neither does the camera', feeling: 'frozen', sound: 'somebody who snores',
        },
        {
          line: 4, place: 'the castle hallway', who: ['Sir Albert'],
          things: [{ what: 'a big white birthday cake with one burning candle', where: 'on a silver plate in one of Sir Albert\'s hands' }],
          start: 'Sir Albert holds the silver plate with the white birthday cake right in front of his face and looks at the thick white frosting. A bit of frosting sits on the tip of his finger, and one of his eyebrows goes up.',
          action: 'Sir Albert rubs the frosting between two fingers.', end: 'Sir Albert looks from his fingers down to his knee.',
          size: 'close', camera: 'push in', why: 'closer, because this is a terrible idea', feeling: 'inspired', sound: 'something that squelches softly',
        },
        {
          line: 5, place: 'the castle hallway', who: ['Sir Albert'],
          things: [{ what: 'a white birthday cake with one side missing', where: 'on a silver plate on the red carpet beside Sir Albert' }, { what: 'thick white frosting', where: 'on Sir Albert\'s silver knees and elbows' }],
          start: 'Sir Albert sits on the red carpet with thick white frosting on his silver knees and elbows, and holds one of his feet with both hands. A white birthday cake with one side missing stands on a silver plate beside him.',
          action: 'Sir Albert spreads white frosting over his silver foot.', end: 'His whole foot is white, and he nods.',
          size: 'medium', camera: 'still', why: 'the armor and the cake have to be in one look', feeling: 'busy', sound: 'something that squishes',
        },
        {
          line: 6, place: 'the king\'s bedroom', who: ['Sir Albert'],
          things: [{ what: 'thick white frosting', where: 'on Sir Albert\'s silver knees, elbows and feet' }, { what: 'a silver plate with one single burning candle', where: 'on one of Sir Albert\'s hands, high above his helmet' }],
          start: 'Sir Albert walks on the tips of his toes past the red curtains of the huge bed, with thick white frosting on his silver knees, elbows and feet. He carries a silver plate with one single burning candle high above his helmet on one hand, and holds a finger of the other hand in front of his big red mustache.',
          action: 'Sir Albert takes one more step on the tips of his toes.', end: 'Sir Albert stands beside the bed and lifts his chin proudly.',
          size: 'wide', camera: 'pan right', why: 'along with him, and we see the plate before he does', feeling: 'proud', sound: 'a soft wind',
        },
        {
          line: 7, place: 'the king\'s bedroom', who: ['Sir Albert'],
          things: [{ what: 'a silver plate with one single burning candle and a few crumbs', where: 'in both of Sir Albert\'s hands' }],
          start: 'Sir Albert stands beside the huge bed and stares at the silver plate in his hands. One single burning candle stands on it among a few crumbs. Thick white frosting sticks to his silver elbows, and his mouth is open.',
          action: 'Sir Albert\'s big red mustache slowly sinks.', end: 'Sir Albert looks up from the plate with huge eyes.',
          size: 'close', camera: 'push in', why: 'closer, because he only understands it now', feeling: 'horrified', sound: 'a man who gasps',
        },
        {
          line: 8, place: 'the king\'s bedroom', who: ['King Bernard', 'Sir Albert'],
          things: [{ what: 'thick white frosting', where: 'on Sir Albert\'s silver elbow, right in front of the king\'s mouth' }],
          start: 'King Bernard sits upright in the huge bed with his golden crown a little crooked and holds Sir Albert\'s silver elbow with both hands. White frosting sits in his white beard, and he smiles with his eyes closed. Sir Albert stands beside the bed, stiff and red in the face.',
          action: 'King Bernard licks the frosting from the silver elbow.', end: 'King Bernard smacks his lips and smiles at Sir Albert.',
          size: 'medium', camera: 'still', why: 'the best birthday of a king, so nothing else may move', feeling: 'delighted', sound: 'somebody who slurps',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a crab who trains a whole year for a race, and then the track goes straight ahead',
    shape: 'plan',
    count: 8,
    story: `Title: Straight Ahead
Who: Carl = a small round red crab with two big claws, two eyes on short stalks and a yellow headband
Also: Rusty = a tall thin grey rabbit with long ears and a green running shirt
Want: Carl wants to win the race, and he has trained for it a whole year
Obstacle: The track goes straight ahead, and a crab can only run sideways
Worse: He runs into a hot dog stand, through a picnic and into the fountain
Turn: An old turtle in the front row tells him to turn himself around
Ending: He passes the rabbit, and he is the only one who looks into the camera in the finish photo

1. [excited, then flat] Carl trained all year for this race. Then he saw the track.
2. [very dry] But it went straight ahead. And Carl is a crab.
3. [loud, fast] Ready, set, go! And he ran sideways, into the hot dog stand.
4. [faster] Then he ran through a picnic, and into the fountain.
5. [tired] When he climbed out, the rabbit had almost won.
6. [calm, kind] "Turn around," said an old turtle. "Not the track. You."
7. [very fast] So Carl turned sideways, and shot past the rabbit like a rocket.
8. [very dry] In the finish photo, only Carl looks at the camera.`,
    board: {
      places: [
        { name: 'the stadium', looks: 'a small sunny stadium with a red running track of straight white lanes, a green lawn beside it, colourful little flags and a clear blue sky' },
        { name: 'the hot dog stand', looks: 'a small hot dog stand with a red and white striped roof on a green lawn, with a clear blue sky behind it' },
        { name: 'the fountain', looks: 'a round stone fountain full of water on a green lawn in a sunny park, with a big tree behind it' },
        { name: 'the finish line', looks: 'the end of a red running track with straight white lanes, a wide white finish line and a white ribbon across it between two posts, a green lawn and a clear blue sky' },
      ],
      others: [{ name: 'the turtle', looks: 'an old green turtle with a straw hat, small round glasses and a wooden cane' }],
      scenes: [
        {
          line: 1, place: 'the stadium', who: ['Carl', 'Rusty'],
          things: [],
          start: 'Carl stands at the start of the red running track with both claws up like a champion and stares ahead with huge eyes. Rusty kneels in the lane next to him, ready to run, and looks at him from the side.',
          action: 'Carl\'s claws slowly sink.', end: 'Carl\'s claws hang down, and he looks along the endless straight track.',
          size: 'medium', camera: 'push in', why: 'closer, because he understands it in this moment', feeling: 'shocked', sound: 'a crowd that murmurs',
        },
        {
          line: 2, place: 'the stadium', who: ['Carl'],
          things: [],
          start: 'Carl stands on the red running track with his round body and his two big claws and looks straight ahead with a perfectly calm face. The straight white lanes run away behind him.',
          action: 'Carl blinks, first with one eye and then with the other.', end: 'Carl looks straight ahead.',
          size: 'close', camera: 'still', why: 'the joke is his calm face, so everything stands still', feeling: 'perfectly calm', sound: 'a soft wind',
        },
        {
          line: 3, place: 'the hot dog stand', who: ['Carl'],
          things: [{ what: 'hot dogs', where: 'in the air all around Carl' }],
          start: 'Carl crashes sideways out of the small hot dog stand with one sausage on each of his big claws. The red and white striped roof hangs crooked, and hot dogs fly through the air all around him.',
          action: 'Hot dogs rain down around Carl.', end: 'One hot dog lands on Carl\'s yellow headband.',
          size: 'wide', camera: 'still', why: 'the whole stand, so that everybody sees what he has done to it', feeling: 'confused', sound: 'metal that clatters',
        },
        {
          line: 4, place: 'the fountain', who: ['Carl'],
          things: [{ what: 'a red checkered picnic blanket', where: 'around Carl, like a cape' }],
          start: 'Carl flies sideways through the air towards the round stone fountain with his claws spread wide. A red checkered picnic blanket hangs around him like a cape, and his eyes are huge.',
          action: 'Carl falls into the fountain, and water shoots up.', end: 'The red checkered blanket swims on the water.',
          size: 'medium', camera: 'follow', why: 'the camera flies along with him, because he can\'t stop', feeling: 'panicked', sound: 'a big splash',
        },
        {
          line: 5, place: 'the stadium', who: ['Rusty'],
          things: [],
          start: 'Rusty runs along the red track with his long ears flying behind him and a very sure smile. A wide white finish line is not far in front of him, and nobody else is on the track.',
          action: 'Rusty runs and looks back over his shoulder.', end: 'Rusty grins and runs a little slower.',
          size: 'wide', camera: 'still', why: 'he is so close to the ribbon that nobody would bet on Carl', feeling: 'very sure', sound: 'fast steps on a track',
        },
        {
          line: 6, place: 'the stadium', who: ['the turtle', 'Carl'],
          things: [{ what: 'a wooden cane', where: 'in one hand of the turtle' }],
          start: 'The turtle sits on a folding chair at the side of the red running track and points at Carl with a wooden cane. Carl stands in front of the chair, dripping wet, and looks up with tired eyes.',
          action: 'The turtle draws a half circle in the air with the cane.', end: 'Carl\'s eyes get bigger and bigger.',
          size: 'medium', camera: 'still', why: 'the calmest one in the whole stadium has the answer', feeling: 'calm', sound: 'birds in a tree',
        },
        {
          line: 7, place: 'the finish line', who: ['Carl', 'Rusty'],
          things: [{ what: 'a cloud of red dust', where: 'behind Carl' }],
          start: 'Carl races sideways along the red track with his belly towards us and a cloud of red dust behind him. Rusty runs right next to him and looks at him with his mouth open and his ears straight up.',
          action: 'Carl shoots past Rusty.', end: 'Carl is in front, and Rusty runs in the cloud of dust.',
          size: 'wide', camera: 'follow', why: 'the camera has to hurry to keep up with him', feeling: 'wild', sound: 'a fast whoosh',
        },
        {
          line: 8, place: 'the finish line', who: ['Carl', 'Rusty'],
          things: [{ what: 'a white ribbon', where: 'across Carl\'s belly' }],
          start: 'Carl crosses the wide white finish line sideways with the white ribbon across his belly. He looks right at us with a big smile and holds up one claw. Rusty is behind him, seen from the side, with his tongue out.',
          action: 'A bright camera flash lights up Carl\'s face.', end: 'Carl still smiles right at us.',
          size: 'medium', camera: 'still', why: 'it is the finish photo, so it stands still', feeling: 'overjoyed', sound: 'a camera that clicks',
        },
      ],
    },
  },
];
