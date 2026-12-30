// The film that somebody has a direction for, on the page of the Autopilot: how far every scene of it is, with the next step as the only bright button, and
// the question whether a finished scene is right, beside their own pictures. What it shows comes from src/autopilot/directed.js.
import { el } from './dom.js';
import { button, hint, many } from './pilot-parts.js';
import { sideBySide } from './side-by-side.js';

const MARK = { found: '✗', fine: '✓', open: '○' };
const SAYS = { kept: 'You said yes', look: 'Made. It waits for your yes', wrong: 'You wrote what is wrong with it', changed: 'Changed since it was made', new: 'Not made yet' };
const NOW = { working: 'At work on it now', waiting: 'Waits for its turn', asking: 'Waits for you', failed: 'Did not work' };
// After "Every scene has your yes", as long as the film isn't joined yet.
const JOINS = { working: () => ', and they are joined to one film now.', waiting: ({ why }) => (why ? `. Joining them waits. ${why}` : ', and they are joined to one film as soon as it is their turn.'), paused: () => '. Joining them is paused.', failed: () => ', but joining them did not work. Why stands further down.' };
const DOES = { make: (n, again) => `Make scene ${n}${again ? ' again' : ''}`, look: (n) => `Look at scene ${n}`, join: () => 'Join all scenes' };

// What was measured in a scene, or is not the way it was decided. What is wrong comes first.
const ORDER = ['found', 'open', 'fine'];
export const sceneChecks = (rows) => [...rows].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map(({ state, text, at }) => ({ level: state === 'found' ? 'warn' : 'info', text: `${MARK[state]} ${text}${state === 'found' && at && !/\bseconds?\b/.test(text) ? ` At ${at} s.` : ''}` }));

// film: see describeFilm(), or null as long as there is none.   goesOn: whether the Autopilot takes the next scene by itself.   bright: whether nothing else
// on the page waits for somebody.   make(scene): has it made, or looked at.   put(project): puts its next scene together.   only(what): 'film' or 'all'.
export function filmCard({ make, put, open, only }) {
  const others = (now) => el('div', { class: 'row' }, [
    hint(now === 'film' ? 'Only this film is worked on. Everything else rests, also in the night.' : 'It also makes other videos by itself.'),
    button(now === 'film' ? 'Let it make other videos too' : 'Work only on this film', () => only(now === 'film' ? 'all' : 'film'), { class: 'text' }),
  ]);
  return (film, now, { goesOn, bright }) => {
    if (!film) {
      return now === 'film' ? [el('h3', { textContent: 'Your film' }), hint('The Autopilot works only on your Gaming Nostalgia film, and it isn\'t begun yet. Close this window and press "First-person meeting".'), button('Let it make other videos too', () => only('all'), { class: 'text' })] : null;
    }
    const { title, why, scenes, next, comes, whole, joins, ends } = film;
    const state = (s) => (s.sent !== null && s.state === 'look' ? `You wanted something else${s.sent ? `: "${s.sent}"` : ''}` : s.job?.state === 'waiting' && s.job.why ? `It waits. ${s.job.why}` : NOW[s.job?.state] ?? SAYS[s.state]);
    const found = (s) => (s.state === 'kept' ? 0 : s.rows.filter((r) => r.state === 'found').length);
    const kept = scenes.filter((s) => s.state === 'kept').length;
    const waits = scenes.find((s) => s.sent !== null && s.state === 'look');
    const stuck = !next && !comes && !whole && kept === scenes.length && !ends; // nobody knows what comes next, so they have to say it themselves
    const says = why ?? (whole ? `Every scene has your yes${joins ? JOINS[joins.state]?.(joins) ?? '.' : ', and the film is joined.'}` : waits ? `Change scene ${waits.n} the way you want it. Then you can have it made again here.`
      : next && goesOn ? 'It takes the next step by itself, and shows you every scene before it goes on.'
      : comes ? `Every scene so far has your yes. The next one is "${comes.name}". The app puts everything into it that happens there, and you see it before it is made.` : stuck ? 'Every scene so far has your yes. Put the next one together in the film.' : '');
    return [
      el('div', { class: 'between' }, [el('h3', { textContent: `Your film: "${title}"` }), button('Open it', () => open(film.project), { class: 'quiet' })]),
      el('ol', { class: 'film-scenes' }, scenes.map((s) => el('li', { class: s.state === 'kept' ? 'kept' : s === waits || s.state === 'wrong' ? 'wrong' : s.n === next?.n ? 'next' : '' }, [
        el('span', { class: 'story-n', textContent: s.state === 'kept' ? '✓' : s.n }), el('strong', { textContent: s.name }), hint([state(s), found(s) ? `${many(found(s), 'thing')} to look at` : ''].filter(Boolean).join('. ')),
      ]))),
      says ? el('p', { textContent: says }) : null,
      next && !goesOn ? el('div', { class: 'row' }, [button(DOES[next.does](next.n, scenes.find((s) => s.scene === next.scene)?.state === 'changed'), () => make(next.scene), { class: bright ? 'primary big' : '' })])
        : comes ? el('div', { class: 'row' }, [button(`Next scene: ${comes.name}`, () => put(film.project), { class: bright ? 'primary big' : '' })])
          : why || waits || stuck ? el('div', { class: 'row' }, [button('Open the film', () => open(film.project), { class: bright ? 'primary big' : '' })]) : null,
      others(now),
    ].filter(Boolean);
  };
}

// The question about one scene. asks: { n, name, url, given, rows, then, byAi, text }, see asksOf in src/autopilot/index.js. then: what comes after a yes,
// { n } for the next scene, { join } for the whole film, or null.   goesOn: whether that happens by itself.
export function askAboutScene(asks, { goesOn, answer }) {
  const { n, name, url, given, rows, then, byAi, text } = asks;
  const next = then && (then.join ? 'join all scenes' : `make scene ${then.n}`);
  const more = next && !goesOn;
  return sideBySide({
    question: `Is scene ${n} right? "${name}"`, says: [text, ...(next && goesOn ? [`After your yes it goes on by itself: ${next}.`] : [])],
    made: byAi ? 'generated' : 'composited', originals: given, result: { url, kind: 'clip' }, checks: sceneChecks(rows),
    names: { yes: more ? `Keep it, and ${next}` : 'Keep it', no: 'No', change: 'Something is wrong' }, wish: 'What should be different in this scene?',
    onAnswer: (what, note) => answer({ yes: what === 'yes', words: note, ...(what === 'yes' && more && { pick: 'next' }) }),
    more: more ? [button('Only keep it', () => answer({ yes: true }), { class: 'text' })] : [],
  });
}
