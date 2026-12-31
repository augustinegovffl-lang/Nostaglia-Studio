// The report of one finished video: the 100 points, what is wrong and how sure that is, what nobody could check, and what somebody says about
// it. It never says that a video is good or that people will watch it.
import { el } from './dom.js';
import { badge, button, hint, long, many, meters, playSign, upper } from './pilot-parts.js';
import { scenesPart } from './scenes-part.js';

const KIND = { top: '', made: '', small: '', scenes: 'open', weak: 'wrong', stops: 'wrong', open: 'open' };
const points = (n) => (Math.round(n * 10) / 10).toString();
const howSure = (sure) => (sure === null || sure === undefined ? '' : sure >= 0.8 ? 'quite sure' : sure >= 0.6 ? 'fairly sure' : 'only a hint');

// Where something was found, unless its sentence says so itself.
const inScene = ({ n, text }) => (n && !new RegExp(`\\bscene ${n}\\b`, 'i').test(text) ? `Scene ${n}: ${text}` : text);
// One of them, with what somebody can do about it: see it in the film, and have that scene changed. show(at), change(item): see reportView.
const told = (item, { show, change }) => el('p', {}, [
  inScene(item), ...(show && Number.isFinite(item.at) ? [' ', button('Show me', () => show(item.at), { class: 'text' })] : []), ...(change && item.scene ? [' ', button(`Change scene ${item.n}`, () => change(item), { class: 'text' })] : []),
]);

// The rules that somebody has set for this one film, each kept, not kept or still open, see src/inspect/direction.js. Whoever sets rules wants to see them first.
const KEPT = { fine: ['\u2713', 'Kept'], found: ['\u2715', 'Not kept'], open: ['?', 'Nobody can tell yet, or it is for you to look at'] };
export function directionView({ name, rules }, can = {}) {
  const many_ = (state) => rules.filter((r) => r.state === state).length;
  const line = (r) => el('li', { class: r.state }, [
    el('span', { class: 'kept-sign', textContent: KEPT[r.state][0], title: KEPT[r.state][1], role: 'img', 'aria-label': KEPT[r.state][1] }),
    el('div', {}, [el('strong', { textContent: r.name }), ...(r.state === 'found' ? r.items.slice(0, 4).map((i) => told(i, can)) : r.how ? [hint(r.how)] : [])]),
  ]);
  const order = { found: 0, open: 1, fine: 2 };
  return el('section', { class: 'direction' }, [
    el('h3', { textContent: `Your direction: ${many_('fine')} of ${rules.length} rules are kept${many_('found') ? `, ${many_('found')} ${many_('found') === 1 ? 'is' : 'are'} not` : ''}` }),
    el('ul', {}, [...rules].sort((a, b) => order[a.state] - order[b.state]).map(line)),
    hint(`"${name}": what you decided for this film counts more than any of the points below. Nothing is changed because of it.`),
  ]);
}

// The film itself, with a sign that plays it: one that stands still looks like a photo.
function seen(url) {
  const film = url ? el('video', { src: url, controls: true, playsInline: true, preload: 'auto' }) : el('div', { class: 'blank', textContent: 'This video is not there any more' });
  const box = el('div', { class: 'seen' }, [film]);
  if (url) playSign(film);
  return box;
}

