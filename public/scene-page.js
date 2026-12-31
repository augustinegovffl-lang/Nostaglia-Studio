// The scene editor: every scene starts from a picture, and lists say how the character acts, how the viewer moves and when the
// words are heard. One scene is open at a time, under a strip with all of them.
import { el, pick } from './dom.js';
import { voiceGroups } from './mode-page.js';
import { wayOfUsed } from './ways-page.js';
import { beginsAs, BODIES, CAMERAS, EYES, FACES, goesOnAs, guessSeconds, HANDS, LIGHTINGS, MOMENTS, reactionAt, readDirection, STARTS, STRENGTHS, SWAYS, voiceAt, WHENS } from './scene-words.js';

const SEAN = '*narrator';
const names = (list) => ({ '': Object.entries(list).map(([id, c]) => [id, c.label ?? c]) });
const round = (n) => `${Math.round(n * 10) / 10} s`;

// Everything the editor needs from the page:
//   project(), busy(), working(), ready()      the open video, whether something is being made, what, and whether the AI tools are there
//   api, base, safely, changed, take, flush, pickFile, startWork, reloadLibrary
//   parts: { change, versions, recipe, voice }         the same pieces that other videos use
//   voices(), looks()
export function sceneEditor({ people, strip, box, world }, page) {
  const { project, api, base, safely, changed, take, flush, pickFile, startWork, parts } = page;
  let open = null; // id of the open scene
  let update = () => {};
  let shownStrip = '';
  let shownPeople = '';
  let sound = null;
  let motions = []; // the movements to choose from, with the ways in which each can be followed
  const loadMotions = async () => { motions = (await api('/api/move/motions?ways=1')); };

  const stateOf = (scene) => project().shots?.[scene.id] || {};
  const now = () => project().scenes.find((s) => s.id === open) || project().scenes[0];
  const go = (id) => { open = id; draw(); };

  // ---------- Who is in it ----------
  function drawPeople() {
    const uses = project().uses || [];
    const key = JSON.stringify([project().id, uses]);
    if (key === shownPeople) return;
    shownPeople = key;
    const name = el('input', { maxLength: 40, placeholder: 'Its name, such as Moss', 'aria-label': 'Name of the new character' });
    const input = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    const add = el('button', { textContent: 'Choose its pictures', onclick: () => (name.value.trim() ? input.click() : name.focus()) });
    input.addEventListener('change', safely(async () => {
      const files = [...input.files].slice(0, 8);
      if (!files.length) return;
      add.disabled = true;
      const made = await api('/api/library', { method: 'POST', body: { type: 'character', name: name.value } }).finally(() => { add.disabled = false; });
      try {
        for (const file of files) await api(`/api/library/${made.id}/pictures`, { method: 'POST', raw: file, type: file.type || 'image/png' });
        await flush();
        const saved = await api(`${base()}/uses/${made.id}`, { method: 'PUT', body: {} });
        project().uses = saved.uses;
        take(saved);
      } catch (err) {
        await api(`/api/library/${made.id}`, { method: 'DELETE', body: {} }).catch(() => {});
        throw err;
      } finally {
        await page.reloadLibrary();
      }
      draw();
    }));
    people.replaceChildren(
      el('h2', { textContent: uses.length ? 'Who is in it' : 'Who do you meet?' }),
      ...uses.map((u) => el('div', { class: 'who' }, [
        el('strong', { textContent: u.name }),
        el('div', { class: 'thumbs' }, u.pictures.map((file) => el('a', { href: `/files/${project().id}/media/${file}`, target: '_blank' }, [el('img', { src: `/files/${project().id}/media/${file}`, alt: u.name })]))),
        u.how ? wayOfUsed(u, safely(async (what) => {
          await flush();
          const saved = await api(`${base()}/approval/ways`, { method: 'PUT', body: { of: u.id, ...what } });
          project().uses = saved.uses;
          take(saved);
          draw();
        })) : null,
      ])),
      el('p', { class: 'hint', textContent: uses.length ? 'Every new picture is copied from these, never from an earlier scene, so everyone stays the same.' : 'Add 1 to 8 pictures of one character. Front, side, back and the face work best.' }),
      el('div', { class: 'row change' }, [name, add, input]),
    );
  }

  // ---------- All scenes ----------
  function drawStrip() {
    const { scenes } = project();
    const working = page.working();
    const key = JSON.stringify([open, working, scenes.map((s) => [s.id, s.title, stateOf(s).picture, stateOf(s).oldPicture, stateOf(s).ready, s.start])]);
    if (key === shownStrip) return;
    shownStrip = key;
    strip.replaceChildren(...scenes.map((s, i) => {
      const state = stateOf(s);
      const src = state.picture || state.oldPicture;
      return el('button', { class: s === now() ? 'tile open' : 'tile', 'aria-pressed': s === now(), onclick: () => go(s.id) }, [
        src ? el('img', { src, alt: '', class: state.picture ? '' : 'old' }) : el('span', { class: 'blank', textContent: s.start === 'follow' ? 'Carries on' : 'No picture yet' }),
        el('span', { class: 'tile-name', textContent: `${i + 1}. ${s.title}` }),
        el('span', { class: 'hint', textContent: working?.sceneId === s.id ? 'Being made' : state.ready ? 'Finished' : state.picture ? 'Has a picture' : ' ' }),
      ]);
    }), el('button', { class: 'tile add', onclick: addScene }, [el('span', { class: 'blank', textContent: '+' }), el('span', { class: 'tile-name', textContent: 'Add a scene' })]));
  }
  function addScene() {
    const { scenes } = project();
    if (scenes.length >= 40) return alert('A video can have at most 40 scenes.');
    const last = scenes.at(-1);
    const id = crypto.randomUUID();
    // The next scene goes on where the last one stopped, in the same mood.
    scenes.push({ id, title: `Scene ${scenes.length + 1}`, narration: '', visual: '', motion: '', start: last ? 'follow' : 'mine', follows: !!last, still: false, durationSec: 5,
      direct: { ...(last ? goesOnAs(last.direct, project().uses) : beginsAs(project().uses)), who: last?.direct.who || '', elsewhere: false, at: null, nudge: 0 } });
    changed();
    go(id);
  }
  function moveScene(scene, by) {
    const { scenes } = project();
    const i = scenes.indexOf(scene);
    [scenes[i], scenes[i + by]] = [scenes[i + by], scenes[i]];
    changed();
    draw();
  }

  // ---------- The open scene ----------
  function drawScene() {
    stopSound();
    const scene = now();
    if (!scene) { box.replaceChildren(); update = () => {}; return; }
    open = scene.id;
    const d = scene.direct;
    const at = project().scenes.indexOf(scene);
    const media = el('div', { class: 'media' });
    const versions = el('div', { class: 'versions' });
    const recipes = el('div', { class: 'recipe' });
    const line = el('div', { class: 'timeline', role: 'img' });
    const lineText = el('p', { class: 'hint' });
    const change = parts.change(() => scene, { moves: () => !!stateOf(scene).clip });
    const run = (body) => startWork({ sceneId: scene.id, ...body });
    const make = el('button', { class: 'primary big', onclick: () => run({ kind: 'clip' }) });
    const another = el('button', { textContent: 'Try 3 other pictures', onclick: () => run({ kind: 'picture', tries: 3 }) });
    const onlyPicture = el('button', { textContent: 'Only the picture', onclick: () => run({ kind: 'picture' }) });
    const match = el('button', { textContent: 'Fix how the character looks', title: 'Redraws only the character in this picture, exactly as in your pictures', onclick: () => run({ kind: 'picture', match: true }) });
    const together = el('button', { textContent: 'Play it with the words', onclick: playTogether });
    const why = el('p', { class: 'hint' });

    const edit = (key) => (e) => { scene[key] = e.target.value; changed(); update(); };
    const area = (label, key, rows, placeholder, max = 900) => el('label', {}, [label, el('textarea', { value: scene[key], rows, maxLength: max, placeholder, oninput: edit(key) })]);

    // Lists that also change by themselves when somebody describes the scene or presses a moment.
    const lists = [];
    const list = (label, key, choices) => {
      const node = pick(label, choices, d[key], (v) => { d[key] = v; changed(); update(); });
      lists.push([key, node.querySelector('select')]);
      return node;
    };
    const set = (choices) => {
      Object.assign(d, choices);
      for (const [key, select] of lists) select.value = d[key];
      changed();
      update();
    };

    let reading = null;
    const says = el('textarea', { value: scene.motion, rows: 3, maxLength: 900, placeholder: 'He looks sad, then he slowly smiles and takes my hand while I kneel down', oninput: (e) => {
      scene.motion = e.target.value;
      changed();
      clearTimeout(reading);
      reading = setTimeout(() => set(readDirection(scene.motion)), 400);
    } });

    // Where the first picture comes from.
    const begin = el('div', { class: 'begin' });
    const visual = area('Describe the picture: the place, and where everyone is', 'visual', 3, 'Moss sits on a wooden bench at an old bus stop between tall ferns, three metres away');
    const upload = () => pickFile('image/*', async (file) => {
      await flush();
      const saved = await api(`${base()}/shots/${scene.id}/base`, { method: 'POST', raw: file, type: file.type || 'image/png' });
      const fresh = saved.scenes.find((s) => s.id === scene.id);
      Object.assign(scene, { start: fresh.start, follows: fresh.follows });
      take(saved);
      drawScene();
    });
    const starts = Object.entries(STARTS).filter(([id]) => id !== 'follow' || at > 0).map(([id, label]) => el('label', { class: 'tick' }, [
      el('input', { type: 'radio', name: 'start', value: id, checked: scene.start === id, onchange: () => { scene.start = id; scene.follows = id === 'follow'; changed(); update(); } }), label]));
    let shownBegin = '';
    const drawBegin = () => {
      const { base: own } = stateOf(scene);
      const wants = ['mine', 'blend'].includes(scene.start);
      visual.hidden = ['mine', 'follow'].includes(scene.start);
      const key = JSON.stringify([wants, own]);
      if (key === shownBegin) return;
      shownBegin = key;
      begin.replaceChildren(...(!wants ? [] : [
        ...(own ? [cropper(scene, own)] : []),
        el('div', { class: 'row' }, [el('button', { class: own ? '' : 'primary', textContent: own ? 'Choose another picture' : 'Upload my picture', onclick: upload })]),
        ...(own?.face ? [el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: own.made, onchange: safely(async (e) => {
          await flush();
          take(await api(`${base()}/shots/${scene.id}/base`, { method: 'PUT', body: { made: e.target.checked } }));
        }) }), 'Nobody in this picture is a real person. Everyone is drawn, 3D or made with AI.']),
        ...(own.made ? [] : [el('p', { class: 'hint', textContent: 'There may be a face in it. Photos of real people are only zoomed, never made to act.' })])] : []),
      ]));
    };

    // The movement that the scene follows, and the picture that it ends on.
    const moving = el('div', { class: 'begin' });
    const simple = el('div', { class: 'fields' }, [list('Your movement', 'camera', names(CAMERAS)), list('Your hands', 'hands', names(HANDS))]);
    const drawMoving = () => {
      simple.hidden = !!scene.guide; // the movement says both
      const g = scene.guide;
      const m = motions.find((x) => x.id === g?.id);
      const set = (guide) => { if (guide) scene.guide = guide; else delete scene.guide; changed(); drawMoving(); update(); };
      const ways = m?.ways ?? [];
      const way = ways.find((w) => w.id === g?.way);
      moving.replaceChildren(
        el('label', {}, ['Follow a movement', el('select', { onchange: (e) => { const id = e.target.value; const best = ['depth', 'real', 'words'].find((w) => motions.find((x) => x.id === id)?.ways.find((y) => y.id === w && (!y.addon || y.addon.have))) ?? 'words'; set(id ? { id, way: g?.way ?? best, much: g?.much ?? 1 } : null); } },
          [['', 'No, only the choices below'], ...motions.map((x) => [x.id, x.name]), ...(g && !m && motions.length ? [[g.id, 'A movement that was deleted']] : [])].map(([value, textContent]) => el('option', { value, textContent, selected: value === (g?.id ?? '') })))]),
        ...(!m ? [] : [
          el('label', {}, ['How', el('select', { onchange: (e) => set({ ...g, way: e.target.value }) }, ways.map((w) => el('option', { value: w.id, textContent: `${w.name}${w.addon && !w.addon.have ? ` (needs a free file of ${w.addon.megabytes} MB)` : ''}`, selected: w.id === g.way })))]),
          el('p', { class: 'hint', textContent: `${way.says}${way.worked ? ` On this Mac so far: ${Math.round(way.worked.score * 100)} of 100 followed.` : ' Not tried on this Mac yet.'}` }),
          ...(way.addon && !way.addon.have ? [el('p', { class: 'warn', textContent: `This way needs one free file of ${way.addon.megabytes} MB. "Animate something" on the left fetches it when you say so.` })] : []),
          el('ul', { class: 'hint' }, way.holds.map((h) => el('li', { textContent: `${h.what}: ${h.how === 'shown' ? 'shown to the video AI' : 'only suggested by words'}` }))),
          ...(g.way === 'words' ? [] : [el('label', {}, [el('span', { class: 'between' }, ['How strongly', el('strong', { textContent: `${Math.round(g.much * 100)} %` })]), el('input', { type: 'range', min: 0.3, max: 1.5, step: 0.1, value: g.much, onchange: (e) => set({ ...g, much: Number(e.target.value) }) })])]),
        ]),
      );
    };
    drawMoving();
    loadMotions().then(() => { if (moving.isConnected) drawMoving(); }).catch(() => {});
    const ending = el('div', { class: 'begin' });
    let shownEnd = null;
    const drawEnd = () => {
      const { goal } = stateOf(scene);
      const key = JSON.stringify([scene.end, goal]);
      if (key === shownEnd) return;
      shownEnd = key;
      const on = scene.end === 'mine' && goal;
      const chooseEnd = () => pickFile('image/*', async (f) => {
        await flush();
        const saved = await api(`${base()}/shots/${scene.id}/goal`, { method: 'POST', raw: f, type: f.type || 'image/png' });
        scene.end = 'mine';
        take(saved);
        update();
      });
      ending.replaceChildren(
        ...(on ? [el('img', { src: goal.url, alt: 'The picture that this scene ends on', class: 'end-picture' })] : []),
        el('div', { class: 'row' }, [el('button', { textContent: on ? 'Choose another last picture' : 'Choose the last picture', onclick: chooseEnd }),
          ...(on ? [el('button', { class: 'quiet', textContent: 'Let it end by itself', onclick: () => { delete scene.end; changed(); update(); } })] : goal ? [el('button', { class: 'quiet', textContent: 'Use the last picture again', onclick: () => { scene.end = 'mine'; changed(); update(); } })] : [])]),
        ...(on && goal.face ? [el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: goal.made, onchange: safely(async (e) => { await flush(); take(await api(`${base()}/shots/${scene.id}/goal`, { method: 'PUT', body: { made: e.target.checked } })); update(); }) }), 'Nobody in this picture is a real person. Everyone is drawn, 3D or made with AI.'])] : []),
      );
    };

    // The words and the moment of the reaction.
    const moment = el('input', { type: 'range', min: 0.5, max: 4.5, step: 0.1, 'aria-label': 'When the character reacts', oninput: (e) => { d.at = Number(e.target.value); changed(); update(); } });
    const momentText = el('strong');
    const nudge = el('input', { type: 'range', min: -2, max: 2, step: 0.1, value: d.nudge, 'aria-label': 'Move the voice earlier or later', oninput: (e) => { d.nudge = Number(e.target.value); changed(); update(); } });
    const nudgeText = el('strong');
    const voiceBox = el('div', { class: 'row' });
    const record = el('button', { textContent: 'Make the voice now', onclick: () => startWork({ kind: 'voice' }) });
    const characters = (project().uses || []).filter((u) => u.type === 'character');

    box.replaceChildren(
      el('div', { class: 'stage' }, [
        media, versions, change, line, lineText,
        el('div', { class: 'row' }, [make]), why,
        el('div', { class: 'row' }, [onlyPicture, another, match, together]),
      ]),
      el('div', { class: 'shot-text' }, [
        el('input', { class: 'shot-title', value: scene.title, maxLength: 80, oninput: edit('title'), 'aria-label': 'Title of this scene' }),
        el('label', {}, ['What happens? Say it your way, and the lists below follow', says]),
        el('div', { class: 'moments' }, Object.values(MOMENTS).map((m) => el('button', { textContent: m.label, onclick: () => set(m.set) }))),
        el('h3', { textContent: 'The first picture' }),
        ...starts, begin, visual,
        el('h3', { textContent: 'How the character acts' }),
        el('div', { class: 'fields' }, [
          ...(characters.length ? [list('Who', 'who', { '': [['', characters[0].name], ...characters.slice(1).map((c) => [c.id, c.name]), ['nobody', 'Nobody']] })] : []),
          list('Face at the start', 'face', names(FACES)), list('Then the face becomes', 'then', names(FACES)), list('Eyes', 'eyes', names(EYES)),
          list('Body', 'body', names(BODIES)), list('How strongly', 'strength', names(STRENGTHS)),
        ]),
        el('h3', { textContent: 'What you do' }),
        moving,
        simple,
        el('h3', { textContent: 'The last picture (optional)' }),
        ending,
        el('h3', { textContent: 'Your words' }),
        area('What you say to the character (optional)', 'narration', 2, 'I thought you forgot about me.', 400),
        voiceBox,
        el('div', { class: 'fields' }, [list('The character reacts', 'when', names(WHENS)),
          el('label', {}, [el('span', { class: 'between' }, ['The reaction starts at', momentText]), moment]),
          el('label', {}, [el('span', { class: 'between' }, ['Move only the voice', nudgeText]), nudge])]),
        el('details', {}, [
          el('summary', { textContent: 'Length, order and more' }),
          el('label', { class: 'inline' }, ['Length', el('select', { onchange: (e) => { scene.durationSec = Number(e.target.value); changed(); update(); } },
            [...new Set([2, 3, 4, 5, scene.durationSec])].sort((a, b) => a - b).map((n) => el('option', { value: n, textContent: `${n} seconds`, selected: n === scene.durationSec })))]),
          el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: d.elsewhere, onchange: (e) => { d.elsewhere = e.target.checked; changed(); } }), 'This scene is in another place than the one before']),
          el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: scene.still, onchange: (e) => { scene.still = e.target.checked; changed(); } }), 'Only zoom on the picture (quick, nothing moves)']),
          recipes,
          el('div', { class: 'row' }, [
            el('button', { textContent: 'Move earlier', disabled: at === 0, onclick: () => moveScene(scene, -1) }),
            el('button', { textContent: 'Move later', disabled: at === project().scenes.length - 1, onclick: () => moveScene(scene, 1) }),
            el('button', { class: 'danger', textContent: 'Remove this scene', disabled: project().scenes.length < 2, onclick: () => {
              if (!confirm(`Remove "${scene.title}"?`)) return;
              project().scenes.splice(at, 1);
              changed();
              go(project().scenes[Math.max(0, at - 1)].id);
            } }),
          ]),
        ]),
      ]),
    );

    let shown = '';
    let shownVoice = null;
    let shownVersions = '';
    update = () => {
      const state = stateOf(scene);
      const busy = page.busy();
      const working = page.working()?.sceneId === scene.id ? page.working().what : null;
      const key = JSON.stringify([state.clip, state.picture, state.oldPicture, working]);
      if (key !== shown) {
        shown = key;
        stopSound();
        const src = state.picture || state.oldPicture;
        media.replaceChildren(state.clip && working !== 'picture'
          ? el('video', { src: state.clip, poster: state.picture || '', controls: true, loop: true, playsInline: true, preload: 'metadata' })
          : src ? el('img', { src, alt: `Picture of ${scene.title}`, class: state.picture ? '' : 'old' })
            : el('div', { class: 'blank', textContent: scene.start === 'follow' ? 'Starts on the last moment of the scene before' : 'No picture yet' }));
        const label = working ? (working === 'clip' ? 'Making it move' : 'Making the picture') : !state.picture && state.oldPicture ? 'Will be made again' : '';
        if (label) media.append(el('span', { class: working ? 'tag working' : 'tag', textContent: label }));
      }
      drawBegin();
      drawEnd();
      change.show(!!state.picture, busy);
      const needsOwn = ['mine', 'blend'].includes(scene.start) && !state.base;
      const blocked = busy || !page.ready() || needsOwn;
      make.textContent = state.clip ? 'Make this scene again' : 'Make this scene';
      make.hidden = !!state.still && !!state.picture;
      why.textContent = !needsOwn && state.followed && state.clip ? `The video AI followed the movement to ${Math.round(state.followed.camera * 100)} of 100.${state.followed.steps === false ? ' The bob of the steps can\'t be seen in it.' : ''}` : needsOwn ? 'Upload your picture first, or choose another way to start.' : state.still && state.picture ? 'This scene is a slow zoom on the picture, so it is ready.' : '';
      why.hidden = !why.textContent;
      for (const b of [make, onlyPicture, another, match]) b.disabled = blocked;
      const pictured = ['words', 'blend'].includes(scene.start);
      onlyPicture.hidden = !pictured || !!state.picture;
      another.hidden = !pictured || !state.picture;
      match.hidden = !state.picture || !characters.length || d.who === 'nobody';
      together.hidden = !state.clip || !state.voice;

      // When what happens.
      const said = state.voice?.seconds || guessSeconds(scene.narration);
      const long = scene.durationSec;
      const reacts = reactionAt(scene);
      const from = said ? voiceAt(scene, said) : 0;
      moment.max = Math.max(0.5, long - 1.2);
      moment.value = reacts;
      momentText.textContent = round(reacts);
      nudgeText.textContent = d.nudge ? `${d.nudge > 0 ? '+' : ''}${round(d.nudge)}` : 'As it is';
      nudge.closest('label').hidden = !said;
      const part = (v) => `${Math.min(100, (v / long) * 100)}%`;
      line.replaceChildren(
        ...(said ? [el('span', { class: 'said', textContent: 'You speak', style: `left:${part(from)};width:calc(${part(from + said)} - ${part(from)})` })] : []),
        ...(d.who === 'nobody' ? [] : [el('span', { class: 'reacts', style: `left:${part(reacts)}` })]),
      );
      lineText.textContent = [said && `You speak from ${round(from)} to ${round(from + said)}${state.voice ? '' : ' (a guess until the voice is made)'}.`, d.who !== 'nobody' && `The reaction starts at ${round(reacts)}.`,
        said && from + said > long + 0.05 && 'Your words run on into the next scene. Use fewer words if they should end here.'].filter(Boolean).join(' ');
      line.setAttribute('aria-label', lineText.textContent);

      const { voice, narrator } = project().options;
      const voiceKey = JSON.stringify([state.recording, state.voice, voice, narrator, !!scene.narration.trim(), busy]);
      if (voiceKey !== shownVoice) {
        shownVoice = voiceKey;
        record.disabled = busy;
        record.title = narrator ? 'Uses credits of your ElevenLabs plan, if it is connected' : '';
        voiceBox.replaceChildren(
          ...(state.voice && !state.recording ? [el('audio', { src: state.voice.url, controls: true, preload: 'metadata' })] : []),
          ...(!state.voice && scene.narration.trim() && (voice || narrator) ? [record] : []),
          ...parts.voice(scene, state.recording),
          ...(scene.narration.trim() && !voice && !narrator && !state.recording ? [el('span', { class: 'hint', textContent: 'Nobody says this yet. Record it, or choose a voice under "The whole video".' })] : []),
        );
      }
      const versionKey = JSON.stringify([state.pictures, state.clips, state.made, busy]);
      if (versionKey !== shownVersions) {
        shownVersions = versionKey;
        versions.replaceChildren(...['picture', 'clip'].map((kind) => parts.versions(scene, kind, state[`${kind}s`] || [], busy)).filter(Boolean));
        recipes.replaceChildren(...['picture', 'clip'].filter((kind) => state.made?.[kind]).map((kind) => parts.recipe(scene, at, kind, state, busy)));
      }
    };
    update();

    // The clip with the voice on its moment, before the whole video is made.
    function playTogether() {
      const video = media.querySelector('video');
      const { voice } = stateOf(scene);
      if (!video || !voice) return;
      stopSound();
      const audio = new Audio(voice.url);
      const start = voiceAt(scene, voice.seconds);
      let timer = null;
      const follow = () => {
        clearTimeout(timer);
        if (video.paused) return audio.pause();
        const wait = start - video.currentTime;
        if (wait > 0) { audio.pause(); audio.currentTime = 0; timer = setTimeout(() => audio.play().catch(() => {}), wait * 1000); } else if (-wait < voice.seconds) { audio.currentTime = -wait; audio.play().catch(() => {}); }
      };
      const events = ['play', 'pause', 'seeked'];
      for (const name of events) video.addEventListener(name, follow);
      sound = () => { clearTimeout(timer); audio.pause(); video.loop = true; for (const name of events) video.removeEventListener(name, follow); };
      video.loop = false;
      video.volume = 0.35;
      video.pause();
      video.currentTime = 0;
      video.play().catch(() => {});
    }
  }
  function stopSound() { sound?.(); sound = null; }

  // Drag the picture and zoom in, to choose the tall part that the scene starts with.
  function cropper(scene, own) {
    const frame = { ...own.frame };
    const image = el('img', { src: own.url, alt: 'Your picture', draggable: false });
    const view = el('div', { class: 'crop', tabIndex: 0, 'aria-label': 'Drag to choose the part of your picture' }, [image]);
    const place = () => {
      const { clientWidth: w, clientHeight: h } = view;
      if (!image.naturalWidth || !w) return;
      const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight) * frame.zoom;
      const [iw, ih] = [image.naturalWidth * scale, image.naturalHeight * scale];
      Object.assign(image.style, { width: `${iw}px`, height: `${ih}px`, left: `${-(iw - w) * frame.x}px`, top: `${-(ih - h) * frame.y}px` });
      return [iw - w, ih - h];
    };
    image.addEventListener('load', place);
    new ResizeObserver(place).observe(view);
    const save = safely(async () => {
      await flush();
      const saved = await api(`${base()}/shots/${scene.id}/base`, { method: 'PUT', body: { frame } });
      if (project()?.id === saved.id) take(saved);
    });
    const limit = (v) => Math.min(1, Math.max(0, v));
    let from = null;
    const shift = (dx, dy) => { const [rx, ry] = place() || [0, 0]; if (rx > 1) frame.x = limit(frame.x - dx / rx); if (ry > 1) frame.y = limit(frame.y - dy / ry); place(); };
    view.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; view.setPointerCapture(e.pointerId); });
    view.addEventListener('pointermove', (e) => { if (!from) return; shift(e.clientX - from[0], e.clientY - from[1]); from = [e.clientX, e.clientY]; });
    view.addEventListener('pointerup', () => { if (from) save(); from = null; });
    view.addEventListener('pointercancel', () => { from = null; });
    view.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
      if (by) { e.preventDefault(); shift(...by); }
    });
    view.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) save(); });
    return el('div', { class: 'cropper' }, [view, el('div', {}, [
      el('p', { class: 'hint', textContent: 'Drag the picture to choose the part you want.' }),
      el('label', {}, ['Closer', el('input', { type: 'range', min: 1, max: 3, step: 0.05, value: frame.zoom, oninput: (e) => { frame.zoom = Number(e.target.value); place(); }, onchange: save })]),
    ])]);
  }

  // ---------- The whole video ----------
  function drawWorld() {
    const { options } = project();
    const set = (key) => (v) => { options[key] = v; changed(); update(); };
    const tick = (key, label) => el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: options[key], onchange: (e) => set(key)(e.target.checked) }), label]);
    const light = el('textarea', { value: options.lighting, rows: 2, maxLength: 400, placeholder: 'Or say it yourself: rain on the windows, one lamp, blue evening light', 'aria-label': 'The light in your own words', oninput: (e) => set('lighting')(e.target.value) });
    const known = Object.hasOwn(LIGHTINGS, options.lighting);
    const lights = pick('Light in every scene', { '': [...Object.entries(LIGHTINGS), ...(known ? [] : [[options.lighting, 'In my own words']])] }, options.lighting, (v) => { light.value = v; set('lighting')(v); });
    world.replaceChildren(
      el('div', { class: 'fields' }, [
        lights,
        pick('Look', { '': page.looks().map((l) => [l.id, l.label]) }, options.look, set('look')),
        pick('Who says the words', { '': [['', 'Nobody, or my own recording'], [SEAN, 'Sean, the emotional narrator (ElevenLabs)']], ...voiceGroups(page.voices()) }, options.narrator ? SEAN : options.voice, (v) => {
          Object.assign(options, { narrator: v === SEAN, voice: v === SEAN ? '' : v });
          changed();
          update();
        }),
        pick('Extra camera movement', { '': Object.entries(SWAYS) }, options.sway, set('sway')),
      ]),
      light,
      el('label', {}, ['The place, the same in every scene (optional)', el('textarea', { value: options.place, rows: 2, maxLength: 400, placeholder: 'An old bus stop between tall ferns, a wet road, a green tin roof', oninput: (e) => set('place')(e.target.value) })]),
      tick('sameLook', 'Copy the place and the light from the first picture'),
      tick('even', 'Even out the colours between scenes'),
      tick('finish', 'Film finish: a little sharper, with fine grain'),
      tick('captions', 'Show the words on screen when they are said'),
    );
  }

  function draw() {
    drawPeople();
    drawScene();
    drawStrip();
  }
  return {
    render() { shownStrip = ''; shownPeople = ''; if (!project().scenes.some((s) => s.id === open)) open = null; draw(); drawWorld(); },
    // Somebody who came in or went changes the lists of the open scene as well.
    refresh() { const were = shownPeople; drawPeople(); if (were !== shownPeople) drawScene(); drawStrip(); update(); },
  };
}
