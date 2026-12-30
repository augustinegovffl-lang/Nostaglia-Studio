// Why a scene is wrong, and what has to be made again because of it. A scene goes through several steps, and what is wrong in one of
// them is wrong in all steps after it. So the earliest step that went wrong is looked for first. Only that one and the ones after it are
// made again, and everything that was right before it stays.
//
//   sheet     the clean picture of a character or a place, which every scene copies
//   words     what the scene says about itself: who is there, what they do, and where everything is
//   touch     one thing in the picture, while everything else in it stays as it is
//   picture   how the scene begins
//   clip      how it moves
//   voice     how the line is said
//   cut       the editing
//
// When that didn't help, the next try begins one step earlier. After three tries the app stops, and a person decides, see tries.js.
// Nothing here decides that a scene is wrong. Only a person does, or something that can be measured, see checks.js.
import { MISTAKES } from '../public/review-words.js';
import { isDrawnHere, sameAgain } from './assets.js';
import { currentPicture } from './media.js';
import { risksOf } from './production/animation.js';
import { consistency, inspect } from './production/index.js';
import { list } from './production/words.js';
import { isComposite, isStage } from './storyboard.js';
import { TRIES } from './tries.js';

// The stages of src/production that can explain a mistake, when they have something to say about the scene.
const EXPLAINS = { twice: ['planner', 'consistency'], look: ['consistency'], place: ['planner', 'consistency', 'continuity'], frame: ['camera'], move: ['planner', 'animation', 'continuity'] };
// A note without a mistake is about the picture, unless it is about a movement.
const ABOUT_MOVING = /\b(mov\w+|walks?|runs?|jumps?|turns?|falls?|fast(er)?|slow(er|ly)?|speed|still|stands?|shak\w+|wobbl\w+|slid\w+|float\w*|mouth|lips|blink\w*|wav(es|ing))\b/i;
// What somebody writes can also be about what is heard. Words for what is seen say that it is not only about that.
const NOISE = /\b(nois(e|es|y)|crackl\w*|(crack|glitch|click|popp?)ing (sound|noise)s?|hiss(es|ing)?|buzz(es|ing)?|static|audio)\b/i;
const VOICE = /\b(voices?|narrator|speaks?|talks?|robot(ic)?|accent|whispers?|sounds (like|so|too|very|really|flat|boring)|should sound)\b/i;
const SOUND = /\b(sounds?|hear|heard)\b/i;
const SEEN = /\b(face|eyes?|nose|ears?|mouth|lips|hair|head|hands?|fingers?|arms?|legs?|feet|paws?|tails?|clothes|shirt|hat|colou?rs?|picture|looks|twice|two|three|missing|disappears?|vanish\w*|gone|dark|bright|blurry|background|walks?|runs?|jumps?)\b/i;
// The mistake that somebody described without pressing its button: "voice", "sound" or null. can: everything that can be wrong with the scene.
export function heardIn(note, can) {
  if (NOISE.test(note)) return 'sound';
  if (can.includes('voice') && VOICE.test(note)) return SEEN.test(note) ? null : 'voice';
  return VOICE.test(note) || SOUND.test(note) ? 'sound' : null;
}
// Whether a note says anything about the picture or the movement. chosen: something else was chosen, so the note belongs to that.
const isAboutPicture = (note, chosen) => !!note && (SEEN.test(note) || (!chosen && !heardIn(note, [])));
const NOT_ENOUGH = { sheet: 'A new picture of them', words: 'Another plan for the scene', touch: 'Changing only that in the picture', picture: 'A new picture', clip: 'Another clip' };

const inIt = (scene, asset) => ` ${scene.visual.toLowerCase()} `.includes(asset.name.toLowerCase());
const spotted = (said) => ['wrong', 'again'].includes(said?.state);

