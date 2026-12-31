// Nostalgia Studio front end. Plain JS, no build step.
import { drawWhile, preview, readyPreview, readyStills, takeStills } from './blocks.js';
import { $, draws, el } from './dom.js';
import { meetingPanel } from './meeting-page.js';
import { aboutStory, inShort, settingsPanel, shotChoices } from './episode-page.js';
import { actsByItself, assetBox, modeCards, saveBox, setupInShort, setupPanel, voiceGroups } from './mode-page.js';
import { libraryPanel } from './library-page.js';
import { WORDS } from './stage-words.js';
import { isScript, scriptLines } from './script-lines.js';
import { HUSS, IDEAS, ideaTurns, ideaWall } from './ideas-page.js';
import { nameIn, scenesIn, understand, wishOf } from './understand.js';
import { aboutWriter, ask, paidFor, verdictBox, writerWindow } from './writer-page.js';
import { isAboutMovement, sceneAt } from './change.js';
import { sceneEditor } from './scene-page.js';
import { creditsLeft, voicesWindow } from './voices-page.js';
import { queueList } from './queue-page.js';
import { recordWindow } from './record-page.js';
import { testsWindow } from './tests-page.js';
import { autopilotWindow } from './autopilot-page.js';
import { labWindow } from './lab-page.js';
import { goingPart } from './going-part.js';
import { oneIsHeard } from './heard.js';
import { askForLines } from './lines-first.js';
import { moveWindow } from './move-page.js';
import { stopHere } from './not-right.js';
import { copier, otherStories, part, playSign, saysEarlier, when } from './pilot-parts.js';
import { reportWindow } from './report-page.js';
import { askScenes } from './scenes-part.js';
import { scriptWindow } from './script-page.js';
import { reportList } from './test-picture.js';
import { referencePage } from './reference-page.js';
import { takePanel } from './one-take.js';
import { reviewPanel, whatIsOdd } from './review-page.js';
import { composerPage } from './composer-page.js';
import { asksPanel } from './approval-page.js';
import { getsPanel } from './gets-page.js';
import { meetingWindow } from './meet-window.js';
import { shelfWindow } from './shelf-page.js';
import { tellUpdate, updateWindow } from './update-part.js';

let project = null;
let chosen = null; // ids of the profiles for the new video, once the person chooses them; until then the text decides
let found = []; // ids of the profiles that the text is about
let profiles = []; // everybody and everything that is saved, see library.js
let lights = [];
let film = null; // for the film look: the plan of the open video, with a picture for every cut
let runs = [];
let left = []; // videos that were not finished when the app closed
let looking = null; // the video that the app looks through by itself, { projectId, done, total }
let shownQueue = '';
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
  if (!res.ok) throw Object.assign(new Error(data.error || `Something went wrong (${res.status})`), { fromServer: true });
  return data;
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
  if (seconds < 90) return 'About a minute';
  const minutes = Math.round(seconds / 60);
  return minutes < 90 ? `About ${minutes} minutes` : `About ${(minutes / 60).toFixed(1)} hours`;
}

// ---------- Projects ----------
async function loadProjects() {
  const list = await api('/api/projects');
  // Videos with the same name say when they were changed last, so that somebody finds the one they mean.
  const twice = (p) => list.some((other) => other !== p && other.title === p.title);
  $('#project-list').replaceChildren(...list.map((p) => el('li', {}, el('button', {
    class: project?.id === p.id ? 'link active' : 'link', textContent: p.title, title: p.idea,
    // The first time after an update it takes a moment to open, so the list shows at once that somebody pressed.
    onclick: safely((event) => {
      $('#project-list .active')?.classList.remove('active');
      event.currentTarget.classList.add('active');
      return openProject(p.id);
    }),
  }, twice(p) ? [el('small', { textContent: `Changed ${when(p.updatedAt)}` })] : []))));
}

// In a narrow window the list waits behind one button, so that it doesn't push down what somebody is working on.
const openList = (open) => { $('.sidebar').classList.toggle('open', open); $('#list-open').setAttribute('aria-expanded', String(open)); };
$('#list-open').addEventListener('click', () => openList(!$('.sidebar').classList.contains('open')));

// Goes up with everything that somebody opens. What they asked for last is what they see, also when the answer to something from before comes later.
let openings = 0;
// Gives whether this video is on the page now, so that nobody goes on with another one.
async function openProject(id) {
  const mine = openings += 1;
  await flushSave();
  const found = await api(`/api/projects/${id}`);
  if (mine !== openings) return false;
  const other = project?.id !== id;
  hears(found);
  location.hash = id;
  openList(false);
  render();
  // Whoever comes from further down on another page sees where this one begins. In a small window the next step of a film would lie below the edge then, so it comes into sight too.
  if (other) { scrollTo(0, 0); if (project.direction) toBright(); }
  await loadProjects();
  return mine === openings;
}

// The first page. The arrow of the browser leads from there back to the video that was open.
async function toFirstPage() {
  const mine = openings += 1;
  await flushSave();
  if (mine !== openings) return false;
  project = null;
  if (location.hash) history.pushState(null, '', '/');
  openList(false);
  render();
  scrollTo(0, 0);
  await loadProjects();
  return mine === openings;
}
$('#new').addEventListener('click', safely(async () => { if (await toFirstPage()) $('#idea').focus(); }));
// The arrows of the browser, and two fingers on a trackpad, go from page to page as people know it. Before, only the address changed, and the second time they had left the
// app. A window that is still open belongs to the page that they leave. A video that was deleted meanwhile leads to the first page.
addEventListener('popstate', safely(async () => {
  const id = location.hash.slice(1);
  if (id === (project?.id ?? '')) return;
  for (const box of document.querySelectorAll('dialog[open]')) box.close();
  if (!id) await toFirstPage();
  else await openProject(id).catch(async (err) => { if (!err.fromServer) throw err; history.replaceState(null, '', '/'); await toFirstPage(); });
}));

const FORMS = {
  story: {
    title: 'What is the strange rule in this town?', hint: 'Write one silly rule. The app invents the characters and the rest of the story.',
    placeholder: 'In this town, everyone has to dance before opening a door', look: 'town',
    lengths: [[28, 'About 60 seconds'], [21, 'About 45 seconds'], [14, 'About 30 seconds']],
  },
  star: {
    title: 'What should they do?', hint: 'Say who or what it is, and one silly thing that happens. The app writes the rest.',
    placeholder: 'My cat Biscuit gets a job at a bank and becomes the boss', look: 'film3d',
    lengths: [[10, 'About 15 seconds'], [20, 'About 30 seconds'], [30, 'About 45 seconds']],
  },
  own: { title: '', hint: '', placeholder: '', look: 'film', lengths: [[1, '']] },
  nostalgia: {
    title: 'What happens?', hint: 'One sentence is enough. The app writes the scenes and makes the video.',
    placeholder: 'Bill from my old racing game runs out of gas on a hill, and I bring him the fuel can', look: 'blend',
    lengths: [[6, 'About 30 seconds'], [1, 'About 5 seconds'], [3, 'About 15 seconds'], [9, 'About 45 seconds'], [12, 'About 60 seconds'], [18, 'About 90 seconds']],
  },
  memory: {
    title: 'What do you remember?', hint: 'Say who was there, where you were and what happened. Small details make better shots.',
    placeholder: 'Building a blanket fort with my sister on a rainy Saturday, with flashlights and a stack of comics', look: 'film',
    lengths: [[3, 'About 15 seconds'], [6, 'About 30 seconds'], [9, 'About 45 seconds'], [12, 'About 60 seconds']],
  },
};
let rules = [];
let ready = []; // ideas with a finished story: { mode, idea, count }, count: the scenes that the video needs for it
let nextIdea = () => null;
let looks = [];
const is3d = (look) => !!looks.find((l) => l.id === look)?.stage;
const isFilm = (look) => !!looks.find((l) => l.id === look)?.film;
const isOwn = () => project.options.kind === 'own';
const projectIs3d = () => is3d(project.options.look);
const projectIsFilm = () => isFilm(project.options.look);
const isScenes = () => project.options.kind === 'scenes';
const isComposite = () => project.options.kind === 'composite'; // put together from somebody's own files
const slow = () => ['memory', 'nostalgia', 'scenes', 'composite'].includes(project.options.kind); // told calmly, in full clips
const canMake = () => isOwn() || (projectIs3d() || isComposite() ? engine?.ready3d : engine?.ready);
// The 3D looks tell stories. They are only listed for a memory that already uses one, and the film look only for "In this town".
const lookOptions = (kind, current) => looks.filter((l) => l.id === current || (kind === 'nostalgia' || l.id === 'blend' ? kind === 'nostalgia' && l.id === 'blend' : l.film ? kind === 'story' : !['memory', 'scenes'].includes(kind) || !l.stage)).map((l) => el('option', { value: l.id, textContent: l.label }));
// ---------- The form for a new video: a mode, how to start, and settings that count only for this video ----------
const STARTS = { story: 'From an idea', memory: 'From an idea', star: 'Use my picture', own: 'Use my video', nostalgia: 'From an idea', scenes: 'From an idea' };
let modes = [];
let presets = [];
let voices = [];
let fitting = {}; // the voice for each mode
let spoken = null; // is ElevenLabs connected, and how many credits are left
let mode = null; // the chosen one
let start = 'story'; // options.kind
let settings = null; // { setup, options } of the video that is being thought up, or null for the town and own videos
let usualHint = '';
let added = []; // pictures, videos and characters for it, sent once it exists
const formKind = () => start;
// Whether a new video begins with a quick preview: in the town, and in every kind that is directed here, see hasPreview in src/modes.js.
const beginsSmall = (look) => isFilm(look) || (formKind() === 'memory' && !is3d(look));
const looksOf = (kind) => looks.filter((l) => mode.looks.includes(l.id) || (kind === 'star' && l.stage && !l.film));
const presetNow = () => presets.find((p) => p.id === $('#preset').value);

// ---------- One box: the app reads what is typed and chooses everything itself ----------
let plan = null; // what the words decide, see understand.js
let byHand = false; // true once somebody chooses something themselves; then nothing is changed for them
let picks = []; // pictures and videos dropped into the box: { file, url }
let learned = {}; // what worked before, by mode
let writer = null;
const isPicture = ({ file }) => file.type.startsWith('image/');
const typed = () => $('#idea').value.trim();
// A finished town script that somebody pasted. It is said word for word, unless they switch that off.
const pastedScript = () => mode?.id === 'town' && start === 'story' && isScript(typed());
const wordForWord = () => pastedScript() && $('#exact').checked;

function readPrompt() {
  if (byHand || !modes.length) return showUnderstood();
  const next = understand(typed(), { modes, presets, people: profiles.flatMap((p) => [p.type === 'character' && p.name, p.game]).filter(Boolean) });
  next.look = learned[next.mode]?.look;
  if (plan?.asked) Object.assign(next, plan.asked, { asked: plan.asked, sure: true });
  if (!typed() && picks.some((p) => !isPicture(p))) Object.assign(next, { mode: 'custom', start: 'own' });
  else if (modes.find((m) => m.id === next.mode).starts.includes('star') && next.mode !== 'custom' && picks.some(isPicture)) next.start = 'star';
  const same = plan && JSON.stringify(next) === JSON.stringify(plan);
  plan = next;
  if (same) return showUnderstood();
  mode = modes.find((m) => m.id === plan.mode);
  chooseMode(plan.mode, plan.start);
  modeCards($('#modes'), modes, mode.id, chooseMode);
  drawPicks();
  if (plan.preset) { $('#preset').value = plan.preset; setUpForm(); }
}
function showUnderstood() {
  const nothing = !typed() && !picks.length && !byHand;
  aboutScript();
  $('#exact-row').hidden = !pastedScript();
  if (!pastedScript()) $('#exact').checked = true;
  $('#understood').replaceChildren(...(nothing || !mode ? [] : [
    el('strong', { textContent: mode.name }),
    ` · ${start === 'own' ? 'Your own video, with a high voice and captions' : settings ? setupInShort(settings, looks) : wordForWord() ? scriptInShort() : `about ${townSeconds()} seconds, ${looks.find((l) => l.id === $('#new-look').value)?.label.toLowerCase()}`}`,
    picks.length && !settings && start === 'story' ? '. The town draws its own people, so your picture is not used'
      : start === 'nostalgia' || start === 'scenes' ? withWhom() : picks.some(isPicture) && start !== 'own' ? `, with ${nameIn(typed())}` : '',
    storyReady() ? '. Its story is written already' : '',
  ].filter(Boolean)));
  $('#let-app').hidden = !byHand;
  $('#hand-note').hidden = byHand;
}
// A finished story needs no writer. It is only used as it is, with as many scenes as it has, see readyPlan and readyLines on the server.
function storyReady() {
  const idea = wishOf(typed()).toLowerCase();
  const one = ready.find((r) => r.mode === mode?.base && r.idea.toLowerCase() === idea);
  if (!one || picks.length || !['story', 'memory'].includes(start)) return false;
  if (settings) return !added.length && one.count === scenesIn(settings.setup.seconds, settings.options.pace);
  return isFilm($('#new-look').value) && Number($('#scene-count').value) >= one.count;
}
// Saved characters and things that the text names, and the hero of new pictures.
function withWhom() {
  const drawn = start === 'scenes' ? picks.some((p) => isPicture(p) && roleOf(p) === 'who') : picks.some(isPicture);
  const names = profiles.filter((p) => (chosen ?? found).includes(p.id) && !(drawn && p.type === 'character')).map((p) => p.name);
  if (drawn) names.unshift(`${nameIn(typed())} from your pictures`);
  const opens = start === 'scenes' && picks.some((p) => isPicture(p) && roleOf(p) === 'start') ? ', starting from your picture' : '';
  return `${names.length ? `, with ${names.join(', ')}` : ''}${opens}`;
}
const scriptInShort = () => {
  const lines = scriptLines(typed());
  const words = lines.join(' ').split(' ').length;
  return `your own script, ${lines.length} lines and ${words} words, about ${Math.round(words / 3.4)} seconds`;
};
$('#exact').addEventListener('change', showUnderstood);
const townSeconds = () => plan?.seconds || usual?.mine.length.ideal || 70;

let reading = null;
$('#idea').addEventListener('input', () => {
  if (plan?.asked) plan = null; // the answers were about another text
  clearTimeout(reading);
  reading = setTimeout(() => { readPrompt(); showFound().catch(() => {}); }, 250);
});
// A click on the kind that the app has marked already changes nothing in it, but it was chosen by hand all the same.
for (const event of ['change', 'input', 'click']) $('#by-hand').addEventListener(event, (e) => {
  if (!e.isTrusted || byHand || e.target.closest('#usual, #own-file, #star-file') || (event === 'click' && !e.target.matches('#modes input, #starts input'))) return;
  byHand = true;
  showUnderstood();
});
$('#let-app').addEventListener('click', () => { byHand = false; plan = null; readPrompt(); });

