// One finished story for every way of telling, so that the writer sees what a small plot looks like. A small model copies an example far
// better than it follows a rule. Each is an answer in exactly the form that is asked for.
const FUNNY = {
  idea: 'A snail wants to win a race',
  answer: `Title: The Last Runner
Who: Otto = a tiny green snail with a cracked yellow shell and a blue headband
Also: the broom man = a tall thin man with a grey moustache and an orange vest
Want: to cross one finish line, just once
Obstacle: the race ended four hours ago, and the broom man is rolling up the finish line
Worse: he lets go of the hill to be faster, crashes into the prizes and wears the gold cup
Turn: the crowd chases its cup, so the broom man thinks that the race is still on
Ending: Otto crosses the line first, backwards, and the winner calls it a tie
Feeling: surprised, happy for him

1. [curious] Nobody had told Otto that the race ended four hours ago.
2. [warm] Otto is a snail who wants to finish one race, just once.
3. [worried] But the broom man is already rolling up the finish line.
4. [daring] So he does what no snail has done, and lets go.
5. [faster] He crashes into the prizes, and now he is wearing the cup.
6. [out of breath] The winner wants his cup back, so the whole crowd chases Otto.
7. [surprised] The broom man hears them coming and rolls the line back out.
8. [proud] Otto crosses it first, backwards, and the winner calls it a tie.`,
};

const REMEMBERED = {
  idea: 'Building a den in the woods with my brother',
  answer: `Title: The House with No Roof
Who: my brother = a boy of eleven with messy brown hair, a red raincoat and muddy rubber boots
Want: a house in the woods that we may stay in when the street lights come on
Obstacle: all we have is one blanket, nine sticks and some rope
Worse: I give my coat for the roof, and the first wind takes the coat and both walls
Turn: he sits down in the rest and makes room for me
Ending: it is a car park now, and I still slow down when I pass it
Feeling: warm, a little sad

1. [eager] We had until the street lights to build a whole house.
2. [proud] If it had a roof, my brother said, we could stay.
3. [amused] All we had was one blanket, nine sticks and some rope.
4. [brave] So I gave up my coat and said I was warm.
5. [laughing] The first wind took the roof, the coat and both walls.
6. [softer] He sat down in the rest and made room for me.
7. [quiet] The street lights came on, and nobody went home.
8. [slow, warm] It is a car park now, and I still slow down.`,
};

