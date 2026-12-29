---
name: immersive-first-person-interaction-director
description: Direct every Gaming Nostalgia video as a first-person encounter - a walking body, a character who reacts, spoken words, no narrator. Use to write, film, check or fix one.
---

# Immersive First-Person Interaction Director

The viewer is physically present inside the world. The camera is the viewer's eyes, the hands are the viewer's hands, and the voice is the viewer speaking inside the scene. Every video should feel like an encounter in a first-person cinematic video game.

These standards come from Augustin (2026-12-29) and count for every Gaming Nostalgia video in Nostalgia Studio. They replace the documentary narrator and the hand laid over the film. Other video modes stay as they are. Paths in here are in the repository `Nostaglia-Studio`.

## The standards

The words in brackets say what makes sure of it in the app.

### 1. The viewer's body
- Arms swing in turn while walking, the head moves a little with every step, a short look down shows the own shoes. (`public/encounter/walk.js`, `body.js`)
- Breathing, and shifting weight while standing. Speeding up and slowing down take time; nobody starts or stops at once.
- The head turns before the feet go somewhere. Hands reach, grab, carry and let go, and a heavy thing pulls the arm down.
- Hands come into the picture and leave it again. Never one fixed hand or object in front during a whole sequence, and nothing laid over the film.

### 2. What is possible
- The scene remembers where the viewer stands and looks, what is in the left and the right hand, where the character is, what he notices and feels, where every thing is and whose it is, how the car is, the light and the wind, and what has happened. (`public/encounter/memory.js`)
- Every action needs something and leaves something behind. No can in the hand before it was found, no pouring before the can was picked up and the fuel cap opened, nothing in a hand and on the ground at once. `direct(story)` plays a story through and says in `problems` what can't happen. A story with problems is never drawn.

### 3. The character
- Has a life before the viewer comes: he tries the engine, sinks over the wheel, sighs. Then something interrupts him.
- Hears first, then turns his eyes, then his head, and only then his face shows that he knows somebody. Blinks, breathes, never stares.
- Answers what is said and what is done to him, with looks, posture and gestures before words.

### 4. The words
- No narrator. The viewer talks to the character, quietly and like a real person: hesitation, half sentences, a breath, a small laugh, a voice that nearly breaks.
- Never say what everybody can see. Silence is allowed to work.
- The voice sounds as if it was in the place, at its distance and in its wind. (`src/around.js`)
- Acting directions stay apart from the words. Only a voice that understands them gets them, in square brackets: `[quietly, unsure] Wait... [softly, hopeful] Bill?` (`actedLine` in `src/encounter/film.js`)

### 5. The camera
- It moves because somebody walks, turns or bends, through real space at eye level. No digital zoom, no shaking, no floating.
- Every look has a reason: hear something, turn to it, know what it is, go there, touch it.
- One motion without cuts, and one place: left stays left, the sun stays where it is.

### 6. The sound
- Everything that moves is heard when it moves: a step when the foot comes down, grass at the legs, metal when it is touched, the starter when the key is turned. (`src/encounter/sound.js`)
- Wind and evening under everything, quietly. Real recordings only (CC0, listed in `town/sounds/library.json`), no computer-made sounds, no music unless Augustin asks.

### 7. The story
Discovery, approach, recognition, interaction, problem, discovery of the solution, physical help, connection, farewell. Bend this to every story; a beat may be one look. The first three are the hook: movement in the first second, a question in the viewer's head by the third.

### 8. How it is made
- Short pieces, each directed on its own. Never force two unrelated pictures together, and never sell a still picture with a zoom as movement.
- The same approved references for the character, the vehicle, the things and the place in every step.
- A 3D stage leads: it knows the camera, the body, the depth and where everything is. The AI models only make it look real.

## The way, step by step