async function addPicks(files) {
  // Characters and things that somebody prepared, all in one file.
  for (const file of [...files].filter((f) => /\.nostalgia$/i.test(f.name))) {
    const saved = await api('/api/library/import', { method: 'POST', raw: file, type: 'application/json' });
    await loadProfiles();
    $('#picked').after(el('p', { class: 'hint', role: 'status', textContent: `Saved: ${saved.map((p) => p.name).join(', ')}. Name them in your text to use them.` }));
  }
  picks.push(...[...files].filter((f) => /^(image|video)\//.test(f.type) || /\.(mov|mp4|m4v)$/i.test(f.name)).map((file) => ({ file, url: URL.createObjectURL(file) })));
  showPicks();
}
// In the scene editor a picture is the character, or what the first scene starts with. Only one can be the start.
const ROLES = [['who', 'My character'], ['start', 'The first scene']];
const roleOf = (p) => p.role ?? (/\b(scene|place|room|frame|this (picture|photo|image))\b/i.test(typed()) && p === picks.find(isPicture) ? 'start' : 'who');
function showPicks() {
  drawPicks();
  readPrompt();
  if (picks.length && start === 'scenes') drawPicks();
}
function drawPicks() {
  $('#picked').replaceChildren(...picks.map((p) => el('div', {}, [pickedOne(p), start === 'scenes' && isPicture(p) ? el('select', { class: 'role', 'aria-label': 'What this picture is', onchange: (e) => { if (e.target.value === 'start') for (const x of picks) x.role = 'who'; p.role = e.target.value; showPicks(); } }, ROLES.map(([value, textContent]) => el('option', { value, textContent, selected: roleOf(p) === value }))) : null])));
}
const pickedOne = (p) => el('button', { type: 'button', title: `Take out ${p.file.name}`, onclick: () => {
    URL.revokeObjectURL(p.url);
    picks = picks.filter((x) => x !== p);
    showPicks();
  } }, [isPicture(p) ? el('img', { src: p.url, alt: p.file.name }) : el('video', { src: p.url, muted: true, preload: 'metadata' }), el('span', { textContent: '\u00d7', 'aria-hidden': 'true' })]);
$('#pick-files').addEventListener('click', () => $('#files').click());
$('#files').addEventListener('change', safely(async (e) => { const files = [...e.target.files]; e.target.value = ''; await addPicks(files); }));
const box = $('#ask');
for (const event of ['dragenter', 'dragover']) box.addEventListener(event, (e) => { e.preventDefault(); box.classList.add('over'); });
for (const event of ['dragleave', 'drop']) box.addEventListener(event, () => box.classList.remove('over'));
box.addEventListener('drop', safely(async (e) => { e.preventDefault(); await addPicks([...e.dataTransfer.files]); }));

// Only what the words did not say, and never more than two questions.
async function askMissing() {
  if (byHand || start === 'own' || wordForWord()) return true;
  const said = {};
  if (!plan.sure) {
    const names = { cinematic: 'Like a film', cartoon: 'A funny cartoon', ...(picks.some(isPicture) && { scenes: 'Bring my pictures to life' }), pov: 'Something I remember', gaming: 'A childhood game', town: 'In this town' };
    const kind = await ask('What kind of video is it?', [...Object.entries(names).map(([value, label]) => ({ value, label })), { value: plan.mode, label: 'You choose', best: true }]);
    if (!kind) return false;
    said.mode = kind;
  }
  if (!plan.seconds) {
    const id = said.mode || plan.mode;
    const before = learned[id]?.seconds;
    const usually = before || (id === 'town' ? usual.mine.length.ideal : modes.find((m) => m.id === id).settings.setup?.seconds || 30);
    const seconds = await ask('How long should it be?', [...(id === 'town' ? [30, 50, 70, 90] : [15, 30, 60, 90]).map((value) => ({ value, label: `${value} seconds` })), { value: usually, label: before ? `Like last time (${usually})` : `You choose (${usually})`, best: true }]);
    if (!seconds) return false;
    said.seconds = seconds;
  }
  if (Object.keys(said).length) {
    plan = { ...plan, asked: said };
    readPrompt();
  }
  return true;
}

function aboutScript() {
  if (writer) $('#writer-line').textContent = `${wordForWord() ? 'Your own words are used, so nobody writes a script and it costs nothing.' : storyReady() ? 'The script came with the app and costs nothing. With another idea, a new one is written.' : aboutWriter(writer)} ${spoken?.ready && !spoken.onlyHere ? 'Pictures and video are made on this Mac for free. The voice comes from ElevenLabs, with credits of your plan.' : 'Pictures, video and voice are made on this Mac for free.'}`;
}
function showWriter(now) {
  writer = now;
  aboutScript();
  $('#cost').textContent = `Claude has cost $${writer.spentUsd.toFixed(2)} this month, and your limit is $${writer.limitUsd.toFixed(2)}. Everything else is free.`;
}
$('#writer-open').addEventListener('click', () => writerWindow($('#writer'), {
  now: writer,
  save: async (change) => { showWriter(await api('/api/writer', { method: 'PUT', body: change })); return writer; },
}));

const openVoices = safely(async (what) => voicesWindow($('#voices'), {
  connects: what === 'connect',
  now: await api('/api/voices'),
  save: async (change) => { const state = await api('/api/voices', { method: 'PUT', body: change }); await takeVoices(); return state; },
  listen: (what) => api('/api/voices/listen', { method: 'POST', body: what }),
}));
$('#voices-open').addEventListener('click', openVoices);
$('#record-open').addEventListener('click', () => recordWindow($('#record'), {
  look: (asked) => api(`/api/record?${new URLSearchParams(asked)}`),
  use: ({ mode, id }, on) => api('/api/record/noticed', { method: 'PUT', body: { mode, id, on } }),
  open: safely(openProject),
  modes: Object.fromEntries(modes.filter((m) => !m.own).map((m) => [m.id, m.name])),
}));
// Starts with the words of the video that is open, if there is one.
$('#script-open').addEventListener('click', () => scriptWindow($('#script'), {
  start: project ? { text: project.scenes.map((s) => s.narration.trim()).filter(Boolean).join('\n'), mode: project.setup?.base ?? project.mode, seconds: project.setup?.seconds, title: project.title } : {},
  modes: Object.fromEntries(modes.filter((m) => !m.own).map((m) => [m.id, m.name])),
  check: (script) => api('/api/script', { method: 'POST', body: script }),
  openings: (script) => api('/api/script/openings', { method: 'POST', body: script }),
}));
const openTests = () => testsWindow($('#tests'), {
  load: () => api('/api/tests'),
  start: (only) => api('/api/tests', { method: 'POST', body: { what: 'start', only } }),
  stop: () => api('/api/tests', { method: 'POST', body: { what: 'stop' } }),
  judge: (id, said) => api(`/api/tests/${id}`, { method: 'PUT', body: said }),
  use: (quality) => api('/api/tests/size', { method: 'PUT', body: { quality } }),
  voice: () => !!spoken?.ready,
  connect: openVoices,
  open: safely(openProject),
});
$('#tests-open').addEventListener('click', openTests);
// The Autopilot and the AI Lab open each other, but only one of them is open at a time.
const openLab = (at = null, take = null) => { $('#pilot').close(); labWindow($('#lab'), { api, open: safely(openProject), pilot: openPilot, at, take }); };
const openPilot = ({ line = null } = {}) => { $('#lab').close(); autopilotWindow($('#pilot'), { api, open: openFilm, lab: openLab, voices: openVoices, line }); };
// In a small window the one bright button of a film lies below the edge, and nobody looks for what they can't see.
const toBright = () => { if (isComposite() && $('#asks').hidden) [...$('#composer').querySelectorAll('.primary')].find((b) => b.offsetParent)?.scrollIntoView({ block: 'nearest' }); };
// watch: somebody wants to see the finished film. It comes to the top and plays, wherever the page stood before. A browser that wants a press on the film itself
// for that shows its own sign on it.
const openFilm = safely(async (id, scene, { watch } = {}) => {
  if (!await openProject(id)) return;
  const film = watch && !$('#film').hidden && $('#film').querySelector('video');
  if (film) { $('#film').scrollIntoView({ block: 'start' }); film.play().catch(() => {}); return; }
  if (scene && isComposite()) composer.openScene(scene);
  toBright();
});
// What the inspector says about the video that is open.
const openReport = () => { const at = base(); reportWindow($('#inspection'), { title: project.title, scenes: askScenes(api, at), change: filmStop && (({ scene, at: second }) => review.open(scene, { wrong: { at: filmStop.into(scene, second) } })), load: () => api(`${at}/inspect`), act: (what, body = {}) => api(`${at}/${what}`, { method: 'POST', body }), say: (body) => api(`${at}/feedback`, { method: 'PUT', body }) }); };
$('#pilot-open').addEventListener('click', openPilot);
$('#lab-open').addEventListener('click', () => openLab());
// What a video that the Autopilot made is like now is only known to the server.
$('#pilot').addEventListener('close', safely(async () => {
  await loadProjects();
  // Somebody may have said yes there to a scene of the film that is open here.
  if (project?.direction) { const [{ id }, now] = [project, await api(base())]; if (project?.id === id && !isTyping()) take(now); }
}));
// The sizes that this Mac has proved in its tests that it can film can be chosen for every video.
async function offerSizes() {
  const { sizes: { can } } = await api('/api/tests');
  const size = (s) => (can.length < 2 ? 'Best' : s.id === 'full' ? `Usual (${s.width}x${s.height})` : `Sharper (${s.width}x${s.height}), takes ${s.times} times as long`);
  $('#quality').replaceChildren(...can.map((s) => el('option', { value: s.id, textContent: size(s) })), el('option', { value: 'draft', textContent: 'Quick draft' }));
  $('#quality').value = project?.options.quality ?? 'full';
}
$('#tests').addEventListener('close', () => offerSizes().catch((err) => console.error(err)));

// The voices that can be chosen, and the one for each kind of video.
async function takeVoices(choices) {
  const from = choices ?? await api('/api/choices');
  ({ voices, fitting } = from);
  spoken = await api('/api/voices');
  for (const s of document.querySelectorAll('.voices')) {
    const now = s.value;
    s.replaceChildren(el('option', { value: '', textContent: 'No voice, only words on screen' }), ...Object.entries(voiceGroups(voices)).map(([label, list]) => el('optgroup', { label }, list.map(([value, textContent]) => el('option', { value, textContent })))));
    s.value = now;
  }
  aboutScript();
  if (!project) return;
  await flushSave();
  take(await api(base()));
  refresh();
}
// "Jade", without the words that describe the voice in a list.
const speakerOf = (id) => voices.find((v) => v.name === id)?.label.split(',')[0] || 'The new voice';
// Right where a video is made: who speaks in it, and what to do when that isn't the voice that fits.
const usesVoice = () => !isOwn() && !project.options.narrator && !!project.options.voice && !!project.scenes.length;
function showSpeaker(busy) {
  const { voice } = project.options;
  const what = !usesVoice() || busy || !spoken ? null
    : !actsByItself(voice) ? [`${voice === 'Town narrator' ? 'The older free voice' : `${speakerOf(voice)}, a free voice,`} speaks in this video.`, `Use ${speakerOf(project.fitting)} instead`, () => { project.options.voice = project.fitting; $('#voice').value = project.fitting; changed(); renderSetup(); refresh(); }]
      : spoken.onlyHere ? [`${speakerOf(voice)} can't speak while "Only on this Mac" is switched on at the top, so a free voice does.`]
        : !spoken.ready ? [`${speakerOf(voice)} from ElevenLabs should speak in this video, but your account is not connected here yet. Until then a free voice speaks.`, 'Connect it', openVoices] : null;
  $('#speaker').hidden = !what;
  if (what) $('#speaker').replaceChildren(el('span', { textContent: what[0] }), ...(what[1] ? [el('button', { textContent: what[1], onclick: what[2] })] : []));
}

function takeModes(all) {
  ({ modes, presets } = all);
  modeCards($('#modes'), modes, mode?.id, chooseMode);
}
function chooseMode(id, from) {
  mode = modes.find((m) => m.id === id) || modes[0];
  start = from || mode.starts[0];
  $('#starts').hidden = mode.starts.length < 2;
  $('#starts').replaceChildren(...mode.starts.map((kind) => el('label', {}, [el('input', { type: 'radio', name: 'kind', value: kind, checked: kind === start, onchange: () => { start = kind; setUpForm(); } }), STARTS[kind]])));
  listPresets();
  setUpForm();
}
function listPresets() {
  const mine = presets.filter((p) => p.mode === mode.id);
  $('#preset-row').hidden = !mine.length;
  $('#preset').replaceChildren(el('option', { value: '', textContent: `${mode.name}, as usual` }), ...mine.map((p) => el('option', { value: p.id, textContent: p.name })));
  $('#preset-delete').hidden = true;
}
$('#preset').addEventListener('change', () => {
  const preset = presetNow();
  $('#preset-delete').hidden = !preset;
  if (preset && preset.kind !== start && mode.starts.includes(preset.kind)) {
    start = preset.kind;
    $(`#starts [value=${start}]`).checked = true;
  }
  setUpForm();
});
$('#preset-delete').addEventListener('click', safely(async () => {
  if (!confirm(`Delete the preset "${presetNow().name}"? Videos made with it stay as they are.`)) return;
  takeModes(await api(`/api/presets/${presetNow().id}`, { method: 'DELETE', body: {} }));
  listPresets();
  setUpForm();
}));

// The settings a new video starts with. Changing them here changes nothing for other videos.
function setUpSettings() {
  settings = mode.base === 'town' || start === 'own' ? null : structuredClone(presetNow()?.settings || mode.settings);
  document.body.dataset.setup = settings ? 'yes' : 'no';
  if (!settings) return;
  const { options } = settings;
  if (plan && !byHand) {
    Object.assign(options, plan.options, !plan.options.look && plan.look && { look: plan.look });
    if (plan.seconds) settings.setup.seconds = Math.min(90, Math.max(5, plan.seconds));
  }
  const fits = fitting[mode.base] || fitting.custom;
  if (options.voice === 'first') options.voice = fits;
  const list = looksOf(start);
  if (!list.some((l) => l.id === options.look)) options.look = (start === 'star' && list.find((l) => l.id === 'film3d') || list[0]).id;
  const changed = () => {
    $('#setup-summary').textContent = `Settings: ${setupInShort(settings, looks)}`;
    showForm();
  };
  setupPanel($('#setup-panel'), { settings, looks: list, lights: start === 'nostalgia' ? lights : [], voices, fitting: fits, star: start === 'star', changed });
  $('#setup-buttons').replaceChildren(...(mode.own
    ? [el('button', { type: 'button', class: 'danger', textContent: 'Delete this mode', onclick: safely(async () => {
      if (!confirm(`Delete the mode "${mode.name}"? Videos made with it stay as they are.`)) return;
      const all = await api(`/api/presets/${mode.id}`, { method: 'DELETE', body: {} });
      mode = null;
      takeModes(all);
      chooseMode(modes[0].id);
      takeModes(all);
    }) })]
    : [
      el('button', { type: 'button', textContent: `Use these for every new ${mode.name} video`, onclick: safely(async () => { takeModes(await api(`/api/modes/${mode.id}`, { method: 'PUT', body: settings })); chooseAgain(); }) }),
      ...(mode.changed ? [el('button', { type: 'button', class: 'quiet', textContent: 'Back to the standard', onclick: safely(async () => { takeModes(await api(`/api/modes/${mode.id}`, { method: 'DELETE', body: {} })); chooseAgain(); }) })] : []),
    ]));
  $('#setup-save').replaceChildren(saveBox(async (body) => {
    const kept = $('#idea').value;
    takeModes(await api('/api/presets', { method: 'POST', body: { ...body, mode: mode.id, kind: start, ...settings } }));
    const now = $('#preset').value;
    listPresets();
    $('#preset').value = now;
    $('#idea').value = kept;
  }));
  changed();
}
// The same mode with its new usual settings, without losing what is typed.
function chooseAgain() {
  mode = modes.find((m) => m.id === mode.id);
  $('#preset').value = '';
  setUpSettings();
}

let nextAdded = 1;
// How the pictures of the new video are used. Whoever the app makes up is shown before a scene uses it, unless somebody switches that off.
const asUsual = () => ({ ways: {}, fresh: true });
let using = asUsual();
const showAdded = assetBox($('#new-assets'), {
  list: () => added.map((a) => ({ ...a, how: a.way ?? using.ways[a.sort ?? 'character'] ?? 'preserve' })),
  way: async (id, { way, words, sort }) => { const one = added.find((a) => a.id === id); Object.assign(one, sort && { sort }, way && { way }, words && { description: words }); },
  kinds: () => ({ ways: using.ways, set: (sort, way) => { using.ways = { ...using.ways, [sort]: way }; showAdded(); }, fresh: using.fresh, setFresh: (on) => { using.fresh = on; } }),
  add: async ({ file, ...what }) => { added.push({ ...what, id: `new-${nextAdded++}`, raw: file, url: file ? URL.createObjectURL(file) : what.url ?? null }); countAdded(); },
  change: async () => {},
  remove: async (id) => { added = added.filter((a) => a.id !== id); countAdded(); },
  library: () => api('/api/library'),
  pickFile,
});
function countAdded() {
  $('#assets-summary').textContent = `Your pictures, videos and characters${added.length ? ` (${added.length})` : ''}`;
}
const setWay = (id, asset, { sort, ...what }) => (sort ? api(`/api/projects/${id}/assets/${asset}`, { method: 'PUT', body: { sort } }) : api(`/api/projects/${id}/approval/ways`, { method: 'PUT', body: { of: asset, ...what } }));
async function sendAsset(id, { kind, name, description = '', sort = '', way, raw, from }) {
  const saved = await (from ? api(`/api/projects/${id}/assets`, { method: 'POST', body: { from } }) : raw
    ? api(`/api/projects/${id}/assets?${new URLSearchParams({ kind, name, description, sort })}`, { method: 'POST', raw, type: raw.type || (kind === 'video' ? 'video/mp4' : 'image/png') })
    : api(`/api/projects/${id}/assets`, { method: 'POST', body: { kind, name, description, sort } }));
  return (raw || from) && way ? setWay(id, saved.assets.at(-1).id, { way }) : saved;
}
async function sendAdded(id) {
  let styled = false;
  for (const one of added) {
    const { assets } = await sendAsset(id, one);
    // The first picture sets the style, as its card says.
    if (one.kind === 'image' && !styled && !one.plain) {
      styled = true;
      await api(`/api/projects/${id}/assets/${assets.at(-1).id}`, { method: 'PUT', body: { use: true } });
    }
  }
}
function showKind(kind, look) {
  document.body.dataset.kind = kind;
  document.body.dataset.maker = isFilm(look) ? 'film' : is3d(look) ? '3d' : 'ai';
}
function showForm() {
  const look = settings ? settings.options.look : $('#new-look').value;
  showKind(formKind(), look);
  const [first, second] = ['video', 'pictures'].map((what) => $(`#new-form [name=go][value=${what}]`));
  showUnderstood();
  first.textContent = beginsSmall(look) ? 'Make a quick preview' : 'Make my video';
  second.textContent = isFilm(look) ? 'Only write the story' : 'Show me the pictures first';
  $('#small-first').hidden = !beginsSmall(look);
  $('#small-first span').textContent = `First you get ${isFilm(look) ? 'a small, quick preview. When you like it, one more button makes the full video.' : 'a quick preview: the painted pictures, with the voice, the sounds and the words. When you like it, one more button films it.'}`;
}

function setUpForm() {
  const kind = formKind();
  const form = mode.base === 'town' || kind === 'star' || kind === 'own' ? FORMS[kind] : { ...FORMS.memory, title: mode.ask, placeholder: mode.example, hint: mode.base === 'pov' ? FORMS.memory.hint : 'Say who is in it, where it is and what happens. The app writes the shots.' };
  usualHint = form.hint;
  $('#idea-hint').textContent = usualHint;
  $('#surprise-row').hidden = kind !== 'story';
  $('#scene-count').replaceChildren(...form.lengths.map(([value, label]) => el('option', { value, textContent: label })));
  $('#new-look').replaceChildren(...lookOptions(kind));
  $('#new-look').value = form.look;
  setUpSettings();
  showForm();
  // A story needs a narrator, so it starts with the one that fits.
  $('#new-voice').value = ['memory', 'nostalgia'].includes(kind) ? '' : fitting.town;
  // A saved kind of town video brings its own episode settings, look and voice.
  const saved = mode.base === 'town' && (presetNow()?.settings || (mode.own && mode.settings));
  $('#usual').hidden = !!saved;
  if (saved) {
    $('#new-look').value = saved.options.look;
    if (voices.some((v) => v.name === saved.options.voice)) $('#new-voice').value = saved.options.voice;
    showForm();
  }
}
$('#new-look').addEventListener('change', showForm);

// Characters, vehicles, props and places: once for the new video, once for the open one.
const newLibrary = libraryPanel($('#new-library'), {
  api, safely, used: () => chosen ?? found,
  use: async (id, on) => {
    const now = chosen ?? found;
    chosen = on ? [...new Set([...now, id])] : now.filter((x) => x !== id);
    await showFound();
  },
});
async function loadProfiles() {
  profiles = await api('/api/library');
  plan = plan?.asked ? plan : null;
  readPrompt();
  await showFound();
}
async function showFound() {
  const text = typed();
  profiles = await api('/api/library');
  found = text ? await api(`/api/library/mentioned?text=${encodeURIComponent(text)}`) : [];
  newLibrary.draw();
  showUnderstood();
}

const library = libraryPanel($('#library'), {
  api, safely, used: () => project?.uses || [],
  use: async (id, on) => {
    await flushSave();
    const saved = await api(`${base()}/uses/${id}`, { method: on ? 'PUT' : 'DELETE', body: {} });
    project.uses = saved.uses;
    take(saved);
  },
  setWay: async (id, what) => {
    await flushSave();
    const saved = await setWay(project.id, id, what);
    project.uses = saved.uses;
    take(saved);
  },
});

// One scene that is written already, to judge the look before making a story.
$('#first-test').addEventListener('click', safely(async () => {
  $('#first-test').disabled = true;
  try {
    const created = await api('/api/projects', { method: 'POST', body: { idea: 'A cartoon hero needs help on a hillside', mode: 'gaming', starter: 'first-test', then: 'pictures', tries: 3, uses: chosen ?? found, options: { kind: 'nostalgia', light: settings.options.light } } });
    await refreshStatus();
    await openProject(created.id);
  } finally {
    $('#first-test').disabled = false;
  }
}));

// The star's picture is chosen or pasted, and sent once the video exists.
let starPicture = null;
function setStar(file) {
  if (file && !file.type.startsWith('image/')) return;
  starPicture = file || null;
  URL.revokeObjectURL($('#star-preview').src);
  $('#star-preview').hidden = !file;
  if (file) $('#star-preview').src = URL.createObjectURL(file);
  $('#star-text').textContent = file ? 'This is your star. Click to choose another picture.' : 'Choose a picture, or paste one here';
}
// A clip the person filmed only needs the clip itself.
let ownClip = null;
function setOwn(file) {
  ownClip = file || null;
  URL.revokeObjectURL($('#own-preview').src);
  $('#own-preview').hidden = !file;
  if (file) $('#own-preview').src = URL.createObjectURL(file);
  $('#own-text').textContent = file ? `${file.name} is ready. Click to choose another one.` : 'Choose a video you filmed';
}
$('#own-pick').addEventListener('click', () => $('#own-file').click());
$('#own-file').addEventListener('change', (e) => { if (e.target.files[0]) setOwn(e.target.files[0]); e.target.value = ''; });
async function makeOwn() {
  if (!ownClip) throw new Error('Choose a video first.');
  const button = $('#new-form [name=go][value=video]');
  const idea = ownClip.name.replace(/\.\w+$/, '') || 'My video';
  button.disabled = true;
  button.textContent = 'Getting your video ready';
  let created;
  try {
    created = await api('/api/projects', { method: 'POST', body: { idea, mode: mode.id, options: { kind: 'own' } } });
    await api(`/api/projects/${created.id}/clip`, { method: 'POST', raw: ownClip, type: ownClip.type || 'video/mp4' });
    await api(`/api/projects/${created.id}/runs`, { method: 'POST', body: { kind: 'own' } });
  } catch (err) {
    if (created) await api(`/api/projects/${created.id}`, { method: 'DELETE', body: {} }).catch(() => {});
    throw err;
  } finally {
    button.disabled = false;
    button.textContent = 'Make my video';
  }
  setOwn(null);
  await refreshStatus();
  await openProject(created.id);
}
$('#star-pick').addEventListener('click', () => $('#star-file').click());
$('#star-file').addEventListener('change', (e) => { if (e.target.files[0]) setStar(e.target.files[0]); e.target.value = ''; });
document.addEventListener('paste', (e) => {
  const { files } = e.clipboardData;
  if (!files.length || $('#new-form').hidden) return;
  e.preventDefault();
  safely(addPicks)([...files]);
});
$('#surprise').addEventListener('click', () => {
  // Somebody who chose a kind by hand gets ideas for that kind. When every finished story was shown, the writer gets to work.
  const kind = byHand ? mode.base : null;
  const examples = [...IDEAS, ...ready, ...modes.map((m) => ({ mode: m.base, idea: m.example }))].filter((e) => (kind === 'custom' ? ['cartoon', 'cinematic'].includes(e.mode) : e.mode === kind));
  const more = !kind || kind === 'town' ? rules.map((r) => `In this town, ${r}`) : examples.map((e) => e.idea);
  const others = more.filter((idea) => idea !== typed());
  write(nextIdea(kind) ?? others[Math.floor(Math.random() * others.length)] ?? more[0], byHand);
});

// The examples of the start page. Words that somebody wrote themselves can be brought back.
let myWords = '';
let given = ''; // the last idea that came from the app
// stay: everything that was chosen by hand stays as it is.
function write(text, stay = false) {
  // An idea of the app that nobody changed can be found again, so only other words are worth keeping.
  if (typed() && typed() !== given) myWords = typed();
  if (myWords === text) myWords = '';
  given = text;
  $('#idea').value = text;
  byHand = stay;
  plan = null;
  readPrompt();
  brightStart();
  showFound().catch(() => {});
  $('#my-words').hidden = !myWords;
  $('#idea').focus({ preventScroll: true });
  scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
const showIdeas = ideaWall($('#idea-wall'), { modes: () => modes, use: write });
$('#my-words').addEventListener('click', () => write(myWords, byHand));

// The huss story is already written, so its shots go straight to the picture maker.
$('#huss').addEventListener('click', () => { $('#idea').value = HUSS; readPrompt(); brightStart(); $('#idea-hint').textContent = 'Your huss story is written already, so it keeps its own length.'; });
$('#idea').addEventListener('input', () => { $('#idea-hint').textContent = usualHint; });

$('#new-form').addEventListener('submit', safely(async (e) => {
  e.preventDefault();
  const button = e.submitter?.value || 'video';
  clearTimeout(reading);
  readPrompt();
  if (formKind() === 'own') {
    ownClip ||= picks.find((p) => !isPicture(p))?.file;
    await makeOwn();
    return startOver();
  }
  if (!typed()) { $('#idea').focus(); throw new Error('Write what you want to make first.'); }
  if ($('#idea').value !== HUSS && !(await askMissing())) return;
  const star = formKind() === 'star';
  const pictures = picks.filter(isPicture);
  if (star && !starPicture && pictures.length) starPicture = pictures[0].file;
  // Whoever is in the first picture is the one the prompt is about.
  const hero = formKind() === 'nostalgia';
  const directed = formKind() === 'scenes';
  const opening = directed ? pictures.find((p) => roleOf(p) === 'start') : null;
  const heroPictures = hero || directed ? pictures.filter((p) => p !== opening).slice(0, 8) : [];
  if (settings && !hero && !directed) for (const p of picks) {
    if (star && p.file === starPicture) continue;
    const who = isPicture(p) && !star && p === pictures[0];
    added.push({ kind: who ? 'character' : isPicture(p) ? 'image' : 'video', name: who ? nameIn(typed()) : p.file.name.replace(/\.\w+$/, ''), raw: p.file, plain: true });
  }
  if (star && !starPicture) throw new Error('Choose a picture of your star first.');
  const look = settings ? settings.options.look : $('#new-look').value;
  // full: without a preview, for somebody who leaves the Mac alone for a night.
  const then = (beginsSmall(look) && { video: 'preview', pictures: isFilm(look) ? 'write' : 'pictures', full: 'video' }[button]) || button;
  const created = await api('/api/projects', {
    method: 'POST',
    body: {
      uses: ((hero || directed) && chosen) || undefined,
      exact: wordForWord() || undefined,
      idea: byHand || wordForWord() ? $('#idea').value : wishOf($('#idea').value),
      ...(!settings && !byHand && plan?.seconds && { episode: { length: { ideal: plan.seconds } } }),
      sceneCount: Number($('#scene-count').value),
      then,
      mode: mode.id,
      preset: $('#preset').value || undefined,
      wait: (added.length > 0 && !!settings) || heroPictures.length > 0 || !!opening,
      setup: settings?.setup,
      approval: using,
      starter: formKind() === 'story' && $('#idea').value === HUSS ? 'huss' : undefined,
      options: settings ? { ...settings.options, kind: formKind() } : { kind: formKind(), movement: $('#new-movement').value, year: $('#new-year').value || null, look: $('#new-look').value, firstPerson: formKind() === 'memory' && $('#new-view').value === 'yes', voice: $('#new-voice').value },
    },
  });
  const more = !!settings && added.length > 0;
  if (star || more || heroPictures.length || opening) {
    try {
      if (star) await api(`/api/projects/${created.id}/reference`, { method: 'POST', raw: starPicture, type: starPicture.type });
      if (more) await sendAdded(created.id);
      if (opening) await api(`/api/projects/${created.id}/opening`, { method: 'POST', raw: opening.file, type: opening.file.type });
      for (const { file } of heroPictures) await api(`/api/projects/${created.id}/pictures`, { method: 'POST', raw: file, type: file.type });
    } catch (err) {
      added = added.filter((a) => !a.plain);
      await api(`/api/projects/${created.id}`, { method: 'DELETE', body: {} }); // nothing can be made without the picture
      throw err;
    }
    await api(`/api/projects/${created.id}/runs`, { method: 'POST', body: { kind: 'write', sceneCount: Number($('#scene-count').value), then } });
    setStar(null);
    if (more) { added = []; using = asUsual(); countAdded(); showAdded(); }
  }
  startOver();
  await refreshStatus();
  await openProject(created.id);
}));
function startOver() {
  myWords = '';
  $('#my-words').hidden = true;
  $('#idea').value = '';
  brightStart();
  for (const { url } of picks) URL.revokeObjectURL(url);
  picks = [];
  chosen = null;
  found = [];
  byHand = false;
  plan = null;
  showPicks();
}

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
  const { id, scenes, direction } = project;
  const [sent, whole] = [scenes.map(changesOf), newWhole()];
  saving = api(`/api/projects/${id}`, { method: 'PUT', body: { ...whole, scenes: sent, part: true, knows: [...known.keys()], options: newOptions(), words: direction && newLines() } });
  // As it was sent, because the scene on the page may be another one before the answer comes.
  const own = sent.map((s) => [s.id, WORKED_OUT.filter((k) => s[k] !== undefined).map((k) => [k, JSON.stringify(s[k])])]);
  const wholeSent = Object.fromEntries(Object.entries(whole).map(([k, v]) => [k, JSON.stringify(v)]));
  try {
    const saved = await saving;
    if (project?.id === id) { for (const [scene, parts] of own) Object.assign(known.get(scene) ?? {}, Object.fromEntries(parts)); Object.assign(wholeKnown, wholeSent); take(saved); }
    $('#save-state').textContent = 'Saved';
  } catch (err) {
    saveTimer ??= setTimeout(() => {}, 0); // still unsaved, so the next save tries again
    throw err;
  } finally {
    saving = null;
  }
}

// The work on a video can change a scene while somebody types in it. So only what somebody changed here is sent, and everything that they
// did not change is taken from the app.
let known = new Map(); // scene id -> what the app has for it, each part as text
// What the app works out by itself from a change, such as how long a scene of own files is. Whatever it makes of it is taken over, as long as nobody has changed it once
// more here meanwhile.
const WORKED_OUT = ['composite', 'durationSec', 'sayAt'];
let stale = false; // the cards show something from before
// The whole video as the app has it. Whatever differs from it from now on was changed on this page, also when the page is drawn anew before it is saved.
const hears = (all) => { project = all; project.cast ??= {}; know(all.scenes); knowLines(all.direction?.words); knowOptions(all.options); for (const k of WHOLE) wholeKnown[k] = JSON.stringify(all[k]); };
const SHOWN = ['title', 'narration', 'visual', 'motion', 'still', 'stage', 'notes', 'durationSec'];
const know = (all) => { known = new Map(all.map((s) => [s.id, Object.fromEntries(Object.entries(s).map(([k, v]) => [k, JSON.stringify(v)]))])); };
const partsOf = (...all) => new Set(all.flatMap(Object.keys));
// The same for what the viewer says in a film: { key: text }, see write() in composer-page.js. Only the lines that were written here are sent, and what was written here
// stays, whatever comes back meanwhile.
let linesKnown = {};
const knowLines = (words) => { linesKnown = { ...words }; };
const newLines = () => Object.fromEntries(Object.entries(project.direction?.words ?? {}).filter(([key, text]) => text !== (linesKnown[key] ?? '')));
function takeDirection(saved) {
  const words = { ...saved.words, ...newLines() };
  project.direction = { ...saved, ...(Object.keys(words).length && { words }) };
  knowLines(saved.words);
}
// And for the settings of the whole video, such as who speaks in it: the window of the Autopilot, the AI Lab and the work itself change them too. As long as the page sent
// all of them, a page that was open while a voice said the lines of a film took that voice out again with the next change on it, and the film came out without a word.
let optionsKnown = {};
const inWords = (v) => String(v ?? ''); // what comes out of a field is always text
const knowOptions = (options) => { optionsKnown = { ...options }; };
const newOptions = () => Object.fromEntries(Object.entries(project.options).filter(([key, v]) => inWords(v) !== inWords(optionsKnown[key])));
function takeOptions(saved) {
  const mine = newOptions();
  const fresh = [...partsOf(project.options, saved)].filter((key) => !Object.hasOwn(mine, key) && inWords(saved[key]) !== inWords(project.options[key]));
  for (const key of fresh) if (saved[key] === undefined) delete project.options[key]; else project.options[key] = saved[key]; // the cards hold on to this one
  knowOptions(saved);
  if (fresh.length) showOptions();
}
function showOptions() {
  for (const key of ['people', 'look', 'light', 'quality', 'voice', 'pitch', 'tune', 'musicLevel']) $(`#${key}`).value = project.options[key];
  $('#year').value = project.options.year ?? '';
  for (const key of ['firstPerson', 'sameLook', 'captions', 'effects']) $(`#${key}`).checked = project.options[key];
}
// These are sent in one piece each, and only when they were changed here: another window may have changed them since this page was opened.
const WHOLE = ['title', 'cast', 'lines', 'setup'];
const wholeKnown = {};
const newWhole = () => Object.fromEntries(WHOLE.filter((k) => JSON.stringify(project[k]) !== wholeKnown[k]).map((k) => [k, project[k]]));
function changesOf(scene) {
  const old = known.get(scene.id);
  if (!old) return scene;
  return Object.fromEntries([['id', scene.id], ...[...partsOf(old, scene)].filter((k) => JSON.stringify(scene[k]) !== old[k]).map((k) => [k, scene[k] ?? null])]);
}
const isBox = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function takeScenes(all) {
  for (const s of all) {
    const [mine, old] = [project.scenes.find((x) => x.id === s.id), known.get(s.id)];
    if (!mine || !old) continue;
    for (const k of partsOf(mine, s)) {
      const [here, there] = [JSON.stringify(mine[k]), JSON.stringify(s[k])];
      if (here === there || here !== old[k]) continue; // the same, or changed by hand
      if (isBox(mine[k]) && isBox(s[k])) { // the cards hold on to this one
        for (const x of Object.keys(mine[k])) delete mine[k][x];
        Object.assign(mine[k], s[k]);
      } else if (s[k] === undefined) delete mine[k];
      else mine[k] = s[k];
      if (SHOWN.includes(k)) stale = true;
    }
  }
  // The next scene of a film may have been put together somewhere else meanwhile. One that was known here, and isn't here any more, was taken away on this page.
  if (isComposite()) for (const [i, s] of all.entries()) if (!known.has(s.id) && !project.scenes.some((x) => x.id === s.id)) { project.scenes.splice(i, 0, s); stale = true; }
  know(all);
}
const isTyping = () => $('#workspace').contains(document.activeElement) && ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName);

// Take new results from the server without touching text that is being typed.
function take(saved) {
  if (!project || (saved.id && saved.id !== project.id)) return; // somebody has gone to another page before the answer came
  const { kit, layers, shots, exports, music, usualMusic, notice, filmKey, previewKey, filmMinutes, planKey, episode, oldShots, verdict, script, masters, parts, partVersions, prompts, toApprove, asks: open, ordered, steps, ways, approval, waiting, compared, assets, story, spare, fitting: fits, betterVoice, inOneTake, oneTake, meeting: met, review: reviewed, openLines, linesWait, wish, asking, others, earlier } = saved;
  Object.assign(project, { kit, layers, verdict, script, shots, exports, music, usualMusic, notice, filmKey, previewKey, filmMinutes, planKey, episode, oldShots, masters, parts, partVersions, prompts, toApprove, asks: open, ordered, steps, ways, approval, waiting, compared, assets, story, spare, fitting: fits, betterVoice, inOneTake, oneTake, meeting: met, review: reviewed, openLines, linesWait, wish, asking, others, earlier });
  if (!project.lines && saved.lines) { project.lines = saved.lines; wholeKnown.lines = JSON.stringify(saved.lines); renderLines(); }
  if (saved.direction) takeDirection(saved.direction);
  if (saved.options) takeOptions(saved.options);
  if (saved.scenes) takeScenes(saved.scenes);
  refresh();
  references.saved({ ...saved, scenes: saved.scenes ?? project.scenes });
}

// ---------- Project page ----------
function render() {
  $('#new-form').hidden = !!project;
  $('#ideas').hidden = !!project;
  brightStart();
  $('#project').hidden = !project;
  cards = new Map();
  if (review.isOpen()) review.close();
  $('#composer').hidden = !project || !isComposite();
  if ($('#composer').hidden) composer.close();
  if (!project) {
    going().catch(() => {});
    newLibrary.reload().catch(() => {});
    document.body.dataset.setup = settings ? 'yes' : 'no';
    return showForm();
  }
  stale = false;
  document.body.dataset.setup = project.setup ? 'yes' : 'no';
  if (['nostalgia', 'scenes'].includes(project.options.kind)) library.reload().catch(() => {});
  showKind(project.options.kind, project.options.look);
  const filmed = projectIsFilm();
  // A story that was only written for the film look has nothing to show in the others.
  const others = lookOptions(project.options.kind, project.options.look).filter((o) => !filmed || project.oldShots !== false || isFilm(o.value));
  $('#look').replaceChildren(...others);
  $('#look').closest('label').hidden = others.length < 2;
  $('#title').value = project.title;
  $('#idea-line').textContent = [project.modeName, isOwn() ? '' : project.idea].filter(Boolean).join(' · ');
  renderSetup();
  $('#parts-title').textContent = isScenes() ? 'Your scenes' : isOwn() ? 'Your captions' : filmed ? 'Your story' : 'Your shots';
  $('#add-shot').textContent = filmed ? 'Add a line' : 'Add a shot';
  $('#rewrite').textContent = filmed ? 'Write a new story from the idea' : 'Write new shots from the idea';
  $('#rest > summary').textContent = isComposite() ? 'Music, captions and voice, or delete this video' : 'Your pictures, shots and settings';
  $('#voice-title').textContent = isComposite() ? 'Voice, music and captions' : isScenes() ? 'Music and clip quality' : filmed ? 'Voice, music and captions' : project.setup ? 'Music and picture quality' : 'Voice, music and look';
  renderLines();
  $('#people-title').textContent = project.options.kind === 'nostalgia' ? 'Your cartoon hero, the same in every scene' : 'What stays the same in every shot';
  showOptions();
  references.clear();
  shownFilm = null;
  folded = null;
  renderShots();
  refresh();
  references.saved(project);
}

// A video made in a mode has its own copy of the settings, and its own pictures, videos and characters.
function renderSetup() {
  const { id } = project;
  if (project.setup) {
    const kind = project.options.kind;
    const from = modes.find((m) => m.id === project.setup.base);
    const list = looks.filter((l) => l.id === project.options.look || (!projectIs3d() && (from?.looks.includes(l.id) || (kind === 'star' && !l.stage))));
    setupPanel($('#project-setup'), { settings: project, looks: list, lights: kind === 'nostalgia' ? lights : [], voices, fitting: project.fitting, star: kind === 'star', changed: () => { changed(); $('#voice').value = project.options.voice; for (const update of cards.values()) update(); } });
    const keep = (saved) => { if (project?.id === id) { project.assets = saved.assets; take(saved); } };
    $('#project-assets-card').hidden = projectIs3d();
    const showProjectAssets = assetBox($('#project-assets'), {
      list: () => project.assets,
      add: async ({ file, ...what }) => { await flushSave(); keep(await sendAsset(id, { ...what, raw: file })); },
      change: async (asset, what) => keep(await api(`/api/projects/${id}/assets/${asset}`, { method: 'PUT', body: what })),
      remove: async (asset) => keep(await api(`/api/projects/${id}/assets/${asset}`, { method: 'DELETE', body: {} })),
      way: async (asset, what) => { await flushSave(); keep(await setWay(id, asset, what)); },
      kinds: () => ({ ways: project.ways, set: safely(async (sort, way) => { await flushSave(); keep(await api(`/api/projects/${id}/approval/ways`, { method: 'PUT', body: { all: { [sort]: way } } })); showProjectAssets(); }), fresh: project.approval?.fresh === true, setFresh: safely(async (fresh) => keep(await api(`/api/projects/${id}/approval/ways`, { method: 'PUT', body: { fresh } }))) }),
      library: () => api('/api/library'),
      forOthers: (asset) => api(`/api/projects/${id}/assets/${asset}/library`, { method: 'POST', body: {} }),
      own: async (asset, raw) => { await flushSave(); keep(await api(`/api/projects/${id}/assets/${asset}/picture`, { method: 'POST', raw, type: raw.type || 'image/png' })); },
      pickFile,
    });
  }
  $('#project-save').hidden = isOwn();
  $('#project-save').replaceChildren(saveBox(async (body) => {
    await flushSave();
    takeModes(await api('/api/presets', { method: 'POST', body: { ...body, projectId: id } }));
  }, { label: 'Save this video\'s settings for new videos' }));
}

// What was said in the person's own clip, line by line.
function renderLines() {
  $('#lines').replaceChildren(...(project.lines || []).map((line, i) => el('input', {
    value: line.text, maxLength: 300, 'aria-label': `Caption ${i + 1}`, oninput: (e) => { line.text = e.target.value; changed(); },
  })));
}

function renderShots() {
  cards = new Map();
  if (isScenes()) {
    $('#shots').replaceChildren();
    return scenes.render();
  }
  if (isComposite()) return composer.render();
  $('#shots').replaceChildren(...project.scenes.map(projectIsFilm() ? lineCard : shotCard));
  renderCast();
}

function refresh() {
  if (!project) return;
  const run = myRun();
  const busy = isActive(run);
  const watched = !busy && !$('#progress').hidden && $('#progress').getBoundingClientRect().bottom > 0; // up to its end, on top of the page
  $('#progress').hidden = !busy;
  if (busy) {
    $('#step').textContent = run.step;
    if (run.total > 1 || (run.total && run.done > 0)) $('#bar').value = run.done / run.total;
    else $('#bar').removeAttribute('value');
    $('#progress-note').textContent = [
      run.total > 1 && `${Math.floor(run.done)} of ${run.total} finished`,
      run.secondsLeft && `${duration(run.secondsLeft)} left`,
      !draws.alone && (run.draws || (!isOwn() && projectIs3d())) ? 'Keep this page open, because it draws the shots. You can use other tabs and apps.' : 'You can close this page, but leave the Mac on.',
    ].filter(Boolean).join('. ').replace(/\.\./g, '.');
    $('#stop').disabled = run.step === 'Stopping';
  }
  // What the app says about a fault is often not enough to find its cause, so everything around it is one press away.
  const failed = run?.status === 'failed';
  if (failed === $('#failed-copy').hidden) $('#failed-copy').replaceChildren(...(failed ? [copier(async () => (await api('/api/autopilot/letter')).text)] : []));
  $('#failed-copy').hidden = !failed;
  $('#failed').hidden = !failed;
  $('#failed').textContent =run?.status === 'failed' ? `It stopped: ${run.error} Finished shots are safe, so you can press the button again to carry on.` : '';
  $('#notice').hidden = !project.notice;
  $('#notice').textContent = project.notice || '';
  $('#workspace').hidden = !project.scenes.length && !(isOwn() && project.clip && !busy);

  showSpeaker(busy);
  $('#pitch').closest('label').hidden = actsByItself(project.options.voice);
  if (project.options.kind === 'nostalgia') references.refresh(busy);
  asks.refresh(busy);
  gets.refresh(busy);
  meeting.refresh(busy);
  oneTake.refresh(busy);
  foldRest();
  if (isComposite()) {
    composer.refresh();
    renderFilm((project.exports || []).find((x) => x.film));
    if (watched && project.direction) toBright();
  } else if (projectIsFilm()) refreshFilm(busy);
  else if (project.previewKey) refreshDirected(busy);
  else refreshActions(busy);
  $('#rewrite').disabled = busy;
  more.show(project.others ?? [], project.earlier ?? [], busy);
  $('#delete').disabled = busy;
  if (stale && !isTyping()) { stale = false; renderShots(); }
  for (const update of cards.values()) update();
  if (isScenes()) scenes.refresh();
  renderMusic();
  $('#card-test').replaceChildren(...(project.exports || []).filter((x) => !x.film).slice(0, 1).map((x) => el('a', { href: x.url, target: '_blank', textContent: 'Open the last card test' })));
  showChecked();
  review.refresh();
}

// A film in one take has its own panel, with the one button that counts. Everything else about it is folded away below, and opens by
// itself when something there waits for a yes.
let folded = null; // the video whose rest was folded
function foldRest() {
  const rest = $('#rest');
  const own = !!project.oneTake || !!project.meeting?.on || isComposite();
  rest.classList.toggle('card', own);
  rest.classList.toggle('begins', !!project.inOneTake && !own);
  if (!own) { rest.open = true; folded = null; } else if (project.toApprove?.length || (project.waiting && project.waiting.for !== 'yes')) rest.open = true;
  else if (folded !== project.id) { rest.open = false; folded = project.id; }
}

// One place always says what to do next. It goes away when there is nothing to do.
function refreshActions(busy) {
  const states = project.scenes.map((s) => project.shots[s.id] || {});
  const clips = states.filter((s) => !s.ready).length;
  const threeD = projectIs3d();
  const pictures = threeD ? 0 : project.scenes.filter((s, i) => !states[i].picture && s.start !== 'follow').length; // that one starts on a clip
  const video = (project.exports || []).find((x) => x.film);
  if (project.inOneTake) return refreshOneTake(busy, clips, video);
  $('#make').classList.add('primary');
  $('#actions').hidden = busy || project.toApprove?.length > 0 || (!clips && (video?.key === project.filmKey || voiceWaits(video)));
  $('#todo').textContent = isScenes() && !video && states.length === 1 && clips
    ? 'Set up your scene below and press "Make this scene". Add more scenes when you like it, then make the whole video here.'
    : video ? 'You made changes. Press the button to put them in your video.'
    : pictures && pictures < states.length ? 'Some shots have no picture yet. Make the pictures first to see them all, or make the video straight away.'
    : pictures ? 'Your shots are written. Next, turn them into a video.'
      : clips ? threeD ? 'Look at your shots below. When you like them, make the video.' : 'Look at the pictures below. When you like them, make the video.' : 'Everything is ready to become a video.';
  $('#make').textContent = video ? 'Update my video' : 'Make my video';
  $('#make').value = 'video';
  $('#make').disabled = busy || !canMake();
  $('#make-pictures').textContent = 'Make the pictures first';
  $('#make-pictures').value = 'pictures';
  $('#make-pictures').hidden = !pictures || !!video;
  $('#make-pictures').disabled = busy || !engine?.ready;
  // A new picture takes a minute and a new clip much longer, so the pictures are what to look at first.
  const { counts } = project.review ?? {};
  const toCheck = !video && !threeD && !pictures && counts?.made > 0 && !(counts.kept === counts.made);
  $('#check-pictures').hidden = !toCheck;
  $('#check-pictures').classList.toggle('primary', toCheck);
  $('#make').classList.toggle('primary', !toCheck);
  if (toCheck) $('#todo').textContent = `Your pictures are ready. Check them now, because a new picture takes a minute and a new clip much longer.${counts.kept ? ` You kept ${counts.kept} of ${counts.made}.` : ''}`;
  renderFilm(video);
}

// A video that is directed here begins with a quick preview: its painted pictures with the voice, the sounds and the words. Filming takes much
// longer, and uses the same pictures and the same voice.
function refreshDirected(busy) {
  const states = project.scenes.map((s) => project.shots[s.id] || {});
  const clips = states.filter((s) => !s.ready).length;
  const made = (project.exports || []).filter((x) => x.film);
  const full = made.find((x) => !x.preview);
  const seen = made.some((x) => x.preview && x.key === project.previewKey);
  const [first, second, check] = [$('#make'), $('#make-pictures'), $('#check-pictures')];
  const { counts } = project.review ?? {};
  const beside = seen && !full && made[0].preview && !voiceWaits(made[0]); // then the next step stands right beside the preview
  const filmed = !clips && !full; // somebody stopped it right before the scenes were joined
  $('#actions').hidden = busy || beside || !project.scenes.length || project.toApprove?.length > 0 || (!clips && (full?.key === project.filmKey || voiceWaits(full))) || (!full && voiceWaits(made[0]));
  const minutes = project.filmMinutes ? ` That takes about ${project.filmMinutes} minute${project.filmMinutes === 1 ? '' : 's'}.` : ' That takes much longer than the preview.';
  const next = filmed ? 'Every scene is filmed already. Now they only have to be joined.' : `Is the story good, and every picture right? Then make the full video, in which everything moves.${minutes}`;
  $('#todo').textContent = full ? 'You made changes. Press the button to put them in your video.'
    : seen || filmed ? next
      : made.length ? 'You made changes. Update the preview to see them.'
        : 'Your story is written. Change what you like below, then make a quick preview: the painted pictures, with the voice, the sounds and the words.';
  first.textContent = full ? 'Update my video' : seen || filmed ? 'Make the full video' : made.length ? 'Update the preview' : 'Make a quick preview';
  first.value = full || seen || filmed ? 'video' : 'preview';
  first.classList.add('primary');
  second.textContent = 'Make the full video right away';
  second.value = 'video';
  second.hidden = !!full || seen || filmed;
  first.disabled = second.disabled = busy || !canMake();
  // Which pictures are right is decided one by one, before they are filmed.
  check.hidden = !!full || !(counts?.made > counts?.kept);
  check.classList.remove('primary');
  renderFilm(made[0], full, beside && !busy ? next : null);
}

// First one picture, and then the panel. The older way, with a clip for every picture, stays possible, but it is not what comes next.
function refreshOneTake(busy, clips, video) {
  const [first, second] = [$('#make'), $('#make-pictures')];
  const begins = !project.oneTake;
  $('#parts-title').textContent = begins ? 'The first picture' : 'Your shots';
  $('#actions').hidden = busy || project.toApprove?.length > 0 || (project.meeting?.on && begins) || (!begins && !clips && (project.exports || []).some((x) => x.film && x.key === project.filmKey));
  $('#todo').textContent = begins ? 'Your story is written. The app makes one picture first. When you like it, the whole film grows out of it.'
    : 'The older way makes one clip for every picture and joins them. People and places can change from clip to clip.';
  first.textContent = begins ? 'Make the first picture' : 'Make a video the older way';
  first.value = 'video';
  first.classList.toggle('primary', begins);
  first.disabled = busy || !canMake();
  second.hidden = true;
  const file = project.meeting?.on ? null : project.oneTake?.finished ?? null;
  // What was made of a meeting is shown in its own panel.
  renderFilm((project.exports || []).find((x) => x.file === file) ?? (video?.meeting ? (project.exports || []).find((x) => x.film && !x.meeting) : video));
  // It appears above the panel, so somebody who waited for it further down has to be brought there.
  if (file && lastFinished?.id === project.id && lastFinished.file !== file) $('#film').scrollIntoView({ block: 'start' });
  lastFinished = { id: project.id, file };
}
let lastFinished = null; // the finished film in one take that the page showed last, and of which video

// In the film look a small, quick preview comes first, and the full video after a yes.
function refreshFilm(busy) {
  const made = (project.exports || []).filter((x) => x.film);
  const done = made.some((x) => !x.preview && x.key === project.filmKey);
  const seen = made.some((x) => x.preview && x.key === project.filmKey);
  const beside = seen && !done && made[0].preview && !voiceWaits(made[0]); // then the next step stands right beside the preview
  $('#actions').hidden = busy || done || beside || !project.scenes.length || voiceWaits(made[0]);
  $('#todo').textContent = seen ? 'Happy with the preview? Then make the full video, sharp and smooth. If not, change any line below first.'
    : made.length ? made[0].warnings?.length ? 'Something went wrong last time. Press the button to try again.' : 'You made changes. Update the preview to see them.'
      : 'Your story is written. Change what you like below, then make a quick preview.';
  const [first, second] = [$('#make'), $('#make-pictures')];
  first.textContent = seen ? 'Make the full video' : made.length ? 'Update the preview' : 'Make a quick preview';
  first.value = seen ? 'video' : 'preview';
  second.textContent = 'Make the full video right away';
  second.value = 'video';
  second.hidden = seen;
  first.disabled = second.disabled = busy || !canMake();
  renderFilm(made[0], made.find((x) => !x.preview), beside && !busy ? 'Happy with the preview? Then make the full video, sharp and smooth. If not, change any line first.' : null);
  renderSettings();
  $('#about').replaceChildren(...aboutStory(film));
  loadFilm().catch((err) => console.error(err));
}

// The plan is worked out by the app, and changes with every edit.
let asked = '';
async function loadFilm() {
  const wanted = `${project.id} ${project.planKey}`;
  if (wanted === asked) return;
  asked = wanted;
  film = null;
  const answer = await api(`${base()}/film`);
  if (asked !== wanted || !project) return;
  film = answer.film;
  refresh();
}

let shownSettings = '';
function renderSettings() {
  const now = JSON.stringify([project.id, project.episode]);
  if (!project.episode || now === shownSettings) return;
  shownSettings = now;
  const { id } = project;
  settingsPanel($('#episode-panel'), {
    settings: project.episode,
    standard: usual.standard,
    hint: 'Only for this video. The narrator and the camera follow right away. How long it is and how many words it has count when a new story is written.',
    save: async (episode) => {
      await flushSave();
      const saved = await api(`/api/projects/${id}`, { method: 'PUT', body: { episode } });
      shownSettings = JSON.stringify([id, saved.episode]);
      if (project?.id === id) take(saved);
      return saved.episode;
    },
  });
}

const fileName = (extra = '') => `${project.title.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'video'}${extra}.mp4`;
let shownFilm = null;
// What comes after a preview, right beside it, so that nobody has to look for it further down.
function nextStep() {
  const text = el('p');
  const go = el('button', { class: 'primary big', textContent: 'Make the full video', onclick: () => startWork({ kind: 'video' }) });
  const box = el('div', { class: 'next-step', hidden: true }, [text, go]);
  box.show = (words) => { box.hidden = !words; text.textContent = words ?? ''; go.disabled = !canMake(); };
  return box;
}

// video: the newest one. full: the newest one in full size, when the newest is only a preview. next: what comes after that preview.
let filmChange = null;
let filmStop = null; // the button for whoever finds something wrong in a film that follows a plan, see not-right.js
let filmNext = null;
// The voice that fits couldn't be asked when this video was made, and now it can.
const voiceWaits = (video) => !!video?.voice?.free && !!project.betterVoice;
// What the voice took, and what is left of the plan by now.
function aboutCredits({ name, credits }) {
  const line = el('p', { class: 'hint', textContent: `${name} from ElevenLabs speaks. The voice has taken ${credits.toLocaleString('en-US')} credits of your plan.` });
  api('/api/voices').then((now) => { spoken = now; line.append(` ${creditsLeft(now) || ''}`); }).catch((err) => console.error(err));
  return line;
}
// The app checks all of a video when somebody presses here. The Autopilot does that by itself right after it was joined, and then the button leads to what was found.
function wholeCheck(video, open) {
  const at = base();
  const [press, says] = [el('button', { type: 'button', onclick: open }), el('span', { class: 'hint' })];
  const name = (what, about) => { press.textContent = what; says.textContent = about; };
  const look = async () => {
    const { report, job } = await api(`${at}/inspect`);
    if (report?.file === video.file) name('See what the app has found', `It has checked all of it. ${[report.points, report.of].map((n) => Math.round(n * 10) / 10).join(' of ')} points, for what could be checked.`);
    else if (['waiting', 'working'].includes(job?.state)) {
      name('See how far it is', job.state === 'working' ? 'The app is checking it right now.' : job.note ? `The app checks it by itself. ${job.note}` : 'The app checks it as soon as it is its turn.');
      setTimeout(() => { if (press.isConnected) look().catch(() => {}); }, 5000);
    } else notYet();
  };
  const notYet = () => name('Let the app check all of it', 'More than 30 checks and up to 100 points, for what can be checked');
  notYet();
  look().catch((err) => console.error(err));
  return el('div', { class: 'row' }, [press, says]);
}
function renderFilm(video, full, next = null) {
  filmChange?.show(true, isActive(myRun()));
  filmStop?.show();
  filmNext?.show(next);
  $('#film').hidden = !video;
  // While a film in one take is being made, an earlier video is only kept at hand.
  const earlier = !!project.meeting?.on || (!!project.oneTake && !project.oneTake.finished);
  // Whoever changes a scene of a finished film still sees the one from before, until its scenes are joined again. Then what comes next is that scene, and not this
  // film. Of a film that follows a plan one scene is changed at a time, and somebody says yes or no to it.
  const [follows, before] = [!!project.direction, isComposite() && !!video && !video.preview && video.key !== project.filmKey];
  const now = video && JSON.stringify([video.url, project.verdict, voiceWaits(video), earlier, before]);
  if (!video || shownFilm === now) return;
  shownFilm = now;
  if (earlier) $('#film').before($('#take'));
  else if (project.oneTake) $('#film').after($('#take'));
  const { preview: small } = video;
  filmNext = small ? nextStep() : null;
  filmNext?.show(next);
  const canCheck = !isOwn() && !project.inOneTake && !earlier;
  checked = null;
  // Pause where something is wrong and say it. The scene on screen is the one that changes.
  const starts = (video.starts || []).filter((s) => project.scenes.some((x) => x.id === s.id));
  const film = el('video', { src: video.url, poster: project.shots?.[project.scenes[0]?.id]?.picture || '', controls: true, playsInline: true, preload: 'metadata' });
  const onScreen = () => project.scenes.find((s) => s.id === starts[sceneAt(starts.map((s) => s.at), film.currentTime)].id);
  const which = el('p', { class: 'hint' });
  const name = () => { const s = onScreen(); which.textContent = `Pause where something is wrong. Now it is about scene ${project.scenes.indexOf(s) + 1}, "${s.title}".`; };
  const painted = small && !projectIsFilm(); // nothing moves in it yet, so a change is about the picture
  filmChange = starts.length && !isComposite() ? changeBox(onScreen, { moves: () => !painted, then: painted ? 'preview' : 'video', label: 'What should be different in this scene?' }) : null;
  if (filmChange) {
    film.addEventListener('timeupdate', name);
    name();
    filmChange.show(true, isActive(myRun()));
  }
  filmStop = follows && starts.length && !small && !earlier ? stopHere({ film, starts, project: () => project, open: (id, at) => review.open(id, { wrong: { at } }), notes: { load: async () => (await api(`${base()}/notes`)).text, forget: safely(async (id) => take(await api(`${base()}/review`, { method: 'POST', body: { forget: id } }))) } }) : null;
  filmStop?.show();
  const seen = el('div', { class: 'film-seen' }, [film]);
  playSign(film); // one that stands still looks like a photo
  const all = [
    seen,
    el('div', {}, [
      el('h2', { textContent: small ? 'Your quick preview' : earlier ? 'Your earlier video' : before ? `Your ${follows ? 'film' : 'video'} from before the last change` : 'Your video is ready' }),
      el('p', { textContent: [`${Math.round(video.durationSec)} seconds long.`, paidFor(project)].filter(Boolean).join(' ') }),
      ...(video.warnings || []).filter((w) => !(voiceWaits(video) && w.startsWith('A free voice'))).map((w) => el('p', { class: 'warn', textContent: w })),
      ...(voiceWaits(video) ? [
        el('p', { textContent: `A free voice speaks in this one. ${speakerOf(project.options.voice)} can speak now.` }),
        el('button', { class: 'primary', textContent: `Make it again with ${speakerOf(project.options.voice)}`, onclick: () => startWork({ kind: small ? 'preview' : 'video' }) }),
      ] : []),
      before ? el('p', { textContent: follows ? 'You have changed something since then. The new film comes here as soon as its scenes are joined, and this one stays too.' : 'You have changed something since then. "Update my video" brings it up to date.' }) : null,
      video.voice?.credits ? aboutCredits(video.voice) : null,
      filmStop,
      filmStop || before ? null : el('p', { class: 'hint', textContent: isOwn() ? 'Is a word wrong? Fix it below.' : painted ? 'It is made of the pictures that every scene begins with, so listen to the story and look at every picture. In the full video everything in them moves.' : small ? 'It is small and a bit rough on purpose, so you can judge the story quickly. The full video is sharp and smooth.' : earlier ? 'You can still watch it and save it.' : isComposite() ? 'Want something different? Change your scene below, then update the video.' : project.oneTake ? 'Want something different? Film any part again below.' : 'Want something different? Change any shot below.' }),
      filmNext,
      ...(video.seen?.problems?.length ? [el('p', { class: 'hint' }, ['The app measured something in it. ', el('button', { type: 'button', class: 'text', textContent: 'See what it found', onclick: () => { film.pause(); review.open('all'); } })])] : []),
      ...(canCheck ? [el('div', { class: 'row' }, [el('button', { type: 'button', textContent: 'Check it scene by scene', onclick: () => { film.pause(); review.open(); } }), ...(before ? [] : [checked = el('span', { class: 'hint' })])])] : []),
      ...(small || earlier ? [] : [wholeCheck(video, () => { film.pause(); openReport(); })]),
      ...(filmChange ? [which, filmChange] : []),
      el('div', { class: 'row' }, small ? (full ? [el('a', { class: 'button', href: full.url, download: fileName(), textContent: 'Save your last full video' })] : []) : [
        el('a', { class: earlier || before ? 'button' : 'button primary big', href: video.url, download: fileName(), textContent: 'Save to Downloads' }),
        video.plainUrl ? el('a', { class: 'button', href: video.plainUrl, download: fileName(' (no music)'), textContent: 'Save without music' }) : null,
      ]),
      ...(video.plainUrl ? [
        el('p', { class: 'hint', textContent: 'Want a famous song? Save without music, then add the song in TikTok or YouTube when you post.' }),
      ] : []),
      isOwn() ? null : verdictBox(project.verdict, safely(async (body) => { take(await api(`${base()}/verdict`, { method: 'PUT', body })); learned = await api('/api/learned'); }), filmStop ? 'To have something in this one made another way, stop it there and press "Something is wrong here".' : ''),
    ]),
  ];
  $('#film').replaceChildren(...(earlier ? [el('details', {}, [el('summary', { textContent: 'Your earlier video' }), el('div', { class: 'film' }, all)])] : all));
  showChecked();
}

function renderMusic() {
  $('#tune-choice').hidden = !!project.music;
  $('#music').replaceChildren(
    ...(project.music
      ? [el('span', { textContent: `Music: ${project.music.name}` }), el('button', { textContent: 'Remove', onclick: safely(async () => take(await api(`${base()}/music`, { method: 'DELETE', body: {} }))) }), ...(slow() ? [] : [el('label', { class: 'tick' }, [el('input', {
        type: 'checkbox', checked: project.usualMusic, onchange: safely(async (e) => take(await api(`${base()}/usual-music`, { method: 'POST', body: { on: e.target.checked } }))),
      }), 'Use this music in all my new videos'])])]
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

const startWork = safely(async (body) => {
  await flushSave();
  await api(`${base()}/runs`, { method: 'POST', body });
  await refreshStatus();
  refresh();
});

// The stories that were written with this one and not chosen, and those that a new one has replaced.
const more = part({}, (others, earlier, busy) => [
  others.length && otherStories(others, (n) => {
    if (confirm('Make this story instead? What you changed in the current one is lost, and its pictures and clips are deleted.')) startWork({ kind: 'write', draft: n });
  }, { busy, card: true }),
  earlier.length && otherStories(earlier, (n) => {
    if (confirm('Take this story again? The current one stays here in its place, but its pictures and clips are deleted.')) startWork({ kind: 'write', draft: n });
  }, { busy, card: true, says: saysEarlier(earlier.length) }),
]);
$('#other-stories').append(more.node);

// ---------- The scene editor ----------
const references = referencePage($('#masters'), {
  project: () => project, api, base, safely, take, flush: () => flushSave(), changed, pickFile, startWork: (body) => startWork(body), run: () => myRun(), canMake: () => !!engine?.ready,
});
const review = reviewPanel($('#review'), {
  project: () => project, run: () => myRun(), newest: () => (project.exports || []).find((x) => x.film), api, base, safely, take, flush: () => flushSave(), pickFile,
  startWork: (body) => startWork(body), canMake: () => canMake(), openVoices: () => openVoices(), openScene: (id) => (isComposite() ? (review.close(), composer.openScene(id)) : showCard(id)),
  pilot: openPilot, toFilm: () => $('#film').scrollIntoView({ block: 'start' }),
  closed: async (again) => {
    if (!again) return refresh();
    if (await openProject(project.id)) review.open('all');
  },
});
// The box of one scene further down, opened to change it by hand.
function showCard(id) {
  const card = $('#shots').children[project.scenes.findIndex((s) => s.id === id)];
  review.close();
  const more = card?.querySelector('details');
  if (more) more.open = true;
  card?.scrollIntoView({ block: 'center' });
}
$('#check-pictures').addEventListener('click', () => review.open());
// What somebody said about the scenes so far, right at the finished video. Not beside one from before a change: the scenes are other ones by now.
let checked = null;
function showChecked() {
  const { counts, approved } = project.review ?? {};
  if (!checked || !counts) return;
  if (approved && approved.file === (project.exports || []).find((x) => x.film)?.file) { checked.textContent = 'You approved this video.'; return; }
  const said = [counts.kept && `you kept ${counts.kept}`, counts.wrong && `${counts.wrong} ${counts.wrong === 1 ? 'needs' : 'need'} fixing`, counts.again && `${counts.again} ${counts.again === 1 ? 'was' : 'were'} made again and can be compared`].filter(Boolean).join(', ');
  checked.textContent = `${said ? `Of its ${counts.made} scenes, ${said}.` : 'Nobody has looked at its scenes one by one yet, so it is a draft.'} ${whatIsOdd(project.review)}`.trim();
}
// What the app may only go on with after somebody has seen it beside their own pictures.
const asks = asksPanel($('#asks'), {
  project: () => project, api, base, safely, take, flush: () => flushSave(), refreshStatus, refresh: () => refresh(),
  // Before some scenes of a film the Autopilot waits for the yes to their first picture. It goes on by itself then, so its window shows how far it is, and asks there
  // whether the scene is right, as with every other scene.
  goesOn: async () => {
    if (!project?.direction || project.asks?.length) return;
    const { jobs = [] } = await api('/api/autopilot');
    if (jobs.some((j) => j.project === project?.id && j.kind === 'scene' && ['waiting', 'working'].includes(j.state))) openPilot();
  },
});
// Cinematic Gaming Nostalgia shows the same in its own panel, and a scene of own files is never painted.
const gets = getsPanel($('#gets-card'), $('#gets'), {
  project: () => project, api, base,
  // The older gaming scenes show the same in a card of their own, see reference-page.js.
  shows: () => (!project || projectIs3d() || projectIsFilm() || project.options.kind === 'own' ? null : isComposite() ? 'files' : project.options.kind !== 'nostalgia' || project.meeting?.on ? 'pictures' : null),
});
const meeting = meetingPanel($('#meeting'), {
  project: () => project, run: () => myRun(), fileName, api, base, safely, take, flush: () => flushSave(), startWork: (body) => startWork(body), canMake: () => !!engine?.ready,
  spoken: () => ({ connected: !!spoken?.ready && !spoken.onlyHere }),
});
const oneTake = takePanel($('#take'), {
  project: () => project, run: () => myRun(), versions: (busy) => versionPicker(project.scenes[0], 'picture', project.shots[project.scenes[0].id]?.pictures || [], busy),
  fileName, api, base, safely, take, flush: () => flushSave(), startWork: (body) => startWork(body), canMake: () => !!engine?.ready,
});
const scenes = sceneEditor({ people: $('#scene-people'), strip: $('#scene-strip'), box: $('#scene'), world: $('#scene-world') }, {
  project: () => project, busy: () => isActive(myRun()), working: () => (isActive(myRun()) ? myRun().workingOn : null), ready: () => !!engine?.ready,
  voices: () => voices, looks: () => lookOptions('scenes', project.options.look).map((o) => ({ id: o.value, label: o.textContent })),
  api, base, safely, changed, take, flush: () => flushSave(), pickFile, startWork, reloadLibrary: () => library.reload(),
  parts: { change: changeBox, versions: versionPicker, recipe: recipeOf, voice: voiceControls },
});
// ---------- Somebody's own characters and things ----------
let shelfChanged = false;
const shelf = shelfWindow($('#shelf'), { api, safely, newScene: (what) => newComposite(what), changed: () => { shelfChanged = true; newLibrary.reload().catch(() => {}); } });
// The open video may use a file that was changed there. Then its page offers the newest version.
$('#shelf').addEventListener('close', safely(async () => {
  if (!shelfChanged || project?.options.kind !== 'composite') return;
  shelfChanged = false;
  await flushSave();
  takeAll(await api(base()));
}));
const takeAll = (saved) => { if (project?.id !== saved.id) return; hears(saved); showOptions(); composer.render(); refresh(); };
const composer = composerPage($('#composer'), {
  project: () => project, run: () => myRun(), busy: () => isActive(myRun()), canMake: () => canMake(), api, base, safely, changed, flush: () => flushSave(), startWork: (body) => startWork(body), shelf: () => shelf,
  takeAll, toBright: () => toBright(),
  compare: () => openLab(null, { base: project.id, variable: 'way' }), pilot: openPilot, meet: () => meet.open(project), movements: () => openMoves('.move-test'),
  // Who says the words of a scene: a voice of the app, or whoever sits in front of it.
  voicePart(scene) {
    const state = project.shots?.[scene.id] ?? {};
    const { voice } = project.options;
    if (!scene.narration?.trim() && !state.recording) return [];
    const who = el('select', { 'aria-label': 'Who says it', onchange: (e) => { project.options.voice = e.target.value; $('#voice').value = e.target.value; changed(); refresh(); } }, [el('option', { value: '', textContent: 'Nobody yet' }), ...Object.entries(voiceGroups(voices)).map(([label, list]) => el('optgroup', { label }, list.map(([value, textContent]) => el('option', { value, textContent, selected: value === voice }))))]);
    return [
      ...(state.recording ? [el('p', { class: 'hint', textContent: 'Your own voice says this.' })] : [el('label', {}, ['Who says it', who])]),
      el('div', { class: 'row' }, [
        ...(state.voice && !state.recording ? [el('audio', { src: state.voice.url, controls: true, preload: 'metadata' })] : []),
        ...(voice && !state.voice && !state.recording ? [el('button', { textContent: 'Make the voice now', disabled: isActive(myRun()), title: actsByItself(voice) ? 'Uses credits of your ElevenLabs plan, if it is connected' : 'A free voice on this Mac', onclick: () => startWork({ kind: 'voice' }) })] : []),
        ...voiceControls(scene, state.recording),
      ]),
    ];
  },
});
async function newComposite(what = {}) {
  await flushSave();
  const made = await api('/api/composites', { method: 'POST', body: { title: 'My own scene', again: true, ...what } });
  await openProject(made.id);
}
$('#shelf-open').addEventListener('click', safely(() => shelf.open()));
// A meeting at the roadside, with one's own pictures. What the app has worked out about them is kept in the library.
const meet = meetingWindow($('#meet'), { api, open: (made) => openProject(made.id), film: (id) => (project?.id === id ? toBright() : openFilm(id)), changed: () => newLibrary.reload().catch(() => {}) });
$('#meet-open').addEventListener('click', safely(async () => { await flushSave(); await meet.open(); }));
// guide: the movement that its first scene follows, or null. again: an empty one that nobody has touched is opened instead of one more.
const newScenes = safely(async (guide = null) => {
  const created = await api('/api/projects', { method: 'POST', body: { idea: 'My scenes', mode: 'scenes', empty: true, again: true, options: { kind: 'scenes' } } });
  if (guide) await api(`/api/projects/${created.id}`, { method: 'PUT', body: { scenes: created.scenes.map((s, i) => (i ? s : { ...s, guide })) } });
  await openProject(created.id);
});
// One button for the three ways to animate: with one's own files, with the video AI, or both.
// at: the part of it that is shown first, as soon as it is there. It gets the focus too, because Safari goes back to whatever has it a moment after a window opens.
function openMoves(at = null) {
  const box = $('#move');
  moveWindow(box, { api, scenes: newScenes, own: safely(() => newComposite()), open: openFilm });
  const found = () => {
    const part = box.querySelector(at);
    if (!part?.children.length) return false;
    part.tabIndex = -1;
    part.focus({ preventScroll: true });
    part.scrollIntoView({ block: 'start' });
    return true;
  };
  if (!at || found()) return;
  const watch = new MutationObserver(() => { if (found()) watch.disconnect(); });
  watch.observe(box, { childList: true, subtree: true });
  box.addEventListener('close', () => watch.disconnect(), { once: true });
}
$('#animate').addEventListener('click', () => openMoves());
// The film that somebody works on stands on top of the first page, with the one button that goes on with it. As long as it is there no other button is bright, until
// somebody writes an idea there: then it is the one that makes a video of it.
let filmStands = false;
function brightStart() {
  const writes = !!$('#idea').value.trim();
  $('#going').hidden = !!project || !filmStands;
  for (const b of $('#going').querySelectorAll('.next')) b.classList.toggle('primary', !writes);
  $('#new').classList.toggle('primary', !filmStands && !project?.direction);
  $('#new-form [name=go][value=video]').classList.toggle('primary', !filmStands || writes);
}
const going = goingPart($('#going'), {
  api, shown: () => !project, there: (yes) => { filmStands = yes; brightStart(); },
  open: { film: openFilm, test: () => openMoves('.move-test'), pilot: () => openPilot(), better: safely(async (film) => { if (!(await askForLines(film, api))) return; await api('/api/autopilot/film', { method: 'POST', body: { better: true, of: film.project } }); openPilot(); }) },
});
$('#idea').addEventListener('input', brightStart);
for (const id of ['#move', '#pilot', '#meet']) $(id).addEventListener('close', () => { going().catch(() => {}); });
oneIsHeard();
// The next step of a video that follows a plan may be there now, because the best way was chosen in the movement test.
$('#move').addEventListener('close', safely(async () => { if (project?.direction) { await flushSave(); take(await api(base())); } }));

// ---------- One shot ----------
const NAMES = {
  'breathe-in': 'breathe in', 'breathe-out': 'breathe out', 'hold-breath': 'hold their breath', pop: 'pop out of thin air', whisper: 'whisper',
  look: 'look up', 'blanket-ball': 'ball in a bed', medium: 'normal', low: 'from below', high: 'from above', wide: 'far away', close: 'close up',
  tongue: 'tongue out', teeth: 'big front teeth', wobbly: 'wobbly mouth',
  hoop: 'on the hoop', balcony: 'on the balcony', van: 'driving the van', back: 'behind the others', tiptoe: 'tiptoe', none: 'none', puffed: 'puffed cheeks',
  crash: 'fall from the sky', chase: 'a chase', wall: 'through a wall', rain: 'it rains people or animals', grab: 'something gets stolen', dive: 'slow motion dive', stare: 'long bored stare',
  'six-seven': '6 7 hands', launch: 'explosion', door: 'door slammed shut', appear: 'animal pops up', offer: 'kneel and hold it out', pant: 'out of breath', 'big-cake': 'giant cake',
};
const nameOf = (word) => { const n = NAMES[word] || word.replaceAll('-', ' '); return n[0].toUpperCase() + n.slice(1); };

// A list to choose from. An empty first choice is there when "none" is given.
function choose(label, list, value, use, { none, names = nameOf } = {}) {
  const options = list.map((w) => el('option', { value: w, textContent: names(w), selected: w === value }));
  if (none) options.unshift(el('option', { value: '', textContent: none, selected: !value }));
  return el('label', {}, [label, el('select', { onchange: (e) => use(e.target.value || null) }, options)]);
}

// What is in a 3D shot: the place, the camera and who does what.
function stageControls(scene) {
  const box = el('div');
  const { stage } = scene;
  const redraw = () => { changed(); cards.get(scene.id)(); };
  const set = (thing, key) => (value) => {
    if (value === null) delete thing[key];
    else thing[key] = value;
    redraw();
  };
  const fill = () => {
    const people = Object.keys(project.cast);
    const again = (edit) => () => { edit(); redraw(); fill(); };
    const crowds = [...new Set([0, 5, 10, 20, stage.crowd?.count || 0])].sort((a, b) => a - b);
    box.replaceChildren(
      el('div', { class: 'fields' }, [
        choose('Place', WORDS.set, stage.set, set(stage, 'set')),
        choose('Camera', WORDS.camera, stage.camera, set(stage, 'camera')),
        choose('People in the background', crowds, stage.crowd?.count || 0, (n) => {
          stage.crowd = Number(n) ? { do: 'stand', face: 'calm', ...stage.crowd, count: Number(n) } : null;
          redraw();
          fill();
        }, { names: (n) => (n ? String(n) : 'Nobody') }),
        ...(stage.crowd ? [choose('What they do', WORDS.do, stage.crowd.do, set(stage.crowd, 'do')), choose('Their faces', WORDS.face, stage.crowd.face, set(stage.crowd, 'face'))] : []),
        choose('Big moment', WORDS.moment, stage.moment, set(stage, 'moment'), { none: 'None' }),
        choose('Extra thing', WORDS.prop, stage.props[0], (p) => { stage.props = p ? [p, ...stage.props.slice(1)] : []; redraw(); }, { none: 'Nothing' }),
      ]),
      ...stage.actors.map((actor, n) => el('div', { class: 'person' }, [
        el('div', { class: 'between' }, [el('strong', { textContent: `Person ${n + 1}` }), el('button', { class: 'quiet', textContent: 'Remove', onclick: again(() => stage.actors.splice(n, 1)) })]),
        el('div', { class: 'fields' }, [
          choose('Who', [...new Set([...people, actor.who])], actor.who, set(actor, 'who')),
          choose('Does what', WORDS.do, actor.do, set(actor, 'do')),
          choose('Face', WORDS.face, actor.face, set(actor, 'face')),
          choose('Holds', WORDS.hold, actor.hold, set(actor, 'hold'), { none: 'Nothing' }),
          choose('Where', WORDS.spot, actor.spot, set(actor, 'spot'), { none: 'Anywhere' }),
        ]),
      ])),
      ...(stage.actors.length < 5 && people.length ? [el('div', { class: 'row' }, [el('button', {
        textContent: 'Add a person',
        onclick: again(() => stage.actors.push({ who: people.find((p) => !stage.actors.some((a) => a.who === p)) || people[0], do: 'stand', face: 'happy' })),
      })])] : []),
    );
  };
  fill();
  return box;
}

const COLOURS = { skin: 'Skin', hairColour: 'Hair colour', topColour: 'Top colour', legs: 'Trousers' };
function renderCast() {
  if (!projectIs3d()) return;
  $('#cast').replaceChildren(...Object.entries(project.cast).map(([who, look]) => {
    const picture = el('img', { alt: '' });
    const show = async () => {
      const url = await preview({ set: 'street', camera: 'medium', actors: [{ who, do: 'wave', face: 'happy' }], props: [], crowd: null }, { [who]: look }, project.options.look);
      if (url) picture.src = url;
    };
    const use = (key) => (value) => { look[key] = value; changed(); show(); for (const update of cards.values()) update(); };
    show();
    return el('div', { class: 'person' }, [picture, el('div', {}, [
      el('strong', { textContent: nameOf(who) }),
      el('div', { class: 'fields' }, [
        choose('Hair', WORDS.hair, look.hair, use('hair')),
        choose('Funny face', WORDS.silly, look.silly, use('silly'), { none: 'No' }),
        choose('Top', WORDS.top, look.top, use('top')),
        choose('Wears', WORDS.extra, look.extras[0], (x) => use('extras')(x ? [x, ...look.extras.slice(1)] : []), { none: 'Nothing extra' }),
        ...Object.entries(COLOURS).map(([key, label]) => el('label', {}, [label, el('input', { type: 'color', value: look[key], onchange: (e) => use(key)(e.target.value) })])),
      ]),
      el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: look.grown, onchange: (e) => use('grown')(e.target.checked) }), 'Grown-up']),
    ])]);
  }));
}
$('#add-character').addEventListener('click', () => {
  let n = 1;
  while (project.cast[`new-character-${n}`]) n += 1;
  project.cast[`new-character-${n}`] = { skin: '#d99a6c', hair: 'curly', hairColour: '#3a2a22', top: 'stripes', topColour: '#e8413c', legs: '#34406b', extras: [], grown: false, wide: false };
  changed();
  renderShots();
  refresh();
});

