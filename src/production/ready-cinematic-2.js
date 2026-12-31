// More finished stories for Cinematic Shorts, see ready.js.
const COAT = 'a long red coat with big black buttons';
const LETTER = 'an old yellowed letter';

export default [
  {
    idea: 'A cinematic 3D film about an old tailor who finds a note in his own handwriting in the pocket of a torn red coat',
    shape: 'question',
    count: 6,
    story: `Title: Come Back When It Tears
Who: Josef = a thin old man with white hair, round glasses, a white shirt with rolled-up sleeves, a grey vest and a yellow measuring tape around his neck
Also: Clara = a small old woman with a long silver braid, bright green eyes, a cream coloured sweater and a long dark blue skirt
Question: In the pocket of a stranger's coat is a note in Josef's own handwriting
Search: He remembers the coat, because he made it forty years ago for a girl who left
Cost: The boy who brought it has gone already, so he runs out into the snow
Answer: She sits on the bench across the street, and she has waited forty years for the coat to tear
Ending: He had sewn it too well, so she had to cut it herself
Feeling: quiet, then breathless, then very warm

1. [quiet, close] A boy brought old Josef a red coat with a torn seam.
2. [slower] In its pocket was a note, in Josef's own handwriting.
3. [remembering, soft] He'd made this coat forty years ago, for a girl who left.
4. [barely a whisper] "Come back when it tears," he had written.
5. [breathless, low] So he took the coat and ran out into the snow.
6. [soft, almost a smile] "It never tore," she said. "I had to cut it."`,
    board: {
      places: [
        { name: 'the tailor shop', looks: 'a small old tailor shop on a winter evening, with a long wooden sewing table, an old black sewing machine on it, shelves with colourful rolls of cloth on the wall, a lamp with a green glass shade above the table and a dark window with falling snow behind it' },
        { name: 'the train platform', looks: 'an old train platform on a summer evening, with a black steam train on the left, white steam in the air, a round clock on an iron post and golden light from the right' },
        { name: 'the snowy street', looks: 'a narrow old street on a winter night with falling snow, with one street lamp with warm yellow light, a wooden bench under the lamp and the lit window of a small tailor shop on the other side' },
      ],
      others: [
        { name: 'the boy', looks: 'a boy of eight with a blue wool cap, a grey jacket and red cheeks' },
        { name: 'young Josef', looks: 'a thin young man of twenty with short black hair, round glasses, a white shirt and a grey vest' },
        { name: 'young Clara', looks: `a young woman of twenty with a long dark brown braid, bright green eyes and ${COAT}` },
      ],
      scenes: [
        {
          line: 1, place: 'the tailor shop', who: ['Josef', 'the boy'],
          things: [{ what: COAT, where: 'on the long wooden sewing table, between Josef and the boy' }],
          start: `Josef sits behind the long wooden sewing table under the green lamp and looks over his round glasses at ${COAT}, which lies on the table in front of him. The boy stands on the other side of the table with snow on his blue wool cap.`,
          action: 'Josef slowly pulls the red coat towards him.', end: 'Josef holds one sleeve of the red coat in both hands.',
          size: 'wide', camera: 'push in', why: 'slowly closer to the one red thing in the room', feeling: 'calm', sound: 'a small bell above a door',
        },
        {
          line: 2, place: 'the tailor shop', who: ['Josef'],
          things: [{ what: 'a small folded piece of yellowed paper', where: 'in both of Josef\'s hands' }],
          start: 'Josef holds a small folded piece of yellowed paper in both hands, close under the green lamp. His eyes are wide behind his round glasses, and the red coat lies on the table under his hands.',
          action: 'Josef slowly opens the folded paper.', end: 'The open paper trembles in his hands.',
          size: 'close', camera: 'push in', why: 'closer, because he knows this handwriting', feeling: 'startled', sound: 'paper that rustles',
        },
        {
          line: 3, place: 'the train platform', who: ['young Josef', 'young Clara'],
          things: [],
          start: 'Young Josef and young Clara stand close together on the train platform in the golden evening light, and white steam drifts around them. He closes the top button of her long red coat with both hands, and she looks at him with wet eyes.',
          action: 'Young Clara lays one hand on his hands.', end: 'Their hands rest on the top button, and they look at each other.',
          size: 'medium', camera: 'still', why: 'this gesture comes back at the end, so it gets time', feeling: 'sad', sound: 'a train that waits',
        },
        {
          line: 4, place: 'the train platform', who: ['young Josef', 'young Clara'],
          things: [{ what: 'a small folded piece of white paper', where: 'in one hand of young Josef, half in the pocket of the red coat' }],
          start: 'Young Clara looks over her shoulder at the black steam train. Behind her back, young Josef slides a small folded piece of white paper into the pocket of her long red coat and looks at her face.',
          action: 'The small piece of paper disappears in the pocket.', end: 'The paper is gone, and young Clara still looks at the train.',
          size: 'close', camera: 'push in', why: 'closer, because only we may see it', feeling: 'tender', sound: 'a train that leaves',
        },
        {
          line: 5, place: 'the snowy street', who: ['Josef'],
          things: [{ what: COAT, where: 'over one of Josef\'s arms' }],
          start: 'Josef runs out of the small tailor shop into the falling snow, in his white shirt and his grey vest, with the long red coat over one arm. His breath is white in the cold air, and he looks along the narrow street.',
          action: 'Josef takes a few fast steps into the snow and stops.', end: 'Josef stands still in the snow and stares at the other side of the street.',
          size: 'wide', camera: 'still', why: 'the whole street, because she could be anywhere', feeling: 'breathless', sound: 'fast steps in the snow',
        },
        {
          line: 6, place: 'the snowy street', who: ['Clara', 'Josef'],
          things: [{ what: COAT, where: 'around Clara\'s shoulders' }],
          start: 'Clara sits on the wooden bench under the street lamp with the long red coat around her shoulders and snow in her long silver braid, and she smiles up at Josef. Josef kneels in front of her in the snow, lifts the collar of the coat and closes its top button.',
          action: 'Clara lays one hand on his hands.', end: 'Their hands rest on the top button, and they look at each other.',
          size: 'medium', camera: 'pull back', why: 'further away, because from now on they need nobody else', feeling: 'happy', sound: 'a soft wind',
        },
      ],
    },
  },
  {
    idea: 'A cinematic 3D film about a red phone booth in the middle of a field that rings every evening at six',
    shape: 'question',
    count: 6,
    story: `Title: Every Evening at Six
Who: Frank = a big broad old farmer with a short grey beard, a green cap, a dark green jacket and brown rubber boots
Also: Lily = a girl of six with two blonde braids and plain red pajamas
Question: Every evening at six, a phone rings in the middle of a field
Search: Nobody knows who it is for, so nobody picks up
Cost: In one stormy night the farmer can't stand it any more and walks out into the rain
Answer: A little girl is calling her grandpa, who always waited there for her at six
Ending: The farmer listens to her, and since then he is there every evening, before it rings
Feeling: lonely, then very careful, then warm

1. [quiet] Every evening at six, the phone in the field rang.
2. [dry, patient] Nobody knew who it was for, so nobody picked up.
3. [lower] Until one stormy night, when old Frank couldn't stand it anymore.
4. [very small] "Grandpa?" said a little voice. "Are you still there?"
5. [slow, careful] "He's with the sheep," said Frank. "Tell me everything."
6. [warm] Since then, every evening at six, Frank is early.`,
    board: {
      places: [
        { name: 'the wheat field', looks: 'a wide golden wheat field in the last light of the evening, with one single old red phone booth in the middle, a narrow path that leads to it and an orange sky' },
        { name: 'the porch', looks: 'the wooden porch of an old farmhouse in the evening, with a wooden bench, a small lantern on the wall and a wide golden wheat field behind the railing, with a red phone booth far away in it' },
        { name: 'the field in the storm', looks: 'a wide dark wheat field on a stormy night with heavy rain, with a narrow path through it and one single old red phone booth in the middle, whose small lamp shines yellow' },
        { name: 'the hallway', looks: 'a narrow hallway of an apartment in the evening, with pale blue wallpaper, a small wooden table with an old white phone on it and a small lamp with warm light' },
        { name: 'the phone booth', looks: 'the inside of an old red phone booth at night, with small windows full of raindrops, a black phone on the wall and one small yellow lamp in the ceiling' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the wheat field', who: ['Frank'],
          things: [{ what: 'a black phone', where: 'inside the red phone booth, behind its glass door' }, { what: 'a wooden hay fork', where: 'in one of Frank\'s hands' }],
          start: 'Frank stands on the narrow path in the golden wheat with a wooden hay fork in one hand and stares at the old red phone booth in the middle of the field. Its small lamp is on, and behind its glass door hangs a black phone.',
          action: 'Frank slowly looks to the left and to the right.', end: 'Frank stares at the red phone booth again.',
          size: 'wide', camera: 'push in', why: 'slowly closer, because it calls somebody', feeling: 'suspicious', sound: 'an old phone that rings',
        },
        {
          line: 2, place: 'the porch', who: ['Frank'],
          things: [{ what: 'a white cup', where: 'in both of Frank\'s hands' }],
          start: 'Frank sits on the wooden bench on his porch with a white cup in both hands. He looks over his shoulder at the small red phone booth far away in the wheat, and one of his eyebrows is up.',
          action: 'Frank slowly shakes his head.', end: 'Frank looks into his white cup.',
          size: 'medium', camera: 'still', why: 'he has heard it for years, so nothing has to hurry', feeling: 'puzzled', sound: 'a phone that rings far away',
        },
        {
          line: 3, place: 'the field in the storm', who: ['Frank'],
          things: [{ what: 'a lantern', where: 'in one of Frank\'s hands' }],
          start: 'Frank walks along the narrow path through the dark wheat in the heavy rain, bent forward against the wind. He holds a lantern in one hand and his green cap with the other, and in front of him shines the small yellow lamp of the red phone booth.',
          action: 'Frank takes a few heavy steps towards the phone booth.', end: 'Frank reaches for the door of the phone booth.',
          size: 'wide', camera: 'still', why: 'a lot of dark field, one man and one small light', feeling: 'determined', sound: 'heavy rain',
        },
        {
          line: 4, place: 'the hallway', who: ['Lily'],
          things: [{ what: 'a big white phone receiver', where: 'in both of Lily\'s hands, at her ear' }, { what: 'a small framed photograph of an old man with a straw hat', where: 'on the wall above the small table' }],
          start: 'Lily stands on the tips of her toes at the small wooden table and holds a big white phone receiver to her ear with both hands. She looks up at a small framed photograph of an old man with a straw hat, which hangs on the wall above the table.',
          action: 'Lily presses the receiver closer to her ear.', end: 'Lily listens with big eyes.',
          size: 'medium', camera: 'push in', why: 'closer, because she is the answer', feeling: 'hopeful', sound: 'a clock that ticks',
        },
        {
          line: 5, place: 'the phone booth', who: ['Frank'],
          things: [{ what: 'the heavy black receiver of an old phone', where: 'in one of Frank\'s hands, at his ear' }],
          start: 'Frank stands in the phone booth with the heavy black receiver of an old phone at his ear. Water drips from his green cap, his eyes are wet, and he looks out through the small wet window at the dark field.',
          action: 'Frank closes his eyes for a moment and opens them again.', end: 'Frank smiles a little.',
          size: 'close', camera: 'still', why: 'he decides something in his face, so nothing else moves', feeling: 'touched', sound: 'soft rain on a window',
        },
        {
          line: 6, place: 'the wheat field', who: ['Frank'],
          things: [{ what: 'a golden pocket watch', where: 'in one of Frank\'s hands' }, { what: 'two white sheep', where: 'in the wheat right behind Frank' }],
          start: 'Frank sits on a small wooden stool right beside the red phone booth in the golden evening light and looks at a golden pocket watch in his hand. Two white sheep stand in the wheat right behind him.',
          action: 'Frank looks up from the watch to the red phone booth.', end: 'Frank lays one hand on the door of the phone booth and waits.',
          size: 'medium', camera: 'pull back', why: 'further away, until there is only a field, a phone and somebody who waits for it', feeling: 'happy', sound: 'crickets in the wheat',
        },
      ],
    },
  },
  {
    idea: 'A cinematic 3D film about a museum guard who counts the people in a big old picture every night, and tonight one is missing',
    shape: 'question',
    count: 6,
    story: `Title: From the Front
Who: Arthur = a stout old man with a grey mustache, a dark blue guard's uniform with golden buttons and a dark blue cap
Also: the woman in yellow = a young woman with pinned up red hair, a pale face and a long bright yellow dress with a white lace collar
Question: Every night the guard counts three people in the painting, and tonight there are only two
Search: He checks every door and every window, and all of them are locked
Cost: Then he hears that he is not alone in the dark hall
Answer: The woman from the painting sits on the bench, because in two hundred years she has never seen it from the front
Ending: He turns on every light for her and sits down beside her
Feeling: calm, then eerie, then very tender

1. [quiet, routine] Every night, Arthur counts the people in the painting. Three.
2. [slower] But tonight, there are only two.
3. [low, tense] So he checks every door and window. All of them are locked.
4. [barely a whisper] Then somebody sighs on the bench behind him.
5. [soft, amazed] "Two hundred years in that painting," she says. "I never saw it."
6. [very warm] So he turns on every light, and sits down beside her.`,
    board: {
      places: [
        { name: 'the museum hall', looks: 'a big museum hall at night with high dark red walls, a long wooden bench in the middle, a polished wooden floor and pale blue moonlight from a glass roof' },
        { name: 'the heavy door', looks: 'a high heavy wooden double door with big iron handles in a dark red museum wall at night, with a polished wooden floor in front of it and pale blue moonlight from the left' },
        { name: 'the bright hall', looks: 'a big museum hall with high dark red walls, a long wooden bench in the middle, a polished wooden floor and bright warm light from a row of golden lamps' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the museum hall', who: ['Arthur'],
          things: [{ what: 'a huge painting in a golden frame, with a man with a straw hat, a boy in a blue suit and a lady in a yellow dress on a summer meadow', where: 'on the high dark red wall in front of Arthur' }, { what: 'a flashlight', where: 'in one of Arthur\'s hands' }],
          start: 'Arthur stands in the dark hall in front of a huge painting in a golden frame, seen from behind and a little from the side, and shines his flashlight on it. The painting shows a summer meadow with three painted people: a man with a straw hat, a boy in a blue suit and a lady in a yellow dress between them.',
          action: 'The light of the flashlight moves slowly from one painted face to the next.', end: 'The light rests on the painted lady in the middle.',
          size: 'wide', camera: 'push in', why: 'along his light, so that everybody counts with him', feeling: 'calm', sound: 'slow footsteps on wood',
        },
        {
          line: 2, place: 'the museum hall', who: ['Arthur'],
          things: [{ what: 'a huge painting in a golden frame, with a man with a straw hat and a boy in a blue suit on a summer meadow', where: 'on the high dark red wall behind Arthur' }, { what: 'a flashlight', where: 'in one of Arthur\'s hands' }],
          start: 'Arthur has turned his face to us with two fingers up and stares over our heads with wide eyes. Behind him hangs the huge painting in its golden frame, in the light of his flashlight. It shows a man with a straw hat on the left and a boy in a blue suit on the right, with a wide gap of green grass between them.',
          action: 'Arthur\'s two fingers slowly sink.', end: 'Arthur\'s mouth stands open.',
          size: 'medium', camera: 'still', why: 'his face and the gap behind him belong in one look', feeling: 'confused', sound: 'a man who gasps',
        },
        {
          line: 3, place: 'the heavy door', who: ['Arthur'],
          things: [{ what: 'a big ring of keys', where: 'on Arthur\'s belt' }],
          start: 'Arthur pulls with both hands at a big iron handle of the high heavy door. A big ring of keys hangs on his belt, and he looks back over his shoulder into the dark.',
          action: 'Arthur shakes the big iron handle.', end: 'The heavy door stays shut, and Arthur stands very still.',
          size: 'wide', camera: 'pan left', why: 'from the locked door back into the dark hall', feeling: 'nervous', sound: 'keys that rattle',
        },
        {
          line: 4, place: 'the museum hall', who: ['the woman in yellow', 'Arthur'],
          things: [{ what: 'a flashlight', where: 'in one of Arthur\'s hands, pointed at the floor' }],
          start: 'The woman in yellow sits on the long wooden bench in the pale blue moonlight with her hands in her lap and looks straight ahead. Far behind her in the dark stands Arthur with his flashlight pointed at the floor, and he stares at her back.',
          action: 'The woman in yellow breathes in deeply, and her shoulders sink.', end: 'Her shoulders hang low, and Arthur stands very still behind her.',
          size: 'medium', camera: 'push in', why: 'closer to somebody who should hang on the wall', feeling: 'longing', sound: 'a woman who sighs',
        },
        {
          line: 5, place: 'the museum hall', who: ['the woman in yellow'],
          things: [],
          start: 'The woman in yellow looks up past us with shining eyes, and her lips are a little open. Fine cracks of old paint run over her cheek and over her white lace collar in the pale blue light.',
          action: 'A tear runs slowly over the fine cracks on her cheek.', end: 'The woman in yellow smiles.',
          size: 'close', camera: 'still', why: 'she sees it for the first time, so we give her time', feeling: 'overwhelmed', sound: 'a clock that ticks softly',
        },
        {
          line: 6, place: 'the bright hall', who: ['Arthur', 'the woman in yellow'],
          things: [{ what: 'a huge painting in a golden frame, with a man with a straw hat and a boy in a blue suit on a summer meadow', where: 'on the high dark red wall in front of the bench' }],
          start: 'Arthur and the woman in yellow sit side by side on the long wooden bench in the bright warm light, seen from behind. In front of them hangs the huge painting in its golden frame, with a man with a straw hat, a boy in a blue suit and a wide gap of green grass between them.',
          action: 'Arthur takes off his dark blue cap and lays it on the bench.', end: 'Both of them sit still and look at the painting.',
          size: 'wide', camera: 'pull back', why: 'further away, until the two on the bench look like a painting themselves', feeling: 'peaceful', sound: 'a big switch that clicks',
        },
      ],
    },
  },
  {
    idea: 'A cinematic 3D film about a baker who puts one loaf of bread on the windowsill every morning, until one day it is still there',
    shape: 'question',
    count: 6,
    story: `Title: One Chimney
Who: Oskar = a big round old baker with a white mustache, a white baker's cap and a white apron over a grey sweater
Also: Jakob = a very thin old man with a long white beard, a brown wool cap and an old green coat
Question: For twenty years, somebody has taken one loaf from the windowsill every morning, and today it is still there
Search: He looks over the snowy village, and one single chimney has no smoke
Cost: It is a long way up through the snow, and the stove in the hut is cold
Answer: An old man lives up there, who never dared to say thank you
Ending: On his shelf stand twenty small wooden birds, one for every winter
Feeling: calm, then worried, then very warm

1. [quiet] Every morning, Oskar the baker put one loaf on his windowsill.
2. [calm] And every morning, for twenty years, it was gone.
3. [lower] But today, it was still there.
4. [searching] So he looked over the village. One chimney had no smoke.
5. [breathless, careful] He carried the bread up himself, and lit the old man's stove.
6. [very soft] On the shelf stood twenty wooden birds. One thank-you for every winter.`,
    board: {
      places: [
        { name: 'the bakery window', looks: 'the outside of a small stone bakery on a winter morning before sunrise, with one wide window with warm yellow light, a deep wooden windowsill and a snowy lane beside it' },
        { name: 'the village', looks: 'a small snowy mountain village on a winter morning, with a dozen wooden houses with thick white smoke from their chimneys, one small dark hut high up on the hill behind them and a pale pink sky' },
        { name: 'the hut', looks: 'the inside of a small poor wooden hut on a winter morning, with a black iron stove, a narrow bed with grey blankets, a long wooden shelf on the wall and a small window with pale light' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the bakery window', who: ['Oskar'],
          things: [{ what: 'a round golden loaf of bread', where: 'on the deep wooden windowsill, right in front of Oskar' }],
          start: 'Oskar leans out of the wide window of the bakery and sets a round golden loaf of bread on the deep wooden windowsill. Steam rises from the bread into the cold blue air, and snow lies on the lane.',
          action: 'Oskar lets go of the bread and slowly pulls back his hands.', end: 'The bread lies on the windowsill and steams, and Oskar nods.',
          size: 'wide', camera: 'push in', why: 'slowly closer to the one warm thing in all this blue', feeling: 'friendly', sound: 'a soft wind',
        },
        {
          line: 2, place: 'the bakery window', who: [],
          things: [{ what: 'a few golden crumbs', where: 'on the deep wooden windowsill' }, { what: 'fresh footprints', where: 'in the snow, from the window away along the lane' }],
          start: 'A few golden crumbs lie on the deep wooden windowsill in the warm yellow light of the window. Fresh footprints lead from the window away through the deep snow of the lane.',
          action: 'Snowflakes fall into the fresh footprints.', end: 'The footprints slowly turn white.',
          size: 'medium', camera: 'still', why: 'whoever it was is gone already, so nothing moves but the snow', feeling: 'quiet', sound: 'steps in the snow',
        },
        {
          line: 3, place: 'the bakery window', who: ['Oskar'],
          things: [{ what: 'a round loaf of bread with a thick white cap of snow on it', where: 'on the deep wooden windowsill, in front of the glass' }],
          start: 'A round loaf of bread with a thick white cap of snow on it lies on the deep wooden windowsill. Right behind the glass stands Oskar with one hand on the window and looks down at the bread with a worried face.',
          action: 'Oskar wipes the glass with his hand.', end: 'Oskar looks through the glass at the empty lane.',
          size: 'close', camera: 'push in', why: 'closer, because he understands what this snow means', feeling: 'worried', sound: 'a clock that ticks',
        },
        {
          line: 4, place: 'the village', who: ['Oskar'],
          things: [{ what: 'a round golden loaf of bread', where: 'under one of Oskar\'s arms' }],
          start: 'Oskar stands in the deep snow with a round golden loaf of bread under one arm, seen from behind, and looks up over the white roofs of the village. Thick white smoke rises from the chimneys, and high up on the hill stands one small dark hut.',
          action: 'Oskar slowly turns his head up to the small dark hut.', end: 'Oskar looks up to the small dark hut and pulls the bread closer.',
          size: 'wide', camera: 'pan right', why: 'along all the smoke to the one roof that has none', feeling: 'searching', sound: 'a soft wind over the snow',
        },
        {
          line: 5, place: 'the hut', who: ['Oskar', 'Jakob'],
          things: [{ what: 'a round golden loaf of bread', where: 'on the wooden floor beside Oskar' }],
          start: 'Oskar kneels in front of the black iron stove with snow on his shoulders and holds a burning match to the wood in it. A round golden loaf of bread lies on the wooden floor beside him. Behind him Jakob lies in the narrow bed under the grey blankets and looks at him with tired eyes.',
          action: 'The wood in the stove catches fire.', end: 'Warm orange light fills the small hut.',
          size: 'medium', camera: 'still', why: 'the fire, the bread and the old man belong in one look', feeling: 'careful', sound: 'a fire that crackles',
        },
        {
          line: 6, place: 'the hut', who: ['Oskar', 'Jakob'],
          things: [{ what: 'a long row of small carved wooden birds', where: 'on the long wooden shelf, in front of Oskar' }, { what: 'one small carved wooden bird', where: 'in one of Oskar\'s big hands' }],
          start: 'Oskar stands in front of the long wooden shelf in the warm orange light and holds one small carved wooden bird in his big hand. A long row of small carved wooden birds stands on the shelf in front of him. Jakob sits in the narrow bed behind him with a piece of bread in both hands and smiles shyly.',
          action: 'Oskar slowly turns the small wooden bird in his hand.', end: 'Oskar looks over at Jakob with wet eyes.',
          size: 'wide', camera: 'pull back', why: 'further away, until the whole row of birds is in the picture', feeling: 'touched', sound: 'a fire that crackles softly',
        },
      ],
    },
  },
  {
    idea: 'A cinematic 3D film about a mailman who carries one letter for eleven years, because the house it belongs to is not built yet',
    shape: 'question',
    count: 6,
    story: `Title: Number Twelve
Who: Anton = a tall thin mailman with a grey mustache, a dark blue uniform, a dark blue cap and a brown leather bag
Also: Emma = a young woman with curly red hair, freckles, a white T-shirt and green overalls
Question: The mailman carries a letter for a house that does not exist
Search: For eleven years he looks for number twelve, and there is only a meadow
Cost: The old woman who wrote it told him to be patient, and she can't be asked any more
Answer: One spring, a young woman builds a house there, with a red door
Ending: The letter is from her grandmother, who always knew that she would
Feeling: dry and patient, then very warm

1. [dry, patient] For eleven years, Anton the mailman carried the same letter.
2. [flat] Because it was for number twelve. And there was no number twelve.
3. [warm, like an old woman] "Just be patient," said the old woman who wrote it.
4. [surprised] Then one spring, somebody put up a red door.
5. [slower] The letter was only one sentence long.
6. [very soft] "I knew you'd build it one day. Love, Grandma."`,
    board: {
      places: [
        { name: 'the meadow', looks: 'a quiet village street on a sunny summer morning, with a small yellow house on the left, a small blue house on the right and a wide green meadow with high grass and white daisies between the two houses' },
        { name: 'the white meadow', looks: 'a quiet village street on a grey winter morning in deep snow, with a small yellow house on the left, a small blue house on the right and a wide white meadow between the two houses' },
        { name: 'the red door', looks: 'a quiet village street on a sunny spring morning, with a small yellow house on the left, a small blue house on the right and a new small wooden house with a bright red front door between them' },
      ],
      others: [
        { name: 'the old woman', looks: 'a tiny old woman with curly white hair, freckles, a light green dress and a grey shawl' },
        { name: 'the little girl', looks: 'a girl of six with curly red hair, freckles and a yellow dress' },
      ],
      scenes: [
        {
          line: 1, place: 'the meadow', who: ['Anton'],
          things: [{ what: LETTER, where: 'in one of Anton\'s hands' }],
          start: `Anton stands on the village street in front of the wide green meadow between the yellow house and the blue house. He holds ${LETTER} in one hand and looks from the letter to the high grass.`,
          action: 'Anton looks to the left and to the right.', end: 'Anton scratches his head under his dark blue cap.',
          size: 'wide', camera: 'push in', why: 'closer to somebody who looks for a house and finds daisies', feeling: 'puzzled', sound: 'birds in the morning',
        },
        {
          line: 2, place: 'the white meadow', who: ['Anton'],
          things: [{ what: LETTER, where: 'in one of Anton\'s hands' }],
          start: `Anton stands at the same place in the deep snow, with snow on his dark blue cap and on his shoulders. He holds ${LETTER} in one hand and looks patiently at the wide white meadow.`,
          action: 'Anton shakes the snow from the letter.', end: 'Anton puts the letter back into his brown leather bag.',
          size: 'medium', camera: 'still', why: 'the same man and the same letter, only the year is another one', feeling: 'patient', sound: 'steps in the snow',
        },
        {
          line: 3, place: 'the meadow', who: ['the old woman', 'the little girl'],
          things: [{ what: 'a white letter', where: 'in both hands of the old woman' }, { what: 'a tiny house of wooden blocks with a red door', where: 'in the high grass in front of the little girl' }],
          start: 'The old woman stands at the edge of the meadow with a sly smile and holds a white letter in both hands. Behind her the little girl kneels in the high grass and builds a tiny house of wooden blocks with a red door.',
          action: 'The old woman taps on the white letter with one finger.', end: 'The old woman smiles and winks.',
          size: 'medium', camera: 'still', why: 'the answer is behind her the whole time, so nothing may distract from it', feeling: 'sly', sound: 'birds in the grass',
        },
        {
          line: 4, place: 'the red door', who: ['Emma', 'Anton'],
          things: [{ what: 'a bright red front door', where: 'in both of Emma\'s hands, half in the frame of the new wooden house' }],
          start: 'Emma pushes a bright red front door into the frame of the new small wooden house with both hands. Anton stands on the street in front of her with his mouth open and one hand on his brown leather bag.',
          action: 'Emma pushes the red door into its frame.', end: 'The red door stands in its frame, and Emma wipes her forehead.',
          size: 'wide', camera: 'still', why: 'the whole street, and at last there is something in the gap', feeling: 'amazed', sound: 'a hammer on wood',
        },
        {
          line: 5, place: 'the red door', who: ['Emma'],
          things: [{ what: LETTER, where: 'open in both of Emma\'s hands' }],
          start: `Emma stands in front of the bright red door and holds ${LETTER} open in both hands. Small wood chips hang in her curly red hair, and her lips are a little open.`,
          action: 'Emma\'s hands begin to tremble.', end: 'Emma presses the letter against her chest.',
          size: 'close', camera: 'still', why: 'we read it in her face, so nothing else moves', feeling: 'touched', sound: 'paper that rustles',
        },
        {
          line: 6, place: 'the red door', who: ['Emma', 'Anton'],
          things: [{ what: 'a tiny old house of wooden blocks with a red door', where: 'on the step between Emma and Anton' }],
          start: 'Emma and Anton sit side by side on the step in front of the bright red door. Emma holds the letter against her chest and laughs with tears in her eyes, and a tiny old house of wooden blocks with a red door stands on the step between them.',
          action: 'Emma leans her head against the red door.', end: 'Emma closes her eyes, and Anton smiles under his grey mustache.',
          size: 'medium', camera: 'pull back', why: 'further away, until number twelve stands there as if it had never been missing', feeling: 'happy', sound: 'birds in the morning',
        },
      ],
    },
  },
];
