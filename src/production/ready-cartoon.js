// Finished stories for Cartoon Shorts, see ready.js.
const CAP = 'a dark blue delivery cap that is much too large';

export default [
  {
    idea: 'A claymation short about a nervous cat on his first day as a delivery driver',
    shape: 'three',
    count: 8,
    story: `Title: Don't Push
Who: Biscuit = a small round orange cat with a cream belly and cream paws, big green eyes and ${CAP}
Also: Mrs. Plum = a tiny old lady with a grey bun, round glasses and a purple cardigan
Task: He has to deliver glass vases, and he must not push them off anything
First: At the first house he lasts four seconds and pushes the vase off the table
Second: The second vase wears a seat belt in the van, and he still pushes it
Third: For the last one he sits on his own paws
Turn: Mrs. Plum claps, because forty cats live behind her and love it too
Ending: She orders ten vases a day, and the shop hires another cat

1. [dry] A glass shop hired a cat.
2. [strict] Biscuit got a van, a hat, and one rule: don't push the vases.
3. [flat] At the first house, he lasted four seconds.
4. [hopeful, then tired] The second vase wore a seat belt. He still pushed it.
5. [determined] So for the last one, he sat on his own paws.
6. [very quiet] Then he pushed it with his nose.
7. [surprised] But Mrs. Plum clapped, because behind her sat forty cats.
8. [very dry] Now she orders ten vases a day, so the shop hired another cat.`,
    board: {
      places: [
        { name: 'the delivery van', looks: 'a quiet street with a small old-fashioned mint green delivery van, beside a glass shop whose window under a striped awning is full of blue glass vases, in warm morning light from the left' },
        { name: 'the hallway', looks: 'a narrow hallway with green striped wallpaper, one small round wooden table in the middle and bright daylight from an open door on the left' },
        { name: 'the driver\'s cabin', looks: 'the cab of a small delivery van with mint green walls and a mint green roof, seen from the dashboard: in the middle a brown driver\'s seat with a large black steering wheel in front of it, on the right a brown passenger seat beside a wide open side window, and a sunny street outside the windows' },
        { name: 'the living room', looks: 'a cosy living room with a big flowery sofa, a round table with a white lace cloth, a standing lamp and soft light from a window on the right' },
      ],
      others: [{ name: 'the new cat', looks: `a tiny grey kitten with huge blue eyes and ${CAP}` }],
      scenes: [
        {
          line: 1, place: 'the delivery van', who: ['Biscuit'],
          things: [{ what: 'a tall blue glass vase', where: 'in both of Biscuit\'s front paws' }, { what: 'two more tall blue glass vases', where: 'loose on the roof of the van' }, { what: 'three brooms', where: 'leaning against the van' }],
          start: 'Biscuit stands in front of the van and hugs one tall blue glass vase with both front paws. His eyes are wide and nervous. Two more tall blue glass vases stand loose on the roof of the van behind him.',
          action: 'Biscuit slowly lowers his head and looks down at the vase in his arms.', end: 'Biscuit stares at the vase with huge eyes.',
          size: 'medium', camera: 'still', why: 'the cat and the glass on the roof behind him belong in one look', feeling: 'very nervous', sound: 'glass that clinks softly',
        },
        {
          line: 2, place: 'the delivery van', who: ['Biscuit'],
          things: [{ what: 'two tall blue glass vases', where: 'side by side on the small wooden table, right beside Biscuit\'s face' }],
          start: 'Biscuit sits at a small wooden table in front of the van, with his chin and one front paw on the table top. Right beside his face, on the table top, two tall blue glass vases stand side by side, and he stares at them.',
          action: 'Biscuit\'s paw creeps slowly across the table towards the vases.', end: 'His paw touches the nearest vase.',
          size: 'close', camera: 'push in', why: 'closer, because he can\'t resist it much longer', feeling: 'tempted', sound: 'a soft paw on wood',
        },
        {
          line: 3, place: 'the hallway', who: ['Biscuit'],
          things: [{ what: 'a tall blue glass vase', where: 'on the table top, close to its right edge, against Biscuit\'s paw' }],
          start: 'Biscuit sits upright at the small round table and looks straight ahead with a perfectly calm face. On the table top, close to its right edge, stands one tall blue glass vase. One of his front paws reaches across the table and touches the glass.',
          action: 'Biscuit pushes the vase over the edge with one paw and keeps looking straight ahead.', end: 'The table is empty, and his paw is still stretched out.',
          size: 'medium', camera: 'still', why: 'the joke is his calm face, so everything stands still', feeling: 'perfectly calm', sound: 'glass that shatters on the floor',
        },
        {
          line: 4, place: 'the driver\'s cabin', who: ['Biscuit'],
          things: [{ what: 'a tall blue glass vase', where: 'on the seat next to Biscuit, with a seat belt across it' }],
          start: 'Biscuit is the driver. He sits behind the large black steering wheel, holds it with both front paws and looks at the road with an innocent face. His passenger is a tall blue glass vase. It stands on the cushion of the other seat, beside the open side window, and a wide black seat belt runs across the middle of the vase.',
          action: 'Biscuit\'s paw pushes the vase out of the open side window.', end: 'The seat next to him is empty, and the seat belt swings.',
          size: 'wide', camera: 'still', why: 'both seats are in view, so that everybody sees the vase that wears a seat belt', feeling: 'innocent', sound: 'a small engine, and glass that breaks far away',
        },
        {
          line: 5, place: 'the living room', who: ['Biscuit'],
          things: [{ what: 'the last tall blue glass vase', where: 'in the middle of the round table with the white lace cloth' }],
          start: 'Biscuit sits at the round table with the white lace cloth and holds both of his arms behind his back, as if he sits on his paws. He looks at the last tall blue glass vase in the middle of the table, with his mouth pressed together and sweat on his forehead.',
          action: 'Biscuit slowly leans forward over the table, closer and closer to the vase.', end: 'His nose is close to the vase, and his arms are still behind his back.',
          size: 'medium', camera: 'still', why: 'the arms behind his back have to be seen', feeling: 'very determined', sound: 'a clock that ticks',
        },
        {
          line: 6, place: 'the living room', who: ['Biscuit'],
          things: [{ what: 'the last tall blue glass vase', where: 'at the edge of the round table, against Biscuit\'s nose' }],
          start: 'On the round table, at the edge of the white lace cloth, stands the last tall blue glass vase. Biscuit leans over the table with both of his arms behind his back, and his pink nose touches the vase.',
          action: 'Biscuit slowly pushes the vase over the edge with his nose.', end: 'His nose rests on the empty edge of the table.',
          size: 'close', camera: 'push in', why: 'closer, because it all depends on this nose', feeling: 'ashamed', sound: 'glass that slides over cloth, and then shatters',
        },
        {
          line: 7, place: 'the living room', who: ['Mrs. Plum'],
          things: [{ what: 'broken blue glass', where: 'on the carpet in front of Mrs. Plum' }, { what: 'forty cats', where: 'on the big flowery sofa and on the back of it, all around Mrs. Plum' }],
          start: 'Mrs. Plum sits in the middle of the big flowery sofa and laughs with a wide smile, with her hands apart. All around her, on the seat and on the back of the sofa, forty cats sit close together, black, white, grey, ginger and striped ones. In front of the sofa lies broken blue glass on the carpet, and all the cats look at it.',
          action: 'Mrs. Plum claps her hands.', end: 'Mrs. Plum beams, and all the cats lean forward.',
          size: 'wide', camera: 'still', why: 'all the cats have to fit into the picture', feeling: 'delighted', sound: 'one pair of hands that claps',
        },
        {
          line: 8, place: 'the delivery van', who: ['Biscuit', 'the new cat'],
          things: [{ what: 'a new tall blue glass vase', where: 'in both front paws of the new cat' }, { what: 'a whole pile of blue glass vases', where: 'loose on the roof of the van' }, { what: 'ten brooms', where: 'leaning against the van' }],
          start: 'The new cat stands in front of the van and hugs a new tall blue glass vase with both front paws. Biscuit sits next to the new cat and looks very proud. A whole pile of blue glass vases stands loose on the roof of the van behind them.',
          action: 'The new cat slowly looks down at the vase.', end: 'The new cat stares at the vase with huge eyes.',
          size: 'medium', camera: 'still', why: 'it is the first picture once more, with somebody new in it', feeling: 'proud', sound: 'glass that clinks softly',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a bank robber who hires a getaway driver, and the driver is a sloth',
    shape: 'plan',
    count: 8,
    story: `Title: Nine Seconds
Who: Dex = a small skinny grey raccoon with a dark mask around his eyes, a long ringed tail, a red knitted hat and a black and white striped shirt
Also: Walter = a big sloth with long shaggy light brown fur, long arms with three claws, sleepy half closed eyes, a calm smile and a flat green cap
Want: Dex wants to get away with the money before the police come
Obstacle: His driver Walter is a sloth, and he puts on his seat belt first and cleans both mirrors
Worse: Dex pushes the car himself, and Walter hits the brakes because it is too fast for him
Turn: Walter politely waves six police cars past, and all of them drive on
Ending: Nine days later they are still so close that they can see the bank
Feeling: in a panic, and then strangely calm

1. [very fast, proud] Dex robbed the bank in nine seconds. His driver was a sloth.
2. [breathless] They only had to get away before the police came.
3. [slowly, very calm] But Walter always puts on his seat belt first.
4. [dry, even slower] Then he cleaned the mirror. And then the other mirror.
5. [out of breath] So Dex got out and pushed the car himself.
6. [suddenly loud] But Walter hit the brakes, because that was far too fast.
7. [politely, surprised] Then six police cars came, and Walter kindly waved them past.
8. [dry, slow] That was nine days ago. They can still see the bank.`,
    board: {
      places: [
        { name: 'the bank street', looks: 'a quiet street of a small toy town on a sunny morning, with a small round sky blue car with an open roof that stands sideways in the middle of the street, and a cream coloured bank with two thick white columns and three wide steps right behind it, with soft light from the left' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the bank street', who: ['Dex', 'Walter'],
          things: [{ what: 'a bulging brown money sack', where: 'in both of Dex\'s arms' }],
          start: 'Dex stands on the back seat of the small open blue car, hugs a bulging brown money sack and looks back at the bank with wide eyes and an open mouth. In front of him, Walter sits at the steering wheel, looks straight ahead and smiles calmly.',
          action: 'Dex drops down onto the back seat and points down the street with one paw.', end: 'Dex crouches behind Walter, and his paw still points forward.',
          size: 'medium', camera: 'still', why: 'the panic behind and the calm in front belong in one picture', feeling: 'in a panic', sound: 'an alarm bell that rings in the bank',
        },
        {
          line: 2, place: 'the bank street', who: ['Dex'],
          things: [{ what: 'a bulging brown money sack', where: 'on the back seat under Dex\'s arm' }],
          start: 'Dex crouches on the back seat of the small open blue car with one arm around the brown money sack, and looks down the street over the edge of the door with big worried eyes.',
          action: 'Dex ducks until only his eyes and his red hat are above the door.', end: 'Two wide eyes and a red hat look over the door.',
          size: 'close', camera: 'push in', why: 'closer, because he hears the police already', feeling: 'worried', sound: 'a police siren far away',
        },
        {
          line: 3, place: 'the bank street', who: ['Walter', 'Dex'],
          things: [{ what: 'a wide yellow seat belt', where: 'in Walter\'s paw, stretched out beside him' }],
          start: 'Walter sits at the steering wheel of the small open blue car and holds the end of a wide yellow seat belt in one long paw, far out beside him, with sleepy eyes and a calm smile. Behind him, Dex leans over the seat and stares at the belt with an open mouth.',
          action: 'Walter pulls the yellow seat belt very slowly across his belly.', end: 'The yellow seat belt lies across Walter\'s belly, and he pats it.',
          size: 'medium', camera: 'still', why: 'nothing else may move while he takes his time', feeling: 'calm', sound: 'a seat belt that clicks',
        },
        {
          line: 4, place: 'the bank street', who: ['Walter'],
          things: [{ what: 'a small white cloth', where: 'in Walter\'s paw, on the round mirror of the car' }],
          start: 'Walter leans out of the small open blue car and holds a small white cloth against the round mirror on the door. His nose nearly touches the mirror, and he looks very content.',
          action: 'Walter wipes the round mirror with the white cloth in one slow circle.', end: 'The mirror shines, and the white cloth hangs over the door.',
          size: 'close', camera: 'still', why: 'so close that his patience hurts', feeling: 'content', sound: 'birds in a quiet street',
        },
        {
          line: 5, place: 'the bank street', who: ['Dex', 'Walter'],
          things: [{ what: 'a bulging brown money sack', where: 'on the back seat of the blue car' }],
          start: 'Dex stands on the street behind the small open blue car and pushes against its back with both paws, leaning far forward with his eyes squeezed shut. Walter sits at the steering wheel with the yellow seat belt across his belly and looks ahead. The brown money sack lies on the back seat.',
          action: 'Dex pushes with all his strength, and the blue car begins to roll.', end: 'The blue car stands one step further down the street.',
          size: 'wide', camera: 'still', why: 'we see how small he is behind the car, and how near the bank still is', feeling: 'desperate', sound: 'small steps on the street',
        },
        {
          line: 6, place: 'the bank street', who: ['Walter'],
          things: [{ what: 'a round steering wheel', where: 'in both of Walter\'s paws' }],
          start: 'Walter holds the round steering wheel of the small open blue car tightly with both long paws. For once his eyes are wide open, his mouth is a small round o, and the long fur on his cheeks is blown back.',
          action: 'Walter jerks forward, and his green cap slides down over his eyes.', end: 'The green cap covers Walter\'s eyes, and he breathes out.',
          size: 'close', camera: 'still', why: 'his only fast moment needs his whole face', feeling: 'shocked', sound: 'small rubber tires that squeak once',
        },
        {
          line: 7, place: 'the bank street', who: ['Walter', 'Dex'],
          things: [{ what: 'a row of small white police cars with blue lights on their roofs', where: 'on the street beside the blue car' }],
          start: 'Walter sits at the steering wheel of the small open blue car, smiles kindly and holds one long arm out to the side, to let the others go first. Dex crouches on the back seat and peeks over the brown money sack with wide eyes. A row of small white police cars with blue lights on their roofs comes up beside them.',
          action: 'Walter waves his paw slowly, and the first police car drives past.', end: 'Walter\'s arm is still out, and the police car is ahead of them.',
          size: 'medium', camera: 'still', why: 'the friendly arm and the hidden robber belong together', feeling: 'kind', sound: 'a police siren that drives past',
        },
        {
          line: 8, place: 'the bank street', who: ['Dex', 'Walter'],
          things: [{ what: 'a red checked blanket', where: 'around Dex\'s shoulders' }, { what: 'a bulging brown money sack', where: 'beside Dex on the back seat' }],
          start: 'Evening light. Walter still sits at the steering wheel of the small open blue car and smiles calmly, and Dex sits on the back seat beside the brown money sack, with a red checked blanket around his shoulders and very tired eyes. The bank with its white columns stands large and very near behind them.',
          action: 'Dex pulls the blanket up to his chin and slowly closes his eyes.', end: 'Dex sleeps with his head on the money sack, and Walter still drives.',
          size: 'wide', camera: 'pull back', why: 'so that the bank comes into the picture, right behind them', feeling: 'very tired', sound: 'crickets in the evening',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a little ghost who is sure that his house is haunted',
    shape: 'mistake',
    count: 8,
    story: `Title: Edgar's House
Who: Edgar = a small round ghost of white cloth with two big black eyes, a small round mouth, two short arms and a blue and white striped nightcap
Also: Mia = a girl of six with two red pigtails, round freckled cheeks and yellow pajamas
Also: the ghost hunter = a tall thin man with a long brown coat, thick round glasses and a big moustache
Truth: Edgar died in 1892, so he is the ghost in this house, and he does not know it
Belief: He thinks that the family at his breakfast table are ghosts who haunt him
Bigger: He rattles his chains to scare them away, and they scream so loud that he hides under the bed
Turn: A ghost hunter comes, and Edgar is so glad that he hugs him
Ending: The girl looks under his bed for him every night, so that he can sleep
Feeling: scared, and then safe

1. [whispering, scared] Edgar is sure that his house is haunted.
2. [dry] Nobody ever told him that he died in 1892.
3. [outraged] Every morning, strangers sit at his table and eat toast.
4. [brave] So he rattled his chains to scare them away.
5. [fast, frightened] But they screamed so loud that he hid under the bed.
6. [relieved] Then a ghost hunter came, and Edgar hugged him. "Finally."
7. [softer] Only the little girl saw how scared he was.
8. [warm, very quiet] So now she looks under his bed every night. Then he can sleep.`,
    board: {
      places: [
        { name: 'the bedroom', looks: 'an old bedroom under the roof at night, with a small iron bed with a white blanket, dark wooden beams, a round window with a full moon, and a small bedside lamp that gives warm light from the left' },
        { name: 'the kitchen', looks: 'a bright old kitchen in the morning with a round wooden table, a tall wooden clock against the wall, blue cupboards and warm sun through the window on the left' },
      ],
      others: [{ name: 'the father', looks: 'a round man with a red beard and a green bathrobe' }],
      scenes: [
        {
          line: 1, place: 'the bedroom', who: ['Edgar'],
          things: [{ what: 'a white blanket', where: 'pulled up to Edgar\'s eyes' }],
          start: 'Edgar sits upright in the small iron bed and holds the white blanket up in front of his mouth with both hands. His big black eyes look to the side, and his striped nightcap has slipped to one side.',
          action: 'Edgar turns his head slowly from one side of the room to the other.', end: 'Edgar looks at the dark corner beside the bed, and the blanket is higher than before.',
          size: 'medium', camera: 'push in', why: 'we come closer to somebody who feels watched', feeling: 'frightened', sound: 'an old wooden floor that creaks',
        },
        {
          line: 2, place: 'the bedroom', who: ['Edgar'],
          things: [{ what: 'an oval old painting of an old man in the same striped nightcap', where: 'on the wall beside Edgar' }],
          start: 'Edgar floats in front of the wall and looks at an oval old painting in a golden frame. The painting shows an old man with a white moustache who wears the same blue and white striped nightcap as Edgar. A black ribbon hangs over one corner of the frame.',
          action: 'Edgar slowly pulls his nightcap straight.', end: 'Edgar\'s nightcap sits exactly like the one in the painting.',
          size: 'close', camera: 'still', why: 'the two nightcaps have to be seen side by side', feeling: 'puzzled', sound: 'an old clock that ticks',
        },
        {
          line: 3, place: 'the kitchen', who: ['Mia', 'the father'],
          things: [{ what: 'a plate with toast', where: 'in the middle of the round table' }],
          start: 'Mia and the father sit at the round wooden table in the morning sun and eat toast. A plate with toast stands between them. Mia has crumbs on her cheeks and swings her feet, and the father reads a newspaper.',
          action: 'Mia takes a big bite of her toast.', end: 'A piece is missing from Mia\'s toast, and her cheeks are round.',
          size: 'wide', camera: 'still', why: 'we see the whole table, as somebody sees it who thinks that it is his', feeling: 'happy', sound: 'toast that crunches',
        },
        {
          line: 4, place: 'the kitchen', who: ['Edgar'],
          things: [{ what: 'a heavy iron chain', where: 'in both of Edgar\'s hands, high above his head' }],
          start: 'Edgar floats right above the round wooden table in the morning sun, holds a heavy iron chain high above his head with both hands and tries to look very dangerous.',
          action: 'Edgar shakes the heavy iron chain with both hands.', end: 'The chain hangs around Edgar\'s neck, and he still tries to look dangerous.',
          size: 'medium', camera: 'still', why: 'he is so small, and the chain is so big', feeling: 'fierce', sound: 'an iron chain that rattles',
        },
        {
          line: 5, place: 'the bedroom', who: ['Edgar'],
          things: [{ what: 'a small iron bed', where: 'above Edgar' }],
          start: 'Edgar lies flat on the wooden floor under the small iron bed and pulls his striped nightcap down over his ears with both hands. His big black eyes are wide open, and a little warm light falls on his face.',
          action: 'Edgar pushes himself further back under the bed.', end: 'Only Edgar\'s big black eyes shine under the bed.',
          size: 'close', camera: 'still', why: 'as low and as close as he is', feeling: 'terrified', sound: 'a man who screams far away in the house',
        },
        {
          line: 6, place: 'the bedroom', who: ['Edgar', 'the ghost hunter'],
          things: [{ what: 'a big butterfly net', where: 'in the ghost hunter\'s hand' }],
          start: 'The ghost hunter stands in the middle of the bedroom with a big butterfly net in one hand and looks down with raised eyebrows. Edgar hugs his leg with both arms, presses his cheek against the brown coat and smiles with closed eyes.',
          action: 'The ghost hunter slowly lowers his net.', end: 'The net hangs down, and the ghost hunter scratches his head.',
          size: 'wide', camera: 'still', why: 'the tall man and the small ghost have to fit into one picture', feeling: 'relieved', sound: 'a wooden stick that knocks on the floor',
        },
        {
          line: 7, place: 'the bedroom', who: ['Mia', 'Edgar'],
          things: [{ what: 'a small iron bed', where: 'between Mia and the wall' }],
          start: 'Mia kneels on the wooden floor beside the small iron bed and looks with a kind face at Edgar, who sits in front of her with his nightcap in both hands and wet black eyes.',
          action: 'Mia puts one hand gently on Edgar\'s head.', end: 'Edgar looks up at Mia with a very small smile.',
          size: 'medium', camera: 'still', why: 'for the first time somebody is on his height', feeling: 'gentle', sound: 'rain on the roof',
        },
        {
          line: 8, place: 'the bedroom', who: ['Edgar', 'Mia'],
          things: [{ what: 'a small red flashlight', where: 'in Mia\'s hand' }],
          start: 'Edgar lies tucked into the small iron bed with the white blanket up to his chin and looks down over the edge. Mia lies on her belly on the wooden floor and shines a small red flashlight under the bed.',
          action: 'Mia holds her thumb up, and Edgar slowly closes his eyes.', end: 'Edgar sleeps with a smile, and Mia is still there.',
          size: 'wide', camera: 'pull back', why: 'we leave the two alone, and the room looks safe now', feeling: 'safe', sound: 'a small snore',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a small cloud who is afraid of heights',
    shape: 'plan',
    count: 8,
    story: `Title: Afraid of Heights
Who: Puff = a small round white cloud of fluffy cotton wool with two big dark eyes, rosy cheeks, a small mouth, two short white arms and two yellow rubber boots
Also: Mrs. Bean = a small old woman with a round face, a grey bun, a wide straw hat, a green apron and brown garden shoes
Want: Puff wants to stay down on the ground, where nothing can happen to him
Obstacle: The big clouds laugh at him and leave, so nobody is up in the sky any more
Worse: While he pretends to be fog, it doesn't rain for ninety days, and Mrs. Bean's garden dries up
Turn: He climbs up a ladder, looks down and is so scared that he cries, and that is the rain
Ending: Mrs. Bean holds the ladder for him every Tuesday
Feeling: funny, and then warm

1. [dry, friendly] Puff was a cloud, and he was afraid of heights.
2. [like a secret] So he stayed down on the street and pretended to be fog.
3. [amused] The big clouds laughed so hard that it thundered. Then they left.
4. [very dry] Cars honked at him. A dog walked right through him.
5. [lower] But with no clouds up there, it didn't rain for ninety days.
6. [sad, quiet] Mrs. Bean's last tomato was as small as a pea.
7. [breathless, louder] So he climbed up, looked down, and cried for three hours.
8. [warm, proud] Best rain of the year. Now she holds his ladder every Tuesday.`,
    board: {
      places: [
        { name: 'the village street', looks: 'a narrow village street with grey cobblestones, small crooked houses in yellow, pink and light blue on both sides and one thin green street lamp, in soft morning light from the left' },
        { name: 'the dry garden', looks: 'a small vegetable garden with brown cracked earth, a few thin dry brown stalks, a low white wooden fence and a small white house behind it, under a hot pale yellow sky' },
        { name: 'high above the village', looks: 'high up in a bright blue sky, with a tiny village of colourful houses, green fields and a thin road very far below' },
        { name: 'the green garden', looks: 'a small vegetable garden with dark wet earth, thick green tomato plants full of huge red tomatoes, a low white wooden fence and a small white house behind it, in fresh morning light from the left' },
      ],
      others: [
        { name: 'the big clouds', looks: 'three big fat dark grey clouds of cotton wool with round faces and thick black eyebrows' },
        { name: 'the dog', looks: 'a small brown dog with floppy ears and a red collar' },
      ],
      scenes: [
        {
          line: 1, place: 'the village street', who: ['Puff'],
          things: [{ what: 'a thin green street lamp', where: 'between Puff\'s arms and legs' }],
          start: 'Puff clings to the thin green street lamp with both arms and both legs. His yellow rubber boots are only a hand\'s width above the grey cobblestones, and he looks down at the ground with huge scared eyes.',
          action: 'Puff slides down the green street lamp until his yellow boots touch the cobblestones.', end: 'Puff stands on the cobblestones, still hugs the lamp and breathes out.',
          size: 'medium', camera: 'still', why: 'the tiny height under his boots is the joke', feeling: 'terrified', sound: 'a soft wind',
        },
        {
          line: 2, place: 'the village street', who: ['Puff'],
          things: [],
          start: 'Puff lies flat on his belly in the middle of the street, with both arms and both yellow boots stretched far out over the grey cobblestones, and holds perfectly still. One big dark eye looks up to see whether somebody is watching.',
          action: 'Puff quickly shuts his open eye.', end: 'Puff lies flat on the cobblestones with both eyes shut.',
          size: 'wide', camera: 'push in', why: 'closer, because we are the only ones who know that he isn\'t fog', feeling: 'sneaky', sound: 'a bicycle bell far away',
        },
        {
          line: 3, place: 'high above the village', who: ['the big clouds'],
          things: [{ what: 'small yellow flashes of lightning', where: 'between the big clouds' }],
          start: 'The big clouds hang close together in the blue sky, hold their round bellies and look down with wide open laughing mouths. Small yellow flashes of lightning shine between them.',
          action: 'The big clouds shake with laughter, and the lightning flickers.', end: 'The big clouds lean against each other and gasp for air.',
          size: 'wide', camera: 'still', why: 'they are big, and he is small and far below', feeling: 'mocking', sound: 'thunder that rolls',
        },
        {
          line: 4, place: 'the village street', who: ['Puff', 'the dog'],
          things: [{ what: 'a small red car with bright headlights', where: 'on the street behind Puff' }],
          start: 'Puff stands in the middle of the cobblestone street. The head and the front paws of the dog stick out of his fluffy white belly, and Puff looks down at it with raised eyebrows. Behind him stands a small red car with bright headlights.',
          action: 'The dog trots out of Puff\'s fluffy belly and away to the side.', end: 'The dog is gone, and Puff pats his belly with both hands.',
          size: 'medium', camera: 'still', why: 'we need time to understand what the dog is doing there', feeling: 'puzzled', sound: 'a car horn',
        },
        {
          line: 5, place: 'the dry garden', who: ['Mrs. Bean'],
          things: [{ what: 'a dented blue watering can', where: 'upside down in both of Mrs. Bean\'s hands' }],
          start: 'Mrs. Bean stands on the brown cracked earth of her garden, holds a dented blue watering can upside down in both hands and looks up into its spout with one eye.',
          action: 'Mrs. Bean shakes the blue watering can, and one single drop falls out.', end: 'Mrs. Bean lets the empty watering can hang from one hand.',
          size: 'wide', camera: 'still', why: 'so that everybody sees how dry it is all around her', feeling: 'worried', sound: 'crickets on a hot day',
        },
        {
          line: 6, place: 'the dry garden', who: ['Mrs. Bean', 'Puff'],
          things: [{ what: 'one tiny red tomato', where: 'between two of Mrs. Bean\'s fingers' }],
          start: 'Mrs. Bean kneels on the brown cracked earth and holds one tiny red tomato between two fingers. Puff stands beside her in his yellow rubber boots, and both of them look at the tiny tomato with sad eyes.',
          action: 'Mrs. Bean\'s shoulders sink, and Puff looks up at the sky.', end: 'Puff still looks up at the sky and bites his lip.',
          size: 'close', camera: 'push in', why: 'closer, because now it is his fault, and he knows it', feeling: 'guilty', sound: 'a woman who sighs',
        },
        {
          line: 7, place: 'high above the village', who: ['Puff'],
          things: [{ what: 'the top of a very long wooden ladder', where: 'under Puff, between his arms' }],
          start: 'Puff stands on the top step of a very long wooden ladder, high above the tiny village, and hugs it with both arms. His eyes are squeezed shut, and thick round tears run down his rosy cheeks.',
          action: 'Puff looks down with one eye and cries, and a thick grey rain falls from him.', end: 'Rain pours down from Puff onto the tiny village.',
          size: 'wide', camera: 'still', why: 'we have to see how high it is, and where his tears go', feeling: 'terrified', sound: 'heavy rain',
        },
        {
          line: 8, place: 'the green garden', who: ['Mrs. Bean', 'Puff'],
          things: [{ what: 'a red tomato as big as a pumpkin', where: 'under Mrs. Bean\'s arm' }, { what: 'a long wooden ladder', where: 'in Mrs. Bean\'s other hand, with Puff on its second step' }],
          start: 'Mrs. Bean stands between the thick green tomato plants with a red tomato as big as a pumpkin under one arm, and holds a long wooden ladder with her other hand. Puff clings to the second step of the ladder in his yellow rubber boots and smiles bravely.',
          action: 'Puff puts one yellow boot on the next step, and Mrs. Bean nods.', end: 'Puff is one step higher, and Mrs. Bean holds the ladder tight.',
          size: 'medium', camera: 'still', why: 'he is still afraid, but he isn\'t alone any more', feeling: 'brave', sound: 'birds in a garden',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about three little pigs who need a babysitter, and only the wolf applies',
    shape: 'plan',
    count: 8,
    story: `Title: Dinner at Eight
Who: Bruno = a tall thin grey wolf with a long snout, big yellow eyes, sharp white teeth, a brown knitted vest and a red bow tie
Want: Bruno wants to eat the three pigs at eight, as soon as their parents are gone
Obstacle: At eight, the pigs want a story first
Worse: With every hour they want more, and then one of them dreams of a wolf and he has to look under the bed
Turn: At midnight he takes his fork, but all three pigs have fallen asleep on him
Ending: He comes every Friday now, with four spoons and a pudding
Feeling: sly, and then warm

1. [dry] Three little pigs needed a babysitter. Only Bruno applied. Bruno is a wolf.
2. [sly, very quiet] His plan was simple. Dinner at eight. He even brought a fork.
3. [innocent] But at eight, they wanted a story first.
4. [tired] At nine, a glass of water. At ten, the same story again.
5. [whispering] At eleven, one of them had a bad dream. About a wolf.
6. [very serious] So he looked under the bed. There was no wolf.
7. [very quiet] At midnight, he took his fork. But all three slept on him.
8. [warm, dry] Now he comes every Friday. With four spoons and a big pudding.`,
    board: {
      places: [
        { name: 'the brick house', looks: 'the front of a small red brick house in the evening, with a round green front door, a small brown doormat, a warm lamp above the door and a dark blue sky' },
        { name: 'the bedroom', looks: 'a cosy small bedroom at night with one wide wooden bed under a thick blue quilt, a wooden floor, a round wall clock and the warm light of a small yellow lamp on a table on the right' },
      ],
      others: [
        { name: 'the three pigs', looks: 'three small round pink pigs with curly tails in blue striped pyjamas, all of them the same size' },
      ],
      scenes: [
        {
          line: 1, place: 'the brick house', who: ['Bruno', 'the three pigs'],
          things: [{ what: 'a bunch of yellow flowers', where: 'in Bruno\'s paw' }],
          start: 'Bruno stands on the doormat, bends down with a very wide friendly smile full of sharp white teeth and holds out a bunch of yellow flowers. In the open round green door stand the three pigs side by side and look up at him with open mouths.',
          action: 'Bruno holds the yellow flowers closer to the pigs and smiles even wider.', end: 'One of the pigs holds the yellow flowers in its arms.',
          size: 'medium', camera: 'still', why: 'the teeth and the pyjamas belong in one picture', feeling: 'far too friendly', sound: 'a doorbell',
        },
        {
          line: 2, place: 'the bedroom', who: ['Bruno'],
          things: [{ what: 'a long silver fork', where: 'in Bruno\'s paw, half out of his brown vest' }, { what: 'a round wall clock', where: 'on the wall behind Bruno' }],
          start: 'Bruno stands in front of the wall with the round clock, pulls a long silver fork halfway out of his brown vest and looks at it with a hungry grin.',
          action: 'Bruno licks his lips and pushes the silver fork back into his vest.', end: 'Only the tip of the fork looks out of the vest, and Bruno looks innocent.',
          size: 'close', camera: 'push in', why: 'closer, because it is a secret between him and us', feeling: 'sly', sound: 'a wall clock that ticks',
        },
        {
          line: 3, place: 'the bedroom', who: ['the three pigs', 'Bruno'],
          things: [{ what: 'a thick red picture book', where: 'in the arms of the pig in the middle' }],
          start: 'The three pigs sit side by side in the wide wooden bed under the blue quilt, and the one in the middle holds a thick red picture book out to Bruno. Bruno stands beside the bed with both paws raised and looks at the book in surprise.',
          action: 'The pig in the middle pushes the thick red book into Bruno\'s paws.', end: 'Bruno holds the red book and blinks.',
          size: 'wide', camera: 'still', why: 'three against one, and he hasn\'t noticed it yet', feeling: 'surprised', sound: 'children who giggle',
        },
        {
          line: 4, place: 'the bedroom', who: ['Bruno', 'the three pigs'],
          things: [{ what: 'small round reading glasses', where: 'on Bruno\'s long snout' }, { what: 'a thick red picture book', where: 'open on Bruno\'s knees' }, { what: 'a glass of water', where: 'in the paws of one of the three pigs' }],
          start: 'Bruno sits on the edge of the bed with small round reading glasses on his long snout and the thick red book open on his knees. Behind him the three pigs sit up in the bed, wide awake, and one of them drinks from a glass of water.',
          action: 'Bruno yawns with his whole mouth, and the reading glasses slide off his snout.', end: 'The reading glasses lie on the red book, and Bruno rubs his eyes.',
          size: 'medium', camera: 'still', why: 'he gets smaller, and they get more awake', feeling: 'exhausted', sound: 'water that pours into a glass',
        },
        {
          line: 5, place: 'the bedroom', who: ['Bruno', 'the three pigs'],
          things: [],
          start: 'Bruno sits on the edge of the bed and looks straight ahead with raised eyebrows. One of the three pigs sits right beside him with the thick blue quilt around its shoulders, holds on to his arm with both arms and looks up at him with big wet eyes. The other two pigs sleep behind them.',
          action: 'The pig beside Bruno presses its face into his arm, and Bruno\'s ears go down.', end: 'Bruno\'s other paw lies carefully on the head of the pig.',
          size: 'close', camera: 'push in', why: 'closer, because something happens in his face', feeling: 'caught', sound: 'a child that gasps',
        },
        {
          line: 6, place: 'the bedroom', who: ['Bruno', 'the three pigs'],
          things: [{ what: 'a small yellow lamp', where: 'in Bruno\'s paw, on the wooden floor' }],
          start: 'Bruno kneels on the wooden floor beside the bed with a small yellow lamp in one paw, his head low, and looks into the dark under the bed. The three pigs lie on their bellies on the bed and look down at him over the edge.',
          action: 'Bruno lifts his head and shakes it very seriously.', end: 'Bruno looks up at the three pigs, and they breathe out.',
          size: 'wide', camera: 'still', why: 'everybody looks for the wolf, and he is in the middle of the picture', feeling: 'very serious', sound: 'floorboards that creak',
        },
        {
          line: 7, place: 'the bedroom', who: ['Bruno', 'the three pigs'],
          things: [{ what: 'a long silver fork', where: 'in Bruno\'s paw, straight up in the air' }],
          start: 'Bruno lies on his back in the wide wooden bed and holds a long silver fork straight up in one paw. The three pigs sleep on top of him with closed eyes, one on his belly, one on his arm and one on his leg. He looks at them with wide helpless eyes.',
          action: 'The three pigs breathe slowly, and Bruno lowers the silver fork very carefully.', end: 'The fork lies on the blue quilt, and Bruno\'s paw rests on one of the pigs.',
          size: 'medium', camera: 'still', why: 'he isn\'t allowed to move, so the camera doesn\'t either', feeling: 'helpless', sound: 'a small soft snore',
        },
        {
          line: 8, place: 'the brick house', who: ['Bruno', 'the three pigs'],
          things: [{ what: 'a big wobbly chocolate pudding on a white plate', where: 'in Bruno\'s paw' }, { what: 'four silver spoons', where: 'in Bruno\'s other paw' }],
          start: 'Bruno stands on the doormat with a big wobbly chocolate pudding on a white plate in one paw and four silver spoons in the other paw. In the open round green door stand the three pigs with their arms up in the air and cheer.',
          action: 'The chocolate pudding wobbles, and the three pigs hop up and down.', end: 'Bruno smiles a small real smile with his mouth closed.',
          size: 'medium', camera: 'still', why: 'it is the first picture once more, and only his smile is different', feeling: 'happy', sound: 'children who laugh',
        },
      ],
    },
  },
  {
    idea: 'A claymation short about a snowman who wants to see the summer, only for one day',
    shape: 'plan',
    count: 8,
    story: `Title: Just One Day
Who: Carl = a small round snowman of three white snowballs with a long orange carrot nose, two black button eyes, thin stick arms, a tall black hat and a red scarf
Want: Carl wants to see the summer, only for one day
Obstacle: At nine in the morning his hat is already too big, because he gets smaller every hour in the sun
Worse: He hides in the ice cream truck, and there the freezer breaks
Turn: Forty children give him back one scoop of their ice cream each
Ending: Carl is made of strawberry ice cream now, and he stays until September
Feeling: brave and funny, and then warm

1. [cheerful, proud] Carl was a snowman, and he wanted to see the summer.
2. [stubborn] Just one day, he said. The first of July.
3. [dry] But at nine in the morning, his hat was too big.
4. [even drier] At ten, so was his nose.
5. [in a hurry] So he jumped into an ice cream truck and shut the door.
6. [flat] At noon, the freezer in the truck broke down.
7. [amazed, warm] But forty kids gave him their ice cream. One scoop each.
8. [happy, very dry] Carl is strawberry now. And he stayed until September.`,
    board: {
      places: [
        { name: 'the summer park', looks: 'a green park on a hot summer day, with thick green trees, a yellow gravel path, a red wooden bench and a bright blue sky with strong sun from the right' },
        { name: 'the ice cream truck', looks: 'the inside of a small ice cream truck with light pink walls, a long white freezer with a round lid, a shelf with coloured paper cups and a wide open window with a blue sky behind it' },
      ],
      others: [
        { name: 'the children', looks: 'a crowd of children in colourful summer clothes, each with an ice cream cone in one hand' },
        { name: 'Strawberry Carl', looks: 'a round figure of three big scoops of pink strawberry ice cream with colourful sugar sprinkles, a long orange carrot nose, two black button eyes and thin stick arms' },
      ],
      scenes: [
        {
          line: 1, place: 'the summer park', who: ['Carl'],
          things: [{ what: 'a blue and white striped swimming ring', where: 'around Carl\'s round belly' }],
          start: 'Carl stands on the yellow gravel path of the green summer park with a blue and white striped swimming ring around his round belly. His stick arms are spread wide, and he looks up into the sun with a huge happy smile.',
          action: 'Carl turns his face to the sun and takes a deep breath.', end: 'Carl beams, and one drop runs down his cheek.',
          size: 'medium', camera: 'still', why: 'a snowman in a swimming ring needs no more than that', feeling: 'overjoyed', sound: 'children who play in a park',
        },
        {
          line: 2, place: 'the summer park', who: ['Carl'],
          things: [{ what: 'a small green suitcase', where: 'beside Carl on the red bench' }],
          start: 'Carl sits on the red wooden bench beside a small green suitcase and holds up one thin stick finger. His black button eyes look very determined.',
          action: 'Carl nods, and his tall black hat wobbles.', end: 'Carl still holds up one finger, and his hat is crooked.',
          size: 'close', camera: 'push in', why: 'closer, because he has made up his mind', feeling: 'stubborn', sound: 'birds in the trees',
        },
        {
          line: 3, place: 'the summer park', who: ['Carl'],
          things: [{ what: 'a big puddle of water', where: 'on the gravel around Carl' }],
          start: 'Carl stands in a big puddle on the yellow gravel path and is much smaller than the bench beside him. His tall black hat has sunk down over his eyes, and only his long orange carrot nose looks out under it.',
          action: 'Carl pushes the black hat up with one stick arm, and it sinks down again.', end: 'The hat covers Carl\'s eyes, and he stands still.',
          size: 'medium', camera: 'still', why: 'the bench shows how small he is already', feeling: 'embarrassed', sound: 'water that drips',
        },
        {
          line: 4, place: 'the summer park', who: ['Carl'],
          things: [{ what: 'a long orange carrot', where: 'in Carl\'s tiny face, longer than his whole body' }],
          start: 'Carl is tiny now, no higher than the grass beside the path. The long orange carrot in his small round face is longer than his whole body, and its tip rests on the yellow gravel.',
          action: 'Carl leans back with all his strength, but the carrot stays on the ground.', end: 'Carl leans on his own nose and pants.',
          size: 'close', camera: 'still', why: 'down here on the ground with him', feeling: 'exhausted', sound: 'grasshoppers in the heat',
        },
        {
          line: 5, place: 'the ice cream truck', who: ['Carl'],
          things: [{ what: 'round balls of pink ice cream', where: 'around Carl in the white freezer' }],
          start: 'Carl sits up to his neck between round balls of pink ice cream in the open white freezer of the ice cream truck. White cold mist rises around him, his eyes are closed, and he smiles in relief.',
          action: 'Carl sinks a little deeper between the balls of pink ice cream.', end: 'Only Carl\'s black hat and his orange nose look out of the ice cream.',
          size: 'medium', camera: 'push in', why: 'closer to the first place where he is safe', feeling: 'relieved', sound: 'a small door that shuts',
        },
        {
          line: 6, place: 'the ice cream truck', who: ['Carl'],
          things: [{ what: 'pink melted ice cream', where: 'dripping from the edge of the white freezer' }],
          start: 'Carl looks out over the edge of the white freezer with wide eyes, and his tall black hat is much too big for him. Pink melted ice cream drips from the edge of the freezer in thick drops.',
          action: 'A thick pink drop falls from the freezer, and Carl looks after it.', end: 'Carl\'s eyes are huge, and the next drop is already hanging there.',
          size: 'close', camera: 'still', why: 'one drop and one face are enough', feeling: 'horrified', sound: 'a switch that clicks',
        },
        {
          line: 7, place: 'the summer park', who: ['the children', 'Carl'],
          things: [{ what: 'round scoops of pink strawberry ice cream', where: 'on Carl\'s belly and shoulders' }],
          start: 'The children stand close around Carl on the yellow gravel path and bend down to him, each with an ice cream cone in one hand. Round scoops of pink strawberry ice cream already sit on his belly and his shoulders, and he looks up at the children with shining eyes.',
          action: 'A child puts another pink scoop on Carl\'s shoulder.', end: 'Carl is nearly as big as the children again, half white and half pink.',
          size: 'wide', camera: 'still', why: 'all of them have to be there, because it takes all of them', feeling: 'touched', sound: 'children who laugh',
        },
        {
          line: 8, place: 'the summer park', who: ['Strawberry Carl'],
          things: [{ what: 'a round pair of sunglasses', where: 'on Strawberry Carl\'s face' }, { what: 'a blue and white striped swimming ring', where: 'around his belly' }],
          start: 'Strawberry Carl lies on the red wooden bench in the sun with his stick arms behind his head, round sunglasses on his face and the blue and white striped swimming ring around his pink belly. He smiles very contentedly.',
          action: 'Strawberry Carl pushes the sunglasses up with one stick finger.', end: 'Strawberry Carl winks at us.',
          size: 'medium', camera: 'still', why: 'he finally has time', feeling: 'content', sound: 'children who play in a park',
        },
      ],
    },
  },
  {
    idea: 'A cartoon about a nervous penguin on his first day as a lifeguard, and nobody told him about the slide',
    shape: 'plan',
    count: 8,
    story: `Title: Just to Check It
Who: Norbert = a small round penguin with a black back, a white belly, a short orange beak, big round eyes, short orange feet, a red cap and a silver whistle on a red string around his neck
Also: the boy = a small boy with wet brown hair, round blue swimming goggles, a white swim shirt, blue swimming trunks and a yellow duck swim ring around his belly
Want: Norbert wants to be a good lifeguard on his first day, and a good lifeguard never leaves his chair
Obstacle: Right beside his chair stands a big yellow slide, and nobody told him about it
Worse: He goes down once to check it, and by noon he has checked it forty-one times
Turn: A boy yells for help at the far end of the pool, and down the slide Norbert is there in two seconds
Ending: His chair stands on top of the slide now
Feeling: nervous and very serious, and then proud

1. [dry] A swimming pool hired a penguin as its lifeguard.
2. [strict] Norbert had one rule: never leave the chair.
3. [like a secret] But nobody had told him about the slide.
4. [innocent] At ten, he went down once. Just to check it.
5. [very dry] By noon, he had checked it forty-one times.
6. [suddenly loud] Then a boy yelled for help, at the far end of the pool.
7. [breathless, fast] So Norbert took the slide, and shot across the whole pool.
8. [proud, very dry] Two seconds. Now his chair stands on top of the slide.`,
    board: {
      places: [
        { name: 'the pool', looks: 'an outdoor swimming pool on a bright summer day, with clear blue water, a tall white wooden lifeguard chair with a ladder at the edge of the water on the left, a tall bright yellow slide that ends in the water on the right, and a green hedge behind them' },
        { name: 'the top of the slide', looks: 'the small white platform at the top of a tall bright yellow slide, with a low silver railing, high above a clear blue swimming pool with a green hedge, under a light blue summer sky' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the pool', who: ['Norbert'],
          things: [],
          start: 'Norbert sits high up in the tall white lifeguard chair at the edge of the blue water. The chair is much too big for him, and his short orange feet dangle in the air. He holds on to both armrests with his flippers and looks straight ahead with huge nervous eyes.',
          action: 'Norbert looks slowly from one side of the pool to the other.', end: 'Norbert looks straight ahead again and swallows.',
          size: 'medium', camera: 'still', why: 'a very small penguin in a very big chair says everything', feeling: 'nervous', sound: 'children who play in the water',
        },
        {
          line: 2, place: 'the pool', who: ['Norbert'],
          things: [],
          start: 'Norbert presses his back against the tall white chair, holds both armrests very tight with his flippers and stares straight ahead with his beak pressed shut.',
          action: 'Norbert holds the armrests even tighter, and the whole chair trembles.', end: 'Norbert sits as stiff as a board, and only his eyes move.',
          size: 'close', camera: 'still', why: 'closer, because he means it', feeling: 'very strict with himself', sound: 'wood that creaks',
        },
        {
          line: 3, place: 'the pool', who: ['Norbert'],
          things: [],
          start: 'The tall bright yellow slide shines right beside the tall white chair, and its end hangs over the blue water. Norbert leans far out of his chair, very small beside it, and looks up at the slide with his beak wide open.',
          action: 'Norbert leans out of his chair a little further.', end: 'Norbert hangs half out of his chair with huge round eyes.',
          size: 'wide', camera: 'still', why: 'the slide has to be as big as it is for him', feeling: 'amazed', sound: 'water that laps against the edge of the pool',
        },
        {
          line: 4, place: 'the pool', who: ['Norbert'],
          things: [],
          start: 'Norbert lies on his white belly on the bright yellow slide, head first, with both flippers stretched out to the sides like wings, shining eyes and a wide open beak. The blue water is right below him.',
          action: 'Norbert shoots down the slide and into the blue water.', end: 'A high white splash stands at the end of the yellow slide.',
          size: 'medium', camera: 'follow', why: 'we go down with him', feeling: 'delighted', sound: 'a big splash',
        },
        {
          line: 5, place: 'the top of the slide', who: ['Norbert'],
          things: [{ what: 'a small white board full of short black lines', where: 'in Norbert\'s left flipper' }, { what: 'a black pen', where: 'in Norbert\'s right flipper' }],
          start: 'Norbert stands at the top of the bright yellow slide and drips with water. With a very serious face, he holds a small white board full of short black lines in one flipper and a black pen in the other.',
          action: 'Norbert draws one more short black line on the board.', end: 'One more line stands on the board, and Norbert looks pleased.',
          size: 'medium', camera: 'still', why: 'he takes notes, so it is work', feeling: 'very serious', sound: 'a pen that scribbles',
        },
        {
          line: 6, place: 'the pool', who: ['the boy'],
          things: [],
          start: 'The boy is alone in the middle of the wide blue water, holds both arms up and yells with a wide open mouth. The yellow duck swim ring around his belly is soft and wrinkled, and the head of the duck hangs down to one side.',
          action: 'The boy waves both arms, and the head of the yellow duck sinks lower.', end: 'The head of the yellow duck lies in the water.',
          size: 'close', camera: 'push in', why: 'closer, because there is not much air left in the duck', feeling: 'scared', sound: 'children who shout',
        },
        {
          line: 7, place: 'the pool', who: ['Norbert'],
          things: [],
          start: 'Norbert shoots across the blue water on his white belly, straight towards us, with his flippers pressed to his sides and narrow, determined eyes. High white water sprays up on both sides of him.',
          action: 'Norbert races straight towards us across the water.', end: 'Norbert is right in front of us and very large.',
          size: 'medium', camera: 'follow', why: 'nobody has ever crossed this pool so fast', feeling: 'determined', sound: 'a loud whoosh',
        },
        {
          line: 8, place: 'the top of the slide', who: ['Norbert', 'the boy'],
          things: [{ what: 'a white wooden lifeguard chair', where: 'on the platform, right where the yellow slide begins' }],
          start: 'A white wooden lifeguard chair stands on the platform at the top of the slide, right where the bright yellow slide begins. Norbert sits in it very upright and looks out over the pool. The boy stands behind the chair and holds on to it with both hands.',
          action: 'Norbert lifts his chin, and the boy looks past him down the slide.', end: 'Norbert and the boy both look down the yellow slide.',
          size: 'medium', camera: 'still', why: 'the rule and the slide are in one place now', feeling: 'very proud', sound: 'people who cheer far away',
        },
      ],
    },
  },
];
