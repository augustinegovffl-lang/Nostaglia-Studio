// What a script has to do in each kind of video, before a single picture is made. Every kind has rules of its own: an opening that is
// right for the town is wrong for a quiet film, and a meeting with a childhood hero has no narrator at all.
//
// Nothing in this folder opens a file, asks an AI model or goes online: words go in, an answer comes out. So it works for the page, for
// Autopilot and for the AI Lab, also when Claude Code is closed.
//
// The idea to look at a script before anything is filmed, and to look at opening, title and cuts one by one, comes from the YouTube agent
// skill by Jake Schincariol (MIT, see .claude/skills/yt-script). Its own numbers were made for people who give advice on camera, so the
// rules here are different ones, see README.md.

export const VERSION = '2026-12-29'; // of these rules. Points of different versions can't be compared.

// name     how the kind is called in a sentence
// pace     words in one second of the whole video, pauses included: least and most
// speaks   words in one second while somebody speaks
// opening  how many seconds the first line may take
// line     how many seconds one line may take
// rest     from how many seconds on a silence is too long, see cuts.js
// talks    nobody narrates: the viewer says a few words to somebody in front of them
// planned  its stories go through src/production/screenwriter.js, which already says what is wrong with single words
export const KINDS = {
  town: { name: 'In This Town', pace: [2.6, 3.3], speaks: 3.5, opening: 5, line: 6, rest: 0.45 },
  cartoon: { name: 'Cartoon Shorts', pace: [1.7, 3], speaks: 3, opening: 4, line: 6, rest: 0.5, planned: true },
  gaming: { name: 'Cinematic Gaming Nostalgia', pace: [0, 1.7], speaks: 2.6, opening: 3.5, line: 6, rest: 4, talks: true },
  pov: { name: 'First-Person POV', pace: [1.1, 2.4], speaks: 2.7, opening: 5, line: 7, rest: 1.2, planned: true },
  cinematic: { name: 'Cinematic Shorts', pace: [0.8, 2.1], speaks: 2.3, opening: 5.5, line: 8, rest: 1.8, planned: true },
  scenes: { name: 'Scene Editor', pace: [0, 1.7], speaks: 2.6, opening: 4, line: 7, rest: 4, talks: true },
  custom: { name: 'Custom Creation', pace: [1.1, 3], speaks: 2.7, opening: 5, line: 7, rest: 1, planned: true },
};
export const kindOf = (mode) => (Object.hasOwn(KINDS, mode) ? mode : mode === 'composite' ? 'scenes' : 'custom'); // composite: scenes of somebody's own files
// Whether the words are only what somebody in the video says to somebody else. Then nobody can follow the story by hearing them.
export const talksIn = (mode) => KINDS[kindOf(mode)].talks === true;

// From here on a video has a whole story. A shorter piece is an opening, so nobody asks for its ending.
export const WHOLE = 20;

// How many of the points of the finished video the words alone can show. The rest needs a voice and pictures.
export const MOST = { hook: 6, story: 4, pacing: 5 };

// lines: texts, or { text, at, who }, with at the second in which it is said and who says it, when that is known.
export const cleanLines = (lines) => (Array.isArray(lines) ? lines : [])
  .map((l) => (typeof l === 'string' ? { text: l } : { text: l?.text ?? l?.narration, at: l?.at, who: l?.who }))
  .map(({ text, at, who }) => ({ text: String(text ?? '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim(), ...(Number.isFinite(at) && { at }), ...(who && { who: String(who) }) }))
  .filter((l) => l.text);