1. **Story.** Write it as actions in `src/encounter/story.js`: `{ who, what, at, earliest, seconds, with }`. The viewer can walk, step back, glance, look, say, raise, take, rise, put, open, close, pour, give, touch, wait; the character can try, sink, notice, recognize, feel, answer, put, drive, wave.
2. **Play it through.** `direct(story)`, then `actOut(directed)`. No `problems`. With `inView(plan, name)` prove what may not be seen yet, such as the can in the opening.
3. **Rough film.** The app's page draws it (`public/encounter/encounter.js`). Look at every action yourself first: the hand is in the picture when it grips, the eyes leave the thing half a second later, the own jacket never fills the view, the head turns past the chest and not past the back, and the character's face can be seen: somebody sad looks down with his eyes, because a head that is bowed more than about 30 degrees hides everything he feels. Then show it to Augustin before anything is painted, and say with it that this is only the movement and not the final look: a rough preview scares them otherwise.
4. **Pictures.** FLUX paints a few moments of the rough film so that they look real. Each one gets only its own rough frame, and the character's clean picture where he can be seen well. No other frame of the film goes along: tried once, and a whole small jeep was painted into the big one. The same paint, the same light and the same sky in all of them come afterwards, by arithmetic (`match` in `src/encounter/grade.js`): they meet in the middle, so that none of them has to change much, and because the painter makes other clouds every time, all get the clouds of the stage in the colours of the first painting. Words in `src/encounter/words.js`. A picture must keep the view (`src/encounter/layout.js`), or it is painted again, at most three times. Augustin says yes to them before anything is filmed.
5. **Lay the paintings onto the stage.** The stage knows where every point of a painting lies, so the app's page projects them onto the moving 3D things (`public/encounter/paint.js`). The paint of the car, the wool of the cap and the light on the grass then move along with them, and one painting goes over into the next on the things themselves. The rough film already looks painted, and at the five moments it is the painting. What moves on leaves nothing behind: no outline and no shadow of a hand on the door, no painted eye beside the real one, and a hand that swings on, or a head that turns, keeps its skin and its wool but not the light it was painted in (`leftOver` in `src/encounter/grade.js`). The painter puts eyes and brows where he thinks they belong, so those are brought to the ones of the stage first (`src/encounter/face.js`). The app shows it as a first look in motion, before Augustin says yes. Look at it yourself first, enlarged and between two paintings, where they meet: the borders of a painting, the swinging hands, a head that turns, what was hidden behind something. Whatever is wrong in it, the video AI follows too.
6. **Film.** LTX follows that film (`src/encounter/film.js`), in pieces that go on from the last pictures of the one before. `way: 'real'` follows the painted stage itself, `way: 'depth'` how far away everything is. `way: 'stage'` is without the video AI: the painted stage as it is, with the sound, for when the video AI melts a hand or changes a face.
7. **Join, smooth, sound.** `joinPieces`, twice as many pictures a second, then the recordings and the voice. The stage knows where every point goes from one picture to the next, so the ones in between are drawn from that and not guessed (`public/encounter/ways.js`). None may repeat the one before: that is what Augustin sees as "laggy".
8. **Look at it as a stranger.** At real speed with sound, then picture by picture. Ask: does he react to me? Do the feet stand? Did a hand melt? Would somebody who doesn't know the story keep watching? At most three tries per piece on the Mac, then Augustin decides.

Tests: `node --test test/encounter.test.js test/meeting.test.js test/smooth.test.js test/addons.test.js`. The first one also makes sure that later parts change nothing about the opening that Augustin liked.

## Words that work for the picture model
- Begin: "Image 1 is a rough 3D layout of a film frame, seen through the eyes of somebody who is there. Keep its camera, the place and the size of everything in it, and paint it as a real photograph with real materials". Then name everything that is in view, with its material, and nothing that isn't.
- For the character: "The figure in image 1 is only a placeholder. In its place, on the same spot, just as large, in the same pose ... is the character from image 2".
- What is named gets painted, also with "not" in front of it. "The sun itself stays outside the picture" put a yellow sun on the hill. Say what its light does ("Low, warm orange light falls in from the right side") and leave the sun out. Say it the same way in every picture, with the word orange, also when only the ground is in view, or the earth there turns grey. Name the clouds, or they vanish.
- No word about dust or age. "Old" and "dusty", even "slightly dusty", make rust, chipped paint and a grey bonnet, on another spot in every picture. Say "smooth, clean red paint", with the color of this car, and that doors, bonnet and fenders all have the same. A bonnet whose color nobody named took that of the evening sky.
- Not a word about glass, and no pane in the frames for the painter: FLUX makes a white board of it. The stage leaves the pane out there, and the moving film has it.
- Somebody far away gets only what can be seen from there: cap, hair, shirt, how he sits. With words about his nose, eyes or stubble the painter gives him a second, much too large face.
- A hand gets no number of fingers. "Five fingers" gave a hand seen from the side one more than there was. Say which ones are in front and which are half hidden, "every finger exactly where it is in image 1".
- Behind a door nobody has legs: leave trousers and shoes out of the words, or they are painted through the door.
- Bill has light stubble: "the same warm skin colour as his cheeks, with only a few tiny, sparse dark dots". The words beard and grey make a beard.

## What is ready
- Painted, filmed and with sound, in the app: the first eight seconds, discovery to recognition, for somebody at the wheel of an open car in a red evening. It is the first panel under a gaming nostalgia video. `meetingOf` in `src/encounter/story.js` says whether a story fits; others are still told in the older way.
- As a rough 3D film only: all nine beats up to the wave at the end, about a minute, in `whole` in the same file. Out of gas, the can on the right, lifting it, the fuel cap, pouring, putting the can down, a hand on his shoulder, the engine, goodbye. The next part takes its beats from there: play it through, show the rough film, choose the moments to paint, and film it piece by piece.
- When a story needs something new (another vehicle, somebody on foot, another light), teach it to the stage. Don't fall back on a hand laid over the film.

## What Augustin said
- Yes: "I like the leg moving, the hand swing." The painted look of the first trial: "Yeah, the photo on the right looks good."
- No: "right away, boom, he's talking to him, he sees him. The gas can's right in front of our faces." The viewer first sees somebody, notices what is wrong, talks to him, understands, and only then finds the can on the right and picks it up.
- No: "It just looks like AI gore slop." That was a still hand with a can over a nearly still picture.
- "It should be all flowing, no cuts. It has to be all one motion."

## Never without a yes from Augustin
Paid services, downloads beyond the ones allowed (Union Control and the 3DREAL add-ons for LTX-2.3), full-length renders, filming before the pictures were approved. Everything is for private use: game characters come from Augustin's own references and never go into the public repository.