const EXAMPLES = {
  plan: FUNNY,
  mistake: {
    idea: 'A duck gets a job in a garden',
    answer: `Title: The Strict Boss
Who: Gil = a small white duck with a blue tie and a tiny brown briefcase
Also: the boss = a garden gnome of painted stone with a red hat and a long white beard
Truth: Gil's new boss is a garden gnome, and he is made of stone
Belief: Gil thinks that the boss says nothing because his work is too bad
Bigger: he cuts the whole lawn, then paints the fence, the shed and the neighbour's car
Turn: rain washes the paint down the gnome's face, so Gil thinks that he made him cry
Ending: he gives his boss the day off, and now Gil runs the garden
Feeling: amused, fond of him

1. [proud] Gil's new boss has not said one word since Monday.
2. [dry] Nobody has told Gil that his boss is a garden gnome.
3. [nervous] So he thinks that his work is just not good enough.
4. [busy] He cuts the whole lawn with his beak, and hears nothing.
5. [desperate] Then he paints the fence, the shed and the neighbour's car.
6. [hushed] But now it rains, and the paint runs down the boss's face.
7. [horrified] Gil has made him cry, so he gives him the day off.
8. [dry] The boss has not moved since, and now Gil runs the garden.`,
  },
  three: {
    idea: 'A ghost who is afraid of people',
    answer: `Title: Sorry for the Trouble
Who: Moss = a small pale green ghost with a grey scarf and round glasses
Also: the inspector = a tall woman with a grey suit, a black notebook and very small eyes
Task: he has to scare three people tonight, or he has to haunt the laundry
First: a little girl, who only ties his scarf for him
Second: a man who walks in his sleep and hugs him like a pillow
Third: the inspector, who has never been scared of anything
Turn: Moss gives up and says sorry, and she has never met a polite ghost
Ending: people pay double now, only to hear him say sorry
Feeling: amused, happy for him

1. [whispering] Moss is the only ghost who is afraid of people.
2. [serious] Tonight he has to scare three of them, or he haunts the laundry.
3. [hopeful] The first one is a little girl, and she ties his scarf.
4. [worried] The second one walks in his sleep, and hugs him like a pillow.
5. [tense] The third one is the inspector, who has never been scared.
6. [tiny] So Moss gives up, and says sorry for the trouble.
7. [loud] But she has never met a polite ghost, and jumps out of the window.
8. [dry] Now people pay double, just to hear him say sorry.`,
  },
  question: {
    idea: 'Somebody who repairs old radios',
    answer: `Title: Nine O'Clock
Who: Ada = a woman of sixty with short white hair, round glasses and a brown work apron
Question: every night at nine, the broken radio in her shop says her name
Search: she has taken it apart eleven times and found nothing
Cost: the shop closes for good tonight, and in the hurry she cuts the only wire
Answer: behind the speaker is a small tape in her father's writing, who called her down for dinner with it
Ending: the shop is empty, and the radio calls her from her own kitchen
Feeling: comforted, close to tears

1. [hushed] Every night at nine, the broken radio says Ada's name.
2. [calm] She has taken it apart eleven times to find out why.
3. [heavier] Tonight the shop closes for good, and somebody wants the keys.
4. [tense] So she works too fast, and cuts the only wire.
5. [very quiet] Nine o'clock comes, and nobody says her name.
6. [surprised] Behind the speaker is a tape, in her father's writing.
7. [warm] He made it to call her down for dinner.
8. [smiling] The shop is gone, and her kitchen calls her at nine.`,
  },
  last: {
    idea: 'An old lighthouse keeper',
    answer: `Title: Forty Years of Light
Who: Tom = a man of seventy with a white beard, a dark blue coat and a brass whistle
Always: for forty years he has lit the lamp by hand, and no ship has ever answered
Last: tomorrow a machine will do it, so tonight is the last time
Cost: the wind takes his last match, and the sea stays dark
Gift: far out, one ship after the other switches on its own lamp for him
Ending: he blows his whistle once, and the whole sea answers
Feeling: proud, close to tears

1. [calm] For forty years, Tom lit the lamp, and no ship ever answered.
2. [plain] Tomorrow a machine will do it, and machines need no matches.
3. [low] So tonight he climbs all the stairs one last time.
4. [tense] But the wind is faster, and it takes his last match.
5. [hushed] For the first time in forty years, the sea is dark.
6. [surprised] Then a light goes on, far out, and then another one.
7. [warm] Every ship that he ever brought home is lighting its lamp.
8. [very quiet] He blows his whistle once, and the whole sea answers.`,
  },
  always: {
    idea: 'Renting films on Fridays with my dad',
    answer: `Title: Ten Minutes to Eight
Who: my dad = a tall man with a thick brown moustache, a green work jacket and tired eyes
Always: every Friday we ran into the video shop ten minutes before it closed
Rule: whoever saw the last good tape first was allowed to hold the car keys
Day: one Friday the shelf was empty, so my dad took a tape without a cover
Unseen: it was the last Friday, because on Monday the shop was gone
Ending: the tape is still in his green jacket, and I have nothing to play it on
Feeling: warm, a little sad

1. [out of breath] Ten minutes until it closed, and one good tape left.
2. [playful] Whoever saw it first was allowed to hold the car keys.
3. [let down] But that Friday, the whole shelf was empty.
4. [mischievous] So my dad took a tape that had no cover at all.
5. [laughing] It was the worst film ever made, and we cried laughing.
6. [softer] We never took it back, because on Monday the shop was gone.
7. [quiet] I found it last week, in the pocket of his green jacket.
8. [slow, smiling] I have nothing to play it on, and I still know every word.`,
  },
  dare: {
    idea: 'Jumping off the swing at the highest point',
    answer: `Title: Past the Line
Who: Jonas = a boy of ten with very short blond hair, a scab on his chin and a yellow football shirt
Dare: Jonas drew a line in the sand that nobody could reach from the swing
Warning: the last one who tried came back with his arm in plaster
Deed: I swung until the chains went loose, let go, and saw our whole street
Price: I landed past the line, and right on top of Jonas
Ending: the swings are gone, and I still measure every playground with my eyes
Feeling: brave, warm

1. [daring] Nobody had ever landed past the line that Jonas drew.
2. [warning] The last one who tried came back with his arm in plaster.
3. [stubborn] So I swung until the chains went loose, and let go.
4. [breathless] For one second, I could see our whole street.
5. [wincing] Then I landed past the line, and right on top of Jonas.
6. [laughing] He had sand in his teeth, and he was cheering.
7. [quieter] Before the next summer, they took the swings away.
8. [slow, smiling] But I still measure every playground with my eyes.`,
  },
};

// shape: how the story is built, see direction.js. Seen through somebody's own eyes, a plan that goes wrong is told as a memory.
export const exampleFor = ({ shape = 'plan', remembers, firstPerson }) => (shape === 'plan' && (remembers || firstPerson) ? REMEMBERED : EXAMPLES[shape]);
