// The film that somebody has a direction for, on the page of the Autopilot: how far every scene of it is, with the next step as the only bright button, the
// question whether a finished scene is right, beside their own pictures, whose voice says their words and how that sounds, and which of its two versions they want
// of a scene, the app's own drawing or the film of the video AI. What it shows comes from src/autopilot/directed.js, lines.js and along.js.
import { el } from './dom.js';
import { button, hint, long, many, planTakes, playSign, together, upper } from './pilot-parts.js';
import { STAYS } from './older.js';
import { labelOf, sideBySide } from './side-by-side.js';
import { day } from './voices-page.js';

const AT_WORK = ['working', 'waiting', 'asking']; // a job that is being done, is in line, or waits for an answer
const MARK = { found: '✗', fine: '✓', open: '○' };
const SAYS = { kept: 'You said yes', look: 'Made. It waits for your yes', wrong: 'You wrote what is wrong with it', changed: 'Changed since it was made', new: 'Not made yet' };
const NOW = { working: 'At work on it now', waiting: 'Waits for its turn', asking: 'Waits for you', failed: 'Did not work' };
// What the video AI does with a scene that has their yes, or what they chose afterwards.
const FILMED = { working: 'The video AI films it now', waiting: 'The video AI films it soon', asking: 'Filmed. Choose which version you want', paused: 'Its film is paused', failed: 'Filming it did not work', film: 'You took the film of the video AI', drawn: 'You took the app\'s own drawing', astray: 'The video AI didn\'t follow it, so it stays as the app draws it' };
const DOES = { make: ({ n }, again) => `Make scene ${n}${again ? ' again' : ''}`, look: ({ n }) => `Look at scene ${n}`, film: ({ n, many: all }) => (all > 1 ? `Let the video AI film all ${all}` : `Let the video AI film scene ${n}`), join: () => 'Join all scenes', voice: ({ by, open }) => `Let ${by} say ${open.length === 1 ? 'it' : 'them'}` };
const takes = (minutes) => (minutes ? `That takes ${long(minutes * 60)} on this Mac. You can go on working meanwhile.` : 'How long it takes is known after the first one on this Mac.');
// After "Every scene has your yes", as long as the film isn't joined yet.
const JOINS = { working: () => ', and they are joined to one film now.', waiting: ({ why }) => (why ? `. Joining them waits. ${why}` : ', and they are joined to one film as soon as it is their turn.'), paused: () => '. Joining them is paused.', failed: () => ', but joining them did not work. Why stands above.' };

// Who says their words, and what it takes, before anybody presses anything. voice: see linesOf() in src/autopilot/lines.js.
const inWords = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : `${list[0]}`);
// Whether ElevenLabs has refused this voice, and the reason names the window with all of them, see WRONG in src/elevenlabs.js.
const needsAnother = ({ job }) => job?.state === 'failed' && /under Voices/.test(job.error);
const count = (n) => Math.max(0, Math.round(n)).toLocaleString('en-US');
const tooFew = ({ need, left, until }) => `That can take up to ${count(need)} credits, and ${left > 0 ? `only ${count(left)} ${left === 1 ? 'is' : 'are'}` : 'none are'} left.${until ? ` New ones come on ${day(until)}.` : ''}`;
function whoSays({ lines, open, by, plan, credits, left, few, why, offline, other, job }) {
  if (job?.state === 'asking') return ['Your words have a voice now. Listen to it above.'];
  if (job?.state === 'working') return [`${by} says your words now.`];
  if (job?.state === 'waiting') return [`${by} says your words as soon as it is their turn. ${job.why ?? ''}`.trim()];
  const all = open.length === lines.length;
  const what = all ? `Every scene has your yes. Now your ${open.length === 1 ? 'line needs' : `${open.length} lines need`} a voice.` : `Nobody has said your words in scene ${inWords(open)} yet.`;
  const them = open.length === 1 ? 'it' : 'them';
  if (why) return [what, offline ? `${by} is a voice of your ElevenLabs plan, and "Only on this Mac" is switched on. Switch it off at the top of the app, and come back here.` : `${by} from your ElevenLabs plan can say ${them}. The app has to be connected to your account once for that.`];
  if (other) return [what, `Sean was not found in your ElevenLabs account. ${by} would say ${them} instead. Listen to the voices first, and take the one you like best.`];
  return [what, few ? `${by} from your ElevenLabs plan can say ${them}. ${tooFew(few)}` : plan ? `${by} from your ElevenLabs plan says ${them}${all && open.length > 1 ? ' in one go, so that the feeling runs through' : ''}. ${planTakes({ left }, credits)}` : `${by} says ${them}. That is a free voice on this Mac, so it uses no credits.`];
}

