// What somebody likes, in ten things from the camera to the style: how videos were that they liked and that they did not like, which version of an
// experiment they chose, and what they say themselves on the page. New videos are made with it.
//
// It only counts. For every video that somebody judged the app writes down once what it was like (a still camera, dim light, a quick cut), and then
// it looks which of these came with a good word and which with a bad one. That is little with few videos, and the page says how little it is. What
// somebody says themselves always wins, and whatever the app believes can be corrected with one press.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { kindOf } from '../living.js';
import { currentPicture } from '../media.js';
import { looksFor, modeOf, MODES } from '../modes.js';
import { kindIn } from '../record.js';
import * as store from '../storage.js';
import { isComposite, LOOKS } from '../storyboard.js';
import { whatWorked } from '../story/results.js';
import { likedTraits, traitsOf } from '../story/traits.js';
import { FFMPEG } from '../video.js';
import { add, all, change, edit, isThere, now, one } from './db.js';
import { saidAbout } from './feedback.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const share = (list, test) => (list.length ? list.filter(test).length / list.length : 0);
const NONE = 'none'; // somebody chose none of the versions of an experiment

// ---------- The ten things ----------
// name: how it is called on the page about the taste. part: how the button for it is called under a video. choices: [{ id, says, wish }], says ends the
// sentence "You like ...", wish is one line for the writer. of(project, film): which of them a video is, or null when that can't be told.
// before: what was asked for while the app was being built, and what the app does about it.
const STRONG = /\b(cr(y|ies|ying)|tears?|wet eyes|sob\w*|weep\w*|terrif\w*|horrif\w*|desperat\w*|panic\w*|furious|rage|angry|anger|fierce|overjoyed|shock\w*|scream\w*|heartbroken|frantic|overwhelmed|disgusted|scared|frightened|afraid|fear|helpless|amazed|delighted|longing|touched|moved|lonely|sad|wild|alarmed|hurt|excited|love|joy|grief)\b/i;
const plans = (p) => p.scenes.map((s) => s.plan).filter(Boolean);
const lookOf = (p) => LOOKS[p.options.look] ?? {};
const MADE = ['film3d', 'clay', 'puppet', 'blend', 'toys', 'cubes', 'town'];
// Somebody's own files look as they look, so nobody has chosen a look there, also when the video AI films them.
const ofFiles = (p) => isComposite(p.options) || !!p.put || !!p.animated;
export const ASPECTS = {
  camera: {
    name: 'Camera work', part: 'The camera', before: ['Real movement instead of a zoom into a still picture.', 'Every scene is filmed, and a zoom into a still picture counts as a mistake.'],
    choices: [
      { id: 'still', says: 'a camera that mostly stands still', wish: 'The camera stands still in most scenes.' },
      { id: 'moves', says: 'a camera that slowly moves closer or away', wish: 'The camera slowly moves closer or away in most scenes.' },
      { id: 'along', says: 'a camera that goes along or looks around', wish: 'The camera goes along with whoever moves, wherever somebody moves.' },
    ],
    // Through the viewer's own eyes there is nothing to choose, and in the town a director of its own moves the camera.
    of(p) { const all = plans(p).map((s) => s.camera).filter(Boolean); if (!all.length || p.options.firstPerson) return null; return share(all, (c) => c === 'still') >= 0.6 ? 'still' : share(all, (c) => /follow|pan|tilt/.test(c)) >= 0.4 ? 'along' : 'moves'; },
  },
  realism: {
    name: 'Realism', part: 'How real it looks',
    choices: [{ id: 'real', says: 'pictures like real life' }, { id: 'made', says: 'figures like in a 3D film' }, { id: 'drawn', says: 'pictures that are drawn or painted' }],
    of: (p) => (!LOOKS[p.options.look] || ofFiles(p) ? null : MADE.includes(p.options.look) ? 'made' : lookOf(p).drawn ? 'drawn' : 'real'),
  },
  feeling: {
    name: 'Emotional intensity', part: 'The feeling',
    choices: [
      { id: 'quiet', says: 'quiet feelings', wish: 'Keep the feelings quiet. A small sign in a face or a hand is enough.' },
      { id: 'strong', says: 'strong feelings', wish: 'Let the feelings be strong. In at least every third scene a face shows clearly what somebody feels.' },
    ],
    of(p) {
      // With somebody's own character it is the face that a scene ends with.
      const faces = p.scenes.map((s) => s.direct?.then).filter((f) => f && f !== 'same');
      if (faces.length && !ofFiles(p)) return share(faces, (f) => ['joy', 'tears', 'surprised'].includes(f)) >= 0.5 ? 'strong' : 'quiet';
      const all = plans(p).filter((s) => s.who?.length && s.feeling); return all.length < 2 ? null : share(all, (s) => STRONG.test(s.feeling)) >= 0.33 ? 'strong' : 'quiet';
    },
  },
  movement: {
    name: 'Animation quality', part: 'The movement', before: ['Nothing that stutters, and nothing that goes weird after a second.', 'Every clip is made smooth, and the report says where a picture jumps, stands still or changes.'],
    choices: [{ id: 'all', says: 'videos in which every scene is filmed' }, { id: 'some', says: 'videos in which some scenes are still pictures' }],
    // The less has to move at once, the less goes wrong in a clip.
    bad: { wish: 'Give every scene one simple movement of one character. Nobody turns around, and no hand lets go of something or takes something new.', says: 'You called the movement bad again and again, so every scene gets one simple movement' },
    of: (p) => (isComposite(p.options) ? null : p.options.movement === 'all' || lookOf(p).stage ? 'all' : 'some'),
  },
  voice: { name: 'Voice delivery', part: 'The voice', before: ['No voice that sounds like a robot.', 'The report says so when a voice stays on one note.'], choices: null, of: (p, film) => film.voice?.name ?? null },
  story: { name: 'Storytelling', part: 'The story', before: ['A real plot that catches you at once. It does not have to be funny.', 'No picture is painted before the story was checked for one.'], choices: null, of: () => null }, // counted in more than one way, see src/story/traits.js
  light: {
    name: 'Lighting', part: 'The light',
    choices: [
      { id: 'warm bright', says: 'warm, bright light', wish: 'Let it happen in warm, bright light, such as a sunny morning or a late afternoon.' },
      { id: 'warm dim', says: 'warm, dim light', wish: 'Let it happen in warm, dim light, such as the last sun or a lamp in the evening.' },
      { id: 'cool bright', says: 'cool, bright light', wish: 'Let it happen in cool, bright daylight.' },
      { id: 'cool dim', says: 'cool, dim light', wish: 'Let it happen in cool, dim light, such as rain, moonlight or an early morning.' },
    ],
    of: () => null, // measured in the file, see lightOf()
  },
  people: {
    name: 'Character appearance', part: 'The characters', before: ['The same face and the same clothes in every scene.', 'They are compared from scene to scene, and the report says where they change.'],
    choices: [
      { id: 'person', says: 'a person as the main character', wish: 'The main character is a person.' },
      { id: 'animal', says: 'an animal as the main character', wish: 'The main character is an animal.' },
      { id: 'thing', says: 'a thing or a robot as the main character', wish: 'The main character is a thing that is alive, or a robot.' },
    ],
    of(p) {
      if (lookOf(p).stage) return null;
      const known = new Map((p.assets ?? []).filter((a) => a.kind === 'character').map((a) => [a.name, a.description ?? '']));
      const seen = plans(p).flatMap((s) => s.who ?? []);
      const main = [...known.keys()].sort((a, b) => seen.filter((w) => w === b).length - seen.filter((w) => w === a).length)[0];
      if (!main) return null;
      return mainIn(kindOf(known.get(main)) ? known.get(main) : main);
    },
  },
  pace: {
    name: 'Editing speed', part: 'The speed of the cuts',
    choices: [{ id: 'quick', says: 'quick cuts' }, { id: 'middle', says: 'cuts that are neither quick nor calm' }, { id: 'calm', says: 'calm cuts' }],
    of(p, film) { const n = film.starts?.length ?? p.scenes.length; const each = (film.durationSec ?? 0) / Math.max(1, n); return n < 2 || !each || film.take ? null : each < 2.8 ? 'quick' : each > 4.2 ? 'calm' : 'middle'; },
  },
  look: { name: 'Overall visual style', part: 'How it looks', before: ['A look that is good has to stay.', 'A look that you liked is taken again for new videos of that kind.'], choices: null, of: (p) => (LOOKS[p.options.look] && !ofFiles(p) ? p.options.look : null) },
};
const IDS = Object.keys(ASPECTS);
const choiceOf = (aspect, id) => ASPECTS[aspect].choices?.find((c) => c.id === id) ?? null;
// How a choice is called for a person, at the end of "You like ...".
export const inWords = (aspect, id) => (id === null ? null : choiceOf(aspect, id)?.says ?? (aspect === 'look' ? LOOKS[id]?.label ?? id : id));