// report: see describeInspection() in src/inspect/index.js. asked: [{ id, name }] that somebody can judge. say(body): sends what they say and
// gives the new report. tools(): shows the free tools that could check more. scenes(): see askScenes() in scenes-part.js. change({ scene, at }): leads to what can be changed in
// a scene of a film that follows a plan, at being the second of the film, or null.
export function reportView({ report: r, asked = [], team = null, mend = 0 }, { say = null, tools = null, scenes = null, change = null } = {}) {
  const found = r.groups.flatMap((g) => g.all.filter((f) => f.state === 'found').map((f) => ({ ...f, by: g.by }))).sort((a, b) => b.stops - a.stops || (b.sure ?? 0) - (a.sure ?? 0));
  const fine = r.groups.flatMap((g) => g.all.filter((f) => f.state === 'fine'));
  const open = r.groups.flatMap((g) => g.all.filter((f) => f.state === 'open'));
  const shut = Math.round(100 - r.of);
  const film = seen(r.url);
  const can = { change, show: r.url && ((at) => { const video = film.querySelector('video'); video.currentTime = Math.max(0, at - 1); video.play().catch(() => {}); film.scrollIntoView({ block: 'nearest' }); }) };
  return el('div', { class: 'inspection' }, [
    el('div', { class: 'inspected' }, [
      film,
      el('div', {}, [
        el('div', { class: 'score' }, [
          el('strong', { class: 'hero', textContent: r.percent === null ? '?' : String(Math.round(r.percent)) }),
          el('div', {}, [
            el('div', {}, [badge(r.band.name, KIND[r.band.id])]),
            hint(r.percent === null ? `Only ${points(r.of)} of 100 points could be checked, too few for a number. It got ${points(r.points)} of those.` : `of 100, counted only for what could be checked: ${points(r.points)} of ${points(r.of)} points.${shut > 0 ? ` Nobody could check the other ${shut}.` : ''}`),
          ]),
        ]),
        ...r.stops.map((s) => el('p', { class: 'warn', textContent: `Does not pass, whatever the points say: ${s.name.toLowerCase()}. ${s.text ?? ''}` })),
        meters(r.parts.map((p) => ({ name: p.name, share: p.points / p.most, open: (p.most - p.of) / p.most, text: p.of > 0 ? `${points(p.points)} of ${points(p.of)}` : 'not checked', title: p.of < p.most ? `${points(p.most - p.of)} of ${points(p.most)} points could not be checked` : '' })), { label: 'Points for each part' }),
        hint('Yellow: points it got. Framed: nobody could check it. The points say how well it is made, never how many people will watch it.'),
        r.asYou !== null && r.asYou !== undefined ? hint(`From how you rated earlier videos, you would probably give it about ${Math.round(r.asYou / 10)} of 10.`) : null,
        r.old ? el('p', { class: 'warn', textContent: 'This was checked by older rules. Check it again before you compare it with others.' }) : null,
      ]),
    ]),
    r.direction ? directionView(r.direction, can) : null,
    el('h3', { textContent: found.length ? `${many(found.length, 'thing')} to look at` : 'Nothing wrong was found' }),
    found.length ? el('ul', { class: 'found' }, found.map((f) => el('li', { class: f.stops ? 'stops' : '' }, [
      el('strong', { textContent: f.name }), ' ', el('span', { class: 'hint', textContent: [howSure(f.sure), f.counted?.bad ? `in tests it found ${f.counted.found} of ${f.counted.bad} real ones, with ${many(f.counted.wrong, 'false alarm')} in ${f.counted.good} good scenes` : f.like ? 'compared with the picture that the clip began with, and nobody has counted yet how often that is right' : ''].filter(Boolean).join(', ') }),
      ...f.items.slice(0, 6).map((i) => told(i, can)),
    ]))) : hint('That is no proof that it is good. Have a look at what nobody could check below.'),
    found.length && !mend && !r.direction ? hint('None of this can be put right by making a scene again. It has to change in the story, the voice or the settings.') : null,
    scenes ? scenesPart(scenes) : null,
    el('details', {}, [
      el('summary', { textContent: `What was looked for and not found (${fine.length})` }),
      el('p', { textContent: fine.map((f) => f.name).join(', ') || 'Nothing.' }),
    ]),
    el('details', {}, [
      el('summary', { textContent: `What nobody could check (${open.length})` }),
      el('ul', { class: 'plain-list' }, open.map((f) => el('li', {}, [el('strong', { textContent: f.name }), f.how ? `: ${f.how}` : '']))),
      open.some((f) => f.tool) ? (tools ? button('See the free tools', tools) : hint('The free tools are in the Autopilot, under "What it can check".')) : null,
    ]),
    el('details', {}, [
      el('summary', { textContent: 'How the points came about' }),
      ...r.criteria.map((p) => el('div', {}, [el('h4', { textContent: `${p.name}: ${p.of ? `${points(p.points)} of ${points(p.of)}` : 'not checked'}` }), el('ul', { class: 'plain-list' }, p.all.map((c) => el('li', { textContent: `${c.name}: ${c.of ? `${points(c.points)} of ${points(c.of)}` : c.why ? 'does not count' : 'not checked'}. ${c.why ?? ''}` })))])),
      hint(`Checking took ${long(r.seconds)}.${r.eyes !== null ? ` Gemma has looked at ${r.eyes} of ${r.scenes} scenes.` : ''}`),
    ]),
    ...(team ? [el('details', {}, [
      el('summary', { textContent: 'What each of the team did' }),
      el('ul', { class: 'team' }, team.map((t) => el('li', {}, [
        el('strong', { textContent: t.name }), ' ', badge({ done: 'Done', wrong: `${many(t.problems.length, 'note')}`, working: 'At work', waiting: 'Not needed yet' }[t.state], t.state === 'wrong' ? 'wrong' : t.state === 'done' ? '' : 'open'),
        hint(`Gets ${t.gets}. Gives ${t.gives}.${t.model ? ` Asks ${t.model}.` : ''}`), ...t.problems.slice(0, 4).map((x) => el('p', { textContent: `${x.at ? `Scene ${x.at}: ` : ''}${x.text}` })),
      ]))),
    ])] : []),
    ...(say ? [yourWord(r.said, asked, say)] : []),
  ].filter(Boolean));
}

