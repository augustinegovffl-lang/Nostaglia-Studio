// Where the film that somebody has a direction for stands right now, in one sentence, with the one button that goes on with it, see public/going-part.js. Whoever
// opens the app sees that on its first page, and never has to know which window comes next. It is read off what is there, like everything in directed.js, so it
// can't say anything else than the place that the button leads to.
import { anyway } from '../anyway.js';
import { asksOf } from '../approval/index.js';
import { stepsOf } from '../composite/steps.js';
import { describeMotionTest } from '../motion-test.js';
import { whatIsBetter } from '../../public/older.js';
import { listProjects } from '../storage.js';
import { answeredElsewhere, describeFilm, theFilm } from './directed.js';

const DAYS = 3; // how long a finished film stands there beside something newer, for whoever hasn't seen it yet. Until they begin that, it stays.
const called = (s) => `Scene ${s.n}, "${s.name}",`;
const BUSY = ['working', 'waiting'];

// opening: whether it has their yes. test: see describeMotionTest() in src/motion-test.js.   Everything before the first scene.
function beforeScenes({ opening, asks, test }) {
  if (!opening) {
    return asks.length ? { says: 'Your opening picture is there. Look at it beside your originals, and say whether it is right.', button: 'Look at it', to: 'film' }
      : { says: 'First comes its opening picture: what you see out of your car.', button: 'Go on with it', to: 'film' };
  }
  if (test.running) return { says: `The ${test.short ? 'short' : 'movement'} test is being made right now.`, button: 'Show me', to: 'test', busy: true };
  if (test.short && test.drawn?.film && test.opening?.taken) return { says: 'Your short test is ready. Look at it, and say whether your film is made like this.', button: 'Look at the short test', to: 'test' };
  return { says: 'You said yes to the opening picture. Next is the short test: the first 16 seconds, the way your film will play. It costs nothing.', button: 'Go to the short test', to: 'test' };
}
// film: see describeFilm() in directed.js. asks: what is shown beside their own pictures and waits for a yes. ready: whether the scenes can be made. finished: when
// the film was joined, or null. newest(): whether nobody has worked on anything else since.   Gives { says, button, to, scene, busy, watch, asksWords }. to: the 'film', the short 'test', 'pilot' for the window of the Autopilot, or 'better' to have the
// scenes that were made before the app drew something better made once more, see makeBetter() in directed.js. scene: the one
// that is opened in the film. busy: nobody has to do anything, it is only shown. watch: the finished film is to be seen.
export function whereItStands({ film, asks = [], ready, opening, test, finished = null, newest = () => false }) {
  if (!ready) return beforeScenes({ opening, asks, test });
  const { scenes, next, comes, voice, films, whole, joins } = film;
  const at = (state) => scenes.find((s) => s.job?.state === state);
  // The app draws something better now than when it made these scenes. That comes first as long as there is no newer one, so that nobody says yes to what gets better with one press.
  const made = scenes.filter((s) => s.file);
  if (made.length && made.every((s) => s.older) && !asks.length && !whole && !scenes.some((s) => BUSY.includes(s.job?.state))) return { ...whatIsBetter(scenes), to: 'better', asksWords: film.asksWords };
  const back = scenes.find((s) => s.state === 'wrong' || (s.sent !== null && s.state === 'look'));
  if (back) return { says: `${called(back)} waits for what you want to change${back.sent ? `: "${back.sent}"` : ''}.`, button: 'Open that scene', to: 'film', scene: back.scene };
  if (asks.length) return { says: 'Before it goes on, it needs your yes to a picture. It stands beside your originals.', button: 'Look at it', to: 'film' };
  const chosen = films?.scenes.find((s) => s.state === 'asking');
  if (at('asking')) return { says: `${called(at('asking'))} is made. Say whether it is right.`, button: 'Look at it', to: 'pilot' };
  if (voice?.job?.state === 'asking') return { says: 'Your words have a voice now. Listen to them, and say whether they sound right.', button: 'Listen to them', to: 'pilot' };
  if (chosen) return { says: 'A scene was filmed by the video AI. Choose which of the two versions you want.', button: 'Look at both', to: 'pilot' };
  const now = at('working') ?? at('waiting');
  // Something that is in line may have to wait, for room on this Mac or after an error, and then nobody is to think that it is being made.
  const atWork = (says, why, waits = says) => ({ says: why ? `${waits} waits. ${why}` : says, button: 'Show me', to: 'pilot', busy: true });
  if (now) return atWork(`${called(now)} is being made. You see it as soon as it is there.`, now.job.why, called(now).slice(0, -1));
  if (BUSY.includes(voice?.job?.state)) return atWork('Your words get their voice now.', voice.job.why, 'The voice for your words');
  if (films?.busy) return { says: 'The video AI films it now.', button: 'Show me', to: 'pilot', busy: true };
  if (BUSY.includes(joins?.state)) return atWork('Every scene has your yes, and they are joined to one film now.', joins.why, 'Every scene has your yes. Joining them');
  if (at('failed')) return { says: `${called(at('failed'))} could not be made.`, button: 'See why', to: 'pilot' };
  if (joins) return { says: 'Every scene has your yes. Joining them to one film has stopped.', button: 'Look at it', to: 'pilot' };
  if (whole) return finished && (Date.now() - Date.parse(finished) < DAYS * 86400000 || newest()) ? { says: 'Your film is finished.', button: 'Watch it', to: 'film', watch: true } : null;
  if (comes) return { says: `You said yes to scene ${comes.n - 1}. The next one is "${comes.name}".`, button: 'Go on with it', to: 'film' };
  if (next?.does === 'look') return { says: `${called(scenes[next.n - 1])} is made. Look at it beside your originals, and say whether it is right.`, button: 'Go on with it', to: 'film', scene: next.scene };
  if (next?.does === 'make') {
    const s = scenes[next.n - 1];
    const why = s.longer ? 'needs a little more time for your words, so it is made once more' : 'was changed, so it is made again';
    return { says: s.state === 'changed' ? `${called(s)} ${why}.` : `Next is scene ${s.n}, "${s.name}".`, button: 'Go on with it', to: 'film', scene: next.scene };
  }
  const THEN = { voice: 'Now your words need a voice.', film: 'Now you can see what the video AI makes of them.', join: 'Now they are joined to one film.' };
  return next ? { says: `Every scene has your yes. ${THEN[next.does]}`, button: 'Go on', to: 'pilot' } : { says: 'It waits for you.', button: 'Open it', to: 'film' };
}

// { project, title, picture, says, button, to, scene, busy, watch } for the first page, or null when there is nothing to go on with. picture: its opening
// picture, as soon as it was shown.
export function goingOn() {
  answeredElsewhere();
  const project = theFilm();
  if (!project) return null;
  const picture = project.approval?.looks?.[project.scenes[0]?.id]?.pictures?.[0]?.file;
  const film = { project: project.id, title: project.title, picture: picture ? `/files/${project.id}/media/${picture}` : null };
  return anyway('Where the film stands', () => {
    const { opening, ready } = stepsOf(project) ?? {};
    if (ready === undefined) return null;
    const joined = (project.exports ?? []).find((x) => x.film && !x.preview);
    const step = whereItStands({ film: ready ? describeFilm(project) : null, asks: asksOf(project), ready, opening, test: ready ? null : describeMotionTest(), finished: joined?.createdAt, newest: () => listProjects().find((p) => !p.from)?.id === project.id });
    return step && { ...film, ...step };
  }, { ...film, says: 'Everything that you have made is there. Open it to go on.', button: 'Open your film', to: 'film' });
}
