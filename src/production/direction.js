// How each kind of video is directed. Every kind has its own ways to build a story, its own pace, camera, way of telling and way of
// cutting, so two kinds never feel like the same video with other pictures. And two videos of one kind are not built alike in a row.
//
// The town, the hero of gaming nostalgia, the scene editor and older videos are directed somewhere else, so they are not in here.

// ---------- What a line does for the story ----------
// name: how it is called on the page. does: what the writer is told about the line. moves: when only a few scenes of a video move, it is
// this one.
export const JOBS = {
  hook: { name: 'the hook', does: 'is the hook', moves: true },
  // A plan that goes wrong
  want: { name: 'what they want', does: 'says what they want' },
  obstacle: { name: 'what stops them', does: 'says what stops them' },
  try: { name: 'a try to solve it', does: 'is a try to solve it', moves: true },
  worse: { name: 'how it gets worse', does: 'is a try that makes it worse', moves: true },
  turn: { name: 'the turn', does: 'is the turn', moves: true },
  ending: { name: 'the ending', does: 'is the ending' },
  // Somebody gets it wrong
  truth: { name: 'what is really going on', does: 'says what is really going on, and that they do not know it' },
  belief: { name: 'what they believe', does: 'says what they believe instead' },
  bigger: { name: 'how it gets bigger', does: 'is something that they do because they believe it', moves: true },
  after: { name: 'what they do now', does: 'says what they do about that' },
  // Three times the same task
  task: { name: 'the task', does: 'says what they have to do, and what happens when they fail' },
  first: { name: 'the first one', does: 'is the first one' },
  second: { name: 'the second one', does: 'is the second one, which goes wrong in a completely different way' },
  next: { name: 'one more', does: 'is one more, and goes wrong in yet another way' },
  third: { name: 'the hardest one', does: 'is the last and hardest one', moves: true },
  low: { name: 'the lowest point', does: 'is the moment when it looks lost' },
  // A question and its answer
  search: { name: 'what they tried', does: 'says what they have done to find out' },
  trace: { name: 'a wrong trace', does: 'is a trace that leads nowhere', moves: true },
  clock: { name: 'why it is now or never', does: 'says why it has to be now' },
  cost: { name: 'what goes wrong', does: 'says what goes wrong', moves: true },
  answer: { name: 'the answer', does: 'shows the answer', moves: true },
  why: { name: 'what is behind it', does: 'says what is behind it' },
  // One last time
  last: { name: 'why it is the last time', does: 'says why this is the last time' },
  start: { name: 'how it begins', does: 'says how they begin, as they always did', moves: true },
  years: { name: 'something from all the years', does: 'is one small thing from all those years' },
  gift: { name: 'what comes back', does: 'shows what comes back to them', moves: true },
  // How it always was
  rule: { name: 'the rule', does: 'says the rule that everybody there knew' },
  detail: { name: 'one exact thing', does: 'is one exact thing that only somebody who was there knows' },
  day: { name: 'the one day', does: 'says what was different on that one day' },
  best: { name: 'the best moment', does: 'is the best moment of that day', moves: true },
  unseen: { name: 'what nobody knew', does: 'says what nobody knew on that day' },
  found: { name: 'what is left', does: 'says what turned up much later' },
  // A dare
  warning: { name: 'why nobody did it', does: 'says why nobody had done it before' },
  deed: { name: 'how I did it', does: 'says how I did it', moves: true },
  moment: { name: 'the one second', does: 'is the one second that I still see today' },
  price: { name: 'what it cost', does: 'says what it cost', moves: true },
  reply: { name: 'what the others did', does: 'says what the others did' },
  later: { name: 'what came later', does: 'says what came later' },
};