// The character or place whose own picture is to blame, with the reason, or null. It is, when it looks wrong in more than one scene, or
// when nobody could draw it twice from its description. A place is also to blame when there is somebody too many in more than one of its
// scenes: the picture model likes to put a person into an empty place, and then every scene copies that one.
function badSheet(project, scene, mistakes) {
  const has = (...ids) => ids.some((id) => mistakes.includes(id));
  const kinds = [has('look', 'twice') && 'character', has('place', 'twice') && 'place'];
  const drawn = (project.assets ?? []).filter((a) => a.written && kinds.includes(a.kind) && isDrawnHere(a) && inIt(scene, a));
  for (const asset of drawn) {
    const wrong = asset.kind === 'character' ? 'look' : has('place') ? 'place' : 'twice';
    const others = project.scenes.filter((s) => s === scene || (inIt(s, asset) && spotted(project.review?.[s.id]) && project.review[s.id].mistakes?.includes(wrong)));
    if (has(wrong) && others.length > 1) {
      return { asset: asset.id, why: wrong === 'twice' ? `The people are wrong in ${others.length} scenes in ${asset.name}, so there may be somebody in the picture of the empty place that they all copy.`
        : `${asset.name} ${asset.kind === 'place' ? 'is' : 'looks'} wrong in ${others.length} scenes, so the picture that they all copy is not clear enough.` };
    }
    const thin = wrong !== 'twice' && consistency.check({ scenes: [] }, [{ ...asset, looks: asset.description ?? '', own: false }])[0];
    if (thin) return { asset: asset.id, thin: true, why: thin.text };
  }
  return null;
}
// What the plan of the scene has against it, as far as it can explain the mistake. Scenes that somebody wrote themselves have no plan.
function badPlan(project, scene, mistakes, from) {
  if (!scene.plan || scene.mine) return null;
  const at = project.scenes.indexOf(scene);
  const stages = [...new Set(mistakes.flatMap((id) => EXPLAINS[id] ?? []))];
  const found = inspect(project).filter((s) => stages.includes(s.id)).flatMap((s) => s.problems).find((p) => p.at === at);
  if (found) return found.text;
  const [risk] = mistakes.includes('move') || from === 'later' ? risksOf(scene.plan.action) : [];
  return risk ? `This movement is hard for a video model, because ${risk}.` : null;
}

// Whether a scene begins with a picture that somebody gave, or that was drawn out of their own files. Nothing paints over that one by itself, so what is
// wrong counts as the fault of the clip, unless a person says that it was wrong from its first moment on, or writes what should be different.
const isGiven = (project, scene) => !!project.media?.[scene.id] && currentPicture(project, scene)?.own === true;