// One line of a story in the film look: its words, what will be seen, and lists to change that.
function lineCard(scene, i) {
  const media = el('div', { class: 'media' });
  const cuts = el('div', { class: 'cuts' });
  const voice = el('div', { class: 'row' });
  const reader = el('p', { class: 'hint' });
  const seeIt = el('button', { textContent: 'See it move', onclick: () => startWork({ kind: 'clip', sceneId: scene.id }) });
  const choices = shotChoices(scene, changed, seeIt);
  let shown = '';
  let shownVoice = null;
  cards.set(scene.id, () => {
    const state = project.shots[scene.id] || {};
    const run = myRun();
    const busy = isActive(run);
    const working = busy && run.workingOn?.sceneId === scene.id;
    const line = film?.lines[scene.id];
    const pictures = line && readyStills(line.key);
    if (line && !pictures && !state.clip && !busy) {
      const from = film;
      takeStills(film, scene.id, () => film === from).then((made) => { if (made) cards.get(scene.id)?.(); });
    }
    const now = JSON.stringify([state.clip, line?.key, pictures?.length, working, busy, state.ready]);
    if (now !== shown) {
      shown = now;
      media.replaceChildren(
        state.clip && !working
          ? el('video', { src: state.clip, poster: pictures?.[0] || '', controls: true, loop: true, muted: true, playsInline: true, preload: 'metadata' })
          : pictures?.length
            ? el('img', { src: pictures[0], alt: `Picture of line ${i + 1}` })
            : el('div', { class: 'blank', textContent: working ? '' : state.ready ? 'No words, so nothing is filmed' : busy ? 'Waiting to be filmed' : 'Drawing it' }),
      );
      cuts.replaceChildren(...(state.clip ? [] : pictures || []).slice(1).map((src) => el('img', { src, alt: '' })));
      if (working) media.append(el('span', { class: 'tag working', textContent: 'Filming it' }));
    }
    choices.show(line?.decided);
    seeIt.disabled = busy || !canMake();
    seeIt.hidden = !!state.clip || state.ready;
    reader.textContent = state.recording ? 'Your own recording says this line.' : '';
    reader.hidden = !state.recording;
    if (shownVoice !== (state.recording || '')) {
      shownVoice = state.recording || '';
      voice.replaceChildren(...voiceControls(scene, state.recording));
    }
  });
  return el('article', { class: 'card shot line' }, [
    el('div', {}, [media, cuts]),
    el('div', { class: 'shot-text' }, [
      el('label', {}, [`Line ${i + 1}`, el('textarea', { value: scene.narration, rows: 2, maxLength: 400, oninput: (e) => { scene.narration = e.target.value; changed(); } })]),
      reader,
      el('details', {}, [
        el('summary', { textContent: 'Change this shot' }),
        choices,
        el('details', {}, [
          el('summary', { textContent: 'Your own voice, another place in the story, or remove it' }),
          el('label', { textContent: 'Use your own voice for this line instead (optional)' }),
          voice,
          placeButtons(i, 'Remove this line'),
        ]),
      ]),
    ]),
  ]);
}

