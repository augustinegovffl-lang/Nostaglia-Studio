// Finished stories for Cinematic Shorts, see ready.js.
export default [
  {
    idea: 'A cinematic 3D film about two old toys in a cold greenhouse, who wait for the girl who once left them there',
    shape: 'last',
    count: 6,
    story: `Title: Right Back
Who: Kiln = a small old toy stove of worn red clay with rounded edges, a cream coloured lid, a short black chimney, two big round eyes, a round brass window with black bars as a mouth, thin black arms and black boots
Also: Brook = a small old toy fish bowl of thick round glass, half full of green water, with a silver rim, two big round eyes, a yellow wooden belt, thin black arms and pink boots
Also: Ada = a young woman with short dark hair, a long dark green coat and a red scarf
Always: Every night for eleven winters, Kiln has kept his fire burning in the window, so that the girl finds the way back to them
Last: There is nothing left that he could burn
Cost: His fire goes out, and Brook's water begins to freeze
Gift: They burn the paper boat that the girl once folded for them, and its light is so bright that somebody outside sees it
Ending: The door opens, and she says sorry for being late
Feeling: warm, with a small lump in the throat

1. [quiet, very close] She said, "I'll be right back." That was eleven winters ago.
2. [warm, patient] So every night, Kiln the stove kept a light on.
3. [lower] Tonight, there was nothing left to burn.
4. [very quiet] The fire went out. And Brook, the fish bowl, began to freeze.
5. [barely a whisper] So they burned the paper boat that she had folded.
6. [soft, almost a smile] And then the door opened. She said, "Sorry I'm late."`,
    board: {
      places: [
        { name: 'the window', looks: 'a long old wooden table right behind the tall iron-framed windows of an old greenhouse at night, with frost in the corners of the glass, dry vines along the iron and deep blue moonlight from outside' },
        { name: 'the open door', looks: 'the inside of an old greenhouse at night, with a long old wooden table in front and a wide open glass door behind it, through which snow blows in from a deep blue night' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the window', who: ['Kiln', 'Brook'],
          things: [{ what: 'a small white paper boat', where: 'on the water inside Brook' }, { what: 'a small warm fire', where: 'behind the bars of Kiln\'s round window' }],
          start: 'Seen from outside through the tall frosty window, Kiln and Brook stand close together on the long wooden table and look out into the night. They are small, and everything around them is dark blue. A small warm fire behind the bars of Kiln\'s round window is the only light. A small white paper boat floats on the water inside Brook.',
          action: 'Snow falls slowly past the window, and the small fire flickers.', end: 'Kiln and Brook still look out of the window.',
          size: 'wide', camera: 'push in', why: 'we come closer to the only light in the dark, as she once will', feeling: 'patient', sound: 'wind around an old glass house',
        },
        {
          line: 2, place: 'the window', who: ['Kiln'],
          things: [{ what: 'a thin dry twig', where: 'half between the bars of Kiln\'s round window' }, { what: 'a clay flowerpot with a few dry twigs', where: 'on the table behind Kiln' }],
          start: 'Kiln stands on the wooden table and pushes one thin dry twig with both hands between the bars of his own round window, into the small fire behind them. The warm light of the fire lies on his face and on the wood. A clay flowerpot with a few dry twigs stands behind him.',
          action: 'The twig slides in between the bars, and the fire glows brighter.', end: 'The twig is gone, and warm light lies on the frosty glass behind him.',
          size: 'close', camera: 'still', why: 'after the big dark house we see his small hands and his fire', feeling: 'caring', sound: 'a small fire that crackles',
        },
        {
          line: 3, place: 'the window', who: ['Kiln'],
          things: [{ what: 'an empty clay flowerpot', where: 'on its side in front of Kiln' }],
          start: 'Kiln bends over an empty clay flowerpot that lies on its side on the wooden table, and looks into it. Behind the bars of his round window there is only a weak red glow, and the table around him is nearly dark.',
          action: 'Kiln lifts the flowerpot and shakes it, and only a little dust falls out.', end: 'The flowerpot is empty, and Kiln lowers it.',
          size: 'medium', camera: 'still', why: 'the empty pot and the weak glow belong in one look', feeling: 'worried', sound: 'a clay pot on wood',
        },
        {
          line: 4, place: 'the window', who: ['Brook'],
          things: [{ what: 'a small white paper boat', where: 'stuck in the ice on top of Brook\'s water' }],
          start: 'Brook stands alone in cold blue moonlight and wraps both arms around herself. Thin white ice covers the top of her water, and a small white paper boat is stuck in it.',
          action: 'White frost creeps slowly down over the round glass.', end: 'Brook\'s eyes are half closed.',
          size: 'close', camera: 'push in', why: 'closer, because now it is about her', feeling: 'cold and brave', sound: 'ice that creaks softly',
        },
        {
          line: 5, place: 'the window', who: ['Kiln', 'Brook'],
          things: [{ what: 'a small white paper boat', where: 'in both of Brook\'s hands, right in front of Kiln\'s round window' }],
          start: 'Brook holds a small white paper boat with both hands right in front of Kiln\'s round window. Kiln looks at the boat with wide eyes. One last red spark glows behind the bars, and everything else is dark blue.',
          action: 'One corner of the paper boat begins to burn, and warm light grows on both of their faces.', end: 'Bright warm light shines out of Kiln\'s round window.',
          size: 'close', camera: 'still', why: 'nothing may move here but the small flame', feeling: 'moved, with wide eyes', sound: 'paper that catches fire',
        },
        {
          line: 6, place: 'the open door', who: ['Ada', 'Brook'],
          things: [{ what: 'a small red ship of folded paper', where: 'between two of Ada\'s fingers, above Brook\'s water' }],
          start: 'Ada kneels at the long wooden table with snow on her shoulders and her face close to Brook, and smiles with wet eyes. Between two fingers she holds a small red ship of folded paper above Brook\'s water. Warm firelight from the left lies on both of them. Behind her the glass door stands wide open, and snow blows in from the deep blue night.',
          action: 'Ada sets the red paper ship down on the water, and Brook\'s eyes open wide.', end: 'The red paper ship floats on Brook\'s water, and Ada smiles.',
          size: 'medium', camera: 'pull back', why: 'we leave them alone in the only warm light of the night', feeling: 'a warm smile and wet eyes', sound: 'wind through an open door',
        },
      ],
    },
  },
  {
    idea: 'A cinematic 3D film about a lighthouse keeper and a light that answers him from an island where nobody lives',
    shape: 'question',
    count: 6,
    story: `Title: Somebody Answers
Who: Emil = an old man with a short white beard, kind tired eyes, a dark blue knitted sweater, a black wool cap and brown trousers
Also: Rosa = a small old woman with a long grey braid, a friendly wrinkled face and a yellow raincoat
Question: Every night, a light blinks back at Emil from an island where nobody lives
Search: He has asked every captain who came past, and all of them say that the island is empty
Cost: It is his last night in the lighthouse, so he rows over in a storm and loses both oars
Answer: It is only his own light, which shines back from the window of an old house
Ending: The window was always clean, because Rosa wiped it every single day
Feeling: lonely, and then not any more

1. [quiet, very close] Every night, somebody on the empty island blinked back at Emil.
2. [patient, dry] He asked every captain. Nobody lives there, they said.
3. [lower] Then came his last night in the lighthouse.
4. [breathless, low] So he rowed over in the storm, and lost both oars.
5. [barely a whisper] It was only his own light, in an old window.
6. [soft, almost a smile] But somebody had wiped that window clean, every single day.`,
    board: {
      places: [
        { name: 'the wooden dock', looks: 'a small wooden dock on a rock at the foot of a tall white lighthouse at night, with a calm dark sea all around it and one flat black island far away on the horizon under a deep blue sky, lit by the soft light of the lighthouse from above' },
        { name: 'the stormy sea', looks: 'a dark sea in a storm at night, with high waves, heavy rain and deep blue clouds, and the small white light of a lighthouse far away on the horizon' },
        { name: 'the old house', looks: 'the front of a small old stone house on a grassy island at night, with one big clean window beside a low wooden door, long grass that bends in the wind, and pale blue moonlight from the left' },
      ],
      others: [{ name: 'the captain', looks: 'a broad man with a red nose, a grey moustache, a white captain\'s cap and a dark coat' }],
      scenes: [
        {
          line: 1, place: 'the wooden dock', who: ['Emil'],
          things: [{ what: 'one tiny warm light', where: 'on the flat black island on the horizon' }],
          start: 'Emil stands alone at the end of the small wooden dock and looks out over the calm dark sea, seen from behind and a little from the side. Far away on the horizon lies a flat black island, and one tiny warm light shines on it.',
          action: 'The soft beam of the lighthouse sweeps over the sea, and the tiny light on the island blinks.', end: 'The tiny light shines again, and Emil\'s hand is raised towards it.',
          size: 'wide', camera: 'push in', why: 'closer to the one light that answers him', feeling: 'lonely', sound: 'calm waves on a rock',
        },
        {
          line: 2, place: 'the wooden dock', who: ['Emil', 'the captain'],
          things: [{ what: 'a small fishing boat with a lantern', where: 'in the water beside the wooden dock' }],
          start: 'The captain leans over the side of his small fishing boat beside the wooden dock and looks at Emil with raised eyebrows. Emil stands on the wood in front of him and points out over the dark sea with one arm. The lantern on the boat lights both of their faces.',
          action: 'The captain slowly shakes his head.', end: 'Emil\'s arm sinks, and the captain looks at him with pity.',
          size: 'medium', camera: 'still', why: 'the two faces say everything', feeling: 'hopeful', sound: 'water that laps against a wooden boat',
        },
        {
          line: 3, place: 'the wooden dock', who: ['Emil'],
          things: [{ what: 'a ring with big old keys', where: 'in both of Emil\'s hands' }, { what: 'an old brown suitcase', where: 'under Emil, who sits on it' }],
          start: 'Emil sits on an old brown suitcase on the wooden dock and holds a ring with big old keys in both hands. The first drops of rain shine on his black wool cap, and he looks down at the keys.',
          action: 'Emil closes his fingers around the keys and looks up over the sea.', end: 'Emil\'s eyes rest on the tiny light far away.',
          size: 'close', camera: 'push in', why: 'closer, because he decides something', feeling: 'sad', sound: 'old keys that clink',
        },
        {
          line: 4, place: 'the stormy sea', who: ['Emil'],
          things: [{ what: 'a small wooden rowboat', where: 'around Emil, between two high waves' }, { what: 'a long wooden oar', where: 'on the water, out of Emil\'s reach' }],
          start: 'Emil kneels in a small wooden rowboat between two high dark waves and stretches one arm out towards a long wooden oar that floats out of his reach. Rain runs down his face, and far behind him shines the small white light of the lighthouse.',
          action: 'A high wave lifts the rowboat and carries the oar away.', end: 'The oar is far from the boat, and Emil holds on to the edge with both hands.',
          size: 'wide', camera: 'still', why: 'he has to be small in all this water', feeling: 'afraid', sound: 'a strong storm wind over the sea',
        },
        {
          line: 5, place: 'the old house', who: ['Emil'],
          things: [{ what: 'a small white light', where: 'in the clean glass of the big window, right in front of Emil' }],
          start: 'Emil stands dripping wet right in front of the big window of the old stone house. In the clean glass shines a small white light like a star, and its glow lies on his tired face and his wet white beard.',
          action: 'The small white light in the glass slowly fades, and Emil\'s shoulders sink.', end: 'The glass is dark, and Emil\'s head is lowered.',
          size: 'medium', camera: 'push in', why: 'closer, because now he understands', feeling: 'tired and lost', sound: 'wind in long grass',
        },
        {
          line: 6, place: 'the old house', who: ['Rosa', 'Emil'],
          things: [{ what: 'a white cloth', where: 'in Rosa\'s hand' }],
          start: 'Rosa stands in the open low door of the old stone house beside the big window, holds a white cloth in one hand and looks at Emil with a shy smile. Emil stands in front of the window and has turned his face to her, with wide wet eyes. Warm light from inside the house falls on both of them.',
          action: 'Rosa lifts the white cloth a little, and Emil begins to smile.', end: 'Both of them smile, and the window shines between them.',
          size: 'wide', camera: 'pull back', why: 'we leave the two of them alone with their light', feeling: 'shy and warm', sound: 'a wooden door that creaks softly',
        },
      ],
    },
  },
  {
    idea: 'A cinematic 3D film about a girl who sends a paper boat down the river every morning, with a question inside',
    shape: 'question',
    count: 6,
    story: `Title: Forty Boats
Who: Mia = a girl of ten with two short dark braids, freckles, a yellow cardigan, blue jeans and blue rubber boots
Question: Every morning Mia puts a paper boat into the river, and inside it asks: is anybody there?
Search: She has sent forty boats, and not one answer has come back
Cost: It is the last day of summer, and she has to leave
Answer: Somebody on the other side of the river has found every single one
Ending: A blue boat tells her to look up, and there he stands with all forty
Feeling: lonely, and then wide awake with joy

1. [soft, very close] Every morning, Mia put a small paper boat into the river.
2. [like a secret] Inside each one, she wrote the same question. Is anybody there?
3. [lower] She sent forty boats. Nobody ever answered.
4. [quiet, heavy] Then came the last day of summer, and her last boat.
5. [surprised, soft] But a blue boat was already waiting there. It wasn't hers.
6. [barely a whisper, then warm] Inside it said: I have all forty. Look up.`,
    board: {
      places: [
        { name: 'the river bank', looks: 'a quiet bend of a slow green river early in the morning, with a flat grassy bank and smooth round stones in front, thin white mist over the water, a grassy bank with tall dark trees on the other side and soft golden light from the left' },
      ],
      others: [{ name: 'the boy', looks: 'a boy of ten with curly red hair, a green raincoat and brown boots' }],
      scenes: [
        {
          line: 1, place: 'the river bank', who: ['Mia'],
          things: [{ what: 'a small white paper boat', where: 'in both of Mia\'s hands, just above the green water' }],
          start: 'Mia kneels on the smooth round stones at the edge of the slow green river and holds a small white paper boat just above the water with both hands. She looks at it very seriously.',
          action: 'Mia sets the white paper boat on the water and lets go of it.', end: 'The white paper boat floats away from Mia\'s open hands.',
          size: 'medium', camera: 'still', why: 'the small boat has to do all the moving', feeling: 'serious', sound: 'a small river',
        },
        {
          line: 2, place: 'the river bank', who: ['Mia'],
          things: [{ what: 'a sheet of white paper', where: 'on Mia\'s knee' }, { what: 'a short red pencil', where: 'in Mia\'s hand' }],
          start: 'Mia sits in the grass of the river bank with a sheet of white paper on her knee and writes on it with a short red pencil. Her head is bent low, and the tip of her tongue shows between her lips.',
          action: 'Mia writes, stops and looks up over the river.', end: 'The red pencil rests on the paper, and Mia looks across the water.',
          size: 'close', camera: 'push in', why: 'closer, because it is her secret', feeling: 'hopeful', sound: 'a pencil that writes',
        },
        {
          line: 3, place: 'the river bank', who: ['Mia'],
          things: [],
          start: 'Mia stands alone on the grassy bank with one hand above her eyes and looks down the long slow green river. Thin white mist lies on the water in front of her.',
          action: 'Mia\'s hand sinks slowly from her eyes.', end: 'Mia\'s arms hang down, and the mist drifts past her.',
          size: 'wide', camera: 'pull back', why: 'the river gets bigger and she gets smaller', feeling: 'lonely', sound: 'a soft wind in the leaves',
        },
        {
          line: 4, place: 'the river bank', who: ['Mia'],
          things: [{ what: 'a small brown suitcase', where: 'in the grass beside Mia' }, { what: 'a small white paper boat', where: 'in both of Mia\'s hands' }, { what: 'yellow leaves', where: 'on the grass around her' }],
          start: 'Mia stands on the grassy bank beside a small brown suitcase and holds a small white paper boat against her yellow cardigan with both hands. Yellow leaves lie on the grass around her, and she looks down at the boat.',
          action: 'A yellow leaf falls past Mia onto the suitcase.', end: 'Mia still holds the white paper boat and looks at the leaf.',
          size: 'medium', camera: 'still', why: 'nobody wants this morning to go on', feeling: 'sad', sound: 'leaves that rustle',
        },
        {
          line: 5, place: 'the river bank', who: ['Mia'],
          things: [{ what: 'a small blue paper boat', where: 'between two smooth stones at the edge of the water, in front of Mia\'s blue rubber boots' }],
          start: 'A small blue paper boat lies between two smooth stones at the edge of the green water. Mia crouches in front of it in her blue rubber boots, stretches out one hand and looks at it with wide eyes and an open mouth.',
          action: 'Mia lifts the small blue paper boat out of the water with two fingers.', end: 'The blue paper boat lies on Mia\'s open hand, and a drop falls from it.',
          size: 'close', camera: 'push in', why: 'closer, because this one is not hers', feeling: 'startled', sound: 'water that laps against stones',
        },
        {
          line: 6, place: 'the river bank', who: ['Mia', 'the boy'],
          things: [{ what: 'a sheet of blue paper', where: 'in Mia\'s hands' }, { what: 'a long row of small white paper boats', where: 'in the grass in front of the boy, on the other side of the river' }],
          start: 'Mia stands at the edge of the river, seen from behind and a little from the side, with a sheet of blue paper in both hands, and looks across the green water. On the other side of the river stands the boy with one arm raised, and in the grass in front of him stands a long row of small white paper boats.',
          action: 'The boy waves with his whole arm, and Mia lifts the blue paper high above her head.', end: 'Both of them wave, and the green river flows between them.',
          size: 'wide', camera: 'still', why: 'both sides of the river in one picture, for the first time', feeling: 'wide awake with joy', sound: 'morning birds',
        },
      ],
    },
  },
  {
    idea: 'A cinematic 3D film about an old station master at a small station where no train has stopped for twenty years',
    shape: 'last',
    count: 6,
    story: `Title: The Lamp
Who: Otto = an old man with a round belly, a white moustache, a dark blue uniform with brass buttons and a red cap
Always: For twenty years, no train has stopped at Otto's station, but every evening he lights its lamp
Last: A letter comes, and tomorrow they take the lamp away
Cost: He lights it for the last time and takes off his cap, all alone
Gift: The night train stops, because everybody on it has known this light for years
Ending: At every window of the train, somebody waves to him
Feeling: quiet and proud, and then overwhelmed

1. [dry, quiet] No train had stopped at Otto's station for twenty years.
2. [patient, warm] But every evening, he swept the platform and lit the lamp.
3. [lower] Then a letter came. Tomorrow, they would take the lamp away.
4. [very quiet] So he lit it one last time, and took off his cap.
5. [surprised, breathless] But the night train got slower. And slower. And stopped.
6. [soft, warm] Everybody on board had looked for his light. Every night, for years.`,
    board: {
      places: [
        { name: 'the small station', looks: 'a small lonely railway station on a wide dark plain at dusk, with one narrow stone platform, a small brick house with a green door, a wooden bench, one tall black iron lamp post and a single railway track that runs along the platform, under a deep blue sky' },
      ],
      others: [{ name: 'the passengers', looks: 'about ten very different people in warm coats: an old woman with a white hat, a young soldier, a mother with a small child, a man with a big beard and a girl with a red scarf' }],
      scenes: [
        {
          line: 1, place: 'the small station', who: ['Otto'],
          things: [{ what: 'a long dark train with dark windows', where: 'on the track beside the platform, right behind Otto' }],
          start: 'Otto stands very straight on the narrow stone platform with one hand at his red cap. Right behind him a long dark train rushes past, and his blue coat flutters in its wind.',
          action: 'The long dark train rushes past behind Otto and is gone.', end: 'The track is empty, and Otto\'s hand is still at his cap.',
          size: 'wide', camera: 'still', why: 'everything rushes past, and only he stays', feeling: 'proud', sound: 'a train that rushes past',
        },
        {
          line: 2, place: 'the small station', who: ['Otto'],
          things: [{ what: 'an old wooden broom', where: 'under Otto\'s arm' }, { what: 'a tall black iron lamp post', where: 'right beside Otto' }],
          start: 'Otto stands on the narrow platform beside the tall black iron lamp post with an old wooden broom under one arm, and stretches his other hand up to the lamp.',
          action: 'The lamp begins to glow, and warm light falls on Otto\'s face.', end: 'The lamp shines warm, and Otto smiles up at it.',
          size: 'medium', camera: 'tilt up', why: 'from the old man up to his light', feeling: 'content', sound: 'a broom that brushes over stone',
        },
        {
          line: 3, place: 'the small station', who: ['Otto'],
          things: [{ what: 'a white letter', where: 'in both of Otto\'s hands' }, { what: 'a wooden bench', where: 'under Otto' }],
          start: 'Otto sits on the wooden bench on the platform and holds a white letter in both hands, close to his face. His red cap has slipped a little, and his white moustache trembles.',
          action: 'Otto\'s hands with the white letter sink into his lap.', end: 'The letter lies in Otto\'s lap, and he looks at the lamp.',
          size: 'close', camera: 'push in', why: 'closer, because the letter says it all and his face says it better', feeling: 'hurt', sound: 'paper that rustles',
        },
        {
          line: 4, place: 'the small station', who: ['Otto'],
          things: [{ what: 'a red cap', where: 'in both of Otto\'s hands, against his chest' }, { what: 'the glowing lamp', where: 'above Otto on its tall black post' }],
          start: 'Otto stands under the glowing lamp with a bare head and thin white hair, holds his red cap against his chest with both hands and looks up into the warm light. All around him the plain is dark.',
          action: 'Otto closes his eyes, and the warm light lies on his face.', end: 'Otto\'s eyes are closed, and his fingers hold the red cap tight.',
          size: 'medium', camera: 'still', why: 'a goodbye needs a still camera', feeling: 'solemn', sound: 'a soft wind over open land',
        },
        {
          line: 5, place: 'the small station', who: ['Otto'],
          things: [{ what: 'a long night train with a row of warm yellow windows', where: 'on the track beside the platform' }],
          start: 'Otto stands on the platform under the glowing lamp, seen from behind and a little from the side, with his red cap in one hand. Along the platform a long night train with a row of warm yellow windows rolls in very slowly, and its light falls on the stone.',
          action: 'The long night train rolls slower and slower until it stands still.', end: 'The night train stands still, and its yellow light lies on Otto.',
          size: 'wide', camera: 'still', why: 'the train is huge, and it stops for one small man', feeling: 'disbelieving', sound: 'a slow train',
        },
        {
          line: 6, place: 'the small station', who: ['the passengers', 'Otto'],
          things: [{ what: 'a long night train with open warm yellow windows', where: 'beside the platform, with the passengers at its windows' }, { what: 'a red cap', where: 'in Otto\'s raised hand' }],
          start: 'The passengers lean out of the open warm yellow windows of the long night train, one beside the other, and wave. Otto stands on the platform in front of them, small, with wet eyes, and lifts his red cap up to them.',
          action: 'The passengers wave, and Otto waves back with his red cap.', end: 'Otto\'s red cap is high in the air, and everybody still waves.',
          size: 'wide', camera: 'pull back', why: 'further back, until all of them fit into the picture', feeling: 'overwhelmed', sound: 'people who cheer behind windows',
        },
      ],
    },
  },
  {
    idea: 'A cinematic short about an old lighthouse keeper who turns on the light one last time, while a storm rolls in',
    shape: 'last',
    count: 6,
    story: `Title: One for the Gull
Who: Henry = a thin old man with a short white beard, round glasses, a grey wool cap, a thick dark green sweater and brown trousers
Also: the gull = a big white seagull with light grey wings, a yellow beak and one black feather that stands up on its head
Always: Every evening for thirty years, Henry has turned on the light, and the same seagull has stolen his sandwich
Last: This is his last evening in the lighthouse, so he makes two sandwiches
Cost: The storm comes, and the gull does not
Gift: He leaves his door open for her all night, and in the morning she sits on his suitcase
Ending: This time, she has brought him a sandwich
Feeling: dry and a little lonely, and then warm

1. [dry, quiet] For thirty years, the same seagull stole Henry's sandwich.
2. [patient, warm] She came every evening, right when he turned on the light.
3. [lower] Tonight was the last time. So he made two.
4. [quiet, worried] But then the storm came, and the gull didn't.
5. [very quiet] So he left his door open, all night long.
6. [barely a whisper, then warm] In the morning, she sat on his suitcase. She'd brought him one.`,
    board: {
      places: [
        { name: 'the terrace', looks: 'the small terrace of a white lighthouse high above the sea in the evening, with a low white wall and a small wooden stool in front of it on the left, the round glass top of the lighthouse with its black iron railing behind it, a wide dark grey sea on the right and a pale orange sky' },
        { name: 'the lamp room', looks: 'the small round room at the top of an old lighthouse in the evening, with a huge old glass lamp in the middle, tall dark windows all around it and a black iron railing outside the windows' },
        { name: 'the hallway at night', looks: 'a narrow hallway of an old lighthouse at night, with white walls, a grey stone floor, a small oil lamp on the wall and a red wooden front door at the end that stands wide open to the black rain outside' },
        { name: 'the hallway in the morning', looks: 'a narrow hallway of an old lighthouse on a clear morning, with white walls, a grey stone floor and a red wooden front door at the end that stands wide open, with golden light from outside and a calm blue sea behind it' },
      ],
      others: [],
      scenes: [
        {
          line: 1, place: 'the terrace', who: ['Henry', 'the gull'],
          things: [{ what: 'a sandwich of white bread', where: 'in the yellow beak of the gull' }],
          start: 'Henry sits on the small wooden stool and still holds one empty hand in front of his open mouth. Right beside him, the gull flies away over the sea with wide open wings and a sandwich of white bread in its yellow beak.',
          action: 'The gull beats its wings and flies away with the sandwich.', end: 'Henry looks after the gull and slowly closes his mouth.',
          size: 'wide', camera: 'still', why: 'the thief, the sea and an old man who knows it already', feeling: 'tired and used to it', sound: 'a seagull that calls',
        },
        {
          line: 2, place: 'the lamp room', who: ['Henry', 'the gull'],
          things: [{ what: 'a big brass lever', where: 'on the iron frame of the huge glass lamp' }],
          start: 'Henry stands beside the huge old glass lamp with one hand on a big brass lever, and the lamp begins to glow warm yellow. Outside, right behind the window, the gull sits on the black railing and looks in at him.',
          action: 'Henry pulls the brass lever down, and the lamp shines brighter.', end: 'Warm yellow light lies on Henry and on the gull.',
          size: 'medium', camera: 'push in', why: 'closer to the two of them, because nobody else is up here', feeling: 'calm', sound: 'a big switch that clicks',
        },
        {
          line: 3, place: 'the lamp room', who: ['Henry'],
          things: [{ what: 'a small white plate with two sandwiches of white bread', where: 'on Henry\'s knees' }],
          start: 'Henry sits on a small wooden stool in the warm yellow light of the lamp, with a small white plate on his knees. Two sandwiches of white bread lie on it side by side. He looks up from the plate to the window, and heavy dark clouds stand behind the black railing outside.',
          action: 'Henry pushes one of the two sandwiches to the edge of the plate.', end: 'Henry holds the plate with both hands and waits.',
          size: 'close', camera: 'still', why: 'two sandwiches, and only one old man', feeling: 'hopeful', sound: 'a soft wind over the water',
        },
        {
          line: 4, place: 'the lamp room', who: ['Henry'],
          things: [{ what: 'a small white plate with two sandwiches of white bread', where: 'in Henry\'s left hand' }],
          start: 'Heavy rain runs down the tall dark windows. Henry stands close to the glass with one hand flat against it, holds the small white plate with the two sandwiches in his other hand and searches the black rain outside with his eyes.',
          action: 'Henry wipes the window with his hand and looks out again.', end: 'Henry stands still at the window, and black rain runs down the glass.',
          size: 'medium', camera: 'push in', why: 'closer to the dark window that stays empty', feeling: 'worried', sound: 'a storm with heavy rain',
        },
        {
          line: 5, place: 'the hallway at night', who: ['Henry'],
          things: [{ what: 'an old brown suitcase', where: 'on the stone floor beside his chair' }, { what: 'a small white plate with two sandwiches of white bread', where: 'on the stone floor in front of the open door' }],
          start: 'Henry sits on a wooden chair in the narrow hallway with a grey blanket over his knees, and his head has sunk onto his chest. An old brown suitcase stands beside his chair. In front of him, the red door stands wide open to the black rain, and the small white plate waits on the floor before it.',
          action: 'The small flame of the oil lamp flickers in the wind, and Henry sleeps on.', end: 'The red door still stands wide open.',
          size: 'wide', camera: 'still', why: 'an open door in a storm needs a lot of dark around it', feeling: 'exhausted', sound: 'heavy rain outside',
        },
        {
          line: 6, place: 'the hallway in the morning', who: ['Henry', 'the gull'],
          things: [{ what: 'an old brown suitcase', where: 'on the stone floor, under the gull' }, { what: 'a sandwich of white bread', where: 'in the yellow beak of the gull' }],
          start: 'The gull stands on the old brown suitcase in the golden light from the open door, with a sandwich of white bread in its yellow beak. Right behind the suitcase, Henry sits on his wooden chair with the grey blanket over his knees and looks at the gull with wide eyes.',
          action: 'The gull stretches its neck and holds the sandwich out to Henry.', end: 'Henry reaches out his hand for the sandwich and smiles.',
          size: 'medium', camera: 'pull back', why: 'further away, until the open door and the sea are in it too', feeling: 'touched', sound: 'soft waves, and a seagull',
        },
      ],
    },
  },
];
