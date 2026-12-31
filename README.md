# Nostalgia Studio

Say in one box what you want to make, and get a finished vertical video. Pictures, video, voice and sound are made on your own Mac with free tools and AI models. Two things can come from a paid service, each only after you connect your own account: the script from Claude, and the voices from ElevenLabs.

1. Type your idea the way you would say it, and add pictures or videos if you have them. The app picks the kind of video, the length, the look and the voice, and shows its choice under the box. If the text doesn't say how long it should be, it asks. Name a time, such as "the summer of '94" or "the late 80s", and the things in the pictures are from then. **Choose everything yourself** has all the settings, and nobody needs them. Beside the box are four moving examples of what can be made: press one, and its idea goes in the box for you to change.
2. Press the button. For a story that is **Make a quick preview**, to judge it before the long work begins. In In This Town the app writes the story, records the narrator, films every line and mixes the sound into a small video. In Cartoon Shorts, Cinematic Shorts, First-Person POV and Custom the preview is made of the painted pictures: they come with the voice, the sounds, the words and a slow move of the camera, and nothing is filmed yet. When you like it, press **Make the full video** right beside it. It uses the same pictures and the same voice, so nothing is made twice. To leave the Mac alone for a night, press **Or make the full video right away** under the first button instead. Everything else is made at once, and all of them can show you the pictures first.
3. Under every finished picture, clip and video is a box: type what should be different, and it is made again from there. In a finished video, pause at the scene you mean. You can also change any shot, the words, or use your own voice instead of the narrator. The app makes only what changed.
4. **Save to Downloads** when you like it, and say whether you liked the video. The next ones learn from it.

A finished "In this town" script can be pasted into the same box. It is then said and filmed word for word.

## The kinds of video

| Kind | What it is |
| --- | --- |
| In This Town | A town with one strange rule, in the Film town look |
| Cinematic Gaming Nostalgia | You meet somebody from a childhood game in the real world |
| First-Person POV | Something you remember, through your own eyes |
| Cartoon Shorts | Funny shorts in a drawn style |
| Cinematic Shorts | A small film that the camera watches |
| Scene Editor | Your own characters and pictures, brought to life and directed scene by scene |
| Custom Creation | Every choice is yours |

Each kind has its own settings, and nothing of one kind reaches another. Settings can be saved as a preset or as a new kind of video. They are in `src/modes.js`.

## How a story is planned

Cartoon Shorts, Cinematic Shorts, First-Person POV and Custom Creation go through ten stages before and while they are made. Each has a fixed input, a fixed output and a check of its own, in `src/production/`:

| Stage | What it settles |
| --- | --- |
| Creative director | With the free writer, five ways to tell the idea, of which only the best become stories. Then who it is about, what they want, what stands in the way, how it ends |
| Screenwriter | Whole sentences that can be said in the time of a scene, each with a direction for the voice |
| Storyboard planner | How every scene begins and ends, who is in it and where things are |
| Character and place keeper | One clean picture of everybody and of every empty place, which all scenes copy |
| Cinematography director | How close, and a reason for every movement |
| Animation director | One action for every scene that fits in its time |
| Video editor | How long every scene stays |
| Sound and narration director | Which voice, and if it lives or reads |
| Continuity supervisor | That nothing jumps, disappears or shows up twice from scene to scene |
| Final quality control | What is still open before the video counts as good |

A story in which nobody wants anything, nothing goes wrong, or the end has nothing to do with the start goes back to the writer with what is wrong. If it stays like that, it isn't filmed.

Each kind of video is directed in its own way, in `src/production/direction.js`, and two videos of one kind in a row are not built alike:

| Kind | How its stories are built | How it is told and filmed |
| --- | --- | --- |
| Cartoon Shorts | A plan that goes wrong, somebody gets it wrong, or three times the same task | With a straight face. Hard cuts, one or two big words at a time, and a camera that stands still for a joke |
| Cinematic Shorts | A question and its answer, one last time, or a plan that goes wrong | Quietly and with few words. Slow camera, soft changes to a new place, small words at the bottom |
| First-Person POV | How it always was until one day, a dare, or a plan that goes wrong | Like somebody who remembers it while they speak. The view only does what a head can do |
| Custom Creation | What fits the idea | Close to the idea |

**Stories that are written already.** In This Town has ten (`src/ready-stories.js`), and Cartoon Shorts, Cinematic Shorts and First-Person POV have thirty-three together (15, 10 and 8, `src/production/ready.js`): each with a plan for every picture, a note for the voice on every line and a real recording for its sound. **Give me an idea** offers them first, every time another kind of video, or the kind that you chose yourself. Under the box the app says when a story is written already. With another idea or another length, or when you ask for a new story, the writer writes one.

**Real sounds.** The video AI makes a sound for every clip, and that one often crackles. So the app reads in the plan of a scene what should be heard, such as a clock or a glass that breaks, and plays a real recording of it instead (`src/heard.js`). What falls or breaks is heard at the moment when it does, because the clip lets hear where that is. Outside, there are birds, crickets, waves or a street far behind the voice. Only a sound that nobody recorded stays the one of the clip, very quietly. Without a plan, such as in scenes that you wrote yourself, the clips keep their own sound, and it is never made louder. Beside somebody who speaks nothing may crackle: ticks, steps and knocks stay well below the voice, however short they are, and whatever ticks or crackles by nature, such as a clock or a fire, is a little softer.

**The camera.** The video AI moves what is in the picture, and the app moves the camera. Told to come "slowly closer", the video AI came twice as close in four seconds, and what the line spoke of slid out of the picture. So in these kinds of video it hears that the camera stands still, and the app comes a little closer or goes back while it cuts the film, by a few percent, with a soft beginning and a soft end (`src/production/camera.js`, `src/cutting.js`). In First-Person the viewer takes one small step. A clip whose camera runs away from the plan is noticed and filmed again, three times at most, and the review says it when none was better. Somebody who jumps from pose to pose, with stillness in between, is only pointed out in the review: in 41 real scenes that measure found the one that jumped and nothing else, which is too little to film anything again for it.

## Checking a script before anything is filmed

"Check a script" at the top looks at the words of a story before the Mac spends hours on it. It is free, needs no AI model and works
without Claude. It gives at most 15 of the 100 points of a finished video, because words alone show no more: 6 for the opening, 4 for the
story and 5 for the pace. Every kind of video has its own rules, in `src/story/`. "Think up other first lines" asks the free writer. Lines that it only copied from the story, that are about something else or that give the ending away are left out, so sometimes fewer than five come back.

Two more parts of the same folder work after a video is finished. The check of a finished video finds a pause in the talking that is too long for its kind, also when a street or rain can still be heard, and the repair cuts the scene before it shorter (`cuts.js`). No line is ever cut, and no voice is asked again for it. And `traits.js` counts how a story is built: how it begins and ends, how fast it is told, how long its lines are and who speaks. Next to somebody's own verdicts that shows what they like. With fewer than four judged videos on each side it only says that it is too early.

What it can and can't do, measured on seven good town stories that were damaged on purpose (`test/story.test.js` keeps the main cases):

| Damage | Noticed |
| --- | --- |
| A greeting as the opening | 7 of 7 |
| A rule that is explained away | 7 of 7 |
| All lines equally long | 7 of 7 |
| Half of the story is missing | 7 of 7 |
| The ending of another story | 4 of 7 |
| Lines in the wrong order | 4 of 7 |
| Lines from other stories in between | 3 of 7 |

So full points mean that no fault was found, and not that the story is good. Whether it is funny, only a person can say.