function placeButtons(i, remove) {
  const last = project.scenes.length - 1;
  return el('div', { class: 'row' }, [
    el('button', { textContent: 'Move earlier', disabled: i === 0, onclick: () => move(i, -1) }),
    el('button', { textContent: 'Move later', disabled: i === last, onclick: () => move(i, 1) }),
    el('button', { class: 'danger', textContent: remove, disabled: last === 0, onclick: () => removeShot(i) }),
  ]);
}

function shotCard(scene, i) {
  const media = el('div', { class: 'media' });
  const versions = el('div', { class: 'versions' });
  const voice = el('div', { class: 'row' });
  const reader = el('p', { class: 'hint' });
  const edit = (key, cast = (v) => v) => (e) => {
    scene[key] = cast(e.target.value);
    changed();
  };
  const said = el('div', { class: 'row' });
  let shownTake = '';
  const silent = project.options.kind === 'nostalgia' && !project.options.captions && !project.options.voice && !project.options.narrator; // nobody talks
  const field = (label, key, rows) => el('label', {}, [label, el('textarea', { value: scene[key], rows, maxLength: key === 'narration' ? 400 : 900, oninput: edit(key) })]);
  const shotRun = (body) => startWork({ sceneId: scene.id, ...body });
  const redoPicture = el('button', { textContent: 'Try a different picture', onclick: () => shotRun({ kind: 'picture' }) });
  const tryThree = el('button', { textContent: 'Make 3 to choose from', onclick: () => shotRun({ kind: 'picture', tries: 3 }) });
  const copied = el('div', { class: 'copied' });
  let shownCopied = '';
  const gets = project.options.kind === 'nostalgia' ? references.scene(scene) : null;
  const recipes = el('div', { class: 'recipe' });
  let shownRecipes = '';
  const redoClip = el('button', { textContent: 'Try different movement', onclick: () => shotRun({ kind: 'clip' }) });
  const change = changeBox(() => scene, { moves: () => !!project.shots[scene.id]?.clip });
  const ownPicture = el('button', {
    textContent: 'Use my photo',
    onclick: () => pickFile('image/*', async (file) => {
      await flushSave();
      take(await api(`${base()}/shots/${scene.id}/picture`, { method: 'POST', raw: file, type: file.type }));
    }),
  });

  let shown = '';
  let shownVersions = '';
  const follows = el('input', { type: 'checkbox', checked: scene.follows, onchange: (e) => { scene.follows = e.target.checked; changed(); cards.get(scene.id)?.(); } });
  let shownVoice = null;
  cards.set(scene.id, () => {
    const state = project.shots[scene.id] || {};
    const run = myRun();
    const busy = isActive(run);
    const working = busy && run.workingOn?.sceneId === scene.id ? run.workingOn.what : null;
    const threeD = projectIs3d();
    const drawn = threeD ? readyPreview(scene.stage, project.cast, project.options.look) : undefined;
    if (threeD && drawn === undefined) preview(scene.stage, project.cast, project.options.look).then(() => cards.get(scene.id)?.());
    const picture = drawn || state.picture;
    const now = JSON.stringify([state.clip, picture, state.oldPicture, working, threeD]);
    if (now !== shown) {
      shown = now;
      const label = working ? working === 'clip' ? threeD ? 'Drawing it' : 'Making it move' : 'Making the picture' : !picture && state.oldPicture ? 'Will be made again' : picture && !state.ready && (project.exports || []).some((x) => x.film) ? 'Will move after you update' : '';
      media.replaceChildren(
        state.clip && working !== 'picture'
          ? el('video', { src: state.clip, poster: picture || '', controls: true, loop: true, playsInline: true, preload: 'metadata' })
          : picture || state.oldPicture
            ? el('img', { src: picture || state.oldPicture, alt: `Picture for shot ${i + 1}`, class: picture ? '' : 'old' })
            : el('div', { class: 'blank', textContent: working || drawn === undefined ? '' : 'No picture yet' }),
      );
      if (label) media.append(el('span', { class: working ? 'tag working' : 'tag', textContent: label }));
    }
    follows.checked = scene.follows;
    for (const b of [redoPicture, tryThree]) b.hidden = scene.follows && i > 0 && project.options.kind !== 'nostalgia';
    for (const b of [redoPicture, tryThree, redoClip]) b.disabled = busy || !engine?.ready;
    redoClip.hidden = scene.still;
    change.show(!threeD && !!state.picture, busy);
    ownPicture.disabled = busy;

    // Beside the result, what it should look like.
    gets?.update();
    const from = JSON.stringify(gets ? [] : state.uses || []);
    if (from !== shownCopied) {
      shownCopied = from;
      copied.replaceChildren(...JSON.parse(from).flatMap((u) => [
        el('span', { class: 'hint', textContent: `Compare with ${u.name}` }),
        el('div', { class: 'thumbs' }, u.pictures.map((src) => el('a', { href: src, target: '_blank' }, [el('img', { src, alt: u.name })]))),
      ]));
    }

    const made = JSON.stringify([state.made, busy]);
    if (made !== shownRecipes) {
      shownRecipes = made;
      recipes.replaceChildren(...['picture', 'clip'].filter((kind) => state.made?.[kind]).map((kind) => recipeOf(scene, i, kind, state, busy)));
    }

    const list = JSON.stringify([state.pictures, state.clips, busy]);
    if (list !== shownVersions) {
      shownVersions = list;
      versions.replaceChildren(...['picture', 'clip'].map((kind) => versionPicker(scene, kind, state[`${kind}s`] || [], busy)).filter(Boolean));
    }
    const name = project.options.voice && speakerOf(project.options.voice);
    reader.textContent = state.recording ? 'Your own recording says this line.' : project.options.narrator ? (!scene.narration.trim() ? 'He is silent here.' : state.take ? 'Recorded. If you change the words, all lines are recorded again.' : 'The narrator says this when the video is made. Words in [brackets] tell him how.') : name ? `${name} reads this line for you.` : 'No voice, only words on screen.';
    if (shownVoice !== (state.recording || '')) {
      shownVoice = state.recording || '';
      voice.replaceChildren(...voiceControls(scene, state.recording));
    }
    if (shownTake !== (state.take || '')) {
      shownTake = state.take || '';
      said.replaceChildren(...(shownTake ? [el('audio', { src: shownTake, controls: true, preload: 'metadata' })] : []));
    }
  });

  return el('article', { class: 'card shot' }, [
    el('div', {}, [media, versions, ...(gets ? [gets.checks] : []), change, copied]),
    el('div', { class: 'shot-text' }, [
      el('input', { class: 'shot-title', value: scene.title, maxLength: 80, oninput: edit('title'), 'aria-label': `Title of shot ${i + 1}` }),
      ...(silent && !scene.narration ? [] : [field('Words', 'narration', 2), reader, said]),
      el('details', {}, [
        el('summary', { textContent: 'Change this shot' }),
        ...(projectIs3d() ? [stageControls(scene)] : [
          el('div', { class: 'row' }, [redoPicture, tryThree, redoClip, ownPicture]),
          el('label', { class: 'tick' }, [el('input', {
            type: 'checkbox', checked: !scene.still, onchange: (e) => { scene.still = !e.target.checked; changed(); },
          }), 'Really moves (off means a quick zoom on the picture)']),
          ...(i > 0 ? [el('label', { class: 'tick' }, [follows, 'Carries straight on from the shot before, as one long take'])] : []),
          field(project.options.kind === 'nostalgia' ? 'Description of the picture (write HERO for your hero)' : 'Description of the picture', 'visual', 4),
          ...(gets ? [gets.box] : []),
          field('Description of the movement and sound', 'motion', 2),
          recipes,
        ]),
        el('label', { textContent: 'Use your own voice for this line instead (optional)' }),
        voice,
        el('label', { class: 'inline' }, ['Clip length', el('select', { onchange: edit('durationSec', Number) },
          [...new Set([2, 3, 4, 5, scene.durationSec])].sort((a, b) => a - b).map((n) => el('option', { value: n, textContent: `${n} seconds`, selected: n === scene.durationSec })))]),
        placeButtons(i, 'Remove this shot'),
      ]),
    ]),
  ]);
}