// Thumbs, a number, one press for each part, and somebody's own words. Everything can be taken back by pressing it once more.
export function yourWord(said, asked, say) {
  const box = el('section', { class: 'your-word' });
  const failed = el('p', { class: 'warn', role: 'alert', hidden: true });
  const send = async (body) => {
    failed.hidden = true;
    try { said = await say(body); draw(); } catch (err) { failed.textContent = err.message; failed.hidden = false; }
  };
  const press = (label, on, body, title = '') => button(label, () => send(body), { class: `chip${on ? ' yes' : ''}`, 'aria-pressed': String(on), title });
  const words = el('input', { type: 'text', maxLength: 600, placeholder: 'What should be different next time?', 'aria-label': 'Your own words' });
  const is = (id, good) => press(good ? 'Good' : 'Bad', said.parts[id] === good, { parts: { [id]: said.parts[id] === good && !said.heard?.includes(id) ? null : good } }, `${asked.find((a) => a.id === id).name}: ${good ? 'good' : 'bad'}`);
  const parts = (list) => el('div', { class: 'parts-asked' }, list.map(({ id, name }) => el('div', { class: 'between' }, [el('span', { textContent: name }), el('span', { class: 'row tight' }, [is(id, true), is(id, false)])])));
  let unfolded = false;
  function draw() {
    if (document.activeElement !== words) words.value = said.words ?? '';
    box.replaceChildren(...[
      el('h3', { textContent: 'What do you think?' }),
      el('div', { class: 'row' }, [press('\u{1F44D} Good', said.liked === true, { liked: said.liked === true ? null : true }), press('\u{1F44E} Not good', said.liked === false, { liked: said.liked === false ? null : false })]),
      el('div', { class: 'row numbers', role: 'group', 'aria-label': 'From 1 to 10' }, Array.from({ length: 10 }, (_, i) => press(String(i + 1), said.rating === i + 1, { rating: said.rating === i + 1 ? null : i + 1 }))),
      parts(asked.filter((a) => !a.more || a.id in said.parts)),
      asked.some((a) => a.more && !(a.id in said.parts)) ? el('details', { open: unfolded, ontoggle: (e) => { unfolded = e.target.open; } }, [el('summary', { textContent: 'Say more: the camera, the light, the characters and others' }), parts(asked.filter((a) => a.more && !(a.id in said.parts)))]) : null,
      el('div', { class: 'row' }, [words, button('Save my words', () => send({ words: words.value }))]),
      said.heard?.length ? hint(`From your words the app took: ${said.heard.map((id) => `${asked.find((a) => a.id === id)?.name ?? id}: ${said.parts[id] ? 'good' : 'bad'}`).join(', ')}. Press the other button above if that is wrong.`) : null,
      failed, hint('This counts more than anything the app works out itself: it goes into the points, into your taste, and the next videos are made with it.'),
    ].filter(Boolean));
  }
  draw();
  return box;
}

