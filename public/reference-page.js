// The reference manager of Cinematic Gaming Nostalgia: the pictures that all scenes are made from, waiting for a yes, and for every
// scene what the picture model really gets. It shows the app's own plan (src/plan.js), so nothing is sent that isn't seen here.
import { el, pick } from './dom.js';
import { compare } from './compare.js';
import { comparedPanel, saveCompared, saveReport, testPanel } from './test-picture.js';

const BY = { you: 'yours', app: 'by the app' };
const DETAIL = [['best', 'Largest pictures, slowest'], ['balanced', 'Balanced'], ['fast', 'Fewest and smallest, fastest']];
const CHOOSE = {
  place: 'Tap the picture with the best place and light.',
  hero: 'Tap the face of the character you want, in the picture where it looks best.',
};

//   project()          the open video
//   api, base, safely, take, flush, changed, pickFile, startWork   as in app.js
//   canMake()          whether the AI tools are ready
export function referencePage(box, { project, api, base, safely, take, flush, changed, pickFile, startWork, canMake, run = () => null }) {
  let plan = null;
  let known = ''; // what the plan was asked for
  let shown = '';
  let choosing = null; // 'place' or 'hero', while one of the made pictures is chosen for it
  let testing = null; // the scene that is tried out alone
  let busy = false;
  const scenes = new Map(); // id -> function that draws what a scene gets
  const src = (file) => `/files/${project().id}/media/${file}`;
  const send = (path, body, method = 'POST') => safely(async () => {
    await flush();
    const saved = await api(`${base()}${path}`, { method, body });
    project().round = saved.round;
    choosing = null;
    take(saved);
  });

  // Asks for the plan again when something that counts for it was saved.
  async function saved(p) {
    if (p.options.kind !== 'nostalgia' || !p.scenes.length) { plan = null; return; }
    const now = JSON.stringify([p.id, p.scenes.map((s) => [s.id, s.visual, s.prompt, s.refs, s.follows]), p.uses, p.options, p.masters, p.parts, p.prompts, p.waiting, p.compared, p.scenes.map((s) => p.shots[s.id]?.picture)]);
    if (now === known) return;
    if (known.slice(0, 40) !== now.slice(0, 40)) { plan = null; testing = null; }
    known = now;
    const answer = await api(`/api/projects/${p.id}/plan`);
    if (known !== now) return;
    plan = answer;
    draw();
  }

  const thumb = (r) => el('figure', { class: `sent ${r.by}` }, [
    r.url ? el('a', { href: r.url, target: '_blank' }, [el('img', { src: r.url, alt: r.name })]) : el('div', { class: 'none', textContent: r.file === 'later' ? 'From the step before' : 'Made first' }),
    el('figcaption', { textContent: `${r.where ? `${r.where[0].toUpperCase()}${r.where.slice(1)}: ` : ''}${r.name}` }), el('span', { class: 'by', textContent: BY[r.by] }),
  ]);
  const checksOf = (checks) => checks.map((c) => el('p', { class: c.level === 'warn' ? 'warn' : 'hint', textContent: c.text }));

  // Words that somebody can change. Saved with a button, because they decide about a picture that takes minutes.
  function words({ text, own, save, reset, note }) {
    const area = el('textarea', { value: text, rows: 8, maxLength: 4000, 'aria-label': 'Text for the picture model' });
    const keep = el('button', { type: 'button', textContent: 'Use my words', disabled: true, onclick: () => save(area.value) });
    area.addEventListener('input', () => { keep.disabled = busy || area.value.trim() === text.trim() || !area.value.trim(); });
    return [area, el('div', { class: 'row' }, [keep, ...(own ? [el('button', { type: 'button', textContent: 'Back to the app\'s words', disabled: busy, onclick: reset })] : [])]), el('p', { class: 'hint', textContent: note })];
  }

  // ---------- The shared pictures ----------
  function partCard(part) {
    const { now } = part;
    const at = part.versions.findIndex((v) => v.file === now?.file);
    const go = (i) => send(`/parts/${part.name}/version`, { file: part.versions[i].file });
    const mine = part.steps.find((s) => s.yours) ?? part.steps.at(-1); // the step whose words can be changed
    const originals = part.steps.flatMap((s) => s.refs).filter((r) => r.url && r.by === 'you');
    return el('div', { class: 'master' }, [
      el('strong', { textContent: part.title }),
      now ? el('img', { src: now.url, alt: part.title }) : el('div', { class: 'none', textContent: 'Not made yet' }),
      el('span', { class: 'hint', textContent: now?.own ? 'Your own picture' : now?.approved ? 'You said yes' : now ? 'Waiting for your yes' : 'Made first, then you decide' }),
      ...(part.versions.length > 1 ? [el('div', { class: 'row tight' }, [
        el('button', { class: 'quiet', textContent: '‹', 'aria-label': 'Earlier version', disabled: busy || at < 1, onclick: () => go(at - 1)() }),
        el('span', { class: 'hint', textContent: at < 0 ? 'Older ones' : `${at + 1} of ${part.versions.length}` }),
        el('button', { class: 'quiet', textContent: '›', 'aria-label': 'Later version', disabled: busy || at === part.versions.length - 1, onclick: () => go(at < 0 ? part.versions.length - 1 : at + 1)() }),
      ])] : []),
      ...checksOf(now?.checks ?? []),
      ...(now && originals.length ? [el('button', { textContent: 'Compare with yours', onclick: () => compare([{ title: part.title, picture: now.url, refs: originals, checks: now.checks }]) })] : []),
      ...(now ? [el('button', { textContent: now.own ? 'Let the app make one' : 'Make another one', disabled: busy || !canMake(), onclick: () => send(`/parts/${part.name}/again`, {})() })] : []),
      ...(part.kind === 'place' ? [el('button', { textContent: 'Use my own picture', disabled: busy, onclick: () => pickFile('image/*', async (file) => { await flush(); take(await api(`${base()}/parts/${part.name}/picture`, { method: 'POST', raw: file, type: file.type })); }) })] : []),
      ...(part.kind !== 'hand' ? [choose(part.kind)] : []),
      ...(mine ? [el('details', {}, [
        el('summary', { textContent: 'What the model gets' }),
        ...part.steps.flatMap((s, i) => [
          ...(part.steps.length > 1 ? [el('strong', { textContent: `${i + 1}. ${s.says}` })] : []), ...(s.refs.length ? [el('div', { class: 'sents' }, s.refs.map(thumb))] : []),
          ...(s !== mine ? [el('p', { class: 'hint', textContent: s.prompt })] : words({
            text: mine.prompt, own: part.changed, save: (prompt) => send(`/parts/${part.kind}`, { prompt }, 'PUT')(), reset: () => send(`/parts/${part.kind}`, { prompt: '' }, 'PUT')(),
            note: 'With other words, this picture is made again the next time you make pictures.',
          })),
        ]),
      ])] : []),
    ]);
  }
  const madePictures = () => project().scenes.flatMap((scene, i) => (project().shots[scene.id]?.pictures || []).map((v, n, list) => ({ file: v.file, name: `Picture ${i + 1}${list.length > 1 ? `, version ${n + 1}` : ''}` })));
  function choose(kind) {
    const set = project().masters?.[kind];
    if (!madePictures().length && !set) return null;
    return el('span', { class: 'row tight' }, [
      el('button', { class: 'text', textContent: set ? 'Choose another scene for it' : 'Take it from a scene I like', disabled: busy, onclick: () => { choosing = choosing === kind ? null : kind; draw(true); } }),
      ...(set ? [el('button', { class: 'text', textContent: 'Stop copying that scene', disabled: busy, onclick: () => send(`/masters/${kind}`, undefined, 'DELETE')() })] : []),
    ]);
  }

  // The hero without a redrawn picture: the uploads themselves are what counts.
  function heroCard() {
    const star = (project().uses ?? []).find((u) => u.type === 'character');
    if (!star || plan.parts.some((p) => p.kind === 'hero')) return null;
    return el('div', { class: 'master' }, [
      el('strong', { textContent: 'Character' }),
      el('img', { src: src(star.pictures[0]), alt: star.name, class: 'whole' }),
      el('span', { class: 'hint', textContent: `Your own pictures of ${star.name} go straight into every scene. Nothing is redrawn first.` }),
      choose('hero'),
    ]);
  }

  // A vehicle stands in the place, so its picture goes along there and not with every scene.
  const carCards = () => (project().uses ?? []).filter((u) => u.type === 'vehicle' && u.pictures?.length && plan.parts.some((p) => p.steps.some((s) => s.refs.some((r) => r.by === 'you' && r.name === u.name)))).map((u) => el('div', { class: 'master' }, [
    el('strong', { textContent: u.name }), el('img', { src: src(u.pictures[0]), alt: u.name, class: 'whole' }),
    el('span', { class: 'hint', textContent: `Your own picture of ${u.name} goes into the picture of the place, and from there into every scene.` }),
  ]));

  const option = (key, label, hint) => el('div', {}, [
    el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: project().options[key] === true || (key !== 'redraw' && project().options[key] !== false), onchange: (e) => { project().options[key] = e.target.checked; changed(); } }), label]),
    el('p', { class: 'hint', textContent: hint }),
  ]);
  function settings() {
    const { options } = project();
    const forced = plan.parts.some((p) => p.kind === 'hero') && !options.redraw;
    return el('details', {}, [
      el('summary', { textContent: 'More control' }),
      option('approve', 'Ask me before the scenes are made', 'The app stops after the shared pictures, so that nothing is made from a wrong one.'),
      option('guided', 'Use the ready-made handover story', 'For stories in which you bring something. Off: the writer follows only your idea. To decide every scene yourself, write "Scene 1: … Scene 2: …" when you start a video. Counts when shots are written.'),
      forced ? el('p', { class: 'hint', textContent: 'The character is redrawn first, because you chose a scene for it, because there is no picture of it, or because it is marked as a real person.' })
        : option('redraw', 'Redraw the character once before the scenes', 'Off: your pictures are copied directly. On: one more picture is made from them, and both go along.'),
      pick('How the pictures are made', { '': plan.ways.map((w) => [w.id, `${w.title}. ${w.about}`]) }, options.way ?? 'plain', (v) => { options.way = v; changed(); }),
      pick('How much the model copies from', { '': DETAIL }, options.detail ?? 'balanced', (v) => { options.detail = v; changed(); }),
      el('label', {}, ['Seed for every picture and clip (empty: a new one each time)', el('input', { type: 'number', min: 0, max: 2147483647, value: options.seed ?? '', placeholder: 'For example 1234', onchange: (e) => { options.seed = e.target.value === '' ? null : Number(e.target.value); changed(); } })]),
      el('p', { class: 'hint', textContent: 'The same seed, words and pictures give the same result again.' }),
    ]);
  }

  // ---------- One scene to try things out ----------
  // Copies the person's own pictures at their largest, with a seed that stays.
  async function setUp(id) {
    const p = project();
    Object.assign(p.options, { detail: 'best', redraw: false, approve: true });
    // Older videos, and those with a single scene, have no shared place. The hero would stand in a copy of the pictures instead.
    if (plan.scenes.find((x) => x.id === id).refs[0]?.role !== 'place') p.options.place = true;
    p.scenes.find((s) => s.id === id).seed ??= p.options.seed ?? Math.floor(Math.random() * 1e6);
    changed();
    await flush();
    // A character taken from a finished scene is a redrawn one.
    if (p.masters?.hero) await send('/masters/hero', undefined, 'DELETE')();
  }
  // The scene that shows the most: every picture, and the can in the viewer's hand.
  const fullest = () => {
    const shows = (x) => x.refs.length + (x.dropped.some((d) => /^The can in your hand/.test(d.why)) ? 2 : 0);
    return plan.scenes.reduce((most, x) => (shows(x) > shows(most) ? x : most)).id;
  };
  const openTest = safely(async (id = fullest()) => {
    testing = id;
    await setUp(id);
    draw(true);
  });
  // The same scene in every way the app knows, with one press.
  const compareWays = safely(async (id = fullest()) => {
    testing = null;
    await setUp(id);
    await startWork({ kind: 'picture', sceneId: id, ask: true, compare: true });
  });
  function compared() {
    const p = project();
    const at = p.scenes.findIndex((s) => s.id === p.compared?.sceneId);
    if (at < 0 || !p.compared.ways.length) return null;
    const scene = p.scenes[at];
    const ways = p.compared.ways.filter((w) => w.title && (w.file || w.error)).map((w) => {
      // The chosen one is the picture of its scene now, with the can laid in anew, so that one is shown and not the first version of it.
      const now = p.shots[scene.id];
      const same = w.id === p.compared.chosen && now?.picture && now.made?.picture?.seed === w.made?.seed && now.made.picture.prompt === w.made.prompt;
      return { ...w, picture: same ? now.picture : w.file && src(w.file), checks: same ? now.checks : w.checks };
    });
    const refs = [...new Map(ways.flatMap((w) => w.made?.sent ?? []).filter((r) => r.by === 'you').map((r) => [r.file, { ...r, url: src(r.file) }])).values()];
    return comparedPanel({
      title: `Scene ${at + 1}: ${scene.title}`, ways, busy, now: p.compared.chosen,
      keeps: !p.compared.chosen && !!p.shots[scene.id]?.picture,
      // The scenes that don't have a picture made this way yet.
      others: p.compared.chosen && p.shots[scene.id]?.picture ? p.scenes.filter((s) => !p.shots[s.id]?.picture).length : 0,
      go: async () => {
        // Like this one, so in its place too. Scenes that don't carry on from each other would each get a place of their own.
        if (at === 0) { p.options.place = true; changed(); }
        await startWork({ kind: 'pictures' });
        box.querySelector('.now')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      },
      // Why nothing is happening, or what is, right where the button is.
      asks: plan.parts.some((x) => x.asks && !(at === 0 && x.kind === 'place' && x.name !== `place-${scene.id.replaceAll('-', '').slice(0, 8)}`)),
      show: () => box.scrollIntoView({ block: 'start', behavior: 'smooth' }),
      step: busy ? run()?.step : '',
      trouble: !busy && run()?.status === 'failed' ? run().error : '',
      look: (n) => compare(ways.filter((w) => w.file).map((w) => ({ title: w.title, picture: w.picture, refs, checks: w.checks })), n),
      use: safely(async (id) => { p.options.way = ways.find((w) => w.id === id).way; await send('/way', { id })(); }),
      save: safely(() => saveCompared({ title: `${p.title || 'My video'}, scene ${at + 1}`, ways, refs })),
    });
  }
  function test() {
    const p = project();
    if (!p.scenes.some((s) => s.id === testing)) return null;
    const s = p.scenes.find((x) => x.id === testing);
    const state = p.shots[testing] ?? {};
    const made = state.made?.picture;
    const sent = (made?.sent ?? []).map((r) => ({ ...r, url: src(r.file) }));
    const info = plan.scenes.find((x) => x.id === testing);
    return testPanel({
      picks: info ? picksOf(s, info, setIn(s)) : [],
      scenes: p.scenes.map((x, i) => { const info = plan.scenes.find((y) => y.id === x.id); return { s: x, i, refs: info?.refs ?? [], left: info?.left ?? [] }; }),
      at: testing, picture: state.picture, busy, ready: canMake(), asks: plan.parts.some((x) => x.asks), thumb, forced: plan.parts.some((x) => x.kind === 'hero'), report: made, changed,
      use: (id) => openTest(id), close: () => { testing = null; draw(true); },
      start: () => startWork({ kind: 'picture', sceneId: testing, ask: true }),
      compare: () => compare([{ title: s.title, picture: state.picture, refs: refsOf(s), checks: state.checks }]),
      save: safely(() => saveReport({ title: `Test picture: ${s.title}`, name: `Test picture, seed ${made.seed}`, picture: state.picture, sent, made })),
    });
  }

  function draw(force) {
    const p = project();
    box.hidden = !plan || !p?.scenes.length;
    if (box.hidden) return;
    const now = JSON.stringify([known, plan, busy, p.compared && [run()?.status, run()?.step, run()?.error], choosing, canMake(), p.options.way, p.options.approve, p.options.redraw, testing, testing && [p.scenes.find((s) => s.id === testing)?.seed, p.shots[testing]?.picture, p.shots[testing]?.made?.picture]]);
    if (now === shown && !force) return;
    shown = now;
    const asks = plan.parts.filter((x) => x.asks);
    const parts = [...plan.parts.map(partCard), heroCard(), ...carCards()].filter(Boolean);
    const ready = p.scenes.map((s, i) => ({ s, i })).filter(({ s }) => p.shots[s.id]?.picture);
    box.classList.toggle('asks', asks.length > 0 && !busy);
    box.replaceChildren(
      el('h2', { textContent: asks.length && !busy ? 'Are these right?' : 'What every scene is made from' }),
      el('p', { class: 'hint', textContent: asks.length && !busy ? 'Every scene copies them, so look closely now. Change or replace one before you go on.' : parts.length ? 'Made once and used in all scenes, so that the place, the light and the character stay the same.' : 'This video has only one scene, so it needs no shared pictures.' }),
      ...plan.missing.map((text) => el('p', { class: 'warn', textContent: text })),
      ...(plan.limit < 4 ? [el('p', { class: 'warn', textContent: 'The AI engine is still open from before the update and takes only two pictures at once. Restart your Mac to use all four.' })] : []),
      ...(parts.length ? [el('div', { class: 'masters' }, parts)] : []),
      ...(choosing ? [
        el('p', { textContent: CHOOSE[choosing] }),
        el('div', { class: 'choices' }, madePictures().map(({ file, name }) => el('button', {
          'aria-label': name,
          onclick: (e) => {
            const r = e.currentTarget.querySelector('img').getBoundingClientRect();
            // Without a mouse or finger, the middle of the picture is meant.
            const [x, y] = e.detail ? [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] : [0.5, 0.5];
            send(`/masters/${choosing}`, { file, x, y })();
          },
        }, [el('img', { src: src(file), alt: '' }), el('span', { textContent: name })]))),
      ] : []),
      el('div', { class: 'row' }, [
        ...(asks.length ? [el('button', { class: 'primary big', textContent: plan.waiting?.kind === 'video' ? (p.inOneTake && !p.oneTake ? 'Yes, make the first picture' : 'Yes, make my video') : plan.waiting?.compare ? 'Yes, compare the settings' : plan.waiting?.ask ? 'Yes, make the test picture' : plan.waiting?.sceneId ? 'Yes, go on with this scene' : 'Yes, make the scenes', disabled: busy || !canMake(), onclick: async () => {
          await send('/parts/approve', {})();
          if (!plan?.waiting) startWork({ kind: 'pictures' });
        } })] : []),
        ...(ready.length ? [
          el('button', { textContent: 'Compare all scenes side by side', onclick: () => compare(ready.map(({ s, i }) => ({ title: `Scene ${i + 1}: ${s.title}`, picture: p.shots[s.id].picture, refs: refsOf(s), checks: p.shots[s.id].checks }))) }),
          ...(asks.length ? [] : [el('button', { textContent: 'Make all scenes new', disabled: busy || !canMake(), onclick: send('/new-pictures', {}) })]),
        ] : []),
      ]),
      ...(ready.length && !asks.length ? [el('p', { class: 'hint', textContent: 'Only pictures are made. Your words stay, nothing moves until you say so, and the pictures from before stay as older versions.' })] : []),
      ...[compared()].filter(Boolean),
      ...(testing ? [test()].filter(Boolean) : asks.length ? [] : [el('div', { class: 'row' }, [
        el('button', { class: p.compared || p.oneTake ? '' : 'primary', textContent: p.compared ? 'Compare the settings again' : 'Compare the settings on one scene', disabled: busy || !canMake(), onclick: () => compareWays(p.compared?.sceneId) }),
        el('button', { textContent: 'Make one test picture', disabled: busy || !canMake(), onclick: () => openTest() }),
      ])]),
      settings(),
    );
    for (const update of scenes.values()) update();
  }

  // What a finished picture really copied, or what is planned when it is older than that record.
  const refsOf = (scene) => {
    const made = project().shots[scene.id]?.made?.picture?.sent;
    const planned = plan?.scenes.find((s) => s.id === scene.id)?.refs ?? [];
    return (made ? made.map((r) => ({ ...r, url: src(r.file) })) : planned).filter((r) => r.url && r.role !== 'place' && r.role !== 'guide');
  };

  const setIn = (s) => (change) => { Object.assign(s, change); for (const [k, v] of Object.entries(change)) if (v === undefined) delete s[k]; changed(); };
  // The person's own pictures, to put into a scene or take out of it.
  function picksOf(s, info, set) {
    const mine = (project().uses ?? []).filter((u) => !u.person && !['place', 'style'].includes(u.type));
    if (!mine.length) return [];
    const used = new Set(info.refs.map((r) => r.file));
    const toggle = (file) => {
      const own = mine.flatMap((u) => u.pictures);
      const list = s.refs ?? info.refs.map((r) => r.file).filter((f) => own.includes(f));
      if (!list.includes(file) && list.length >= 3) return alert('A scene can copy three of your pictures, besides the place. Take one out first.');
      set({ refs: list.includes(file) ? list.filter((f) => f !== file) : [...list, file] });
    };
    return [el('details', { open: info.chosen }, [
      el('summary', { textContent: 'Choose the pictures yourself' }),
      el('div', { class: 'picks' }, mine.flatMap((u) => u.pictures.map((file, i) => el('button', {
        type: 'button', class: used.has(file) ? 'on' : '', 'aria-pressed': String(used.has(file)), 'aria-label': `${u.name}, picture ${i + 1}`, disabled: busy, onclick: () => toggle(file),
      }, [el('img', { src: src(file), alt: '' }), el('span', { textContent: u.name })])))),
      ...(info.chosen ? [el('button', { class: 'text', textContent: 'Let the app choose again', onclick: () => set({ refs: undefined }) })] : []),
    ])];
  }

  // ---------- One scene ----------
  // Returns the parts of a scene's card: { box, checks }.
  function scene(s) {
    const inside = el('details', { class: 'gets' });
    const checks = el('div', {});
    let last = '';
    const update = () => {
      const state = project().shots[s.id] ?? {};
      const info = plan?.scenes.find((x) => x.id === s.id);
      const now = JSON.stringify([info, state.checks, state.picture, busy, project().uses]);
      if (now === last) return;
      last = now;
      checks.replaceChildren(...(state.picture ? [
        ...checksOf(state.checks ?? []),
        ...(refsOf(s).length ? [el('button', { textContent: 'Compare with yours', onclick: () => compare([{ title: s.title, picture: state.picture, refs: refsOf(s), checks: state.checks }]) })] : []),
      ] : []));
      inside.hidden = !info;
      if (!info) return;
      const set = setIn(s);
      inside.replaceChildren(
        el('summary', { textContent: `What the model gets: ${info.refs.length} ${info.refs.length === 1 ? 'picture' : 'pictures'}${info.changed ? ' and your own words' : ''}` }),
        el('div', { class: 'sents' }, info.refs.map(thumb)),
        ...(info.left.length ? [el('p', { class: 'hint', textContent: `Not sent: ${info.left.map((l) => `${l.name}. ${l.why}`).join(' ')}` })] : []),
        ...picksOf(s, info, set),
        el('details', {}, [
          el('summary', { textContent: 'The exact words' }),
          ...(info.changed ? [el('p', { class: 'hint', textContent: 'These are your own words. They are sent exactly like this.' })] : [
            el('p', { class: 'hint', textContent: 'Dark: your description. Grey: added by the app. Point at a part to see why.' }),
            el('p', { class: 'pieces' }, info.pieces.map((x) => el('span', { class: x.by, title: x.why ?? 'Your description. HERO becomes "the cartoon hero", and names become what they are, because the model paints names as writing.', textContent: `${x.text} ` }))),
          ]),
          ...(info.dropped.length ? [el('p', { class: 'hint', textContent: 'Left out of your description:' }), el('ul', { class: 'hint' }, info.dropped.map((d) => el('li', { textContent: `"${d.text}" ${d.why}` })))] : []),
          ...(info.long ? [el('p', { class: 'warn', textContent: 'This is longer than the model reads. Its end is ignored.' })] : []),
          el('details', { open: info.changed }, [
            el('summary', { textContent: 'Write it myself' }),
            ...words({ text: info.prompt, own: info.changed, save: (prompt) => set({ prompt }), reset: () => set({ prompt: undefined }), note: 'Your words are sent as they are, without any change by the app. The pictures above still go along.' }),
          ]),
        ]),
        el('label', {}, ['Seed for this scene (empty: a new one each time)', el('input', { type: 'number', min: 0, max: 2147483647, value: s.seed ?? '', onchange: (e) => set({ seed: e.target.value === '' ? undefined : Number(e.target.value) }) })]),
      );
    };
    scenes.set(s.id, update);
    update();
    return { box: inside, checks, update };
  }

  return {
    saved: (p) => { saved(p).catch((err) => { known = ''; console.error(err); }); },
    refresh: (nowBusy) => { busy = nowBusy; draw(); },
    scene,
    seedOf: (s, seed) => { s.seed = seed; changed(); },
    clear: () => scenes.clear(),
  };
}
