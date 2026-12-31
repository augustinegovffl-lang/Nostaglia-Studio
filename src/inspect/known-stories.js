// Stories that somebody knows, to find out how well Gemma judges one. The good ones are the finished stories that come with the app, see
// src/production/ready.js. These here are the bad ones. In most of them the same people and the same things are seen as in a finished story, only
// that nobody wants anything, nothing goes wrong and nothing follows from anything. That is how a video fails that has nice pictures and no plot.
const WITHOUT_A_PLOT = {
  cartoon: [
    ['The swimming pool opens in the morning.', 'Norbert the penguin sits on the tall chair.', 'The water is blue and very calm.', 'Norbert looks at the slide next to the pool.', 'Some children are swimming in the water.', 'Norbert goes down the slide into the pool.', 'A boy waves his hand at the far end.', 'The sun goes down behind the swimming pool.'],
    ['Dex comes out of the bank with a bag.', 'The car is waiting at the side of the street.', 'Walter the sloth is sitting behind the wheel.', 'He puts on his seat belt and looks ahead.', 'The mirrors of the car are clean and shiny.', 'Dex sits down on the back seat.', 'Police cars drive along the same street.', 'The car drives slowly away from the bank.'],
    ['Edgar lives in an old house on a hill.', 'There is a long table in the dining room.', 'Some people sit at the table and eat toast.', 'Edgar carries a long chain through the hall.', 'The bed in the big room is made of wood.', 'A man walks through the house with a lamp.', 'A little girl stands next to the stairs.', 'At night, it is quiet in the old house.'],
    ['Carl the snowman stands in the garden.', 'It is a warm day, and the sky is blue.', 'He has a black hat and a long carrot nose.', 'An ice cream truck drives along the street.', 'Carl looks into the back of the truck.', 'Many children are standing next to it.', 'They are eating ice cream in different colours.', 'Carl stands in the sun and looks at them.'],
  ],
  cinematic: [
    ['Mia walks to the river in the morning.', 'She holds a small paper boat in her hand.', 'The water moves slowly between the stones.', 'The boat floats away down the river.', 'The leaves on the trees are turning yellow.', 'Mia walks home along the path.'],
    ['Emil lives in a lighthouse by the sea.', 'Every evening, he turns on the big light.', 'The waves are high, and the wind is strong.', 'There is a small island on the horizon.', 'Emil rows across the water in his boat.', 'The light turns round and round all night.'],
  ],
  pov: [
    ['My grandmother had a telephone in the hall.', 'It was grey and stood on a small table.', 'On Sundays, we often ate lunch together.', 'The phone rang while we were in the kitchen.', 'My grandmother had a very nice voice.', 'I still think about those Sundays today.'],
    ['We had a big living room with a brown sofa.', 'My sister and I took chairs and blankets.', 'We built a blanket fort on the floor.', 'It was raining outside the window.', 'My father came home from work in the evening.', 'We had a lot of fun on rainy days.'],
  ],
};
// Two finished videos of December 2026, in the words that are said in them. The person they were made for watched them and said "no plot" about the
// first one, and "the jokes and the story are off" about the second one.
const JUDGED_BAD = {
  cartoon: [['Package needs wrapping carefully.', 'Bike is rather tall.', 'A little nudge is all.', 'Balance is proving tricky.', 'Package is now free.', 'Must retrieve the package.', 'Flowers get in the way.', 'Package is mostly unharmed.', 'Pedals everywhere now.', 'Bike round two.', 'Dog appears suddenly.',
    'Driveway was a bad choice.', 'Delivery destination.', 'Package almost there.', 'The toy mouse inside.', 'It\'s a new toy.', 'Playtime starts now.', 'Someone wants that back.', 'Another delivery day.', 'Ready for the next one.']],
  town: [['In this town, the moon has to be switched on by hand, and today it is my turn.', 'It is one switch. It is at the top of the water tower.', 'Last week it was my neighbour. He forgot. A cow drove into the school.', 'I just wanted to be home by eight.', 'I climbed up. I found the switch.', 'A pigeon was sitting on it.', 'I said, "Move."',
    'The pigeon did not care.', 'I said, "Please."', 'The pigeon stole the switch.', 'So I chased it.', 'Across the square.', 'Through a birthday party.', 'Through a wall.', 'It was completely dark. I ran into the mayor.', 'The mayor yelled, "Who is that?"', 'I said, "Nobody."', 'He said, "Good evening, Nobody."', 'Then everybody ran into everybody.',
    'Somebody turned on a tractor.', 'The bakery exploded. It was the brightest night of the year.', 'And there was the pigeon.', 'I jumped on it.', 'I got the switch back. The whole town went quiet.', 'I pushed it.', 'The moon came on.', 'And then the moon said, "Do you know what time it is?"', 'I have to be home by eight every day now. The moon checks.']],
};
const listOf = (from, why) => Object.entries(from).flatMap(([mode, all]) => all.map((lines, n) => ({ id: `${mode} ${why} ${n + 1}`, mode, good: false, lines })));
export const BAD_STORIES = [...listOf(WITHOUT_A_PLOT, 'without a plot'), ...listOf(JUDGED_BAD, 'judged bad')];
