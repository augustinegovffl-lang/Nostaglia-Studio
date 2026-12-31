# The engine, for changing it

No build step, no packages. The page draws with three.js (vendored), Node does the rest with FFmpeg.

## Files

| File | What it does |
| --- | --- |
| `public/film/director.js` | `createEpisode(canvas, plan, options)`: plays a plan. Builds each shot once, draws any frame. |
| `light.js` | Averages many passes; moods, sky, shadows, blur, grading. |
| `kit.js` | Shapes with soft edges, materials, textures, `Batch` (many boxes in one object), signs. |
| `people.js`, `faces.js`, `cast.js`, `moves.js` | Bodies, faces, looks, the animation library. |
| `animals.js`, `things.js`, `weather.js`, `town.js`, `rooms.js`, `places.js`, `paths.js` | Everything else in the picture, and the map. |
| `camera.js`, `framing.js`, `scout.js` | The camera and the search for a free view. |
| `timing.js`, `captions.js` | Words, cuts, moments, words on screen. |
| `choices.js` | The lists in the app to change a shot by hand, in plain words, and what each of them means for the director. |
| `check.js` | Faults that can be measured. |
| `src/town-reader.js` | Reads a story: who, where, what happens, which words matter. |
| `src/town-moments.js`, `src/town-director.js` | The automatic director: `directTown(story, { settings })` gives a plan. |
| `src/episode.js` | Records the narration, finds the words, makes the cuts. |
| `src/mix.js`, `src/rules.js` | The sound; the rules of an episode. |
| `src/town-episode.js` | The same production line inside the app: settings, recordings, clips of every line, the finished video. |
| `public/episode-page.js`, `public/blocks.js` | The page for it, and the part that draws what the app asks for. |
| `scripts/town/` | The command line tool and the hidden browser it draws in. |

## The one rule

Everything is worked out from the time alone. No state between frames, no `Math.random`, no clock: use `hash`, `dice` and `drift` from `kit.js` (`chance.js` in Node). That is why any frame can be drawn alone, twice, or on another computer, and why several can draw side by side.

Faces are drawn once per picture, everything else once per pass. A picture has 16 passes in full size, 4 in a preview.

## What is made again after a change

In the app a story is filmed line by line. The key of a line's clip is worked out from everything that can be seen in it, with times counted from the start of its take (all shots with `continues` belong to one take). So when a line gets longer, the others only move and keep their clips. Lines begin exactly on a picture for the same reason. Keep it that way: nothing in a shot may depend on where in the film it is, or on the words of other lines, unless it has to.

A change in `public/film/` is another engine: clips are filmed again when somebody makes the video. `check.js` and `choices.js` don't count.

## Adding something

- **A move**: a function of `k` (seconds since it began) and `o` in `moves.js` that gives a pose, then its name in `MOVES`. Start from `idle` through `on(...)` so the person keeps breathing. Hands go to a place with `armTo`. Get ready before the move, arrive with `spring`, let the head come last. Feet that leave the ground: add the name to `LOOSE` in `check.js`.
- **A thing**: a function in `make` in `things.js`, standing on `y = 0`, facing `+z`. What changes over time goes into `g.userData.live = (t, k) => {}`. Its place in a hand goes into `GRIP`.
- **A place**: numbers in `places.js`, walls and furniture in `town.js` or `rooms.js`. Never move what is there.
- **A look**: a list in `cast.js`. The nine regulars are approved: don't touch them.
- **A sound**: a CC0 recording as FLAC (short) or OGG (long) in `town/sounds`, with its line in `library.json`.
- **A big moment**: words in `MOMENTS` in `town-reader.js`, staging in `STAGED` in `town-moments.js`, its name in `MOMENT` in `choices.js`. When it only works in some places, those go into `ONLY` in `town-director.js`.
- **A story that is directed line by line**: `DIRECTED` in `src/ready-stories.js` has every line, how the voice says it, and the name of the scene that shows it (one for each sentence). The scenes are in `src/town-moon.js`. They are found by the words of the line, so a line that somebody changes is read like any other. `trail` in `town-reader.js` remembers what goes on over the whole story: who has the switch, where the pigeon sits, how much time is left.
- **A choice in the app**: a line in `choices.js`. It must work for one person, an animal, everybody, and in the middle of a big moment.

Afterwards: draw a sheet of it next to something old, run the checks and the tests. `library.md` has to name it; a test compares the two.

## Traps that cost hours

- `places.js`, `timing.js`, `chance.js`, `framing.js`, `cast.js` and `choices.js` must stay free of three.js: Node uses them.
- Pictures from a browser are full range BT.601. `COLOURS` in `src/film.js` turns them into what a video needs. Without it greens and blues get dark.
- `ctx.filter` doesn't exist in Safari. Avoid it in the page.
- Text on a shirt may hold a line break; keep it out of shader code.
- One light too many makes every material compile again: lamps that go on and off keep existing with power 0.
- An animal needs an `as` when there are two of a kind.
- The narrator skips words that aren't in its dictionary. Listen to names, or read what the listener heard in the `record` step.
- A person who falls keeps the camera steady unless you say otherwise.
- Drawing here has no graphics chip: a full-size picture takes seconds, on the Mac a fraction of that. Judge on small sheets.