// ---------- The ways to build a story ----------
// parts: the plan, one line for each: how it is called, and what the writer has to say there.
// lines: what the lines do, in order. The number says from how many lines on there is room for it. "+" stands for the ones in "more",
//        which come again and again in a longer video.
// many:  what the writer is told about several of those in a row.
// heard: what somebody has to get who only hears the lines. ask: what that somebody is asked.
// fits:  words in an idea that ask for this way.
const TURN = ['Turn', 'what turns it round near the end. It uses something that was there from the beginning'];
const ENDING = ['Ending', 'how it is now, which nobody could have guessed at the start'];
const LOOK_BACK = ['Ending', 'what is left of it today, as one thing that can be seen'];
const WHO = ['who', 'Who', 'who is it about?', 'who the story is about'];
const CHANGE = ['change', 'Change', 'what is different at the end?', 'what is different at the end'];
export const SHAPES = {
  plan: {
    name: 'A plan that goes wrong',
    parts: {
      want: ['Want', 'the one small thing they want today'], obstacle: ['Obstacle', 'who or what stops them'],
      worse: ['Worse', 'how their own try to solve it makes it worse'], turn: TURN, ending: ENDING,
    },
    lines: [['hook', 1], ['want', 5], ['obstacle', 3], '+', ['turn', 4], ['ending', 2]],
    more: ['try', 'worse'], many: 'are tries, and each one makes it worse',
    works: 'somebody wants one small thing, and we know it from the start. Their own try makes it worse. The turn uses something that was already there.',
    heard: { want: 'what they want', obstacle: 'what stops them', ending: 'how it ends' },
    ask: [WHO, ['want', 'Want', 'what do they want?', 'what they want'], ['problem', 'Problem', 'what stops them?', 'what stops them'], CHANGE],
  },
  mistake: {
    name: 'Somebody gets it wrong',
    parts: {
      truth: ['Truth', 'what is really going on. The viewer knows it from the second line on'], belief: ['Belief', 'what the main character believes instead'],
      bigger: ['Bigger', 'what they do because they believe it, each time bigger'], turn: ['Turn', 'what happens near the end, that they get wrong once more in the biggest way'], ending: ENDING,
    },
    lines: [['hook', 1], ['truth', 3], ['belief', 6], '+', ['turn', 5], ['after', 8], ['ending', 2]],
    more: ['bigger'], many: 'are what they do because they believe it, each time bigger',
    works: 'from the second line on, we know something that the main character does not. So everything they do is funny, and nobody has to explain why.',
    heard: { truth: 'what is really going on', belief: 'what they believe', ending: 'how it ends' },
    ask: [WHO, ['belief', 'Mistake', 'what do they get wrong?', 'what they get wrong'], ['did', 'Did', 'what do they do because of it?', 'what they do because of it'], CHANGE],
    fits: /\b(thinks?|thought|believes?|pretends?|disguise\w*|mistak\w+|mix(ed|es)? up|confus\w+|by accident|wrong|instead of)\b/i,
  },
  three: {
    name: 'Three times the same task',
    parts: {
      task: ['Task', 'what the main character has to do three times, and what happens when they fail'], first: ['First', 'who or what comes first, and how it goes a little wrong'],
      second: ['Second', 'who or what comes second, and how it goes wrong in a completely different way'], third: ['Third', 'the last and hardest one'],
      turn: ['Turn', 'what they do that nobody expected. It comes from who they are'], ending: ENDING,
    },
    lines: [['hook', 1], ['task', 4], ['first', 5], ['second', 6], '+', ['third', 3], ['low', 8], ['turn', 7], ['ending', 2]],
    more: ['next'], many: 'are more of them, and each one goes wrong in another way',
    works: 'it is the same small task three times, and it fails in three completely different ways. What makes them bad at it saves them in the end.',
    heard: { task: 'what they have to do', third: 'which one is the hardest', ending: 'how it ends' },
    ask: [WHO, ['want', 'Task', 'what do they have to do?', 'what they have to do'], ['problem', 'Problem', 'what goes wrong?', 'what goes wrong'], CHANGE],
    fits: /\b(first day|new job|job|works? (as|at|in)|boss|customers?|three|lifeguard|waiter|waitress|guard|exam|test|audition|contest|school|learns? to|teach\w*)\b/i,
  },
  question: {
    name: 'A question and its answer',
    parts: {
      question: ['Question', 'the one strange thing that nobody can explain'], search: ['Search', 'what the main character has done to find out'],
      cost: ['Cost', 'why it is now or never, and what goes wrong in the hurry'], answer: ['Answer', 'what is really behind it. It is small and human, and part of it was there from the beginning'], ending: ENDING,
    },
    lines: [['hook', 1], ['search', 5], '+', ['clock', 6], ['cost', 4], ['low', 8], ['answer', 3], ['why', 7], ['ending', 2]],
    more: ['trace'], many: 'are traces that lead nowhere',
    works: 'the first line opens one question, and everybody stays for the answer. When it comes, it is smaller and closer than anybody thought.',
    heard: { question: 'what is so strange', answer: 'what is behind it', ending: 'how it ends' },
    ask: [WHO, ['question', 'Question', 'what is strange, or what do they want to know?', 'what is so strange'], ['answer', 'Answer', 'what is really behind it?', 'what is behind it'], CHANGE],
    fits: /\b(why|who|myster\w+|secrets?|strange|voices?|letters?|every (night|evening|morning)|hidden|finds?|found|lost|missing|discovers?|somebody who)\b/i,
  },
  last: {
    name: 'One last time',
    parts: {
      always: ['Always', 'what the main character has done for years, always in the same way, and what never came back for it'], last: ['Last', 'why this is the last time'],
      cost: ['Cost', 'what goes wrong on this last time'], gift: ['Gift', 'what comes back to them, from somebody or something that was there all those years'], ending: ENDING,
    },
    lines: [['hook', 1], ['last', 3], ['start', 6], '+', ['cost', 4], ['low', 7], ['gift', 5], ['why', 8], ['ending', 2]],
    more: ['years'], many: 'are small things from all those years',
    works: 'somebody does what they always did, and we know that it is the last time. When it goes wrong, all those years come back to them.',
    heard: { always: 'what they always did', last: 'why it is the last time', ending: 'how it ends' },
    ask: [WHO, ['always', 'Always', 'what have they always done?', 'what they always did'], ['last', 'Last', 'why is it the last time?', 'why it is the last time'], CHANGE],
    fits: /\b(last|old|goodbye|farewell|one more time|retires?|retired|clos(es|ing)|leav(es|ing)|moves? away|keeper|grandfather|grandmother|alone)\b/i,
  },
  always: {
    name: 'How it always was, until one day',
    parts: {
      always: ['Always', 'what you did there every time, with one exact detail that only somebody who was there knows'], rule: ['Rule', 'the rule that everybody there knew'],
      day: ['Day', 'the one day on which it went differently'], unseen: ['Unseen', 'what nobody knew on that day'], ending: LOOK_BACK,
    },
    lines: [['hook', 1], ['rule', 5], '+', ['day', 3], ['try', 6], ['best', 4], ['unseen', 7], ['found', 8], ['ending', 2]],
    more: ['detail'], many: 'are exact things that only somebody who was there knows',
    works: 'it starts in the middle of something that happened a hundred times, and tells the one time that was different. Nobody says that it was beautiful, but everybody notices.',
    heard: { always: 'what you always did', day: 'what was different on that one day', ending: 'what is left of it' },
    ask: [WHO, ['always', 'Always', 'what did they always do?', 'what they always did'], ['day', 'Day', 'what was different on the one day?', 'what was different on that one day'], ['change', 'Now', 'what is left of it today?', 'what is left of it today']],
    fits: /\b(every (day|friday|saturday|sunday|summer|winter|year|week|weekend|christmas|time)|always|used to|rent(ing|ed)?|summers?|holidays?|after school|with my (dad|mum|mom|father|mother|grand\w+))\b/i,
  },
  dare: {
    name: 'A dare',
    parts: {
      dare: ['Dare', 'what somebody said that nobody could do'], warning: ['Warning', 'what happened to the last one who tried'],
      deed: ['Deed', 'how I did it, and the one second that I still see today'], price: ['Price', 'what it cost, and who paid for it'], ending: LOOK_BACK,
    },
    lines: [['hook', 1], ['warning', 5], '+', ['deed', 3], ['moment', 6], ['price', 4], ['reply', 7], ['later', 8], ['ending', 2]],
    more: ['detail'], many: 'are what happened on the way to it',
    works: 'we know what can go wrong before it starts. It happens fast, one second of it stays, and the price is paid by somebody we did not expect.',
    heard: { dare: 'what nobody could do', deed: 'how it was done', ending: 'what is left of it' },
    ask: [WHO, ['want', 'Dare', 'what does somebody try to do?', 'what somebody tries to do'], ['problem', 'Price', 'what goes wrong?', 'what goes wrong'], ['change', 'Now', 'what is different today?', 'what is different today']],
    fits: /\b(dares?|dared|bets?|brave|jump(s|ed|ing)?|climb(s|ed|ing)?|sneak(s|ing)?|snuck|secretly|forbidden|not allowed|highest|fastest|race[ds]?)\b/i,
  },
};
export const shapeOf = (story) => SHAPES[story?.shape] ?? SHAPES.plan;
// Whether the story is long ago, and only its last line is about today.
export const looksBack = (story) => shapeOf(story).parts.ending === LOOK_BACK;
// The part of the plan that a line tells, when it has another name than the job of the line.
export const FIRST = { question: 'hook', always: 'hook', dare: 'hook' };

