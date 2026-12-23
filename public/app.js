// Nostalgia Studio front end. Plain JS, no build step.
const $ = (sel) => document.querySelector(sel);

let project = null;
let runs = [];
let engine = null;
let cards = new Map(); // shot id -> function that refreshes the card's picture, clip and buttons
let saving = null;
let saveTimer = null;

async function api(path, { method = 'GET', body, raw, type } = {}) {
  let res;
  try {
    res = await fetch(path, { method, headers: { 'content-type': type || 'application/json' }, body: raw ?? (body && JSON.stringify(body)) });
  } catch {
    $('#offline').hidden = false;
    throw new Error('Nostalgia Studio is not running.');
  }
  $('#offline').hidden = true;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Something went wrong (${res.status})`);
  return data;
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...[].concat(children).filter((c) => c != null));
  return node;
}

// Run something a button asked for, and show what went wrong if it fails.
const safely = (fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (err) {
    alert(err.message);
  }
};
const base = () => `/api/projects/${project.id}`;
const myRun = () => runs.find((r) => r.projectId === project?.id);
const isActive = (r) => r?.status === 'queued' || r?.status === 'running';

function duration(seconds) {
  if (seconds < 90) return 'about a minute';
  const minutes = Math.round(seconds / 60);
  return minutes < 90 ? `about ${minutes} minutes` : `about ${(minutes / 60).toFixed(1)} hours`;
}

// ---------- Projects ----------
async function loadProjects() {
  const list = await api('/api/projects');
  $('#project-list').replaceChildren(...list.map((p) => el('li', {}, el('button', {
    class: project?.id === p.id ? 'link active' : 'link', textContent: p.title, title: p.idea, onclick: safely(() => openProject(p.id)),
  }))));
}

async function openProject(id) {
  await flushSave();
  project = await api(`/api/projects/${id}`);
  location.hash = id;
  render();
  await loadProjects();
}

$('#new').addEventListener('click', safely(async () => {
  await flushSave();
  project = null;
  history.replaceState(null, '', '/');
  render();
  await loadProjects();
  $('#idea').focus();
}));

const FORMS = {
  story: {
    title: 'What is the strange rule in this town?', hint: 'Write one silly rule. The app invents the characters and the rest of the story.',
    placeholder: 'In this town, everyone has to dance before opening a door', look: 'toys',
    lengths: [[12, 'About 30 seconds'], [24, 'About 60 seconds'], [34, 'About 90 seconds']],
  },
  memory: {
    title: 'What do you remember?', hint: 'Say who was there, where you were and what happened. Small details make better shots.',
    placeholder: 'Building a blanket fort with my sister on a rainy Saturday, with torches and a stack of comics', look: 'film',
    lengths: [[3, 'About 15 seconds'], [6, 'About 30 seconds'], [9, 'About 45 seconds'], [12, 'About 60 seconds']],
  },
};
let rules = [];
const formKind = () => $('#new-form [name=kind]:checked').value;

function showKind(kind) {
  document.body.dataset.kind = kind;
}

function setUpForm() {
  if ($('#idea').value.startsWith('In this town')) $('#idea').value = '';
  const kind = formKind();
  const form = FORMS[kind];
  showKind(kind);
  $('#idea-title').textContent = form.title;
  $('#idea-hint').textContent = form.hint;
  $('#idea').placeholder = form.placeholder;
  $('#surprise-row').hidden = kind !== 'story';
  $('#scene-count').replaceChildren(...form.lengths.map(([value, label]) => el('option', { value, textContent: label })));
  $('#new-look').value = form.look;
  // A story needs a narrator, so start with the first Mac voice.
  $('#new-voice').selectedIndex = kind === 'story' && $('#new-voice').options.length > 1 ? 1 : 0;
}
for (const input of document.querySelectorAll('#new-form [name=kind]')) input.addEventListener('change', setUpForm);
$('#surprise').addEventListener('click', () => {
  const others = rules.filter((r) => !$('#idea').value.endsWith(r));
  $('#idea-hint').textContent = FORMS.story.hint;
  $('#idea').value = `In this town, ${others[Math.floor(Math.random() * others.length)]}`;
});

// The huss story is already written, so its shots go straight to the picture maker.
const HUSS = 'In this town, every time you say "huss," a new kid pops out of thin air';
$('#huss').addEventListener('click', () => { $('#idea').value = HUSS; $('#idea-hint').textContent = 'Your huss story is ready with its 21 shots, so you can ignore Length.'; });
$('#idea').addEventListener('input', () => { $('#idea-hint').textContent = FORMS[formKind()].hint; });

$('#new-form').addEventListener('submit', safely(async (e) => {
  e.preventDefault();
  const created = await api('/api/projects', {
    method: 'POST',
    body: {
      idea: $('#idea').value,
      sceneCount: Number($('#scene-count').value),
      then: e.submitter?.value || 'video',
      starter: formKind() === 'story' && $('#idea').value === HUSS ? 'huss' : undefined,
      options: { kind: formKind(), movement: $('#new-movement').value, year: $('#new-year').value || null, look: $('#new-look').value, firstPerson: formKind() === 'memory' && $('#new-view').value === 'yes', voice: $('#new-voice').value },
    },
  });
  $('#idea').value = '';
  await refreshStatus();
  await openProject(created.id);
}));

// ---------- Saving: happens by itself shortly after typing ----------
function changed() {
  $('#save-state').textContent = 'Saving';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flushSave().catch((err) => { $('#save-state').textContent = `Not saved: ${err.message}`; }), 700);
}

async function flushSave() {
  if (saving) await saving;
  if (!saveTimer || !project) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  const { id, title, scenes, options } = project;
  saving = api(`/api/projects/${id}`, { method: 'PUT', body: { title, scenes, options } });
  try {
    const saved = await saving;
    if (project?.id === id) take(saved);
    $('#save-state').textContent = 'Saved';
  } catch (err) {
    saveTimer ??= setTimeout(() => {}, 0); // still unsaved, so the next save tries again
    throw err;
  } finally {
    saving = null;
  }
}

// Take new results from the server without touching text that is being typed.
function take(saved) {
  const { shots, exports, music, notice, filmKey } = saved;
  Object.assign(project, { shots, exports, music, notice, filmKey });
  refresh();
}

// ---------- Project page ----------
function render() {
  $('#new-form').hidden = !!project;
  $('#project').hidden = !project;
  cards = new Map();
  showKind(project ? project.options.kind : formKind());
  if (!project) return;
  $('#title').value = project.title;
  $('#idea-line').textContent = project.idea;
  for (const key of ['people', 'look', 'quality', 'voice']) $(`#${key}`).value = project.options[key];
  $('#year').value = project.options.year ?? '';
  for (const key of ['firstPerson', 'sameLook', 'captions', 'effects']) $(`#${key}`).checked = project.options[key];
  renderShots();
  refresh();
}

