// The film that somebody has a direction for, on the page of the Autopilot: how far every scene of it is, with the next step as the only bright button, the
// question whether a finished scene is right, beside their own pictures, and the one which of its two versions they want, the app's own drawing or the film of
// the video AI. What it shows comes from src/autopilot/directed.js and along.js.
import { el } from './dom.js';
import { button, hint, long, many, together, upper } from './pilot-parts.js';
import { labelOf, sideBySide } from './side-by-side.js';

const MARK = { found: '✗', fine: '✓', open: '○' };
const SAYS = { kept: 'You said yes', look: 'Made. It waits for your yes', wrong: 'You wrote what is wrong with it', changed: 'Changed since it was made', new: 'Not made yet' };
const NOW = { working: 'At work on it now', waiting: 'Waits for its turn', asking: 'Waits for you', failed: 'Did not work' };
// What the video AI does with a scene that has their yes, or what they chose afterwards.
const FILMED = { working: 'The video AI films it now', waiting: 'The video AI films it soon', asking: 'Filmed. Choose which version you want', paused: 'Its film is paused', failed: 'Filming it did not work', film: 'You took the film of the video AI', drawn: 'You took the app\'s own drawing', astray: 'The video AI didn\'t follow it, so it stays as the app draws it' };
const DOES = { make: ({ n }, again) => `Make scene ${n}${again ? ' again' : ''}`, look: ({ n }) => `Look at scene ${n}`, film: ({ n, many: all }) => (all > 1 ? `Let the video AI film all ${all}` : `Let the video AI film scene ${n}`), join: () => 'Join all scenes' };
const takes = (minutes) => (minutes ? `That takes ${long(minutes * 60)} on this Mac. You can go on working meanwhile.` : 'How long it takes is known after the first one on this Mac.');
// After "Every scene has your yes", as long as the film isn't joined yet.
const JOINS = { working: () => ', and they are joined to one film now.', waiting: ({ why }) => (why ? `. Joining them waits. ${why}` : ', and they are joined to one film as soon as it is their turn.'), paused: () => '. Joining them is paused.', failed: () => ', but joining them did not work. Why stands further down.' };

// What was measured in a scene, or is not the way it was decided. What is wrong comes first.
const ORDER = ['found', 'open', 'fine'];
export const sceneChecks = (rows) => [...rows].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map(({ state, text, at }) => ({ level: state === 'found' ? 'warn' : 'info', text: `${MARK[state]} ${text}${state === 'found' && at && !/\bseconds?\b/.test(text) ? ` At ${at} s.` : ''}` }));

