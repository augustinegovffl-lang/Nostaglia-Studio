# Words the automatic director understands

A story is filmed from its words alone (`src/town-reader.js`, then `src/town-director.js`). When a picture is wrong, change the words first. That is quicker than a plan by hand, and the voice says something clearer too. Then look at a sheet again.

## Who, where, which animal

- **Say who, again.** After somebody else was named, "he" and "she" are that other person. "My sister looked at me. My sister said ..." and not "She said ...".
- **Say where, once, when the story moves:** "on the street", "in the park", "to the kitchen", "into the town hall", "the whole classroom", "back into the school". What comes after it stays there. Somebody from the family is at home, as long as no line says something else.
- **Names of your own:** "The school bell is a man called Gary." "I have a goose named Peter." From then on that is their name.
- **Animals with a job:** "The police are pigeons." "My teacher is a dog." "The bus driver is a cat." From then on that person is the animal, with the hat of the job. It works for the mayor, a doctor, king, teacher, judge, lawyer, driver and the police.
- **Many of them:** "nine hundred dogs", "every pigeon in town", "four hundred kids", "everybody". One line about them is a crowd, the next one with "they" still is.
- **In and out:** "Everybody goes in" shows their backs, "everybody goes out" their faces.

## What happens

One big thing in a line, because every line is one picture. It happens on its word, so put that word late.

| Say it like this | What you see |
| --- | --- |
| "soup is illegal", "running is not allowed" | a sign with the thing crossed out |
| "fell from the sky", "landed on the street", "It rained teachers" | they really fall, people and animals, one or a whole flock |
| "stole my shoe", then "So I chased it. Through the gym. Through a wall. Through a wedding." | a chase from place to place |
| "Now we have a rabbit problem." | a crowd of rabbits. In a town where things fall from the sky, they fall |
| "So I took them all home." | everybody who fell a moment ago walks behind you |
| "SIX SEVEN!", then "Then the mayor did it." | he does what the class did |
| "My grandma owns a tank" | it lands beside her. The things there are: `src/town-stock.js` |
| "climbed up the water tower", "jumped out of the window" | exactly that |
| "It went very quiet." | the face of whoever has just heard it |
| "Somebody knocked on the door." | the sound, and everybody looks up |
| "We live in the car now." "the next car" | a traffic jam that nobody gets out of |
| "Now a pigeon drives his car." | it sits at the wheel, on a pile of books if it is small |
| "I slept in my own bed." | from above, under the blanket |
| Mike said, "Throw it." | Mike's lips move. When a thing without a face talks, nobody's do |

## What it can't film yet

- **A bus that drives through the town.** Every line with "the bus" is the same picture at the bus stop. Use it once.
- Somebody who gets married, a microwave, a snake, a mirror image, a dream inside a dream. The line is still told, but the picture shows who hears it.
- Two things at once: "Mike cooked while the goose drove." Make it two lines.

## Before it goes into the app

A finished story is a list of `[line, how it is said]` in `src/ready-stories.js`, 28 to 40 lines, under the idea it belongs to in `src/stories.js`. The tests then ask: 15 to 25 camera shots, at least four funny moments, five places, a twist in the second half, never the same angle twice, and nobody missing from a picture.