function renderShots() {
  cards = new Map();
  $('#shots').replaceChildren(...project.scenes.map(shotCard));
}

function refresh() {
  if (!project) return;
  const run = myRun();
  const busy = isActive(run);
  $('#progress').hidden = !busy;
  if (busy) {
    $('#step').textContent = run.step;
    if (run.total > 1) $('#bar').value = run.done / run.total;
    else $('#bar').removeAttribute('value');
    $('#progress-note').textContent = [
      run.total > 1 && `${run.done} of ${run.total} finished`,
      run.secondsLeft && `${duration(run.secondsLeft)} left`,
      'You can close this page, but leave the Mac on.',
    ].filter(Boolean).join('. ').replace(/\.\./g, '.');
    $('#stop').disabled = run.step === 'Stopping';
  }
  $('#failed').hidden = run?.status !== 'failed';
  $('#failed').textContent = run?.status === 'failed' ? `It stopped: ${run.error} Finished shots are safe, so you can press the button again to carry on.` : '';
  $('#notice').hidden = !project.notice;
  $('#notice').textContent = project.notice || '';
  $('#workspace').hidden = !project.scenes.length;

  const states = project.scenes.map((s) => project.shots[s.id] || {});
  const clips = states.filter((s) => !s.ready).length;
  const pictures = states.filter((s) => !s.picture).length;
  const film = (project.exports || []).find((x) => x.film);
  // One place always says what to do next. It goes away when there is nothing to do.
  $('#actions').hidden = busy || (!clips && film?.key === project.filmKey);
  $('#todo').textContent = film
    ? 'You made changes. Press the button to put them in your video.'
    : pictures ? 'Your shots are written. Next, turn them into a video.'
      : clips ? 'Look at the pictures below. When you like them, make the video.' : 'Everything is ready to become a video.';
  $('#make').textContent = film ? 'Update my video' : 'Make my video';
  $('#make').disabled = busy || !engine?.ready;
  $('#make-pictures').hidden = !pictures || !!film;
  $('#make-pictures').disabled = busy || !engine?.ready;
  $('#rewrite').disabled = busy;
  $('#delete').disabled = busy;
  for (const update of cards.values()) update();
  renderFilm(film);
  renderMusic();
  $('#tests').replaceChildren(...(project.exports || []).filter((x) => !x.film).slice(0, 1).map((x) => el('a', { href: x.url, target: '_blank', textContent: 'Open the last card test' })));
}

