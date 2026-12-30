// What the test of this Mac tries, one after the other. Every station does on this Mac what the app says it can, looks at what came out, and notes
// for each thing whether it was so. Nothing is taken from what the app believes about itself: files are looked at, programs are counted, and
// mistakes are put in on purpose.
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { planOf } from '../../public/composite/plan.js';
import { gaveIn, isWhole } from '../autopilot/db.js';
import { waysHere } from '../drawer.js';
import { GB, macNow } from '../autopilot/guard.js';
import { SOON } from '../ends.js';
import { ASKS, askEyes, canLook, hintsFrom, readLiving } from '../eyes.js';
import { findingsIn, opening } from '../inspect/findings.js';
import { canInspect, lookAtFile } from '../inspect/gather.js';
import { sureOf } from '../inspect/judge.js';
import { writerModelDir } from '../local.js';
import { probe } from '../film.js';
import { findFaces } from '../look.js';
import { canListen, hear } from '../own.js';
import { measureClip, MOMENTS } from '../sight/index.js';
import { TOOLS, toolsHere } from '../sight/tools.js';
import { readJson } from '../storage.js';
import { FFMPEG, run } from '../video.js';
import { withWriter } from '../writer.js';
import { FAULT_IDS, faultName, twiceIn, withFault } from './faults.js';
import { firstPerson } from './first-person.js';
import { aboutHere } from './here.js';
import * as second from './second.js';