// What the voice is told about how to say them, for whoever wants to read that before it speaks.
const toldHow = ({ lines, open, by }) => el('details', {}, [el('summary', { textContent: `How ${by} is asked to say ${open.length === 1 ? 'it' : 'them'}` }), el('ol', { class: 'said-lines' }, lines.filter((l) => open.includes(l.n)).map((l) => el('li', {}, [
  el('span', { class: 'story-n', textContent: l.n, title: `Scene ${l.n}` }), el('div', {}, [el('p', { textContent: `"${l.text}"` }), hint(l.how ? upper(l.how) : 'As the voice thinks best')]),
])))]);

// What was measured in a scene, or is not the way it was decided. What is wrong comes first.
const ORDER = ['found', 'open', 'fine'];
export const sceneChecks = (rows) => [...rows].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map(({ state, text, at }) => ({ level: state === 'found' ? 'warn' : 'info', text: `${MARK[state]} ${text}${state === 'found' && at && !/\bseconds?\b/.test(text) ? ` At ${at} s.` : ''}` }));

// film: see describeFilm(), or null as long as there is none.   goesOn: whether the Autopilot takes the next scene by itself.   bright: whether nothing else
// on the page waits for somebody.   told: the job of which the page says above already why it did not work, so that nobody reads that twice.
// make(scene): has it made, or looked at.   put(project): puts its next scene together.   only(what): 'film' or 'all'.
// film(scene): the video AI films it, or 'all' that are left.   join(): all scenes are joined as they are, or once more with new sounds.   speak(): the voice that stands there says their words.
// silent(yes): the film is made without them, or with them after all.   voices(what): opens the window with all voices, or with 'connect' only what connects their account.
// again(): has the scenes made once more in which the app draws something better by now, see older.js.
export function filmCard({ make, put, open, only, film: shoot, join, speak, silent, voices, again }) {
  const others = (now) => el('div', { class: 'row' }, [
    hint(now === 'film' ? 'Only this film is worked on. Everything else rests, also in the night.' : 'It also makes other videos by itself.'),
    button(now === 'film' ? 'Let it make other videos too' : 'Work only on this film', () => only(now === 'film' ? 'all' : 'film'), { class: 'text' }),
  ]);
  return (film, now, { goesOn, bright, told = null }) => {
    if (!film) {
      return now === 'film' ? [el('h3', { textContent: 'Your film' }), hint('The Autopilot works only on your Gaming Nostalgia film, and it isn\'t begun yet. Close this window and press "First-person meeting".'), button('Let it make other videos too', () => only('all'), { class: 'text' })] : null;
    }
    const { title, why, scenes, better, next, comes, whole, joins, sounds, ends, voice, films } = film;
    const filmed = (s) => { const x = s.state === 'kept' && films?.scenes.find((y) => y.scene === s.scene); return x ? (x.why ? `Its film waits. ${x.why}` : FILMED[x.said ?? x.state]) : null; };
    const state = (s) => (s.job?.said ? SAYS.kept : s.sent !== null && s.state === 'look' ? `You wanted something else${s.sent ? `: "${s.sent}"` : ''}` : s.job?.state === 'waiting' && s.job.why ? `It waits. ${s.job.why}` : NOW[s.job?.state] ?? filmed(s) ?? (s.longer ? 'Your words need more time in it, so it is made again' : SAYS[s.state]));
    const found = (s) => (s.state === 'kept' ? 0 : s.rows.filter((r) => r.state === 'found').length);
    const kept = scenes.filter((s) => s.state === 'kept').length;
    const waits = scenes.find((s) => s.sent !== null && s.state === 'look');
    const stuck = !next && !comes && !whole && kept === scenes.length && !ends; // nobody knows what comes next, so they have to say it themselves
    const [shoots, speaks] = [next?.does === 'film', next?.does === 'voice']; // these are always theirs to begin
    const said = speaks || AT_WORK.includes(voice?.job?.state) ? whoSays(voice) : null;
    const says = why ?? (said ? said[0] : whole ? `Every scene has your yes${joins ? JOINS[joins.state]?.(joins) ?? '.' : `, and the film is joined${voice?.out ? ', without your words' : ''}.`}` : shoots ? (films.took.film ? `${many(next.many, 'scene')} can still be filmed by the video AI. Each one goes on from the film before it, and you choose for each of them.`
      : `Every scene has your yes. In the movement test you chose version ${films.letter}, so the video AI can film the place and your own hands, with your files on it exactly as they are. Try one scene first. Then you see both versions side by side, and take the one you like better.`)
      : waits ? `You wanted something else in scene ${waits.n}. Open it, and change it there. The app shows you what it can change by itself.`
      : films?.busy && kept === scenes.length ? 'The scenes are joined when you have chosen for every one that is filmed.'
      : next && goesOn ? 'It takes the next step by itself, and shows you every scene before it goes on.'
      : comes ? `Every scene so far has your yes. The next one is "${comes.name}". The app puts everything into it that happens there, and you see it before it is made.` : stuck ? 'Every scene so far has your yes. Put the next one together in the film.' : '');
    // What comes next stands on top, and the list under it: the more scenes there are, the longer that gets, and the button has to stay in sight.
    return [
      el('div', { class: 'between' }, [el('h3', { textContent: `Your film: "${title}"` }), button('Open it', () => open(film.project), { class: 'quiet' })]),
      says ? el('p', { textContent: says }) : null,
      ...(said && !why ? said.slice(1).map((textContent) => el('p', { textContent })) : []),
      speaks && voice.job?.state === 'failed' && voice.job.id !== told ? el('p', { class: 'warn', textContent: voice.job.error }) : null,
      speaks ? el('div', { class: 'row' }, [
        voice.why && voice.offline ? null : voice.why ? button('Connect ElevenLabs', () => voices('connect'), { class: bright ? 'primary big' : '' }) : voice.other || needsAnother(voice) ? button('Listen to the voices', () => voices(), { class: bright && voice.other ? 'primary big' : '' }) : null,
        voice.why ? null : button(DOES.voice(voice), () => speak(), { class: bright && !voice.other && !voice.few ? 'primary big' : voice.other ? 'quiet' : '' }), button('Leave the words out', () => silent(true), { class: 'quiet' }),
      ].filter(Boolean)) : shoots ? el('div', { class: 'row' }, [button(DOES.film(next), () => shoot(next.many > 1 ? 'all' : next.scene), { class: bright ? 'primary big' : '' }), button('Join them as they are', () => join(), { class: 'quiet' })])
        : next && !goesOn ? el('div', { class: 'row' }, [button(DOES[next.does](next, scenes.find((s) => s.scene === next.scene)?.state === 'changed'), () => make(next.scene), { class: bright ? 'primary big' : '' })])
        : comes ? el('div', { class: 'row' }, [button(`Next scene: ${comes.name}`, () => put(film.project), { class: bright ? 'primary big' : '' })])
          : why || waits || stuck ? el('div', { class: 'row' }, [button(waits && !why ? `Open scene ${waits.n}` : 'Open the film', () => open(film.project, why ? null : waits?.scene), { class: bright ? 'primary big' : '' })])
            : whole && !joins ? el('div', { class: 'row' }, [button('Watch your film', () => open(film.project, null, { watch: true }), { class: bright ? 'primary big' : '' }), voice?.out ? button('Put my words into it', () => silent(false), { class: 'quiet' }) : null].filter(Boolean)) : null,
      shoots ? hint(takes(next.minutes)) : null,
      // The question about a scene says it already, with the bright button. And whoever has pressed it sees above how far that is.
      better && !scenes.some((s) => s.older && AT_WORK.includes(s.job?.state)) ? canBeBetter(better, { again }) : null,
      sounds && !why && !better ? el('div', { class: 'can-be-better' }, [
        el('p', { textContent: `The app has ${many(sounds.many, 'new sound')} for this film by now: ${inWords(sounds.kinds)}.` }),
        el('div', { class: 'row' }, [button(`Put ${sounds.many === 1 ? 'it' : 'them'} into the film`, () => join(), { class: 'big' }), hint('Your scenes stay exactly as they are. They are joined once more, and the film that you have now stays too.')]),
      ]) : null,
      speaks ? hint('Afterwards you hear every line, and can have it said again in another way. Rather your own voice? Record it in each scene, under "What you say".') : null,
      speaks && !voice.why && voice.lines.some((l) => l.how && voice.open.includes(l.n)) ? toldHow(voice) : null,
      next?.does === 'join' && !voice ? hint('Nobody says anything in it yet. If you want to, write your words into the scenes first, under "What you say".') : null,
      el('ol', { class: 'film-scenes' }, scenes.map((s) => el('li', { class: s.state === 'kept' || s.job?.said ? 'kept' : s === waits || s.state === 'wrong' ? 'wrong' : s.n === next?.n ? 'next' : '' }, [
        el('span', { class: 'story-n', textContent: s.state === 'kept' || s.job?.said ? '✓' : s.n }), el('strong', { textContent: s.name }), hint([state(s), found(s) ? `${many(found(s), 'thing')} to look at` : ''].filter(Boolean).join('. ')),
      ]))),
      // Whoever wants to know early what the video AI makes of a scene, or wants it after all.
      !why && !shoots && !said && !films?.busy && films?.open.length ? button(DOES.film({ n: films.open[0] }), () => shoot(scenes[films.open[0] - 1].scene), { class: 'text' }) : null,
      !why && !said && films?.why && ends && kept === scenes.length ? hint(films.why) : null,
      others(now),
    ].filter(Boolean);
  };
}