let shownFilm = null;
function renderFilm(film) {
  $('#film').hidden = !film;
  if (!film || shownFilm === film.url) return;
  shownFilm = film.url;
  $('#film').replaceChildren(
    el('video', { src: film.url, poster: project.shots[project.scenes[0]?.id]?.picture || '', controls: true, playsInline: true, preload: 'metadata' }),
    el('div', {}, [
      el('h2', { textContent: 'Your video is ready' }),
      el('p', { textContent: `${Math.round(film.durationSec)} seconds long` }),
      ...(film.warnings || []).map((w) => el('p', { class: 'warn', textContent: w })),
      el('p', { class: 'hint', textContent: 'Want something different? Change any shot below.' }),
      el('a', { class: 'button primary big', href: film.url, download: `${project.title.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'video'}.mp4`, textContent: 'Save to Downloads' }),
    ]),
  );
}

function renderMusic() {
  $('#music').replaceChildren(
    ...(project.music
      ? [el('span', { textContent: `Music: ${project.music.name}` }), el('button', { textContent: 'Remove', onclick: safely(async () => take(await api(`${base()}/music`, { method: 'DELETE', body: {} }))) })]
      : [el('button', {
        textContent: 'Add your own music',
        onclick: () => pickFile('audio/*', async (file) => take(await api(`${base()}/music?name=${encodeURIComponent(file.name)}`, { method: 'POST', raw: file, type: file.type }))),
      }), el('span', { class: 'hint', textContent: 'Use music you have the right to post.' })]),
  );
}

function pickFile(accept, use) {
  const input = $('#file');
  input.accept = accept;
  input.value = '';
  input.onchange = safely(async () => {
    if (input.files[0]) await use(input.files[0]);
  });
  input.click();
}

const start = safely(async (body) => {
  await flushSave();
  await api(`${base()}/runs`, { method: 'POST', body });
  await refreshStatus();
  refresh();
});

