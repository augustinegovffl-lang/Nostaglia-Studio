// The page's list of videos that are being made or wait for their turn, and of those that were not finished when the app closed.
import { el } from './dom.js';

const count = (n) => (n === 1 ? '1 video was' : `${n} videos were`);

// act(change) sends { what, projectId }, open(id) shows a video, stop(id) ends its work, time(seconds) puts it in words, pilot() opens the
// Autopilot. What the Autopilot does is stopped there, and it always waits until everything that a person started is made.
export function queueList(box, { runs, left, openId, act, open, stop, time, pilot = () => {} }) {
  const names = left.map((job) => job.title).join(', ');
  const item = (run, i) => {
    const waiting = run.status === 'queued';
    const about = waiting ? 'Waits for its turn' : [run.step !== run.title && run.step, run.secondsLeft && `${time(run.secondsLeft)} left`].filter(Boolean).join(', ');
    return el('li', {}, [
      el('button', { type: 'button', class: run.projectId && run.projectId === openId ? 'link active' : 'link', textContent: run.title, onclick: () => (run.projectId ? open(run.projectId) : pilot()) }),
      ...(about ? [el('p', { class: 'hint', textContent: about })] : []),
      ...(waiting ? [] : [el('progress', { max: 1, 'aria-label': run.title, ...(run.total > 1 ? { value: run.done / run.total } : {}) })]),
      ...(run.auto ? [el('button', { type: 'button', class: 'quiet', textContent: 'By the Autopilot', onclick: pilot })] : []),
      ...(run.auto ? [] : [el('div', { class: 'row tight' }, [
        // The one that is being made and the next one can't move up.
        ...(waiting && i > 1 ? [el('button', { type: 'button', class: 'quiet', textContent: 'Make this next', onclick: () => act({ what: 'first', projectId: run.projectId }) })] : []),
        el('button', { type: 'button', class: 'quiet', textContent: waiting ? 'Take out' : 'Stop', disabled: run.step === 'Stopping', onclick: () => stop(run.projectId) }),
      ])]),
    ]);
  };
  box.hidden = !runs.length && !left.length;
  // The open video says how far it is itself, and that the app is looking at it. In a narrow window this list stands right above that, so it is left out there, see
  // styles.css.
  box.classList.toggle('only-open', !left.length && !!openId && runs.every((run) => (run.projectId ?? run.about) === openId));
  box.replaceChildren(
    ...(left.length ? [el('div', { class: 'banner', role: 'status' }, [
      el('p', { textContent: `${count(left.length)} not finished when the app was closed: ${names}` }),
      el('button', { type: 'button', class: 'primary', textContent: 'Carry on', onclick: () => act({ what: 'carry-on' }) }),
      el('button', { type: 'button', class: 'quiet', textContent: 'Not now', title: 'Everything that is already made stays saved', onclick: () => act({ what: 'forget' }) }),
    ])] : []),
    ...(runs.length ? [el('h2', { textContent: 'Being made' }), el('ol', {}, runs.map(item))] : []),
  );
}
