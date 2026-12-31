// After "Something is wrong": what the app can change by itself in a scene of the film, in the words of whoever says it, one press each. These are the things that
// can be compared in the AI Lab too, because about them it is known what has to stay as it is: how the scene begins, the scene after it, its sounds and its words.
//
// Nothing is guessed out of what somebody wrote. They press one, the scene is made again with that and nothing else, and then they say yes or no to it.
import { makesAgain, theFilm, whyNotYet } from '../autopilot/directed.js';
import { giveTime } from '../composite/words.js';
import { currentClip } from '../media.js';
import * as store from '../storage.js';
import { oneScene } from './film.js';
import { applyChange, choicesFor, whyNotVary } from './variables.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const inSeconds = (n) => (n === 1 ? '1 second' : `${n} seconds`);
// longer: whether the scene gets longer by it.
const SAYS = {
  steps: ({ steps }) => (steps < 1 ? 'I walk slower' : 'I walk faster'),
  gaze: ({ gaze }) => (gaze ? 'I look down for a moment on the way' : 'I keep looking ahead on the way'),
  pause: ({ pause }, longer) => (longer ? `I look longer at the beginning, for ${inSeconds(pause)}` : pause < 0.35 ? 'I begin right away' : `I look shorter at the beginning, for ${inSeconds(pause)}`),
  glance: ({ glance }, longer) => `The look at me lasts ${longer ? 'longer' : 'shorter'}, ${inSeconds(glance)}`,
  drive: ({ drive }) => `It drives away ${drive < 1 ? 'slower' : 'faster'}`,
};

function sceneIn(project, id) {
  const scene = project?.scenes.find((s) => s.id === id && s.composite);
  if (!scene) throw fail('This scene is not there any more.', 404);
  return scene;
}
// [{ id, says, seconds, change }], at most one that is longer and one that is shorter of each kind. seconds: how long the scene lasts then. Every one of them is planned
// through, so nobody asks for this before it is needed.
export function changesFor(project, id) {
  const { durationSec } = sceneIn(project, id);
  const alone = oneScene(project, id);
  return Object.entries(SAYS).flatMap(([what, says]) => {
    if (whyNotVary(what, alone)) return [];
    const all = choicesFor(what, alone).slice(1).map(({ change }, i) => ({ id: `${what}-${i + 1}`, change, seconds: applyChange(structuredClone(alone), change).scenes[0].durationSec }));
    const ways = all.map((c) => Math.sign(c.seconds - durationSec));
    return all.filter((c, i) => !ways[i] || ways.indexOf(ways[i]) === i).map((c) => ({ ...c, says: says(c.change, c.seconds > durationSec) }));
  });
}
// of: the film that the scene is in, or null for the one that is worked on.
export const describeChanges = (id, of = null) => changesFor((of && store.getProject(of)) || theFilm(), id).map(({ change, ...shown }) => shown);

// Puts one of them into the film and has the scene made again. Everything else in it stays, also the scene after it, which still begins where this one ends.
export function makeOtherwise(id, which) {
  const project = theFilm();
  const scene = sceneIn(project, id);
  const why = whyNotYet(project);
  if (why) throw fail(why, 409);
  const wanted = changesFor(project, id).find((c) => c.id === which);
  if (!wanted) throw fail('That can\'t be changed in this scene any more.', 409);
  const [{ composite, durationSec, sayAt }] = applyChange(oneScene(project, id), wanted.change).scenes;
  const [file, yes] = [currentClip(project, scene)?.file, project.review?.[id]]; // perhaps that one was better after all, see src/composite/before.js
  if (project.review) delete project.review[id]; // this is what they want instead, and whether it is right they say when they see it
  Object.assign(scene, { composite, durationSec }, sayAt !== undefined && { sayAt });
  giveTime(project, scene); // words that were written after it was drawn have no time in it yet
  store.saveProject(project);
  makesAgain(project, id, wanted.says, file ? { about: file, ...(yes?.state === 'kept' && yes.clip === file && { was: yes }) } : {});
}