// What the app draws better now than when it made some of their scenes, and the button that has all of them made once more. better: { says, button }, see older.js.
export const canBeBetter = (better, { again, bright }) => el('div', { class: 'can-be-better' }, [
  el('p', { textContent: better.says }), el('div', { class: 'row' }, [button(better.button, () => again(), { class: bright ? 'primary big' : 'big' }), hint(STAYS)]),
]);

// The question about one scene. asks: { n, name, url, given, rows, then, byAi, compares, text }, see asksOf in src/autopilot/index.js. then: what comes after a
// yes, { n } for the next scene, with look when it is made already and only waits for a yes, { n, name } for one that has to be put together first, { join } for the
// whole film, or null.   goesOn: whether that happens by itself. Putting a scene together never does.   compare(): opens the AI Lab with this scene.   upTo: { url,
// seconds } the film from its beginning to the end of this scene, because a scene alone doesn't say how it follows the one before it.
// changes(): what the app can change in it by itself, one press each, see otherwise.js.
// better: what the app draws better now than when it made this scene, see older.js. That comes before the yes. again(): has every such scene made once more.
// before: the scene as it was before they wanted something else in it. They can look at that one too, and take it back.
export function askAboutScene(asks, { goesOn, answer, compare, changes, again }) {
  const { n, name, url, upTo, given, rows, then, byAi, compares, text, better, before } = asks;
  const next = then && (then.join ? 'join all scenes' : then.name ? `make the next one: ${then.name}` : `${then.look ? 'look at' : 'make'} scene ${then.n}`);
  const more = next && (!goesOn || !!then.name);
  const quiet = [
    more ? button('Only keep it', () => answer({ yes: true }), { class: 'text' }) : null,
    compares ? button('Not sure? Compare other versions of it', () => compare(), { class: 'text', title: 'In the AI Lab: you walk slower or faster, you look for a longer or a shorter moment, and more. Your film stays as it is until you take one of them.' }) : null,
  ].filter(Boolean);
  const says = [text, ...(next && !more ? [`After your yes it goes on by itself: ${next}.`] : [])];
  const box = sideBySide({
    question: `Is scene ${n} right? "${name}"`, says,
    made: byAi ? 'generated' : 'composited', originals: given, result: { url, kind: 'clip' }, checks: sceneChecks(rows),
    names: { yes: more ? `Keep it, and ${next}` : 'Keep it', no: before ? 'The one before was better' : 'No', change: 'Something is wrong' }, wish: 'What should be different in this scene?',
    example: 'Something else? Write it down, for example: I turn my head too early', ready: changes, first: better ? canBeBetter(better, { again, bright: true }) : null,
    onAnswer: (what, note) => answer(what === 'no' && before ? { yes: true, pick: 'before' } : { yes: what === 'yes', words: note, ...(what === 'yes' && more && { pick: 'next' }) }),
    more: quiet.length ? [el('div', { class: 'also' }, quiet)] : [],
  });
  const film = box.querySelector('.side-result > video');
  playSign(film);
  if (upTo || before) {
    const all = [[before ? 'The new one' : 'Only this scene', url], before && ['The one before', before], upTo && [`Your film up to here, ${Math.round(upTo.seconds)} seconds`, upTo.url]].filter(Boolean);
    const ways = all.map(([what, from], i) => button(what, () => {
      for (const w of ways) w.setAttribute('aria-pressed', String(w === ways[i]));
      film.src = from;
      film.play().catch(() => {});
    }, { class: 'chip', 'aria-pressed': String(from === url) }));
    box.querySelectorAll('.side-left > p')[says.length - 1].after(el('div', { class: 'row tight film-ways' }, ways));
  }
  return box;
}

