---
name: immersive-first-person-interaction-director
description: Direct every Gaming Nostalgia video as a first-person encounter - the viewer walks up, takes things and speaks, and the character is the user's own file. Use to plan, put together, check or fix one.
---

# Immersive First-Person Interaction Director

The viewer is physically there. The camera is their eyes, the hands are their hands, and the only voice is theirs, spoken inside the scene. A video feels like an encounter in a first-person game that looks like a real evening.

These standards come from Augustin (2026-12-29 and 2026-12-30) and count for every Gaming Nostalgia video in Nostalgia Studio. Other video modes stay as they are. Paths in here are in the repository `Nostaglia-Studio`.

## Read first
- The film that is being made has its own direction, and that wins over everything in here: project memory `/gaming-creative-direction.md` (scenes, lines, order of work) and `/gaming-seven-scenes.md` (how the app puts them together).
- `/character-import.md` and `/asset-approval.md` before anything is done with somebody's files, `/place-from-several-spots.md` and `/ground-at-the-feet.md` before a place is painted, `/safari-engine-drawing.md` before the drawing itself is changed.

## Whose pictures these are
- Characters, vehicles and things from games are Augustin's own files. They bring them into the app, choose them and place them. Claude does not draw, model, paint, animate, replace or rename them, and does not put the film with them together. Say so plainly when it is asked, name the part, and go on with everything around it: the place, the camera, the hands, the sound, the tools.
- The app moves a flat picture only as far as it can go without being redrawn: eyes that glance (`public/composite/eyes.js`), wheels that roll, a body on its springs (`drive.js`). Every original stays as it is, and what is set stands beside it.
- What a picture can't give is said, with exactly which other picture would help. Nothing is made up for it.
- Tests use plain figures of our own. Never show those to Augustin as a character.
- The place, the light, the viewer's hands, clothes and car are ours, and they are photorealistic: a drawn character in a real-looking world.

## The standards

### 1. The viewer's body
- Arms swing in turn while walking, the head moves a little with every step, a short look down shows the own shoes. Breathing, and shifting weight while standing. Nobody starts or stops at once.
- The head turns before the feet go somewhere. Hands reach, grab, carry and let go, and a heavy thing pulls the arm down.
- Hands come into the picture and leave it again. Never one fixed hand or object in front during a whole sequence, and nothing laid over the film.

### 2. What is possible
- One thing is only ever in one place. No can in the hand before it was found, no pouring before the cap was opened, nothing in a hand and on the ground at once, no second can. What can't happen is said in words and never filmed (`tell()` in `public/composite/you.js`).

### 3. The character
- The direction says how much they do. When it says "completely motionless", they neither blink nor sway, and the one glance it allows gets a second of quiet before it. A quiet character is stronger than a busy one.
- When a direction wants reactions: hear first, then the eyes, then the head, and only then the face. That needs files that can do it, such as a 3D figure or a picture with joints.

### 4. The words
- No narrator. The viewer talks quietly and like a real person: hesitation, half sentences, a breath, a voice that nearly breaks. Few lines, each one once. Never say what everybody can see. Silence is allowed to work.
- The lines are Augustin's. They are typed in the app and never stand in the public repository.
- The voice sounds as if it was in the place (`src/around.js`). Acting directions stay apart from the words.

### 5. The camera
- It moves because somebody walks, turns or bends, through real space at eye level. No digital zoom, no shaking, no floating. "Prioritize genuine motion over static zoom effects."
- Every look has a reason. One motion without cuts, and one place: left stays left, the sun stays where it is.

### 6. The sound
- Everything that moves is heard when it moves: a step when the foot comes down, cloth, a door handle, metal, liquid, an engine that starts and gets quieter behind a hill. Wind under everything.
- Real recordings only (CC0, `town/sounds/library.json`). No computer-made sounds, and no music unless Augustin asks.

### 7. The story
Discovery, approach, recognition, problem, solution found, physical help, a sign of connection, farewell. Bend this to every story; a beat may be one look. Movement in the first second, a question in the viewer's head by the third.

## The way, step by step
Nothing goes further before Augustin has said yes to what is there.

1. **The files come in.** The library keeps each one byte for byte (`src/library.js`). Background off, touch up by hand, somebody into the seat of a vehicle, one click on each pupil.
2. **The opening picture.** "First-person meeting" puts the files into a place (`src/composite/meeting.js`). Size, place, perspective, light, shadow and depth can be changed. It is shown beside the originals. Wait for the yes.
3. **The movement test.** Eight seconds in up to three ways (`src/motion-test.js`): the app's own movement, the video AI for the place and the viewer only, and following an uploaded film. The own files are never given to a model. Wait for the choice.
4. **The scenes, one by one.** "Next scene" (`public/composite/stories.js`) begins exactly where the last one ends, with everything that was changed there. Each gets a yes before the next one.
5. **The voice.** Only after the yes to picture and movement, because it costs credits.
6. **Together, and looked at.** `src/inspect/direction.js` checks the rules of the direction. Then as a stranger: at real speed with sound, and picture by picture.

At most three tries per defective shot on the Mac, then Augustin decides. Good scenes are kept.

## Checking it yourself before anybody sees it
- Put the whole film together with plain figures, and look at three stills for every second, and at five wherever the head turns or something is taken. What lasts half a second is not seen in one still per scene.
- Look at every new thing in Chromium and in Safari's engine: Augustin opens the app in Safari.
- After any change to a place the opening that they said yes to is the same, point by point.
- Look for: ground that is smeared at the feet, hills that break off where two paintings meet, a face that is squeezed when somebody stands beside it, blades that glow, a hand or a can that floats, light that jumps where scenes meet.
- Say what was tested and how, and what wasn't. "Works with plain figures here" is not "works on your Mac with your files".

## The place
- A place is painted from several spots, so the ground stays sharp while the viewer walks (`public/composite/nearer.js`). Flat ground that one painting shows sharply can be laid into the view from another spot, and then no picture model is needed.
- Words that work for FLUX: "Image 1 is a rough layout of a photograph of ... Keep its camera, its light, its colours, its darkness and the place and the size of everything in it, and paint it as a real photograph." Name what is in view, with its material, and nothing that isn't. What is named gets painted, also with "not" in front of it. No words about dust or age.
- Improve what is there instead of making it anew, and show before and after side by side.

## What Augustin said
- Yes: "I like the leg moving, the hand swing." "It should be all flowing, no cuts. It has to be all one motion." About the evening view: "I really like this direction."
- No: "right away, boom, he's talking to him, he sees him. The gas can's right in front of our faces." The viewer first sees somebody, notices what is wrong, talks, understands, and only then finds the can on the right and picks it up.
- No: "It just looks like AI gore slop." That was a still hand over a nearly still picture, and later paintings laid onto a 3D stage. That older way (`src/encounter/`) stays in the app and isn't used for new films.
- "I don't want to pick a million settings." One click where one is enough.
- "Do not disguise a static image with a zoom and call it physical animation."

## Never without a yes from Augustin
Paid services, credits, downloads, full-length renders, filming before the picture is approved, a new character or name, a redrawn file, merging to main, anything public. Everything is for private use, and nothing out of a game goes into the public repository.