// Right at a finished picture, clip or video: say what should be different, and it is made again from there.
//   scene()   the scene it is about, asked when the button is pressed
//   moves()   whether there is a clip, so a change can also be about its movement
//   then      'video' to put the change into the finished video as well
function changeBox(scene, { moves, then, label = 'What should be different?' }) {
  let chosen = null; // picture or clip, when somebody corrects the guess
  const text = el('textarea', { rows: 2, maxLength: 500, placeholder: project.options.kind === 'nostalgia' ? 'Make the can much bigger' : 'Make the hat red', 'aria-label': label });
  const what = el('p', { class: 'hint' });
  const go = el('button', { class: 'primary', textContent: 'Change it' });
  const kind = () => (!moves() ? 'picture' : chosen ?? (isAboutMovement(text.value) ? 'clip' : 'picture'));
  const say = () => {
    what.hidden = !text.value.trim() || !moves();
    what.replaceChildren(kind() === 'clip' ? 'Changes the movement. ' : 'Changes the picture, then makes it move again. ',
      el('button', { class: 'text', textContent: kind() === 'clip' ? 'It is about the picture' : 'It is about the movement', onclick: () => { chosen = kind() === 'clip' ? 'picture' : 'clip'; say(); } }));
  };
  text.addEventListener('input', () => { if (!text.value.trim()) chosen = null; say(); });
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go.click(); } });
  go.addEventListener('click', safely(async () => {
    if (!text.value.trim()) return text.focus();
    go.disabled = true;
    try {
      await flushSave();
      await api(`${base()}/runs`, { method: 'POST', body: { kind: kind(), sceneId: scene().id, instruction: text.value, then } });
      text.value = '';
      chosen = null;
      say();
    } finally {
      go.disabled = false;
    }
    await refreshStatus();
    refresh();
  }));
  say();
  const box = el('div', { class: 'change-box' }, [el('label', {}, [label, text]), what, go]);
  box.show = (on, busy) => { box.hidden = !on; go.disabled = busy || !engine?.ready; };
  return box;
}