// How their words sound. asks: { lines, open, by, plan, then, text }, see linesOf() in src/autopilot/lines.js. then: what comes after a yes, { n } for a scene that is
// made again, { join } for the whole film, or null when they have to say something else before.   goesOn: whether that happens by itself.   open(scene): shows a
// scene, so that they can write other words.   first: the scene whose line they want to hear in another way, or null. Then they can say how right away.   fresh: the scene
// whose line was just said once more, or null.   take(scene, file): the line of that scene is the one in this file from now on, when it was said several times.
let pressed = null; // { url, sound }: a take that somebody has just pressed goes on playing while all of this is drawn anew because of that
export function askAboutLines(asks, { goesOn, answer, open: show, first = null, fresh = null, take }) {
  const { lines, open, by, plan, then, text } = asks;
  const next = then && (then.join ? 'join all scenes' : `make scene ${then.n} again`);
  const takesAbout = (n) => (plan ? ` (about ${n} credits)` : '');
  // What the takes are for is told once, under the line that they are at.
  const several = lines.filter((l) => l.takes?.length);
  const tells = several.find((l) => l.scene === fresh) ?? several.find((l) => l.url === pressed?.url) ?? several[0];
  const list = el('ol', { class: 'said-lines' }, lines.map((l) => {
    const how = el('input', { type: 'text', maxLength: 80, value: l.how, placeholder: 'For example: quieter, close to tears', 'aria-label': `How the line of scene ${l.n} should sound` });
    // What the voice is told about how to say it takes credits as well.
    const takes = () => { const wish = how.value.trim().length; return `Say it again${takesAbout(Math.ceil((l.again + (wish && wish + 3)) / 10) * 10)}`; };
    const again = button(takes(), () => answer({ yes: false, words: how.value, scenes: [l.scene] }), { class: l.scene === first ? 'primary' : '' });
    how.oninput = () => { again.textContent = takes(); };
    const more = el('div', { class: 'row', hidden: l.scene !== first }, [how, again, button('Write other words', () => show(l.scene), { class: 'text' })]);
    const toField = () => { change.setAttribute('aria-expanded', String(!more.hidden)); if (!more.hidden) { how.focus({ preventScroll: true }); more.scrollIntoView({ block: 'nearest' }); } };
    const change = button('Change it', () => { more.hidden = !more.hidden; toField(); }, { class: 'text' });
    if (l.scene === first) requestAnimationFrame(toField); // as soon as it is on the page
    const [isOpen, number] = [open.includes(l.n), el('span', { class: 'story-n', textContent: l.n, title: `Scene ${l.n}` })];
    if (isOpen || !l.url) return el('li', {}, [number, el('p', { textContent: `"${l.text}"` }), hint('New words. Nobody has said them yet.')]);
    const sound = pressed?.url === l.url ? pressed.sound : el('audio', { src: l.url, controls: true, preload: 'metadata' });
    const which = l.takes?.length ? el('div', { class: 'row tight', role: 'group', 'aria-label': `How often the line of scene ${l.n} was said` }, l.takes.map((t, i) => button(`Take ${i + 1}`, () => {
      for (const other of list.querySelectorAll('audio')) other.pause(); // never two at once, and one that plays would go on without its place on the page
      pressed = { url: t.url, sound };
      if (!t.now) sound.src = t.url;
      sound.currentTime = 0;
      sound.play().catch(() => {});
      if (!t.now) take(l.scene, t.file);
    }, { class: 'chip', 'aria-pressed': String(t.now), title: t.how || 'As the voice thinks best' }))) : null;
    const item = el('li', {}, [number, el('p', { textContent: `"${l.text}"` }), l.own ? hint('Your own recording') : change, sound, which,
      l === tells ? el('p', { class: 'hint about-takes', textContent: 'Every take stays. Press one, and you hear it and have it in your film. That takes no credits.' }) : null, ...(l.own ? [] : [more])].filter(Boolean));
    if (l.scene === fresh) requestAnimationFrame(() => item.scrollIntoView({ block: 'nearest' }));
    return item;
  }));
  const right = lines.length === 1 ? 'It sounds right' : 'They sound right';
  const bright = lines.some((l) => l.scene === first) ? 'big' : 'primary big';
  return el('div', {}, [
    el('div', { class: 'between' }, [el('h3', { textContent: lines.length === 1 ? 'Does your line sound right?' : 'Do your lines sound right?' }), lines.length > 1 && !open.length ? button('Play them all', () => inARow(list)) : null].filter(Boolean)),
    el('p', { textContent: text }), list,
    el('div', { class: 'row' }, open.length ? [button(`Let ${by} say the new words${takesAbout(asks.credits)}`, () => answer({ yes: false, scenes: [] }), { class: 'primary big' })] : [
      button(next && !goesOn ? `${right}, ${next}` : right, () => answer({ yes: true, ...(next && { pick: 'next' }) }), { class: bright }),
      next && !goesOn ? button(lines.length === 1 ? 'Only keep it' : 'Only keep them', () => answer({ yes: true }), { class: 'text' }) : null,
    ].filter(Boolean)),
    next && goesOn && !open.length ? hint(`After your yes it goes on by itself: ${next}.`) : null,
  ].filter(Boolean));
}
// One line after the other, until somebody presses pause.
async function inARow(box) {
  for (const a of box.querySelectorAll('audio')) {
    a.currentTime = 0;
    await a.play();
    await new Promise((over) => { a.onended = over; a.onpause = over; });
    if (!a.ended) return;
  }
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