// ---------- One shot ----------
function shotCard(scene, i) {
  const media = el('div', { class: 'media' });
  const versions = el('div', { class: 'versions' });
  const voice = el('div', { class: 'row' });
  const change = el('input', { placeholder: 'For example: remove the lamp on the left', maxLength: 500, 'aria-label': `What to change in picture ${i + 1}` });
  const edit = (key, cast = (v) => v) => (e) => {
    scene[key] = cast(e.target.value);
    changed();
  };
  const field = (label, key, rows) => el('label', {}, [label, el('textarea', { value: scene[key], rows, maxLength: key === 'narration' ? 400 : 900, oninput: edit(key) })]);
  const shotRun = (body) => start({ sceneId: scene.id, ...body });
  const redoPicture = el('button', { textContent: 'Try a different picture', onclick: () => shotRun({ kind: 'picture' }) });
  const redoClip = el('button', { textContent: 'Try different movement', onclick: () => shotRun({ kind: 'clip' }) });
  const applyChange = el('button', {
    textContent: 'Change picture',
    onclick: async () => {
      if (!change.value.trim()) return change.focus();
      await shotRun({ kind: 'picture', instruction: change.value });
      change.value = '';
    },
  });
  const ownPicture = el('button', {
    textContent: 'Use my photo',
    onclick: () => pickFile('image/*', async (file) => {
      await flushSave();
      take(await api(`${base()}/shots/${scene.id}/picture`, { method: 'POST', raw: file, type: file.type }));
    }),
  });

  let shown = '';
  let shownVersions = '';
  let shownVoice = null;
  cards.set(scene.id, () => {
    const state = project.shots[scene.id] || {};
    const run = myRun();
    const busy = isActive(run);
    const working = busy && run.workingOn?.sceneId === scene.id ? run.workingOn.what : null;
    const now = JSON.stringify([state.clip, state.picture, state.oldPicture, working]);
    if (now !== shown) {
      shown = now;
      const label = working ? working === 'clip' ? 'Making it move' : 'Making the picture' : !state.picture && state.oldPicture ? 'Will be made again' : state.picture && !state.ready && (project.exports || []).some((x) => x.film) ? 'Will move after you update' : '';
      media.replaceChildren(
        state.clip && working !== 'picture'
          ? el('video', { src: state.clip, poster: state.picture, controls: true, loop: true, playsInline: true, preload: 'metadata' })
          : state.picture || state.oldPicture
            ? el('img', { src: state.picture || state.oldPicture, alt: `Picture for shot ${i + 1}`, class: state.picture ? '' : 'old' })
            : el('div', { class: 'blank', textContent: working ? '' : 'No picture yet' }),
      );
      if (label) media.append(el('span', { class: working ? 'tag working' : 'tag', textContent: label }));
    }
    for (const b of [redoPicture, redoClip]) b.disabled = busy || !engine?.ready;
    redoClip.hidden = scene.still;
    applyChange.disabled = busy || !engine?.ready || !state.picture;
    ownPicture.disabled = busy;

    const list = JSON.stringify([state.pictures, state.clips, busy]);
    if (list !== shownVersions) {
      shownVersions = list;
      versions.replaceChildren(...['picture', 'clip'].map((kind) => versionPicker(scene, kind, state[`${kind}s`] || [], busy)).filter(Boolean));
    }
    if (shownVoice !== (state.recording || '')) {
      shownVoice = state.recording || '';
      voice.replaceChildren(...voiceControls(scene, state.recording));
    }
  });

  const last = project.scenes.length - 1;
  return el('article', { class: 'card shot' }, [
    el('div', {}, [media, versions]),
    el('div', { class: 'shot-text' }, [
      el('input', { class: 'shot-title', value: scene.title, maxLength: 80, oninput: edit('title'), 'aria-label': `Title of shot ${i + 1}` }),
      field('Words', 'narration', 2),
      voice,
      el('details', {}, [
        el('summary', { textContent: 'Change this shot' }),
        el('label', { textContent: 'What should be different in the picture?' }),
        el('div', { class: 'row change' }, [change, applyChange]),
        el('div', { class: 'row' }, [redoPicture, redoClip, ownPicture]),
        el('label', { class: 'tick' }, [el('input', {
          type: 'checkbox', checked: !scene.still, onchange: (e) => { scene.still = !e.target.checked; changed(); },
        }), 'Really moves (off means a quick zoom on the picture)']),
        field('Description of the picture', 'visual', 4),
        field('Description of the movement and sound', 'motion', 2),
      el('label', { class: 'inline' }, ['Clip length', el('select', { onchange: edit('durationSec', Number) },
        [...new Set([2, 3, 4, 5, scene.durationSec])].sort((a, b) => a - b).map((n) => el('option', { value: n, textContent: `${n} seconds`, selected: n === scene.durationSec })))]),
        el('div', { class: 'row' }, [
          el('button', { textContent: 'Move earlier', disabled: i === 0, onclick: () => move(i, -1) }),
          el('button', { textContent: 'Move later', disabled: i === last, onclick: () => move(i, 1) }),
          el('button', { class: 'danger', textContent: 'Remove this shot', disabled: last === 0, onclick: () => removeShot(i) }),
        ]),
      ]),
    ]),
  ]);
}