// How the picture or clip on screen was made, so a good one can be made again.
function recipeOf(scene, i, kind, state, busy) {
  const made = state.made[kind];
  const save = () => {
    const link = el('a', {
      href: URL.createObjectURL(new Blob([JSON.stringify({ video: project.title, shot: i + 1, kind, ...made }, null, 2)], { type: 'application/json' })),
      download: fileName(` shot ${i + 1} ${kind} seed ${made.seed}`).replace(/mp4$/, 'json'),
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return el('details', {}, [
    el('summary', { textContent: `How this ${kind} was made` }),
    ...(kind === 'picture' && made.measured ? [reportList(made), el('p', { class: 'hint', textContent: made.prompt })] : [el('p', { class: 'hint', textContent: `Seed ${made.seed}. ${made.model}, ${made.width}x${made.height}.\n${made.prompt}` })]),
    el('div', { class: 'row' }, [
      el('button', { textContent: 'Make exactly this again', disabled: busy || !engine?.ready, onclick: () => startWork({ kind, sceneId: scene.id, again: state[`${kind}s`].find((v) => v.current)?.file }) }),
      ...(project.options.kind === 'nostalgia' ? [el('button', { textContent: 'Use this seed from now on', onclick: () => { references.seedOf(scene, made.seed); renderShots(); refresh(); } })] : []),
      el('button', { textContent: 'Save this recipe', onclick: save }),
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
  if (!confirm(projectIsFilm() ? `Remove line ${i + 1}, "${project.scenes[i].narration}"?` : `Remove "${project.scenes[i].title}"?`)) return;
  project.scenes.splice(i, 1);
  changed();
  renderShots();
  refresh();
}

$('#add-shot').addEventListener('click', () => {
  if (project.scenes.length >= 40) return alert('A video can have at most 40 shots.');
  project.scenes.push({ id: crypto.randomUUID(), title: 'New shot', narration: '', visual: '', motion: '', stage: { set: 'street', camera: 'medium', actors: [], props: [], crowd: null }, durationSec: slow() ? 5 : 3, still: !slow(), follows: false });
  changed();
  renderShots();
  refresh();
});

// ---------- Whole video ----------
$('#title').addEventListener('input', (e) => { project.title = e.target.value; changed(); });
for (const key of ['people', 'look', 'light', 'quality', 'voice', 'pitch', 'tune', 'musicLevel']) $(`#${key}`).addEventListener('input', (e) => { project.options[key] = e.target.value; changed(); });
for (const key of ['firstPerson', 'sameLook', 'captions', 'effects']) $(`#${key}`).addEventListener('change', (e) => { project.options[key] = e.target.checked; changed(); });
$('#year').addEventListener('change', (e) => { project.options.year = e.target.value || null; changed(); });
$('#to-nostalgia').addEventListener('click', safely(async () => {
  await flushSave();
  await api(`${base()}/nostalgia`, { method: 'POST', body: {} });
  await openProject(project.id);
}));
$('#look').addEventListener('change', render); // 3D shots have different controls
for (const id of ['#make', '#make-pictures']) $(id).addEventListener('click', (e) => startWork({ kind: isOwn() ? 'own' : e.target.value }));
$('#stop').addEventListener('click', safely(async () => {
  await api(`${base()}/stop`, { method: 'POST', body: {} });
  await refreshStatus();
  refresh();
}));
$('#rewrite').addEventListener('click', () => {
  if (confirm(projectIsFilm() ? 'Replace this story with a new one? The clips of the current one are deleted. Its words stay here, so you can take it again.' : `Replace all shots with new ones? The pictures and clips of the current shots are deleted.${project.options?.kind === 'nostalgia' ? '' : ' Their words stay here, so you can take them again.'}`)) startWork({ kind: 'write' });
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
let version = null; // of the app that this page came from
async function refreshStatus() {
  const status = await api('/api/status');
  ({ engine, runs, left, looking } = status);
  $('#only-here').checked = status.onlyHere;
  draws.alone = status.alone;
  showPilot(status.pilot);
  showQueue();
  going({ again: false }).catch(() => {});
  version ??= status.version;
  if (status.version !== version) loadNew();
  if (runs.some(isActive)) drawWhile(stillBusy, api);
  $('#engine').textContent = !engine.ready ? 'AI tools missing' : runs.some(isActive) ? 'Working' : 'Ready';
  $('#engine').classList.toggle('bad', !engine.ready);
  $('#missing').hidden = engine.ready;
  $('#missing').textContent = engine.ready ? '' : engine.ready3d ? `Town and 3D videos work. For the other looks this computer still misses ${engine.missing.join(', ')}.` : `Videos can't be made yet. Missing on this computer: ${engine.missing.join(', ')}.`;
}

// The button of the Autopilot says when it is on, and when something waits for an answer.
function showPilot(pilot) {
  const text = pilot?.waits ? `Autopilot (${pilot.waits})` : 'Autopilot';
  if ($('#pilot-open').textContent !== text) $('#pilot-open').textContent = text;
  $('#pilot-open').className = `quiet${pilot?.emergency ? ' stopped' : pilot?.working || pilot?.on ? ' running' : ''}`;
  $('#pilot-open').title = pilot?.emergency ? 'Emergency stop' : pilot?.working ? `At work on "${pilot.working}"` : pilot?.waits ? 'Something waits for you' : 'Makes, checks and repairs videos by itself, only on this Mac';
}

// Only drawn again when something in it changed, so a button never goes away under somebody's finger.
function showQueue() {
  const now = { runs: runs.filter(isActive), left, openId: project?.id };
  const state = JSON.stringify([left, now.openId, now.runs.map((r) => ({ ...r, secondsLeft: r.secondsLeft && duration(r.secondsLeft) }))]);
  if (state === shownQueue) return;
  shownQueue = state;
  const then = (fn) => safely(async (what) => {
    await fn(what);
    await refreshStatus();
    refresh();
  });
  queueList($('#queue'), {
    ...now,
    time: (seconds) => duration(seconds).toLowerCase(),
    open: safely(openProject),
    pilot: openPilot,
    act: then((change) => api('/api/queue', { method: 'POST', body: change })),
    stop: then((id) => api(`/api/projects/${id}/stop`, { method: 'POST', body: {} })),
  });
}

$('#only-here').addEventListener('change', safely(async (e) => {
  await api('/api/only-here', { method: 'PUT', body: { on: e.target.checked } });
  await takeVoices();
  showWriter(await api('/api/writer'));
}));

// The app was updated while this page was open. It loads itself again, but never while somebody is writing.
let loading = false;
function loadNew(now = false) {
  if (loading) return;
  const writing = document.activeElement?.matches('textarea, input:not([type=checkbox])') || $('#idea').value.trim() || $('#picked').children.length || $('#take textarea') || recorder;
  $('#updated').hidden = false;
  if (writing && !now) return;
  loading = true;
  flushSave().catch(() => {}).then(() => location.reload());
}
$('#load-new').addEventListener('click', () => loadNew(true));
$('#update-open').addEventListener('click', safely(async () => { await flushSave(); await updateWindow($('#update'), { api, done: loadNew }); }));
tellUpdate($('#newest'), api);

const stillBusy = async () => { await refreshStatus(); return runs.some(isActive); };

// The page always shows what the work on the open video has done up to now. Whoever asked for the news, it is loaded once for every
// change, and asked for again when that didn't work.
let polling = false;
let loaded = ''; // the news that the page shows
const poll = setInterval(async () => {
  if (polling) return;
  polling = true;
  try {
    await refreshStatus();
    const now = project && JSON.stringify([project.id, myRun(), looking?.projectId === project.id ? looking : null]);
    if (project && now !== loaded) {
      const { id } = project;
      const fresh = await api(`/api/projects/${id}`);
      if (project?.id === id) {
        const same = fresh.round === project.round && fresh.scenes.map((s) => s.id).join() === project.scenes.map((s) => s.id).join();
        if (same || saveTimer || saving) take(fresh);
        else { // the shots were just written
          hears(fresh);
          render();
          await loadProjects();
        }
        loaded = now;
      }
    }
  } catch (err) { console.warn(err.message); } finally { // when the app isn't running, a banner says so
    polling = false;
  }
}, 2000);

// What counts for every new video in the film look.
let usual = null;
function showUsual() {
  $('#usual-summary').textContent = `Episode settings: ${inShort(usual.mine)}`;
}

(async function boot() {
  const choices = await api('/api/choices');
  const { looks: all, lights: suns, rules: ideas } = choices;
  looks = all;
  lights = suns;
  for (const s of document.querySelectorAll('.lights')) s.append(...lights.map((l) => el('option', { value: l.id, textContent: l.label })));
  await takeVoices(choices);
  rules = ideas;
  ready = choices.ready;
  nextIdea = ideaTurns(ready);
  usual = await api('/api/episode-settings');
  showUsual();
  settingsPanel($('#usual-panel'), {
    settings: usual.mine,
    standard: usual.standard,
    hint: 'They count for every new video. Videos you already have stay as they are.',
    save: async (change) => {
      usual = await api('/api/episode-settings', { method: 'PUT', body: change });
      showUsual();
      return usual.mine;
    },
  });
  takeModes(await api('/api/modes'));
  showIdeas();
  learned = await api('/api/learned');
  showWriter(await api('/api/writer'));
  await loadProfiles();
  await refreshStatus();
  // Everything before this takes a moment, and somebody may have opened something else in it.
  const id = location.hash.slice(1);
  if (id && !openings) await openProject(id).catch(() => { if (openings === 1) { project = null; render(); } });
  await loadProjects();
  await offerSizes().catch((err) => console.error(err));
})().catch((err) => alert(err.message));
