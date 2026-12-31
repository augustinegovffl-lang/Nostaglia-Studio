// What can be wrong with a scene, in the words of the page, and what is made again because of it.
//   again    'picture' (and then its clip), 'clip', 'voice', or 'cut' for what only the editing decides
//   choices  what somebody can add with one press: { id: label }
export const MISTAKES = {
  look: { label: 'Looks different', again: 'picture' },
  twice: { label: 'Twice or missing', again: 'picture' },
  place: { label: 'Wrong place or light', again: 'picture' },
  frame: { label: 'Too close or too far', again: 'picture', choices: { closer: 'Come closer', further: 'Go further away' } },
  move: { label: 'Moves wrong', again: 'clip' },
  sound: { label: 'Crackling or wrong sound', again: 'cut' },
  voice: { label: 'Voice', again: 'voice', choices: { livelier: 'More lively', calmer: 'Calmer', slower: 'Slower', quiet: 'Almost a whisper' } },
  words: { label: 'Words on screen', again: 'cut', choices: { higher: 'Higher up', off: 'Leave them out here' } },
  cut: { label: 'Too long or too short', again: 'cut', choices: { shorter: 'Shorter', longer: 'Longer' } },
};
// Which of them can be put right in a video. Nobody ever looks different in what the page draws itself, and only the town has a director
// who can be asked for another idea.
//   film, stage   the town, and any world that the page draws
//   talks         somebody says the lines, each on its own
//   heard         something else is heard in it than a voice: the sound of its clip, or a recording
//   captions      the words are on screen
//   own           somebody put the scene together themselves, so how long it is and where everything stands is theirs
export function mistakesFor({ film = false, stage = false, talks = false, captions = false, heard = false, moves = true, own = false }) {
  const can = { sound: heard, voice: talks, words: captions && !film, cut: !film && !own, frame: film || !stage, move: film || (!stage && moves) };
  return Object.keys(MISTAKES).filter((id) => can[id] ?? !stage);
}

export const STATES = { open: 'Not looked at yet', kept: 'Kept', wrong: 'Something is wrong', again: 'Made again' };

// How the voice is told to say a line, for each of the choices above.
export const SAID = { livelier: 'excited, full of energy', calmer: 'calm and warm', slower: 'slowly, with pauses', quiet: 'almost whispering' };

// What a clip that was measured can have, in words. at: seconds.
const time = (n) => `${Math.round(n * 10) / 10}`.replace(/\.0$/, '');
const from = ({ from: a, to: b }) => `from ${time(a)} to ${time(b)} seconds`;
export const MEASURED = {
  dark: (p) => `Hardly anything can be seen ${from(p)}, because it is so dark.`,
  frozen: (p) => `The picture stands completely still ${from(p)}.`,
  jump: (p) => `The picture suddenly changes at ${time(p.at)} seconds, where no cut was planned.`,
  flash: (p) => `It flashes at ${time(p.at)} seconds.`,
  still: () => 'Almost nothing moves.',
  colours: () => 'The colours at the end are different from those at the start.',
  closer: (p) => `The camera comes much closer than planned. At the end everything is ${time(p.times)} times as large, and what stood at the edge is gone.`,
  further: () => 'The camera goes much further back than planned.',
  jerks: () => 'It moves in quick jerks and stands still between them. Look at the face in these moments, because the video AI can blur it there.',
  short: (p) => `It is ${time(p.is)} seconds long instead of ${time(p.should)}.`,
  small: (p) => `It is ${p.width}x${p.height} instead of ${p.size}.`,
  loud: (p) => `${p.words ? 'The words are' : 'The sound is'} ${p.is < p.should ? 'quieter' : 'louder'} than ${p.words ? 'those in ' : ''}other videos on a phone (${p.is} instead of about ${p.should} LUFS).`,
  clips: () => 'The sound is so loud in places that it crackles.',
  mute: () => 'It has no sound.',
  quiet: (p) => `Nothing can be heard ${from(p)}.`,
  colourJump: (p) => `The light and the colours change a lot from scene ${p.scene - 1} to this one, although they are in the same place.`,
};
export const inWords = (p) => MEASURED[p.what](p);