// film: see describeFilm(), or null as long as there is none.   goesOn: whether the Autopilot takes the next scene by itself.   bright: whether nothing else
// on the page waits for somebody.   make(scene): has it made, or looked at.   put(project): puts its next scene together.   only(what): 'film' or 'all'.
// film(scene): the video AI films it, or 'all' that are left.   join(): all scenes are joined as they are.
export function filmCard({ make, put, open, only, film: shoot, join }) {
  const others = (now) => el('div', { class: 'row' }, [
    hint(now === 'film' ? 'Only this film is worked on. Everything else rests, also in the night.' : 'It also makes other videos by itself.'),
    button(now === 'film' ? 'Let it make other videos too' : 'Work only on this film', () => only(now === 'film' ? 'all' : 'film'), { class: 'text' }),
  ]);
  return (film, now, { goesOn, bright }) => {
    if (!film) {
      return now === 'film' ? [el('h3', { textContent: 'Your film' }), hint('The Autopilot works only on your Gaming Nostalgia film, and it isn\'t begun yet. Close this window and press "First-person meeting".'), button('Let it make other videos too', () => only('all'), { class: 'text' })] : null;
    }
    const { title, why, scenes, next, comes, whole, joins, ends, films } = film;
    const filmed = (s) => { const x = s.state === 'kept' && films?.scenes.find((y) => y.scene === s.scene); return x ? (x.why ? `Its film waits. ${x.why}` : FILMED[x.state]) : null; };
    const state = (s) => (s.sent !== null && s.state === 'look' ? `You wanted something else${s.sent ? `: "${s.sent}"` : ''}` : s.job?.state === 'waiting' && s.job.why ? `It waits. ${s.job.why}` : NOW[s.job?.state] ?? filmed(s) ?? SAYS[s.state]);
    const found = (s) => (s.state === 'kept' ? 0 : s.rows.filter((r) => r.state === 'found').length);
    const kept = scenes.filter((s) => s.state === 'kept').length;
    const waits = scenes.find((s) => s.sent !== null && s.state === 'look');
    const stuck = !next && !comes && !whole && kept === scenes.length && !ends; // nobody knows what comes next, so they have to say it themselves
    const shoots = next?.does === 'film'; // that is always theirs to say
    const says = why ?? (whole ? `Every scene has your yes${joins ? JOINS[joins.state]?.(joins) ?? '.' : ', and the film is joined.'}` : shoots ? (films.took.film ? `${many(next.many, 'scene')} can still be filmed by the video AI. Each one goes on from the film before it, and you choose for each of them.`
      : `Every scene has your yes. In the movement test you chose version ${films.letter}, so the video AI can film the place and your own hands, with your files on it exactly as they are. Try one scene first. Then you see both versions side by side, and take the one you like better.`)
      : waits ? `Change scene ${waits.n} the way you want it. Then you can have it made again here.`
      : films?.busy && kept === scenes.length ? 'The scenes are joined when you have chosen for every one that is filmed.'
      : next && goesOn ? 'It takes the next step by itself, and shows you every scene before it goes on.'
      : comes ? `Every scene so far has your yes. The next one is "${comes.name}". The app puts everything into it that happens there, and you see it before it is made.` : stuck ? 'Every scene so far has your yes. Put the next one together in the film.' : '');
    return [
      el('div', { class: 'between' }, [el('h3', { textContent: `Your film: "${title}"` }), button('Open it', () => open(film.project), { class: 'quiet' })]),
      el('ol', { class: 'film-scenes' }, scenes.map((s) => el('li', { class: s.state === 'kept' ? 'kept' : s === waits || s.state === 'wrong' ? 'wrong' : s.n === next?.n ? 'next' : '' }, [
        el('span', { class: 'story-n', textContent: s.state === 'kept' ? '✓' : s.n }), el('strong', { textContent: s.name }), hint([state(s), found(s) ? `${many(found(s), 'thing')} to look at` : ''].filter(Boolean).join('. ')),
      ]))),
      says ? el('p', { textContent: says }) : null,
      shoots ? el('div', { class: 'row' }, [button(DOES.film(next), () => shoot(next.many > 1 ? 'all' : next.scene), { class: bright ? 'primary big' : '' }), button('Join them as they are', () => join(), { class: 'quiet' })])
        : next && !goesOn ? el('div', { class: 'row' }, [button(DOES[next.does](next, scenes.find((s) => s.scene === next.scene)?.state === 'changed'), () => make(next.scene), { class: bright ? 'primary big' : '' })])
        : comes ? el('div', { class: 'row' }, [button(`Next scene: ${comes.name}`, () => put(film.project), { class: bright ? 'primary big' : '' })])
          : why || waits || stuck ? el('div', { class: 'row' }, [button('Open the film', () => open(film.project), { class: bright ? 'primary big' : '' })]) : null,
      shoots ? hint(takes(next.minutes)) : null,
      // Whoever wants to know early what the video AI makes of a scene, or wants it after all.
      !why && !shoots && !films?.busy && films?.open.length ? button(DOES.film({ n: films.open[0] }), () => shoot(scenes[films.open[0] - 1].scene), { class: 'text' }) : null,
      !why && films?.why && ends && kept === scenes.length ? hint(films.why) : null,
      others(now),
    ].filter(Boolean);
  };
}