function versionPicker(scene, kind, list, busy) {
  if (list.length < 2) return null;
  const at = list.findIndex((v) => v.current);
  const go = (index) => safely(async () => {
    await flushSave();
    take(await api(`${base()}/shots/${scene.id}/version`, { method: 'POST', body: { kind, file: list[index].file } }));
  });
  return el('div', { class: 'row tight' }, [
    el('button', { class: 'quiet', textContent: '‹', 'aria-label': `Earlier ${kind}`, disabled: busy || at === 0, onclick: go(at < 0 ? list.length - 1 : at - 1) }),
    el('span', { class: 'hint', textContent: at < 0 ? `Older ${kind}s` : `${kind === 'clip' ? 'Clip' : 'Picture'} ${at + 1} of ${list.length}` }),
    el('button', { class: 'quiet', textContent: '›', 'aria-label': `Later ${kind}`, disabled: busy || at < 0 || at === list.length - 1, onclick: go(at + 1) }),
  ]);
}

let recorder = null;
function voiceControls(scene, recording) {
  const button = el('button', { textContent: recording ? 'Record again' : 'Record my voice' });
  button.onclick = safely(async () => {
    if (recorder) {
      if (recorder.button === button) recorder.stop();
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      throw new Error('The browser is not allowed to use the microphone. Allow it for this page, then try again.');
    }
    const url = `${base()}/shots/${scene.id}/recording`;
    const { id } = project;
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.button = button;
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = safely(async () => {
      const type = recorder.mimeType || 'audio/mp4';
      recorder = null;
      stream.getTracks().forEach((t) => t.stop());
      button.classList.remove('recording');
      button.textContent = 'Record again';
      const saved = await api(url, { method: 'POST', raw: new Blob(chunks, { type }), type });
      if (project?.id === id) take(saved);
    });
    recorder.start();
    button.classList.add('recording');
    button.textContent = 'Stop recording';
  });
  if (!recording) return [button];
  return [
    el('audio', { src: recording, controls: true, preload: 'metadata' }),
    button,
    el('button', { class: 'quiet', textContent: 'Remove', onclick: safely(async () => take(await api(`${base()}/shots/${scene.id}/recording`, { method: 'DELETE', body: {} }))) }),
  ];
}

function move(i, delta) {
  const s = project.scenes;
  [s[i], s[i + delta]] = [s[i + delta], s[i]];
  changed();
  renderShots();
  refresh();
}

function removeShot(i) {
  if (!confirm(`Remove "${project.scenes[i].title}"?`)) return;
  project.scenes.splice(i, 1);
  changed();
  renderShots();
  refresh();
}

$('#add-shot').addEventListener('click', () => {
  if (project.scenes.length >= 40) return alert('A video can have at most 40 shots.');
  project.scenes.push({ id: crypto.randomUUID(), title: 'New shot', narration: '', visual: '', motion: '', durationSec: project.options.kind === 'story' ? 3 : 5, still: project.options.kind === 'story' });
  changed();
  renderShots();
  refresh();
});

