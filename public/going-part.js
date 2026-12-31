// The strip at the top of the first page: the film that somebody works on, with its opening picture, one sentence about where it stands, and the one button that goes
// on with it, see src/autopilot/going-on.js. As long as it is there, it has the only bright button of that page, until somebody writes an idea for a new video below it.
import { el } from './dom.js';
import { button } from './pilot-parts.js';

const SOON = 6000; // it is asked for again that often, as long as the first page is shown

// box: where it is shown. api(url). shown(): whether the first page is there. open: { film(project, scene, { watch }), test(), pilot(), better(film) }. there(yes): told whenever the strip
// comes, changes or goes.   Gives look(): asks what is new right now.
export function goingPart(box, { api, shown, open, there }) {
  let [now, at, asking] = ['null', 0, false];
  function draw(film) {
    if (!film) { box.replaceChildren(); there(false); return; }
    const { project, title, picture, says, scene, to, busy, watch } = film;
    box.replaceChildren(...[
      picture ? el('img', { src: picture, alt: '' }) : null,
      // Where the next step leads somewhere else, there is a quiet way into the film too. Somebody may want to write their lines first.
      el('div', {}, [el('h2', { textContent: `Your film: "${title}"` }), el('p', { textContent: says, role: 'status' }), ...(to === 'film' ? [] : [button('Open the film', () => open.film(project), { class: 'text' })])]),
      button(film.button, () => (to === 'film' ? open.film(project, scene, { watch }) : open[to](film)), { class: busy ? 'big' : 'big next' }),
    ].filter(Boolean));
    there(true);
  }
  return async function look({ again = true } = {}) {
    if (asking || !shown() || (!again && Date.now() - at < SOON)) return;
    asking = true;
    try {
      const film = await api('/api/autopilot/next');
      at = Date.now();
      // Only drawn again when something in it changed, so the button never goes away under somebody's finger.
      if (JSON.stringify(film) !== now) { now = JSON.stringify(film); draw(film); }
    } finally {
      asking = false;
    }
  };
}
