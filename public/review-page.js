// Checking a video scene by scene: look at it, keep it or say what is wrong, have only that scene made again, compare the two, and bring
// an earlier video back. There is always one next thing to do. What is behind it is in src/review.js.
import { el } from './dom.js';
import { drawPad } from './draw-pad.js';
import { notesOf, writtenDown, wrongHere } from './not-right.js';
import { long as inTime } from './pilot-parts.js';
import { MISTAKES, STATES } from './review-words.js';
import { isTooMuch } from './spots.js';

// What is made again because of the likely reason, see src/repair.js.
const AFTER = {
  sheet: 'a new clean picture of them, and then this scene again', clean: 'what you wrote is changed in the clean picture of them, and then this scene is made again',
  words: 'the scene is planned again, and then made again',
  touch: 'only that is changed in the picture, and then it moves again', picture: 'a new picture, and then it moves again',
  clip: 'only the clip is filmed again, with the same picture', voice: 'only the line is said again', cut: 'only the editing changes',
};
const TRIES = 3;
const minutes = (n) => (n < 2 ? 'about a minute' : `about ${n} minutes`);
const scenesOf = (n) => (n === 1 ? '1 scene' : `${n} scenes`);
const isOdd = (s) => s.state === 'open' && s.hints?.length > 0;
// What seems odd to the app in the scenes that nobody has looked at yet, in one sentence, see hinted below.
export function whatIsOdd({ scenes, eyes }) {
  if (eyes?.now) return `The app is looking through it too, ${eyes.now.done} of ${scenesOf(eyes.now.total)} so far.`;
  const odd = scenes.flatMap((s, i) => (isOdd(s) ? [i + 1] : []));
  if (odd.length < 2) return odd.length ? `Something seems odd in scene ${odd[0]}.` : '';
  return `Something seems odd in scenes ${odd.slice(0, -1).join(', ')} and ${odd.at(-1)}.`;
}
const when = (date) => new Date(date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const long = (seconds) => `${Math.round(seconds)} seconds`;

// Plays one scene once: its part of the finished video, with the voice and the words on screen, or its own clip while the video doesn't
// have it yet. Pressing it plays or stops it.
function scenePlayer() {
  const video = el('video', { playsInline: true, preload: 'auto' });
  const still = el('img', { alt: '' });
  const sign = el('span', { class: 'play-sign', 'aria-hidden': 'true' });
  const box = el('button', { type: 'button', class: 'player', onclick: () => (video.paused ? play() : video.pause()) }, [video, still, sign]);
  let part = null; // { from, to } in the video on screen
  const end = () => part?.to ?? video.duration;
  const over = () => video.currentTime >= end() - 0.06;
  const show = () => { box.classList.toggle('playing', !video.paused); box.setAttribute('aria-label', video.paused ? 'Play this scene' : 'Stop'); };
  const play = () => { if (over()) video.currentTime = part?.from ?? 0; video.play().catch(() => {}); }; // the browser may want a click first
  for (const event of ['play', 'pause']) video.addEventListener(event, show);
  // The browser says only a few times a second where it is, so it may already show the scene after this one. Then it goes back to this one's end.
  video.addEventListener('timeupdate', () => { if (part && !video.paused && over()) { video.pause(); if (video.currentTime > end() - 0.04) video.currentTime = Math.max(part.from, end() - 0.05); } });
  // Until the video is at this scene, a picture of the scene is there instead of the last thing that was played.
  video.addEventListener('seeked', () => { if (!part || video.currentTime >= part.from - 0.1) box.classList.remove('waiting'); });
  // Safari takes some seconds to open a video. Whatever is pressed in that time counts as soon as it is open, and only the last of it does. It may be open a while before Safari says so.
  let then = null;
  const soon = (go) => { then = video.readyState ? null : go; if (!then) go(); };
  video.addEventListener('loadedmetadata', () => { const go = then; then = null; go?.(); });
  return {
    box,
    // at: how many seconds into the scene it begins.
    show({ film, clip, picture, moments, hushed }, { start = true, at = 0 } = {}) {
      const url = film?.url ?? clip;
      video.muted = !film?.url && !!hushed; // the finished video leaves its sound out as well
      [video.hidden, still.hidden, sign.hidden] = [!url, !!url, !url];
      box.disabled = !url;
      if (!url) { video.pause(); if (picture) still.src = picture; return; }
      part = film?.url ? { from: film.from, to: film.to } : null; // the file of a finished video may be gone, and then it is the clip that plays
      box.style.backgroundImage = moments || picture ? `url("${moments ?? picture}")` : '';
      box.style.backgroundSize = moments ? '800% 100%' : 'cover';
      box.classList.add('waiting');
      if (video.dataset.src !== url) { video.dataset.src = url; video.src = url; }
      if (start) video.play().catch(() => {}); // asked for in the same moment as the press, or Safari keeps it silent
      soon(() => { video.currentTime = (part?.from ?? 0) + at; if (!video.paused) play(); }); // whoever has stopped it by then, or closed all of this, doesn't hear it
      show();
    },
    jump(seconds) { soon(() => { video.pause(); video.currentTime = Math.min(end() - 0.05, (part?.from ?? 0) + seconds); }); },
    stop() { video.pause(); },
  };
}

//   project()       the open video, with review from describeReview
//   run()           the work on it, if there is any
//   newest()        its newest finished video, or undefined
//   say(body)       keeps what somebody said, and shows it
//   open(id)        the box of a scene further down, to change it by hand
//   pilot({ line }) the window of the Autopilot, where the scenes of a film that follows a plan are asked about. line: the scene whose line they want to hear in another way
//   toFilm()        the finished film, for whoever came from there
export function reviewPanel(box, { project, run, newest, api, base, safely, take, flush, startWork, canMake, openVoices, pickFile, openScene, pilot, toFilm, closed }) {
  const player = scenePlayer();
  const pad = drawPad(() => draw());
  let at = null; // the id of the scene that is open, 'all' for the whole video, or null when the review is closed
  let writing = null; // { id, mistakes, choices, note, from, spots, instead } while somebody says what is wrong. spots is a list while they draw over it.
  // { id, sheet, note, spots } while they change the clean picture of somebody or of a place, sheet being its id. at: how many seconds into the scene they have stopped the film,
  // back: whether they came from there.
  let shown = '';
  let playing = ''; // what the player shows
  let compared = null; // the file of the earlier video that is beside this one
  let stages = null;
  let looked = ''; // the video whose clips were sent to be measured
  let later = false; // something is new, but it waits until nothing plays any more
  const films = new Map(); // the players of whole videos, so that drawing them again doesn't start them again
  const now = el('p', { class: 'hint', role: 'status' });
  const here = el('p', { class: 'hint', role: 'status' }); // the same, below the button that was pressed for a clean picture
  const data = () => project().review;
  const busy = () => ['queued', 'running'].includes(run()?.status);
  const position = (id) => data().scenes.findIndex((s) => s.id === id);

  const post = async (path, body) => { await flush(); take(await api(`${base()}/${path}`, { method: 'POST', body })); };
  const send = safely((body) => post('review', body));
  // The next one that nobody has looked at, first after this one and then from the start. When there is none, one that was made again.
  function nextAfter(id) {
    const { scenes } = data();
    const order = [...scenes.slice(position(id) + 1), ...scenes.slice(0, position(id) + 1)].filter((s) => s.id !== id);
    return (order.find((s) => s.made && s.state === 'open') ?? order.find((s) => s.state === 'again'))?.id ?? null;
  }
  const nothing = (id, more) => ({ id, mistakes: [], choices: {}, note: '', from: null, spots: null, instead: '', at: null, ...more });
  // In a film that follows a plan the app knows what it can change in a scene by itself, see not-right.js. Whoever says there what is wrong and goes to another scene, means that one.
  const follows = () => !!data().own && !!project().direction;
  const go = (id) => { at = id; writing = writing && follows() && id !== 'all' ? nothing(id, { back: writing.back }) : null; compared = null; draw(); };
  const wrong = wrongHere({ project, api, base, safely, flush, take, openScene, pilot: (at) => { close(); pilot(at); } });
  const written = writtenDown({ load: async () => (await api(`${base()}/notes`)).text, forget: (id) => send({ forget: id }) });
  const leave = () => { const { back } = writing; writing = null; if (back) { close(); toFilm(); } else draw(); };
  const makeMissing = () => { writing = null; startWork({ kind: !newest() ? 'pictures' : newest().preview ? 'preview' : 'video' }); };
  // The next scene starts to play in the same moment, because Safari only plays with sound right after a press.
  const judge = (scene, body) => { const next = nextAfter(scene.id); if (next) go(next); send({ sceneId: scene.id, ...body }); };

  // ---------- The strip of all scenes ----------
  const MARKS = { kept: '\u2713', wrong: '!', again: '\u21bb', open: '' };
  const markOf = (s) => (isOdd(s) ? '?' : MARKS[s.state]);
  const strip = () => el('div', { class: 'marks', role: 'group', 'aria-label': 'All scenes' }, [
    newest() ? el('button', { type: 'button', class: `mark whole${at === 'all' ? ' on' : ''}`, 'aria-pressed': at === 'all', onclick: () => go('all') }, [el('span', { class: 'n', textContent: 'Whole video' })]) : null,
    ...data().scenes.map((s, i) => el('button', {
      type: 'button', class: `mark ${s.state}${isOdd(s) ? ' odd' : ''}${at === s.id ? ' on' : ''}`, disabled: !s.made && s.state !== 'wrong', 'aria-pressed': at === s.id,
      'aria-label': `Scene ${i + 1}, ${s.made ? STATES[s.state].toLowerCase() : 'not made yet'}${isOdd(s) ? ', something seems odd' : ''}`, onclick: () => go(s.id),
    }, [
      s.picture || s.was ? el('img', { src: s.picture ?? s.was, alt: '', loading: 'lazy', class: s.picture ? '' : 'was' }) : s.moments ? el('i', { class: 'first', style: `background-image:url("${s.moments}")` }) : el('i', { class: 'first' }),
      el('span', { class: 'n', textContent: String(i + 1) }), markOf(s) ? el('b', { textContent: markOf(s), 'aria-hidden': 'true' }) : null,
    ])),
  ]);

  // How long it takes to make these scenes again. pictures: how many are painted. '' as long as the app doesn't know it.
  const isFilmed = () => !!newest() && !newest().preview;
  function takesFor(scenes, pictures = scenes.length) {
    const { picture, second } = data().takes;
    if (!picture || (isFilmed() && !second)) return '';
    const clips = isFilmed() ? scenes.reduce((n, s) => n + project().scenes[position(s.id)].durationSec * second, 0) : 0;
    return `, ${inTime(pictures * picture + clips)}`;
  }
  // What a planned video still needs, because something changed that these scenes copy, or because the painting was stopped.
  const missing = () => (project().story ? data().scenes.filter((s) => !s.made && s.state === 'open') : []);

  // ---------- What comes next, for all scenes together ----------
  function next() {
    const { counts, minutes: takes } = data();
    const film = newest();
    const things = film ? 'scenes' : 'pictures';
    if (writing && follows()) return [el('p', { textContent: 'Your film stays as it is until you have said yes to something new.' })];
    const button = (textContent, onclick, props = {}) => el('button', { type: 'button', textContent, onclick, disabled: !canMake(), ...props });
    if (busy()) return [el('p', { textContent: counts.wrong ? 'Your notes are being worked in. You can go on looking at the other scenes.' : 'The app is working on this video. You can go on looking.' }), now];
    const asks = data().scenes.findIndex((s) => s.stuck);
    if (asks >= 0 && !counts.wrong) return [el('p', { textContent: `Scene ${asks + 1} needs you: three tries did not put it right.` }), at === data().scenes[asks].id ? null : el('button', { type: 'button', class: 'primary', textContent: `Go to scene ${asks + 1}`, onclick: () => go(data().scenes[asks].id) })];
    const [copied] = writing?.sheet ? data().scenes.flatMap((x) => x.like.filter((l) => l.id === writing.sheet)) : [];
    if (copied) return [el('p', { textContent: `The picture of ${copied.name}, which the scenes copy.` })];
    if (counts.wrong) {
      const all = !counts.open && !counts.again;
      return [
        el('p', { textContent: `${counts.wrong === 1 ? 'One scene needs' : `${counts.wrong} ${things} need`} fixing.${all ? '' : ' Look at the others first, or fix it right away.'} Everything else stays as it is.` }),
        button(`Fix ${counts.wrong === 1 ? 'it' : `these ${counts.wrong}`}${takes ? `, ${minutes(takes)}` : ''}`, () => startWork({ kind: 'fix' }), { class: all ? 'primary' : '' }),
      ];
    }
    // A film that is made scene by scene, each with its own yes: what comes next stands on its page, right below this.
    if (project().direction && film && film.key !== project().filmKey) return [el('p', { textContent: 'You changed something since, so this is the film from before. What comes next stands below.' })];
    const gone = missing();
    if (gone.length) {
      const first = counts.open || counts.again;
      const [one, some] = [gone.length === 1, film ? 'scenes' : 'pictures'];
      const what = film ? `${one ? 'One scene has' : `${gone.length} scenes have`} to be ${isFilmed() ? 'filmed' : 'painted'} again` : `${one ? 'One picture is' : `${gone.length} pictures are`} not painted yet`;
      return [el('p', { textContent: `${what}${takesFor(gone)}. ${first ? `Look at the other ${some} first, or start right away.` : 'Everything else stays as it is.'}` }), button(film ? 'Update my video' : `Paint ${one ? 'it' : 'them'}`, makeMissing, { class: first ? '' : 'primary' })];
    }
    if (counts.again) return [el('p', { textContent: `${scenesOf(counts.again)} ${counts.again === 1 ? 'was' : 'were'} made again. Compare, and choose the better one.` })];
    if (counts.open) return [el('p', { textContent: `Look at each ${film ? 'scene' : 'picture'} and keep it, or say what is wrong. ${counts.open} of ${counts.made} to go. ${whatIsOdd(data())}`.trim() })];
    if (!film) return [el('p', { textContent: `You kept all ${counts.made} pictures.` }), project().previewKey ? button('Make a quick preview', () => startWork({ kind: 'preview' }), { class: 'primary' }) : button('Make my video', () => startWork({ kind: 'video' }), { class: 'primary' })];
    if (film.key !== (film.preview && project().previewKey || project().filmKey)) return [el('p', { textContent: 'You kept every scene. The finished video doesn\'t have all of them yet.' }), button('Update my video', () => startWork({ kind: film.preview ? 'preview' : 'video' }), { class: 'primary' })];
    if (film.preview) return [el('p', { textContent: 'You kept every scene of the preview.' }), button('Make the full video', () => startWork({ kind: 'video' }), { class: 'primary' })];
    const save = (props) => el('a', { href: film.url, download: `${project().title.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'video'}.mp4`, textContent: 'Save to Downloads', ...props });
    if (data().approved?.file === film.file) return [el('p', { class: 'fine', textContent: `\u2713 You approved this video on ${when(data().approved.at)}.` }), save({ class: 'button primary' })];
    return [el('p', { textContent: 'You kept every scene. Watch the whole video once more. Is it good?' }), el('button', { type: 'button', class: 'primary', textContent: 'Approve this video', onclick: () => { if (at !== 'all') go('all'); send({ approve: film.file }); } })];
  }

  // ---------- One scene ----------
  const moments = (s) => (s.moments ? el('div', { class: 'eight', role: 'group', 'aria-label': 'Eight moments of this clip' }, Array.from({ length: 8 }, (_, n) => el('button', {
    type: 'button', 'aria-label': `Moment ${n + 1} of 8`, style: `background-image:url("${s.moments}");background-position:${(n / 7) * 100}% 0`, onclick: () => player.jump(((n + 0.5) / 8) * s.seconds),
  }))) : null);
  const like = (s) => (s.like.length ? [
    el('h3', { textContent: 'It should look like this' }),
    el('div', { class: 'thumbs named' }, s.like.map((l) => el('figure', {}, [
      el('a', { href: l.url, target: '_blank' }, [el('img', { src: l.url, alt: l.name })]), el('figcaption', { textContent: l.name }),
      l.id ? el('button', { type: 'button', class: 'text', textContent: 'Change this picture', 'aria-label': `Change the picture of ${l.name}`, onclick: () => { writing = { id: s.id, sheet: l.id, note: '', spots: [] }; draw(); box.scrollIntoView({ block: 'start' }); } }) : null,
    ]))),
  ] : []);
  const listed = (title, all) => (all.length ? [el('h3', { textContent: title }), el('ul', { class: 'plain-list' }, all.map((textContent) => el('li', { textContent })))] : []);
  // What was measured in a scene, see src/sight, and what Gemma thinks of it, the free model that writes the stories. Both are hints and never
  // more: they are wrong now and then, and nobody here can judge hands. How often they were right is counted by itself, from what somebody
  // says about the same scenes.
  const inList = (s, hints) => hints.map(({ id, text }) => el('li', {}, [`${text} `, ['open', 'again'].includes(s.state) && s.can.includes(id) && writing?.id !== s.id
    ? el('button', { type: 'button', class: 'text', textContent: 'That is right', onclick: () => { writing = { id: s.id, mistakes: [id], choices: {}, note: '', from: null, spots: null, instead: '' }; draw(); } }) : null]));
  function hinted(s) {
    const { eyes } = data();
    const hints = s.hints?.filter((h) => !h.by) ?? [];
    const so = Object.values(eyes?.soFar ?? {}).reduce((n, c) => ({ right: n.right + c.right, wrong: n.wrong + c.false, missed: n.missed + c.missed }), { right: 0, wrong: 0, missed: 0 });
    return [
      ...(hints.length ? [el('h3', { textContent: 'Gemma thinks that something is odd' }), el('ul', { class: 'plain-list found' }, inList(s, hints))] : []),
      ...(s.looked?.gemma && !hints.length ? [el('p', { class: 'hint', textContent: `Gemma looked too and found nothing ${s.hints.length ? 'else' : 'odd'}. It can't judge hands and legs, so look for yourself.` })] : []),
      ...(s.hints?.length ? [el('p', { class: 'hint', textContent: `The app is wrong now and then. When the scene is fine, just keep it.${so.right + so.wrong >= 5 ? ` So far it was right ${so.right} times and wrong ${so.wrong} times, and it missed ${so.missed}.` : ''}` })] : []),
      ...(!s.looked?.left ? [] : eyes?.now ? [el('p', { class: 'hint', textContent: 'The app looks through the scenes by itself now. When something seems odd to it, you read it here.' })]
        : busy() ? [] : [el('p', { class: 'hint' }, [`The app can look at ${s.hints ? 'more in this scene' : 'the scenes too and say what seems odd'}. `, el('button', {
          type: 'button', class: 'text', textContent: `Let it look at ${eyes.left === 1 ? 'this one' : `these ${eyes.left} scenes`}, ${minutes(eyes.minutes)}`, onclick: () => startWork({ kind: 'look' }),
        })])]),
    ];
  }
  // What the app measured in a scene: what is technically wrong, and whether faces, clothes, things and feet are as they should be.
  function measuredIn(s) {
    const odd = s.hints?.filter((h) => h.by) ?? [];
    const right = s.looked?.fine ?? [];
    const fine = right.length ? ` Measured and right: ${right.length > 1 ? `${right.slice(0, -1).join(', ')} and ` : ''}${right.at(-1)}.` : '';
    if (s.measured === null && !odd.length) return [el('p', { class: 'hint', textContent: 'Being measured now.' })];
    const said = [...(s.measured ?? []).map((textContent) => el('li', { textContent })), ...inList(s, odd)];
    if (said.length) return [el('ul', { class: 'plain-list found' }, said), fine ? el('p', { class: 'hint', textContent: fine.trim() }) : null];
    return [el('p', { class: 'hint', textContent: s.clip ? `Nothing is too dark, frozen, flashing or jumping.${fine} That doesn't mean the scene is good.` : `${fine || 'A picture can\'t be measured.'} Only you can say if it is right.`.trim() })];
  }
  const about = (s) => (!s.made ? like(s) : [
    ...listed('Look for yourself, because the app can\'t see this', s.close),
    el('h3', { textContent: 'Measured by the app' }),
    ...measuredIn(s),
    ...hinted(s),
    ...(s.heard.length ? [el('h3', { textContent: 'What you hear besides the voice' }), el('p', { class: 'hint', textContent: `Real recordings: ${s.heard.join(', ')}.${s.clip ? ` The sound that the video AI made itself is ${s.hushed ? 'left out' : 'very quiet under them'}.` : ''}` })] : []),
    ...like(s),
  ]);
  const who = (s) => (s.by === 'autopilot' ? 'The Autopilot' : 'You');
  const noted = (s) => [...(s.mistakes ?? []).map((id) => { const { label, choices } = MISTAKES[id]; const more = choices?.[s.choices?.[id]]; return more ? `${label}: ${more.toLowerCase()}` : label; }), s.note && `\u201c${s.note}\u201d`, s.over === undefined ? null : s.over ? `Drawn over. Instead: \u201c${s.over}\u201d` : 'Drawn over, so that it goes away'].filter(Boolean).join('. ');

  function buttons(s) {
    // What was noted before is a good start when it is still wrong.
    const known = ['wrong', 'again'].includes(s.state);
    const open = (textContent = 'Something is wrong', props = {}) => el('button', { type: 'button', textContent, onclick: () => { writing = { id: s.id, mistakes: known ? [...(s.mistakes ?? [])] : [], choices: { ...s.choices }, note: known ? s.note ?? '' : '', from: known ? s.from ?? null : null, spots: s.spots ? [...s.spots] : null, instead: s.spots ? s.over : '' }; draw(); }, ...props });
    if (s.stuck) return [
      el('p', { class: 'said' }, [el('strong', { textContent: `${who(s)} noted: ` }), noted(s)]),
      el('p', { textContent: `The app made it ${TRIES} times, each time in another way, and it is still wrong. It stops here, so that your Mac doesn't work for nothing. What should happen?` }),
      el('div', { class: 'row' }, [
        s.twin === 'can' ? el('button', { type: 'button', class: 'primary', textContent: 'Show it moved from my files, without AI', disabled: busy(), onclick: () => send({ sceneId: s.id, state: 'files' }) }) : null,
        el('button', { type: 'button', class: s.twin === 'can' ? '' : 'primary', textContent: 'Change this scene myself', disabled: busy(), onclick: () => openScene(s.id) }),
        el('button', { type: 'button', textContent: 'Use my own picture', disabled: busy(), onclick: () => pickFile('image/*', async (file) => { await flush(); take(await api(`${base()}/shots/${s.id}/picture`, { method: 'POST', raw: file, type: file.type })); }) }),
        el('button', { type: 'button', textContent: 'Three more tries', onclick: () => send({ sceneId: s.id, state: 'more' }) }),
        el('button', { type: 'button', class: 'quiet', textContent: 'It is fine after all', onclick: () => send({ sceneId: s.id, state: 'open' }) }),
      ]),
    ];
    if (s.state === 'wrong') return [
      el('p', { class: 'said' }, [el('strong', { textContent: s.working ? 'Being fixed: ' : `${who(s)} noted: ` }), noted(s)]),
      s.cause ? el('p', { class: 'hint' }, [...(s.over === undefined ? [el('strong', { textContent: 'Likely reason: ' }), `${s.cause.why} `] : []), `What happens next: ${s.over === undefined ? AFTER[s.cause.step === 'sheet' && s.note && !s.by ? 'clean' : s.cause.step] : 'only what you drew over is painted again, and then it moves again. Everything else in the picture stays exactly the same'}.${s.tried ? ` This is try ${s.tried + 1} of ${TRIES}.` : ''}`]) : null,
      s.working ? null : el('div', { class: 'row' }, [open('Change the note'), el('button', { type: 'button', class: 'quiet', textContent: 'It is fine after all', onclick: () => send({ sceneId: s.id, state: 'open' }) })]),
      s.working ? null : other(s),
    ];
    if (s.state === 'again') return [
      noted(s) ? el('p', { class: 'said' }, [el('strong', { textContent: `${who(s)} had noted: ` }), noted(s)]) : null,
      s.twin === 'is' ? el('p', { textContent: `The new one is moved from your own files, without AI, exactly as in your scene. The one before is ${s.by ? 'the best one that the video AI made' : 'by the video AI'}.` }) : null,
      el('div', { class: 'row' }, [
        el('button', { type: 'button', class: 'primary', textContent: 'Keep the new one', onclick: () => judge(s, { state: 'kept' }) }),
        el('button', { type: 'button', textContent: 'Take the old one back', onclick: () => judge(s, { state: 'kept', old: true }) }),
        open('Still wrong'),
      ]),
    ];
    if (s.state === 'kept') return [
      el('p', { class: 'said kept', textContent: '\u2713 You kept this one. It stays as it is, whatever else you change.' }),
      el('div', { class: 'row' }, [open(), el('button', { type: 'button', class: 'quiet', textContent: 'Open it again', onclick: () => send({ sceneId: s.id, state: 'open' }) })]),
    ];
    if (!s.made) return [el('p', { class: 'said', textContent: !newest() ? 'This picture is not painted yet.' : `Something that this scene copies has changed since the video was made, so it is ${isFilmed() ? 'filmed' : 'painted'} again with the next update. What you see here is still the old one.` })];
    return [
      s.changed ? el('p', { class: 'said', textContent: s.clip ? 'You kept this one, but it looks different now. Look at it once more.' : 'You kept this one, but it is different now.' }) : null,
      el('div', { class: 'row' }, [el('button', { type: 'button', class: 'primary', textContent: s.clip || !newest() ? `Keep this ${s.clip ? 'scene' : 'picture'}` : 'Keep this scene', onclick: () => judge(s, { state: 'kept' }) }), open()]),
      other(s),
    ];
  }
  // A scene of somebody's own files, filmed by the video AI: the app has moved the same seconds by itself as well, see src/animate/twin.js.
  const other = (s) => (s.twin === 'can' && s.clip ? el('p', { class: 'hint' }, ['The app has moved this scene from your own files as well, without AI. ', el('button', { type: 'button', class: 'text', textContent: 'Compare the two', disabled: busy(), onclick: () => send({ sceneId: s.id, state: 'files' }) })])
    : s.twin === 'is' ? el('p', { class: 'hint', textContent: 'This one is moved from your own files, without AI.' }) : null);

  // Saying what is wrong: one press for each mistake, and own words when that isn't enough.
  function form(s) {
    const w = writing;
    if (follows()) return wrong(s, w, { written: leave, cancel: leave });
    if (w.sheet) return changing(s, s.like.find((l) => l.id === w.sheet));
    if (w.spots) return drawing(s);
    const free = project().spare || !String(project().options.voice).startsWith('eleven:');
    const chip = (id) => el('button', { type: 'button', class: `chip${w.mistakes.includes(id) ? ' on' : ''}`, 'aria-pressed': w.mistakes.includes(id), textContent: MISTAKES[id].label, onclick: () => {
      w.mistakes = w.mistakes.includes(id) ? w.mistakes.filter((x) => x !== id) : [...w.mistakes, id];
      const [first] = Object.keys(MISTAKES[id].choices ?? {});
      if (first) w.choices[id] ??= first;
      draw();
    } });
    const more = (id) => [
      el('div', { class: 'row' }, [el('span', { class: 'hint', textContent: `${MISTAKES[id].label}:` }), ...Object.entries(MISTAKES[id].choices).map(([value, textContent]) => el('button', { type: 'button', class: `chip${w.choices[id] === value ? ' on' : ''}`, 'aria-pressed': w.choices[id] === value, textContent, onclick: () => { w.choices[id] = value; draw(); } }))]),
      ...(id === 'voice' && free ? [el('p', { class: 'hint' }, ['A free voice can only do a little of this. ', el('button', { type: 'button', class: 'text', textContent: 'Connect ElevenLabs', onclick: openVoices }), ' to have the line acted.'])] : []),
    ];
    // Whether the picture or only the clip is to blame can be seen at once, and nothing helps more to find the reason.
    const shown = w.mistakes.some((id) => ['picture', 'clip'].includes(MISTAKES[id].again)) || (!w.mistakes.length && w.note.trim());
    const starts = shown && data().note && s.clip && s.picture ? el('div', { class: 'row' }, [el('span', { class: 'hint', textContent: 'It goes wrong:' }), ...[['start', 'Right from the start'], ['later', 'Only later']].map(([value, textContent]) => el('button', { type: 'button', class: `chip${w.from === value ? ' on' : ''}`, 'aria-pressed': w.from === value, textContent, onclick: () => { w.from = w.from === value ? null : value; draw(); } }))]) : null;
    const done = el('button', { type: 'button', class: 'primary', textContent: 'Note it', disabled: !w.mistakes.length && !w.note.trim(), onclick: () => { const { id, ...said } = w; judge(s, { state: 'wrong', ...said }); writing = null; } });
    return [
      el('p', {}, [el('strong', { textContent: 'What is wrong?' })]),
      el('div', { class: 'row chips' }, s.can.map(chip)),
      ...w.mistakes.filter((id) => MISTAKES[id].choices).flatMap(more),
      starts,
      data().note ? el('textarea', { rows: 2, maxLength: 300, value: w.note, placeholder: 'In your own words, if you like: he has two tails', 'aria-label': 'What is wrong, in your own words', oninput: (e) => { const had = !!w.note.trim(); w.note = e.target.value; done.disabled = !w.mistakes.length && !w.note.trim(); if (had !== !!w.note.trim()) draw(); } })
        // Whatever is in a picture of somebody's own files stands and moves as the scene says, so nothing gets better by making it again.
        : data().own ? el('div', { class: 'row' }, [el('span', { class: 'hint', textContent: 'Is it something in the picture? Your files stand and move as the scene says.' }), el('button', { type: 'button', textContent: 'Change this scene myself', onclick: () => openScene(s.id) })])
        : el('p', { class: 'hint' }, ['The director films it another way. ', el('button', { type: 'button', class: 'text', textContent: 'Choose the place, the people and the camera yourself', onclick: () => openScene(s.id) })]),
      s.draw ? el('p', { class: 'hint' }, [el('button', { type: 'button', textContent: 'Draw over it', onclick: () => { w.spots = []; draw(); } }), w.mistakes.includes('twice') ? ' is the surest way here. The one that is too many goes away. Or draw where something is missing, and write what it is.' : ' in the picture, and it goes away. Everything else stays exactly the same.']) : null,
      el('div', { class: 'row' }, [done, el('button', { type: 'button', class: 'quiet', textContent: 'Cancel', onclick: () => { writing = null; draw(); } })]),
      el('p', { class: 'hint', textContent: 'The app looks for the reason first, and only makes that part again. Nothing starts until you press "Fix".' }),
    ];
  }

  // Drawing over what is wrong, in the picture that the scene begins with. Only that spot is painted again, see src/wipe.js.
  function drawing(s) {
    const w = writing;
    const much = isTooMuch(w.spots);
    return [
      el('p', {}, [el('strong', { textContent: 'Draw over what should go away' })]),
      el('p', { class: 'hint', textContent: 'With the mouse, in the picture beside this. Roughly is enough, or a circle around it. Everything that you don\'t draw over stays exactly the same.' }),
      el('label', {}, ['What should be there instead?', el('textarea', { rows: 2, maxLength: 160, value: w.instead, placeholder: 'Leave it empty, and the picture just goes on there', oninput: (e) => { w.instead = e.target.value; } })]),
      much ? el('p', { class: 'banner bad', role: 'status', textContent: 'That is more than half of the picture. Start over, and draw only over what is wrong.' }) : null,
      el('div', { class: 'row' }, [
        el('button', { type: 'button', class: 'primary', textContent: 'Note it', disabled: !w.spots.length || much, onclick: () => { const { id, ...said } = w; judge(s, { state: 'wrong', ...said }); writing = null; } }),
        el('button', { type: 'button', textContent: 'Start over', disabled: !w.spots.length, onclick: () => { w.spots = []; draw(); } }),
        el('button', { type: 'button', class: 'quiet', textContent: 'Back', onclick: () => { w.spots = null; w.instead = ''; draw(); } }),
      ]),
      el('p', { class: 'hint', textContent: `${s.clip ? 'This is the picture that the scene begins with. When something only goes wrong later, go back and say it in words. ' : ''}Nothing starts until you press "Fix".` }),
    ];
  }

  // The clean picture of somebody or of a place, which every scene copies. When only one thing in it is wrong, only that is changed in it, and
  // the one before stays there.
  function changing(s, l) {
    const w = writing;
    const copies = data().scenes.filter((x) => x.like.some((y) => y.id === l.id));
    const again = copies.filter((x) => x.state !== 'kept');
    const old = copies.filter((x) => !x.made);
    const doing = isFilmed() ? 'filmed' : 'painted';
    const what = !again.length ? 'You kept every scene that copies it, so nothing changes there.'
      : `${copies.length > 1 ? `${copies.length} scenes copy` : 'This scene copies'} it. ${again.length < copies.length ? `The ${again.length === 1 ? 'one' : again.length} that you did not keep ${again.length === 1 ? 'is' : 'are'}` : again.length > 1 ? 'All of them are' : 'It is'} ${doing} again after a change${takesFor(again)}.`;
    const much = isTooMuch(w.spots);
    const drawn = w.spots.length > 0;
    const said = () => drawn || !!w.note.trim();
    const off = busy() || !canMake();
    const start = (body) => { startWork({ kind: 'sheet', sceneId: l.id, ...body }); Object.assign(w, { note: '', spots: [] }); };
    const change = el('button', { type: 'button', class: old.length && !said() ? '' : 'primary', textContent: 'Change only this', disabled: off || much || !said(), onclick: () => start({ instruction: w.note, ...(drawn && { spots: w.spots }) }) });
    return [
      el('p', {}, [el('strong', { textContent: `The picture of ${l.name}` })]),
      old.length ? null : el('p', { class: 'hint', textContent: what }),
      ...(l.change ? [
        el('label', {}, [drawn ? 'What should be there instead?' : 'What should be different?', el('textarea', {
          rows: 2, maxLength: 160, value: w.note, placeholder: drawn ? 'Leave it empty, and the picture just goes on there' : l.kind === 'place' ? 'For example: the walls should be green' : 'For example: a red cap, not a blue one',
          oninput: (e) => { const had = said(); w.note = e.target.value; if (had !== said()) draw(); },
        })]),
        el('p', { class: 'hint', textContent: 'Or draw over what should go away, with the mouse, in the picture beside this. Everything else in it stays the same.' }),
        much ? el('p', { class: 'banner bad', role: 'status', textContent: 'That is more than half of the picture. Start over, and draw only over what is wrong.' }) : null,
      ] : []),
      el('div', { class: 'row' }, [
        l.change ? change : null, drawn ? el('button', { type: 'button', textContent: 'Start over', onclick: () => { w.spots = []; draw(); } }) : null,
        el('button', { type: 'button', class: 'quiet', textContent: 'Back', onclick: () => { writing = null; draw(); } }),
      ]),
      here,
      ...(old.length && !busy() ? [
        el('p', { textContent: `Good like this? ${old.length === 1 ? 'One scene has' : `${old.length} scenes have`} to be ${doing} again with it${takesFor(old)}.` }),
        el('div', { class: 'row' }, [el('button', { type: 'button', class: said() ? '' : 'primary', textContent: newest() ? 'Update my video' : `Paint ${old.length === 1 ? 'it' : 'them'} again`, disabled: !canMake(), onclick: makeMissing })]),
      ] : []),
      ...(l.earlier.length ? [
        el('h3', { textContent: 'Before' }),
        el('div', { class: 'thumbs named before' }, l.earlier.map((url, i) => el('figure', {}, [
          el('a', { href: url, target: '_blank' }, [el('img', { src: url, alt: `${l.name}, ${i + 1} before` })]),
          el('button', { type: 'button', class: 'text', textContent: 'Take this one back', disabled: busy(), onclick: () => takeBack(l, url) }),
        ]))),
      ] : []),
      el('h3', { textContent: 'Or another picture' }),
      el('div', { class: 'row' }, [
        l.written ? el('button', { type: 'button', textContent: 'Draw a new one', disabled: off, onclick: () => start({}) }) : null,
        el('button', { type: 'button', textContent: 'Use my own', disabled: busy(), onclick: () => pickFile('image/*', async (file) => { await flush(); take(await api(`${base()}/assets/${l.id}/picture`, { method: 'POST', raw: file, type: file.type })); }) }),
      ]),
    ];
  }
  const takeBack = safely((l, url) => post(`assets/${l.id}/earlier`, { file: url.split('/').at(-1) }));

  // Before and after, side by side. When only the voice is different, that is what is played.
  function versions(s) {
    const heard = s.before.voice && s.voice && s.before.voice !== s.voice;
    const same = s.before.clip === s.clip && s.before.picture === s.picture;
    const one = (label, v) => el('figure', {}, [
      v.clip ? el('video', { src: v.clip, poster: v.picture ?? '', controls: true, loop: true, playsInline: true, muted: true, autoplay: true, preload: 'metadata' }) : v.picture ? el('img', { src: v.picture, alt: label }) : el('div', { class: 'blank', textContent: 'Not made yet' }),
      el('figcaption', { textContent: label }), heard && !same ? el('audio', { src: v.voice, controls: true, preload: 'metadata' }) : null,
    ]);
    if (!same) return el('div', { class: 'versions-beside' }, [one('Before', s.before), one('Now', s)]);
    return null;
  }
  const voicesOf = (s) => (s.before?.voice && s.voice && s.before.voice !== s.voice ? el('div', { class: 'heard' }, [['Before', s.before.voice], ['Now', s.voice]].map(([label, src]) => el('label', {}, [label, el('audio', { src, controls: true, preload: 'metadata' })]))) : null);

  function scene(s) {
    const i = position(s.id);
    const { title, narration } = project().scenes[i];
    if (writing?.sheet && !s.like.some((l) => l.id === writing.sheet)) writing = null;
    const sheet = writing?.id === s.id && s.like.find((l) => l.id === writing.sheet);
    const over = writing?.id === s.id && writing.spots;
    const surface = () => (!sheet ? pad.show(s.picture, over) : sheet.change ? pad.show(sheet.url, over, sheet.name) : el('div', { class: 'pad' }, [el('img', { src: sheet.url, alt: sheet.name })]));
    const beside = s.state === 'again' && s.before && !over ? versions(s) : null;
    const wants = beside || over ? '' : JSON.stringify([s.id, s.film, s.clip, s.picture, s.hushed]);
    if (beside || over) player.stop();
    else if (wants !== playing) player.show(s, writing?.id === s.id && Number.isFinite(writing.at) ? { start: false, at: writing.at } : { start: !!playing || at !== null });
    playing = wants;
    const notes = notesOf(project(), newest()?.starts);
    written.show(notes.filter((x) => x.n === i + 1), notes.length);
    return el('div', { class: `pane${beside ? ' two' : ''}` }, [
      beside ?? el('div', { class: 'screen' }, [over ? surface() : player.box]),
      el('div', {}, [
        el('h2', { textContent: `Scene ${i + 1} of ${project().scenes.length}${title && !/^(Shot|Scene|Line) \d+$/.test(title) ? `, ${title}` : ''}` }),
        narration ? el('p', { class: 'line', textContent: `\u201c${narration}\u201d` }) : null,
        ...(writing?.id === s.id ? form(s) : buttons(s)).filter(Boolean),
        notes.length ? written.node : null,
        !beside && !over && s.state === 'again' ? voicesOf(s) ?? el('p', { class: 'hint', textContent: 'Its picture and clip are the same. The change is in the finished video, which plays here.' }) : null,
        beside || over ? null : moments(s), !beside && !over && !s.film && s.clip ? el('p', { class: 'hint', textContent: 'This is the clip alone. The voice and the words come with the finished video.' }) : null,
        ...(over ? [] : about(s)),
      ]),
    ]);
  }

  // ---------- The whole video ----------
  function whole() {
    player.stop();
    playing = 'all';
    const film = newest();
    const { films: all } = data();
    const [mine, ...others] = [all.find((f) => f.file === film.file), ...all.filter((f) => f.file !== film.file)];
    const other = others.find((f) => f.file === compared);
    const filmOf = ({ url }) => {
      if (!films.has(url)) films.set(url, el('video', { src: url, controls: true, playsInline: true, preload: 'metadata' }));
      if (films.get(url).paused) films.get(url).muted = false; // it may have played without sound next to another one
      return films.get(url);
    };
    const video = (f, label) => el('figure', {}, [filmOf(f), label ? el('figcaption', { textContent: label }) : null]);
    const both = el('div', { class: 'versions-beside' }, other ? [video(other, `Before, ${when(other.createdAt)}`), video(mine, 'Now')] : []);
    const together = () => { const all = [...both.querySelectorAll('video')]; const start = all.some((v) => v.paused); all.forEach((v, n) => { v.muted = n === 0; if (start) v.play().catch(() => {}); else v.pause(); }); };
    return el('div', { class: `pane${other ? ' two' : ''}` }, [
      other ? both : el('div', { class: 'screen' }, [video(mine)]),
      el('div', {}, [
        el('h2', { textContent: 'The whole video' }),
        other ? el('div', { class: 'row' }, [el('button', { type: 'button', textContent: 'Play both together', onclick: together }), el('button', { type: 'button', class: 'quiet', textContent: 'Only the new one', onclick: () => { compared = null; draw(); } })]) : null,
        el('h3', { textContent: 'Measured by the app' }),
        mine.found === null ? el('p', { class: 'hint', textContent: 'This video was made before the app could measure it.' })
          : mine.found.length ? el('ul', { class: 'plain-list found' }, mine.found.map((textContent) => el('li', { textContent })))
            : el('p', { class: 'hint', textContent: `${long(mine.seconds)}, ${mine.seen.cuts} cuts where they belong, as loud as other videos. Nothing is too dark, frozen or flashing.` }),
        el('p', { class: 'hint', textContent: 'If the story holds you, if it is funny or sad where it should be, and if the characters look right, only you can say.' }),
        ...(others.length ? [
          el('h3', { textContent: 'Earlier versions of this video' }),
          el('ul', { class: 'story earlier' }, others.map((f) => el('li', {}, [
            el('div', {}, [el('strong', { textContent: when(f.createdAt) }), el('span', { class: 'hint', textContent: `${long(f.seconds)}${f.preview ? ', quick preview' : ''}` })]),
            f.changed.length ? el('p', { textContent: `${f.changed.join('. ')}.` }) : null,
            el('div', { class: 'row tight' }, [
              f.file === compared ? null : el('button', { type: 'button', class: 'text', textContent: 'Compare with now', onclick: () => { compared = f.file; draw(); box.scrollIntoView({ block: 'start' }); } }),
              f.gone ? el('span', { class: 'hint', textContent: `Can only be watched. ${f.gone}` }) : el('button', { type: 'button', class: 'text', textContent: 'Bring this one back', disabled: busy(), onclick: () => bringBack(f) }),
            ]),
          ]))),
        ] : []),
        project().story ? steps() : null,
        Object.values(data().counts).length && data().counts.kept ? el('p', { class: 'hint' }, [el('button', { type: 'button', class: 'text', textContent: 'Open all scenes again', onclick: () => { if (confirm('Open every scene that you kept? They can change again after that.')) send({ all: 'open' }); } })]) : null,
      ]),
    ]);
  }
  const bringBack = safely(async (f) => {
    if (!confirm(`Bring back the video from ${when(f.createdAt)}? Its words, settings and scenes come back too. The one you have now stays in this list.`)) return;
    await flush();
    await api(`${base()}/back`, { method: 'POST', body: { file: f.file } });
    compared = null;
    await closed(true);
  });
  // What each of the ten steps behind a planned video found.
  function steps() {
    const list = el('ol', { class: 'steps' });
    const fill = () => list.replaceChildren(...(stages ?? []).map((s) => el('li', { class: s.problems.length ? 'found' : '' }, [
      el('strong', { textContent: s.name }), el('span', { class: 'hint', textContent: ` ${s.ready ? `gives ${s.gives}` : 'has not worked on this video'}` }),
      ...(s.problems.length ? [el('ul', { class: 'plain-list' }, s.problems.map((p) => el('li', {}, [p.at === null || !data().scenes[p.at] ? p.text : el('button', { type: 'button', class: 'text', textContent: p.text, onclick: () => go(data().scenes[p.at].id) })])))] : s.ready ? [el('span', { class: 'fine', textContent: ' \u2713 nothing found' })] : []),
    ])));
    fill();
    return el('details', { open: !!stages, ontoggle: safely(async (e) => {
      if (!e.target.open) { stages = null; return; }
      if (stages) return;
      ({ stages } = await api(`${base()}/stages`));
      fill();
    }) }, [el('summary', { textContent: 'The ten steps behind this video, and what they found' }), list]);
  }

  // ---------- Putting it together ----------
  function draw() {
    // A film in one take grew out of its first picture. The other pictures of the plan are not in it, so there is nothing to keep or to
    // fix here, and its parts have their own buttons under the video.
    if (project().inOneTake && newest()) {
      at = 'all';
      box.replaceChildren(el('div', { class: 'between' }, [el('h2', { textContent: 'What the app measured' }), el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: () => close() })]), whole());
      return;
    }
    const s = at === 'all' ? null : data().scenes.find((x) => x.id === at) ?? data().scenes[0];
    if (at !== 'all') at = s.id;
    const { counts } = data();
    const focus = box.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA';
    const caret = focus && document.activeElement.selectionStart;
    box.replaceChildren(
      el('div', { class: 'between' }, [
        el('h2', { textContent: newest() ? 'Check it scene by scene' : 'Check the pictures one by one' }),
        el('span', { class: 'hint counts', textContent: [`${counts.kept} kept`, counts.wrong && `${counts.wrong} to fix`, counts.stuck && `${counts.stuck} need${counts.stuck > 1 ? '' : 's'} you`, counts.again && `${counts.again} to compare`, counts.open && `${counts.open} not looked at yet`].filter(Boolean).join(', ') }),
        el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: () => close() }),
      ]),
      strip(), el('div', { class: 'between next' }, next()), busy() ? '' : now, at === 'all' ? whole() : scene(s),
    );
    if (focus) { const field = box.querySelector('textarea'); field?.focus(); field?.setSelectionRange(caret, caret); }
    box.querySelector('.mark.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function close() {
    player.stop();
    for (const film of films.values()) film.pause();
    films.clear();
    at = null;
    playing = '';
    box.hidden = true;
    document.body.classList.remove('reviewing');
    closed(false);
  }

  // What plays is not drawn again under somebody's eyes. What is new appears as soon as it stops.
  const plays = () => [...box.querySelectorAll('video, audio')].some((v) => !v.paused && !v.ended);
  for (const event of ['pause', 'ended']) box.addEventListener(event, () => { if (later) setTimeout(() => panel.refresh()); }, true);

  const panel = {
    // id: a scene, 'all', or nothing for the first one that nobody has looked at. wrong: they have stopped the film in it, because something isn't right there.
    open(id = null, { wrong: stopped = null } = {}) {
      const { scenes } = data();
      at = id ?? (scenes.find((s) => s.made && s.state === 'open') ?? scenes.find((s) => s.state === 'again') ?? scenes.find((s) => s.made))?.id ?? 'all';
      if (stopped) writing = nothing(at, { at: stopped.at, back: true });
      box.hidden = false;
      document.body.classList.add('reviewing');
      draw();
      box.scrollIntoView({ block: 'start' });
      this.refresh();
    },
    close,
    isOpen: () => at !== null,
    refresh() {
      if (at === null) return;
      const p = project();
      if (!p?.review) return close();
      const r = run();
      now.textContent = busy() ? [r.step, r.secondsLeft && `${minutes(Math.max(1, Math.round(r.secondsLeft / 60)))} left`].filter(Boolean).join(', ').replace(/\.*$/, '.') : r?.status === 'failed' && r.kind !== 'write' ? `It stopped: ${r.error} Press the button to go on.` : '';
      now.hidden = !now.textContent;
      here.textContent = r?.kind === 'sheet' ? now.textContent : '';
      here.hidden = !here.textContent;
      // Clips from before the app could measure them are measured once.
      const missing = p.review.scenes.filter((s) => s.measured === null).map((s) => s.id).join();
      if (missing && looked !== p.id + missing) { looked = p.id + missing; api(`${base()}/review/look`, { method: 'POST', body: {} }).then((saved) => { if (project()?.id === saved.id) take(saved); }).catch((err) => console.error(err)); }
      const state = JSON.stringify([p.id, p.review, busy(), canMake(), newest()?.url, p.filmKey, p.scenes.map((s) => [s.title, s.narration])]);
      later = state !== shown && plays();
      if (state === shown || later) return;
      shown = state;
      draw();
    },
  };
  return panel;
}
