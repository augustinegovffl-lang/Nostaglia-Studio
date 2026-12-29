---
name: yt-nostalgia
description: >-
  How the YouTube skills (yt-script, yt-package, yt-edit, yt-retention) are used in
  Nostalgia Studio. Read it before any of them when working on a script, opening,
  title, cover, pacing or cut of a 60 to 75 second vertical video in this project.
---

# YouTube skills in Nostalgia Studio

The four other `yt-` skills are copied word for word from https://github.com/Jakeschincariol/youtube-agent-skill (MIT). They were
made for people who give advice on camera. This page says what counts here instead. Where the two differ, this page wins.

## The app checks scripts itself

```bash
node scripts/check_script.js --mode town --seconds 70 story.txt
node scripts/check_script.js --mode town --seconds 70 --title "..." --cover "..." story.txt
```

Modes: `town`, `cartoon`, `gaming`, `pov`, `cinematic`, `scenes`, `custom`. The rules are in `src/story/`. The same check runs in the app
under "Check a script", and Autopilot and the AI Lab call it, all without Claude.

## What is different here

- **`hookscore.py` is a second opinion and never decides.** It gives "In this town, every time you lie, a goose appears." 40 of 100, the
  same as "Today I will tell you a nice story about a town."
- **Every kind of video keeps its own direction.** Read `in-this-town-director` for the town, `nostalgia-director` for nostalgia, and
  `src/production/direction.js` for the others. Never use the 21 formulas on all of them.
  - In This Town: the rule comes first, dead serious, and then what it did to one person.
  - Cinematic Gaming Nostalgia: no narrator. The viewer looks first and then says very little, to the character.
  - Cartoon Shorts: somebody we like, in trouble within three lines.
- **The opening is the first three seconds**, not fifteen or thirty. The video is 60 to 75 seconds long.
- **No "turn" that announces the video, no payoff that is announced, no ask at the end.** The last line belongs to the story.
- **Silence can be right.** `deadair.py` cuts every pause above 0.45 seconds. Keep the moment before a joke and before the last line, and
  nearly all of them in quiet videos. `cutList` in `src/story/cuts.js` does.
- **Skip `~/.claude/youtube/voice.md`.** Who speaks and how is decided in the app under "Voices".

## What nobody may do

- No number about viewers without a file from the platform. No video is online yet, so there is none, and `yt-retention` has nothing to
  read. Say so instead of guessing.
- No publishing, no accounts, no paid service.
- Never call a script good because it has all its points. It means that no fault was found. The old moon story, which Augustin did not
  like, has 14 of 15.

## Left out of the pack

`yt-comment`, `yt-audit`, `yt-plan`, `yt-seo`, `yt-chapters`, `yt-shorts` and `yt-viral` need a public channel, a long video or lists
taken from YouTube. They can be added when there is a channel.
