# Review: at least three rounds

The first version is never the one that is shown. Every round starts with `check`, then the eyes.

**Round 1: the story in pictures.** `sheet` of the whole episode, no sound. Can you follow it? Is the first picture odd? Is every shot about one thing? Mark each shot: keep, change, throw away. Fix the worst five first.

**Round 2: movement.** `motion` for every shot in which somebody walks, falls, turns, takes something or talks. Look for feet that slide, arms through bodies, heads that snap, somebody who starts too early or too late, a face that stays the same for more than a second and a half, a background that does the same thing twice.

**Round 3: sound and words.** `sound`, then `preview`. Does every bang sit on its picture? Is there silence before and after the best line? Read the captions with the sound off: right words, no face covered, nothing gone before it can be read.

Then once more as a stranger with a thumb on the screen: at which second would you leave? That second is round 4.

Say honestly what is still weak when you show a preview.

## Numbers to aim at

Measured in the short Augustin sent as an example (75 seconds, 24 December 2026), next to ours. `town.mjs study` measures any video the same way.

| | Example | Ours |
| --- | --- | --- |
| Something new to see | every 1.1 s: 61 cuts, 8 fast camera moves | every 1 to 3 s: 15 to 25 cuts, and `then` inside the shots |
| Standing quite still | 11% of the time | under 10% |
| Camera | moves slowly in nearly every shot | same: `push` 0.05 to 0.16 |
| Average brightness | 69 of 255: evening, neon, lamps | was 172, now 90 to 140, with night and rain in it |
| Voice | about 200 words a minute, 172 Hz | 210 words a minute, 186 Hz (picked by Augustin) |
| Loudness | -15.7 LUFS, peak -2.5 dB | -14 LUFS, peak under -1 dB |
| Captions | one word at a time | two to five words, word by word |

## Known faults and their cure

| You see or hear | Cure |
| --- | --- |
| Somebody floats or sinks | Wrong height of the ground: `[x, z]` finds it by itself, `[x, height, z]` doesn't. |
| Feet slide | Speed and stride don't fit: use `arrive` with enough distance, or `run` instead of `walk`. |
| Somebody jumps or starts over in the middle of a take | Same spot in every line of the take, and `began` for whoever goes on with the same thing. |
| Somebody stands inside a car or another person | Move them: `check` names both. Parked cars are in `PARKED` in `places.js`. |
| A face is dark | Turn the person towards the sun or a lamp, or add `fill`. At night always `fill`. |
| Somebody blocks the view | `scout: true`, or `side` to the other side, or move the extra. |
| Two shots look alike | Another `size` (two steps) or `side` (30 degrees). |
| It looks like a doll's house | More people and things that move, blur behind (`soft`), a lower camera. |
| The joke comes too early | Hang it on the last word: `"word.end"`, and give the shot a `hold`. |
| A sound is late | It has a long start: leave `hit` alone, it puts the loudest moment on the time. |
| A word can't be heard | Lower the sound next to it; `sound` names the word. |
| Peaks above -1 dB in the finished file | AAC adds almost one decibel. The mixer stays 1.2 under the ceiling for that. |
| Everything is drawn again | An engine file changed. Render from a frozen copy of the repo. |

Whatever you find that isn't in this table: fix it in the engine, then add a line here.