// A note about the picture as a whole. Everything in it has to be different then.
const ABOUT_ALL = /\b(dark(er)?|bright(er)?|light(er|ing)?|night|day(light|time)?|morning|evening|noon|sunny|sunset|rain(y|ing)?|snow(y|ing)?|fog(gy)?|blurry|sharp(er)?|unsharp|places?|rooms?|background|every(thing|body|one)|nothing|whole|all (of )?(it|them)|closer|further|(another|new|different) (picture|scene|angle|view|style))\b/i;
// Two of the same are never put right in the picture. Told to take out the gull in the air and to keep the one on the ground, the real model
// took out both, two of two times.
const TOO_MANY = /\b(two|three|four|2|3|4|twice|double[ds]?|duplicate[ds]?|second|third|extra|another|copy|copies|both|too many|more than one)\b/i;
// Somebody looks different from how they look elsewhere. How they should look is in their clean picture, so nobody has to say it.
const WISH = /\b(should(n'?t)?|must|make|give|put|want|needs?)\b(?! (look|be) (like|the same|as))/i;
const ANOTHER = /\b(different(ly)?|(isn'?t|not|doesn'?t|don'?t) (look )?(the same|him|her|them|like)|(another|other|wrong) (face|hair|clothes|person|man|woman|boy|girl|character)|someone else|somebody else|has changed|looked? before)\b/i;
// Whether something in the picture of a scene can be put right alone: the app has painted it, and nothing else lays something on top of it.
export function canTouch(project, scene) {
  const picture = isStage(project.options) || isComposite(project.options) || project.options.kind === 'nostalgia' ? null : currentPicture(project, scene);
  return !!picture && !picture.own;
}
// Whether one thing in a painted picture is wrong. The rest of it is right then, and a new picture would bring new mistakes. Gives the step, or
// null. whole: nobody can say how that one thing should look.
function oneThing(project, scene, { mistakes, note, from, whole }) {
  if (!canTouch(project, scene) || from === 'later' || ['place', 'frame', 'move'].some((id) => mistakes.includes(id))) return null;
  if (['look', 'twice'].every((id) => mistakes.includes(id))) return null; // two things
  const same = (note ? ANOTHER.test(note) && !WISH.test(note) : mistakes.includes('look')) && sameAgain(project, scene, note, 2);
  if (same) return { step: 'touch', same: true, why: `The rest of the picture is right, so only ${list(same.names)} ${same.names.length > 1 ? 'are painted again in it, copied from their clean pictures' : 'is painted again in it, copied from the clean picture'}.` };
  return note && !whole && !ABOUT_ALL.test(note) && !TOO_MANY.test(note) ? { step: 'touch', why: 'The rest of the picture is right, so only this one thing is changed in it.' } : null;
}

// said: what somebody noted, see src/review.js. from: 'start' when the scene is wrong from its first moment on, 'later' when it begins
// right. tried: the steps that were made again for this already. edited: what somebody changed themselves since then. whole: nobody can say
// how the one thing should look, so it can't be put right alone.
// Gives { step, why }, for a sheet with the id of the character or place. keeps: the picture is right, so only what moves is planned again.
// same: somebody in the picture has to look as in their clean picture again. drawn: only what somebody drew over is painted again, see src/wipe.js.
export function causeOf(project, scene, { mistakes = [], note = '', from = null, tried = [], edited = null, whole = false, by = null, spots = null, picture: drawnOn = null }) {
  // Somebody has drawn over what has to go away, so there is nothing to find out.
  if (spots && !edited) return currentPicture(project, scene)?.file === drawnOn ? { step: 'touch', drawn: true, why: 'Only what you drew over is painted again. Everything else in the picture stays exactly as it is.' }
    : { step: 'clip', why: 'It has another picture now, and that has to move.' };
  const seen = mistakes.filter((id) => ['picture', 'clip'].includes(MISTAKES[id].again));
  if (!seen.length && !isAboutPicture(note, mistakes.length > 0)) {
    if (mistakes.some((id) => MISTAKES[id].again === 'voice')) return { step: 'voice', why: 'Only the voice is wrong.' };
    // Where the app can't take out the sound of a clip, only another clip has another one.
    if (!mistakes.length) return { step: 'clip', why: 'The sound comes from the video model, together with the clip.' };
    return { step: 'cut', why: mistakes.includes('sound') ? 'Only the sound is wrong, so this scene goes on without it.' : 'Only the editing is wrong.' };
  }
  if (isStage(project.options)) return { step: 'words', why: 'The page draws exactly what the director decides, so the director has to film it in another way.' };
  if (edited) return edited === 'clip' ? { step: 'clip', why: 'You changed how it moves.' } : edited === 'own' ? { step: 'clip', why: 'It has your own picture now, and that has to move.' } : { step: 'picture', why: 'You changed what the scene shows.' };
  const moves = seen.length ? seen.every((id) => MISTAKES[id].again === 'clip') : ABOUT_MOVING.test(note);
  const sheet = badSheet(project, scene, mistakes);
  const plan = badPlan(project, scene, mistakes, from);
  const keeps = moves && from !== 'start' ? { keeps: true } : null;
  const one = !moves && oneThing(project, scene, { mistakes, note, from, whole });
  const likely = (by === 'autopilot' || (from !== 'start' && seen.length)) && isGiven(project, scene) ? [
    plan && { step: 'words', why: plan, keeps: true },
    { step: 'clip', why: 'The picture that it begins with is given, so it went wrong while it moved.' },
    { step: 'words', why: 'The words for the movement are made clearer, and the picture that it begins with stays.', keeps: true },
  ].filter(Boolean) : [
    from !== 'later' && sheet && !(one && sheet.thin) && { step: 'sheet', ...sheet },
    one,
    plan && { step: 'words', why: plan, ...keeps },
    from === 'later' ? { step: 'clip', why: 'It begins right and goes wrong while it moves.' }
      : moves && from !== 'start' ? { step: 'clip', why: 'The picture is right, and the movement is not.' }
        : { step: 'picture', why: from === 'start' ? 'It is wrong from the first moment on, so the picture is.' : 'This comes from the picture that the scene begins with.' },
    // One step earlier each time.
    { step: 'picture', why: 'The movement begins with the picture, so that one is next.' },
    { step: 'words', why: 'The words of the scene lead to this, so it is planned again.' },
    sheet && { step: 'sheet', ...sheet },
  ].filter(Boolean);
  const cause = likely.find((c) => !tried.includes(c.step)) ?? likely.find((c) => c.step === 'words');
  return tried.length ? { ...cause, why: `${NOT_ENOUGH[tried.at(-1)] ?? 'That'} did not help. ${cause.why}` } : cause;
}

// Which steps that means. A new or a changed picture has to move again.
export function stepsOf(cause, { mistakes = [] }) {
  const steps = new Set(mistakes.map((id) => MISTAKES[id].again).filter((s) => ['voice', 'cut'].includes(s)));
  if (['sheet', 'words', 'touch', 'picture', 'clip'].includes(cause.step)) steps.add('clip');
  if (['sheet', 'words', 'touch', 'picture'].includes(cause.step) && !cause.keeps) steps.add('picture');
  return steps;
}

// Whether the app has used up its tries on a scene and has to ask.
export const isStuck = (said) => said?.state === 'wrong' && (said.tried?.length ?? 0) >= TRIES;
// What somebody changes themselves counts as a new scene, so the tries begin again. what: 'picture', 'clip' or 'own', for an own picture.
export function byHand(project, sceneId, what) {
  const said = project.review?.[sceneId];
  if (said?.state === 'wrong') project.review[sceneId] = { ...said, tried: [], edited: what };
}

// ---------- What can be measured ----------
// Faults that nobody wants, whatever the scene is about. A clip with one of them is filmed again by itself, with another seed.
export const hardFaults = (problems, seconds) => problems.filter((p) => ['jump', 'flash', 'short'].includes(p.what) || (p.what === 'frozen' && p.to - p.from > seconds * 0.4));