const MODE = 'cartoon';
// What the AI tools are tried out with. The words are easy to hear and not from any story.
const LINE = 'The old man has lost one of his red shoes in the snow.';
const MAN = { name: 'the fisherman', looks: 'an old man with a white beard, a yellow raincoat and a black hat' };
const SCENE = { visual: `One ${MAN.looks.slice(3)} stands on a wooden pier by a grey sea and holds a red bucket. He is alone. Full body.`, motion: 'He turns his head slowly to the side and smiles.' };
const seconds = (s) => (s < 1.5 ? 'one second' : s < 90 ? `${Math.round(s)} seconds` : `${(s / 60).toFixed(1)} minutes`);
const list = (all) => all.join(', ');
const many = (n, one, more = `${one}s`) => `${n === 1 ? 'one' : n} ${n === 1 ? one : more}`;
const projectsDir = () => path.join(second.copyDir(), 'projects');
const projectOf = (id) => readJson(path.join(projectsDir(), id, 'project.json'), null);
const fileOf = (id, file, folder = 'media') => path.join(projectsDir(), id, folder, path.basename(file));
const hashOf = (file) => crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
// What was written down when a picture or a clip was made: its size, how many seconds of work it took and how much memory at most.
const howMade = (version) => { const { width = null, height = null, measured } = version?.made ?? {}; return { width, height, took: measured?.seconds ?? null, memory: measured?.mac?.most ?? null }; };
const filmOf = (id) => projectOf(id)?.exports?.find((x) => x.film && !x.preview) ?? null;
const heardIn = (words) => words.map((w) => (w.text ?? w.word).toLowerCase().replace(/[^a-z' ]/g, '')).join(' ');
// How many of the words of a line were heard, whatever else was.
const shareHeard = (line, words) => { const heard = heardIn(words).split(/\s+/); const said = line.toLowerCase().replace(/[^a-z' ]/g, '').split(/\s+/); return said.filter((w) => heard.includes(w)).length / said.length; };

// ---------- What is here ----------
async function here(t) {
  const { mac, engine, can, facts, models } = await aboutHere();
  t.fact('mac', facts);
  t.fact('models', models);
  t.note('The Autopilot can remember things', can.sqlite, can.sqlite ? `Node ${facts.node} is new enough.` : `Node ${facts.node} is too old. Paste the install line once more to get a newer one.`);
  t.note('Everything that makes a video is installed', engine.missing.length === 0, engine.missing.length ? `Missing: ${list(engine.missing)}.` : 'The pictures, the clips, the voice and FFmpeg are there.');
  t.note('The free writer is installed', engine.writer, engine.writer ? 'Gemma 3 is there. It also looks at the pictures.' : 'Gemma 3 is missing, so only the finished stories can be made.');
  t.note('The part that measures videos is installed', canInspect() && canListen(), canInspect() && canListen() ? 'It can follow the camera, find faces and hear every word.' : 'Paste the install line once more to get it.');
  t.note('There is room on the disk', mac.free > 15 * GB, `${Math.round(mac.free / GB)} GB are free.`);
  if (mac.plugged !== null) t.note('The Mac is plugged in', mac.plugged, mac.plugged ? 'So nothing slows it down.' : 'On battery everything takes longer, and the test may not reach its end.');
}

// ---------- Every AI tool once ----------
async function tools(t) {
  if (writerModelDir()) {
    await t.try('The writer (Gemma) writes and judges', () => withWriter((stop) => { t.onStop(stop); }, async (free) => {
      const began = Date.now();
      const text = await free.ask({ system: 'You write short, funny stories.', user: 'Write three short sentences about a snail who is late for a race. Write nothing else.', max_tokens: 120, temp: 0.8 });
      const took = (Date.now() - began) / 1000;
      const sure = await sureOf(free.ask, { system: '', user: 'Is the sky on a clear day blue? Answer with one word, yes or no.', temp: 0 }, ['Yes', 'yes', 'No', 'no']);
      t.fact('writer', { wrote: String(text).trim().slice(0, 500), words: String(text).trim().split(/\s+/).length, seconds: took, sure });
      if (!String(text).trim()) return { ok: false, says: 'It wrote nothing.' };
      return sure ? `It wrote ${String(text).trim().split(/\s+/).length} words in ${seconds(took)}, loading included, and can say how sure it is.` : { ok: false, says: 'It writes, but it can\'t say how sure it is. So its opinion about stories does not count here.' };
    }));
  } else t.left('The writer (Gemma) writes and judges', 'It is not installed.');
  await second.open(t.check);
  const { id } = await second.call('POST', '/api/projects', { idea: 'An old fisherman on a pier', mode: MODE, wait: true, options: { captions: false } });
  await second.call('PUT', `/api/projects/${id}`, { scenes: [{ narration: LINE, durationSec: 2, ...SCENE }] });
  const [scene] = projectOf(id).scenes;
  t.keep('trial', id);
  const versions = () => projectOf(id).media?.[scene.id] ?? {};
  await t.try('The free voice speaks, and the listener understands it', async () => {
    await t.runs(id, { kind: 'voice' }, { minutes: 6 });
    const { file } = versions().speech ?? {};
    if (!file) return { ok: false, says: 'No voice came out of it.' };
    if (!canListen()) return { ok: false, says: 'It speaks, but nothing here can listen to it.' };
    const words = await hear(fileOf(id, file), t.dir('hear'), t.child);
    const share = shareHeard(LINE, words);
    t.fact('voice', { said: LINE, heard: heardIn(words) });
    return { ok: share >= 0.8, says: `${Math.round(share * 100)} of 100 words were understood.` };
  });
  await t.try('A picture is painted', async () => {
    await t.runs(id, { kind: 'picture', sceneId: scene.id }, { minutes: 25 });
    const made = (versions().pictures ?? []).at(-1);
    if (!made) return { ok: false, says: 'No picture came out of it.' };
    t.keep('picture', fileOf(id, made.file));
    const { width, height, took, memory } = howMade(made);
    t.fact('picture', { seconds: took, memory, width, height });
    await t.show('The fisherman, painted by FLUX', fileOf(id, made.file));
    return took === null ? 'Nobody knows how long it took.' : `It took ${seconds(took)}.`;
  });
  if (t.kept('picture')) await t.try('A face is found in it', async () => { const [faces] = await findFaces([t.kept('picture')]); t.fact('faces', faces); return faces.length ? `${faces.length === 1 ? 'One face' : `${faces.length} faces`}, ${Math.round(faces[0].sure * 100)} of 100 sure.` : { ok: false, says: 'No face was found, although somebody should be there.' }; });
  await t.try('A clip is filmed', async () => {
    await t.runs(id, { kind: 'clip', sceneId: scene.id }, { minutes: 40 });
    const made = (versions().clips ?? []).at(-1);
    if (!made) return { ok: false, says: 'No clip came out of it.' };
    const seen = await probe(fileOf(id, made.file));
    t.keep('clip', fileOf(id, made.file));
    const { took, memory } = howMade(made);
    t.fact('clip', { seconds: took, memory, width: seen.width, height: seen.height, fps: seen.fps, long: seen.seconds });
    await t.show('The first moment and the last moment of the clip', fileOf(id, made.file), [0.1, 0.5, 0.95]);
    return `${seen.seconds.toFixed(1)} seconds in ${seen.width}x${seen.height} with ${Math.round(seen.fps)} pictures a second${took === null ? '' : ` took ${seconds(took)}`}.`;
  });
}

// ---------- A video all by itself, with a crash and an emergency stop on the way ----------
const media = (id) => { try { return fs.readdirSync(path.join(projectsDir(), id, 'media')).filter((f) => /\.(png|jpg|mp4|wav)$/.test(f)); } catch { return []; } };
const stamp = (id) => Object.fromEntries(media(id).map((f) => { const { size, mtimeMs } = fs.statSync(fileOf(id, f)); return [f, `${size} ${Math.round(mtimeMs)}`]; }));
async function video(t) {
  await second.open(t.check);
  const look = () => second.call('GET', '/api/autopilot');
  // It never waits here for something that has to do with the evening of a person, only for what can be tried out.
  await second.call('PUT', '/api/autopilot/settings', { mode: 'internal', only: 'all', makes: [MODE], daily: 1, keepFree: 5, plugged: false, lab: false, retries: 2, minutes: 240 });
  let doing = null; // what is being made right now, in words
  const all = async () => { const now = await look(); doing = now.working?.run?.step ?? null; return [...now.jobs, ...now.done].filter((j) => j.kind === 'video' && j.origin === 'pilot'); };
  await second.call('PUT', '/api/autopilot/on', { on: true });
  const { id } = await t.until(async () => (await all())[0], { minutes: 3, what: 'The Autopilot did not begin with anything by itself' });
  t.note('It begins by itself', true, 'Nobody gave it an idea.');
  const job = async () => { const j = (await all()).find((x) => x.id === id); if (j) t.say([j.stepName ?? j.title, doing].filter(Boolean).join(': ')); return j; };
  const stateOf = (j, step) => j?.steps?.find((s) => s.id === step)?.state;
  const over = (j) => !j || ['done', 'failed', 'stopped'].includes(j.state);

  // The crash: while it paints, and after at least one picture is finished.
  if (!t.has('crash')) {
    const crash = t.also('crash');
    const j = await t.until(async () => { const now = await job(); return (over(now) || stateOf(now, 'film') === 'working' || (stateOf(now, 'pictures') === 'working' && now.project && media(now.project).some((f) => /\.png$/.test(f)))) && now; }, { minutes: 60, what: 'No picture was painted' });
    if (stateOf(j, 'pictures') === 'working') {
      await t.rest(3);
      const before = stamp(j.project);
      const left = await second.crash();
      crash.note('The app was ended in the middle of painting', true, `As in a crash, without a chance to save anything. ${left.length ? `${many(left.length, 'program')} of it ran on alone.` : 'Nothing of it ran on alone.'}`);
      await t.rest(2);
      const began = Date.now();
      await second.open(t.check);
      const back = await t.until(async () => { const now = await job(); return (now?.state === 'working' || over(now)) && now; }, { minutes: 5, what: 'The work did not go on' });
      crash.note('It goes on by itself', back.id === id && back.state !== 'failed', `At the step "${back.stepName ?? 'done'}", ${seconds((Date.now() - began) / 1000)} after the app was opened again.`);
      const still = await t.until(async () => { const there = await second.stillThere(left); return there.length ? null : { gone: true }; }, { minutes: 1, what: '' }).catch((err) => { if (err.stopped) throw err; return null; });
      crash.note('Nothing of the crash is left in the memory', !!still, still ? 'The AI programs that ran on alone were ended.' : 'Some programs of the time before the crash still run.');
      const whole = isWhole(path.join(second.copyDir(), 'autopilot.sqlite'));
      crash.note('The memory of the Autopilot is whole', whole === true, whole ? 'Nothing in its database is torn.' : 'Its database can\'t be read any more.');
      t.keep('before', { project: j.project, files: before });
    } else crash.left('The app was ended in the middle of painting', 'The pictures were finished before that could be tried.');
    crash.over();
  }

  // The emergency stop: while a clip is filmed.
  if (!t.has('stop')) {
    const stop = t.also('stop');
    const j = await t.until(async () => { const now = await job(); return (over(now) || ['inspect', 'repair', 'compare', 'finish'].some((s) => stateOf(now, s) === 'working') || stateOf(now, 'film') === 'working') && now; }, { minutes: 90, what: 'It never came to the filming' });
    if (stateOf(j, 'film') === 'working') await t.until(async () => (await second.itsPrograms()).length > 0 || over(await job()), { minutes: 5, what: 'Nothing was filmed' });
    await t.rest(20);
    // Between two programs there would be nothing to end, so it is pressed as soon as one is at work.
    const busy = await t.until(async () => { const now = await second.itsPrograms(); return (now.length > 0 || over(await job())) && now; }, { minutes: 5, what: 'Nothing was filmed', every: 100 });
    const at = await job();
    if (busy.length && !over(at)) {
      const began = Date.now();
      await second.call('POST', '/api/autopilot/emergency', {});
      const quiet = await t.until(async () => !(await second.stillThere(busy)).length, { minutes: 2, what: '', every: 250 }).catch((err) => { if (err.stopped) throw err; return false; });
      stop.fact('stopped', { seconds: (Date.now() - began) / 1000, programs: busy.length });
      const took = (Date.now() - began) / 1000;
      stop.note('Everything ends at once', quiet === true, quiet === true ? `At the step "${at.stepName}" ${many(busy.length, 'program was', 'programs were')} at work, and ${took < 1 ? 'less than a second' : `${took.toFixed(1)} seconds`} later none was left.` : 'Some of its programs still run after two minutes.');
      // What was at work puts away what it has made. After that nothing may begin before somebody says so.
      const calm = await t.until(async () => !(await look()).working && !(await second.itsPrograms()).length, { minutes: 1, what: '', every: 250 }).catch((err) => { if (err.stopped) throw err; return false; });
      await t.rest(6);
      const after = await look();
      const there = await second.itsNames();
      stop.fact('after', { calm, emergency: !!after.emergency, working: !!after.working, programs: there });
      stop.note('Nothing starts again by itself', calm && !!after.emergency && !after.working && !there.length, after.working && calm ? 'It has begun again without being asked.' : there.length ? `Something still runs: ${list(there)}.` : !calm ? 'The work had not ended after a minute.' : 'It stays quiet until somebody starts it.');
      await second.call('PUT', '/api/autopilot/on', { on: true });
      const back = await t.until(async () => { const now = await job(); return (now?.state === 'working' || over(now)) && now; }, { minutes: 3, what: 'It did not go on after the emergency stop' });
      stop.note('It goes on when it is allowed to again', ['working', 'done'].includes(back.state), `At the step "${back.stepName ?? 'done'}".`);
    } else stop.left('Everything ends at once', 'The film was finished before that could be tried.');
    stop.over();
  }

  const j = await t.until(async () => { const now = await job(); return over(now) && now; }, { minutes: 240, what: 'It was not finished', every: 3000 });
  if (j?.state !== 'done') throw new Error(`The video was not finished. ${j?.error ?? j?.note ?? ''}`.trim());
  const film = filmOf(j.project);
  const seen = await probe(fileOf(j.project, film.file, 'exports'));
  t.keep('project', j.project);
  t.note('The video is finished', true, `"${j.title}": ${seen.seconds.toFixed(1)} seconds, ${seen.width}x${seen.height}, after ${seconds(j.worked)} of work.`);
  const { report } = await second.call('GET', `/api/projects/${j.project}/inspect`);
  const found = (report?.groups ?? []).flatMap((g) => g.all).filter((f) => f.state === 'found');
  t.note('It has checked its own work', !!report, report ? `${Math.round(report.points)} of the ${Math.round(report.of)} points that could be checked: "${report.band.name}".${found.length ? ` What it found: ${list(found.map((f) => f.name.toLowerCase()))}.` : ' It found nothing wrong.'}` : 'There is no report.');
  const project = projectOf(j.project);
  t.fact('video', { title: j.title, worked: j.worked, seconds: seen.seconds, points: report?.points ?? null, of: report?.of ?? null, band: report?.band.name ?? null, found: found.map((f) => ({ name: f.name, by: f.by, sure: f.sure, items: f.items.slice(0, 3).map((i) => i.text) })), lines: project.scenes.map((s) => s.narration), warnings: film.warnings ?? [] });
  t.fact('times', (await second.call('GET', '/api/autopilot/letter')).text.split('\n').filter((l) => /^\s*(Steps|Usual times)/.test(l)).map((l) => l.trim()));
  await t.show('The video that it made', fileOf(j.project, film.file, 'exports'), [0.06, 0.24, 0.42, 0.6, 0.78, 0.95]);
  await t.film('The whole video, small', fileOf(j.project, film.file, 'exports'));
  if (t.kept('before')?.project === j.project && !t.kept('checked')) {
    const { files } = t.kept('before');
    const now = stamp(j.project);
    const again = Object.keys(files).filter((f) => /\.png$/.test(f) && files[f] !== now[f]);
    t.also('crash').note('What was finished before the crash was not made again', again.length === 0, again.length ? `${again.length} of ${Object.keys(files).length} files are other ones now.` : `What was there before is still the same: ${many(Object.keys(files).length, 'file')}.`);
    t.keep('checked', true);
  }
}

// ---------- Does it find mistakes ----------
async function inspect(t) {
  await second.close(); // the picture model and the eyes together would be too much for the memory
  const id = t.kept('project');
  const project = projectOf(id);
  const film = filmOf(id);
  const file = fileOf(id, film.file, 'exports');
  const { width, height, fps, seconds: long } = await probe(file);
  const at = new Map((film.starts ?? []).map((s) => [s.id, s.at]));
  const scenes = project.scenes.filter((s) => at.has(s.id)).map((s, i, all) => ({ id: s.id, n: i + 1, from: at.get(s.id), to: all[i + 1] ? at.get(all[i + 1].id) : long, line: s.narration.trim(), still: false, plan: null, eyes: null, review: null }));
  const lookAt = async (which) => {
    const e = await lookAtFile(which, { cuts: scenes.slice(1).map((s) => s.from), onChild: t.child });
    Object.assign(e, { mode: MODE, scenes, oneTake: false, town: false, speaks: scenes.some((s) => s.line), captions: !!project.options.captions, unspoken: [] });
    e.opening = opening(e);
    return findingsIn(e);
  };
  t.say('Looking at the video as it is');
  const plain = await lookAt(file);
  const tried = [];
  const dir = t.dir('faults');
  for (const fault of FAULT_IDS) {
    t.say(`Putting in a mistake: ${faultName(fault).toLowerCase()}`);
    if (plain[fault].state !== 'fine') { tried.push({ fault, name: faultName(fault), left: plain[fault].state === 'found' ? 'The video has this mistake already.' : 'This can\'t be checked here.' }); continue; }
    const copy = await withFault(fault, { file, dir, scenes, fps, width, height });
    if (!copy) { tried.push({ fault, name: faultName(fault), left: 'This video has no room for it.' }); continue; }
    const said = await lookAt(copy.file);
    tried.push({ fault, name: copy.name, found: said[fault].state === 'found', says: said[fault].items[0]?.text ?? '', more: Object.keys(said).filter((c) => c !== fault && said[c].state === 'found' && plain[c].state === 'fine') });
    fs.rmSync(copy.file, { force: true });
  }
  const could = tried.filter((f) => !f.left);
  t.fact('faults', tried);
  t.note('Mistakes that can be measured', could.length > 0 && could.every((f) => f.found), `${could.filter((f) => f.found).length} of ${could.length} were found${could.some((f) => !f.found) ? `. Not found: ${list(could.filter((f) => !f.found).map((f) => f.name.toLowerCase()))}` : ''}.`);
  await measured(t);
  if (!t.kept('picture') || !canLook()) { t.left('Mistakes that Gemma has to see', t.kept('picture') ? 'Gemma is not installed.' : 'There is no picture to show it.'); return; }
  // The fisherman as he was painted, and twice in one picture. What it says about the first one shows whether it also sees mistakes that aren't there.
  t.say('Showing Gemma the same man twice in one picture');
  const twice = await twiceIn(t.kept('picture'), path.join(dir, 'twice.png'));
  const things = ['a red bucket', 'a green umbrella'];
  const asks = [{ id: 'living', text: ASKS.living.text, most: ASKS.living.most, each: ASKS.living.each }, ...things.map((what, n) => ({ id: `thing ${n}`, text: ASKS.thing.text(what), most: ASKS.thing.most }))];
  const answers = await askEyes([{ id: '0 one', pictures: [t.kept('picture')], asks }, { id: '1 twice', pictures: [twice], asks: [asks[0]] }], t.child);
  const of = (look, ask) => answers.find((a) => a.look === look && a.ask === ask) ?? {};
  const hints = (look, person) => hintsFrom({ people: [person], things: [] }, [{ living: of(look, 'living').answer, sure: of(look, 'living').sure }]).map((h) => h.what);
  const isMissing = (n) => { const { more, answer } = of('0 one', `thing ${n}`); return Number.isFinite(more) ? more < 0 : /^\W*no/i.test(answer ?? ''); };
  const blue = { ...MAN, looks: MAN.looks.replace('yellow', 'blue') };
  const eyes = [
    { name: 'The same man twice', bad: true, said: hints('1 twice', MAN).some((h) => ['twice', 'stranger'].includes(h)) },
    { name: 'A coat in another colour than planned', bad: true, said: hints('0 one', blue).includes('look') },
    { name: 'An umbrella that is missing', bad: true, said: isMissing(1) },
    { name: 'The picture as it was painted: one man in a yellow coat', bad: false, said: hints('0 one', MAN).length > 0 },
    { name: 'The bucket that is there', bad: false, said: isMissing(0) },
  ];
  t.fact('eyes', { tried: eyes, answers });
  await t.show('The same man twice, as Gemma saw him', twice);
  const [wrong, right] = [eyes.filter((e) => e.bad), eyes.filter((e) => !e.bad)];
  t.note('Mistakes that Gemma has to see', wrong.filter((e) => e.said).length >= 2 && !right.some((e) => e.said), `${wrong.filter((e) => e.said).length} of ${wrong.length} were found, and it saw ${right.some((e) => e.said) ? `a mistake where there is none: ${list(right.filter((e) => e.said).map((e) => e.name.toLowerCase()))}` : 'no mistake where there is none'}.`);
}

// The three free tools for faces, things and steps, as far as somebody has fetched them. They get the clip of the fisherman, who holds a red
// bucket and no umbrella. What they say about his steps is only written down, because nobody knows how this Mac films them.
const TOOLS_LOOK = 'Faces, things and steps are measured';
export async function measured(t) {
  const here = toolsHere();
  const clip = t.kept('clip');
  if (!here.length || !clip) { t.left(TOOLS_LOOK, here.length ? 'There is no clip to measure.' : 'None of the three free tools is here. They are under "What it can check", and nothing is fetched before you press.'); return; }
  t.say('Measuring faces, things and steps in one clip');
  const { seconds: long } = await probe(clip);
  const began = Date.now();
  const said = await measureClip({ file: clip, seconds: long, model: t.kept('picture'), who: 'the fisherman', things: ['a red bucket', 'a green umbrella'], feet: true }, { onChild: t.child });
  const took = (Date.now() - began) / 1000;
  t.fact('measured', { tools: here, seconds: took, said });
  const stateOf = (what, name) => said?.find((r) => r.what === what && r.name === name)?.state;
  const wrong = [
    stateOf('thing', 'a red bucket') === 'found' && 'it did not find his red bucket', ['ok', 'unsure'].includes(stateOf('thing', 'a green umbrella')) && 'it took something for a green umbrella',
    said?.some((r) => r.what === 'face' && r.by === 'other') && 'it took him for somebody else', !said && 'it gave no answer',
  ].filter(Boolean);
  t.note(TOOLS_LOOK, !wrong.length, `${here.map((id) => TOOLS[id].name).join(', ')}: one clip of ${long.toFixed(1)} seconds took ${seconds(took)}. ${wrong.length ? `But ${wrong.join(', and ')}.` : said.filter((r) => r.state !== 'unsure').map((r) => r.text).join(' ')}`.trim());
}

// ---------- A scene that is broken on purpose ----------
async function repair(t) {
  await second.open(t.check);
  await second.call('PUT', '/api/autopilot/settings', { mode: 'manual' });
  const id = t.kept('project');
  const project = projectOf(id);
  const { shots } = await second.call('GET', `/api/projects/${id}`);
  const clipOf = (s) => (shots[s.id]?.clip ? fileOf(id, shots[s.id].clip) : null);
  const scene = project.scenes.filter(clipOf).sort((a, b) => b.durationSec - a.durationSec)[0];
  if (!scene) throw new Error('This video has no filmed scene that could be broken.');
  const n = project.scenes.indexOf(scene) + 1;
  const clip = clipOf(scene);
  const good = path.join(t.dir('good'), 'clip.mp4');
  fs.copyFileSync(clip, good);
  const { seconds: long } = await probe(clip);
  const half = Math.min(0.6, long / 2 - 0.15); // the app lets a shorter moment in the dark pass, because a light may go on there
  await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', good, '-vf', `drawbox=t=fill:color=black:enable='between(t,${(long / 2 - half).toFixed(2)},${(long / 2 + half).toFixed(2)})'`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'copy', clip]);
  const broken = hashOf(clip);
  t.note('A scene is broken on purpose', true, `Scene ${n} of ${project.scenes.length} turns black in its middle, and the video is put together with it.`);
  await t.runs(id, { kind: 'join' }, { minutes: 10 });
  const works = async (what, body) => {
    await second.call('POST', `/api/projects/${id}/${what}`, body);
    return t.until(async () => { const now = await second.call('GET', `/api/projects/${id}/inspect`); if (now.job) t.say(`${now.job.stepName ?? now.job.title}`); return !now.job && now; }, { minutes: 150, what: 'It was not finished', every: 2000 });
  };
  const nameOf = (r, check) => (r?.groups ?? []).flatMap((g) => g.all).find((f) => f.id === check);
  const before = (await works('inspect', {})).report;
  const seen = nameOf(before, 'black');
  t.note('The app finds it', seen?.state === 'found' && seen.items.some((i) => i.n === n), seen?.state === 'found' ? `${seen.items[0]?.text ?? ''} Scene ${list(seen.items.map((i) => i.n ?? '?'))}.` : 'It did not see the black part.');
  const others = Object.fromEntries(project.scenes.filter((s) => s !== scene && clipOf(s)).map((s) => [s.id, clipOf(s)]));
  const faulty = new Set((before?.groups ?? []).flatMap((g) => g.all).filter((f) => f.state === 'found').flatMap((f) => f.items.map((i) => i.n)).filter(Boolean));
  const { report: after } = await works('repair', { paid: false });
  const now = await second.call('GET', `/api/projects/${id}`);
  const clipNow = now.shots[scene.id]?.clip && fileOf(id, now.shots[scene.id].clip);
  t.note('That scene is filmed again', !!clipNow && hashOf(clipNow) !== broken, clipNow && hashOf(clipNow) !== broken ? 'It has another clip now.' : 'It still has the broken clip.');
  t.note('The mistake is gone', nameOf(after, 'black')?.state === 'fine', nameOf(after, 'black')?.state === 'fine' ? `Nothing is black any more.${after.points > before.points + 1 ? ` The report went from ${Math.round(before.points)} to ${Math.round(after.points)} points.` : ''}` : 'The black part is still there.');
  const touched = Object.keys(others).filter((s) => !now.shots[s]?.clip || path.basename(now.shots[s].clip) !== path.basename(others[s]));
  const wrongly = touched.filter((s) => !faulty.has(project.scenes.findIndex((x) => x.id === s) + 1));
  t.note('The good scenes stay as they were', wrongly.length === 0, !Object.keys(others).length ? 'There was no other scene.' : wrongly.length ? `${wrongly.length} scenes without a mistake were made again.` : touched.length ? `${touched.length} other scenes were made again as well, because the report found mistakes in them. The rest is the same.` : 'All others have the same clips as before.');
  t.fact('repair', { scene: n, of: project.scenes.length, before: before?.points ?? null, after: after?.points ?? null, touched: touched.length });
  await t.show('Before: the broken scene', clip, [0.2, 0.5, 0.8]);
  if (clipNow && clipNow !== clip) await t.show('After: the same scene, filmed again', clipNow, [0.2, 0.5, 0.8]);
}

// ---------- An experiment in the AI Lab ----------
async function lab(t) {
  await second.open(t.check);
  const base = t.kept('project');
  const { variables } = await second.call('GET', `/api/lab/variables?base=${base}`);
  const variable = ['hook', 'pace', 'voice', 'sound'].find((v) => variables.find((x) => x.id === v && !x.not));
  if (!variable) throw new Error('Nothing can be varied in this video.');
  const { id } = await second.call('POST', '/api/lab', { base, variable, many: 2 });
  const look = () => second.call('GET', `/api/lab/${id}`);
  const x = await t.until(async () => { const now = await look(); const step = now.steps?.find((s) => s.state === 'working'); if (step) t.say(step.name); return now.state !== 'making' && now; }, { minutes: 120, what: 'The experiment was not finished', every: 2000 });
  if (x.state !== 'done') throw new Error(`The experiment was not finished. ${x.job?.error ?? x.job?.note ?? ''}`.trim());
  const made = x.versions.filter((v) => v.url && !v.error);
  t.note('Two versions were made', made.length === 2, `${x.variable.name}: ${list(x.versions.map((v) => `${v.letter} ${/^"/.test(v.label) ? v.label : `"${v.label}"`}`))}.`);
  if (made.length === 2) {
    const filmed = made.map((v) => { const p = projectOf(v.project); return p.scenes.map((s) => { const file = (p.media?.[s.id]?.clips ?? []).at(-1)?.file; return file && fs.existsSync(fileOf(p.id, file)) ? hashOf(fileOf(p.id, file)) : null; }); });
    const same = filmed[0].length === filmed[1].length && filmed[0].every((h, i) => h && h === filmed[1][i]);
    t.note('Only one thing is different', same, same ? `Both have the same ${filmed[0].length} filmed scenes. Only "${x.variable.name.toLowerCase()}" is another one.` : 'The scenes are not the same in both.');
  }
  t.note('The app keeps its own choice to itself until you have chosen', x.picked === undefined || x.picked === null || x.told === false, x.told ? 'It showed its choice too early.' : 'It says that it has made up its mind, and not which one it likes.');
  const chosen = await second.call('PUT', `/api/lab/${id}`, { choose: made[0]?.id ?? x.versions[0].id });
  t.note('Afterwards it shows its choice and its reasons', chosen.told === true, chosen.pickedLetter ? `The test chose A, the app ${chosen.pickedLetter === 'A' ? 'as well' : `chose ${chosen.pickedLetter}`}. ${(chosen.reasons ?? []).slice(0, 2).join(' ')}` : 'It saw no clear winner, and says so.');
  const { agreement } = await second.call('GET', '/api/lab');
  t.note('Whether both agreed is written down', chosen.pickedLetter ? agreement.of >= 1 : true, chosen.pickedLetter ? `${agreement.same} of ${agreement.of} times the same choice.` : 'There was nothing to compare.');
  t.keep('experiment', id);
  t.fact('experiment', { variable: x.variable.name, versions: x.versions.map((v) => ({ letter: v.letter, label: v.label })), picked: chosen.pickedLetter ?? null, sure: chosen.sure ?? null, reasons: chosen.reasons ?? [], points: chosen.points ?? null });
}

// ---------- What it remembers ----------
async function memory(t) {
  await second.open(t.check);
  const project = t.kept('project');
  await second.call('PUT', `/api/projects/${project}/feedback`, { liked: true, rating: 9, words: 'I like the calm light and the funny ending' });
  const there = async () => { const v = (await second.call('GET', '/api/autopilot/videos')).videos.find((x) => x.project === project); const { report } = await second.call('GET', `/api/projects/${project}/inspect`); return { listed: !!v, liked: report?.said?.liked ?? v?.liked ?? null, rating: report?.said?.rating ?? v?.rating ?? null }; };
  const before = await there();
  t.note('Your opinion is written down', before.listed && (before.liked === true || before.liked === 1), 'A thumb up, 9 points and a sentence.');
  const film = (await second.call('GET', `/api/autopilot/taste?mode=${MODE}`)).liked?.find((v) => v.project === project);
  t.note('It has seen what that video was like', !!film?.is.length, film ? `For your taste it wrote down: ${film.is.map((i) => i.says).join(', ')}.` : 'It is not among the videos that you like.');
  const closed = await second.close();
  t.note('The app closes cleanly', closed, closed ? 'It was closed as a person would.' : 'It did not close by itself within 20 seconds.');
  await second.open(t.check);
  const after = await there();
  t.note('It is still there after the app was opened again', after.listed && after.liked === before.liked && after.rating === before.rating, 'The thumb, the points and the experiment.');
  // The next video: in Copilot mode it shows what it took along, its idea and its story, and waits for a yes.
  await second.call('PUT', '/api/autopilot/settings', { mode: 'copilot', wish: writerModelDir() ? 'something funny with an animal' : '', daily: 5 });
  await second.call('POST', '/api/autopilot/jobs', { mode: MODE });
  const live = async () => { const now = await second.call('GET', '/api/autopilot'); const j = now.jobs.find((x) => x.kind === 'video'); if (j) t.say(j.stepName ?? j.title); return { now, j }; };
  const asking = async (what) => t.until(async () => { const { now, j } = await live(); if (j && ['failed', 'stopped'].includes(j.state)) throw new Error(j.error ?? 'The next video did not work.'); return j?.state === 'asking' && { now, j }; }, { minutes: 60, what, every: 2000 });
  const idea = await asking('It had no idea');
  // What its first step gave stands in the database. The page only shows it when there is enough of it for a rule.
  const took = gaveIn(path.join(second.copyDir(), 'autopilot.sqlite'), idea.j.id, 'research');
  const known = took?.liked?.find((v) => v.project === project);
  t.note('The next video begins with what you liked', !!known, known ? `Before it had an idea, it looked at "${known.title}", with your points and your sentence.` : 'It did not look at the video that got the thumb up.');
  t.note('In Copilot mode it waits for your OK', true, idea.j.note ?? '');
  await second.call('PUT', `/api/autopilot/jobs/${idea.j.id}`, { what: 'answer', yes: true });
  const story = await asking('It wrote no story');
  t.fact('next', { idea: idea.j.asks ?? null, story: story.j.asks ?? null, events: story.now.events.filter((e) => e.job === story.j.id).map((e) => e.text).slice(0, 20) });
  t.note(writerModelDir() ? 'Gemma has written a story of its own' : 'It has a story', true, story.j.note ?? '');
  await second.call('PUT', `/api/autopilot/jobs/${story.j.id}`, { what: 'stop' });
}

// ---------- In This Town without an open page ----------
// No page is open in the second copy. So whatever is drawn there was drawn by a browser without a window, which the app has opened by itself.
// One video that the Autopilot of the copy makes, as if somebody had pressed the button for it. key: under which name its id is kept. body: as for
// POST /api/autopilot/jobs. enough: says when it is no use to wait for it any longer. Gives the job as it is then.
async function madeByAutopilot(t, key, body, { minutes, enough = () => false }) {
  await second.call('PUT', '/api/autopilot/settings', { mode: 'manual', wish: '' });
  const before = new Set((await second.call('GET', '/api/autopilot')).jobs.map((j) => j.id));
  const mine = ({ jobs, done }) => jobs.find((j) => j.origin === 'person' && !before.has(j.id) && j.kind === 'video') ?? done.find((j) => j.id === t.kept(key));
  t.keep(key, mine(await second.call('POST', '/api/autopilot/jobs', body)).id);
  return t.until(async () => {
    const now = await second.call('GET', '/api/autopilot');
    const job = mine(now);
    if (job) t.say([job.stepName ?? job.title, now.working?.run?.step].filter(Boolean).join(': '));
    if (job?.state === 'asking') await second.sayYes(job.project);
    return (!job || ['done', 'failed', 'stopped'].includes(job.state) || enough()) && (job ?? { state: 'gone' });
  }, { minutes, what: 'It was not finished', every: 2000 });
}
async function town(t) {
  const ways = waysHere();
  if (!ways.length) { t.left('The town is drawn without an open page', 'There is nothing on this Mac that could draw it.'); return; }
  const FILE = path.join(second.copyDir(), 'drawer.json');
  const known = () => readJson(FILE, {});
  await second.close();
  fs.rmSync(FILE, { force: true });
  await second.open(t.check);
  // It waits for a page only when every way has failed.
  const j = await madeByAutopilot(t, 'town', { mode: 'town' }, { minutes: 90, enough: () => ways.every((w) => known()[w.id]?.ok === false) });
  const best = ways.map((w) => known()[w.id]).filter((k) => k?.drew).sort((a, b) => b.drew.speed - a.drew.speed)[0];
  if (j.state === 'done') {
    const film = filmOf(j.project);
    const { seconds: long, width, height } = await probe(fileOf(j.project, film.file, 'exports'));
    t.note('The town is drawn without an open page', !!best, best ? `"${j.title}": ${long.toFixed(1)} seconds in ${width}x${height}, drawn by ${best.name} without a window, ${best.drew.each} pictures a second. The whole video took ${seconds(j.worked)}.` : 'It was finished, but nobody knows who has drawn it.');
    await t.show('In This Town, drawn while no page was open', fileOf(j.project, film.file, 'exports'), [0.06, 0.24, 0.42, 0.6, 0.78, 0.95]);
  } else {
    t.note('The town is drawn without an open page', false, j.state === 'failed' ? j.error : 'Nothing on this Mac could draw it by itself. So the page has to stay open for it, as before.');
    if (j.id) await second.call('PUT', `/api/autopilot/jobs/${j.id}`, { what: 'stop' });
  }
  // The others get one scene each, so that it is known which one is the fastest, and whether there is another one when the first one fails.
  const scenes = projectOf(j.project ?? '')?.scenes ?? [];
  const rest = scenes.length ? ways.filter((w) => !known()[w.id]) : [];
  for (const [n, way] of rest.entries()) {
    t.say(`Drawing one scene with ${way.name}`);
    await second.close();
    await second.open(t.check, { NOSTALGIA_DRAWER: way.as, NOSTALGIA_DRAW_WAIT_MS: '60000' });
    await t.runs(j.project, { kind: 'clip', sceneId: scenes[n % scenes.length].id }, { minutes: 20 }).catch((err) => { if (err.stopped) throw err; });
  }
  const all = ways.map((w) => ({ id: w.id, name: w.name, ...known()[w.id] }));
  t.fact('drawer', all);
  if (rest.length || !best) t.note('Which browsers can do that here', all.some((w) => w.drew), all.map((w) => `${w.name}: ${w.drew ? `yes, ${w.drew.each} pictures a second in ${w.drew.width}x${w.drew.height}` : w.why ? `no. ${w.why}` : 'not tried'}.`).join(' '));
  await second.close();
}

// ---------- Somebody's own characters, in three ways ----------
// A small figure made of blocks, which the app builds itself, stands for whatever somebody brings along. One scene with it is moved as a file, and then the
// video AI films the same scene in both of its ways, as an experiment in the AI Lab. How well the video model does that nobody has seen anywhere yet. So
// the report shows moments of all three next to each other, and says how far each of them came on the way to where the scene ends.
const PIER = 'A wide wooden pier leads straight out into a calm grey sea, seen from eye height while standing on it. Soft evening light under a wide sky.';
const LOOK = { width: 90, height: 160 };
const lookAt = async (file) => (await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `scale=${LOOK.width}:${LOOK.height}:flags=area,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'], { ...SOON, encoding: 'buffer' })).stdout;
const apart = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length; // of 255
// How far a picture is on the way from one to another, 0 to 1: only what is different between those two counts, and nothing that both don't have.
const onTheWay = (now, from, to) => { let [sum, all] = [0, 0]; for (let i = 0; i < now.length; i += 1) { const way = to[i] - from[i]; sum += (now[i] - from[i]) * way; all += way * way; } return all ? Math.max(0, Math.min(1, sum / all)) : 0; };
// A video of own files: its first pictures, a yes to them, and then the film.
async function filmed(t, id) {
  await t.runs(id, { kind: 'pictures' }, { minutes: 20 });
  await second.sayYes(id);
  await t.runs(id, { kind: 'video' }, { minutes: 40 });
}
// Gemma counts who is in every clip of the video AI, and compares that with the picture that the clip began with, see whoIsNew in src/eyes.js. Does it notice
// that somebody is there twice, or gone? Here the app draws everything itself, so it is known what is right: the film as it is, the same film with the
// figure put in a second time, and the place without anybody. When the free tool for things is here, it counts the same films.
const COUNTS = 'Gemma notices when your figure is there twice, or gone';
const COUNTED_BY_TOOL = 'The free tool "Things" counts your figure';
async function counting(t, { id, uses, background, dir }) {
  const tool = toolsHere().includes('things');
  if (!canLook()) t.left(COUNTS, 'Gemma is not installed.');
  if (!canLook() && !tool) return;
  const should = { most: 1, began: 1, stay: MOMENTS.map(() => ['your figure']) };
  const momentOf = async (film, name, share) => {
    const out = path.join(dir, `${name}.png`);
    await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-ss', ((await probe(film)).seconds * share).toFixed(2), '-i', film, '-frames:v', '1', out]);
    return out;
  };
  let films = null; // { as, twice, began }: the film as it is, the one with the second figure, and the picture that both should begin with
  const draw = async () => {
    const { id: more } = await second.call('POST', '/api/composites', { title: 'The figure made of blocks, twice', uses, background, seconds: 3 });
    const [[one], [scene]] = [projectOf(id).scenes[0].composite.things, projectOf(more).scenes];
    scene.composite.things = [one, { ...one, id: `${one.id}b`, keys: [{ t: 0, side: 0.95, far: 5 }, { t: 2.2, side: 0.85, far: 4.4 }] }];
    await second.call('PUT', `/api/projects/${more}`, { scenes: [scene] });
    await filmed(t, more);
    const [as, twice] = [id, more].map((p) => fileOf(p, filmOf(p).file, 'exports'));
    await second.close(); // the picture model and the eyes together would be too much for the memory
    return { as, twice, began: await momentOf(as, 'began', 0) };
  };
  if (canLook()) await t.try(COUNTS, async () => {
    films = await draw();
    const looks = [{ id: '0 began', pictures: [films.began] }];
    for (const [n, film] of [films.as, films.twice].entries()) for (const [k, share] of MOMENTS.entries()) looks.push({ id: `${n + 1} ${n ? 'twice' : 'as it is'} ${k}`, pictures: [await momentOf(film, `${n}-${k}`, share)] });
    if (background.profile) looks.push({ id: '3 nobody', pictures: [path.join(dir, 'place.png')] });
    t.say('Showing Gemma your figure once, twice and not at all');
    const answers = await askEyes(looks.map((l) => ({ ...l, asks: [{ id: 'living', ...ASKS.living }] })), t.child);
    const of = (look) => { const a = answers.find((x) => x.look === look); return a && { living: a.answer, sure: a.sure }; };
    const began = of('0 began');
    const hints = (look) => hintsFrom({ people: null, things: [], like: should }, MOMENTS.map((_, k) => of(look(k))), '', null, began).map((h) => h.text);
    const said = { as: hints((k) => `1 as it is ${k}`), twice: hints((k) => `2 twice ${k}`), gone: background.profile ? hints(() => '3 nobody') : null };
    t.fact('counting', { said, answers });
    await t.show('Your figure, put in a second time, as Gemma saw it', films.twice, MOMENTS);
    if (!readLiving(began?.living ?? '', began?.sure)?.length) return { ok: false, says: 'It takes a figure made of blocks for a thing and not for somebody, so it can\'t tell.' };
    const told = (found, what) => `${found.length ? 'noticed' : 'missed'} ${what}`;
    return {
      ok: said.twice.length > 0 && said.gone?.length !== 0 && !said.as.length,
      says: `It ${told(said.twice, 'the second one')}${said.gone ? `, and it ${told(said.gone, 'that it was gone')}` : ''}. ${said.as.length ? `But it also saw a mistake in the film as it is: ${said.as.join(' ')}` : 'About the film as it is it said nothing, and that is right.'}`,
    };
  });
  if (tool) await t.try(COUNTED_BY_TOOL, async () => {
    films ??= await draw();
    const count = async (file) => (await measureClip({ file, seconds: (await probe(file)).seconds, first: films.began, should, feet: false }, { onChild: t.child }))?.find((r) => ['who', 'twice', 'stranger', 'gone'].includes(r.what)) ?? { state: null, text: 'It gave no answer.' };
    const [as, twice] = [await count(films.as), await count(films.twice)];
    t.fact('counted', { as, twice });
    return { ok: as.state === 'ok' && twice.state === 'found', says: `The film as it is: ${as.text} The one with a second figure: ${twice.text}` };
  });
  await second.open(t.check);
}
async function own(t) {
  // Somebody's own files are drawn by a page as well, like the town. Whether that works without one is known after the part before.
  const tried = readJson(path.join(second.copyDir(), 'drawer.json'), {});
  if (waysHere().every((w) => tried[w.id]?.ok === false)) { t.left('Your own file is moved without any AI', 'Nothing on this Mac could draw it while no page of this test is open.'); return; }
  await second.open(t.check);
  const dir = t.dir('own');
  const bring = (name, bytes, type) => second.bring(name, bytes, { type });
  let star = null;
  await t.try('A 3D file comes into the library', async () => {
    const { robot } = await import('../../test/figure-shapes.js');
    star = await bring('Blocks.glb', robot().glb(), 'character');
    return 'A small figure made of blocks, with a skeleton and movements of its own.';
  });
  if (!star) return;
  // The place is painted, as somebody would bring a photo of one along. Without a painted one it has a plain colour.
  let background = { colour: '#9fb3bd' };
  try {
    t.say('Painting a place for it');
    const { id } = await second.call('POST', '/api/projects', { idea: 'An empty pier', mode: MODE, wait: true, options: { captions: false } });
    await second.call('PUT', `/api/projects/${id}`, { scenes: [{ narration: '', durationSec: 2, visual: PIER, motion: 'The water moves a little.' }] });
    const [scene] = projectOf(id).scenes;
    await t.runs(id, { kind: 'picture', sceneId: scene.id }, { minutes: 25 });
    const painted = fileOf(id, projectOf(id).media[scene.id].pictures.at(-1).file);
    fs.copyFileSync(painted, path.join(dir, 'place.png'));
    background = await bring('Pier.png', fs.readFileSync(painted), 'place');
  } catch (err) { t.check(); t.fact('place', err.message); }
  const { id } = await second.call('POST', '/api/composites', { title: 'The figure made of blocks', uses: [star], background, seconds: 3 });
  const [scene] = projectOf(id).scenes;
  scene.composite.things[0].keys = [{ t: 0, side: -0.2, far: 4.6 }, { t: 2.2, side: 0, far: 2.6 }];
  await second.call('PUT', `/api/projects/${id}`, { scenes: [scene] });
  await t.try('Your own file is moved without any AI', async () => {
    await filmed(t, id);
    const seen = await probe(fileOf(id, filmOf(id).file, 'exports'));
    return `It walks up to you, ${seen.seconds.toFixed(1)} seconds in ${seen.width}x${seen.height}.`;
  });
  // And the Autopilot puts a small meeting together by itself: somebody picks the red can up and hands it over, seen with their own eyes.
  const MEETING = 'The Autopilot makes a small meeting with it by itself';
  if (!background.profile) t.left(MEETING, 'It needs a place in the library, and that one could not be painted.');
  else await t.try(MEETING, async () => {
    const { can } = await import('../../test/figure-shapes.js');
    await bring('Red can.glb', can().glb(), 'prop');
    const j = await madeByAutopilot(t, 'meeting', { mode: 'scenes', way: 'manual', star: star.profile, idea: 'I pick up the red can and hand it over' }, { minutes: 60 });
    if (j.state !== 'done') throw new Error(j.error ?? 'It was stopped.');
    const project = projectOf(j.project);
    const file = fileOf(j.project, filmOf(j.project).file, 'exports');
    const { seconds: long, width, height } = await probe(file);
    // Whether the figure really has it in its own hand at the end, and the moments in which something happens to it.
    const plans = project.scenes.map((s) => planOf(project, s.composite));
    const starts = plans.map((_, i) => plans.slice(0, i).reduce((sum, p) => sum + p.seconds, 0));
    const grips = plans.flatMap((p, i) => (p.you?.holds ?? []).flatMap((h) => [h.from, h.then?.by && h.acts.at(-1).at].filter((at) => at > 0).map((at) => starts[i] + at)));
    const has = plans.some((p) => p.you?.holds.some((h) => h.then?.by));
    const { report } = await second.call('GET', `/api/projects/${j.project}/inspect`);
    t.fact('meeting', { title: j.title, seconds: long, width, height, took: j.worked, grips, points: report?.points ?? null, of: report?.of ?? null, found: (report?.groups ?? []).flatMap((g) => g.all).filter((f) => f.state === 'found').map((f) => ({ name: f.name, items: f.items.slice(0, 3).map((i) => i.text) })) });
    await t.film('The meeting that the Autopilot made with it, as you see it with your own eyes', file);
    await t.show('You pick the red can up and hand it over', file, [0.02, ...grips.flatMap((at) => [at - 0.5, at + 0.7]), long - 0.2].map((at) => Math.min(0.97, Math.max(0.01, at / long))).slice(0, 6));
    return { ok: has, says: `"${j.title}": ${long.toFixed(1)} seconds in ${width}x${height}, after ${seconds(j.worked)} of work. ${has ? 'You pick up the red can and hand it over, and the figure takes it with its own hand.' : 'But nobody handed anything over in it.'}` };
  });
  if (!filmOf(id)) return;
  await counting(t, { id, uses: [star], background, dir });
  const theirs = path.join(projectsDir(), id, 'project.json');
  const before = hashOf(theirs);
  const { not } = (await second.call('GET', `/api/lab/variables?base=${id}`)).variables.find((v) => v.id === 'way');
  if (not) { t.left('The same scene in all three ways', not); return; }
  const { id: lab } = await second.call('POST', '/api/lab', { base: id, variable: 'way', many: 3, madeUp: true });
  const x = await t.until(async () => { const now = await second.call('GET', `/api/lab/${lab}`); const step = now.steps?.find((s) => s.state === 'working'); if (step) t.say(step.name); await second.sayYes(); return now.state !== 'making' && now; }, { minutes: 150, what: 'The three ways were not finished', every: 2000 });
  const made = x.versions.filter((v) => v.url && !v.error);
  const lost = x.versions.filter((v) => v.error).map((v) => `"${v.label}": ${v.error}`);
  t.note('The same scene in all three ways', made.length === 3, made.length === 3 ? `${list(made.map((v) => `"${v.label}"`))}. All of them begin with the same picture.` : lost.join(' ') || x.job?.error || 'They were not made.');
  t.note('Your own scene stays as it was', hashOf(theirs) === before, hashOf(theirs) === before ? 'The app only works on copies of it.' : 'Something in it was changed.');
  // Both pictures between which the video AI films, and where each of the three stands at the end.
  const ways = made.map((v) => ({ ...v, plan: projectOf(v.project) }));
  const both = ways.find((v) => v.plan.animated === 'hybrid');
  const { picture, goal } = both?.plan.media?.[both.plan.scenes[0].id] ?? {};
  const facts = [];
  const [start, end] = goal ? await Promise.all([picture, goal.file].map((f) => lookAt(fileOf(both.project, f)))) : [];
  const far = goal ? apart(start, end) : 0;
  const tells = far > 2; // otherwise the beginning and the end look too much alike
  for (const v of ways) {
    const film = fileOf(v.project, filmOf(v.project).file, 'exports');
    await t.show(`${v.letter}. ${v.label}`, film, [0.03, 0.35, 0.65, 0.96]);
    const [first, last] = ['first', 'last'].map((which) => path.join(dir, `${v.letter}-${which}.png`));
    await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', film, '-frames:v', '1', first]);
    await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-sseof', '-0.3', '-i', film, '-update', '1', last]);
    const clip = v.plan.media?.[v.plan.scenes[0].id]?.clips?.at(-1);
    const { took, memory } = howMade(clip);
    const here = tells && await Promise.all([first, last].map(lookAt));
    // begins: how much its first picture differs from the one that it was given, of 255.
    facts.push({ letter: v.letter, label: v.label, way: v.plan.animated ?? 'manual', clips: v.plan.scenes.length, seconds: took, memory, begins: here ? Math.round(apart(here[0], start) * 10) / 10 : null, there: here ? Math.round(100 * onTheWay(here[1], start, end)) : null, saw: clip?.eyes?.saw ?? null, said: clip?.eyes?.hints?.map((h) => h.text) ?? null });
  }
  t.fact('ways', { far, versions: facts });
  const [together, told] = ['hybrid', 'ai'].map((way) => facts.find((f) => f.way === way));
  const GOES = 'Both together: it goes from the first picture of your scene to the last one';
  if (together && !tells) t.left(GOES, 'Both pictures look too much alike to tell.');
  else if (together) t.note(GOES, together.begins < 20 && together.there >= 60, together.begins >= 20 ? 'Its first picture is another one.' : `At the end it was ${together.there} of 100 of the way there${told ? `, and ${told.there} when it was only told in words` : ''}.`);
  const looks = both?.plan.uses?.find((u) => u.pictures?.length);
  if (looks) await t.show('The figure, as the video AI gets it. The app has drawn this picture out of the file', fileOf(both.project, looks.pictures[0]));
}

// ---------- Memory, disk and limits ----------
async function room(t) {
  await second.open(t.check);
  await second.call('PUT', '/api/autopilot/settings', { mode: 'internal', only: 'all', makes: [MODE], daily: 10, wish: '' });
  const { mac } = await second.call('GET', '/api/autopilot');
  const most = Math.min(500, Math.ceil(mac.free / GB) + 50);
  if (mac.free / GB < most) {
    await second.call('PUT', '/api/autopilot/settings', { keepFree: most });
    await second.call('PUT', '/api/autopilot/on', { on: true });
    const waits = await t.until(async () => { const now = await second.call('GET', '/api/autopilot'); return now.waiting && now; }, { minutes: 2, what: '' }).catch((err) => { if (err.stopped) throw err; return null; });
    t.note('It waits when the disk is too full', !!waits && /free/i.test(waits.waiting?.text ?? ''), waits?.waiting?.text ?? 'It did not wait.');
    await second.call('PUT', '/api/autopilot/on', { on: false });
    await second.call('PUT', '/api/autopilot/settings', { keepFree: 5, mode: 'manual' });
  } else t.left('It waits when the disk is too full', 'This Mac has too much room to try it.');
  const busy = await second.itsPrograms();
  await second.close();
  const left = await second.stillThere(busy);
  t.note('Nothing is left in the memory when the app is closed', left.length === 0, left.length ? `${left.length} of its programs still run.` : 'All AI programs are gone.');
  const { low, first } = t.lows();
  if (low.used) t.note('The memory was enough', !low.full && (low.swap ?? 0) - (first.swap ?? 0) < 12 * GB, `At most ${(low.used / GB).toFixed(1)} of ${Math.round(low.total / GB)} GB were in use${low.swap === null ? '' : `, and at most ${(low.swap / GB).toFixed(1)} GB had to be moved to the disk`}.${low.full ? ' The Mac said that its memory was full.' : ''}`);
  const now = await macNow();
  t.note('The disk has not filled up', first.free - now.free < 6 * GB, `The whole test took ${Math.max(0, (first.free - now.free) / GB).toFixed(1)} GB.`);
}

// ---------- How sharp it can film ----------
async function sizes(t) {
  await second.open(t.check);
  await t.runs(t.kept('project'), { kind: 'sizes' }, { minutes: 90 });
  const found = readJson(path.join(second.copyDir(), 'sizes.json'), null);
  if (!found?.sizes?.length) throw new Error('Nothing was measured.');
  t.fact('sizes', found);
  const best = found.sizes.find((s) => s.quality === found.best);
  t.note('The largest size that works well here', !!best, best ? `${best.width}x${best.height}, with ${seconds(best.seconds)} for two seconds of film.` : 'Only the usual size works well.');
  await second.close();
}

// yours: how the person called it in their list of what has to be proved. minutes: about how long it takes on a Mac with an M5 Pro. needs: the stations
// without which this one makes no sense. within: tried out during another one.
export const STATIONS = [
  { id: 'here', name: 'What is on this Mac', about: 'The system, the memory, the disk and every AI model.', minutes: 1, does: here },
  { id: 'tools', name: 'Every AI tool once', about: 'The writer, the voice, the listener, one picture and one short clip.', minutes: 6, does: tools },
  { id: 'film', yours: true, name: 'A first-person film, scene by scene', about: 'You sit in your own car, get out, bring somebody a can, and they drive away. With plain figures of our own, and without any AI.', minutes: 15, does: firstPerson },
  { id: 'video', yours: true, name: 'Autonomous job execution', about: 'The Autopilot makes a video of 8 seconds without anybody\'s help, from the idea to the report.', minutes: 25, does: video },
  { id: 'crash', yours: true, name: 'Crash recovery', about: 'In the middle of painting the app is ended like in a crash. Then it is opened again.', within: 'video' },
  { id: 'stop', yours: true, name: 'Emergency stop', about: 'In the middle of filming the emergency stop is pressed.', within: 'video' },
  { id: 'inspect', yours: true, name: 'Visual inspection', about: 'Mistakes are put into copies of the video on purpose. How many does the app find?', minutes: 4, needs: ['video'], does: inspect },
  { id: 'repair', yours: true, name: 'Automatic scene repair', about: 'One scene is broken on purpose. Only that one should be made again.', minutes: 8, needs: ['video'], does: repair },
  { id: 'lab', yours: true, name: 'AI Lab experiments', about: 'Two versions of the video with one difference, and a choice that stays hidden until you have chosen.', minutes: 5, needs: ['video'], does: lab },
  { id: 'memory', yours: true, name: 'Memory and feedback', about: 'An opinion is given, the app is closed and opened, and the next video begins with it.', minutes: 10, needs: ['video'], does: memory },
  { id: 'town', name: 'In This Town without an open page', about: 'The app draws a town video by itself, in a browser without a window, and tries which browser of this Mac does that fastest.', minutes: 8, does: town },
  { id: 'own', yours: true, name: 'Your own characters, in three ways', about: 'A small figure made of blocks is moved as a file, filmed by the video AI, and both together. The Autopilot makes a small meeting with it, in which you hand it something. And Gemma gets it twice in one picture, to see whether it notices.', minutes: 23, does: own },
  { id: 'room', yours: true, name: 'Resource management', about: 'Memory and disk during the whole test, and whether everything is given back.', minutes: 1, does: room },
  { id: 'sizes', name: 'How sharp it can film', about: 'The same two seconds in one size after the other, as far as this Mac goes.', minutes: 20, needs: ['video'], does: sizes },
];