// The question about one scene. asks: { n, name, url, given, rows, then, byAi, compares, text }, see asksOf in src/autopilot/index.js. then: what comes after a
// yes, { n } for the next scene, { join } for the whole film, or null.   goesOn: whether that happens by itself.   compare(): opens the AI Lab with this scene.
export function askAboutScene(asks, { goesOn, answer, compare }) {
  const { n, name, url, given, rows, then, byAi, compares, text } = asks;
  const next = then && (then.join ? 'join all scenes' : `make scene ${then.n}`);
  const more = next && !goesOn;
  const quiet = [
    more ? button('Only keep it', () => answer({ yes: true }), { class: 'text' }) : null,
    compares ? button('Not sure? Compare other versions of it', () => compare(), { class: 'text', title: 'In the AI Lab: you walk slower or faster, you look for a longer or a shorter moment, and more. Your film stays as it is until you take one of them.' }) : null,
  ].filter(Boolean);
  return sideBySide({
    question: `Is scene ${n} right? "${name}"`, says: [text, ...(next && goesOn ? [`After your yes it goes on by itself: ${next}.`] : [])],
    made: byAi ? 'generated' : 'composited', originals: given, result: { url, kind: 'clip' }, checks: sceneChecks(rows),
    names: { yes: more ? `Keep it, and ${next}` : 'Keep it', no: 'No', change: 'Something is wrong' }, wish: 'What should be different in this scene?',
    onAnswer: (what, note) => answer({ yes: what === 'yes', words: note, ...(what === 'yes' && more && { pick: 'next' }) }),
    more: quiet.length ? [el('div', { class: 'also' }, quiet)] : [],
  });
}

// Which of its two versions somebody wants for a scene. asks: { n, name, text, film, drawn, given, rows, again, minutes }, see asksOf in src/autopilot/index.js.
// They show the same, so none of the two buttons is brighter than the other.
export function askWhichOne(asks, { answer }) {
  const { n, name, text, film, drawn, given, rows, again, minutes } = asks;
  const one = (title, url, made, pick, says, more) => el('article', {}, [
    el('video', { src: url, controls: true, playsInline: true, preload: 'auto', ...more }), el('div', {}, [el('h4', { textContent: title }), made, hint(says), button('Take this one', () => answer({ yes: true, pick }), { class: 'big' })]),
  ]);
  const both = el('div', { class: 'which-one' }, [
    one('Drawn by the app', drawn, labelOf('composited'), 'drawn', 'The grass and your hands are drawn. Everything is exactly where you put it.', { muted: true }), // both sound the same
    one('Filmed by the video AI', film, el('span', { class: 'made-by generated', textContent: 'The place is generated', title: 'The video AI has filmed the place and your own body. Your files were put onto that by the app, and nothing in them is painted again.' }), 'film', 'The grass and your hands are filmed. Your files are laid over it, and the AI has never seen them.'),
  ]);
  return el('div', {}, [
    el('div', { class: 'between' }, [el('h3', { textContent: `Which version of scene ${n} do you want? "${name}"` }), button('Play both together', () => together(both))]), el('p', { textContent: text }), both,
    ...(again ? [el('div', { class: 'row' }, [button('Film it once more', () => answer({ yes: false }), { title: 'You see the new film here, and choose then.' }), hint(`${minutes ? `${upper(long(minutes * 60))} for another film. ` : ''}The one of the app stays in any case.`)])] : []),
    ...sceneChecks(rows).map((c) => el('p', { class: c.level === 'warn' ? 'warn' : 'hint', textContent: c.text })),
    hint('What the app can\'t tell: whether hands and grass look right. A video AI smears them easily when the head turns fast, so watch for that.'),
    ...(given.length ? [el('div', { class: 'side-originals' }, given.map((g, i) => el('figure', {}, [el('p', { class: 'side-title', textContent: i ? '' : given.length > 1 ? 'Your originals' : 'Your original' }), el('img', { src: g.url, alt: g.name, loading: 'lazy' }), el('figcaption', {}, [el('strong', { textContent: g.name })])])))] : []),
  ]);
}