// ---------- Whole video ----------
$('#title').addEventListener('input', (e) => { project.title = e.target.value; changed(); });
for (const key of ['people', 'look', 'quality', 'voice']) $(`#${key}`).addEventListener('input', (e) => { project.options[key] = e.target.value; changed(); });
for (const key of ['firstPerson', 'sameLook', 'captions', 'effects']) $(`#${key}`).addEventListener('change', (e) => { project.options[key] = e.target.checked; changed(); });
$('#year').addEventListener('change', (e) => { project.options.year = e.target.value || null; changed(); });
$('#make').addEventListener('click', () => start({ kind: 'video' }));
$('#make-pictures').addEventListener('click', () => start({ kind: 'pictures' }));
$('#stop').addEventListener('click', safely(async () => {
  await api(`${base()}/stop`, { method: 'POST', body: {} });
  await refreshStatus();
  refresh();
}));
$('#rewrite').addEventListener('click', () => {
  if (confirm('Replace all shots with new ones? The pictures and clips of the current shots are deleted.')) start({ kind: 'write' });
});
$('#test-export').addEventListener('click', safely(async (e) => {
  e.target.disabled = true;
  try {
    await flushSave();
    await api(`${base()}/export`, { method: 'POST', body: {} });
    take(await api(base()));
  } finally {
    e.target.disabled = false;
  }
}));
$('#delete').addEventListener('click', safely(async () => {
  if (!confirm(`Delete "${project.title}" with its pictures, clips and videos?`)) return;
  await api(base(), { method: 'DELETE', body: {} });
  clearTimeout(saveTimer);
  saveTimer = null;
  $('#new').click();
}));
$('#quit').addEventListener('click', safely(async () => {
  const busy = runs.some(isActive);
  if (!confirm(busy ? 'Quit and stop the video being made? Finished shots are kept.' : 'Quit Nostalgia Studio?')) return;
  await flushSave();
  await api('/api/quit', { method: 'POST', body: {} });
  clearInterval(poll);
  document.body.replaceChildren(el('p', { class: 'goodbye', textContent: 'Nostalgia Studio is closed. You can close this tab.' }));
}));
window.addEventListener('beforeunload', (e) => {
  if (saveTimer || recorder) e.preventDefault();
});

// ---------- Status ----------
async function refreshStatus() {
  ({ engine, runs } = await api('/api/status'));
  $('#engine').textContent = !engine.ready ? 'AI tools missing' : runs.some(isActive) ? 'Working' : 'Ready';
  $('#engine').classList.toggle('bad', !engine.ready);
  $('#missing').hidden = engine.ready;
  $('#missing').textContent = engine.ready ? '' : `Videos can't be made yet. Missing on this computer: ${engine.missing.join(', ')}.`;
}

let polling = false;
const poll = setInterval(async () => {
  if (polling) return;
  polling = true;
  try {
    const before = JSON.stringify(myRun());
    await refreshStatus();
    if (project && JSON.stringify(myRun()) !== before) {
      const { id } = project;
      const fresh = await api(`/api/projects/${id}`);
      if (project?.id === id) {
        const same = fresh.scenes.map((s) => s.id).join() === project.scenes.map((s) => s.id).join();
        if (same || saveTimer || saving) take(fresh);
        else { // the shots were just written
          project = fresh;
          render();
          await loadProjects();
        }
      }
    }
  } catch { /* the banner already says that the app isn't running */ } finally {
    polling = false;
  }
}, 2000);

(async function boot() {
  const { looks, voices, rules: ideas } = await api('/api/choices');
  for (const s of document.querySelectorAll('.looks')) s.append(...looks.map((l) => el('option', { value: l.id, textContent: l.label })));
  for (const s of document.querySelectorAll('.voices')) {
    s.append(el('option', { value: '', textContent: 'No voice, only words on screen' }), ...voices.map((v) => el('option', { value: v.name, textContent: `Mac voice: ${v.name}` })));
  }
  rules = ideas;
  setUpForm();
  await refreshStatus();
  const budget = await api('/api/budget');
  $('#cost').textContent = budget.paidGenerationEnabled && budget.paidProvider
    ? `Paid service on: ${budget.paidProvider}. Spent $${budget.spentUsd.toFixed(2)} of a $${budget.hardCapUsd.toFixed(2)} limit.`
    : `$0.00. No paid service is connected, and the spending limit is $${budget.hardCapUsd.toFixed(2)}.`;
  const id = location.hash.slice(1);
  if (id) await openProject(id).catch(() => { project = null; render(); });
  await loadProjects();
})().catch((err) => alert(err.message));