The idea comes from the [YouTube agent skill](https://github.com/Jakeschincariol/youtube-agent-skill) by Jake Schincariol (MIT). Four of its
eleven skills are in `.claude/skills/`, word for word, and `yt-nostalgia` says how they are used here. The app can ask their Python tools
itself (`src/pack.js`), as a second opinion that isn't counted: they were made for advice on camera. From the Terminal:
`node scripts/check_script.js --mode town --seconds 70 story.txt`

Nobody has watched these videos online yet, so there are no numbers about viewers. `readRetention` in `src/story/results.js` only reads a
file that a video platform gave out, and says nothing without one.

## Checking a video scene by scene

**Check it scene by scene** plays every scene and lets you keep it or say what is wrong with it. Nothing counts as good because it was made: only you can keep a scene, and a kept scene stays as it is, whatever changes around it.

- **What the app measures:** darkness, frozen or flashing pictures, jumps, colours that change, length, size and loudness (in a quiet film where somebody only says a line now and then, the words have to be as loud as in other videos, and the wind around them may be as soft as it likes), and with three free tools also faces, things and steps, see [Measuring instead of guessing](#measuring-instead-of-guessing). It says so in plain words, and says what only eyes can judge: who should be there, where things are, how the scene ends.
- **When something is wrong,** press what it is, or write it. The app looks for the likely reason first and makes only that part again: the clean picture of a character, the plan of the scene, its picture, its clip, one line of the voice, or the cut. After three tries it stops and asks you (`src/repair.js`, `src/tries.js`).
- **One mistake in a good picture** is put right in that picture, because a new one would bring new mistakes. Write "why does the car have eyes", and only that changes. Press "Looks different", and whoever looks wrong is copied from their clean picture again. Or press **Draw over it** and draw over what should go away, with a few words for what should be there instead, if you like: only that spot is painted again, and everything else stays dot for dot (`src/wipe.js`). Asked in words to take away one of two gulls, the picture model took both. Drawn over, only the right one went away.
- **The clean picture of somebody or of a place** is copied by every scene, so a mistake in it comes back everywhere. Press **Change this picture** under it: write what should be different, such as "light stubble, not a full beard", or draw over what should go away. Only that is changed, in the picture and in the words. The ones from before stay under it, up to four, and when you take one back, the scenes that were painted from it count again.
- **Before and after** play next to each other, and you take the better one. Earlier videos can be compared and brought back whole.
- **Gemma's hints.** The free writer can also see a little, and the installed files already hold what it needs. When a video is finished and nobody has started anything else for a minute, it goes through the scenes by itself, and it makes room as soon as you start something. It looks at three moments of every clip and says who and what is in them. The app compares that with the plan of the scene, so Gemma never hears what should be there. Whoever it sees is asked for once more, alone, because it makes up small animals in dark pictures. The head of a person who is there alone is cut out and laid next to the one from the clean picture. What most moments agree on is shown as a hint, and the scene gets a question mark. It keeps, rejects and repairs nothing, and the app counts how often it was right from what you say about the same scenes (`src/eyes.js`). Tried on one moment of 39 scenes from three older videos, with the same model in another packing, it noticed all 18 scenes with somebody twice or a stranger in them, with 3 false alarms in 18 good ones, and 10 of 15 missing things, with 1 false alarm in 24. It noticed 5 of 7 changed faces, with no false alarm in 15. It can't judge hands and legs.

## What worked

The app writes down everything it makes, in one file in its data folder, `record.jsonl`: the words, the settings, the seed, the model, the pictures it was copied from, the time, the memory and the cost, and what you said about it. **What worked** at the top searches in it. When something goes wrong again and again, such as scenes with two characters, the app says so and plans around it, and you can switch that off. This is counting and not training: the AI models stay exactly as they are.

## Three short tests

**Tests** at the top makes the first scenes of In This Town, Cinematic Gaming Nostalgia and Cartoon Shorts in the new way, about 10 seconds each, next to the beginning of an older video. Both end where a scene ends, because nobody can judge half a sentence. It measures the time, the memory and the credits, lets Gemma look at an older video, and films the same two seconds in five sizes to find out how sharp this Mac can film. The third test waits until you have said what you think of the second. **Make only this one** below a test makes it by itself, also the one that waits. You say whether a test is better, never the app. When it isn't, or when an update tells the story of a test in another way, **Make it again** films it anew and puts it next to your last try.

## The Autopilot

**Autopilot** at the top makes videos while you do something else, also overnight. The Mac stays awake by itself as long as there is something to do: leave it plugged in and open, the screen may go dark. Everything stays on the Mac: it can't post anything, and there is no account to connect.

- **Four ways to work.** In **Manual** you decide everything, and it makes only what you ask for. In **Copilot** it thinks up ideas and makes them, and waits for your OK after the idea, the story and the pictures. With the story it says who will speak it and, when that is a voice of your ElevenLabs plan, how many credits it takes. After a no it writes a new one, and the one that you sent back stays beside it, so you can still take it. With the pictures it shows a quick preview, with the voice, the sounds and the words, before anything is filmed. Tap a picture that is wrong, write what should be different, and only that one is painted again. In This Town the preview is the whole film, drawn small. In **Internal Autopilot** it thinks up, makes, checks and repairs videos alone and saves them. **Public Autopilot** is locked, because it isn't built.
- **What it does for one video:** it looks up what worked and what went wrong before, thinks up ideas from a few words that it draws by itself (a crab, or a key in a closed cinema), compares the best of them with two of the app's own list (an idea that needs a whole group in the picture waits behind the others, because groups are hard to paint), writes, paints, films, checks the finished video, makes only the faulty scenes again, and keeps the better version. Each step is saved, so after a crash, a restart or a stop it goes on where it was. When you make a video yourself, that one comes first. Cinematic Gaming Nostalgia is not one of its kinds, because there you look at the pictures yourself before anything is filmed. In This Town is a 3D scene that a browser draws. When no page of the app is open, the app opens a browser without a window for that, see "The Film town look". Only on a Mac where none can do it such a video waits until the page is open, and other videos are made in the meantime.
- **Every second video is a story that is finished already,** as long as there are some left: those that came with the app, with a plan for every picture (see "Stories that are written already" above). Nobody has to write them, so they are also made when the free writer is missing. With a wish of yours it always writes a new one.
- **It reads its own story before it paints anything,** like somebody who scrolls through videos. One that is only a list of pictures makes room for another: first one of the two others that were written with it, then the same idea told in another way, then another idea. Of three that nobody would watch it makes the best, and in Copilot you read what it thinks of it. An idea of yours always stays. This needs a writer that has passed its test, see "The report of a video" below.
- **It never runs away.** A scene is made again at most three times and then waits for you. There is a most for each day, for each piece and for tries after an error. What is tried again says what went wrong and at what time that is, and **Try it now** doesn't wait for it. It waits when the Mac is on battery, short of memory or short of disk space, and says so in the line of what waits. Whatever an AI model makes waits for the 20 GB of the settings. When it only looks at a finished film, 8 GB are enough, and a scene that is put together out of your own files needs 2 GB. When you have pressed the button yourself, neither of these two waits for the socket or for the night. When you look at the page, this is measured again. **Emergency stop** ends everything at once, and only you can start it again: "Start again" lets everything go on where it was, and whatever you order, answer or let go on afterwards is made.
- **Money.** It only uses what is free until you allow something else under **Settings**: the voices of your ElevenLabs plan, or Claude up to a limit you set, never more than $45 a month. For a video that you start yourself the page shows beside the button which voice speaks and how many credits that takes. Something paid is asked for a second time at most, and then it waits for you. The same goes for experiments with your own videos, and for the rest of a story after its test.
- **A first-person film, scene by scene.** Once you have begun one with **First-person meeting** (see "Your own characters and things" below), the Autopilot works on that film and on nothing else, also in the night. It makes one scene, compares it with your own pictures and with the end of the scene before, and shows it to you with what it found: alone, or with **Your film up to here**, which plays all scenes before it too. Once a voice has said your words, you hear them in both. Only after your yes comes the next one, and **Keep it, and make the next one** also puts it together when it isn't there yet, with the words that you wrote for it. After **Something is wrong** you see what the app can change in that scene by itself, one press each, such as **I walk slower**, **I keep looking ahead on the way** or **I look longer at the beginning**. It makes the scene again with that and nothing else, the scene after it still begins exactly where this one ends, and the next question tells you what you wanted. Anything else you write down. Your words then stand in the scene itself, where you change it: the app never guesses what you mean. While you are still changing something it waits for five quiet minutes, and a scene that you change after your yes is shown to you again. Nothing begins before your yes to the opening picture and your choice in the movement test. When every scene has its yes, they are joined to one film, and that one is checked as a whole. **Other videos too** in the settings lets it make the other kinds of video again.
- **Your lines in it.** Once every scene has your yes, the window says whose voice your lines get, which is Sean's unless you chose another one under **Voices**, about how many credits of your ElevenLabs plan that takes and how many are left. Nothing is said before you press **Let Sean say them**, and one press is one try. All lines are said in one go, so that the feeling runs through them. Then you hear every line. With **Change it** you have a single one said again, for example "quieter, close to tears", and the others aren't paid for again. Every take of a line stays, with a small button each: press one, and you hear it and have it in your film. That takes no credits. A scene stays exactly what you said yes to as long as your words fit into it. When they need more time than it has, only that scene gets it, is made again and waits for your yes, and the next one still begins exactly where it ends. When you go back to a shorter take after that, the scene from before is back too, together with your yes. In this film no other voice ever steps in by itself: when Sean can't speak, for example because your plan has too few credits left, the window says so, as soon as it knows it also with the day on which new ones come, and the film waits until you try it again or take somebody else under **Voices**. Lines that you have recorded yourself (**What you say** in every scene) stay yours. **Leave the words out** makes the film without them, and **Put my words into it** takes that back later.
- **When something in the finished film isn't right.** Stop the film there, and press **Something is wrong here** beside it. The app knows which scene that is, and shows what it can change in it by itself, one press each, such as **I walk faster**. Only that scene is made again. You see the new one and the one before, your film stays as it is until you say yes, and after that it is joined again. **The one before was better** takes the other one back, and the film is finished again as it was, so nothing is lost by trying something. You don't have to wait for the app's own look at the finished film, which takes some minutes: whatever you press comes first, and the look goes on afterwards. With **The line should sound different** you hear your lines once more, which takes no credits, and can have a single one said again. What the app can't change by itself you write down: it stays beside the film with its moment until that scene is another one, and **Copy it for Claude** copies your words together with what the app knows about the scene, such as what stands where, how long it is and what was measured in it. No key, no picture and no name of a folder is in it, and nothing is sent by it: you paste it into a chat yourself.
- **Its scenes filmed by the video AI, when you like that better.** When you chose version C in the movement test, the window offers it as soon as a scene has your yes. (With the others the scenes stay as the app draws them: D is that drawing itself, in A nobody knows where the video AI moves its camera, and in B it can't see how fast you walk, so your files would slide over its film.) The video AI is shown the scene without anything of yours, and films the place and your own hands, legs and car along it, so that they look real. Your files are laid over that film exactly as they are: the app measures in every picture how far the ground around them has moved, and they go along with it. The video AI also changes light and colours while it films, so every picture of the film gets those of the app's drawing. You see both versions side by side, the app's own drawing and the film, and take one, or have it filmed once more, three times at most. One scene comes first. Only when you liked its film better, the window offers to film all the others, and each goes on from the film before it. Where a film meets a scene that the app has drawn, the finished video goes over softly from one into the other, within a second in which both show the same moment, so grass and light don't change at once like at a cut. **Join them as they are** always stands beside it, and until you choose nothing changes in a scene. A film that doesn't follow its scene is made again by itself, and after the third one the scene stays as it is. In version A the video AI gets only words and moves its camera as it likes, so nothing would fit over its film. A place that is your own picture is never filmed like this, because the AI would paint it anew. How well it works was tried with plain test shapes and simulated films: usually your files are within 1 or 2 of 1080 points of where they belong. The real video AI has filmed the eight seconds of the movement test, and no scene yet. It was off by 0 to 3 points from its drawing, but it paints the grass anew: where the head turned fast it made brown squiggles out of the blades and blurred the hands. The app's own drawing stays clean there, so look at such moments before you choose.
- **New videos are 8 seconds long** until you allow longer ones in the settings.
- **My own characters** is one of its kinds of video. Whoever stands in your library plays, in one of three ways that you choose once in the settings, or anew for every video: your files moved, the video AI, or both together (see "Three ways to animate them" below). With your files, the app puts one of twelve small meetings together by itself: who, where, in which light, what you say, and what the character does. In three of them you do something yourself: you sit in your own car, see your character outside, open the door and get out, you pick something up and hand it to your character, or you fill up a vehicle out of a can and its engine starts. For the last two the library needs a small thing that can be carried, and whoever gets it has to be sharp from close by. Nobody does more than their file can: only a 3D file with a skeleton walks up to you, and a flat picture looks at you when you have marked its eyes once. With the video AI alone, it thinks up a small story, and paints and films it after your pictures. Somebody out of a game, and a photo of a real person, only play in a video that starts by itself when you ticked them for it.
- **Copy it for Claude** (below every error, beside "What happened", and below a finished experiment) copies one text to paste into a chat: the version of the app, how long every picture, clip and step took on this Mac, what was wrong, who chose what, and the end of what the picture and video models wrote down. No key, no picture and no name of a folder is in it.
- **What it learned** has a report for every day, what goes wrong most often, which repairs helped, how often you made the story that the app had chosen, and suggestions that you can take over. This is counting: no AI model is trained.

It needs Node 22 or newer, which the install line brings. With an older one the app works as before, without the Autopilot.

## The test of this Mac

Under **Autopilot**, **Test this Mac** is one button. The app then shows on this very Mac what it can do, and writes one report. It takes between one and two hours in which nobody has to do anything, costs nothing, and your own videos are not touched: the test drives a second copy of the app with a folder and an AI engine of its own.

- **What it does:** it looks at what is installed, and uses every AI tool once. Then the Autopilot makes a first-person film of seven scenes with plain figures of the app's own: you sit in your own car, see somebody in an old cart, get out, walk over, bring a can, fill it up, get one glance, and watch it drive away. After every scene it waits for a yes, which the test says here, and five mistakes are put into its clips and one into the sound of the finished film on purpose to see whether they are noticed (`src/mactest/first-person.js`). The Autopilot makes a video of 8 seconds by itself. In the middle of painting that copy of the app is ended as in a crash, and in the middle of filming the emergency stop is pressed. Mistakes are put into copies of the finished video on purpose (black, flashes, a picture that stands still, a cut that nobody planned, a zoomed still, no voice, far too quiet), and Gemma is shown the same man twice. One scene is broken, and only that one should be made again. The AI Lab makes two versions with one difference. An opinion is given, the app is closed and opened, and the next video has to begin with it. An In This Town video is made while no page is open, and every browser of this Mac shows how fast it can draw. A small figure made of blocks stands for your own characters: its file is moved without any AI, the video AI films the same scene, and then both together, so that the report shows all three ways next to each other. In between, the Autopilot makes a small meeting with it by itself, in which you pick up a can and hand it over. Then Gemma gets the film of the figure as it is, with the figure in it a second time, and the place without anybody, and has to notice which one is right. At last it looks at the memory and the disk, and finds out how sharp this Mac can film.
- **What comes out** is one line for each part, such as "Crash recovery: works", with what was seen. Files are compared and programs are counted. Nothing is taken from what the app believes about itself.
- **Save the report for Claude** gives one file for the chat, with the pictures and the video of the test inside and every number behind it. No key, no name and none of your own videos is in it. **Copy it as text** is the short form.
- A test that was stopped, or that ended because the Mac was shut down, goes on where it was. Whatever breaks off in one part doesn't end the others.
- **What is proven, and by what** is the table below it. That something is built proves nothing yet, so each kind of proof has a column of its own: the automated tests, whole runs with stand-ins for the AI, runs with the real AI on another computer, and this Mac. The columns from other computers are written down by hand with their numbers and their date (`src/mactest/proof.js`). The last one is filled in by the test alone, and stays empty until it was here.

## The report of a video

When a video is finished, **Let the app check all of it** (or the Autopilot, by itself) goes through 32 things that can be wrong (33 when your own files are in it), from somebody who is there twice to a weak ending. Some are measured in the finished file, some are Gemma's impression, some only you can judge, and the report says which is which and how sure it is.

- **100 points,** with other weights for each kind of video. Points are only given for what was really checked. The rest is shown as "not checked", and when that is most of the video there is no number at all. A film without a single cut loses nothing for its cutting. However many points a video has for how it is made, it is only called a strong candidate when somebody has judged its story too. In the settings of the Autopilot you can change how much each part counts for a kind of video, and what the points mean. Then every report is counted again.
- **A serious mistake counts more than any points.** A video with a doubled character doesn't pass, however good the rest is.
- **What you say counts most:** a thumb, a number, a word, or good and bad for the beginning, the story, the feeling, the voice, the look and the sound. The app keeps count of how far off it is from you, and says so.
- **What Gemma thinks of a story** counts as much as it was right on stories whose mistake was known (`node scripts/count_judge.mjs out.jsonl` counts that on the Mac). Until that is counted it is an impression, and the report calls it one. Which one of two texts is better was counted on 29 December 2026 with 88 pairs: when it chose one, it was right about 35 of 39 pairs of whole stories, 27 of 30 first lines and 12 of 12 ideas. It chooses by how sure it is, in both orders, because its word alone is nearly always the one that it read first.
- **Would anybody watch it to the end?** Before Gemma may say that, it takes a test on this Mac, once, as soon as its opinion is needed: three short questions about each of 27 stories that somebody knows. Seventeen are finished stories of the app, eight are only lists of pictures without a plot, and two are older videos that the person who watched them didn't like. When it can tell them apart, a story that it would not watch to the end is called too weak, however beautiful the pictures are, unless you say that you like it. When it can't, nothing rests on its opinion. A story that you call good or bad in the report of a video joins the test and counts as much as three of the others, so the limit moves to where you draw it. "What it learned" shows how the test went (`src/inspect/worth.js`, `exam.js`).
- The points say how well a video is made. They never say how many people will watch it.

Counted on 39 scenes of three older videos whose mistakes are known, with what the real Gemma said about three moments of each: somebody doubled or strange was found in 17 of 18 scenes with 1 false alarm in 18, missing things in 10 of 15 with 1 in 24, changed clothes only in 2 of 7. That is about scenes with a plan. Clips that begin with a picture of yours are compared with that picture. How often Gemma is right about those, nobody has counted yet. The free tool *Things* was counted, see below. Hands, and whether they really hold what they touch, are not checked by anything in a painted video, and the report says so. Faces, steps and sliding feet can be measured, see below.

**In This Town** is drawn out of a 3D scene, so there the page measures it while it draws: whether a foot slides, somebody floats or sinks in, two people stand in each other, somebody freezes, or words lie on a face. Of 35 such faults that were put into finished scenes on purpose it found all 35, with no false alarm in 139 scenes without one. The faults were large enough to be seen; smaller ones are not mentioned. When the Autopilot repairs such a scene, the director of the town tries another idea, and it is measured again.

### A film with a direction of its own

A first-person meeting comes with a direction, a list of 23 rules for the whole film: the driver stays seated and doesn't move, their face never gets clearly narrower than it was drawn, only you speak, your eyes stay up and go down to the ground only for a moment, one glance to the side and then forward again, one can and it isn't in your hand at the start, the can is large enough in the picture when you find it, the fuel cap is opened before you pour, every scene goes on exactly where the one before ended, the finished film shows every scene the way you said yes to it (both are laid next to each other, picture by picture, `src/inspect/shown.js`), no cuts, no zoom, no words on the screen, 25 to 35 seconds, your lines each once, silence between them, the door, your steps and clothes, the can, the gasoline, the engine and the wind can all be heard, only the wind is left in the end, it drives away from left to right and up the hill, the empty sunset stays and then it slowly gets dark, the ground stands still and only blades of grass sway (measured in every scene right after it is drawn, `src/inspect/ground.js`), everybody looks like your own pictures, and the same files in every scene.

Most of that is worked out from the scenes as they stand, four times a second, before anything is filmed (`src/inspect/direction.js`), for example that the eyes of the driver are in the picture and large enough when the glance comes, that the wheels turn, that your head follows the vehicle once and then rests, and that it is out of sight for three seconds before it gets dark. What only the finished film can tell stays open until then. The list says what isn't as it should be and in which scene. What becomes of it is your decision: **Show me** beside it plays the film at that moment, and **Change scene 3** leads to what the app can change in that scene. A finished film is looked at the way it was joined. A scene that you have changed since then, or another take of a line, belongs to the next one.

**Does the ground stand still?** Blades of grass move in the wind, and the soil under them never does. So as soon as a scene is made, the app looks at its ground (`src/inspect/ground.js`). It knows where your eyes are at every moment, so it can cut small pieces of the ground out of two pictures of the clip, move them the way your head has moved in between, and lay them over each other. Soil that stands still lies on itself, to a tenth of a point of the picture, also while you walk or turn your head. When a quarter of the pieces lie more than one and a half points beside themselves (in a picture that is 1080 wide), the question about the scene says so, with the second at which it happens. Whatever your hands, your car or your own files hide is left out. A film of the video AI isn't looked at, because its ground goes its own ways.

The app knows every single sound that it has laid under your scenes, so it can look for each of them in the finished film (`src/inspect/sounding.js`). It makes the sound once more on its own, finds the moment at which it fits best, and compares how loud it is there with everything else, in 18 parts of the tones that a phone can play. So it notices a sound that is missing, comes too late or is covered by the words. The same is done with each line of your voice, and there the app also measures how well it can be understood over the wind and everything else. The report names the second at which each kind is heard first, so that you can listen yourself. Whether it sounds real is for you to say. A film remembers which sounds were put into it. So when a newer version of the app has more of them, nothing is called missing. The window of the Autopilot says how many there are by now, and **Put them into the film** joins your scenes once more, exactly as they are.

Every scene is looked at as soon as it is made (`src/inspect/scene.js`): does everybody still look like your pictures, can the glance really be seen, and does it begin with the picture on which the scene before ended. For that last one the app compares three pictures of each, piece by piece: how far something jumps there, and how much its light changes (`src/inspect/joints.js`). Whatever moves within the scenes anyway doesn't count. All of that are hints. When a program breaks that one of these looks needs, the scene is shown to you all the same, with a line that says what the app doesn't know.

### Measuring instead of guessing

Gemma is one opinion. So before it is asked, the app measures in every scene whatever can be measured (`src/sight/`, `scripts/sight/`). The colours of clothes need nothing for that. For the rest there are three free tools of others, each with one button under **Autopilot**, **What it can check**. A tool is fetched only after that press, from one pinned version whose sum is checked, and it runs only on this Mac, in the OpenCV that the app has anyway. Without a tool, the report says that nobody looked at it. What was measured shows up in the review, in the report and its points, and in what the Autopilot repairs. It is a hint as well: it keeps nothing and rejects nothing.

Every tool was counted before it came in, on 29 and 30 December 2026, on another computer:

| What | Tool | Found | Wrong alarms | Counted on |
| --- | --- | --- | --- | --- |
| Somebody else in one scene of a video | Faces, 63 MB (SFace, DINOv2) | 91 of 100, or 72 of 100 while there are no other scenes to compare with | 2 of 100, or 0 | 2,000 made-up videos of five characters: a clean picture, three to six right scenes, up to two with somebody of a similar kind |
| A face that turns into another one in a clip | Faces | 312 of 320 | 1 of 26 | Clips into which another face was put halfway, and the same clips without it. The wrong one has a cut in it |
| Clothes in another colour | none | 365 of 365 | 1 of 106 | The same clothes in another colour, and in another light. A shirt that only loses its pattern is not noticed |
| Something planned is missing | Things, 618 MB (OWLv2) | 11 of 12 | 0 of 20 | The scenes of two older videos. Gemma found 8 of them, with 1 wrong alarm |
| Feet that slide | Steps, 331 MB (YOLOX, RTMW) | 82 of 100 at 0.4 body heights a second, 96 at 0.6, 59 at 0.3 | 1 of 58 | 70 clips of people who walk in real films, of which 58 could be followed, and the same ones with a slide put in |
| Legs that don't take turns | Steps | 17 of 18 | 0 of 23 | Those that are seen from the side, and the same ones with both legs made to move as one |
| Your own flat picture looks different in the film: a larger head, another head, other colours, melted lines, somebody else | none | 1,543 of 1,655 | 0 of 380 | 84 pictures out of 28 scenes and 12 short films, twice a second, that the app drew with six test files in three places, the right ones and the same ones with a mistake put in, one moment at a time. It noticed somebody else 387 of 387 times, melted lines 376 of 378, a larger head 366 of 374, another head 187 of 213 and other colours 227 of 303. Of the 112 it missed, 72 were a small flower pattern in other colours. At about 1 of 20 moments, mostly where something was very small, it said that it can't tell. The same goes for something so plain that it has no lines of its own, such as a red shape |
| Two scenes that should go on from each other and don't: something stands or looks a little different, is nearer, or has other colours or another light | none | 88 of 92, and 3 were left to you | 0 of 13 | The six places where two scenes of a first-person film with plain figures meet, as they are and with one small mistake put in, and seven places in an older film. The one that it missed was a vehicle far away that was a little darker. Four real cuts in the older film were found too |
| A small jump where two scenes meet: everything, or only a part as large as a head, lies 3 to 12 points of 1080 aside, or up to 1.5 % closer | none | 118 of 120 | 0 of 159 | Drawn pictures of five such places in a first-person film with plain figures, half of them with grass that a newer version of the app draws more clearly, on 31 December. The right ones are places in films made here. Before that day, when the check only looked at the picture as a whole, it found 78 of them |
| Your own characters twice, somebody strange, or somebody gone | Things | 24 of 25 | 0 of 69 | 42 pictures of five drawn figures on a painted hill, right ones and wrong ones, 30 clips of two older videos, each next to the picture that it began with, and 22 pictures of the viewer's own hands and knees. In 12 of the 30 clips it said that it can't tell, and there Gemma's word counts. One of them is the one that it missed: somebody who was only there at the very end |

**Your own characters and things.** When a video uses something out of your library, every scene is laid next to the pictures you gave the app. A thing is also looked for when it has a name that only you know, such as "Betsy" for a van: by what you wrote about it, and first the app makes sure that it can tell it at all. In 12 scenes of an older video it saw all 18 things that were there, and noticed 1 of the 2 scenes where one was missing. A drawn face next to a 3D figure is hard: of 5 scenes with a wrong face the tool was sure about 1, and it called none of 6 right ones wrong. About the others the app says that it can't tell, and Gemma looks too.

**Does it still look like your picture?** Whatever you brought as a flat picture is laid over the film, at the place where the scene has it, and compared piece by piece (`scripts/sight/alike.py`, `src/sight/alike.js`): the lines, the proportions and the colours, in whatever light it stands. What is outside of the picture, or behind somebody else or a bush of the place, is left out, and so are wheels while they turn, and whatever is in a hand. Whoever you have put into a vehicle is compared together with it, and by themselves with their own file as soon as the app has turned them towards you, or when you are so close that you see hardly more than their face. While hardly anything of it can be seen, nothing is said about it. A scene that the app draws itself is looked at twice a second, and something has to be wrong at two moments in a row before it is said. In a clip of the video AI only the first picture is known, and from there on every figure is followed for as long as it can be. Whoever turns or walks there looks different and is right all the same, so then you are asked. When the eyes of a figure are marked, a glance to the side is seen as well, and is no mistake. It can't tell anything about 3D files, about whatever is smaller than about 70 points in the film, and about the back or the side of somebody of whom it has only the front.

**Who is there** is counted by asking *Things* for people, animals and figures, because your own character may be any of them. In a first-person video that alone took the viewer's own hands and knees for somebody, in 4 of 11 pictures. So it is asked for hands and legs as well, and what fits those is nobody else. With that it was right in all 22 such pictures, and no figure got lost. Of a figure made of boxes it mostly says that it can't tell (in 15 of 18 drawn clips, in the other 3 it was right), of a flat one it was right in 7 of 8. The part of *Steps* that finds people was tried too. It missed about a third of the drawn figures, so it isn't used for this.

A face that is only a little off, Gemma notices better, so there both look. Two tools that find hands were tried as well. They find a hand, but don't notice one finger too many. So hands, strange poses and what a hand really holds stay with you. On new videos all of this will be a little worse than here.

## The AI Lab

**AI Lab** at the top makes two or three versions of the same few seconds in which exactly one thing is different: the first line, the voice, how it is said, the cutting, the sounds, the camera, the length of a scene (where nobody speaks), the style, how a character stays the same, or the ending of a finished video. What is the same in all of them is made only once. Take a new idea, or one of your videos, which stays as it is. Of a long finished video only the first seconds are compared, unless its ending is what is different, and the page says before how long it takes. Every version has the same voice: when a voice from ElevenLabs may not be asked for another line, a free one speaks in all of them.

With **My own characters** the Lab puts a new meeting together, or takes a scene that you have finished, and animates it in the three ways: your files moved, the video AI, and both together. Of a finished scene it can compare the camera as well, unless you do something in it yourself, because then the camera is your own eyes. In such a film other things can be compared: how fast you walk, whether you look down on the way or ahead, how long you look before you do anything, how long somebody looks at you, how fast a vehicle drives away, and how much of the light of the place lies on your pictures. A test only shows a few seconds, from the scene on in which the difference can be seen, and nothing begins in it that would be cut off.

**Your first-person film comes first.** Once you have begun one with **First-person meeting**, the Lab opens with it. Choose one of its finished scenes, and the one thing in it that is different. Your film stays exactly as it is, because the versions are copies. When you have watched them and chosen one, **Take it into my film** puts it there, and it waits for your yes like every other scene. The clip from before is kept, so one press on version A brings it back. A single scene gets no points, because those are for whole videos. The app only says whether a version keeps what was decided about the film, whether everything still looks like your own pictures, and whether it goes over into the scenes around it. The light, and how everything is animated, are the same in all scenes. So they are decided once, in the opening picture and in the movement test, and not here.

A first experiment for a new idea is ready too, and one press makes it: a small story about a lonely scarecrow with three different first lines. The story came with the app, so nothing has to be written. When you have a first-person film, you find it under **A new idea**.

You watch the versions and choose first. Only then the app shows which one it would take and why. When you two don't agree, its reasons count less the next time. The version you like can be put among your videos.

Nothing is ever deleted by itself. Under **Autopilot**, **Videos**, the page says how much room your videos take. There you can delete the versions of finished experiments that neither you nor the app chose. What was learned from them stays.

## Your taste

Under **Autopilot**, **Your taste** shows what the app believes that you like, for each kind of video by itself, in ten things: camera work, realism, emotional intensity, animation, voice, storytelling, lighting, character appearance, editing speed and the overall style.

- **Where it comes from.** Whenever you judge a finished video, the app writes down what that video was like: its look, how the camera moved, how strong the feelings were, who the main character was, how fast it was cut, how its story was built, and whether its light is warm or cool, bright or dim, which is measured in the file. What you like more often than the others wins. A press for one part of a video ("Say more" in its report has all ten) counts more than a thumb for the whole, and a choice in the AI Lab counts for the one thing that was different. Your words count too: "the voice sounds like a robot" is read as voice, bad. The report shows what was taken from them.
- **What is done with it.** New videos get the look and the speed that you like at the first sign of it, because that is easy to see and easy to change. The writer is told about light, camera and feelings only when it is clear. Of several ideas those with your kind of main character come first, and in the AI Lab your taste is one more vote. An idea that names its own look, time of day or camera decides that itself. "What happened" of every video of the Autopilot says what it took from your taste.
- **You have the last word.** Press what you like, and it wins over everything that was counted. Any video can be left out, for example when it was only a test.
- Cinematic Gaming Nostalgia is shown there too, but its films are made in their own way, so nothing is changed in them yet.
- It is counting, no AI model is trained (`src/autopilot/taste.js`).

## Who writes the script

- **The free writer** (Gemma) runs on the Mac. It writes until you choose something else, and takes over whenever Claude can't. It has good and bad moments, so in Cartoon Shorts, Cinematic Shorts, First-Person POV and Custom it first thinks of five very different ways to tell a short idea. The best of them become three stories, and somebody who hears only their lines compares every two of them and chooses the one to make. When Gemma has passed its test (see "The report of a video"), a story that nobody would watch to the end is only made when there is no other one: before that, it writes up to two more, and is told what was missing. That takes a minute or two longer and costs nothing. The other two are kept as well: "It wrote 2 other stories too. Read them" below the shots, and in Copilot at the question about the story. **Take this one** makes that story instead, word for word, and only its scenes are planned. A story that you replace with a new one stays there too, up to three of them. It comes back as it was, only its pictures and clips have to be made again.
- **Claude** writes better stories and costs money, roughly 10 cents a script. Choose **Script writer** at the top right and paste a key from the Claude Console. The key is tried once and kept in a file on the Mac that only you can read. A script never costs more than 25 cents, and everything stops at a monthly limit, $5 to start with. The page shows what each script cost.
- With Claude on, your idea, your settings and the words of stories you liked are sent to Anthropic. Pictures, videos and voice never are.

Either way the app reads the script before filming. When it is too short, repeats itself or leaves somebody out, the writer gets it back with what is wrong. A story that stays much too short is not filmed.

Film town, **Blocky 3D world** and **Cube 3D world** are real 3D scenes. The page draws them, or a browser without a window that the app opens by itself, see "The Film town look". The other looks use the AI picture and video models.

## Only on this Mac

Tick **Only on this Mac** at the top and nothing is sent to Claude or ElevenLabs, whatever keys are saved. The free writer writes, and a free voice says the words. The keys stay, so taking the tick off brings both back.

## Several videos at once

Videos are made one after the other. The list on the left shows what is being made and what waits, and any of it can be stopped or moved up. The line is kept in `queue.json` in the data folder, so nothing is lost when the app closes or crashes. After opening the app again, **Carry on** starts it again.

Nothing holds the line up for ever. Every small program that the app starts has a time limit. When a picture is not there after 20 minutes, or a clip shows no progress for half an hour, the picture and video engine is started again and the piece is asked for once more. After a crash the app ends what the engine left running when you open it again, so the memory is free. When the voice fails, it is asked a second time. A video that you make yourself is then finished with a warning that names the scenes without words. The Autopilot never finishes a video without its words: it tries again later, or waits for you.

## The voices

Every kind of video has a voice of its own from ElevenLabs, so nobody has to choose one: Warren for In This Town, Jade for Cartoon Shorts, Sawyer for Cinematic Shorts, Caleb for First-Person POV, Sean for Cinematic Gaming Nostalgia, and Darian for the rest. All but Sean were picked from their descriptions and not by ear, so press **Voices** at the top right, listen, and choose another one for any kind. In This Town, Cartoon Shorts, Cinematic Shorts and First-Person POV are told by their voice from the start. Under **Choose everything yourself** any video can have a voice, or only words on screen.

- **Connecting:** paste a key there. A new key may do nothing at first, so set Text to Speech to "Access", Voices to "Read" and User to "Access" when you make it. It is tried once and kept in a file on the Mac that only you can read. Voices you added on the ElevenLabs website can be chosen too.
- **One take.** The whole story is said at once with the Eleven v4 model, with a short direction for every line, such as "worried" or "out of breath". Then it is cut into the scenes, with the time of every word. When you change a line, only that line is said again. Now and then a voice says its last word twice. The app leaves out what nobody wrote, and that costs nothing.
- **Credits.** Only credits already in your plan are used. The app stops before they run out and never buys more. Under every finished video stands what its voice took. A story of 70 seconds takes about 1,100, and one of In This Town about 1,700, because somebody talks all the time. Pressing **Stop** while somebody speaks doesn't waste them: the recording still arrives, and the next try uses it.
- Only the words of the story and their directions are sent to ElevenLabs.
- **When it can't be asked**, a free voice of the Mac says the whole video, and the video says so and why. Make it again later, and the right voice speaks. Only a first-person film with a direction waits for its own voice instead, see "Your lines in it" under The Autopilot.
- **Free voices.** Each kind of video has one of those too: Bella for Cartoon Shorts, Heart for Cinematic Shorts and Custom, Michael for First-Person POV and gaming, and the town narrator for In This Town. They are all in the one file that the installer adds, and their maker calls Heart and Bella the best of them. Press **Voices** to hear them and to choose others. They can't act, but they follow the same directions as well as they can: a whisper is slow and quiet, and a chase is fast.
- A video that was made with a free voice keeps it. A line under its settings gives it the new one.

ElevenLabs switches its older voices off on 31 December 2026. The app only uses ones that stay.

## The emotional narrator

In Cinematic Gaming Nostalgia, the grown-up player can talk to the hero, who answers only with face and body. Write "narrator" in your sentence, or tick it under the settings. The writer adds acting cues in square brackets, such as `[swallows]`, which are never heard as words.

Sean speaks him, once he is in **My Voices** at ElevenLabs. His lines are mixed over the wind and footsteps, so another take never makes a clip again. Without ElevenLabs, the emotional voice on the Mac says them: Maya1, which turns the cues into real chuckles, swallows and sighs. The installer offers it. Without that one, a plain free voice says the lines without the acting, and the video says so.

## The Film town look

A recurring cast (Kevin, Mike, Dad, Mom, Grandma, the Mayor, Officer Greg, Chad and Homeless Dave) lives in one town with thirteen places outside and fifteen furnished rooms. An automatic director reads the story and chooses the place, the light, who does what, the camera and the sound effects.

- **The narrator comes first.** The app records the story, hears when every word is said, and only then films. Movements, cuts, captions and sounds follow the words.
- **Change this shot** has a list for where, light, who, what they do, face, what they hold, how close, people around them, and the big moment. **Film it another way** asks the director for another idea, and **See it move** films one line.
- **Episode settings** hold the numbers every new video starts with: about 70 seconds (65 to 75), 190 to 220 words, 15 to 25 camera shots, 4 to 6 funny moments, a high voice at 210 words a minute, and 1080×1920 at 30 pictures a second. Change them for all future videos in the new video form, or for one video on its own page. **Back to the standard** brings these numbers back.
- **Nobody has to leave the page open.** The pictures are drawn by a browser, because that can use the graphics chip. When the page is closed, the app opens one without a window: Chrome, Edge, Brave, Chromium or Vivaldi if one is installed, or the engine of Safari that every Mac has inside. It has a folder of its own, so nothing of your own browser is used, and it is closed when nothing is left to draw. The app finds out which one can do it, takes the fastest, and from then on always draws that way. Until one has worked, or when none does, the page has to stay open, and the app says so.
- There is no music unless you add some.

## Cinematic Gaming Nostalgia

You meet a cartoon character from a childhood game in a world that looks filmed, through your own eyes. Everything is generated. No filming, no narrator.

- **You are there.** When somebody sits at the wheel of an open car in a red evening, the video begins with a meeting: you walk, your hands swing, you glance at your shoes, see the car, come closer, stop, and quietly say their name, and they look up and know you. No narrator, and no hand laid over the film. The app draws how everybody moves as a rough 3D film, and the picture model paints five moments of it so that they look real. Your own pictures of the character and of the vehicle go along with every moment that shows them, and each of those waits for your yes beside your originals. The app lays these pictures onto the moving 3D film, so you see a first look in motion before anything is filmed. You say yes, and the video model makes it real from there. If it spoils a hand or a face, one press gives you the first look itself as a finished clip, with the sound and without the video model. Every step is heard when the foot comes down. The words come from your ElevenLabs voice, your own microphone, or nobody. The first time, the app fetches a free add-on for the video model (164 MB). The older way below is one press away, and everything you made with it stays.
- **One sentence is enough.** Naming a saved character or its game brings in the character, vehicle, props and place by itself.
- **New characters:** drop or paste pictures next to the sentence. They become the hero and are saved for later videos. Under **Saved characters and things** you can also add vehicles, props and places, crop screenshots, and change or delete what is saved. A prepared `.nostalgia` file adds several at once.
- **The same character in every scene.** Your own pictures of the character, vehicle and things go straight to the picture model in every scene, up to four pictures at once with the place. Only the empty place and the can in your hand are made by the app, once, and shown to you first: nothing else is made until you say yes. No picture is made from another scene, so the face can't drift. Around the character, the approved place is put back, so sky and light stay the same.
- **You see and choose what is sent.** **References** holds characters, vehicles, environments, objects and visual styles. Under every scene, **What the model gets** shows the pictures, which you can choose yourself, and the exact words, with what the app added or left out and why. You can write those words yourself. **Compare** puts a picture next to your own ones, with warnings about what looks wrong.
- **One picture first.** **Make one test picture** makes a single scene with your original pictures at their largest and a locked seed, and stops. It shows the time, the most memory used, the pictures the model received and all settings, next to your own pictures. **Save the report as a picture** puts all of that into one file.
- **More control** has the ready-made story, which you can turn off, the seed, the size of the references, and redrawing the character first, which is off.
- **Near and far.** How far away the hero is said to be decides how close the camera comes, up to an intimate close-up. It stays one place, so the takes still flow.
- **You see the film before it is filmed.** You walk up to the hero, who can't believe it, gets the can, thanks you and waves goodbye. The app first paints the picture that each of these parts ends on, one out of the other and all out of the first one. So the place, the car and the hero are the same in all of them, and you can have one painted again before anything is filmed.
- **One take, five seconds at a time.** The first clip starts on the first picture, and every other clip on the last moment of the one before, so there is one place, one hero and no cut. Each of them ends on its painted picture, so the video model never has to make up how something looks. After every five seconds you decide: film the next ones, film them again, say what should happen, go back to an earlier version, or finish the film there.
- **The camera walks, and the hero stays.** Video models are good at moving a camera and bad at somebody who climbs out of a car: doors vanish and legs jump. In the older way to tell it the hero does come over to you. A film that began like that is still there, one press away.
- **The app looks first.** It watches every clip on your Mac and films it again when a stranger walks in, the place jumps, hardly anything moves, the can disappears or only pops up, or the hero changes or wears the wrong clothes. After three clips it stops, keeps the best one and tells you what is wrong with it. When it can't tell, it says that too.
- **The right clothes.** When the hero comes over to you out of a car, hardly any clothes can be seen at first, so the video model makes them up. The app compares them with your picture of the whole character. When they are others, it paints the last moment of the clip once more with the right ones, puts the face from the film back, and films the clip again towards that picture. If the painting takes over more than the clothes, such as the flat look of a drawing, the app paints it from your words alone, so say in **References** what the character wears.
- **Smooth movement.** The video model often draws a cartoon character as in stop motion, with every picture shown twice. The app draws the missing ones in between, in every mode, evens out steps that are too short or too long, and gives every video that is filmed 48 pictures a second instead of 24. A film in one take from before the app could do all this becomes smooth when you open it. In planned videos, the camera also glides over painted pictures, where it used to jump by whole pixels.
- **Recorded sound.** The sound that the video model makes crackles, above all when somebody breathes. So a film in one take is heard with real recordings instead: a soft wind from the first second to the last, your steps while you walk, and the can in your hand.
- **Your hand is never filmed.** The hand with the can is laid over the finished clip until the hero takes the can, so it can't change, vanish or turn into something else. It goes down with the can when the hero bends down for it, and is gone before the hero comes up with it, so there are never two. When something is wrong with the clip in which the hero takes it, the app films the next one backwards: the hero puts the can away, and the clip is turned around.
- **The older way** makes one clip from picture to picture, for all scenes. It is still there under **Your pictures, shots and settings**, and videos with your own written scenes ("Scene 1: …") use it.
- **Repeatable.** The prompt, seed, settings and references of every picture and clip are saved. **Make exactly this again** repeats one.

The picture model takes up to four pictures. The add-on that runs it takes two, so the app brings its own small part for four; it loads when the AI engine next starts. Until then, several of your pictures share one. Characters, vehicles and things keep their own style, until you choose another way for them, see below. Vehicles and props have a real size, so a fuel can isn't as small as a keychain. Photos of real people become clearly made-up characters.

## The Scene Editor

For any character and any place. **Animate something**, then **Open the scene editor** starts with one empty scene, and a sentence in the box, such as "bring this picture to life", fills in all scenes by itself.

- **Your character:** add 1 to 8 pictures and a name. Every new picture is copied from them and never from an earlier scene. **Fix how the character looks** redraws only the character in one picture.
- **The first picture of a scene** can be your own picture as it is, your own picture with the character put into it, a new one from your words, or the last moment of the scene before.
- **Directing:** say what happens in your own words, press a moment such as "A hug", or choose from the lists: the face at the start and what it becomes, eyes, body, your own movement and your hands. The words behind every choice are in `public/scene-words.js`.
- **Your words and the reaction:** the clip is made with the reaction at one moment, and the voice is placed so that it lands there. Moving the voice never makes a clip again. **Play it with the words** plays both before the video is joined.
- **The same light and place** in all scenes, colours evened out between scenes, and optional handheld movement. Clips are made at 448x832 and enlarged to 1080x1920. **Tests** finds out whether your Mac can film them sharper.
- **Photos of real people** are only zoomed. The face finder also finds faces of made-up characters, so you can say that nobody in a picture is real.

## Nothing of yours is drawn again without your yes

Whatever you bring, a character, a vehicle, clothes, a thing or a place, is used in one of three ways. You choose for every kind of thing, and for every single picture if you like (`src/approval/ways.js`).

| | What happens with your picture |
| --- | --- |
| **Preserve** | It stays as it is. In the scene builder your file itself stands in the scene. Where the picture AI paints a scene, your picture goes along with every scene and is copied as closely as the AI can, in its own style: a drawing stays a drawing, also in a landscape that looks real |
| **Adapt** | It is drawn once in the style of the video, and shown to you beside your picture. No scene uses it before your yes, and every scene copies the one you said yes to |
| **Create** | It stays out. Something new is drawn from your words, and you see that first as well |

**The question.** Your originals stand on one side, the result on the other, marked as **Imported** (your file as it is), **Composited** (your file, put into a scene with light and shadow) or **Generated by AI**. What an AI has painted, such as the evening hill that comes with the app, stands behind yours under a heading of its own. You say yes, no, or what should be different, and see the new one beside the old one. Until then nothing is drawn from it, filmed or used any further, also not in the Autopilot. A yes belongs to that very picture: when something in it changes, you are asked again and read in one line what has changed since then, and when only the movement or the sound changes, you are not. One movement is an exception. When the eyes of a drawing look elsewhere in a scene, such as in a glance to the side, its face is another one for that moment. So that moment is shown beside your original as well, and when you add such a look later, you are asked again. Whoever is hardly seen in the first picture, such as a can far away that you pick up later, is shown at the moment in which they are seen best, too. A film that follows a plan shows you every scene once it is made, and waits for your yes. So a scene that only goes on from one with your yes isn't asked about beforehand, as long as nothing of yours is seen in it for the first time. What you have seen in the short test of that film, and said yes to there, counts as seen, such as the can, but only while it is exactly the same: the file, its size, its spot and the light. A question that you haven't answered yet, or a no, always counts more. Under **What the app did with each of them** stands what the scene does with every file, read off the scene itself (`src/approval/does.js`): how large it is and how far from you, whether it is tilted or turned, and whether its eyes move, it blinks, its wheels turn or it drives away. What you wanted to be different is made before anything else, whichever button you press after a **Stop** or after closing the app, so the one you didn't want is never copied or filmed. Taking an earlier picture back yourself settles it as well. `test/any-button.test.js` presses buttons at random, as a person could, and looks after every press that nothing of yours was used without a yes.

**What the AI gets.** Under **What the AI gets for every scene** stand your originals, what the app made of them for the AI, in which order they go along, what stays out and why, and the exact words. This is there before anything is painted. The picture AI takes four pictures at once, and the older engine two. Whoever the scene names first comes first, then the other characters, vehicles and things that it names, then the place, and at last the picture for the style. Something of yours that a scene names and that doesn't fit in stops that scene, and the app asks you.

**What was measured.** Beside both pictures the app says which colours, proportions and lines are the same and which are not (`src/approval/profile.js`). That is arithmetic and no opinion of an AI, so it can't tell whether a face is still the same face, and it says so when it can't measure something. Every profile in the library has **How it has to look**: what was measured in its first picture, and your own words about face, clothes, body, shape, materials and light. These words go to the AI with every scene.

**What keeps your file exactly, and what an AI paints:**

| | Your file | Who makes the picture |
| --- | --- | --- |
| The scene builder (**Animate my own files**), without the video AI | Stands in the scene itself, point for point. The app places it, sizes it, lays light and shadow on it and moves it as a whole | The app, without an AI |
| A background in the scene builder | Shown as it is, cut to an upright picture. What lies beyond its edges is worked out from the picture itself | The app, without an AI |
| **Make its eyes move**, and wheels that you have marked | Only the pupils and lids move, and the wheels turn. Everything else stays point for point | The app, without an AI |
| Filling up a vehicle, and standing beside one with somebody in it | A small black fuel cap that the app has drawn is laid over its tank, and whoever sits in it is turned towards you as a whole, so that their face keeps its shape, also while the engine runs and when it drives off. Your file itself isn't touched, and the question names both | The app, without an AI |
| A photo of a real person in the Scene Editor | Shown as it is, and only the camera moves | The app, without an AI |
| **Put my character into my own picture**, in the Scene Editor | Around whoever is put into it, your picture stays point for point. Whoever is put in is painted | The picture AI, and the app lays your picture back around them |
| A scene that the video AI films along the app's own drawing, after your choice in the movement test | Lies over the film as it is. It is only moved, turned and sized a little, so that it stays on its ground, and the film gets the light and the colours of the drawing. The AI has never seen it | The video AI makes the place, and in version C also your hands, legs and car. The app lays your files over it |
| A scene of your own files that the video AI films | Leads the film and is measured against it, but every picture of the clip is new | The video AI |
| Preserve in planned videos, in the Scene Editor and in gaming scenes | Is copied closely. Small things can differ, so you see it first | The picture AI |
| The first eight seconds of a gaming video that are painted over the app's own 3D scene (**You are there**) | Your character is copied closely. Your vehicle keeps the shape and mostly also the wheels of the 3D scene, and only its colours and some of its parts follow your picture. The five pictures stand still until you have said yes to them | The picture AI |
| Adapt and Create | See above | The picture AI |
| Every clip that the video AI makes from a picture | Begins with the picture that you said yes to. Everything after it is new | The video AI |

What was learned from real pictures on 30 December 2026: told only to keep the style, the picture AI made a doll out of a flat drawing. So the app now notices a flat drawing and says so. In a deep red sunset that wasn't enough: painted in one go with two drawings, the hills and the clouds became a drawing as well, whatever the words said. So Cinematic Gaming Nostalgia photographs the empty place first, puts your vehicle into it, then your character, and lays the photograph back around them point for point. An evening place that was drawn in another style came back as a bright day, also when the words said how dark it was. So the app puts the light of your own picture back by arithmetic (`src/approval/own-light.js`). Told "skin or fur", it gave a drawn man a face full of fur, so only whoever has fur in the words about them is told so. Given a finished scene with somebody in it beside their clean picture, it painted them twice in one picture, so only the clean one goes along.

## Your own characters and things

For files that you have made or are allowed to use. Nothing is redrawn and no AI makes anything up: what you bring in is what stands in the scene. Everything happens on your Mac and costs nothing.

**My characters and things** is the library, with characters, vehicles, objects and environments.

- **What it reads:** PNG and WebP with transparency, JPG, photos straight from an iPhone (HEIC), GIF, sprite sheets, numbered pictures, WebM and MOV with transparency (ProRes 4444, HEVC with alpha, PNG, Animation), ordinary films, and 3D files (GLB, and GLTF with its parts). A 3D file that is packed with Draco, Meshopt or KTX2 is refused, with a sentence about how to save it without.
- **Your files are never changed.** The original is kept byte for byte with its checksum, write-protected, and can be saved again. Whatever you set stands beside it. Deleting only puts things aside, until you say "for good".
- **Pictures with a background:** **Cut it out** works out the exact edge when the background is one colour, soft light, a green screen or painted squares. Otherwise the Mac says what stands out (macOS 14 or newer, with Apple's command line tools), or you paint one rough line over it. Films in front of one colour work too. Every step can be taken back.
- **Reference pictures** that a character already has can be used in scenes with one click, and a file can become a reference picture for the AI.

**Animate something**, then **Animate my own files** opens the scene builder: the scene on the left, moving, and what is in it on the right.

- **Drag somebody and they stand there.** Further up is further away, and the size follows from how tall they really are. Give them a second spot and they go there, with a pace that starts and stops like a body, and with steps that match the way.
- **Flat pictures** can breathe, sway, tremble, hop, lean, turn around and disappear, and wheels roll. One picture can't move its arms or legs: for that it needs several pictures, a film with transparency, or a 3D file with a skeleton.
- **3D files** play their own movements, or one of seven that the app works out for any skeleton: stands, walks, waves, reaches, sits, sits at a steering wheel, kneels. Head, eyes, blinking, feelings and fingers move when the file has them.
- **Eyes of flat pictures:** **Make its eyes move**, then one click on each pupil. The app finds the eyelids, the white and the whole iris, also behind a half-closed lid, and in a face seen from the side, where the outline cuts it in two, also when somebody is seen from head to foot and an eye is only some points wide. It shows at once how the eyes look around and blink. What a lid or the outline hides of an iris goes on around its middle in the colours that can be seen, so there is one round pupil, and the white stays as it was drawn. Where a line is wrong, drag it. In a scene, **Its eyes** says where they look from which moment on, how far the lids are closed, and whether they blink by themselves. During a short look, such as a glance to the side, nobody blinks. Your file stays as it is, and as long as nobody looks elsewhere, not one point of the picture changes. It needs a pupil or an iris on something lighter. Very small or grainy eyes need the lines by hand, and films and sprite sheets can't do it yet.
- **Light and ground:** the app reads the colour, the direction and the horizon out of the background and lights everybody the same way, with shadows, a contact shadow under the feet, haze, blur far away and reflections on wet ground. All of it can be changed.
- **Standing in the grass:** **Grass or stones in front of its feet**, under **Depth**, says how high it is there. Then single blades of the meadow itself are in front of whoever stands in it, the same ones that the wind moves, in the same light. They stay behind when something is picked up. Around a 3D thing, such as the gas can that comes with the app, blades grow on all sides of its foot, so it stands in the grass from above and close by too. In a first-person meeting what you bring them already stands in it.
- **In front of somebody:** paint one rough line over a fence, a tree or a wall in the background, and whoever goes behind it is hidden by it. The app takes its distance from where it touches the ground, and fills the background behind it, so nothing is seen twice when the viewer moves.
- **The camera** walks, looks around and goes closer, also through a flat picture, because the ground lies in the right perspective.
- **The place goes on** beyond the edges of the background, wherever the viewer looks: the sky, the hills and the ground all the way around, and sharp grass, sand or stones right under the feet. The app makes it out of the picture itself, without an AI, and the first moment is still exactly your picture. A person, a car or a single tree in the background can come a second time when the viewer turns around. Mark it under **What stands in front**, then it doesn't. Best are pictures of an open place with a clear horizon. Rooms and narrow streets go on less well. The evening hill that comes with the app has nineteen more pictures, painted from other spots, so the grass before the gas can, the road beside the vehicle and the whole hill of the drive away are as sharp as the first picture. One of these paintings goes over into the next while you turn your head quickly, so the meadow doesn't change while you look at it. Only on a way without such a turn it still does, softly, while you walk.
- **A film as the place:** choose a film of a place, your own or one that the video AI has made, and whoever you put into it stays in their place there. The app finds out by itself how the camera moved, whether it walks, turns, comes closer or is only held in a hand, from hundreds of small spots that it follows through the film. From then on everybody gets larger when the camera comes closer, keeps the same stone under their feet, and is out of sight when the camera looks away. It is worked out once for every film, needs no download, and the film itself is never changed. In test films whose camera is known, feet were off by less than a hundredth of the width of the picture, and mostly by less than a thousandth. When somebody seems to float or to sink in, drag the line where the ground ends. It needs ground that can be seen, and a film that isn't filled with people who walk around. When it can't be done the app says so, and when there is a cut in the film it says where, because everybody would stand somewhere else after it. Nobody can go behind something that is in the film yet, and lenses that zoom haven't been tried.
- **You are there yourself:** open **You** and click a sentence such as "Pick up the can and give it to the car, then it drives away". Then the scene is seen through your eyes, with your own hands, sleeves, legs and shoes in it. The list can be changed step by step: walk, look, pick up, give, fill up, put down, wave, touch, step back, say something, and what the others do meanwhile (an engine starts, it drives away, it looks at you). The app puts in what lies between: it goes there first, around whatever stands in the way, turns you to it and picks up what you want to give. You bend down for what stands on the ground, your eyes are on your hand while it takes it, and on a longer way you look down once at what you carry. Whoever you step back from, you keep your eyes on. The hand closes at the handle of the thing, one thing is always in one place only, and what can't happen is said in plain words. A flat character turns along when you walk past it, and something small leans back when you look down at it, so nobody sees a thin edge. A new scene goes on exactly where the last one ended. When you hold something out to a character, it takes it with its own hand: a 3D figure reaches for it, its hand closes in the moment in which yours opens, and you see both while it happens. A flat character can't move its arm, so it has it at its side. It still has it in the next scene and takes it along wherever it goes, until you take it back or put it on the ground. What has no hands, such as a car, gets it into itself, and then it is gone. Or you **fill it up** out of a can: your hand holds the can up to it, the spout goes down, you hear it run in, and you still have the can afterwards. The app takes the side of your hand for the spout. Where the picture has it on the other side, say so in that step.
- **Begin in your own car:** under **You**, one click puts you into the driver's seat. The scene is then seen out of the side window: the frame of the window around it, the outside mirror with the place behind you in it, everything in the light that the background has. You look at the handle, pull it, push the door open, put one foot after the other on the ground and stand up, in five seconds and without a cut. Whatever you want to do out there, the app gets you out of the car first. The door can be on your right or on your left, the place sounds dull until it is open, and the car stands there for the rest of the video. It is an ordinary car that looks like no model in particular, drawn by the app itself.
- **First-person meeting:** choose who you meet, their vehicle and what you bring them, each a picture of your own. What your library has already is chosen when the window opens, of several pictures of somebody one that shows them whole and not only their face. One click takes the backgrounds away, finds the wheels, puts them into the seat behind the door, and stands them on a dirt road in a red sunset, seen out of your own car. Then one click on each pupil that can be seen, so that you look into their eyes, and they can glance at you once at the end. Nothing about them is drawn anew, and whoever you meet stays exactly as they are in your picture. They don't even blink, unless you tick it under **Its eyes**. When one of the three is missing, its place stays empty. When one picture shows them in their vehicle already, as a screenshot of a game does, that one is enough: choose it for both, or for who you meet, and the app asks. What you bring them can also be the **Real gas can** that comes with the app: a 3D file of a real, worn red one, with its maker's name beside it. It is offered and never chosen for you. What you bring stands on your right, outside of this first picture, until you turn your head to it. The page says so, and one button moves it into the picture. **Show it beside my originals** draws the opening once in full size and asks whether the video should begin like that. Nothing is filmed before your yes, and when you move somebody afterwards, it asks once more. Then the page leads on: the movement test, the scenes one by one, the check, the whole film.
- **One scene after the other:** after your yes to a scene of such a meeting, **Next scene** puts the one that follows together, in the order of its direction: getting out, walking over, the can, filling it up, the engine and the glance, the drive over the hill. Every one begins exactly where the last one ends, so all of them are one single movement. When something is seen for the first time in a scene, such as the can or a face from close by, its first picture is shown beside your originals before anything is drawn. After your yes to it the window of the Autopilot shows how far the scene is, and asks there whether it is right. When several scenes are made in a row, the page of the film tells you as soon as the first of them waits for your yes. In the opening you lean a little closer to your window after a moment, as somebody does who wants to see better, and sit back again: a step like all others, which you can change or leave out. **How your head sways** is one slider for all scenes, from calm to as much as a camera in the hand of somebody who walks, and the first picture stays the same with it. Change any step before you make it. When you change an earlier scene later, the page says that there would be a jump now, and one click lets the next one go on from there again, with everything that happens in it. When it only gets longer or shorter, for example because a voice takes its time, the next one can stay as it is: your breath and the wind in the grass go a little slower or faster in the scene that you changed, so it still ends at the moment at which the next one begins, and in its last second your eyes get just as much used to the dark as they are there. The same goes for an update in the middle of a film: every scene that has your yes stays exactly as it is, and the next one is made from where that finished clip ends, also when the new version moves your head a little differently. And it goes for a file that you change later: when you mark the pupils a little better because of the glance, the finished scenes stay, and only the next one is shown to you with the new eyes before it is drawn. What you want to say has its place in every scene by itself: after a short pause in the car, while you walk, on the way to the can, and while the gasoline runs, which then runs as long as you speak.
- **Whoever sits in it keeps their face:** when you stand beside a vehicle, you see its flat picture from the side, and a face in it would get narrow and lean over. So whoever you have put into the seat is turned towards you there, just as far as it takes for the face to stay as it was drawn. The vehicle stays as it is, and in front of it nothing changes, point by point. While its engine runs and when it drives off they stay turned and go up and down with it, so nobody's face changes in that moment. Nothing of them comes out behind the high back of their own seat, and behind a steering wheel or a low seat their clothes go on as they were drawn. It needs the two files that were put together, so it can't do that with a picture in which somebody sits in a vehicle already. There the face gets about half as wide in the last scenes of a meeting. The app says so when you choose such a picture, in the question about the opening, and with every scene in which it is more than a fifth narrower. Under **Perspective** there is a tick for it.
- **A drawing stays sharp from close by:** when you stand so close to something drawn that its file is shown enlarged, its edges and lines stay narrow and smooth, up to about four times as large. Nothing is drawn anew: every colour comes from your file, plain areas stay as they are, and from further away the file itself is shown, point by point. A photograph isn't changed like that, because it would look painted. What is too small to be in the file can't come out of it, so right beside something a larger file still shows more.
- **Six buttons for whoever you click on:** size, place, perspective (turned, tipped, on a slope), light, shadow and depth. **See it large** shows the finished picture before anything is animated. **Change how they sit in it** moves, tilts and resizes them in the seat, and the vehicle stays as large as it was.
- **The colours stay those that you see:** a Mac saves a screenshot, and an iPhone a photo, for its own screen, with a note in the file that says so (a colour profile). Many programs skip that note, and then the strong red of a car comes out dull. The app reads it and works with a copy whose colours look the same everywhere, in the scene and for the picture AI. Your file stays as it is. What an older version of the app has made of such a picture is put right once in your library, and a scene that still has the older one says so.
- **An edge that isn't clean:** when a piece of the old background is left beside somebody, or a piece of them is missing, click on them and then on **Correct its edge with a brush**. One rough stroke is enough. For somebody in a vehicle there is one such button for each of the two, with their name on it, and afterwards both are put together again exactly where they were. When you correct one of them in your library instead, a scene that is there already doesn't change by itself: it says that there is a newer one, and **Take the newest version** brings it in. A new meeting takes it at once.
- **The fuel cap:** when you fill up a vehicle that has one, you open it first. Your free hand turns the cap, takes it off and keeps it, the other one brings the spout to the opening, the gasoline runs in as a thin golden stream, and the cap goes back on. The app lays a small black cap over the vehicle for that, above its rear wheel, and your file stays as it is. Click where the cap really is, or take the tick away. In a first-person meeting it is there from the opening picture on, so you see it before your yes, and it stays the same in every scene. The spout of your can is found by itself. For a low cap you go down on your knees a little. The real gas can that comes with the app has a lid of its own: that opens with a small click on your last steps, while your eyes are on whoever waits there, and shuts when the can hangs at your side again. While the gasoline runs for a while you look up at them, and what you say begins on the way up. A 3D file has no cap yet.
- **It drives away up the hill:** when the place has a road, **It drives away** takes a vehicle along it. It starts gently, both wheels stay on the ground and turn exactly as far as they roll, the body moves above them on its springs, a little dust rises behind it, and uphill it gets slower. The app takes the wheels out of your flat picture for that, also when a part of them is covered, and draws nothing new. You look after it once, calmly. When it gets to the hill the picture stands still, and it drives through it from the side until it is gone behind the top, and its engine with it. A flat picture has no back, so the road of a place is laid in a way that it is seen from the side all the time. Wherever you stand when it leaves, it stays on the road that is painted there. Your own backgrounds have no road yet, and a 3D file drives straight on.
- **Your eyes get used to the dark:** when you look down in the evening and no sky is before you any more, the grass, your hand and what it holds get brighter within a second, and as dark as they were when you look up again. What is bright already stays as it is, and the first moment of a scene is exactly your picture.
- **Into the dark:** under **How long it is** a scene gets dark at its end, as slowly as you like, and quiet with it.
- **Sound is there by itself:** the wind, the rain or the birds that fit the place, your own steps while you walk, and an engine that is turned on and drives off. Everything is a real recording, comes from the side where it stands and gets quieter further away. Choose another place, add one of about 150 recordings at a moment, use the sound of your own film, or switch it off. When only the sound changes, no picture is drawn again.
- **What you say** in a scene is your own recording or a voice of the app, and it sounds as if you stand there. The preview plays all of it together. In a first-person meeting you write your lines once for the whole film, under **What you say in your film**: a field for every moment in which you can speak, or all of them pasted into the first one. Every scene gets its own, also one that isn't there yet, and a field that stays empty stays quiet. When you have written none yet, the app asks you for them once, right before it makes your scenes, so that every scene leaves the time that your words need.
- **Everything stays separate.** The background and every character can be changed at any time. Every clip is kept as a version, and going back to one also brings back how the scene was built. **Save the layers** writes the characters with transparency and the background alone, for another program.

### Three ways to animate them

| Way | What moves | What to expect |
| --- | --- | --- |
| **Your own files, moved** | The scene builder, exactly as the scene says. No AI has any part in it | Nobody changes and nothing is made up. Works without any AI model |
| **Animated by the AI** | The video AI gets the first picture of the scene, and is told in words what happens | Faces and bodies can move that a flat picture can't. It can surprise you, and somebody may change |
| **Both together** | Your scene says where everybody is at the beginning and at the end of each clip, and the video AI films the way between the two pictures | The place, the look and the way are yours, the movement in between is the AI's |

- **Let the video AI film it** below a finished scene of yours makes a second video out of it, in the way that you choose: both together, or animated by the AI. You read before how many clips it takes and about how long. The Autopilot films it, checks it and repairs what is wrong, and your own video stays as it is.
- **Compare all three ways** beside it opens the AI Lab, which makes the same scene in all three ways: the same first picture, the same length, the same sounds. Your own scene is never touched.
- **One file is enough.** The AI needs pictures of somebody, to know how they look. When you gave only a flat picture or a 3D file for the scenes, the app makes them out of it: on plain grey, a 3D figure from the front and a little from the side. They stand in your library then, and you can take them away or add better ones.
- **When the AI gets it wrong.** The app moves the same seconds from your files as well, while it prepares a scene for the AI. When the AI did not get the scene right in three tries, that clip takes its place, if less is wrong with it. Both stay next to each other in the review, and you choose. **Compare the two** there shows it at any time. A scene that is longer than one clip of the AI has none.
- **The first picture stays yours.** It comes straight out of your scene, so nothing paints over it by itself. When the Autopilot finds a mistake, it only films again.
- **What the scene says in words** is read off from where everybody stands and goes, and from what your own hands do in it. What the app doesn't know, such as the look on a painted face, it leaves to the picture and doesn't make up.
- **A real person is never animated by the AI.** Whoever is marked as one can only be moved as a file.
- **The report knows both kinds.** In a scene of your own files it works out who slides, floats, stands inside somebody else or can't be seen, and what you should do there and can't, from where everything stands. It also says when your hand takes something and how long it has it (`src/inspect/held.js`). What the AI filmed is measured like any other clip, and compared with your scene (next point).
- **Somebody twice, strange or gone.** A clip that begins with a picture of yours is compared with that picture: Gemma says who it sees there and in three moments of the clip, and only what is different counts. So a robot that it takes for a thing, or somebody in the background of your photo, is no false alarm. When the clip comes out of a scene of your own files, the app works out from where everybody stands who can be seen in every part of it, and whoever goes out of the picture is not missed (`src/animate/knows.js`). Compared with really drawn pictures that was right in 196 of 200 moments, and in the other 4 only a sliver at the edge was left. The same goes for the light: a clip in which you turn towards the sun may change as much as your scene does. As soon as you write another movement for a clip, the app doesn't know any more who should be there, and compares it only with its first picture. With the free tool *Things* the app counts by itself who is there, and where it can tell, that is worth more than what Gemma says (see *Measuring instead of guessing*). How often Gemma is right this way has not been counted yet, and the report says so (`scripts/count_people.mjs` counts it out of answers that were written down).
- How the video AI does with your own characters, nobody has seen yet: both of its ways were tried with stand-ins and wait for the Mac.

A video keeps its own copy of the files it uses, so the library can change without touching it. What was tried only with plain test shapes, and what needs the real Mac: 3D files of real programs, the Mac's own way of finding what stands out, and full size (1080x1920, 48 pictures a second) at the speed of its graphics chip.

## How things move

The window **Animate something** has the three ways to animate a picture, a library of movements, a test, and a table of what every installed model can and can't do.

- **Only words**: the video AI reads what should move. It is suggested, and nothing holds it to that.
- **A depth film**: the video AI is shown how far away everything is, moved along the camera path. Needs a free add-on (654 MB).
- **A rough 3D film**: it is shown your own picture with the movement and your hand in it, and makes it look real. Needs a free add-on (164 MB).

**Add a reference video** reads the path of the camera in 3D, its pace, its pauses and its cuts. It doesn't read hands, bodies or faces, and nobody and nothing in the video is ever given to a model. A film that turns too fast or shows too little detail gets no 3D path, and the page says so. In the scene editor, **Follow a movement** uses any of them, and the app measures afterwards how well the clip followed. That number is about the camera only.

Whoever has said yes to the opening picture of a first-person meeting gets the **short test** first: the beginning of that film in one take of about 16 seconds, played exactly like its scenes. You sit there, get out with one short look at the door handle, walk over with your eyes on whoever you meet, find the can in the grass, pick it up, and look back at them. One button makes it. The app draws it by itself, with the wind, the door and your steps, and your files exactly as they are. A tick brings the real gas can there instead of your own one. With **Yes, make my film like this** your film gets what you have seen, and the yes to its opening still counts. Whoever is curious can have the video AI film the same seconds along that drawing, and compare the two.

While you work on such a film, it stands on top of the first page of the app: its opening picture, one sentence about where it is right now, and one button that goes on with it. So you never have to look for the right window first. When something in it can't be read, the film still stands there, with a button that opens it.

The larger test films the same eight seconds three times, once in each way: just out of the car at a roadside in a red sunset, a few steps through the grass, and a look to the right. Choose your own vehicle, driver and gas can from the library for it, or leave a spot empty. The app shows your originals beside the first picture, and nothing is filmed before you say yes to it. In the first two ways the video AI paints your files anew with everything else. In the third it never sees them: it films the place and your own hands and legs, and your files are laid over that film exactly as they are, as in the scenes of a first-person film. So you compare what you would really get. Beside the three stands **D**, the same seconds drawn by the app alone, as it draws every scene of a film: large, smooth, with your files as they are, and without any video AI. It is there after a few minutes, and you can choose it when none of the others is good enough. Size, place, light and shadow can be changed in the scene builder. It measures time and memory on this Mac. **Save this way for the movement** keeps the one you like best.

## Install or update on a Mac

Paste this into Terminal once. It puts a Nostalgia Studio icon on the Desktop, and after that a double-click is enough:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/augustinegovffl-lang/nostaglia-studio/main/mac/install.sh)"
```

To install another branch, add `_ branch-name` after the closing quote. Videos are kept in `~/NostalgiaLocal/app-data` and survive updates.

**Update** at the top of the page gets the newest version without the Terminal. It asks GitHub only after that press, compares every file with the one that is here, and fetches only those that differ. The new version is started once beside the old one, with an empty data folder. Only when it answers do the two folders change places, while the app is closed for a few seconds. When it doesn't open in its place, the version from before comes back (`src/update.js`, `scripts/swap-app.mjs`). The branch it asks for stands in `src/update.js`. Voices and tools that are missing on a Mac only come with the line for the Terminal.

The app expects these tools in `~/NostalgiaLocal`, and tells you if one is missing:

| Tool | Used for |
| --- | --- |
| ComfyUI with the mflux Runner and ltx2-mlx add-ons | Runs the picture and video models, which Film town and the 3D looks don't need. The app starts and stops it by itself |
| FLUX.2 klein 4B (8-bit) | Pictures |
| LTX-2.3 distilled (8-bit) | Clips with natural sound |
| Kokoro voice "Adam" (Apache 2.0) through sherpa-onnx | The free voice, for when ElevenLabs can't be asked. The installer adds it, about 350 MB. Without it, the app uses the Mac's own voices |
| Maya1 (Apache 2.0) with the SNAC decoder (MIT) | The emotional narrator without ElevenLabs. The installer asks first, because it is about 3.6 GB. It runs on the same tool as the free writer |
| NVIDIA Parakeet 110M (CC BY 4.0) through sherpa-onnx | Hears when each word is said, for Film town and for the captions on your own clips. The installer adds it, about 100 MB. Without it, Film town guesses the times |
| YuNet face finder (MIT) through OpenCV | Checks your pictures for people, and the clips for strangers. Comes with the app |
| RIFE 4.25 (MIT) through OpenCV | Makes the movement in clips smooth. LTX-2.3 often draws a cartoon character as in stop motion, with only 12 different pictures a second. RIFE draws the missing ones in between. Comes with the app, 11 MB |
| Gemma 3 12B (4-bit) | Writes the shots. Without it, the app uses a simple template and says so |

The app itself never downloads models; only the installer adds the narrators' voices and the caption listener. Check the LTX-2.3 licence before using it in a product for customers.

## Run it from the source folder

Needs Node.js 20 or newer and FFmpeg. The one npm package is Anthropic's, for the Claude writer.

```bash
npm install
npm start   # http://127.0.0.1:5173
```

| Setting | Meaning |
| --- | --- |
| `PORT` | Another port |
| `NOSTALGIA_DATA_DIR` | Where projects and videos are kept (default `./data`) |
| `NOSTALGIA_LOCAL_DIR` | Where the AI tools are (default `~/NostalgiaLocal`) |
| `COMFY_URL` | A ComfyUI that already runs somewhere else |
| `FFMPEG_PATH` | An FFmpeg that isn't on your `PATH`. `ffprobe` must be next to it |

The server listens on `127.0.0.1` only, so other devices on your network can't reach it.

## Make an episode from the Terminal

`scripts/town/town.mjs` does the same work as the Film town look one step at a time, for episodes that are directed by hand. An episode is one file in `town/episodes/`, and the finished files go to `town/work/`.

```bash
node scripts/town/town.mjs                                        # every command
node scripts/town/town.mjs draft town/episodes/new.json --story story.txt   # a story becomes a whole plan
node scripts/town/town.mjs check town/episodes/new.json           # finds floating feet, hidden faces, captions over faces and more
node scripts/town/town.mjs preview town/episodes/new.json         # a small video to judge
node scripts/town/town.mjs render town/episodes/new.json          # the full size
node scripts/town/town.mjs study reference.mp4                    # measures any video: cuts, light, loudness, pace, pitch
```

The commands that draw need Playwright with Chromium. The app itself doesn't.

Two Claude Code skills for the town come with the repository. `.claude/skills/in-this-town-director` holds the creative standards, and `.claude/skills/in-this-town-production` explains the plan format, the library of characters, moves, places and sounds, and the engine.

A third skill, `.claude/skills/nostalgia-director`, is optional and separate from the town. It directs cinematic shorts that put cartoon characters from childhood gaming memories in realistic places, and it only runs when you type `/nostalgia-director` followed by your idea.

A fourth one, `.claude/skills/immersive-first-person-interaction-director`, holds the standards for every gaming nostalgia video: how the viewer's body moves, what is possible and what isn't, how a character reacts, the words, the camera and the sound, and how such a film is made, step by step.

## Run the tests

```bash
npm test
```

The tests need FFmpeg, and Python 3 with Pillow. They make real videos in a throwaway folder, with small stand-ins for ComfyUI, Gemma and the Mac voice (`test/fake-ai.js`), so they do not check the AI models themselves.

## Cost controls

Only the Claude script writer and the ElevenLabs voices use a paid account, and each has its own limits: see **Who writes the script** and **The voices**. The controls below are separate. They exist so that adding a paid picture or video service later is safe from day one. The page shows only the limit; approvals are available through the API.

- **Hard cap.** `hardCapUsd` in `config/budget.json` (default **$5.00**) is the most that can ever be spent or reserved. The page can't change it; only editing the file can. The server checks it three times: when approval is requested, when it's approved, and right before a paid run.
- **Estimates.** `/api/budget` reports the cap, what's spent, reserved and left. `/api/projects/:id/estimate` says what the storyboard would cost with a paid service.
- **Prices.** The numbers in `config/budget.json` → `prices` are **placeholders**. Replace them with your provider's real prices before relying on the estimates.
- **Approval step.** A paid run needs an approval request for its exact estimate. Someone then approves it by typing the exact dollar amount. If the storyboard later costs more than was approved, the run is refused and a new approval is needed.
- **Off by default.** `paidGenerationEnabled` is `false` and `paidProvider` is `null`. No paid provider is implemented, so even an approved run stops with "Nothing was charged."

### Adding a paid provider later

Put the provider call in `runPaidGeneration()` in `src/budget.js`, after all the existing checks. Record the real charge with `recordSpend(approvalId, cents)`. It refuses charges above the approved amount and marks the approval as used. Keep API keys in environment variables, never in `config/budget.json` or the repository.

## Project layout

```
server.js            HTTP server and API routes (Node built-ins only)
src/runs.js          Work queue: write, pictures, clips, join; one job at a time
src/writer.js        Idea to shots, with the local Gemma 3 model
src/production/      The ten stages of a story, each with its input, output and check. ready-*.js are finished stories
src/modes.js         The kinds of video, with their settings
src/assets.js        The clean pictures of characters and places, and what every picture is copied from
src/heard.js         Which real recording is heard in a planned scene, when, and how loud
src/around.js        Puts a sound to where it comes from: the voice of the viewer inside a scene, or somebody a few steps away
src/cutting.js       Cuts a planned video: camera moves, changes of place, words off faces, even colours and sound
src/review.js        What somebody said about every scene, and what is made again because of it
src/repair.js        The likely reason of a mistake, and where to begin again
src/tries.js         How often the app tries by itself: three times
src/wipe.js          What somebody drew over in a picture: covered for the picture model, and only that spot is laid into the old one
src/checks.js        Measures clips and finished videos
src/versions.js      What belongs to every finished video, so that it can come back
src/earlier.js       Stories that a new one has replaced, so that they can come back
src/ends.js          Ends programs that hang, and those that a crash left behind
src/anyway.js        Shows the rest of a page when one part of it breaks
src/story/           Checks a script before anything is filmed: opening, story, pace, title, cuts, versions side by side
src/pack.js          Asks the original Python tools of the YouTube agent skill, as a second opinion
src/autopilot/       The Autopilot. engine.js: jobs with saved steps, tries and stops. guard.js: limits, memory, disk, money. db.js: its database
                     (autopilot.sqlite). making.js: a video from the idea to the end. ideas.js and sparks.js:
                     where ideas come from. mend.js: repairs. learning.js and feedback.js: what
                     worked, and what you said. taste.js: what you like, in ten things. own.js: videos with own characters. directed.js: a film with a direction, scene by scene. going-on.js: what comes next in it, for the first page. lines.js: who says the lines in it. along.js: its scenes filmed by the video AI, and which version somebody takes. filmed.js: a finished scene of them, filmed by the video AI. notes.js: what somebody writes down about that film. letter.js: all of it for Claude, as one text. team.js: the 13 roles. routes.js: what the page can ask for. audience.js: arithmetic for
                     learning from real viewers one day, switched off
src/inspect/         The report of a finished video: 33 checks (catalogue.js), what is measured and asked, the points (score.js), how somebody changes them (points.js), and the test that Gemma takes before its opinion about a story counts (exam.js).
                     stage.js: what the 3D scene of the town says about itself, measured by public/film/check.js
                     direction.js: the rules of one film. scene.js: a scene right after it was made. ground.js: whether its ground stands still. joints.js: whether two scenes meet. by-scene.js: all of it scene by scene, for the report. held.js: when a hand takes something, and how long it has it
src/lab/             The AI Lab: what can be varied, the copies, how versions are compared, the first experiment, and film.js: one scene of the film with a
                     direction, and how the version that somebody chose gets into it. otherwise.js: what the app can change in a scene after a no
src/mactest/         The test of this Mac. stations.js: what is tried. first-person.js: its film of seven scenes. shapes.js: the figures in it. second.js: the second copy of the app. faults.js: the mistakes that are put in.
                     index.js: runs it, stops it, goes on. report.js: the file and the text. proof.js: what is proven about each part, and by what
src/record.js        Everything that was made and said, searchable, and what is learned from it by counting
src/eyes.js          Gemma's hints: what it is asked, and how its answers are compared with the plan (scripts/look_closely.py)
src/expected.js      Who and what should be in a scene, with how they look and the pictures from the library
src/sight/           What is measured in the scenes: what the numbers mean, and the three free tools that are fetched after a press
scripts/sight/       The programs that measure: faces and clothes, things, steps
src/bring.js         Fetches one free file, checks its sum, and goes on where it stopped
src/living.js        Which words are people and which are animals, for the clean pictures and for Gemma's hints
src/tests.js         The three short tests
src/sizes.js         How sharp this Mac can film
src/memory.js        How much memory a job needs
src/answers.js       Reads what a writer answered
src/stories.js       "In this town" stories: writing rules, ideas, pacing
src/huss.js          The ready-made huss story, with its scenes
src/direct.js        The scene editor: prompts for acting and camera, and when the voice starts
src/shelf.js         The library of somebody's own files: trays, originals, what is set beside them, copies for a video
src/imports.js       What kind of file it is, and the working copy that the page can draw: pictures one after another in one file
src/cut-out.js       Takes the background away (scripts/cut_out.py, and scripts/cut_out.swift for what the Mac finds by itself)
src/screen-colours.js  Pictures whose colours were saved for the screen of a Mac or an iPhone: reads their profile, and makes a copy that looks the same everywhere
src/phone-photos.js  Photos straight from an iPhone (HEIC), which lie in their file in many small tiles: puts them together, whole and upright
src/approval/        Nothing of somebody's own is drawn again or filmed before their yes. index.js: what waits for one. ways.js: preserve, adapt, create.
                     redraw.js: what is drawn from their pictures. painted.js, moments.js and look.js: painted scenes, the gaming opening and scenes of
                     own files, beside the originals. pieces.js and does.js: what a scene does with every file, in words. gets.js: what the AI gets
                     for every scene. words.js: what it is told. profile.js and measured.js: what has to stay the same, and new pictures held
                     against it. own-light.js: a place keeps its light
src/composite/       Scenes that are put together from own files: their clips, layers and versions, and what the page asks for. follow.js: how
                     the camera of a film moves (scripts/follow_film.py), meeting.js: the opening of a first-person meeting, steps.js: how far
                     such a video has come, and whether its scenes may be made, words.js: a scene gets the time that its words really take,
                     next.js: puts the next scene of a film together, with its words, before.js: a scene as it was in an earlier clip of it, made.js:
                     which files a joined film is made of, line-takes.js: every take of a line that was said several times, and the one that is
                     in the film, things.js: what comes with the app, such as the real gas can (public/composite/things)
src/animate/         The three ways to animate own characters. convert.js: a scene of own files becomes one that the video AI films, words.js: what happens
                     in it, in words, steps.js: what the viewer does in it, step by step, looks.js: the pictures that the AI needs, made out of one file,
                     meetings.js: the small meetings of the Autopilot, along.js: a scene filmed along its drawing, laid.js: the own files laid over
                     such a film, also in the movement test (scripts/lay_over.py), soft.js: how two scenes that were made in different ways go over into
                     each other in the finished video
src/motions.js       Movements: reading them out of a video, the library, comparing a clip with one
src/guide.js         How a movement is shown to the video AI, and what is shown and what only told
src/motion-test.js   The short test: the first seconds of a film with an approved opening. And the same eight seconds in three ways of the video AI, and
                     drawn by the app alone, side by side. roadside.js: the scenes of both
src/abilities.js     What every installed model can and can't do
src/scene-maker.js   The scene editor: which pictures a scene is copied from, own pictures, even colours
src/alone.js         The "Only on this Mac" switch
src/encounter/       The meeting in gaming nostalgia: its story, the words for the models, colours, filming and sound
public/encounter/    The 3D stage for it: a walking body, hands, land, car and character, the memory of what is where, and the paintings
                     laid onto all that
src/one-take.js      Gaming nostalgia in one take: films it part by part out of one picture, and joins what is there
src/one-take-story.js What happens in each part, and how the video model and the picture model are told
src/key-pictures.js  Paints the picture that each part ends on, and keeps from it only what should be new
src/take-sound.js    What is heard in a film in one take: the wind, your steps and the can
src/recorded.js      Puts recordings together into the sound of a film, each on its exact moment
src/clip-check.js    Watches a finished clip for strangers, jumps, wrong clothes and a changed hero (scripts/look_at_clip.py finds the faces)
src/smooth.js        Finds pictures in a clip that come too early or too late, and has them drawn anew (scripts/smooth_clip.py)
src/hand.js          Lays the viewer's hand and steps over a finished clip, and keeps its light the same as in the picture
src/figures3d.js     Reads a 3D file (GLB or GLTF) without a browser: what is in it, what is missing, and why it can't be used
src/narration.js     The emotional narrator: writing rules, one take cut into lines, and where each line goes
src/feeling.js       The emotional voice on this Mac: cues as sounds, long scripts in parts, and hearing itself back
src/voices.js        Which voice speaks in which kind of video, and what happens when it can't
src/takes.js         A whole story in one take: directions, cutting it into lines, and the time of every word
src/elevenlabs.js    Asks ElevenLabs with somebody's own key, within its credits
src/ready-stories.js Finished scripts behind "Surprise me"
src/town-reader.js   Film town: finds places, people, actions and jokes in the words of a story
src/town-director.js Film town: turns a story into shots with acting, cameras, light and sounds
src/town-moments.js  Film town: the big moments, such as a crash, a chase or a wall
src/town-episode.js  Film town in the app: episode settings, what needs filming again, joining
src/episode.js       Records the narrator, times every word, and places the cuts
src/mix.js           Mixes voice, sound effects and music in stereo at one loudness
src/rules.js         What every episode is held to: length, words, shots, jokes, twist
src/sounds.js        Piano tune and the sounds of the big moments, all made in code
src/comfy.js         Sends picture and clip jobs to ComfyUI
src/local.js         Finds the AI tools, starts and stops ComfyUI
src/media.js         Versions of each picture and clip, and what needs making again
src/draw.js          Receives the 3D shots that a page draws, and saves them as clips
src/drawer.js        Opens a browser without a window that draws them while no page is open: which one can do it here, and what happens when it
                     falls over. scripts/drawer-webkit.js does that with the engine of Safari
src/film.js          Joins clips, voice, captions and music with FFmpeg
src/storyboard.js    Options, prompts, validation and the built-in template
src/budget.js        Estimates, hard cap, approvals, spend ledger
src/video.js         FFmpeg helpers and the coloured card test
src/storage.js       JSON files in the data folder
scripts/             Python helpers, run with the AI tools' own Python
scripts/town/        The same work from the Terminal, one step at a time
scripts/car/         Builds the viewer's own car, and works out how the light gets into it: node scripts/car/make.mjs public/composite/car 160
town/                Episodes, the standard numbers (settings.json) and 156 recorded sounds
public/              The page (HTML, CSS, plain JS, no build step)
  film/              The Film town engine: people, animals, moves, faces, rooms, streets, light, camera, captions
  ideas-page.js      The examples of the start page. Each has a clip and a first picture in ideas/, own work only, never game artwork
  voices-page.js     The window with the voice of every kind of video
  review-page.js     Checking a video scene by scene. draw-pad.js: drawing over what is wrong in a picture, spots.js: what counts as drawn over
  record-page.js     The window behind "What worked"
  tests-page.js      The window behind "Tests"
  autopilot-page.js  The Autopilot's window, with score-chart.js. lab-page.js: the AI Lab. report-page.js: the report of a video
  taste-part.js      "Your taste" in the Autopilot's window. own-part.js: the three ways, and who may play
  film-part.js       "Your film" there, scene by scene. otherwise.js: what can be changed in a scene with one press. not-right.js: something in the finished film isn't right. pilot-parts.js: what these pages have in common
  going-part.js      The film on top of the first page, with its next step
  heard.js           Only one film is heard at a time, and nothing whose window is closed
  points-part.js     How the 100 points are given, folded away in the settings of the Autopilot
  shelf-page.js      The library's window, brush.js for painting over a picture, and eye-window.js for marking eyes
  composer-page.js   The scene builder. composite/: the engine that draws a scene, and what is heard in it, the same for the page and for the clips
                     (plan.js: what a scene is, moves.js: where everybody is when, light.js, eyes.js, find-eyes.js and whole-iris.js: eyes of flat pictures,
                     surroundings.js: how the place goes on beyond the background, along.js: along with the camera of a film, you.js: what the
                     viewer does there, ways.js: how they get there, body.js: their body, with cloth-limb.js, shoe.js and jacket.js: its
                     clothes, close-light.js: how dark it gets between its limbs, and in-the-grass.js: blades of grass over its soles,
                     blades.js: the painted grass in front of whoever stands in it, tufts.js: the grass around the foot of a 3D thing,
                     seat.js and car.js: their own car, check.js: what looks wrong,
                     meetings.js: the meetings that the Autopilot can put together, onward.js: how a scene goes on from the one before,
                     stories.js: the scenes of a direction, one after the other, aboard.js: somebody in the seat of a vehicle, towards.js: turned
                     towards whoever stands beside it, behind.js: what of them is left out behind their seat then, find-wheels.js, cap.js: the
                     cap of its tank, places/: places that come with the app, nearer.js, above.js and stands.js: the same place from more spots,
                     steady.js: when one of them may take the place of another,
                     crisp.js: the sharp copy of a drawing that is seen from close by,
                     and what stands there, dark.js: eyes that get used to the dark, drive.js: how something drives away along a road, wheels.js:
                     a flat picture taken apart into its wheels and the rest, dust.js, fronts.js: what stands in front in a further picture of a
                     place, spoken.js: how long the words take, and whether they fit, joints.js, puppet.js and jointed.js: arms and legs of
                     a flat picture, which no page offers yet)
  meet-window.js     First-person meeting: who, their vehicle, and what you bring. aboard-window.js puts somebody into the seat
  composer-you.js    The list of what you do in a scene, in the scene builder
  figures/           3D files: which bone is what, the seven movements, hands, eyes, feelings
  episode-page.js    Film town in the page: settings, shot changes, pictures and filming
  stage.js           3D characters, places, things and movement for the older 3D looks, all original designs
  stage-moments.js   Their big moments: crash, chase, wall, rain, grab, dive, stare, 67, explosion, door
  stage-words.js     Every choice a 3D shot can use, and its validation
  figures/           Characters and things out of somebody's own 3D files. figure3d.js gives an object for a 3D scene and moves it, moves3d.js walks a
                     skeleton that has no movement of its own, file3d.js reads the file
  blocks.js          Shot previews, and drawing shots for the video. drawer.html: the page without a window that only draws
  vendor/            three.js r188 (MIT licence) and the Montserrat font (SIL Open Font License)
mac/                 Installer and the Desktop icon's launcher
config/budget.json   Hard cap, prices, paid-generation switch
test/                node:test tests
```

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/status` | AI tools and the current work |
| GET / PUT | `/api/voices` | The voices: is ElevenLabs connected, how many credits are left, and which voice every kind of video has. Send `{ key }`, `{ kind, voice }` or `{ refresh: true }`. The key never comes back out |
| POST | `/api/voices/listen` | `{ id, line }`: hear a voice. Without a line it is ElevenLabs' own sample, which costs nothing |
| PUT | `/api/only-here` | `{ on }`: keep every paid online service out |
| POST | `/api/queue` | `{ what }`: `carry-on` or `forget` for what was unfinished when the app closed, `first` with `projectId` to make a waiting video next |
| GET | `/api/projects` | List projects |
| GET / PUT | `/api/episode-settings` | The numbers every new Film town video starts with |
| POST | `/api/projects` | Create from `{ idea, sceneCount, then, options }`. `then` is `preview`, `video`, `pictures` or empty |
| GET / PUT / DELETE | `/api/projects/:id` | Read, update `{ title, scenes, cast, options, episode }`, delete |
| GET | `/api/projects/:id/film` | The timed plan of a Film town video, for the page to draw |
| POST | `/api/projects/:id/runs` | Start `{ kind, sceneId, instruction, then }`. `kind` is `write`, `pictures`, `preview`, `video`, `picture`, `clip`, `voice`, `join`, `take`, `fix` (what was noted in the review), `sheet` (a new clean picture of a character) or `look` (Gemma's hints). A `take` films one part of a film in one take, and `sceneId` is that part, `join`, `finish`, `aims` for the pictures that are still missing, `aim-` and a part to paint its picture again, or `smooth` for clips from before the app made their movement and sound better. With an `instruction`, a finished picture or clip is changed, and `then: "video"` puts it into the video |
| PUT | `/api/projects/:id/take` | A film in one take: `{ id, say }` for your own words, `{ id, file }` for another version, `{ id, aim }` for another picture, `{ goOn }` to film the rest by itself, `{ way }` for whether you walk up (`near`) or the hero comes over (`comes`) |
| GET | `/api/draw` | The page asks for the next 3D shot to draw. It sends the frames to `/api/draw/:id/frames`, and says goodbye with `/api/draw/left` |
| POST | `/api/projects/:id/stop` | Stop the current work |
| POST | `/api/projects/:id/shots/:shot/picture` | Use an uploaded picture |
| POST / PUT | `/api/projects/:id/shots/:shot/base` | Scene editor: upload a starting picture, or choose its part with `{ frame: { x, y, zoom }, made }` |
| POST / PUT | `/api/projects/:id/shots/:shot/goal` | Scene editor: upload the picture that a scene ends on, or say `{ made }` that nobody in it is real |
| POST / DELETE | `/api/projects/:id/shots/:shot/recording` | Add or remove a voice recording |
| POST | `/api/projects/:id/shots/:shot/version` | Go back to `{ kind, file }` |
| POST | `/api/projects/:id/review` | `{ sceneId, state, mistakes, choices, note }`: keep a scene, or say what is wrong with it. `{ approve: file }` for the whole video. In a film with a direction `{ sceneId, state: 'note', at, note }` writes down what isn't right in the finished film, `at` in seconds of the scene, and `{ forget }` with its id takes that back |
| GET | `/api/projects/:id/notes` | What was written down about such a film, with all that Claude needs to know about these scenes, as one text |
| POST | `/api/projects/:id/back` | `{ file }`: bring an earlier video back, with its words and settings |
| POST | `/api/projects/:id/approval/:question` | The answer to what waits for a yes: `{ answer, note }`, with `yes`, `no`, `change`, `again`, `preserve`, `adapt` or `create`. The questions stand in the project as `asks`. `all` says yes to every picture |
| PUT | `/api/projects/:id/approval/ways` | How pictures are used: `{ of, way, words }` for one of them, `{ all: { vehicle: 'preserve' } }` for a kind, `{ fresh }` to be asked about new ones too |
| GET | `/api/projects/:id/approval/gets` | What the AI gets for every scene, in its order, what stays out and why, and the words. `/scene/:scene` says it for one |
| POST | `/api/projects/:id/assets` | A character, thing or place for a planned video: a picture, or `{ from }` for somebody from the library. `/assets/:asset/library` keeps an approved drawing for other videos |
| GET | `/api/library/:id/looks` | The visual profile of somebody: what was measured, and what was written about them |
| GET | `/api/projects/:id/stages` | What each of the ten stages gives, and what it found |
| POST | `/api/script` | What the words of a script show: `{ mode, text, seconds, title, cover }` |
| POST | `/api/script/openings` | Other first lines for it, by the free writer |
| GET | `/api/record` | Search in everything that was made: `?q=&verdict=&kind=&mode=` |
| GET | `/api/autopilot` | What it is doing, what waits, the Mac, the money. Also `/next` (what comes next in the film with a direction), `/videos`, `/learned`, `/report?day=2026-12-29`, `/room`, `/points` and `/inspections/:id` |
| GET / POST | `/api/autopilot/sight` | What the app can check, and the three free tools for it. `{ what: 'get', tool: 'faces' \| 'things' \| 'body' }` fetches one, `{ what: 'stop' }` stops that |
| PUT | `/api/autopilot/settings` | Its settings, such as `{ mode: "copilot" }` or `{ only: "film" }`. `/api/autopilot/on` with `{ on }` starts and stops it, and POST `/api/autopilot/emergency` ends everything. `/api/autopilot/points` changes how the 100 points are given: `{ mode, points }` or `{ limits }`, and `null` for the usual ones |
| POST | `/api/autopilot/jobs` | One video now: `{ mode, idea, voice }`, and for `mode: "scenes"` also `{ way, star }`: `manual`, `ai` or `hybrid`, and who plays. PUT `/api/autopilot/jobs/:id` with `{ what }`: `pause`, `go-on`, `stop`, `first`, or `answer` with `{ yes, words, pick }` |
| GET / POST | `/api/autopilot/film` | The next step of the film with a direction, `{ scene }` for a certain scene. `{ film }` has the video AI film a scene that has its yes, or `'all'` that are left, and `{ join: true }` joins them as they are, or once more when the app has new sounds for a finished film. `{ voice: true }` lets the voice that the page has named say its lines, `{ hear: true }` plays once more what it has said, `{ scene, take }` takes another take of a line that was said several times, by the name of its file, and `{ silent: true }` leaves the lines out, `{ silent: false }` takes that back. GET with `?scene=` tells what the app can change in that scene by itself, `{ changes: [{ id, says, seconds }] }`, and `{ scene, change }` makes it again with one of them. `of` names the film on whose page it was pressed, and with `{ of, show: true }` nothing is made, only looked at |
| GET / PUT | `/api/autopilot/taste` | What somebody likes, with `?mode=cartoon`. PUT `{ mode, aspect, choice }` says it (`null` takes it back), `{ mode, project, file, counts: false }` leaves a video out |
| GET / POST | `/api/autopilot/test` | The test of this Mac: how far it is and what works, or `{ what }`: `start` (or go on), `stop`, `again`. `/files/mac-test/report` is its report as one file, `/api/autopilot/test/text` as a text |
| GET / POST | `/api/library` | Characters, vehicles, things and places. PUT `/api/library/:id` changes `{ name, type, tall }`, DELETE puts it aside, `/api/library/aside/:id` brings it back |
| POST / PUT | `/api/library/trays/:id` | Own files: POST `/api/library/trays`, then every file as it is with `?name=`, then PUT `{ profile }` or `{ type }` to read them all |
| PUT / DELETE | `/api/library/:id/files/:file` | What is said about a file: `{ foot, grid, fps, loop, wheels, eyes }`. `/cut` takes the background away, `/check` compares the original with its checksum, `/reference` also gives it to the AI. The other way round, POST `/api/library/:id/files/from` with `{ picture }` makes a file for scenes out of a reference picture |
| POST | `/api/composites` | A video of own files: `{ title, uses: [{ profile, asset }], background, seconds }`, or `{ title, meeting: { vehicle, fuel } }` for the opening of a first-person meeting. GET says who was in one together the last time |
| GET | `/api/projects/:id/composite/sound?scene=` | What is heard in a scene as it is now, as a file for the preview |
| POST | `/api/projects/:id/composite/follow` | `{ asset, horizon }`: how the camera of a film moves. `{ at }` from 0 to 1 while the app works it out, ask again, and then `{ way }` |
| GET | `/api/recordings`, `/api/recordings/:name` | The real recordings that can be put into a scene, and one of them to listen to |
| POST | `/api/projects/:id/composite/:what` | `things`, `background`, `front`, `fresh`, `swap`, `seat`, `scene` or `back`. Making it is `{ kind: 'clip', sceneId }`, `video` or `layers` at `/api/projects/:id/runs` |
| GET | `/api/move` | The ways to animate, the movements, the test and what every model can do |
| POST | `/api/move/motions?name=` | Read a movement out of a reference video. `/api/move/motions/:id` reads (GET), renames or cuts (PUT `{ name, part }`) and deletes one |
| POST | `/api/move/addon` | `{ id }`: fetch one free file for following a movement, only after somebody pressed the button that names its size |
| POST | `/api/move/test` | The movement tests: `{ what }`: `prepare`, with `{ uses }` for the larger one, or with `{ opening: true, real, draw: true }` for the short one, `start`, with `{ id }` for only one of them, `stop`, `rate` with `{ id, about, stars }`, or `keep` with `{ id }` |
| GET / POST | `/api/lab` | The experiments, or a new one: `{ mode, variable, idea, base, many, voice, star }`. `/api/lab/variables` says what can be varied |
| GET / PUT | `/api/lab/:id` | One experiment: `{ choose }`, `{ show: true }`, or `{ keep }` to put a version among the videos |
| GET / POST | `/api/projects/:id/inspect` | The report of a video, or a new check. POST `/api/projects/:id/repair` repairs what it found, and PUT `/api/projects/:id/feedback` takes `{ liked, rating, words, parts }` |
| GET / POST | `/api/projects/:id/direction` | The rules of a film with a direction, and what was found in every scene. POST `{ scene }` looks at one of them once more |
| GET / POST | `/api/projects/:id/filmed` | Whether the video AI can film a finished scene of own files, how many clips and minutes that takes, and the ways. POST with `{ way: 'hybrid' or 'ai', madeUp: true }` starts it as a new video |
| GET / POST | `/api/tests` | The three short tests: `{ what: "start" }` or `{ what: "stop" }` |
| PUT | `/api/tests/:id` | `{ verdict, note }`: what you think of a test |
| POST / DELETE | `/api/projects/:id/music` | Add or remove music |
| POST | `/api/projects/:id/export` | Silent test video with coloured cards |
| POST | `/api/quit` | Close the app |
| GET / POST | `/api/update` | The newest version of the app itself: `{ what: "look" }`, then `get`, then `change`, which closes it for a moment. `read` when somebody has seen how it ended |
| GET | `/api/projects/:id/estimate` | Paid-generation estimate |
| GET | `/api/budget` | Cap, spent, reserved, remaining, approvals |
| POST | `/api/projects/:id/approvals` | Request approval for the current estimate |
| POST | `/api/approvals/:id/decide` | `{ decision: "approve", confirmAmountUsd }` or `{ decision: "reject" }` |
| POST | `/api/projects/:id/paid-generate` | `{ approvalId }`: always refused in this version |

Write requests must send `Content-Type: application/json`, or the file's own `image/` or `audio/` type for uploads.

## Credits

All characters, places and things are our own designs, and the project isn't connected to Roblox. The soft light of Film town averages many drawings of every picture, an idea from [krisuuu2/code-animation-skill](https://github.com/krisuuu2/code-animation-skill) (MIT). The shot recipes, acting notes and checks were inspired by [nurdamiron/claude-skill-blender-3d-shorts](https://github.com/nurdamiron/claude-skill-blender-3d-shorts), [Haseeburrahmann/3d-animator-skill](https://github.com/Haseeburrahmann/3d-animator-skill) and [manfye/blender-film-making](https://github.com/manfye/blender-film-making) (all MIT). Four skills with their Python tools come from [Jakeschincariol/youtube-agent-skill](https://github.com/Jakeschincariol/youtube-agent-skill) (MIT), each with its license next to it. The sound effects are free CC0 recordings from Freesound; `town/sounds/library.json` names every maker. The real gas can is [Jerrycan [XYZ School-FREE-TUTORIAL]](https://sketchfab.com/3d-models/jerrycan-xyz-school-free-tutorial-df41cb0ba91848ca8cdbdf87b0c8dd25) by [IMAX](https://sketchfab.com/I_MAX), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its three pictures were made smaller, it was set to its real size, and its lid was made a part of its own, so that it can be opened.
