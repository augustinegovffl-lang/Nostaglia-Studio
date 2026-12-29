---
name: in-this-town-production
description: How to make an "In this town" animated video in Nostalgia Studio, from story to finished 1080x1920 file. Use when drafting, animating, rendering, mixing, captioning, checking or fixing an episode, when studying a reference video, or when changing the film engine.
---

# In this town: the production line

Everything here runs on Augustin's own computer or on this one. Nothing costs money. The creative standards are in the skill `in-this-town-director`: read that one first when you write or direct, this one when you make.

## The rules that come before everything

- No paid service, no spending, no large download on the Mac without Augustin's yes.
- No full episode without being asked for one. A small preview is shown first, and the full size is made after their yes.
- No music for now (24 December 2026: "lets have no music for now"). Don't bring it up. Never compose any.
- Own characters only: never Roblox's characters, items or logos. Nobody else's footage, songs or voices.
- The app's dashboard and everything that already works stays as it is.
- Pull requests are opened, never merged, without Augustin's yes.

## The standard episode

The numbers live in `town/settings.json`. In the app they are under "Episode settings": on the page for a new video they count for every new video from then on, inside a video only for that one. In a plan of your own they go under `"settings"`. What somebody changes in the app is kept apart from the standard, so "Back to the standard" always works.

65 to 75 seconds (ideal 70), 190 to 220 words, 15 to 25 shots, 4 to 6 jokes, at least one twist, something to see and hear in the first second, no intro or outro, 1080x1920 at 30 pictures a second (60 works too: `"picture": { "fps": 60 }`), narrator at 210 words a minute and pitch 1.3, -14 LUFS with peaks under -1 dB. Never stretch a story to reach a number.

## Making an episode

One tool does every step: `node scripts/town/town.mjs <step> town/episodes/<name>.json`. A step first does the steps it needs, and only what changed is made again.

On a cloud machine the narrator's voice lives outside the repo, so set `NOSTALGIA_LOCAL_DIR` to the folder that holds `voice/` (the installer puts it in `~/NostalgiaLocal` on the Mac).

1. **Story.** Write it with the director skill: one sentence or two on every line of a text file. Count words before anything else. Which words become which picture: `references/words.md`.
2. **`draft --story story.txt`** (or `--story 1` to `10` for a finished story of the app, or `huss`). The automatic director reads the lines and writes a whole plan: who is where, what they do, the camera, the light, the sounds, the jokes and the twist. It is a first version by somebody competent, not the end.
3. **`record`** makes the narration, measures the time of every word and cuts the shots to it. Pictures, camera, captions and sounds hang on words, so they follow by themselves when the narrator gets faster or a line changes.
4. **`check`** lists what is wrong: rules of the episode, floating or sliding feet, people inside each other or inside a car, people who freeze or suddenly jump, faces outside the picture or behind something, captions over a face, repeated angles, names that don't exist.
5. **`sheet`** draws three moments of every shot on one picture. Look at every single one. `--shots 3,4 --parts 0.1,0.5,0.9` for some of them.
6. **Improve the plan by hand.** This is where an episode gets good. `references/plan-format.md` explains every field, `references/library.md` lists everybody and everything there is.
7. **`motion --shots 5`** shows many pictures in a row from one shot, to judge movement. Stills hide sliding, popping and bad timing.
8. **`sound`** mixes and measures: loudness, peak, and any word that is hard to hear.
9. **`preview`** makes a small video with sound. Show this one to Augustin.
10. **`render`** makes the full size, after their yes. Start it from a copy of the repo when you go on working: a changed engine file means every picture is drawn again.

At least three rounds of 4 to 8 before anybody sees it. What to look for in each round, and known faults with their cure: `references/review.md`.

`node scripts/town/town.mjs names` prints every move, feeling, thing, animal, car, place, room and sound that exists right now.

## In the app

The look "Film town" uses the same engine. The app writes or takes a story, the automatic director plans it, the narrator speaks, the open page draws every line, and the sound is mixed: no AI picture models. `src/town-episode.js` holds that together.

- "Make a quick preview" comes first: 540x960, 4 passes. The full video is one more press, after a yes.
- Under every line are lists to change its shot: where, light, who, what they do, face, in their hand, how close, people around them, big moment, and "Film it another way". What isn't chosen stays the director's decision. In a project they are the `notes` of a scene (`public/film/choices.js`).
- Only what changed is made again: a line keeps its recording as long as its words stay, and its clip as long as its picture stays.
- Every choice in those lists has to be seen in the picture. When you add one, the tests try it on every kind of line.

Details: `references/engine.md`.

## What it has to look and sound like

Each point says where it is made, so you know where to improve it.

**Pictures**
- Blocky, rounded, bevelled people with small heads; the same person looks the same in every shot, because every look is a list in `public/film/cast.js`.
- Streets, houses, shops, a school, a police station, a hospital, a nightclub, a park and thirteen furnished rooms, always in the same place: `places.js`, `town.js`, `rooms.js`.
- Soft light, real shadows, contact shadows, blur in depth and in motion: many slightly different pictures averaged into one (`light.js`). Morning, day, golden hour, dusk, night, rain, snow, club.
- Walking, running, dancing, sitting, falling and 70 more moves (`moves.js`), with eyes that lead the head, blinking, breathing and mouths that follow the voice.
- A camera with tracking, orbits, crash zooms, whips, over-the-shoulder and long takes (`camera.js`), and a scout that finds another spot when something is in the way (`scout.js`).
- Never: a stiff person, an empty street, the same angle twice, the same background walk in a loop.

**Story**
- First words "In this town...", the bizarre rule at once, every part caused by the one before, bigger every time, jokes the narrator doesn't mention, a twist that was there all along.

**Sound**
- The narrator first, at one fixed loudness; 156 recorded effects on the exact moment (`town/sounds/`), a quiet background for every place, everything makes room while somebody talks (`src/mix.js`).
- The voice comes from ElevenLabs, in one take with a direction for every line (`src/voices.js`, `src/takes.js`). A free voice only steps in when it can't be asked, and then speed and pitch are settings. The "huss" sounds are settled: leave them alone.

**Words on screen**
- Two to five at a time, each one appearing when it is spoken, white with a thick black outline, the word that matters in yellow, inside the free part of the screen, never over a face (`captions.js`).

## When Augustin sends a reference video

1. Save it outside the repo. It is for learning only: no picture, sound or voice from it ends up in ours.
2. `node scripts/town/town.mjs study video.mp4` measures length, cuts, shot lengths, brightness, movement, loudness, words a minute and the pitch of the voice, and makes a sheet with one picture of every shot.
3. Look at the sheet, then write down what it does better than us in the same list every time: people, detail, movement, faces, camera, light, cutting, voice, sounds, captions, comedy.
4. Put new targets into `references/review.md`, and what we can do now into the engine. One gap at a time, checked with a sheet before and after.

## When something is missing

Build it into the engine, never into one episode: a new move goes into `moves.js`, a thing into `things.js`, a place into `places.js` and `town.js`, and then every future episode has it. How, with the traps: `references/engine.md`. Run `node --test "test/*.test.js"` afterwards.

Scripts from the internet are read in full before they run, and nothing gets installed that isn't needed. Where the ideas in here come from, and under which licence: `references/sources.md`.