// What every line has to do, by its place.
export function jobsFor(count, shape = SHAPES.plan) {
  const room = shape.lines.filter((l) => l === '+' || count >= l[1]);
  const more = Math.max(0, count - room.length + 1);
  const { length } = shape.more;
  return room.flatMap((l) => (l === '+' ? Array.from({ length: more }, (_, i) => shape.more[length - 1 - ((more - 1 - i) % length)]) : [l[0]])).slice(0, count);
}
// The same for the writer: "Line 1 is the hook. Lines 4 to 6 are tries, and each one makes it worse."
export function tellJobs(count, shape = SHAPES.plan) {
  const jobs = jobsFor(count, shape);
  const again = jobs.map((job, i) => (shape.more.includes(job) ? i + 1 : 0)).filter(Boolean);
  return jobs.map((job, i) => {
    if (again.length > 1 && shape.more.includes(job)) return i + 1 === again[0] ? `Lines ${again[0]} to ${again.at(-1)} ${shape.many}.` : '';
    return `Line ${i + 1} ${JOBS[job].does}.`;
  }).filter(Boolean).join(' ');
}

// ---------- The direction of each kind of video ----------
// shapes: how its stories may be built.        lines: what counts for its lines, on top of what counts for every line.
// say:    how its narrator tells.              film:  how it is filmed.
// talk:   how many words a second its narrator says at most, or null for the usual number.
// moves:  what its camera may do, and "most", the share of scenes in which it may move.
// first and last: how close the first scene is at most, and what the camera does in the last one.
// edit:   how it is cut, see editor.js and src/cutting.js. All times in seconds.
//   lead and tail   quiet before and after every line        breath   more quiet before the last line
//   hold            how long the last picture stays after the last word
//   air             how long a scene may go on without words after its line
//   close           back into black at the end. Never out of black at the start: the first picture is also the cover of the video
//   places          how it gets from one place to another: cut, blink or melt
//   words           how the words stand on screen: "beat", one or two at a time, or "line", a few smaller ones at the bottom
//   grain           a little of the grain of a film
const ALL = ['still', 'push in', 'pull back', 'pan left', 'pan right', 'tilt up', 'tilt down', 'follow'];
export const DIRECTIONS = {
  cartoon: {
    shapes: ['plan', 'mistake', 'three'],
    lines: ['Everybody in the story takes it seriously, and so does the narrator. Never say that something is funny, silly or crazy, and never explain a joke.'],
    say: 'with a straight face. It gets faster when things go wrong, and very dry in the last line', talk: null,
    film: [
      'The camera stands still for a joke, so that everybody can see it from head to toe. It jumps closer for a face, and only runs along when somebody runs.',
      'It is at the eye level of the main character, however small they are.',
      'The faces show too much: eyes wide open, a mouth that hangs down, a proud chin.',
    ],
    moves: ['still', 'push in', 'follow', 'pan left', 'pan right'], most: 0.4, first: 'medium', last: 'still',
    edit: { lead: 0.05, tail: 0.1, breath: 0.4, hold: 1, air: 0, close: 0, places: 'cut', words: 'beat', grain: false },
  },
  cinematic: {
    shapes: ['question', 'last', 'plan'],
    lines: ['Few words. Leave out what can be seen in the picture, and never say what it means.', 'One object goes through the whole story, and at the end it means something else than at the start.'],
    say: 'quietly and close, like somebody who was there. It is never excited, and lower when it hurts', talk: 2,
    film: [
      'A small film. Every picture has one thing to look at, one source of light, and a lot of room around it.',
      'The camera moves slowly and only for a reason: closer when somebody understands something, back when they are left alone.',
      'After a picture from far away comes a close one of hands, a face or the object.',
    ],
    moves: ['still', 'push in', 'pull back', 'pan left', 'pan right', 'tilt up', 'tilt down'], most: 0.6, first: 'wide', last: 'pull back',
    edit: { lead: 0.45, tail: 0.55, breath: 0.5, hold: 1.8, air: 1.6, close: 1.1, places: 'melt', words: 'line', grain: true },
  },
  pov: {
    shapes: ['always', 'dare', 'plan'],
    lines: ['Tell it to a friend, as "I" and "we", the way it really was: with the name of a street, a price, a smell or a sound. Leave out everything that somebody who was there would not say.'],
    say: 'like somebody who remembers it while they speak: warm, sometimes laughing, and quieter towards the end', talk: null,
    film: [
      'Everything is seen from the height of a child, so grown-ups are tall and tables are high.',
      'The view only does what a head can do: it turns, looks up or down, or walks a step closer. It never flies.',
      'Things are as close as the end of an arm. What matters most is in the viewer\'s own hands at least once.',
    ],
    moves: ['still', 'push in', 'pan left', 'pan right', 'tilt up', 'tilt down'], most: 0.6, first: 'medium', last: 'still',
    edit: { lead: 0.25, tail: 0.4, breath: 0.4, hold: 1.4, air: 1.1, close: 0.8, places: 'blink', words: 'line', grain: true },
  },
  // Nobody knows what it will be, so it stays closest to the idea.
  custom: {
    shapes: ['plan', 'question', 'mistake', 'three', 'last'],
    lines: [], say: '', talk: null, film: [], moves: ALL, most: 0.6, first: 'wide', last: null,
    edit: { lead: 0.25, tail: 0.35, breath: 0.2, hold: 1.2, air: 1, close: 0.6, places: 'cut', words: 'line', grain: false },
  },
};

// base: the mode, see modes.js. Seen through somebody's own eyes, a free video is told like a memory. A quick one is cut like a cartoon.
export function directionFor({ base, firstPerson = false, quick = false }) {
  const own = DIRECTIONS[base] ?? DIRECTIONS.custom;
  if (own !== DIRECTIONS.custom) return own;
  const { shapes, moves } = DIRECTIONS.pov;
  return { ...own, ...(firstPerson && { shapes, moves }), ...(quick && { edit: DIRECTIONS.cartoon.edit }) };
}

// Which way fits an idea. What the idea asks for comes first, and of those the one that this kind of video has not used for longest.
//   used   the ways of the earlier videos of this kind, the newest first
//   not    the way that somebody has just seen and wants to be different
export function shapeFor(idea, direction, { used = [], not = null } = {}) {
  const may = direction.shapes.filter((id) => id !== not || direction.shapes.length < 2);
  const asked = may.filter((id) => SHAPES[id].fits?.test(idea));
  const age = (id) => { const at = used.indexOf(id); return at < 0 ? Infinity : at; };
  return (asked.length ? asked : may).reduce((best, id) => (age(id) > age(best) ? id : best));
}