// The same video before somebody has said anything about it: first they watch it and say what they think, and then they see what the app
// thinks. So their word is their own, and the app can be measured by it. show(): shows the report.
export function askFirst({ report: r, asked = [] }, { say, show }) {
  return el('div', { class: 'inspected' }, [
    seen(r.url),
    el('div', {}, [yourWord(r.said, asked, say), el('div', { class: 'row' }, [button('Show what the app thinks', show), hint('Say what you think first. Then the app can learn how far off it is.')])]),
  ]);
}

// The window for one video. load() gives what is there now, act(what) starts the check or the repair, say(body) sends an opinion.
export function reportWindow(box, { title, load, act, say, scenes, change = null }) {
  let timer = null;
  let was = '';
  const body = el('div');
  const failed = el('p', { class: 'warn', role: 'alert', hidden: true });
  const go = (what, more) => async () => { failed.hidden = true; try { show(await act(what, more)); } catch (err) { failed.textContent = err.message; failed.hidden = false; } };
  function show(now) {
    const { report, job, can, mend, later, long: may, speaks } = now;
    const state = JSON.stringify([report?.id, report?.said, report?.percent, job?.id, job?.state, job?.note, job?.at, can, speaks]);
    if (state === was) return;
    was = state;
    const working = job && ['working', 'waiting'].includes(job.state);
    body.replaceChildren(...[
      working ? el('p', { class: 'banner', role: 'status', textContent: `${job.kindName}: ${job.note ?? (job.state === 'waiting' ? 'waits for its turn' : 'at work')}${job.left ? `. ${upper(long(job.left))} left.` : ''}` }) : null,
      !can ? hint('There is no finished video to check yet.') : null,
      can && !report && !working ? el('div', { class: 'row' }, [button('Check this video', go('inspect'), { class: 'primary big' }), hint('More than 30 checks. Nothing in the video is changed, and it costs nothing.')]) : null,
      report && !working ? el('div', { class: 'row' }, [
        mend ? button(`Repair ${many(mend, 'scene')}`, go('repair'), { class: 'primary' }) : null, button('Check it again', go('inspect')),
        ...(!later || !may ? [] : speaks ? [button(`Make the whole video, spoken by ${speaks.name}`, go('whole', { voice: true })), button('Make it with the free voice', go('whole', { voice: false }))] : [button('Make the whole video', go('whole'))]),
      ].filter(Boolean)) : null,
      report && !working && later && may && speaks ? hint(`${speaks.name} takes about ${speaks.credits} of the credits that your ElevenLabs plan includes, and no money. With the free voice, that one says the whole video.`) : null,
      report && !working && mend ? hint('A repair makes only the faulty scenes again, at most three times each. Scenes that you kept are never touched, and the version from before stays.') : null,
      later && !may ? hint(`This is a test with the beginning of the story. ${many(later, 'scene')} more ${later === 1 ? 'is' : 'are'} written, and longer videos are switched off in the Autopilot.`) : null,
      report ? reportView(now, { scenes, change: change && ((item) => { box.close(); change(item); }), say: async (what) => { const next = await say(what); was = ''; show(next); return next.report.said; } }) : null,
    ].filter(Boolean));
  }
  const look = async () => { try { show(await load()); } catch (err) { failed.textContent = err.message; failed.hidden = false; } };
  box.replaceChildren(el('div', { class: 'between' }, [el('h2', { textContent: `Check: ${title}` }), button('Close', () => box.close(), { class: 'quiet' })]), failed, body);
  box.showModal();
  look();
  timer = setInterval(look, 2500);
  box.addEventListener('close', () => clearInterval(timer), { once: true });
}
