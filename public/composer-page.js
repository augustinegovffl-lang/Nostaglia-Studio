// Where scenes are put together from somebody's own files: a background, and characters, vehicles and objects in front of it. What is on screen is
// the scene itself, drawn the same way as the finished video, so everything can be seen and played before anything is made. Everybody can be
// dragged to their spot, gets smaller further away, and can be sent on a way. Nothing here changes the files, see src/composite/film.js.
import { joinAnew, markEyesAboard, seatAnew } from './aboard-window.js';
import { brushWindow } from './brush.js';
import { whatIsNewer } from './composite/aboard.js';
import { horizonIn, levelAt, movesItself, stayBehind, takeOf, tipFor } from './composite/along.js';
import { guessCap } from './composite/cap.js';
import { checkPlan } from './composite/check.js';
import { eyesWithin, lookOf as lookInPicture } from './composite/eyes.js';
import { CAMERAS, clamp, focal, RAD, seenAt, thingAt, toGround, toGroundFrom, toPicture, toPictureFrom } from './composite/moves.js';
import { cleanScene, farOf, joinFilm, letGo, planOf, widthOf } from './composite/plan.js';
import { isTurned } from './composite/seen.js';
import { engineOf, GROUNDS, GROUPS, isSilent, PLACES, placeFor, soundsOf, wordsOf } from './composite/sound.js';
import { hasTime, looksOf, secondsToSay, timed } from './composite/spoken.js';
import { goesOn, inTime, linesIn, momentsToSpeak, whatIsNext } from './composite/stories.js';
import { eyesOf, goesAlong, isSomebody, isYou, whereOf } from './composite/you.js';
import { youPart } from './composer-you.js';
import { el } from './dom.js';
import { alsoSounds } from './heard.js';
import { STAYS, whatIsBetter } from './older.js';
import { cutItOut, feet, hasBackground, isMoving, LOOPS, markEyes, paintOver } from './shelf-page.js';
import { wishFor } from './approval-page.js';
import { otherwise } from './otherwise.js';
import { zoomable } from './zoom.js';