// ---------- What a video was like ----------
const spoken = (p) => [...p.scenes, ...(p.later ?? [])].map((s) => s.narration?.trim()).filter(Boolean);
// { camera: 'still', …, story: { opening: … } }, without what can't be told. light is measured later, because that takes a second.
export function likenessOf(project, film) {
  const is = Object.fromEntries(IDS.map((id) => { try { return [id, ASPECTS[id].of(project, film)]; } catch { return [id, null]; } }).filter(([, choice]) => choice));
  const lines = kindIn(project) === 'scenes' ? [] : spoken(project); // what I say to somebody is no story that is told
  const story = lines.length ? traitsOf({ mode: project.setup?.base ?? project.mode, lines, seconds: project.later?.length ? 0 : film.durationSec }) : null;
  return { ...is, ...(story && { story }) };
}
// The light of a finished video, from one small picture a second: how bright it is, and whether it is rather yellow and red or rather blue.
const [BRIGHT, WARM] = [78, 15]; // measured on eight videos, on a scale from 16 to 235 and from about -100 to 100
export function lightOf(file) {
  return new Promise((done) => {
    let text = '';
    const child = spawn(FFMPEG(), ['-v', 'error', '-nostdin', '-i', file, '-an', '-vf', 'fps=1,scale=90:-2:flags=area,signalstats,metadata=print:file=-', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
    const timer = setTimeout(() => child.kill('SIGKILL'), 60000);
    child.stdout.on('data', (d) => { text += d; });
    child.once('error', () => { clearTimeout(timer); done(null); });
    child.once('close', () => {
      clearTimeout(timer);
      const mean = (name) => { const all = [...text.matchAll(new RegExp(`signalstats\\.${name}=([\\d.]+(?:e[-+]?\\d+)?)`, 'g'))].map((m) => Number(m[1])); return all.length ? all.reduce((n, x) => n + x, 0) / all.length : null; };
      const [y, u, v] = ['YAVG', 'UAVG', 'VAVG'].map(mean);
      done(y === null ? null : { is: `${v - u >= WARM ? 'warm' : 'cool'} ${y >= BRIGHT ? 'bright' : 'dim'}`, bright: Math.round(y), warm: Math.round(v - u) });
    });
  });
}

// ---------- What somebody writes ----------
// Which part of a video a few words are about, and whether they are good or bad: "the voice sounds like a robot" is the voice, and bad. Only what is
// clear is taken. The page shows it as if the button for that part had been pressed, so one press corrects it.
const ABOUT = {
  hook: /\b(beginning|first (line|second|seconds|sentence)|opening|intro|hook)\b/, story: /\b(stor(y|ies)|plot|jokes?|funny|boring|interesting|instresting|ending|makes? (no )?sense|confus\w*|point of it)\b/, feeling: /\b(feelings?|emotion\w*|nostalgi\w*|touching|moving me)\b/,
  voice: /\b(voices?|narrator|robot\w*|narration|accent|monoton\w*)\b/, look: /\b(style|looks? (good|bad|great|ugly|cheap|nice|amazing|awful|terrible|trash|like trash)|ugly|pictures?|images?|graphics)\b/, movement: /\b(movements?|moves?|moving|walk\w*|hands?|fingers?|legs?|arms?|sway\w*|lags?|laggy|lagging|stutter\w*|glitch\w*|morph\w*|melt\w*|animat\w*|frozen|freez\w*|slid\w*)\b/,
  camera: /\b(cameras?|zoom\w*|angles?)\b/, realism: /\b(realistic|realism|real|plastic\w*|fake|cgi)\b/, light: /\b(light(s|ing)?|too (dark|bright)|shadows?|sunset)\b/, people: /\b(faces?|characters?|cloth(es|ing)|shirts?|hair|eyes|beard|person|people)\b/,
  pace: /\b(pace|cuts?|cutting|too (fast|slow|quick|long|short)|drags?|rushed)\b/, sound: /\b((the|no|real|those|these|all|other|good|bad) sounds?|sound (is|was|effects?)|sounds are|music|noises?|volume|loud|effects?)\b/,
};
const BAD = /\b(bad|trash|garbage|ugly|hate\w*|worst|worse|weird\w*|robot\w*|plastic\w*|fake|boring|flat|too|not|no|never|none|nothing|wrong|lag\w*|stutter\w*|glitch\w*|melt\w*|morph\w*|annoying|confus\w*|cheap|slop|stiff|awful|terrible|horrible|monoton\w*|frozen|killing|without|missing|sway\w*|slid\w*|cgi|unnatural\w*|\w+n'?t)\b/;
const GOOD = /\b(good|great|nice\w*|lov(e|ed|ely)|liked?|perfect\w*|awesome|amazing|best|better|beautiful\w*|cool|clean|smooth\w*|realistic|natural\w*|funny|interesting|touching|fire|sick|solid)\b/;
const WISH = /\b(would|should|could|please|maybe|next time|i want|i'd like|make (it|the|them))\b/; // that is no praise
// { voice: false, light: true }
export function heardIn(words) {
  const found = {};
  for (const part of String(words ?? '').toLowerCase().replace(/[\u2018\u2019]/g, '\'').replace(/\b(looks?|looked|sounds?|sounded|feels?|felt|just|is|was) like\b/g, '$1').split(/[.,;:!?()\n]+|\s(?:but|and|although|though|while|except|also)\s/)) {
    const good = BAD.test(part) ? false : GOOD.test(part) && !WISH.test(part) ? true : null;
    if (good === null) continue;
    for (const [id, about] of Object.entries(ABOUT)) if (about.test(part)) found[id] ??= good;
  }
  return found;
}

const measuring = new Set();
export const measured = () => Promise.all([...measuring]);
// Writes down what a video is like, as soon as somebody has said something about it. Later its settings may change, or the video is deleted.
export function writeLikeness(project, film) {
  const had = one('SELECT id, traits FROM likeness WHERE project = ? AND file = ?', project.id, film.file);
  if (had) return had.id;
  const id = add('likeness', { at: now(), project: project.id, file: film.file, mode: kindIn(project), title: project.title, traits: likenessOf(project, film) });
  const file = path.join(store.projectDir(project.id), 'exports', path.basename(film.file));
  const work = lightOf(file).then((light) => { const row = light && one('SELECT traits FROM likeness WHERE id = ?', id); if (row) edit('likeness', id, { traits: { ...row.traits, light: light.is } }); }).catch((err) => console.error(err)).finally(() => measuring.delete(work));
  measuring.add(work);
  return id;
}
// Videos that somebody judged before there was a taste, or whose light was never measured because the app was closed.
export function catchUp() {
  if (!isThere()) return;
  for (const { project: id, file } of all("SELECT DISTINCT project, file FROM feedback WHERE kind IN ('thumb', 'rating', 'part') AND file IS NOT NULL AND NOT EXISTS (SELECT 1 FROM likeness l WHERE l.project = feedback.project AND l.file = feedback.file)")) {
    const project = store.getProject(id);
    const film = project?.exports?.find((x) => x.file === file);
    if (film) writeLikeness(project, film);
  }
}

// ---------- What speaks for what ----------
// A thumb or a number for a whole video says a little about each of the ten, and a press for one of them says a lot about that one.
const [WHOLE, HEARD, PART] = [0.35, 0.7, 1];
const opinion = ({ liked, rating }) => (rating != null ? (rating - 1) / 9 : liked === null ? null : liked ? 1 : 0);
const verdict = (o) => (o === null ? null : o >= 0.6 ? true : o < 0.45 ? false : null);
// Which of the ten something else that is asked about a video belongs to: the beginning is a part of the story.
const ALSO = { story: ['hook'], realism: ['look'], light: ['look'] };
// The thing that an experiment varied, and what the version was in it.
const VARIED = {
  camera: ({ change: c }, p, film) => ({ camera: c.camera ? (c.camera === 'still' ? 'still' : /follow|pan|tilt/.test(c.camera) ? 'along' : 'moves') : ASPECTS.camera.of(p, film) }),
  pace: ({ change: c }) => ({ pace: c.cut < 0 ? 'quick' : c.cut > 0 ? 'calm' : 'middle' }),
  length: (v, p, film) => ({ pace: ASPECTS.pace.of(p, film) }),
  style: (v, p) => ({ look: ASPECTS.look.of(p), realism: ASPECTS.realism.of(p) }),
  voice: ({ label }) => ({ voice: label }),
  hook: (v, p) => ({ story: { opening: traitsOf({ mode: p.setup?.base ?? p.mode, lines: spoken(p) })?.opening } }),
  ending: (v, p) => { const t = traitsOf({ mode: p.setup?.base ?? p.mode, lines: spoken(p) }) ?? {}; return { story: { end: t.end, last: t.last } }; },
};
// Everything that somebody has said until now: [{ aspect, mode, choice, liked, weight, from, title, project }]. For the story choice is its traits.
export function evidence() {
  if (!isThere()) return [];
  const list = [];
  for (const row of all('SELECT * FROM likeness WHERE off = 0 ORDER BY at')) {
    const said = saidAbout(row.project, row.file);
    const whole = verdict(opinion(said));
    for (const aspect of IDS) {
      const choice = row.traits[aspect];
      if (!choice) continue;
      const part = [aspect, ...(ALSO[aspect] ?? [])].find((id) => typeof said.parts[id] === 'boolean');
      const liked = part ? said.parts[part] : whole;
      if (liked !== null) list.push({ aspect, mode: row.mode, choice, liked, weight: !part ? WHOLE : said.heard.includes(part) ? HEARD : PART, from: part ? 'part' : 'video', title: row.title, project: row.project });
    }
  }
  for (const x of all("SELECT id, title, wants, variable, mine FROM experiments WHERE state = 'done' AND mine IS NOT NULL ORDER BY at")) {
    if (x.mine === NONE || !VARIED[x.variable]) continue;
    for (const v of all('SELECT * FROM versions WHERE experiment = ? AND error IS NULL', x.id)) {
      const project = store.getProject(v.project ?? '');
      const film = project?.exports?.find((f) => f.film && !f.preview);
      if (!film) continue;
      for (const [aspect, choice] of Object.entries(VARIED[x.variable](v, project, film))) if (choice) list.push({ aspect, mode: x.wants?.mode && x.wants.mode !== 'composite' ? x.wants.mode : kindIn(project), choice, liked: v.id === x.mine, weight: PART, from: 'lab', title: x.title, project: project.id });
    }
  }
  return list;
}

// ---------- What the app believes ----------
export const statedFor = (mode) => (isThere() ? Object.fromEntries(all('SELECT aspect, choice FROM taste WHERE mode = ?', mode).map((r) => [r.aspect, r.choice])) : {});
// What somebody says themselves about one kind of video. choice: null takes it back.
export function state(mode, aspect, choice) {
  if (!Object.hasOwn(MODES, mode) || !Object.hasOwn(ASPECTS, aspect) || aspect === 'story') throw fail('That can\'t be chosen.');
  if (choice !== null && !choicesFor(aspect, mode).some((c) => c.id === choice)) throw fail('That can\'t be chosen for this kind of video.');
  change('DELETE FROM taste WHERE mode = ? AND aspect = ?', mode, aspect);
  if (choice !== null) add('taste', { at: now(), mode, aspect, choice });
}
// A video that should not count, because it was only a test, or liked for something else.
export const countVideo = (project, file, on) => { if (!one('SELECT id FROM likeness WHERE project = ? AND file = ?', project, file)) throw fail('That video was not judged.', 404); change('UPDATE likeness SET off = ? WHERE project = ? AND file = ?', on ? 0 : 1, project, file); };

// Which ones there are to choose from in one kind of video: [{ id, says }].
export function choicesFor(aspect, mode) {
  const base = modeOf(mode);
  if (aspect === 'look') return (base?.looks ?? []).length > 1 ? looksFor(base).map((id) => ({ id, says: LOOKS[id].label })) : [];
  if (aspect === 'voice') return []; // chosen by ear in the window for the voices
  if (aspect === 'realism') { const there = new Set((base?.looks ?? []).map((look) => ASPECTS.realism.of({ options: { look } }))); return there.size > 1 ? ASPECTS.realism.choices.filter((c) => there.has(c.id)) : []; }
  if (aspect === 'camera' && (base?.options?.firstPerson || mode === 'town')) return [];
  if (['people', 'feeling', 'light', 'movement'].includes(aspect) && mode === 'town') return [];
  if (['people', 'light', 'pace', 'story'].includes(aspect) && mode === 'scenes') return []; // whoever plays is somebody's own, and the scenes say the rest
  if (aspect === 'movement') return [];
  return ASPECTS[aspect].choices ?? [];
}
// how: 'said' by somebody themselves, 'counted' when it is clear, 'hint' when it is only a first sign, 'open' when nobody knows. against: what
// they did not like. never: what they did not like so often that the app stops making it.
const [HINT, FIRM] = [0.6, 2]; // two words about whole videos, and two presses for this one thing
export function believe(aspect, mode, { from = evidence(), stated = statedFor(mode) } = {}) {
  const mine = from.filter((e) => e.aspect === aspect && e.mode === mode);
  const { all: counted, best, next } = whatWorked(mine);
  const weigh = (choice, liked) => mine.filter((e) => e.choice === choice && e.liked === liked).reduce((n, e) => n + e.weight, 0);
  const known = counted.map((c) => ({ ...c, good: weigh(c.choice, true), bad: weigh(c.choice, false) }));
  const against = (least) => known.filter((c) => c.bad >= least && c.bad > c.good * 2 && c.choice !== choice).map((c) => c.choice);
  const said = stated[aspect] ?? null;
  const hint = known.filter((c) => c.good >= HINT && c.good > c.bad * 2).sort((a, b) => b.good - b.bad - (a.good - a.bad))[0]?.choice ?? null;
  const choice = said ?? best ?? hint;
  return { aspect, choice, how: said ? 'said' : best ? 'counted' : hint ? 'hint' : 'open', next: said ? null : next, against: against(HINT), never: against(FIRM), known };
}
// How often somebody called one of the ten good or bad itself, whatever the videos were like in it.
export function called(aspect, mode, from = evidence()) {
  const mine = from.filter((e) => e.aspect === aspect && e.mode === mode && e.from === 'part');
  return { good: mine.filter((e) => e.liked).length, bad: mine.filter((e) => !e.liked).length };
}
const storyOf = (mode, from) => likedTraits(from.filter((e) => e.aspect === 'story' && e.mode === mode).map(({ liked, weight, choice }) => ({ liked, weight, traits: choice })));

// ---------- What is done with it ----------
// Whoever has written about it in the idea decides that themselves.
const NAMED = { light: /\b(night|dark\w*|rain\w*|storm\w*|snow\w*|fog\w*|moon\w*|sun\w*|evening|morning|noon|dusk|dawn|lamps?|candles?|light\w*)\b/i, camera: /\b(camera|zoom\w*|drone|close-?ups?)\b/i };
const WHY = { said: 'You said so', counted: 'You liked it more often than the others', hint: 'Only a first sign, from few videos' };
const upper = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;
// For a new video of one kind: { options, how, wishes, main, because }. options are settings that nobody has to choose any more, and how says for each
// of them how sure that is. wishes are lines for the writer, at most four. main is whether its main character should be a person, an animal or a thing, for whoever thinks up the idea. What somebody
// said themselves comes first. A first sign is enough for what is easy to see and easy to change, and never for what the writer is told.
export function tasteFor(mode, { idea = '', from = evidence() } = {}) {
  const [options, how, wishes, because] = [{}, {}, [], []];
  if (!isThere() || !Object.hasOwn(MODES, mode)) return { options, how, wishes, main: null, because };
  const stated = statedFor(mode);
  const of = (aspect) => believe(aspect, mode, { from, stated });
  const say = ({ aspect, how }, text) => because.push({ aspect, name: ASPECTS[aspect].name, how, text });
  const sure = (b) => ['said', 'counted'].includes(b.how);
  // The look. One that somebody did not like again and again is left out, and then the first other one that they have nothing against takes its place.
  const looks = choicesFor('look', mode).map((c) => c.id);
  const real = (id) => ASPECTS.realism.of({ options: { look: id } });
  const [look, realism] = [of('look'), of('realism')];
  const usual = modeOf(mode).options?.look;
  const may = (id) => !look.never.includes(id) && !realism.never.includes(real(id)) && (!sure(realism) || real(id) === realism.choice);
  if (looks.includes(look.choice) && (look.how === 'said' || may(look.choice))) { options.look = look.choice; how.look = look.how; say(look, `${upper(inWords('look', look.choice))}. ${WHY[look.how]}.`); } else if (looks.length > 1 && usual && !may(usual)) {
    const other = looks.find(may);
    if (other) { options.look = other; how.look = 'counted'; say(sure(realism) ? realism : { aspect: 'look', how: 'counted' }, `${upper(inWords('look', other))}, because ${sure(realism) ? `you like ${inWords('realism', realism.choice)}` : `you did not like ${inWords('look', usual)} again and again`}.`); }
  }
  const pace = of('pace');
  if (choicesFor('pace', mode).length && ['quick', 'calm'].includes(pace.choice)) { options.pace = pace.choice; how.pace = pace.how; say(pace, `${upper(inWords('pace', pace.choice))}. ${WHY[pace.how]}.`); }
  const told = ['feeling', 'light', 'camera'].filter((aspect) => choicesFor(aspect, mode).length && !NAMED[aspect]?.test(idea)).map((aspect) => ({ b: of(aspect), wish: choiceOf(aspect, of(aspect).choice)?.wish }))
    .filter(({ b, wish }) => wish && sure(b)).map(({ b, wish }) => ({ b, wish, text: `${upper(inWords(b.aspect, b.choice))}. ${WHY[b.how]}.` }));
  for (const [aspect, { bad }] of Object.entries(ASPECTS)) { const c = bad && called(aspect, mode, from); if (c && c.bad >= 2 && c.bad > c.good) told.push({ b: { aspect, how: 'counted' }, wish: bad.wish, text: `${bad.says}.` }); }
  for (const t of storyOf(mode, from)) if (t.wish) told.push({ b: { aspect: 'story', how: 'counted' }, wish: t.wish, text: t.says });
  for (const { b, wish, text } of told.sort((a, b) => (b.b.how === 'said') - (a.b.how === 'said')).slice(0, 4)) { wishes.push(wish); say(b, text); }
  const people = of('people');
  const main = choicesFor('people', mode).length && sure(people) ? people.choice : null;
  if (main) say(people, `${upper(inWords('people', main))}. ${WHY[people.how]}.`);
  return { options, how, wishes, main, because };
}
// Whether the main character of an idea is a person, an animal or a thing.
export const mainIn = (text) => { const kind = kindOf(text); return kind === 'person' ? 'person' : kind && kind !== 'robot' ? 'animal' : 'thing'; };
// Which things an experiment can still find something out about, the least known first.
const TELLS = { pace: 'pace', camera: 'camera', hook: 'story' };
export function leastKnown(mode, variables = Object.keys(TELLS)) {
  const from = evidence().filter((e) => e.mode === mode);
  const settled = (v) => (TELLS[v] === 'story' ? !!storyOf(mode, from).find((t) => t.id === 'opening')?.best : ['said', 'counted'].includes(believe(TELLS[v], mode, { from }).how));
  const known = (v) => from.filter((e) => e.aspect === TELLS[v]).reduce((n, e) => n + e.weight, 0);
  return variables.filter((v) => !TELLS[v] || !settled(v)).sort((a, b) => (TELLS[a] ? known(a) : 0) - (TELLS[b] ? known(b) : 0));
}
// Which of two versions of an experiment is more like what somebody liked before: { aspect, by, chose, weight, why }, or null when nobody knows. How
// often that was right counts from then on, like for every other vote, see lab/compare.js.
export function tasteVote(variable, mode, one, two, { from = evidence() } = {}) {
  if (!VARIED[variable]) return null;
  const stated = statedFor(mode);
  const like = (v) => { const project = store.getProject(v.project ?? ''); const film = project?.exports?.find((x) => x.film && !x.preview); return film ? VARIED[variable](v, project, film) : {}; };
  const flat = (is) => Object.entries(is).flatMap(([aspect, choice]) => (aspect === 'story' ? Object.entries(choice).filter(([, c]) => c).map(([trait, c]) => ({ aspect, trait, choice: c })) : choice ? [{ aspect, choice }] : []));
  const liked = ({ aspect, trait, choice }) => {
    if (stated[aspect]) return { share: stated[aspect] === choice ? 1 : 0, of: Infinity };
    const mine = from.filter((e) => e.aspect === aspect && e.mode === mode && (trait ? e.choice[trait] : e.choice) === choice);
    const [good, of] = [mine.filter((e) => e.liked).reduce((n, e) => n + e.weight, 0), mine.reduce((n, e) => n + e.weight, 0)];
    return { share: (good + 1) / (of + 2), of };
  };
  const others = flat(like(two));
  for (const a of flat(like(one))) {
    const b = others.find((o) => o.aspect === a.aspect && o.trait === a.trait);
    if (!b || b.choice === a.choice) continue;
    const [x, y] = [liked(a), liked(b)];
    if (Math.max(x.of, y.of) < 1 || Math.abs(x.share - y.share) < 0.15) continue;
    const [best, id] = x.share > y.share ? [a, one.id] : [b, two.id];
    return { aspect: 'taste', by: 'taste', chose: id, weight: Math.min(1, Math.abs(x.share - y.share) * 1.5), why: `It is more like what you liked before: ${best.trait ? best.choice : inWords(best.aspect, best.choice)}.` };
  }
  return null;
}

// For the text for Claude: one line for each kind of video of which something is known.
export function tasteLines() {
  const from = evidence();
  return Object.keys(MODES).flatMap((mode) => {
    const stated = statedFor(mode);
    const known = [...IDS.filter((id) => id !== 'story').map((id) => believe(id, mode, { from, stated })).filter((b) => b.choice).map((b) => `${inWords(b.aspect, b.choice)} (${HOW[b.how].toLowerCase()})`), ...storyOf(mode, from).filter((t) => t.best).map((t) => t.says)];
    return known.length ? [`  ${MODES[mode].name}: ${known.join(', ')}`] : [];
  });
}

// ---------- For the page ----------
const HOW = { said: 'You said so', counted: 'Counted', hint: 'A first sign', open: 'Not known yet' };
export function describeTaste(wanted = null) {
  const from = evidence();
  const seen = Object.keys(MODES).map((id) => ({ id, name: MODES[id].name, judged: isThere() ? one('SELECT count(*) AS n FROM likeness WHERE mode = ?', id).n : 0, stated: Object.keys(statedFor(id)).length }));
  const mode = Object.hasOwn(MODES, wanted ?? '') ? wanted : [...seen].sort((a, b) => b.judged + b.stated - a.judged - a.stated)[0]?.id ?? 'cartoon';
  const stated = statedFor(mode);
  const uses = tasteFor(mode, { from });
  const aspects = IDS.map((id) => {
    const { name, before = null } = ASPECTS[id];
    const used = uses.because.filter((b) => b.aspect === id).map((b) => b.text);
    const more = { id, name, used, before: before && { said: before[0], does: before[1] }, called: called(id, mode, from) };
    if (id === 'story') {
      const traits = storyOf(mode, from);
      return { ...more, how: traits.some((t) => t.best) ? 'counted' : 'open', state: HOW[traits.some((t) => t.best) ? 'counted' : 'open'], says: traits.filter((t) => t.best).map((t) => t.says), known: traits.map((t) => ({ name: t.name, text: t.all.map(({ choice, liked, of }) => `${choice} (liked ${liked} of ${of})`).join(', ') })), choices: [] };
    }
    const b = believe(id, mode, { from, stated });
    return {
      ...more, how: b.how, state: HOW[b.how], choice: b.choice,
      says: [
        b.choice && b.how !== 'said' && `You ${b.how === 'counted' ? 'like' : 'seem to like'} ${inWords(id, b.choice)}.`,
        ...b.against.map((c) => `You did not like ${inWords(id, c)}.`),
      ].filter(Boolean),
      known: b.known.map(({ choice, liked, of }) => ({ name: inWords(id, choice), text: `liked ${liked} of ${of}` })),
      choices: choicesFor(id, mode).map(({ id: choice, says }) => ({ id: choice, says, on: stated[id] === choice, believed: b.choice === choice })),
    };
  });
  const examples = isThere() ? all('SELECT * FROM likeness WHERE mode = ? ORDER BY at DESC', mode).flatMap((row) => {
    const said = saidAbout(row.project, row.file);
    const liked = verdict(opinion(said));
    const project = store.getProject(row.project);
    const film = project?.exports?.find((x) => x.file === row.file);
    const picture = project?.scenes?.[0] && currentPicture(project, project.scenes[0])?.file;
    return liked === null && !Object.keys(said.parts).length ? [] : [{ project: row.project, file: row.file, title: row.title, at: row.at, liked, rating: said.rating, words: said.words, parts: said.parts, on: !row.off, url: film?.url ?? null, picture: picture ? `/files/${row.project}/media/${path.basename(picture)}` : null, is: IDS.filter((id) => id !== 'story' && row.traits[id]).map((id) => ({ id, says: inWords(id, row.traits[id]) })) }];
  }) : [];
  return { mode, kinds: seen, aspects, liked: examples.filter((e) => e.liked === true), rejected: examples.filter((e) => e.liked === false), mixed: examples.filter((e) => e.liked === null), judged: examples.length, wishes: uses.wishes };
}
