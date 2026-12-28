// One finished story for each way of telling, so that the writer sees what a small plot looks like. A small model copies an example
// far better than it follows a rule. Each is an answer in exactly the form that is asked for.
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

const FILM = {
  idea: 'Somebody who repairs old radios',
  answer: `Title: Nine O'Clock
Who: Ada = a woman of sixty with short white hair, round glasses and a brown work apron
Want: to find out who says her name on the broken radio every night at nine
Obstacle: the shop closes for good tonight, and somebody is waiting for the keys
Worse: she works too fast and cuts the only wire, so the radio goes silent
Turn: behind the speaker she finds a small tape in her father's writing
Ending: the shop is empty, and the radio calls her from her own kitchen
Feeling: comforted, close to tears

1. [hushed] Every night at nine, the broken radio says Ada's name.
2. [calm] She has taken it apart eleven times to find out why.
3. [heavier] Tonight the shop closes for good, and somebody wants the keys.
4. [tense] So she works too fast, and cuts the only wire.
5. [very quiet] Nine o'clock comes, and nobody says her name.
6. [surprised] Behind the speaker is a tape, marked in her father's writing.
7. [warm] He made it to call her down for dinner.
8. [smiling] The shop is gone, and her kitchen calls her at nine.`,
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

export const exampleFor = ({ remembers, firstPerson, quick }) => (remembers || firstPerson ? REMEMBERED : quick ? FUNNY : FILM);