const [WIDTH, HEIGHT] = [1080, 1920];
const two = (v) => Math.round(v * 100) / 100;
const seconds = (v) => `${(Math.round(v * 10) / 10).toFixed(1)} s`;
const when = (date) => new Date(date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const STANDS = { character: 0.8, vehicle: 1, prop: 0, place: 0, style: 0 }; // of its height, how far one round of a walk goes, as a first guess

// Fills box. hooks: { project(), run(), busy(), canMake(), api, base(), safely, changed(), flush(), takeAll(saved), startWork, shelf, voices(), voice, compare() opens the AI Lab with this video, pilot() the Autopilot }
export function composerPage(box, hooks) {
  const { api, safely, changed, startWork } = hooks;
  let sceneId = null;
  let chosen = null; // id of the thing that is selected
  let t = 0;
  let playing = null; // { from, since }
  let engine = null; // what draws the preview
  let opening = null;
  let laid = ''; // which files the preview has
  let laying = false;
  let dirty = false;
  let lost = false; // whether the graphics chip has let go of the preview
  let openPart = null; // which of the folded parts is open
  let side = 'size'; // which of the six ways to change somebody is open, see SIX
  let past = new Map(); // scene id -> { back: [text], on: [text] }
  let grip = null; // the last thing that was changed, so one drag is one step back
  const small = new Map(); // scene id -> a small picture of it
  let shownFor = null;
  let cutting = null; // the file that is being cut out
  let recordings = null; // the real sounds that the app has, once somebody wants one
  let filming = null; // the choice for the video AI, once somebody opened it: { of: id of the video, why, clips, minutes, ways, way, madeUp }

  const project = () => hooks.project();
  const scene = () => project().scenes.find((s) => s.id === sceneId) ?? project().scenes[0];
  const c = () => scene().composite;
  const kit = (id) => project().kit?.[id];
  const thing = () => c().things.find((x) => x.id === chosen) ?? null;
  const aspect = WIDTH / HEIGHT;
  // The scene that is open, ready to be drawn. Worked out once for every change.
  let known = {};
  const planNow = () => { const [s, files] = [c(), project().kit]; if (known.s !== s || known.files !== files) known = { s, files, plan: planOf(project(), s) }; return known.plan; };

  // ---------- The parts of the page ----------
  let canvas = el('canvas', { class: 'composer-canvas' });
  const marks = el('div', { class: 'composer-marks' });
  const veil = el('p', { class: 'composer-veil', textContent: 'Opening the scene' });
  const screen = el('div', { class: 'composer-screen', tabIndex: 0, role: 'application', 'aria-label': 'The scene. Drag somebody to move them.' }, [canvas, marks, veil]);
  const play = el('button', { type: 'button', class: 'round', 'aria-label': 'Play', textContent: '▶' });
  const line = el('input', { type: 'range', min: 0, step: 0.01, 'aria-label': 'Time in the scene' });
  const spots = el('div', { class: 'composer-spots' });
  const steps = el('div', { class: 'composer-steps' }); // what the viewer does, one thing after the other
  const doing_ = el('p', { class: 'hint composer-doing', hidden: true });
  const film_ = el('div', { class: 'row composer-film', role: 'status', hidden: true }); // how far the app is with the camera of a film
  const clock = el('span', { class: 'hint clock' });
  const loudness = el('button', { type: 'button', class: 'round quiet' });
  const undo = el('button', { type: 'button', textContent: 'Undo' });
  const redo = el('button', { type: 'button', textContent: 'Redo' });
  const strip = el('div', { class: 'strip' });
  const story = el('div', { class: 'composer-story', hidden: true }); // for a video that follows a plan, see drawStory
  const hints = el('div', { class: 'composer-hints' });
  const people = el('div', { class: 'composer-people' });
  const about = el('div', { class: 'composer-about' });
  const parts = el('div', { class: 'composer-parts' });
  const makes = el('div', { class: 'composer-makes' });
  const lines = el('div', { class: 'composer-lines', hidden: true }); // what the viewer says in the whole film, see drawLines
  box.replaceChildren(
    story,
    el('div', { class: 'composer' }, [
      el('div', { class: 'composer-left' }, [screen, el('div', { class: 'composer-time' }, [play, el('div', { class: 'composer-line' }, [steps, spots, line]), clock, loudness]), doing_, film_, el('div', { class: 'row' }, [undo, redo, el('button', { type: 'button', textContent: 'See it large', onclick: safely(seeLarge) }), el('button', { type: 'button', textContent: 'Save this picture', onclick: safely(savePicture) })]), hints]),
      el('div', { class: 'composer-right' }, [lines, makes, people, about, parts]),
    ]),
    strip,
  );

  // ---------- Changing something ----------
  // hold: what is being changed, so that a whole drag or a whole slide is one step back.
  function edit(fn, hold = null) {
    const s = scene();
    const before = JSON.stringify(s.composite);
    const draft = structuredClone(s.composite);
    fn(draft);
    const after = fit(cleanScene(draft), looksOf(cleanScene(draft)) === looksOf(s.composite));
    if (JSON.stringify(after) === before) return;
    const steps = past.get(s.id) ?? { back: [], on: [] };
    if (!hold || grip !== `${s.id} ${hold}`) steps.back.push(before);
    if (steps.back.length > 100) steps.back.shift();
    steps.on = [];
    past.set(s.id, steps);
    grip = hold ? `${s.id} ${hold}` : null;
    keep(s, after);
  }
  function keep(s, composite) {
    const was = s.composite;
    // The server works that out in the same way, see server.js.
    s.composite = looksOf(was) === looksOf(composite) ? composite : inTime(project(), project().scenes.indexOf(s), composite); // another sound changes nothing that is seen
    s.durationSec = composite.seconds;
    alikeEverywhere(was);
    const { you: told } = planNow();
    if (told?.says !== undefined) s.sayAt = two(told.says + 0.1);
    lasts();
    changed();
    look();
    say();
    soonHeard();
  }
  // The scene that is open is another one now, and may be longer or shorter.
  let shownAs = null;
  function lasts() {
    const { id, composite } = scene();
    const says = strip.querySelector(`[data-scene="${id}"] .hint`);
    if (says) says.textContent = seconds(composite.seconds);
    t = Math.min(t, composite.seconds);
    shownAs = JSON.stringify(composite);
  }
  // With the viewer in the scene it is as long as what they do there, and saying something takes as long as the words, see composite/spoken.js. stays: nothing
  // that is seen is another one, so a finished scene stays what it is, as long as the words have their time in it. As long as no voice says them nobody knows that,
  // so it stays then too, and nobody has to say yes to it twice for words that they write down later. The same while it is being drawn.
  const spokenIn = () => project().shots?.[scene().id]?.voice?.seconds;
  const wordsNow = () => ({ words: scene().narration, long: spokenIn() ?? secondsToSay(scene().narration) });
  const isBeingDrawn = () => { const now = hooks.busy() ? hooks.run()?.workingOn : null; return now?.what === 'clip' && now.sceneId === scene().id; };
  const isFinished = () => !!project().shots?.[scene().id]?.ready || isBeingDrawn();
  const fit = (s, stays = false) => (stays && isFinished() && (!spokenIn() || hasTime(project(), s, wordsNow())) ? s : timed(project(), s, wordsNow()));
  // The words, or how long the voice takes for them, are other ones now.
  function refit() { const s = scene(); const after = fit(cleanScene(s.composite), true); if (JSON.stringify(after) !== JSON.stringify(s.composite)) { keep(s, after); return true; } return false; }
  const editThing = (fn, hold) => { const id = chosen; edit((s) => { const x = s.things.find((y) => y.id === id); if (!x) return; const keys = JSON.stringify(x.keys); fn(x, s); if (JSON.stringify(x.keys) !== keys) delete x.loose; }, hold && `${id} ${hold}`); };
  // The cap on the tank of a vehicle, how whoever sits in it is seen from beside it, how much the head of the viewer sways, and their hands, are the same in all scenes, so
  // that nothing changes where one goes on from the other. A scene in which it can't be seen stays as it is, and so does its clip. was: how this scene was before.
  function alikeEverywhere(was) {
    const also = (s, change) => {
      change(s.composite);
      // A step back in that scene doesn't bring the old one back.
      const steps = past.get(s.id);
      if (steps) for (const k of ['back', 'on']) steps[k] = steps[k].map((text) => { const d = JSON.parse(text); change(d); return JSON.stringify(d); });
    };
    const now = c().camera;
    const others = now.kind === 'you' && was.camera.kind === 'you' ? ['much', 'hands'].filter((k) => was.camera[k] !== now[k]) : [];
    if (others.length) for (const s of project().scenes) if (s !== scene() && s.composite?.camera.kind === 'you') also(s, (d) => { if (d.camera.kind === 'you') for (const k of others) d.camera[k] = now[k]; });
    for (const x of c().things) {
      const before = was.things.find((y) => y.id === x.id);
      const other = before ? ['cap', 'flat'].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(x[k])) : [];
      for (const s of other.length ? project().scenes : []) {
        const same = s === scene() ? null : s.composite?.things.find((y) => y.id === x.id && y.asset === x.asset);
        const seen = same ? other.filter((k) => k !== 'flat' || isTurned(planOf(project(), s.composite), same)) : [];
        if (seen.length) also(s, (d) => { const y = d.things.find((z) => z.id === x.id); for (const k of y ? seen : []) y[k] = x[k]; });
      }
    }
  }
  function step(back) {
    const s = scene();
    const steps = past.get(s.id);
    const [from, to] = back ? ['back', 'on'] : ['on', 'back'];
    const text = steps?.[from].pop();
    if (!text) return;
    steps[to].push(JSON.stringify(s.composite));
    grip = null;
    keep(s, cleanScene(JSON.parse(text)));
    draw();
  }
  undo.onclick = () => step(true);
  redo.onclick = () => step(false);
  // What the app does with the scene, such as bringing in somebody new. Everything typed before is saved first.
  async function ask(what, body) {
    await hooks.flush();
    const before = JSON.stringify(c());
    const answer = await api(`${hooks.base()}/composite/${what}`, { method: 'POST', body: { scene: sceneId, ...body } });
    const { added, ...saved } = answer;
    if (project()?.id !== saved.id) return null;
    hooks.takeAll(saved);
    if (JSON.stringify(c()) !== before) { const steps = past.get(sceneId) ?? { back: [], on: [] }; steps.back.push(before); steps.on = []; past.set(sceneId, steps); grip = null; }
    return added ?? null;
  }

  // ---------- The preview ----------
  // The browser gives a page only a few of these drawings at once, so there is one, for the scene that is open.
  async function open() {
    if (engine || opening) return opening;
    opening = (async () => {
      const { createComposition } = await import('./composite/engine.js');
      // A browser never draws again on a surface that was given back, so every opening gets a new one.
      const next = el('canvas', { class: 'composer-canvas' });
      // The graphics chip lets go of everything when it is reset, for example as the Mac wakes up, and gives an empty canvas back. Nobody would draw on it before
      // something is changed, so it would stay black, and what was painted only once would be missing. So the scene is opened anew.
      next.addEventListener('webglcontextrestored', () => { if (canvas !== next || !engine) return; lost = true; look(); });
      canvas.replaceWith(next);
      canvas = next;
      engine = await createComposition(canvas, sizeNow());
      laid = '';
    })().catch((err) => { veil.hidden = false; veil.textContent = `The preview can't be shown here: ${err.message}`; throw err; }).finally(() => { opening = null; });
    return opening;
  }
  const sizeNow = () => { const w = Math.round(clamp((screen.clientWidth || 360) * Math.min(2, window.devicePixelRatio || 1), 240, WIDTH) / 2) * 2; return { width: w, height: Math.round((w * HEIGHT) / WIDTH / 2) * 2 }; };
  const filesOf = (plan) => JSON.stringify([plan.background.url ?? plan.background.frames ?? plan.background.colour, Object.values(plan.assets).map((a) => [a.id, a.urls, a.box, a.foot]), plan.things.map((x) => [x.id, x.asset, !!x.drive, !!x.cap]), plan.front.map((f) => [f.id, f.url]), plan.background.nearer?.map((n) => [n.url, n.front?.url]), isYou(plan) && [plan.you.tall, plan.camera.hands]]);
  // Brings the preview up to date. New files are loaded first, and until then the picture from before stays.
  function look() {
    if (!project() || !scene()) return Promise.resolve();
    marked();
    if (laying) { dirty = true; return working; }
    laying = true;
    working = work().finally(() => { laying = false; });
    follow();
    return working;
  }
  let working = null;
  async function work() {
    try {
      do {
        dirty = false;
        if (lost) { lost = false; engine?.close(); engine = null; laid = ''; }
        await open();
        if (!engine || !project()) return;
        const plan = planNow();
        const files = filesOf(plan);
        if (files === laid) engine.set(plan);
        else { veil.hidden = !!laid; if (!laid) veil.textContent = 'Opening the scene'; await engine.lay(plan); laid = files; }
        if (!playing) { await engine.ready(t); if (!dirty) engine.draw(t); marked(); }
        if (!dirty && !veil.hidden) { await engine?.drawn(); await shown(); } // or somebody looks at a black picture until the first one is really there
        if (!dirty) veil.hidden = true;
      } while (dirty);
      if (!playing) keepSmall();
    } catch (err) {
      console.error(err);
      veil.hidden = false;
      veil.textContent = `This scene can't be shown: ${err.message}`;
    }
  }
  // Until the browser has put on the screen what was drawn. A page that nobody looks at gets no such moment, so it doesn't wait for long.
  const shown = () => Promise.race([new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }), new Promise((r) => { setTimeout(r, 200); })]);
  // A small picture of it for the list of scenes. Taken in the same moment as it is drawn, because the browser forgets it right after.
  let smallWait = null;
  function keepSmall() {
    clearTimeout(smallWait);
    smallWait = setTimeout(() => {
      if (!engine || playing || laying) return;
      engine.draw(t);
      const tiny = el('canvas', { width: 108, height: 192 });
      tiny.getContext('2d').drawImage(canvas, 0, 0, 108, 192);
      small.set(sceneId, tiny.toDataURL('image/jpeg', 0.8));
      const img = strip.querySelector(`[data-scene="${sceneId}"] .pic`);
      if (img) img.style.backgroundImage = `url(${small.get(sceneId)})`;
    }, 400);
  }
  function onward(now) {
    if (!playing) return;
    const all = c().seconds;
    t = playing.from + (now - playing.since) / 1000;
    if (t >= all) { playing.from = 0; playing.since = now; t = 0; ring(); }
    if (engine && !laying) { engine.soon(t, 5); engine.draw(t); }
    marked();
    requestAnimationFrame(onward);
  }
  const nowHeard = alsoSounds(() => setPlaying(false));
  function setPlaying(on) {
    if (on === !!playing) return;
    playing = on ? { from: t >= c().seconds - 0.05 ? 0 : t, since: performance.now() } : null;
    play.textContent = on ? '❚❚' : '▶';
    play.setAttribute('aria-label', on ? 'Stop' : 'Play');
    if (on) { nowHeard(); openEar(); ring(); hearNow(); requestAnimationFrame(onward); } else { hush(); look(); }
  }

  // ---------- The camera of a film ----------
  // In front of a film the scene goes along with its camera, so that everybody stays in their place in it. How that moves is worked out once for every
  // film, by itself and while somebody goes on here. Until then the camera of the scene stands still.
  const following = new Map(); // id of a film -> { at: how far it is, from 0 to 1 } or { why: what went wrong }
  let done_ = null; // the film whose camera was found a moment ago
  // The view at a moment, with the line where the ground ends in it.
  const levelNow = (plan = planNow(), eyes = eyesOf(plan, t)) => (goesAlong(plan) ? levelAt(plan.view, eyes) : plan.view);
  async function follow() {
    const film = kit(c().background.asset);
    if (c().camera.kind !== 'film' || !film || film.kind === 'model' || !isMoving(film)) { tellFilm(); return; }
    if (film.way) { if (c().camera.of !== film.way.key) goAlongNow(film); tellFilm(); return; }
    if (following.has(film.id)) { tellFilm(); return; }
    const { id } = project();
    following.set(film.id, { at: 0 });
    tellFilm();
    try {
      await working; // its first picture is there then, and says where the ground may end
      const guess = engine?.horizon;
      const horizon = horizonIn({ background: c().background, view: guess?.sure > 0.3 ? { horizon: guess.at } : c().view }, film, aspect);
      for (;;) {
        const said = await api(`/api/projects/${id}/composite/follow`, { method: 'POST', body: { asset: film.id, horizon } });
        if (project()?.id !== id || !kit(film.id)) { following.delete(film.id); return; }
        if (said.way) {
          project().kit = { ...project().kit, [film.id]: { ...kit(film.id), way: said.way } };
          following.delete(film.id);
          done_ = film.id;
          setTimeout(() => { if (done_ === film.id) { done_ = null; if (project()) tellFilm(); } }, 12000);
          goAlongNow(kit(film.id));
          return;
        }
        following.get(film.id).at = said.at;
        tellFilm();
      }
    } catch (err) { following.set(film.id, { why: err.message }); if (project()) tellFilm(); }
  }
  // In every scene in front of it everybody keeps the point of the picture on which they stand, and from there on they stand in the film.
  function goAlongNow(film) {
    for (const s of project().scenes) {
      if (s.composite.background.asset !== film.id) continue;
      const after = joinFilm(s.composite, project().kit, aspect);
      if (after === s.composite) continue;
      if (s === scene()) keep(s, cleanScene(after)); else s.composite = cleanScene(after);
    }
    changed();
    draw();
  }
  function tellFilm() {
    const s = c();
    const film = s.camera.kind === 'film' ? kit(s.background.asset) : null;
    const now = film && following.get(film.id);
    const said = !film ? '' : now?.why ? now.why : now ? `The app is working out how the camera of your film moves, so that everybody stays in their place in it: ${percent(now.at)}. You can go on meanwhile.`
      : film.way && !takeOf(film.way, s.background) ? 'The app could not work out how the camera of this film moves, so everybody stays at one spot of the picture. That happens when hardly any ground is seen in it, or when it is very short.'
        : done_ === film.id ? (movesItself(film.way, s.background) ? 'Done. Everybody has their place in your film now, and goes along with its camera.' : 'The camera of your film stands still, so yours does too.') : '';
    film_.hidden = !said;
    film_.replaceChildren(...[said && el('p', { class: now?.why ? 'warn' : 'hint', textContent: said }), now?.why && button('Try once more', () => { following.delete(film.id); follow(); }, { class: 'quiet' })].filter(Boolean));
  }

  // ---------- What is heard in it ----------
  // The app puts the sound of the scene together from real recordings, and the page plays it along with the preview. A browser only lets a page
  // sound after somebody has pressed something, so this opens with the first press on Play.
  let ear = null; // the browser's way to play sounds
  let heard = { key: null, buffer: null };
  let sounding = null;
  let wantsSound = localStorage.getItem('scenes-sound') !== 'off';
  function openEar() {
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!wantsSound || !Context) return;
    ear ??= new Context();
    ear.resume?.().catch(() => {});
  }
  function hush() { try { sounding?.stop(); } catch { /* it had ended by itself */ } sounding = null; }
  function ring() {
    hush();
    if (!playing || !ear || !wantsSound || !heard.buffer || heard.scene !== scene().id || t >= heard.buffer.duration) return;
    sounding = ear.createBufferSource();
    sounding.buffer = heard.buffer;
    sounding.connect(ear.destination);
    sounding.start(0, t);
  }
  // The sound of the scene as it is now. Only what is new in it is put together and loaded.
  let asking = 0;
  async function hearNow() {
    if (!ear || !wantsSound || !project()) return;
    asking += 1;
    const mine = asking;
    try {
      await hooks.flush();
      const s = scene();
      const { url } = await api(`${hooks.base()}/composite/sound?scene=${s.id}`);
      if (mine !== asking || (url === heard.key && heard.scene === s.id)) return;
      const buffer = url ? await new Promise((done, failed) => { fetch(url).then((r) => r.arrayBuffer()).then((b) => ear.decodeAudioData(b, done, failed)).catch(failed); }) : null;
      if (mine !== asking) return;
      heard = { key: url, buffer, scene: s.id };
      ring();
    } catch (err) { console.warn(err); } // the preview goes on without sound
  }
  let hearWait = null;
  let heardVoice = null; // the voice that the sound was put together with
  // While nothing plays, the app already puts it together, so it is there with the first press on Play.
  function soonHeard() {
    clearTimeout(hearWait);
    if (!wantsSound) return;
    hearWait = setTimeout(() => {
      if (playing) { hearNow(); return; }
      if (box.hidden || !project() || (!c().things.length && !c().background.asset)) return;
      const s = scene();
      hooks.flush().then(() => api(`${hooks.base()}/composite/sound?scene=${s.id}`)).catch(() => {});
    }, playing ? 500 : 1500);
  }
  function showLoudness() { loudness.textContent = wantsSound ? '🔊' : '🔇'; loudness.setAttribute('aria-label', wantsSound ? 'Turn the sound off here' : 'Turn the sound on'); loudness.title = wantsSound ? 'The sound is on' : 'The sound is off here. Your video still has it.'; }
  loudness.onclick = () => { wantsSound = !wantsSound; localStorage.setItem('scenes-sound', wantsSound ? 'on' : 'off'); showLoudness(); if (wantsSound) { openEar(); if (playing) hearNow(); ring(); } else hush(); };
  showLoudness();
  // One recording alone, to find out how it sounds.
  let single = null;
  function listen(name) { single?.pause(); single = new Audio(`/api/recordings/${name}`); single.play().catch(() => {}); }
  play.onclick = () => setPlaying(!playing);
  line.addEventListener('input', () => { setPlaying(false); go(Number(line.value)); });
  function go(at) { t = clamp(at, 0, c().seconds); look(); fresh(); }

  // Something can stand beside what is seen, such as the can that the viewer only finds when they turn their head. On which side: 'right', 'left', or null when at
  // least a part of it is in the picture, or somebody has it in their hand.
  function besideOf(x, at = t) {
    const plan = planNow();
    const there = whereOf(plan, plan.things.find((y) => y.id === x.id) ?? x, at);
    if (there.held || there.by || !(there.seen > 0)) return null;
    const ends = endsOf(x, there, eyesOf(plan, at));
    return Math.min(...ends) > 0.995 ? 'right' : Math.max(...ends) < 0.005 ? 'left' : null;
  }
  const endsOf = (x, there, eyes) => [-0.5, 0.5].map((k) => toPictureFrom(planNow().view, eyes, { ...there, side: there.side + k * widthOf(kit(x.asset), there.tall) }, aspect).x);
  // Just so far that all of it is seen, and as far away as before.
  function bringIntoView(x) {
    const [plan, side] = [planNow(), besideOf(x)];
    const there = { ...whereOf(plan, plan.things.find((y) => y.id === x.id) ?? x, t) };
    const [from, step] = [there.side, side === 'right' ? -0.02 : 0.02];
    for (let n = 0; n < 2000 && !endsOf(x, there, eyesOf(plan, t)).every((v) => v > 0.08 && v < 0.92); n += 1) there.side += step;
    editThing((y) => { for (const k of y.keys) k.side = two(k.side + there.side - from); });
    fresh();
    draw();
  }

  // ---------- What lies over the preview ----------
  // The frame around whoever is selected, the spots of their way, and the line where the ground would end.
  function marked() {
    const s = c();
    line.max = s.seconds;
    line.value = t;
    clock.textContent = `${seconds(t)} of ${seconds(s.seconds)}`;
    const x = thing();
    const plan = planNow();
    const eyes = eyesOf(plan, t);
    markSteps(plan);
    const out = [];
    if (openPart === 'place' && !playing) {
      const l = el('div', { class: 'horizon-line' }, [el('span', { textContent: 'Here the ground ends' })]);
      l.dataset.hold = 'horizon';
      l.style.top = `${clamp(levelNow(plan, eyes).horizon) * 100}%`;
      out.push(l);
    }
    // What stands in front of others has a line on the ground: whoever has their feet above it goes behind it.
    if (openPart === 'front' && !playing) for (const f of s.front) {
      const far = farHere(f);
      const l = el('div', { class: 'horizon-line front-line' }, [el('span', { textContent: `${f.name}: whoever stands above this line goes behind it` })]);
      l.dataset.hold = `front ${f.id}`;
      l.style.top = `${clamp(toPicture(s.view, { side: 0, far }, aspect).y, 0.02, 0.985) * 100}%`;
      out.push(l);
    }
    if (x && engine && laid && !playing) {
      const at = whereOf(plan, plan.things.find((y) => y.id === x.id) ?? x, t);
      if (x.keys.length > 1) {
        const dots = x.keys.map((k) => toPictureFrom(plan.view, eyes, k, aspect));
        const way = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        way.setAttribute('viewBox', '0 0 100 100');
        way.setAttribute('preserveAspectRatio', 'none');
        const l = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        l.setAttribute('points', dots.map((d) => `${d.x * 100},${d.y * 100}`).join(' '));
        way.append(l);
        out.push(way, ...dots.map((d, i) => { const dot = el('button', { type: 'button', class: `spot-dot${Math.abs(x.keys[i].t - t) < 0.03 ? ' on' : ''}`, textContent: i + 1, title: `Spot ${i + 1}, at ${seconds(x.keys[i].t)}` }); dot.dataset.spot = i; Object.assign(dot.style, { left: `${d.x * 100}%`, top: `${d.y * 100}%` }); return dot; }));
      }
      const b = engine.boxOf(x.id, t);
      const beside = besideOf(x);
      if (beside) {
        const label = el('span', { class: `thing-label not-seen on-${beside}`, textContent: beside === 'right' ? `${x.name}: further to the right →` : `← ${x.name}: further to the left` });
        label.style.top = `${clamp(toPictureFrom(plan.view, eyes, { ...at, above: at.above + at.tall / 2 }, aspect).y, 0.05, 0.95) * 100}%`;
        out.push(label);
      } else if (b && at.seen > 0) {
        const frame = el('div', { class: 'thing-frame' }, [el('span', { class: 'thing-label', textContent: at.held ? `${x.name}, in your hand` : at.by ? `${x.name}, in the hand of ${nameOf(at.by.who)}` : `${x.name}, ${two(Math.hypot(at.far - eyes.z, isYou(plan) || goesAlong(plan) ? at.side - eyes.x : 0))} m away` })]);
        const size = el('button', { type: 'button', class: 'size-grip', title: 'Drag to make it larger or smaller', 'aria-label': 'Larger or smaller' });
        size.dataset.hold = 'size';
        if (canMove(plan)) frame.append(size);
        // Its name stays inside of the picture.
        const middle = b[0] + b[2] / 2 - 0.5;
        frame.firstChild.style.transform = `translate(${-50 - 50 * clamp((Math.abs(middle) - 0.25) / 0.25) * Math.sign(middle)}%, -14px)`;
        Object.assign(frame.style, { left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%` });
        out.push(frame);
      }
    }
    marks.replaceChildren(...out);
    spots.replaceChildren(...(x?.keys.length > 1 ? x.keys.map((k, i) => { const d = el('button', { type: 'button', class: Math.abs(k.t - t) < 0.03 ? 'on' : '', title: `Spot ${i + 1}, at ${seconds(k.t)}`, 'aria-label': `Go to spot ${i + 1}`, onclick: () => { setPlaying(false); go(k.t); } }); d.style.left = `${(k.t / s.seconds) * 100}%`; return d; }) : []));
    const steps = past.get(sceneId);
    undo.disabled = !steps?.back.length;
    redo.disabled = !steps?.on.length;
  }

  // What the viewer does, as a row of pieces above the time. Drawn anew only when the list is another one.
  let stepsOf_ = { plan: null, list: [], now: null };
  function markSteps(plan) {
    if (stepsOf_.plan !== plan) {
      const list = you.onTheLine(plan);
      stepsOf_ = { plan, list, now: null };
      steps.hidden = doing_.hidden = !list.length;
      steps.replaceChildren(...list.map((a) => { const b = el('button', { type: 'button', title: a.words, 'aria-label': a.words, onclick: () => { setPlaying(false); go(a.from); } }); Object.assign(b.style, { left: `${(clamp(a.from / plan.seconds)) * 100}%`, width: `${clamp((a.to - a.from) / plan.seconds) * 100}%` }); return b; }));
    }
    const { list } = stepsOf_;
    const now = list.findLastIndex((a) => t >= a.from - 0.06 && t < a.to);
    if (now === stepsOf_.now) return;
    stepsOf_.now = now;
    [...steps.children].forEach((b, i) => { b.className = i === now ? 'on' : ''; });
    doing_.textContent = list[now]?.words ?? (!list.length ? '' : isYou(plan) && plan.you.car && !plan.you.car.out && t < (plan.you.car.leaves?.at ?? Infinity) ? 'You sit in your car' : 'You stand there');
  }
  // In a scene in which the viewer walks around, things are put to their places as they are in the beginning. Later on, moving one would move the way
  // of the viewer at the same time.
  const canMove = (plan) => !isYou(plan) || t <= (plan.you.walks[0]?.from ?? plan.you.holds[0]?.reach ?? Infinity) + 0.05;

  // ---------- Dragging ----------
  let drag = null;
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  screen.addEventListener('pointerdown', (e) => {
    if (!engine || !laid || e.button) return;
    e.preventDefault();
    screen.focus({ preventScroll: true });
    setPlaying(false);
    const [x, y] = at(e);
    const hold = e.target.dataset?.hold;
    const spot = e.target.dataset?.spot;
    const id = `drag ${Date.now()}`;
    if (hold === 'horizon') { const plan = planNow(); const eyes = eyesOf(plan, t); drag = { kind: 'horizon', id, from: y, horizon: levelNow(plan, eyes).horizon, ...(goesAlong(plan) && { film: { view: plan.view, eyes, tip: c().camera.tip ?? 0 } }) }; }
    else if (hold?.startsWith('front ')) drag = { kind: 'front', id, piece: hold.slice(6), off: e.target.closest('.front-line').offsetTop / marks.clientHeight - y };
    else if (hold === 'size') { const b = engine.boxOf(chosen, t); const foot = engine.footAt(chosen, t); drag = { kind: 'size', id, foot: foot.y, top: b[1], tall: thingAt(thing(), t).tall, off: b[1] - y }; }
    else {
      if (spot !== undefined) go(thing().keys[Number(spot)].t);
      const hit = spot !== undefined ? chosen : engine.pick(x, y, t);
      if (hit !== chosen) { chosen = hit; draw(); }
      if (!hit || !canMove(planNow())) return marked();
      const foot = engine.footAt(hit, t);
      drag = { kind: 'move', id, off: [foot.x - x, foot.y - y], moved: false, start: [x, y] };
    }
    screen.setPointerCapture(e.pointerId);
    return undefined;
  });
  screen.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const [x, y] = at(e);
    if (drag.kind === 'front') { edit((s) => { const f = s.front.find((p) => p.id === drag.piece); if (f) f.far = two(toGround(s.view, 0.5, y + drag.off, aspect).far); }, drag.id); return; }
    if (drag.kind === 'horizon') {
      const [ends, { film }] = [clamp(drag.horizon + y - drag.from, 0, 0.95), drag];
      edit((s) => { if (film) s.camera.tip = two(film.tip + tipFor(film.view, film.eyes, ends)); else s.view.horizon = ends; }, drag.id);
      return;
    }
    if (drag.kind === 'size') {
      const tall = clamp((drag.tall * (drag.foot - (y + drag.off))) / Math.max(0.01, drag.foot - drag.top), 0.02, 40);
      editThing((x2) => { x2.tall = tall; for (const k of x2.keys) delete k.tall; }, drag.id);
      return;
    }
    if (!drag.moved && Math.hypot(x - drag.start[0], y - drag.start[1]) < 0.004) return;
    drag.moved = true;
    const to = engine.groundAt(x + drag.off[0], y + drag.off[1], t);
    editThing((x2, s) => put(x2, { side: clamp(to.side, -40, 40), far: clamp(to.far, 0.5, 60) }, s), drag.id);
  });
  for (const end of ['pointerup', 'pointercancel']) screen.addEventListener(end, () => { if (drag?.moved || (drag && drag.kind !== 'move')) fresh(); drag = null; grip = null; });
  const nameOf = (id) => c().things.find((x) => x.id === id)?.name ?? 'somebody';
  const takeAway = (x) => { x.keys = letGo(x).keys; delete x.by; }; // out of their hand and onto the ground
  // Somebody with one spot is just moved. Somebody on a way is at this spot at this time, so a new spot is added when there is none yet.
  function put(x, where, s) {
    if (x.by) takeAway(x);
    if (x.keys.length === 1) { Object.assign(x.keys[0], where); return; }
    const near = x.keys.find((k) => Math.abs(k.t - t) < 0.05);
    if (near) { Object.assign(near, where); return; }
    const now = thingAt(x, t);
    x.keys = [...x.keys, { t: two(Math.min(t, s.seconds)), above: now.above, ...where }].sort((a, b) => a.t - b.t);
  }
  screen.addEventListener('keydown', (e) => {
    if (e.target !== screen) return;
    const by = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
    if (e.key === ' ') setPlaying(!playing);
    else if (e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey)) step(!e.shiftKey);
    else if (by && thing() && canMove(planNow())) {
      // To the right and further away as somebody sees it then, wherever the camera looks.
      const [now, yaw, [right, away]] = [thingAt(thing(), t), eyesOf(planNow(), t).yaw * RAD, by.map((v) => v * (e.shiftKey ? 5 : 1))];
      editThing((x, s) => put(x, { side: now.side + right * Math.cos(yaw) + away * Math.sin(yaw), far: Math.max(0.5, now.far + away * Math.cos(yaw) - right * Math.sin(yaw)) }, s), 'keys');
      fresh();
    }
    else if (['Delete', 'Backspace'].includes(e.key) && thing()) takeOut();
    else return;
    e.preventDefault();
  });

  // ---------- Small parts ----------
  const button = (textContent, onclick, props = {}) => el('button', { type: 'button', textContent, onclick, ...props });
  // A slider with what it stands for beside it. as(v) says it in words.
  function slider(label, value, [min, max, step], use, { as = (v) => two(v), hold = label } = {}) {
    const said = el('strong', { textContent: as(value) });
    const input = el('input', { type: 'range', min, max, step, value, 'aria-label': label, oninput: (e) => { const v = Number(e.target.value); said.textContent = as(v); use(v, hold); } });
    input.addEventListener('change', () => { grip = null; });
    return el('label', { class: 'slide' }, [el('span', { class: 'between' }, [el('span', { textContent: label }), said]), input]);
  }
  const tick = (label, checked, use) => el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked, onchange: (e) => { use(e.target.checked); fresh(); } }), label]);
  const number = (label, value, use, { min, max, step = 0.1, unit = '' } = {}) => el('label', {}, [label, el('span', { class: 'with-unit' }, [el('input', { type: 'number', value: two(value), min, max, step, onchange: (e) => { const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v)) { use(clamp(v, min ?? -Infinity, max ?? Infinity)); fresh(); } } }), unit ? el('span', { textContent: unit }) : null])]);
  const choice = (label, options, value, use) => el('label', {}, [label, el('select', { onchange: (e) => { use(e.target.value); fresh(); } }, options.map(([id, text]) => el('option', { value: id, textContent: text, selected: String(id) === String(value) })))]);
  // The parts beside the picture. In a film that follows a plan only its next step is a bright button, see drawMakes. Whatever can be set in a scene waits quietly there.
  function beside(part, ...inside) {
    part.replaceChildren(...inside);
    if (project().direction) for (const b of part.querySelectorAll('button.primary')) b.classList.remove('primary');
  }
  // Parts that are folded away until somebody needs them. Only one is open at a time.
  function fold(id, title, short, inside) {
    const d = el('details', { class: 'fold', open: openPart === id }, [el('summary', {}, [el('span', { textContent: title }), el('small', { textContent: short })]), ...(openPart === id ? inside() : [])]);
    d.dataset.part = id;
    d.querySelector('summary').addEventListener('click', (e) => { e.preventDefault(); openPart = openPart === id ? null : id; drawParts(); drawAbout(); marked(); });
    return d;
  }
  const pace = (v) => (Math.abs(v - 1) < 0.01 ? 'As it was made' : `${two(v)} times`);
  const percent = (v) => `${Math.round(v * 100)} %`;
  const plain = (v) => (Math.abs(v) < 0.005 ? 'As it is' : `${v > 0 ? '+' : ''}${Math.round(v * 100)}`);

  // What the viewer does there, see composer-you.js.
  const wordsField = () => el('label', {}, ['Your words in this scene', el('textarea', { class: 'own-words', rows: 2, maxLength: 400, value: scene().narration ?? '', placeholder: 'Leave it empty for no words', oninput: (e) => write(momentsToSpeak(project()).find((m) => m.scene === scene()) ?? { scene: scene() }, e.target.value) })]);
  const you = youPart({ button, choice, slider, tick, edit, fresh: () => { fresh(); marked(); }, go: (at) => { setPlaying(false); go(at); }, scene, look: seeWith, plan: planNow, time: () => t, words: () => wordsField(), openYou: () => { openPart = 'camera'; } });

  // ---------- Who and what is in it ----------
  const chooseFrom = (title, label, type, use, more = {}) => hooks.shelf().open({ choice: { title, label, use: safely(use), ...more }, type });
  const addThing = () => chooseFrom('Who or what comes into the scene?', 'Put it in the scene', null, async ({ profile, asset }) => { chosen = await ask('things', { profile, asset }); draw(); });
  const chooseBackground = () => chooseFrom('Where does it happen?', 'Use this place', 'place', async ({ profile, asset }) => {
    const { view } = c();
    const known = project().scenes.some((s) => s !== scene() && s.composite.background.asset === asset);
    await ask('background', { profile, asset });
    openPart = 'place';
    draw();
    if (known) return;
    // Where the ground ends and where the light comes from is found by the app, and can be moved.
    await look();
    const found = engine?.horizon;
    grip = `${sceneId} place`;
    edit((s) => { if (found?.sure > 0.3 && JSON.stringify(view) === JSON.stringify(s.view)) s.view.horizon = found.at; Object.assign(s.light, lightIn(s.view)); }, 'place');
    fresh();
  }, { not: (a) => (a.kind === 'model' ? 'This is a 3D figure. It can stand in a place, but a place needs a picture or a film.' : null) });
  const lightIn = (v) => Object.fromEntries(Object.entries(engine.guess(v)).filter(([k, x]) => k in c().light && x !== null));
  function takeOut() {
    const id = chosen;
    chosen = null;
    edit((s) => { s.things = s.things.filter((x) => x.id !== id); });
    draw();
  }
  function drawPeople() {
    const s = c();
    const back = kit(s.background.asset);
    const pic = (a) => el('span', { class: 'see-through tiny' }, a?.thumb ? [el('img', { src: `/files/${project().id}/kit/${a.id}/${a.thumb}`, alt: '' })] : []);
    const place = el('button', { type: 'button', class: 'who', onclick: chooseBackground }, [back ? pic(back) : Object.assign(el('span', { class: 'tiny' }), { style: `background:${s.background.colour}` }), el('span', {}, [el('strong', { textContent: back ? back.from?.name ?? back.name : 'No background yet' }), el('small', { textContent: back ? 'Background. Click to choose another one' : 'Click to choose your picture or film' })])]);
    // Whoever is never seen in this scene, says so here, or somebody looks for them in vain.
    const aside = (x) => { const [first, ...others] = [0, 0.25, 0.5, 0.75, 1].map((k) => besideOf(x, k * s.seconds)); return first && others.every((v) => v === first) ? first : null; };
    const inShort = (x) => {
      if (kit(x.asset)?.newer) return 'There is a newer one';
      const side = aside(x);
      return `${two(x.tall)} m tall${side ? `, on your ${side}, outside of this picture` : x.keys.length > 1 ? `, goes to ${x.keys.length - 1 === 1 ? 'a second spot' : `${x.keys.length} spots`}` : ''}`;
    };
    beside(people,
      el('div', { class: 'between' }, [el('h3', { textContent: 'In this scene' }), button('Add a character or thing', addThing, { class: s.things.length ? '' : 'primary' })]),
      el('div', { class: 'who-list' }, [
        ...s.things.map((x) => el('button', { type: 'button', class: `who${x.id === chosen ? ' on' : ''}`, 'aria-pressed': String(x.id === chosen), onclick: () => { chosen = x.id === chosen ? null : x.id; setPlaying(false); draw(); } }, [pic(kit(x.asset)), el('span', {}, [el('strong', { textContent: x.name }), el('small', { textContent: inShort(x) })])])),
        place,
      ]),
    );
  }

  // ---------- Whoever is selected ----------
  function drawAbout() {
    const x = thing();
    about.hidden = !x;
    if (!x) return about.replaceChildren();
    const a = kit(x.asset) ?? {};
    const now = thingAt(x, t);
    const model = a.kind === 'model';
    const all = c().seconds;
    const spot = x.keys.findIndex((k) => Math.abs(k.t - t) < 0.03);
    const moves = isMoving(a);
    return beside(about,
      el('div', { class: 'between' }, [el('h3', { textContent: x.name }), el('span', { class: 'row tight' }, [button('Take it out', takeOut, { class: 'quiet danger' })])]),
      ...newerParts(a),
      ...besideParts(x),
      ...cutParts(a),
      ...[settling() ? null : you.buttonsWith(x.id)].filter(Boolean),
      ...(x.by ? [el('div', { class: 'row' }, [el('span', { class: 'hint', textContent: `${nameOf(x.by.who)} has had it in the hand since the scene before, and takes it along.` }), button('Put it on the ground', () => { editThing(takeAway); fresh(); draw(); }, { class: 'quiet' })])] : []),
      el('div', { class: 'row' }, [
        a.joined ? button('Change how they sit in it', safely(() => seatAnew(api, a, (one) => putThere(a, one)))) : null,
        a.two ? button(`Take ${a.two.who} out of it`, safely(() => putThere(a, { profile: { id: a.joined.in.profile }, asset: a.joined.in.asset })), { title: 'Then only the picture of the vehicle stands there, for example when somebody is in it already' }) : null,
        ...Object.entries(a.two ?? {}).map(([part, name]) => button(`Correct the edge of ${name}`, touchUp(a, part), { disabled: cutting === a.id, title: 'With a brush, in your library' })),
        button('Use another file of it', () => chooseFrom(`Another file for ${x.name}`, 'Use this one', a.from?.type ?? null, async ({ profile, asset }) => { await ask('swap', { thing: x.id, profile, asset }); draw(); })),
      ].filter(Boolean)),
      ...sixWays(x, a, now),
      // ---- Its way
      fold('way', 'Where it goes', x.keys.length > 1 ? `${x.keys.length} spots` : 'Stays at one spot', () => [
        x.keys.length === 1
          ? el('div', { class: 'row' }, [button('Send it somewhere', () => { sendOn(x, all); }, { class: 'primary' }), el('span', { class: 'hint', textContent: 'It gets a second spot. Drag it there.' })])
          : el('div', {}, [
            el('div', { class: 'spot-list' }, x.keys.map((k, i) => el('div', { class: `spot-row${i === spot ? ' on' : ''}` }, [
              button(String(i + 1), () => { setPlaying(false); go(k.t); }, { class: 'round', 'aria-label': `Go to spot ${i + 1}` }),
              number('At', k.t, (v) => { editThing((y) => { y.keys[i].t = v; y.keys.sort((p, q) => p.t - q.t); }); t = v; }, { min: 0, max: all, step: 0.1, unit: 's' }),
              i ? button('Remove', () => { editThing((y) => { y.keys.splice(i, 1); }); fresh(); }, { class: 'quiet' }) : el('span', { class: 'hint', textContent: 'Here it begins' }),
            ]))),
            el('div', { class: 'row' }, [button('Add another spot', () => sendOn(x, all))]),
            el('p', { class: 'hint', textContent: 'Or go to any time below the picture and drag it: it will be at that spot at that time.' }),
            choice('How it goes', [['smooth', 'Starts and stops gently'], ['steady', 'At one speed all the way']], x.way ?? 'smooth', (v) => editThing((y) => { y.way = v === 'smooth' ? undefined : v; })),
          ]),
        ...(a.wheels?.length ? [tick('Its wheels turn as far as it drives', !!x.rolls, (on) => editThing((y) => { y.rolls = on ? 1 : undefined; }))] : []),
        ...(model && x.keys.length > 1 ? [
          clipsIn(a).length ? choice('While it goes there', [['', 'It doesn\'t walk, it glides'], ...clipsIn(a)], x.acts?.walk ?? '', (v) => editThing((y) => { y.acts = { ...y.acts, walk: v || undefined }; if (!v) y.glides = true; else delete y.glides; })) : null,
          tick(a.figure?.can.roll ? 'It drives forwards, the way it looks' : 'It turns into the way it goes', !!x.acts?.turns, (on) => editThing((y) => { y.acts = { ...y.acts, turns: on || undefined }; })),
          a.figure?.can.roll ? tick('Its wheels turn as far as it drives', !!x.rolls, (on) => editThing((y) => { y.rolls = on ? 1 : undefined; })) : null,
        ].filter(Boolean) : []),
        ...(moves && x.keys.length > 1 ? [
          tick('Its steps match the way, so its feet don\'t slide', (x.play?.stride ?? 0) > 0, (on) => editThing((y) => { y.play = { ...y.play, stride: on ? two(Math.max(0.05, (STANDS[a.from?.type] || 0.8) * y.tall)) : undefined }; })),
          x.play?.stride > 0 ? slider('One round of its movement goes', x.play.stride, [0.05, Math.max(4, x.tall * 3), 0.01], (v, hold) => editThing((y) => { y.play.stride = v; }, hold), { as: (v) => `${two(v)} m` }) : null,
        ] : []),
        ...(x.keys.length > 1 && !moves && !model && !a.wheels?.length ? [tick('It glides, and that is how I want it', !!x.glides, (on) => editThing((y) => { y.glides = on || undefined; }))] : []),
        ...soundOf(x, a),
        el('div', { class: 'fields' }, [number('Appears at', x.from ?? 0, (v) => editThing((y) => { y.from = v > 0 ? v : undefined; }), { min: 0, max: all, unit: 's' }), number('Is gone after', x.to ?? all, (v) => editThing((y) => { y.to = v < all ? v : undefined; }), { min: 0, max: all, unit: 's' })]),
      ].filter(Boolean)),
      // ---- Its movement
      ...(moves || model ? [fold('moves', 'How it moves', movesInShort(x, a), () => (model ? modelParts(x, a) : [
        slider('Speed', x.play?.speed ?? 1, [0.1, 3, 0.05], (v, hold) => editThing((y) => { y.play = { ...y.play, speed: Math.abs(v - 1) < 0.01 ? undefined : v }; }, hold), { as: pace }),
        choice('It plays', Object.entries(LOOPS), x.play?.loop ?? a.loop ?? 'again', (v) => editThing((y) => { y.play = { ...y.play, loop: v }; })),
        slider('It starts after', x.play?.wait ?? 0, [0, all, 0.1], (v, hold) => editThing((y) => { y.play = { ...y.play, wait: v || undefined }; }, hold), { as: seconds }),
      ]))] : [fold('moves', 'How it moves', x.sway ? 'Sways a little' : 'One picture, so it stands still', () => [
        tick('It sways a little', !!x.sway, (on) => editThing((y) => { y.sway = on ? { much: 1.2, every: 4 } : undefined; })),
        isSomebody(a) ? tick('It doesn\'t react to you, and stays as it is when you walk around', !!x.ignores, (on) => editThing((y) => { y.ignores = on || undefined; if (on) delete y.sway; })) : null,
        ...(x.sway ? [slider('How much', x.sway.much, [0.2, 8, 0.1], (v, hold) => editThing((y) => { y.sway.much = v; }, hold), { as: (v) => `${two(v)}°` }), slider('How slowly', x.sway.every, [0.8, 10, 0.1], (v, hold) => editThing((y) => { y.sway.every = v; }, hold), { as: seconds })] : []),
        el('p', { class: 'hint', textContent: 'One single picture can\'t move its arms or legs. For that it needs several pictures (a sprite sheet or numbered pictures), a film with transparency, or a 3D file. Add one to it in your library, then press "Use another file of it".' }),
      ].filter(Boolean))]),
      ...(a.kind === 'picture' && a.from && a.from.type !== 'place' ? [fold('eyes', 'Its eyes', eyesInShort(x, a), () => eyeParts(x, a))] : []),
      ...(a.kind === 'picture' && (x.cap || a.from?.type === 'vehicle') ? [fold('cap', 'Its fuel cap', x.cap ? 'A small black one, laid over it' : 'None', () => you.capParts(x.id))] : []),
    );
  }
  // ---------- Size, place, perspective, light, shadow and depth of whoever is selected ----------
  const SIX = [['size', 'Size'], ['spot', 'Place'], ['turned', 'Perspective'], ['lit', 'Light'], ['shade', 'Shadow'], ['depth', 'Depth']];
  function sixWays(x, a, now) {
    const tabs = el('div', { class: 'six', role: 'group', 'aria-label': `${x.name}: size, place, perspective, light, shadow, depth` }, SIX.map(([id, name]) => button(name, () => { side = id; drawAbout(); }, { class: side === id ? 'on' : '', 'aria-pressed': String(side === id) })));
    return [tabs, el('div', { class: 'six-inside' }, sixOf(x, a, now)[side]().filter(Boolean))];
  }
  function sixOf(x, a, now) {
    const model = a.kind === 'model';
    const { light } = c();
    const degrees = (v) => `${two(Math.abs(v))}°`;
    // usual: what it is without a word about it, so the scene keeps only what somebody has chosen.
    const set = (key, usual) => (v, hold) => editThing((y) => { y[key] = Math.abs(v - usual) < 1e-6 ? undefined : v; }, hold);
    const inside = (part, key, usual) => (v, hold) => editThing((y) => { y[part] = { ...y[part], [key]: Math.abs(v - usual) < 1e-6 ? undefined : v }; }, hold);
    const lookOf = (key, usual) => x.look?.[key] ?? usual;
    const elsewhere = (words, label, part) => el('div', { class: 'row' }, [button(label, () => { openPart = part; drawParts(); drawAbout(); marked(); parts.querySelector(`[data-part=${part}]`)?.scrollIntoView({ block: 'nearest' }); }, { class: 'quiet' }), el('span', { class: 'hint', textContent: words })]);
    const here = canMove(planNow());
    const moved = here ? null : el('div', { class: 'row' }, [el('span', { class: 'hint', textContent: 'You move it where the scene begins.' }), button('Go to the beginning', () => { setPlaying(false); go(0); }, { class: 'quiet' })]);
    const wide = Math.max(3, Math.ceil(now.far * 0.7), Math.ceil(Math.abs(now.side)));
    return {
      size: () => [
        slider('How tall it is', x.tall, [0.05, x.tall > 3 ? 12 : 3.5, 0.01], (v, hold) => editThing((y) => { y.tall = v; for (const k of y.keys) delete k.tall; }, hold), { as: (v) => `${two(v)} m, ${feet(v)}${a.from?.type === 'vehicle' && !model ? `, and ${two(widthOf(a, v))} m long` : ''}` }),
        el('p', { class: 'hint', textContent: 'Or drag the round dot at the top of its frame in the picture. Its size stays the same wherever it stands: further away it looks smaller by itself.' }),
      ],
      spot: () => (moved ? [moved] : [
        slider('To the left or right', now.side, [-wide, wide, 0.01], (v, hold) => editThing((y, s) => put(y, { side: v, far: now.far }, s), hold), { as: (v) => (Math.abs(v) < 0.02 ? 'Straight ahead' : `${two(Math.abs(v))} m ${v > 0 ? 'right' : 'left'}`) }),
        slider('How far away', now.far, [0.6, Math.max(20, Math.ceil(now.far * 1.3)), 0.05], (v, hold) => editThing((y, s) => put(y, { side: thingAt(y, t).side, far: v }, s), hold), { as: (v) => `${two(v)} m, ${feet(v)}` }),
        slider('Above the ground', now.above, [-0.6, 3, 0.01], (v, hold) => editThing((y) => { const k = y.keys.find((q) => Math.abs(q.t - t) < 0.05); for (const q of k ? [k] : y.keys) q.above = Math.abs(v) < 0.005 ? undefined : v; }, hold), { as: (v) => (Math.abs(v) < 0.005 ? 'Stands on it' : `${Math.round(v * 100)} cm`) }),
        el('p', { class: 'hint', textContent: 'Or drag it in the picture. Further up is further away.' }),
      ]),
      turned: () => [
        model ? slider('Which way it looks', lookOf('facing', 0), [-180, 180, 1], inside('look', 'facing', 0), { as: (v) => (Math.abs(v) < 3 ? 'Towards you' : Math.abs(v) > 177 ? 'Away from you' : `${Math.abs(Math.round(v))}° to the ${v > 0 ? 'right' : 'left'}`) }) : null,
        ...(model ? [] : [
          slider('It stands on a slope', x.slope ?? 0, [-25, 25, 0.5], set('slope', 0), { as: (v) => (!v ? 'On level ground' : `${degrees(v)} up to the ${v > 0 ? 'right' : 'left'}`) }),
          slider('Turned in depth', x.yaw ?? 0, [-60, 60, 1], set('yaw', 0), { as: (v) => (!v ? 'Straight to you' : `Its ${v > 0 ? 'right' : 'left'} side ${degrees(v)} further away`) }),
          slider('It leans back or forward', x.tip ?? 0, [-30, 30, 0.5], set('tip', 0), { as: (v) => (!v ? 'Upright' : `${degrees(v)} ${v > 0 ? 'back' : 'towards you'}`) }),
          slider('It leans to the side', x.lean ?? 0, [-45, 45, 0.5], set('lean', 0), { as: (v) => (!v ? 'Not at all' : `${degrees(v)} to the ${v > 0 ? 'right' : 'left'}`) }),
          a.layers ? tick('Whoever sits in it keeps the shape of their face, also when you stand beside it', !x.flat, (on) => editThing((y) => { y.flat = on ? undefined : true; })) : null,
          el('div', { class: 'row' }, [button(x.turn ? 'Turn it back' : 'Turn it around', () => { editThing(turnAround(a)); fresh(); })]),
        ]),
        elsewhere('How high your eyes are, how wide you see, and where the ground ends.', 'The whole picture', 'place'),
      ],
      lit: () => [
        tick('Show it exactly as in my file, without the light of the place', !!x.look?.asIs, (on) => editThing((y) => { y.look = { ...y.look, asIs: on || undefined }; })),
        ...(x.look?.asIs ? [] : [
          slider('Brighter or darker', lookOf('bright', 0), [-1, 1, 0.01], inside('look', 'bright', 0), { as: plain }),
          slider('Warmer or colder', lookOf('warm', 0), [-1, 1, 0.01], inside('look', 'warm', 0), { as: plain }),
          slider('How much the place colours it', lookOf('much', light.much), [0, 1, 0.01], inside('look', 'much', light.much), { as: percent }),
          slider('Sun on its sunny side', lookOf('shape', 0.15), [0, 1, 0.01], inside('look', 'shape', 0.15), { as: percent }),
          slider('Glow of the sky around its edges', lookOf('wrap', 0.3), [0, 1, 0.01], inside('look', 'wrap', 0.3), { as: percent }),
        ]),
        elsewhere('Where it stands, for everybody in the scene.', 'The sun', 'light'),
      ],
      shade: () => [
        tick('It has a shadow', x.shadow !== false, (on) => editThing((y) => { y.shadow = on ? undefined : false; })),
        ...(x.shadow === false ? [] : [
          slider('How dark', x.shade?.much ?? 1, [0, 2, 0.01], inside('shade', 'much', 1), { as: (v) => percent(clamp(v * light.shadow)) }),
          model ? null : slider('How long', x.shade?.long ?? 1, [0, 3, 0.01], inside('shade', 'long', 1), { as: (v) => (Math.abs(v - 1) < 0.005 ? 'As the sun stands' : `${two(v)} times as long`) }),
          model ? null : slider('How soft', x.shade?.soft ?? light.blur, [0, 1, 0.01], inside('shade', 'soft', light.blur), { as: percent }),
        ]),
        elsewhere('It says where all shadows fall.', 'The sun', 'light'),
      ],
      depth: () => [
        x.look?.asIs ? null : slider('Haze between you and it', lookOf('haze', light.haze), [0, 1, 0.01], inside('look', 'haze', light.haze), { as: percent }),
        x.look?.asIs ? null : slider('How sharp it is', lookOf('soft', 0), [0, 4, 0.05], inside('look', 'soft', 0), { as: (v) => (v < 0.05 ? 'As in the file' : `Softer by ${two(v)}`) }),
        slider('Grass or stones in front of its feet', x.sink ?? 0, [0, Math.max(0.1, Math.min(0.6, x.tall * 0.4)), 0.005], set('sink', 0), { as: (v) => (v < 0.005 ? 'None' : `${Math.round(v * 100)} cm`) }),
        slider('Mirrored in wet ground or water', x.mirror ?? 0, [0, 1, 0.01], set('mirror', 0), { as: (v) => (v < 0.01 ? 'No' : percent(v)) }),
        kit(c().background.asset) && !kit(c().background.asset).made ? elsewhere('A fence or a hill can hide what goes behind it.', 'What stands in front', 'front') : null,
      ],
    };
  }

  // Mirrored, its other wheel is the rear one. A cap that somebody has put somewhere themselves stays there.
  const turnAround = (a) => (y) => { const usual = JSON.stringify(y.cap) === JSON.stringify(guessCap(a, y.turn)); y.turn = !y.turn; if (usual) y.cap = guessCap(a, y.turn); };
  // Somebody in the seat of a vehicle: the two files behind the picture were put together anew, and that one stands in all scenes from now on.
  async function putThere(a, { profile, asset }) {
    if (asset === a.id) await ask('fresh', { asset }); else await ask('seat', { from: a.id, profile: profile.id, asset });
    draw();
  }
  // Both are put together once more, exactly where they are. first: what happens before that.
  const joinedAnew = (a, first = async () => {}) => safely(async () => {
    await first();
    cutting = a.id;
    drawAbout();
    try { await putThere(a, await joinAnew(api, a)); } finally { cutting = null; draw(); }
  });
  const touchUp = (a, part) => joinedAnew(a, async () => { const { profile, asset } = a.joined[part]; await paintOver(api, profile, asset, (await api('/api/library')).find((p) => p.id === profile)); });
  // It was changed in the library since it came into this video. A video never changes by that alone, so that nothing in it looks different all of a sudden.
  function newerParts(a) {
    if (!a.newer || cutting === a.id) return [];
    const take = a.joined && a.touched ? joinedAnew(a) : safely(async () => { await ask('fresh', { asset: a.id }); draw(); });
    return [el('div', { class: 'banner' }, [
      el('p', { textContent: `${whatIsNewer(a)} This video still has the older one.` }),
      el('div', { class: 'row' }, [button('Take the newest version', take, { class: 'primary' })]),
    ])];
  }
  // The engine of what drives, or the sound of its own film.
  function soundOf(x, a) {
    if (a.speaks) return [tick('The sound of its film is heard', x.sound !== false, (on) => editThing((y) => { y.sound = on ? undefined : false; }))];
    const drives = engineOf({ ...x, sound: undefined }, a, c().seconds);
    if (!drives && a.from?.type !== 'vehicle') return [];
    return [tick('Its engine is heard', drives ? x.sound !== false : x.sound === true, (on) => editThing((y) => { y.sound = drives ? (on ? undefined : false) : on || undefined; }))];
  }
  // The background of a picture that came into this video with it. It is taken away in the library, so it is gone everywhere.
  const withoutBackground = (a, brush) => safely(async () => {
    cutting = a.id;
    drawAbout();
    try {
      if (brush) await paintOver(api, a.from.id, a.id, (await api('/api/library')).find((p) => p.id === a.from.id)); else await cutItOut(api, a.from.id, a.id);
      await ask('fresh', { asset: a.id });
    } finally { cutting = null; draw(); }
  });
  function besideParts(x) {
    const side = besideOf(x);
    if (!side) return [];
    const later = project().direction?.fuel === x.asset && project().scenes[0].id === sceneId ? ' You turn your head to it in a later scene.' : '';
    return [el('p', { class: 'hint', textContent: `It stands on your ${side}, outside of this picture.${later}` }), el('div', { class: 'row' }, [button('Move it into the picture', () => bringIntoView(x))])];
  }
  function cutParts(a) {
    if (cutting === a.id) return [el('p', { class: 'banner' }, [el('progress'), a.joined ? ' Putting both together' : ' Cutting it out'])];
    if (!a.from || a.kind === 'model' || !(hasBackground(a) || a.cut)) return [];
    // What is as light inside of it as its background was can be a label or the white of an eye, so it stays, and nobody but the person can tell.
    const light = a.cut?.way === 'plain' && a.cut.holes?.length;
    if (!hasBackground(a)) return a.kind !== 'picture' ? [] : [
      el('div', { class: 'row' }, [button('Correct its edge with a brush', withoutBackground(a, true))]),
      ...(light ? [el('p', { class: 'hint', textContent: 'Some light places inside of it stayed, because they can belong to it. Is one of them a gap? Paint over it with “This is background”.' })] : []),
    ];
    return [el('div', { class: 'banner' }, [
      el('p', { textContent: 'It still has its background, so its whole rectangle stands in the scene.' }),
      el('div', { class: 'row' }, [button('Cut it out', withoutBackground(a), { class: 'primary' }), a.kind === 'picture' ? button('With a brush', withoutBackground(a, true)) : null].filter(Boolean)),
    ])];
  }

  // ---------- The eyes of a flat picture ----------
  // Where they look at the moment that is shown. Before the first time somebody has chosen, they are as in the picture.
  const looksNow = (x) => (x.eyes?.keys ?? []).findLastIndex((k) => k.t <= t + 0.02);
  const changeLook = (fn, hold) => editThing((y) => {
    y.eyes = { ...y.eyes, keys: y.eyes?.keys ?? [] };
    if (looksNow(y) < 0) y.eyes.keys.unshift({ t: 0 });
    fn(y.eyes.keys[looksNow(y)]);
  }, hold);
  const lidsInWords = (v = 0) => (v < 0.04 ? 'Open' : v > 0.96 ? 'Closed' : v > 0.35 && v < 0.65 ? 'Half closed' : `${Math.round(v * 100)} % closed`);
  function lookInWords({ x, y, lid } = {}) {
    if (lid > 0.96) return 'Closed';
    const way = [Math.abs(y ?? 0) > 0.25 ? (y < 0 ? 'up' : 'down') : null, Math.abs(x ?? 0) > 0.25 ? (x < 0 ? 'to the left' : 'to the right') : null].filter(Boolean).join(' and ');
    return `${x === undefined && y === undefined ? 'As in the picture' : way ? `Looks ${way}` : 'Looks straight ahead'}${lid > 0.04 ? `, ${lidsInWords(lid).toLowerCase()}` : ''}`;
  }
  const eyesInShort = (x, a) => (!a.eyes?.length ? 'They stay as in the picture' : x.eyes?.keys?.length > 1 ? `${x.eyes.keys.length} looks, one after another` : x.eyes?.keys?.length ? lookInWords(x.eyes.keys[0]) : x.eyes?.blinks ? 'As in the picture, and it blinks' : 'As in the picture');
  const findItsEyes = (x, a, { opens = true } = {}) => safely(async () => {
    if (!((a.joined ? await markEyesAboard(api, a) : null) ?? await markEyes(api, a.from.id, a.id, x.name))) return;
    await ask('fresh', { asset: a.id });
    if (opens) openPart = 'eyes';
    if (kit(a.id)?.eyes?.length && !thing()?.eyes && !thing()?.ignores) editThing((y) => { y.eyes = { blinks: true }; });
    draw();
  });
  // An eye whose pupil can be dragged to where it should look.
  function eyePad(x, a) {
    const k = x.eyes?.keys?.[looksNow(x)] ?? {};
    const [w, h] = [a.width, a.height];
    const own = lookInPicture(eyesWithin(a.eyes, [0, 0, w, h], [w, h]), w / h);
    const flip = x.turn ? -1 : 1;
    const now = k.x === undefined && k.y === undefined ? { x: own.x * flip, y: own.y, own: true } : { x: k.x ?? 0, y: k.y ?? 0 };
    const pupil = el('i', { class: now.own ? 'own' : '' });
    const pad = el('div', { class: 'eye-pad', tabIndex: 0, role: 'slider', 'aria-label': 'Where it looks. Drag the pupil, or use the arrow keys', 'aria-valuetext': lookInWords(k) }, [pupil]);
    const put = () => { pupil.style.left = `${50 + now.x * 34}%`; pupil.style.top = `${50 + now.y * 30}%`; };
    const to = (px, py) => { const far = Math.max(1, Math.hypot(px, py)); Object.assign(now, { x: two(px / far), y: two(py / far) }); pupil.className = ''; put(); changeLook((q) => { q.x = now.x; q.y = now.y; }, 'look'); };
    let held = false;
    const at = (e) => { const r = pad.getBoundingClientRect(); to(((e.clientX - r.left) / r.width - 0.5) / 0.34, ((e.clientY - r.top) / r.height - 0.5) / 0.3); };
    pad.addEventListener('pointerdown', (e) => { held = true; pad.setPointerCapture(e.pointerId); e.preventDefault(); pad.focus(); setPlaying(false); at(e); });
    pad.addEventListener('pointermove', (e) => { if (held) at(e); });
    for (const end of ['pointerup', 'pointercancel']) pad.addEventListener(end, () => { if (held) { held = false; grip = null; fresh(); } });
    pad.addEventListener('keydown', (e) => { const by = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key]; if (by) { e.preventDefault(); to(now.x + by[0], now.y + by[1]); } });
    put();
    return pad;
  }
  function eyeParts(x, a) {
    if (!a.eyes?.length) return [el('p', { class: 'hint', textContent: 'Click once on each pupil of your picture. Then it can look around, close its eyes and blink. The picture itself stays as it is.' }), el('div', { class: 'row' }, [button('Make its eyes move', findItsEyes(x, a), { class: 'primary' })])];
    const all = c().seconds;
    const keys = x.eyes?.keys ?? [];
    const i = looksNow(x);
    const k = keys[i];
    const rows = keys[0]?.t > 0 || !keys.length ? [{ t: 0, first: true }, ...keys] : keys;
    const on = keys[0]?.t > 0 || !keys.length ? i + 1 : i;
    const later = () => {
      const from = t > 0.1 && !keys.some((q) => Math.abs(q.t - t) < 0.1) ? two(t) : two(Math.min(all - 0.2, (keys.at(-1)?.t ?? 0) + 1.5));
      editThing((y) => { y.eyes = { ...y.eyes, keys: [...(y.eyes?.keys ?? []), { ...(k ?? {}), t: from }].sort((p, q) => p.t - q.t) }; });
      setPlaying(false);
      go(from);
      fresh();
    };
    const before = keys[i - 1];
    const back = k && k.t > 0 && k.t + 1 < all && !(keys[i + 1]?.t < k.t + 1.2);
    return [
      rows.length > 1 ? el('div', { class: 'spot-list' }, rows.map((q, n) => el('div', { class: `spot-row four${n === on ? ' on' : ''}` }, [
        button(String(n + 1), () => { setPlaying(false); go(q.t); }, { class: 'round', 'aria-label': `Go to where it looks at ${seconds(q.t)}` }),
        q.t > 0 ? number('From', q.t, (v) => { editThing((y) => { const one = y.eyes.keys.find((z) => z.t === q.t); if (one) one.t = v; y.eyes.keys.sort((p, z) => p.t - z.t); }); t = v; }, { min: 0.1, max: all, step: 0.1, unit: 's' }) : el('span', { class: 'hint', textContent: 'At the beginning' }),
        el('span', { class: 'grow', textContent: lookInWords(q.first ? {} : q) }),
        q.t > 0 ? button('Remove', () => { editThing((y) => { y.eyes.keys = y.eyes.keys.filter((z) => z.t !== q.t); }); fresh(); }, { class: 'quiet' }) : null,
      ].filter(Boolean)))) : null,
      el('div', { class: 'eye-row' }, [
        eyePad(x, a),
        el('div', { class: 'row' }, [
          button('As in the picture', () => { changeLook((q) => { delete q.x; delete q.y; }); fresh(); }),
          button('Straight ahead', () => { changeLook((q) => { q.x = 0; q.y = 0; }); fresh(); }),
          button('To the left', () => { changeLook((q) => { q.x = -1; q.y = 0; }); fresh(); }),
          button('To the right', () => { changeLook((q) => { q.x = 1; q.y = 0; }); fresh(); }),
        ]),
      ]),
      slider('Its eyelids', k?.lid ?? 0, [0, 1, 0.01], (v, hold) => changeLook((q) => { q.lid = v || undefined; }, hold), { as: lidsInWords }),
      el('div', { class: 'row' }, [
        button('From here on it looks elsewhere', later),
        back ? button('And back after a second', () => { editThing((y) => { y.eyes.keys = [...y.eyes.keys, { ...(before ?? {}), t: two(k.t + 1) }].sort((p, q) => p.t - q.t); }); fresh(); }) : null,
      ].filter(Boolean)),
      keys.length ? el('p', { class: 'hint', textContent: `What you change here counts from ${k?.t > 0 ? seconds(k.t) : 'the beginning'} on. Play the scene to see it.` }) : null,
      tick('It blinks by itself', !!x.eyes?.blinks, (yes) => editThing((y) => { y.eyes = { ...y.eyes, blinks: yes || undefined }; })),
      el('div', { class: 'row' }, [button('Mark its eyes again', findItsEyes(x, a), { class: 'quiet' })]),
    ].filter(Boolean);
  }
  function sendOn(x, all) {
    const last = x.keys.at(-1);
    const at = two(Math.min(all, Math.max(last.t + 1.5, x.keys.length === 1 ? Math.min(3, all) : last.t + 2)));
    // Not further than it can still be seen as a whole, and to the side where there is more room.
    const plan = planNow();
    const eyes = eyesOf(plan, at);
    const seen = toPictureFrom(plan.view, eyes, { side: last.side, far: last.far }, aspect);
    let to = null;
    if (goesAlong(plan) && seen.away > 0.8) to = toGroundFrom(plan.view, eyes, clamp(seen.x + (seen.x > 0.58 ? -0.25 : 0.25), 0.15, 0.85), seen.y, aspect);
    else {
      const edge = Math.max(0.1, (0.5 * aspect * last.far) / focal(plan.view) - widthOf(kit(x.asset), x.tall) * 0.55);
      to = { side: clamp(last.side + (last.side > 0.15 * edge ? -1 : 1) * Math.min(1.5, last.far * 0.25), -edge, edge), far: last.far };
    }
    editThing((y) => { if (last.t >= all - 0.2) { const k = y.keys.at(-1); k.t = two((y.keys.at(-2)?.t ?? 0) + (all - (y.keys.at(-2)?.t ?? 0)) / 2); } y.keys.push({ ...y.keys.at(-1), t: at, side: two(to.side), far: two(to.far) }); });
    setPlaying(false);
    go(at);
    fresh();
  }
  const movesInShort = (x, a) => (a.kind === 'model' ? (x.acts?.then?.length ? `${x.acts.then.length + 1} things, one after another` : clipLabel(a, x.acts?.clip)) : x.play?.stride > 0 ? 'With its steps' : `${LOOPS[x.play?.loop ?? a.loop ?? 'again']}`);
  // The movements of somebody out of a 3D file, with the names that one can read.
  const clipsIn = (a) => [...(a.figure?.clips ?? []).map((k) => [k.name, `${k.label ?? k.name} (${seconds(k.seconds)})`]), ...(a.figure?.moves ?? []).map((m) => [m, `${m} (made by the app)`])];
  const clipLabel = (a, name) => { const own = a.figure?.clips.find((k) => k.name === name) ?? (name ? null : a.figure?.clips[0]); return own ? own.label ?? own.name : name ?? (a.figure?.can.move ? 'Stands' : 'Moves only as a whole'); };
  // What somebody does at the moment that is shown. It can do several things, one after another.
  const nowIn = (x) => (x.acts?.then ?? []).findLastIndex((k) => k.t <= t + 0.02);
  const doing = (x) => { x.acts = { ...x.acts }; const i = nowIn(x); return i < 0 ? x.acts : x.acts.then[i]; };
  function modelParts(x, a) {
    const { can = {}, feelings = [] } = a.figure ?? {};
    const all = c().seconds;
    const later = x.acts?.then ?? [];
    const at = nowIn(x);
    const d = at < 0 ? x.acts ?? {} : later[at];
    const set = (fn) => (v, hold) => editThing((y) => fn(doing(y), v), hold);
    const names = clipsIn(a);
    const degrees = (words) => (v) => (Math.abs(v) < 1 ? 'Straight ahead' : `${Math.abs(Math.round(v))}° ${v > 0 ? words[1] : words[0]}`);
    const inShort = (k) => [clipLabel(a, k.clip), k.watch ? 'looks at you' : null, ...Object.entries(k.feeling ?? {}).filter(([, v]) => v > 0.05).map(([f]) => f)].filter(Boolean).join(', ');
    // From this moment on it does something else. Everything stays as it was until one thing is changed.
    const change = () => {
      const from = t > 0.1 && !later.some((k) => Math.abs(k.t - t) < 0.1) ? two(t) : two(Math.min(all - 0.2, (later.at(-1)?.t ?? 0) + 2));
      editThing((y) => { const { t: _, walk, turns, alive, then, ...now } = structuredClone(y.acts ?? {}); y.acts = { ...y.acts, then: [...(then ?? []), { ...(at < 0 ? now : structuredClone(later[at])), t: from }].sort((p, q) => p.t - q.t) }; });
      setPlaying(false);
      go(from);
      fresh();
    };
    if (!names.length && !can.look && !feelings.length) return [el('p', { class: 'hint', textContent: 'There is no skeleton in this file, so it moves only as a whole.' })];
    return [
      later.length ? el('div', { class: 'spot-list' }, [{ ...x.acts, t: 0 }, ...later].map((k, i) => el('div', { class: `spot-row four${i === at + 1 ? ' on' : ''}` }, [
        button(String(i + 1), () => { setPlaying(false); go(k.t); }, { class: 'round', 'aria-label': `Go to what it does at ${seconds(k.t)}` }),
        i ? number('From', k.t, (v) => { editThing((y) => { y.acts.then[i - 1].t = v; y.acts.then.sort((p, q) => p.t - q.t); }); t = v; }, { min: 0.1, max: all, step: 0.1, unit: 's' }) : el('span', { class: 'hint', textContent: 'At the beginning' }),
        el('span', { class: 'grow', textContent: inShort(k) }),
        i ? button('Remove', () => { editThing((y) => { y.acts.then.splice(i - 1, 1); if (!y.acts.then.length) delete y.acts.then; }); fresh(); }, { class: 'quiet' }) : null,
      ].filter(Boolean)))) : null,
      el('div', { class: 'row' }, [button(later.length ? 'And then something else' : 'From here on it does something else', change), later.length ? el('span', { class: 'hint', textContent: `What you change now counts from ${at < 0 ? 'the beginning' : seconds(later[at].t)} on.` }) : null].filter(Boolean)),
      names.length ? choice('Movement', names, d.clip ?? names[0][0], (v) => editThing((y) => { doing(y).clip = v; })) : null,
      names.length ? slider('Speed', d.speed ?? 1, [0.1, 3, 0.05], set((y, v) => { y.speed = v; }), { as: pace }) : null,
      names.length ? choice('It plays', [['again', LOOPS.again], ['once', LOOPS.once]], d.loop ?? 'again', (v) => editThing((y) => { doing(y).loop = v; })) : null,
      can.look ? tick('It looks at you', !!d.watch, (on) => editThing((y) => { doing(y).watch = on || undefined; })) : null,
      can.look && !d.watch ? slider('Its head, to the side', d.look?.yaw ?? 0, [-70, 70, 1], set((y, v) => { y.look = { pitch: 0, much: 1, ...y.look, yaw: v }; }), { as: degrees(['to its right', 'to its left']) }) : null,
      can.look && !d.watch ? slider('Its head, up and down', d.look?.pitch ?? 0, [-40, 40, 1], set((y, v) => { y.look = { yaw: 0, much: 1, ...y.look, pitch: v }; }), { as: degrees(['down', 'up']) }) : null,
      can.eyes ? slider('Only its eyes, to the side', d.eyes?.yaw ?? 0, [-30, 30, 1], set((y, v) => { y.eyes = { pitch: 0, ...y.eyes, yaw: v }; }), { as: degrees(['to its right', 'to its left']) }) : null,
      can.eyes ? slider('Only its eyes, up and down', d.eyes?.pitch ?? 0, [-20, 20, 1], set((y, v) => { y.eyes = { yaw: 0, ...y.eyes, pitch: v }; }), { as: degrees(['down', 'up']) }) : null,
      ...feelings.map((f) => slider(`Face: ${f}`, d.feeling?.[f] ?? 0, [0, 1, 0.01], set((y, v) => { y.feeling = { ...y.feeling, [f]: v }; }), { as: percent })),
      can.mouth ? slider('Its mouth is open', d.mouth ?? 0, [0, 1, 0.01], set((y, v) => { y.mouth = v || undefined; }), { as: percent }) : null,
      can.blink ? slider('Its eyelids are closed', d.blink ?? 0, [0, 1, 0.01], set((y, v) => { y.blink = v || undefined; }), { as: percent }) : null,
      can.grip ? slider('Its hands are closed', d.grip ?? 0, [0, 1, 0.01], set((y, v) => { y.grip = v || undefined; }), { as: percent }) : null,
      can.blink ? tick('It blinks and moves a little by itself', x.acts?.alive !== false, (on) => editThing((y) => { y.acts = { ...y.acts, alive: on ? undefined : false }; })) : null,
    ].filter(Boolean);
  }

  // ---------- What of the place stands in front ----------
  const farHere = (f) => { const back = kit(c().background.asset); return farOf(f, c(), [back?.width || WIDTH, back?.height || HEIGHT], aspect); };
  // One rough line over a fence or a tree, and the app finds its edge. The scene only changes when somebody is done with it.
  const paintFront = (piece = null) => safely(async () => {
    await hooks.flush();
    const s = scene();
    const address = `${hooks.base()}/composite/front?scene=${s.id}`;
    const urlOf = (f) => f && (f.url ?? `/files/${project().id}/media/${f.file}`);
    let now = piece;
    const before = [];
    const told = () => ({ now: urlOf(now), steps: before.length });
    await brushWindow({
      title: 'What stands in front?', says: 'Paint one rough line over a fence, a tree or a wall that should hide whoever goes behind it. The app finds the exact edge by itself.',
      before: planOf(project(), s.composite).background.url, now: urlOf(now), words: { keep: 'This stands in front', away: 'This is behind' },
      send: async (what, picture) => { const next = await api(`${address}&marks=${what}${now ? `&old=${now.file}` : ''}`, { method: 'POST', raw: picture, type: 'image/png' }); before.push(now); now = next; return told(); },
      back: async () => { now = before.pop() ?? piece; return told(); },
    });
    if (!now || now === piece || scene() !== s) return;
    const { file, box, foot } = now;
    edit((d) => {
      const old = piece && d.front.find((f) => f.id === piece.id);
      if (old) Object.assign(old, { file, box, foot });
      else { let n = 1; while (d.front.some((f) => f.id === `f${n}`)) n += 1; d.front.push({ id: `f${n}`, file, box, foot, name: n > 1 ? `In front ${n}` : 'In front' }); }
    });
    fresh();
  });
  function frontParts() {
    const s = c();
    const change = (f, fn, hold) => edit((d) => { const one = d.front.find((x) => x.id === f.id); if (one) fn(one, d); }, hold);
    return [
      el('p', { class: 'hint', textContent: 'A fence, a tree or a wall in this picture can hide whoever goes behind it.' }),
      ...s.front.map((f) => el('div', { class: 'front-piece' }, [
        el('div', { class: 'row' }, [
          el('span', { class: 'tiny see-through' }, [el('img', { src: `/files/${project().id}/media/${f.file}`, alt: '' })]),
          el('input', { value: f.name, maxLength: 60, 'aria-label': 'What it is', onchange: (e) => { change(f, (x) => { x.name = e.target.value; }); fresh(); } }),
          button('Correct it', paintFront(f)),
          button('Take it out', () => { edit((d) => { d.front = d.front.filter((x) => x.id !== f.id); }); fresh(); }, { class: 'quiet danger' }),
        ]),
        slider('How far away it stands', Math.min(40, farHere(f)), [0.5, 40, 0.05], (v, hold) => change(f, (x) => { x.far = v; }, hold), { as: (v) => `${two(v)} m, ${feet(v)}`, hold: `far of ${f.id}` }),
        f.far === undefined ? el('p', { class: 'hint', textContent: 'The app took the spot where it touches the ground. If that can\'t be seen, drag its line in the picture.' }) : button('Take the spot where it touches the ground', () => { change(f, (x) => { delete x.far; }); fresh(); }, { class: 'quiet' }),
      ])),
      el('div', { class: 'row' }, [button(s.front.length ? 'Something else stands in front too' : 'Paint over what stands in front', paintFront(), { class: s.front.length ? '' : 'primary' })]),
    ];
  }

  // ---------- The place, the light, the camera, the words ----------
  function drawParts() {
    const s = c();
    const back = kit(s.background.asset);
    const { light, view, camera } = s;
    const followed = goesAlong(planNow()) ? takeOf(back.way, s.background) : null;
    const setLight = (key) => (v, hold) => edit((d) => { d.light[key] = v; }, hold);
    const wayOf = (v) => (Math.abs(v) < 8 ? 'Straight behind it' : Math.abs(v) > 172 ? 'Behind you' : `${Math.abs(Math.round(v))}° ${v > 0 ? 'right' : 'left'}`);
    beside(parts,
      fold('place', 'Background', back ? back.from?.name ?? back.name : 'One colour', () => [
        el('div', { class: 'row' }, [button(back ? 'Choose another place' : 'Choose a place', chooseBackground, { class: back ? '' : 'primary' }), back ? button('No background, one colour', safely(async () => { await ask('background', { colour: '#7d8790' }); draw(); }), { class: 'quiet' }) : el('label', { class: 'inline' }, ['Colour', el('input', { type: 'color', value: s.background.colour, oninput: (e) => edit((d) => { d.background.colour = e.target.value; }, 'colour') })])]),
        ...(back ? [
          el('p', { class: 'hint', textContent: followed?.kind !== 'way' ? 'Drag the line in the picture to where the ground would end, far away. Then everybody gets the right size at every spot.' : followed.ground ? 'The app has found the ground of your film. Only when somebody seems to float or to sink in, drag the line in the picture.' : 'The app saw too little ground in your film, so it has guessed. Drag the line in the picture to where the ground would end, far away.' }),
          followed && camera.tip ? el('div', { class: 'row' }, [button('Take the ground that the app has found', () => { edit((d) => { delete d.camera.tip; }); fresh(); }, { class: 'quiet' })]) : null,
          slider('How high your eyes are', view.eye, [0.3, 6, 0.05], (v, hold) => edit((d) => { d.view.eye = v; }, hold), { as: (v) => `${two(v)} m, ${feet(v)}` }),
          followed ? null : slider('How wide you see', view.fov, [25, 90, 1], (v, hold) => edit((d) => { d.view.fov = v; }, hold), { as: (v) => (v < 40 ? `${v}°, like a long lens` : v > 65 ? `${v}°, like a phone held wide` : `${v}°, like your eyes`) }),
          slider('Go closer into the picture', s.background.zoom ?? 1, [1, 3, 0.01], (v, hold) => edit((d) => { d.background.zoom = v; }, hold), { as: pace }),
          slider('Move it to the side', s.background.x ?? 0.5, [0, 1, 0.01], (v, hold) => edit((d) => { d.background.x = v; }, hold), { as: percent }),
          slider('Move it up or down', s.background.y ?? 0.5, [0, 1, 0.01], (v, hold) => edit((d) => { d.background.y = v; }, hold), { as: percent }),
          back.made ? null : slider('Wind in the grass', s.background.wind ?? 0, [0, 1, 0.05], (v, hold) => edit((d) => { d.background.wind = v || undefined; }, hold), { as: (v) => (v ? `${percent(v)}, while it plays` : 'Everything stands still') }),
        ].filter(Boolean) : []),
        ...(back?.made ? [
          slider('It starts at', s.background.from ?? 0, [0, Math.max(0.1, back.seconds - 0.1), 0.05], (v, hold) => edit((d) => { d.background.from = v || undefined; }, hold), { as: seconds }),
          slider('Its speed', s.background.speed ?? 1, [0.1, 3, 0.05], (v, hold) => edit((d) => { d.background.speed = Math.abs(v - 1) < 0.01 ? undefined : v; }, hold), { as: pace }),
          choice('It plays', Object.entries(LOOPS), s.background.loop ?? back.loop ?? 'once', (v) => edit((d) => { d.background.loop = v; })),
        ] : []),
      ]),
      ...(back && !back.made ? [fold('front', 'What stands in front', s.front.length ? s.front.map((f) => f.name).join(', ') : 'Nothing', frontParts)] : []),
      fold('light', 'Light and shadow', wayOf(light.side), () => [
        el('div', { class: 'row' }, [button('Let the app find the light', () => { if (!engine) return; const from = levelNow(planNow(), eyesOf(planNow(), 0)); edit((d) => { Object.assign(d.light, lightIn(from)); }); fresh(); }, { class: 'primary' }), el('span', { class: 'hint', textContent: 'It looks at your background. You can change it below.' })]),
        slider('The sun stands', light.side, [-180, 180, 1], setLight('side'), { as: wayOf }),
        slider('How high it stands', light.high, [4, 88, 1], setLight('high'), { as: (v) => (v < 15 ? `${v}°, long shadows` : v > 60 ? `${v}°, short shadows` : `${v}°`) }),
        slider('How dark the shadows are', light.shadow, [0, 1, 0.01], setLight('shadow'), { as: percent }),
        slider('How soft they are', light.blur, [0, 1, 0.01], setLight('blur'), { as: percent }),
        slider('How much the place colours everybody', light.much, [0, 1, 0.01], setLight('much'), { as: percent }),
        slider('Everybody brighter or darker', light.bright, [-1, 1, 0.01], setLight('bright'), { as: plain }),
        slider('Everybody warmer or colder', light.warm, [-1, 1, 0.01], setLight('warm'), { as: plain }),
        slider('Haze over what is far away', light.haze, [0, 1, 0.01], setLight('haze'), { as: percent }),
      ]),
      fold('camera', 'You', camera.kind === 'you' ? you.inShort() : CAMERAS[camera.kind], () => [
        ...you.parts(),
        choice(camera.kind === 'you' ? 'Something else instead' : 'Or only your eyes', Object.entries(CAMERAS).filter(([k]) => (!['own', 'led'].includes(k) || camera.kind === k) && (k !== 'film' || (back?.made && isMoving(back)))), camera.kind, (v) => edit((d) => { seeWith(d, { kind: v, much: 1, ...(v === 'walk' && walkIn(d)) }); if (v === 'you') d.you ??= { does: [] }; })),
        ...(camera.kind === 'walk' ? [
          slider('How far you walk', camera.go ?? 1.5, [-3, 8, 0.1], (v, hold) => edit((d) => { d.camera.go = v; }, hold), { as: (v) => `${two(v)} m${v < 0 ? ', backwards' : ''}` }),
          slider('You start after', camera.from ?? 0.4, [0, Math.max(0.5, s.seconds - 1), 0.1], (v, hold) => edit((d) => { d.camera.from = v; }, hold), { as: seconds }),
          slider('You stop at', camera.to ?? s.seconds - 0.4, [1, s.seconds, 0.1], (v, hold) => edit((d) => { d.camera.to = v; }, hold), { as: seconds }),
          el('p', { class: 'hint', textContent: `That is ${two(Math.abs(camera.go ?? 1.5) / Math.max(0.2, (camera.to ?? s.seconds - 0.4) - (camera.from ?? 0.4)))} metres a second. Calm walking is about 1.2.` }),
        ] : []),
        ...(camera.kind === 'push' ? [slider('How far it goes in', camera.go ?? 1, [-3, 6, 0.1], (v, hold) => edit((d) => { d.camera.go = v; }, hold), { as: (v) => `${two(v)} m` })] : []),
        ...(camera.kind === 'turn' ? [slider('You begin looking', camera.a ?? -8, [-30, 30, 0.5], (v, hold) => edit((d) => { d.camera.a = v; }, hold), { as: wayOf }), slider('You end looking', camera.b ?? 8, [-30, 30, 0.5], (v, hold) => edit((d) => { d.camera.b = v; }, hold), { as: wayOf })] : []),
        ...(['breath', 'walk'].includes(camera.kind) ? [slider('How much your head moves', camera.much, [0, 2, 0.05], (v, hold) => edit((d) => { d.camera.much = v; }, hold), { as: percent })] : []),
      ]),
      fold('words', 'What you say', wordsInShort(), () => [
        wordsField(),
        planNow().you?.says !== undefined ? el('p', { class: 'hint', textContent: `You say them at ${seconds(scene().sayAt ?? 0)}, as your list under "You" says.` }) : slider('You start to speak at', scene().sayAt ?? 0.5, [0, Math.max(0.5, s.seconds - 0.5), 0.1], (v) => { scene().sayAt = v; changed(); soonHeard(); }, { as: seconds }),
        voiceOf(),
      ]),
      fold('sound', 'Sound', soundInShort(), soundParts),
      fold('time', 'How long it is', `${seconds(s.seconds)}${s.fade?.out ? ', then dark' : ''}`, () => [...(camera.kind === 'you' && s.you?.does.length ? [el('p', { class: 'hint', textContent: 'As long as what you do in it. Under "You" you can add some time before the first thing and after the last one.' })] : [
        slider('This scene lasts', s.seconds, [1, Math.max(20, Math.min(60, s.seconds + 10)), 0.5], (v, hold) => edit((d) => { d.seconds = v; }, hold), { as: seconds }),
        back?.made ? button(`As long as the background (${seconds(back.seconds)})`, () => { edit((d) => { d.seconds = back.seconds; }); fresh(); }) : null,
      ].filter(Boolean)),
        slider('At its end it gets dark within', s.fade?.out ?? 0, [0, 6, 0.1], (v, hold) => edit((d) => { d.fade = { ...d.fade, out: v }; }, hold), { as: (v) => (v ? seconds(v) : 'It simply ends') }),
        slider('At its beginning it comes out of the dark within', s.fade?.in ?? 0, [0, 6, 0.1], (v, hold) => edit((d) => { d.fade = { ...d.fade, in: v }; }, hold), { as: (v) => (v ? seconds(v) : 'It is there at once') }),
      ]),
      versions(),
    );
  }
  const wordsInShort = () => { const { narration } = scene(); return narration?.trim() ? `"${narration.trim().slice(0, 40)}${narration.trim().length > 40 ? '…' : ''}"` : 'Nothing'; };
  // Who says them: a voice of the app, or whoever sits in front of it.
  let spoken = null; // what of the voice is on screen, and which one was heard last
  const voiceNow = () => JSON.stringify([scene().id, project().shots?.[scene().id]?.voice?.url, project().shots?.[scene().id]?.recording, !!scene().narration?.trim(), hooks.busy(), project().options.voice]);
  const voiceOf = () => { spoken = voiceNow(); return el('div', { class: 'composer-voice' }, hooks.voicePart?.(scene()) ?? []); };
  function speaker() { if (openPart === 'words' && spoken !== voiceNow()) parts.querySelector('.composer-voice')?.replaceWith(voiceOf()); }
  // ---- Sound: real recordings, and most of it is there by itself.
  const fits = () => { const back = kit(c().background.asset); return back?.speaks && !back.hushed ? 'the sound of your film' : PLACES[placeFor(wordsOf(back))].label.toLowerCase(); };
  function soundInShort() {
    const s = c();
    const { place, hits = [] } = s.sound ?? {};
    const all = soundsOf(planNow(), { words: wordsOf(kit(s.background.asset)) });
    if (isSilent(all)) return 'Nothing is heard';
    return [place === 'own' ? 'Your film' : place ? PLACES[place].label : fits(), all.moving.some((m) => m.name === 'engine') ? 'an engine' : null, goesOnFoot() && s.sound?.steps !== 'none' ? 'your steps' : null, hits.length ? `${hits.length} more` : null].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase());
  }
  const goesOnFoot = () => c().camera.kind === 'walk' || !!planNow().you?.walks.length;
  const setSound = (key, usual) => (v, hold) => edit((d) => { d.sound = { ...d.sound, [key]: v === usual ? undefined : v }; }, hold);
  function soundParts() {
    const s = c();
    const back = kit(s.background.asset);
    const { place = '', loud = 1, steps = 'grass', hits = [] } = s.sound ?? {};
    const changeHit = (h, fn, hold) => edit((d) => { const one = d.sound?.hits?.find((x) => x.id === h.id); if (one) fn(one); }, hold);
    const goesOn = (name) => recordings?.find((r) => r.name === name)?.kind === 'loop';
    const named = (name) => recordings?.find((r) => r.name === name)?.what ?? name;
    const list = (h) => {
      const known = new Set((recordings ?? []).map((r) => r.name));
      const inGroups = new Set(GROUPS.flatMap(([, names]) => names));
      const more = [...known].filter((n) => !inGroups.has(n) && !/^step-|^cloth-/.test(n));
      return el('select', { 'aria-label': 'Which sound', onchange: (e) => { changeHit(h, (x) => { x.name = e.target.value; }); listen(e.target.value); fresh(); } },
        [...GROUPS, ['More', more]].map(([label, names]) => el('optgroup', { label }, names.filter((n) => known.has(n)).map((n) => el('option', { value: n, textContent: named(n), selected: n === h.name })))));
    };
    if (!recordings && hits.length) loadRecordings();
    return [
      choice('Around you', [['', `What fits the place: ${fits()}`], ...(back?.speaks ? [['own', 'The sound of your film']] : []), ...Object.entries(PLACES).map(([k, { label }]) => [k, label])], place, (v) => setSound('place', '')(v || '')),
      slider('How loud everything is', loud, [0, 2, 0.05], setSound('loud', 1), { as: percent }),
      goesOnFoot() ? choice('Your steps', Object.entries(GROUNDS).map(([k, { label }]) => [k, label]), steps, setSound('steps', 'grass')) : null,
      ...hits.map((h) => el('div', { class: 'sound-row' }, [
        el('div', { class: 'row' }, [recordings ? list(h) : el('span', { textContent: h.name }), button('Listen', () => listen(h.name), { class: 'quiet' }), button('Remove', () => { edit((d) => { d.sound.hits = d.sound.hits.filter((x) => x.id !== h.id); }); fresh(); }, { class: 'quiet danger' })]),
        el('div', { class: 'fields' }, [
          number('At', h.t, (v) => changeHit(h, (x) => { x.t = v; }), { min: 0, max: s.seconds, unit: 's' }),
          goesOn(h.name) ? number('Until', h.to ?? s.seconds, (v) => changeHit(h, (x) => { x.to = v < s.seconds ? v : undefined; }), { min: 0, max: s.seconds, unit: 's' }) : s.things.length ? choice('Comes from', [['', 'Right in front of you'], ...s.things.map((x) => [x.id, x.name])], h.who ?? '', (v) => changeHit(h, (x) => { x.who = v || undefined; })) : null,
        ].filter(Boolean)),
        slider('How loud it is', h.loud ?? 1, [0.1, 3, 0.05], (v, hold) => changeHit(h, (x) => { x.loud = Math.abs(v - 1) < 0.01 ? undefined : v; }, hold), { as: percent, hold: `loud ${h.id}` }),
      ])),
      el('div', { class: 'row' }, [button(hits.length ? 'Add another sound' : 'Add a sound at this moment', safely(async () => {
        await loadRecordings();
        edit((d) => { const all = d.sound?.hits ?? []; let n = 1; while (all.some((h) => h.id === `h${n}`)) n += 1; d.sound = { ...d.sound, hits: [...all, { id: `h${n}`, t: two(t), name: 'door-slam' }] }; });
        fresh();
      }))]),
      el('p', { class: 'hint', textContent: 'All of these are real recordings that were given away for free. Press Play to hear everything together.' }),
    ].filter(Boolean);
  }
  const loadRecordings = async () => { if (recordings) return; recordings = await api('/api/recordings'); if (openPart === 'sound') drawParts(); };

  // Another camera for a scene. Whoever stood in a film that it went along with keeps their point of the picture.
  function seeWith(d, camera) { if (d.camera.kind !== camera.kind) Object.assign(d, stayBehind(d, kit(d.background.asset), camera, aspect)); else d.camera = camera; }
  // As far as somebody walks calmly in this time, and never into whoever stands there.
  function walkIn(s) {
    const near = Math.min(30, ...s.things.map((x) => thingAt(x, 0)).filter((x) => Math.abs(x.side) < 1.5).map((x) => x.far));
    const go = Math.round(clamp(Math.min(2.5, s.seconds - 1, near - 1.4), 0.5, 2.5) * 10) / 10;
    return { go, from: 0.4, to: Math.round(Math.min(s.seconds - 0.2, 0.4 + go / 1.05 + 0.5) * 10) / 10 };
  }
  // Every finished clip of this scene is kept, with everything that it was made of.
  function versions() {
    const { clips = [] } = project().shots?.[scene().id] ?? {};
    const { layers } = project();
    return fold('versions', 'Finished clips of this scene', clips.length ? String(clips.length) : 'None yet', () => [
      ...clips.map((v, i) => el('div', { class: 'row clip-row' }, [
        el('a', { class: 'button', href: v.url, target: '_blank', textContent: `Watch ${v.createdAt ? when(v.createdAt) : `clip ${i + 1}`}` }),
        v.filmed ? el('span', { class: 'hint', textContent: 'Filmed by the video AI, with your files on it' }) : null,
        v.current ? el('span', { class: 'badge', textContent: 'In your video' }) : button('Go back to this one', safely(async () => { await ask('back', { file: v.file }); draw(); }), { title: 'The scene looks again as it did when this clip was made' }),
      ].filter(Boolean))),
      el('p', { class: 'hint', textContent: 'For editing somewhere else, the app can also save everybody without the background, with transparency (ProRes 4444), and the background alone. Both have the same length and size.' }),
      el('div', { class: 'row' }, [button('Save the layers of this scene', () => startWork({ kind: 'layers', sceneId: scene().id }), { disabled: hooks.busy() || !hooks.canMake() })]),
      ...(layers?.sceneId === scene().id ? layers.files.map((f) => el('div', { class: 'row' }, [el('a', { class: 'button', href: f.url, download: f.file, textContent: `Save: ${f.name}` })])) : []),
    ]);
  }

  // ---------- Making it ----------
  function drawMakes() {
    drawLines();
    const busy = hooks.busy();
    const shots = project().scenes.map((s) => project().shots?.[s.id] ?? {});
    const open_ = shots.filter((s) => !s.ready).length;
    const video = (project().exports ?? []).find((x) => x.film);
    const done = !open_ && video?.key === project().filmKey;
    const empty = project().scenes.every((s) => !s.composite.background.asset && !s.composite.things.length);
    const own = project().shots?.[scene().id]?.ready;
    const asks = done && filming?.of === project().id;
    // How far it is stands on top of the page. Whoever has pressed the button of a film down here would only see it vanish.
    const film = !!project().direction;
    makes.hidden = busy && !film;
    if (busy && film) {
      // When several scenes are made, the first of them may wait for their yes already. Nobody has to wait for the others then.
      const there = project().scenes.findIndex((s) => s.id === project().asking) + 1;
      return makes.replaceChildren(el('p', { textContent: there ? `Scene ${there} is made, and waits for your yes. Meanwhile the app goes on with the next one.` : 'It is being made right now. When it is there, the next step stands here.', role: 'status' }), el('div', { class: 'row' }, [
        there ? button(`Look at scene ${there}`, toPilot({ show: true }), { class: 'big primary' }) : null, button('Show me how far it is', () => document.querySelector('#progress').scrollIntoView({ block: 'center', behavior: 'smooth' }), { class: there ? 'quiet' : 'big' })].filter(Boolean)));
    }
    if (settling()) { makes.replaceChildren(...theOpening(busy, empty)); return; }
    if (project().direction) { makes.replaceChildren(...(project().steps?.movement ? theScenes(busy, done) : theMovement(busy))); return; }
    makes.replaceChildren(
      el('p', { textContent: empty ? 'Start with a background or a character of yours.' : done ? 'Your video shows everything as it is here.' : video ? 'You have changed something. Make the video again to see it there.' : 'Play it here first. When you like it, make the video. You see its first picture beside your originals before anything is filmed.' }),
      ...wishFor(project(), scene().id),
      el('div', { class: 'row' }, [
        button(video ? 'Update my video' : 'Make my video', () => startWork({ kind: 'video' }), { class: `big${done || empty ? '' : ' primary'}`, disabled: busy || empty || done || !hooks.canMake() }),
        project().scenes.length > 1 ? button('Only this scene', () => startWork({ kind: 'clip', sceneId: scene().id }), { class: 'big', disabled: busy || own || !hooks.canMake() }) : null,
        done && !asks ? button('Let the video AI film it', safely(async () => { filming = { of: project().id, way: 'hybrid', madeUp: false, ...await api(`${hooks.base()}/filmed`) }; drawMakes(); }), { class: 'big', title: 'As a new video. Yours stays as it is' }) : null,
        done ? button('Compare all three ways', () => hooks.compare(), { class: 'big', title: 'In the AI Lab: your files moved, the same scene animated by the video AI, and both together, next to each other' }) : null,
      ].filter(Boolean)),
      ...madeBefore(scene(), busy),
      ...(asks ? filmedBy() : []),
    );
  }
  // What the viewer says in a film that follows a plan. Each line is written once, for its moment, see momentsToSpeak in composite/stories.js. A scene that is there has
  // its words itself, and the others get theirs when they are put together.
  const lineOf = ({ key, scene: s }) => (s ? s.narration : project().direction.words?.[key]) ?? '';
  function write({ key, scene: s }, text) {
    if (key) (project().direction.words ??= {})[key] = text;
    if (s) s.narration = text;
    changed();
    if (s && s === scene()) {
      for (const field of parts.querySelectorAll('.own-words')) if (field !== document.activeElement) field.value = text;
      const short = parts.querySelector('[data-part=words] > summary > small');
      if (short) short.textContent = wordsInShort();
      refit(); speaker(); soonHeard();
    }
    drawLines();
  }
  // Somebody who has all their lines in one piece pastes them into the first field, and each one goes into its own.
  let pasted = 0;
  function pasteLines(e, from) {
    const fields = [...lines.querySelectorAll('textarea')].slice(from);
    const each = linesIn(e.clipboardData.getData('text'), momentsToSpeak(project()).slice(from));
    if (!each) return;
    e.preventDefault();
    for (const [i, text] of each.entries()) { fields[i].value = text; write(momentsToSpeak(project())[from + i], text); }
    // Their words are in, so the next step comes into sight. Which one that is may only be known when they are saved, see refresh().
    pasted = Date.now();
    hooks.toBright();
  }
  let linesShown = null;
  // While somebody writes in it, the box stays as it is.
  function drawLines() {
    const all = project().direction && project().steps?.ready ? momentsToSpeak(project()) : [];
    lines.hidden = !all.length;
    const written = all.filter((m) => lineOf(m).trim()).length;
    const short = lines.querySelector('small');
    if (short) short.textContent = inShort(written);
    const now = JSON.stringify([project().id, all.map((m) => [m.key, lineOf(m)])]);
    if (now === linesShown || lines.contains(document.activeElement)) return;
    const open = linesShown && JSON.parse(linesShown)[0] === project().id ? !!lines.querySelector('details')?.open : !written;
    linesShown = now;
    lines.replaceChildren(el('details', { class: 'fold', open }, [
      el('summary', {}, [el('span', { textContent: 'What you say in your film' }), el('small', { textContent: inShort(written) })]),
      el('p', { class: 'hint', textContent: 'Write your words here once, and every scene gets its own. You can also paste all of them into the first field, each on its own line. They get their voice when every scene has your yes.' }),
      ...all.map((m, i) => el('label', {}, [m.when, el('textarea', { rows: 1, maxLength: 400, value: lineOf(m), placeholder: 'Leave it empty for no words', oninput: (e) => write(momentsToSpeak(project())[i], e.target.value), onpaste: (e) => pasteLines(e, i) })])),
    ]));
  }
  const inShort = (n) => (n ? `${n} ${n === 1 ? 'line' : 'lines'}` : 'Nothing yet');
  // The first picture of a video that follows a plan: somebody sees it beside their originals and says yes to it, before anything else is made.
  function theOpening(busy, empty) {
    const open = (project().asks ?? []).some((a) => a.scene === scene().id);
    // You look into their eyes when you see them, and at the end they glance at you. So the app has to know where the eyes are before the first yes.
    // Nobody was put into the vehicle: then somebody may be drawn in it already, and only the person at the screen knows that.
    const { driver, vehicle } = project().direction ?? {};
    const [who, both] = [c().things.find((x) => x.asset === (driver ?? vehicle)), kit(driver ?? vehicle)];
    const none = !open && who && both?.kind === 'picture' && !both.eyes?.length;
    const eyes = none && driver;
    return [
      el('p', { textContent: open ? 'Your opening picture is there. Above you see it beside your originals.'
        : eyes ? 'First show the app where the eyes are, with one click on each pupil that can be seen. You look into them, and at the end they glance at you once. The picture stays as it is.'
          : 'When everything stands where you want it, look at the finished picture beside your originals. Nothing is filmed, and it costs nothing.' }),
      ...(none && !eyes ? [el('div', { class: 'row' }, [
        el('span', { class: 'hint', textContent: 'Does somebody sit in this picture already? Then show the app where the eyes are, with one click on each pupil that can be seen. You look into them, and at the end they glance at you once.' }),
        button('Mark the eyes', findItsEyes(who, both, { opens: false }), { class: 'quiet', disabled: busy }),
      ])] : []),
      ...(eyes ? [] : capToSee()),
      ...wishFor(project(), scene().id),
      el('div', { class: 'row' }, [
        eyes ? button('Mark the eyes', findItsEyes(who, both, { opens: false }), { class: 'big primary', disabled: busy }) : null,
        button(open ? 'Show me the question' : 'Show it beside my originals', () => { if (open) document.querySelector('#asks')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); else startWork({ kind: 'pictures' }); }, { class: `big${eyes ? '' : ' primary'}`, disabled: busy || empty || !hooks.canMake() }),
        button('See it large', safely(seeLarge), { class: 'big' }),
      ].filter(Boolean)),
    ];
  }
  // The one thing that the app lays over a file of theirs. It is there from the first picture on, so they see it before their yes.
  function capToSee() {
    const x = c().things.find((y) => y.asset === project().direction?.vehicle);
    if (!project().direction?.fuel || !x || kit(x.asset)?.kind !== 'picture') return [];
    const show = () => { chosen = x.id; openPart = 'cap'; draw(); about.querySelector('[data-part=cap]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    return [el('div', { class: 'row' }, [
      el('span', { class: 'hint', textContent: x.cap ? 'Later you open its fuel cap. The app has laid a small black one over the picture for that, and your file stays as it is.' : 'Nobody opens a fuel cap in this film, because the vehicle has none yet.' }),
      button(x.cap ? 'Move it or take it away' : 'Give it one', show, { class: 'quiet' }),
    ])];
  }
  const theMovement = (busy) => [
    el('p', { textContent: 'You said yes to the opening picture. Next is the short test: about 16 seconds, the way your film will play, from your opening picture until the gas can is in your hand. The app draws it by itself in a few minutes, and it costs nothing.' }),
    el('div', { class: 'row' }, [
      button('Go to the short test', () => hooks.movements(), { class: 'big primary' }),
      button('Make this scene now', () => startWork({ kind: 'clip', sceneId: scene().id }), { class: 'big', disabled: busy || !!project().shots?.[scene().id]?.ready || !hooks.canMake(), title: 'Your own files, moved by the app as it is set here, without the video AI' }),
    ]),
  ];
  // After that its scenes come one by one. Each one is made, looked at beside the originals, and waits for a yes before the next one is put together.
  const saidOf = (s) => project().review?.scenes.find((r) => r.id === s.id) ?? {};
  const isKept = (s) => saidOf(s).state === 'kept';
  // Whether an earlier scene was changed, so that this one doesn't begin any more where that one ends. A yes that is newer than that change counts as it is.
  const madeAt = (s) => project().shots?.[s.id]?.clips?.find((c) => c.current)?.createdAt ?? '';
  const isTorn = (s, i) => i > 0 && !goesOn(project(), i) && !(isKept(s) && madeAt(s) > madeAt(project().scenes[i - 1]));
  // A video opens at its first scene. Once the scenes of a film are made one by one, it opens at the one that waits.
  const begins = (p) => (p.direction && p.steps?.ready ? p.scenes.find((s, i) => !isKept(s) || isTorn(s, i)) ?? p.scenes.at(-1) : p.scenes[0]);
  const putNext = safely(async () => { const id = await ask('scene', { story: true }); if (id) { sceneId = id; t = 0; chosen = null; draw(); } });
  // Every press says which film it is about, because another one can have been changed since this page was opened. The window of the Autopilot shows that one then, too.
  const toPilot = (body) => safely(async () => { await hooks.flush(); await api('/api/autopilot/film', { method: 'POST', body: { ...body, of: project().id } }); hooks.pilot(); });
  // What the app can change by itself in a scene that they want to be different. It stays there as long as the scene is the same one, also when the page is drawn anew.
  let offered = { key: '', box: null };
  function otherwiseIn(s) {
    const key = `${s.id} ${madeAt(s)}`;
    if (offered.key !== key) {
      const at = '/api/autopilot/film';
      offered = { key, box: otherwise({
        ask: async () => { await hooks.flush(); return api(`${at}?scene=${s.id}&of=${project().id}`); }, take: (change) => toPilot({ scene: s.id, change })(),
        then: 'Or change it yourself with everything that stands below. Then the button to make it again stands here.',
      }) };
    }
    return offered.box;
  }
  // Scenes that were finished before the app could draw something in them as well as now, such as the ground in the wind, or the viewer's own hands. They stay as they are until
  // somebody wants them again. In a film that follows a plan the Autopilot makes all of them, one after the other, and asks about each. Otherwise it is one scene at a time.
  const isOlder = (s) => !!project().shots?.[s.id]?.older;
  function madeBefore(now, busy, bright = false) {
    const all = project().scenes;
    const better = whatIsBetter(all.map((s, i) => ({ n: i + 1, older: project().shots?.[s.id]?.older })));
    if (!better || busy) return [];
    if (project().direction) return [el('div', { class: 'can-be-better' }, [el('p', { textContent: better.says }), el('div', { class: 'row' }, [button(better.button, toPilot({ better: true }), { class: bright ? 'big primary' : 'big', disabled: !hooks.canMake() }), el('span', { class: 'hint', textContent: STAYS })])])];
    const first = all[better.n[0] - 1];
    return [el('div', { class: 'row' }, [
      el('span', { class: 'hint', textContent: better.says }),
      isOlder(now) ? button(`Make scene ${all.indexOf(now) + 1} once more`, () => startWork({ kind: 'clip', sceneId: now.id, anew: true }), { disabled: !hooks.canMake(), title: 'Your own files stay exactly as they are. It costs nothing' })
        : button(`Go to scene ${better.n[0]}`, () => { setPlaying(false); sceneId = first.id; chosen = null; t = 0; draw(); }, { class: 'quiet' }),
    ])];
  }
  function theScenes(busy, done) {
    const all = project().scenes;
    const [now, open, next] = [scene(), all.find((s, i) => !isKept(s) || isTorn(s, i)), whatIsNext(project())];
    const n = all.indexOf(now) + 1;
    const isMade = project().shots?.[now.id]?.ready;
    const make = (text, primary) => button(text, () => startWork({ kind: 'clip', sceneId: now.id }), { class: `big${primary ? ' primary' : ''}`, disabled: busy || !hooks.canMake(), title: 'Your own files, moved by the app as it is set here. It costs nothing' });
    const look = (primary) => button('Look at it beside my originals', toPilot({ scene: now.id }), { class: `big${primary ? ' primary' : ''}`, disabled: busy });
    const goTo = (s) => button(`Go to scene ${all.indexOf(s) + 1}`, () => { setPlaying(false); sceneId = s.id; chosen = null; t = 0; draw(); }, { class: 'big primary' });
    const said = (text, ...row) => [el('p', { textContent: text }), ...wishFor(project(), now.id), el('div', { class: 'row' }, row.filter(Boolean)), ...madeBefore(now, busy)];
    // Before a scene is filmed its first picture stands above, with the question. That one comes first, whatever scene is looked at meanwhile.
    const asked = [now, open].find((s) => s && (project().asks ?? []).some((a) => a.scene === s.id));
    if (asked) return said(`Scene ${all.indexOf(asked) + 1}, "${asked.title}": before it is filmed, its first picture stands above, beside your originals.`, button('Show me the question', () => document.querySelector('#asks')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), { class: 'big' }));
    // A voice has said their words. What comes next goes by whether they like it.
    if (project().linesWait) return said('Your words have a voice now. Listen to them, and say whether they sound right. After that the film goes on.', button('Listen to them', toPilot({ show: true }), { class: 'big primary' }), open === now && !project().shots?.[now.id]?.longer && !isMade && make('Make this scene'));
    if (isTorn(now, n - 1)) return said(`Scene ${n - 1} was changed, so this one doesn't begin any more where it ends, and there would be a jump. When it goes on from there, everything that happens in this scene stays.`, button(`Go on from scene ${n - 1}`, safely(() => ask('again', {})), { class: 'big primary', disabled: busy }), isMade ? !isKept(now) && look() : make('Make it as it is'));
    if (open && open !== now) {
      const m = all.indexOf(open) + 1;
      // One that is made and only waits for their yes is asked about at once, without a stop on its own page.
      const waits = project().shots?.[open.id]?.ready && !isTorn(open, m - 1) && !isOlder(open) && project().wish?.scene !== open.id;
      return said(isKept(now) ? `You said yes to scene ${n}. Scene ${m} is ${waits ? 'made, and waits for your yes' : 'still open'}.` : `Scene ${m} comes first, because this one goes on from there.`, waits ? button(`Look at scene ${m}`, toPilot({ scene: open.id }), { class: 'big primary', disabled: busy }) : goTo(open), !isMade && make('Make this scene'));
    }
    // They have seen it already and want something else in it. So the way back to that question is not what comes next.
    const wish = project().wish?.scene === now.id ? project().wish.text : null;
    if (open && isMade && wish !== null) return [el('p', { textContent: `You wanted something else in scene ${n}${wish ? `: "${wish}"` : '.'}` }), otherwiseIn(now), el('div', { class: 'row' }, [look()]), ...madeBefore(now, busy)];
    // What gets better with one press comes before the question whether it is right.
    if (open && isMade && isOlder(now) && !busy) return [el('p', { textContent: `Scene ${n}, "${now.title}", is made.` }), ...madeBefore(now, busy, true), el('div', { class: 'row' }, [look()])];
    if (open && isMade) return said(`Scene ${n}, "${now.title}", is made. Look at it beside your originals and say whether it is right.${next ? ' After your yes the next one is put together.' : ''}`, look(true));
    // They have said yes to it already, and nothing else in it is another one now.
    if (open && project().shots?.[now.id]?.longer) return said(`Scene ${n}, "${now.title}", needs a little more time for your words than there was, so it is made once more. Nothing else in it was changed. You see it beside your originals before it goes into the film.`, make('Make this scene once more', true));
    if (open) return said(`Scene ${n}, "${now.title}". Play it here first, and change in it what you like. When it is made, you see it beside your originals.`, make('Make this scene', true));
    if (next) return said(`${n === all.length ? `You said yes to scene ${n}. ` : ''}The next one is "${next.name}". The app puts everything into it that happens there, and it begins exactly where the last one ends.`, button(`Next scene: ${next.name}`, putNext, { class: 'big primary', disabled: busy }));
    // Then their words get a voice, see src/autopilot/lines.js. The window of the Autopilot asks for that, and says before whose voice it is and what it takes.
    if (project().openLines) return said('You said yes to every scene. Now your words need a voice. You see first whose voice it is and what it takes, and afterwards you hear every line.', button('Go on', toPilot({}), { class: 'big primary', disabled: busy }));
    // With version C of the movement test the video AI can film the scenes, see src/animate/along.js. That window asks for this too.
    const canFilm = project().steps?.movement === 'c';
    return done ? said('Your film shows all scenes as you said yes to them.') : said(canFilm ? 'You said yes to every scene. Next you see whether the video AI can film them the way you chose in the movement test. You can also have them joined as they are.'
      : 'You said yes to every scene. Now the app joins them to one film, and checks the places where they meet.', button(canFilm ? 'Go on' : 'Join all scenes', toPilot({}), { class: 'big primary', disabled: busy }));
  }

  // The same scene once more, filmed by the video AI. What it takes is said before.
  function filmedBy() {
    const { why, ways, way, clips, minutes, madeUp } = filming;
    const change = (what) => { Object.assign(filming, what); drawMakes(); };
    const not = button('Not now', () => { filming = null; drawMakes(); }, { class: 'quiet' });
    if (why) return [el('div', { class: 'row filmed-by' }, [el('p', { class: 'warn', textContent: why }), not])];
    const takes = `${clips === 1 ? 'One clip' : `${clips} clips`}${minutes ? `, about ${minutes === 1 ? 'a minute' : `${minutes} minutes`} on this Mac` : ''}, and it costs nothing. It becomes a new video, and yours stays as it is.${minutes ? '' : ' How long it takes is known after the first clip on this Mac.'}`;
    return [el('div', { class: 'filmed-by' }, [
      el('div', { class: 'row', role: 'radiogroup', 'aria-label': 'How the video AI films it' }, ways.map((w) => button(w.name, () => change({ way: w.id }), { class: 'chip', 'aria-pressed': String(w.id === way) }))),
      el('p', { class: 'hint', textContent: ways.find((w) => w.id === way).about }),
      tick('Nobody in this scene is a real person. The video AI never animates a real person.', madeUp, (v) => change({ madeUp: v })),
      el('div', { class: 'row' }, [button('Film it', safely(async () => { await hooks.flush(); await api(`${hooks.base()}/filmed`, { method: 'POST', body: { way, madeUp } }); filming = null; drawMakes(); await toPilot({ show: true })(); }), { class: 'primary big', disabled: !madeUp }), not]),
      el('p', { class: 'hint', textContent: takes }),
    ])];
  }

  // ---------- What could go wrong ----------
  let sayWait = null;
  function say() {
    clearTimeout(sayWait);
    sayWait = setTimeout(() => {
      if (!project()) return;
      const s = c();
      // Beside the road there is something that is only found in a later scene.
      const later = s.things.find((x) => x.asset === project().direction?.fuel)?.name;
      const found = checkPlan(planNow(), { aspect, height: HEIGHT }).found.filter((f) => f.kind !== 'hidden' || f.who !== later);
      const empty = !s.things.length && !s.background.asset;
      hints.replaceChildren(...(empty ? [] : found.slice(0, 4).map((f) => el('button', { type: 'button', class: 'hint-line', onclick: () => { const who = s.things.find((x) => x.name === f.who); if (who) chosen = who.id; setPlaying(false); go(f.at); draw(); } }, [el('span', { textContent: f.text })]))));
    }, 250);
  }

  // ---------- A video that follows a plan ----------
  // Which step somebody is at, see src/composite/steps.js. Nothing moves and nothing is made before they have said yes to the opening picture.
  function stepNow() {
    if (!project().steps?.opening) return 1;
    if (!project().steps.movement) return 2;
    if (whatIsNext(project()) || project().scenes.some((s, i) => !isKept(s) || isTorn(s, i))) return 3;
    return (project().exports ?? []).find((x) => x.film)?.key === project().filmKey ? 6 : 4;
  }
  function settling() { return !!project().direction && stepNow() === 1; }
  const STEPS = [
    ['Your pictures', 'Choose others with a click.'],
    ['Opening picture', 'Drag them in the picture. Size, place, perspective, light, shadow and depth are on the right. Nothing moves yet.'],
    ['Short test', 'The first seconds, the way your film will play. You say whether it moves right.'], ['Scenes, one by one', 'Each of them waits for your yes.'], ['Check', 'The app joins your scenes and looks at the places where they meet.'], ['Whole film', 'After your yes to all scenes.'],
  ];
  const howFar = () => [stepNow(), whatIsNext(project())?.name, ...project().scenes.map(isKept)].join();
  let shownFar = null;
  function drawStory() {
    const { direction } = project();
    shownFar = direction ? howFar() : null;
    story.hidden = !direction;
    if (!direction) { story.replaceChildren(); return; }
    const now = stepNow();
    story.replaceChildren(
      el('ol', { class: 'story-steps' }, STEPS.map(([name, says], i) => {
        const inside = [el('span', { class: 'story-n', textContent: i < now ? '✓' : i + 1 }), el('span', { textContent: name })];
        return el('li', { class: i < now ? 'done' : i === now ? 'now' : 'later', title: says }, i || !hooks.meet ? inside : [button('', safely(() => hooks.meet()), { class: 'quiet', title: says })]);
      })),
      ...(STEPS[now] ? [el('p', { class: 'hint', textContent: STEPS[now][1] })] : []),
    );
    const first = story.querySelector('li button');
    if (first) first.append(el('span', { class: 'story-n', textContent: '✓' }), el('span', { textContent: STEPS[0][0] }));
  }

  // ---------- The scenes of the video ----------
  function drawStrip() {
    const all = project().scenes;
    strip.replaceChildren(
      ...all.map((s, i) => {
        const pic = el('span', { class: 'pic blank' });
        const back = kit(s.composite.background.asset);
        const first = small.get(s.id) ?? (back?.thumb ? `/files/${project().id}/kit/${back.id}/${back.thumb}` : null);
        if (first) pic.style.backgroundImage = `url(${first})`; else pic.style.background = s.composite.background.colour ?? '';
        const tile = el('button', { type: 'button', class: `tile${s.id === scene().id ? ' open' : ''}`, 'aria-pressed': String(s.id === scene().id), onclick: () => { if (s.id === sceneId) return; setPlaying(false); sceneId = s.id; chosen = null; t = 0; draw(); } }, [pic, el('span', { class: 'tile-name', textContent: `${i + 1}. ${s.title}` }), el('span', { class: 'hint', textContent: `${project().direction && isKept(s) ? '✓ ' : ''}${seconds(s.composite.seconds)}` })]);
        tile.dataset.scene = s.id;
        return tile;
      }),
      ...addTile(),
      ...(all.length > 1 ? [el('div', { class: 'strip-tools' }, [
        el('input', { value: scene().title, maxLength: 80, 'aria-label': 'Name of this scene', onchange: (e) => { scene().title = e.target.value; changed(); drawStrip(); } }),
        button('Earlier', () => shift(-1), { disabled: all[0] === scene() }), button('Later', () => shift(1), { disabled: all.at(-1) === scene() }),
        button('Remove this scene', () => { if (!confirm(`Remove "${scene().title}" from this video? Your files stay in the library.`)) return; const i = all.indexOf(scene()); project().scenes = all.filter((s) => s !== scene()); sceneId = project().scenes[Math.max(0, i - 1)].id; t = 0; chosen = null; changed(); draw(); }, { class: 'quiet danger' }),
      ])] : []),
    );
  }
  // One more scene. In a film that follows a plan the app knows which one comes next, and offers it once all scenes so far have a yes.
  function addTile() {
    const tile = (name, title, onclick) => [el('button', { type: 'button', class: 'tile add', title, onclick }, [el('span', { class: 'blank', textContent: '+' }), el('span', { class: 'tile-name', textContent: name })])];
    const next = project().direction && whatIsNext(project());
    if (next) return project().steps?.ready && project().scenes.every(isKept) ? tile(next.name, 'The next scene of your film, with everything that happens in it. You can change every step', putNext) : [];
    return tile('Next scene', 'A new scene that goes on where this one ends', safely(async () => { const id = await ask('scene', { after: scene().id }); if (id) { sceneId = id; t = 0; chosen = null; draw(); } }));
  }
  function shift(by) {
    const all = project().scenes;
    const i = all.indexOf(scene());
    [all[i], all[i + by]] = [all[i + by], all[i]];
    changed();
    drawStrip();
    drawMakes();
  }

  // The moment that is shown, as a picture in the size of the video and as fine as the video will be. While the scene is still being opened, it comes as soon as that is there.
  async function pictureNow() {
    const asked = [project()?.id, sceneId];
    setPlaying(false);
    await look();
    if (!engine || !laid || project()?.id !== asked[0] || sceneId !== asked[1]) return null; // the scene can't be shown, and it says why there, or somebody has gone on meanwhile
    const was = sizeNow();
    try {
      engine.resize(WIDTH, HEIGHT);
      await engine.ready(t);
      engine.draw(t, { passes: 8 });
      return await new Promise((done) => { canvas.toBlob(done, 'image/png'); });
    } finally {
      engine.resize(was.width, was.height);
      await look();
    }
  }
  const nameNow = () => `${project().title.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'scene'}, ${seconds(t)}.png`;
  function saveIt(blob) {
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: nameNow() }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function savePicture() { const blob = await pictureNow(); if (blob) saveIt(blob); }
  // The whole picture without the page around it, before anything is made.
  async function seeLarge() {
    const blob = await pictureNow();
    if (!blob || document.querySelector('dialog[open]')) return; // or somebody has opened something else meanwhile
    const url = URL.createObjectURL(blob);
    const dialog = el('dialog', { class: 'large-picture', 'aria-label': 'The whole picture' }, [
      zoomable(el('img', { src: url, alt: 'The scene as it is now' })),
      el('div', { class: 'row' }, [button('Close', () => dialog.close(), { class: 'primary' }), button('Save this picture', () => saveIt(blob)), el('span', { class: 'hint', textContent: 'Click the picture to look closer.' })]),
    ]);
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => { URL.revokeObjectURL(url); dialog.remove(); });
    document.body.append(dialog);
    dialog.showModal();
  }

  // Everything that is written beside the picture. While somebody is typing or sliding, the parts stay as they are.
  function fresh() {
    drawPeople();
    drawAbout();
    drawParts();
    drawMakes();
  }
  function draw() {
    if (thing() === null) chosen = null;
    drawStory();
    fresh();
    drawStrip();
    lasts();
    marked();
    say();
    look();
    soonHeard();
  }
  const resized = new ResizeObserver(() => { if (!engine || !project() || box.hidden) return; const s = sizeNow(); engine.resize(s.width, s.height); look(); });
  resized.observe(screen);

  function close() {
    setPlaying(false);
    single?.pause();
    engine?.close();
    engine = null;
    laid = '';
    shownFor = null;
  }
  return {
    // The open video is another one, or its scenes have changed from outside.
    render() {
      const p = project();
      if (shownFor !== p.id) { if (engine) laid = ''; shownFor = p.id; past = new Map(); small.clear(); const first = begins(p); sceneId = first?.id ?? null; chosen = first?.composite.things[0]?.id ?? null; t = 0; openPart = first?.composite.background.asset ? null : 'place'; }
      if (!p.scenes.some((s) => s.id === sceneId)) { sceneId = p.scenes[0].id; chosen = null; t = 0; }
      draw();
    },
    // Only what the work on it has changed.
    refresh() {
      // A yes, or a change after it, leads to another step, and there other things can be done. Whoever is sliding or typing right now is left alone.
      if (project().direction && shownFar !== howFar()) { drawStory(); drawStrip(); if (!(box.contains(document.activeElement) && document.activeElement.matches('input, textarea, select'))) drawAbout(); }
      if (shownAs !== JSON.stringify(c())) { lasts(); look(); } // the app has worked out something else for it, such as how long it is
      drawMakes();
      if (Date.now() - pasted < 4000) hooks.toBright();
      parts.querySelector('[data-part=versions]')?.replaceWith(versions());
      speaker();
      const now = project().shots?.[scene().id]?.voice?.url ?? null;
      if (now !== heardVoice) { heardVoice = now; if (refit()) draw(); soonHeard(); }
    },
    openScene(id) { if (project().scenes.some((s) => s.id === id)) { sceneId = id; t = 0; chosen = null; draw(); } box.scrollIntoView({ block: 'start' }); },
    close,
    // For tests: what is on screen now.
    get state() { return { sceneId, chosen, t, playing: !!playing, laid: !!laid && !laying }; },
    seenAt,
  };
}
