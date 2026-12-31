// What a good video of each kind looks like in numbers, and how many of the 100 points each part of it counts. No kind is measured with
// the numbers of another one. They are a starting point: somebody can change the points, and what they say about finished videos shows
// how far the app is off, see score.js.
//
//   shot    how long one picture stays before something new comes, in seconds, from and to. Null for a film without cuts
//   words   how many words a second are said while somebody speaks, from and to. Null when nobody has to say anything
//   first   when the first word is heard at the latest           change  when something new is seen at the latest
//   gap     how long nobody may say anything in the middle       still   the share of the film that may be a still picture
//   needs   what the story of this kind lives from, for whoever judges it
export const PARTS = {
  hook: { name: 'Opening', most: 15 }, story: { name: 'Story', most: 15 }, animation: { name: 'Movement', most: 15 }, character: { name: 'Characters stay the same', most: 10 },
  feeling: { name: 'Feeling', most: 10 }, voice: { name: 'Voice and words', most: 10 }, look: { name: 'Picture and style', most: 10 }, editing: { name: 'Cutting and pace', most: 10 }, sound: { name: 'Sound', most: 5 },
};
const KINDS = {
  town: {
    shot: [0.8, 3.2], words: [2.3, 4.6], first: 0.7, change: 2.5, gap: 1, still: 0.2,
    hook: 'The first line is a strange rule of the town, and everybody treats it as normal.',
    needs: ['a strange rule right at the start', 'every scene makes it worse', 'an end that nobody expects and that still fits'],
  },
  gaming: {
    shot: null, words: null, first: 4, change: 2.5, gap: null, still: 0.05,
    hook: 'The viewer walks inside the place and meets somebody they know from childhood.',
    needs: ['seen through the viewer\'s own eyes', 'the character recognizes the viewer', 'things stay where they are, and somebody holds them', 'nobody narrates, they talk to each other'],
  },
  cartoon: {
    shot: [1.2, 4.5], words: [1.8, 3.8], first: 1.2, change: 3, gap: 1.6, still: 0.3,
    hook: 'Somebody wants something, and it is already going wrong.',
    needs: ['somebody wants one thing, and we know what', 'their own try makes it worse', 'an end in which something is different'],
  },
  cinematic: {
    shot: [2, 6.5], words: [1.4, 3], first: 2, change: 3.5, gap: 3, still: 0.4,
    hook: 'One picture with a question in it.',
    needs: ['one object goes through the whole story', 'a question that gets an answer', 'a quiet end that stays'],
  },
  pov: {
    shot: [1.8, 6], words: [1.8, 3.6], first: 1.5, change: 3.5, gap: 2.2, still: 0.3,
    hook: 'We are in the middle of something that somebody did a hundred times.',
    needs: ['seen from the height of a child', 'one exact thing that only somebody who was there knows', 'what is left of it today'],
  },
  // Somebody's own characters, in the scene editor. The viewer is there and says very little, or nothing at all, so whatever is about words only
  // counts when there are some.
  scenes: {
    shot: [2, 8], words: [1.2, 3.4], first: 4, change: 3, gap: null, still: 0.2,
    hook: 'The viewer meets somebody, and something about them is already odd or touching.',
    needs: ['we see who it is, and their face', 'the character reacts to the viewer', 'something small happens between the two', 'at the end something between them is different'],
  },
  other: { shot: [1.2, 6], words: [1.6, 4], first: 2, change: 3.5, gap: 2.5, still: 0.4, hook: 'Something is odd right away.', needs: ['somebody wants something', 'something stands in the way', 'something is different at the end'] },
};
// Whether the characters are filmed by the video AI or moved out of somebody's own files makes no difference for what a good scene is.
const LIKE = { composite: 'scenes' };
export const rulesFor = (mode) => KINDS[LIKE[mode] ?? mode] ?? KINDS.other;

// First lines to compare an opening with, from one that makes nobody stop to one that does. An AI that is asked "is this good?" says yes to
// almost everything, but which of two it would rather go on with it can tell. Written for this, and in no video.
export const LADDER = {
  town: ['Welcome to a small town where life is a little different.', 'In this town, there are a few rules about doors.', 'In this town, you are not allowed to close a door on a Tuesday.', 'In this town, the doors only open when you say sorry to them.'],
  gaming: ['Hello there, it is nice to be here today.', 'I think I have been on this road before.', 'Hey, do you need some help with that car?', 'Wait. You are still driving that thing?'],
  cartoon: ['This is a story about a little animal and its day.', 'A mouse had a plan for the afternoon.', 'A mouse tried to carry a piano up the stairs on her own.', 'The mouse had five minutes to hide the piano before the owner came home.'],
  cinematic: ['Sometimes life takes us to unexpected places.', 'An old man walked to the station in the evening.', 'Every evening he waited for a train that no longer stopped here.', 'On the last evening, the train that never stopped slowed down.'],
  pov: ['Childhood was a magical time for all of us.', 'We often played outside in the summer.', 'My brother always hid our money in the same broken lamp.', 'The day the lamp broke, we found out who had been paying for everything.'],
  scenes: ['Hello, it is nice to meet you.', 'I was just on my way home.', 'Hey. Is that my umbrella?', 'Wait. You have been out here all night?'],
  other: ['Let me tell you about something interesting.', 'Something happened at the shop last week.', 'The shop sold one thing only, and nobody knew what it was.', 'The shop opened for eleven minutes, and everybody who went in came out younger.'],
};
export const ladderFor = (mode) => LADDER[LIKE[mode] ?? mode] ?? LADDER.other;
