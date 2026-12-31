// A first-person film in the test of this Mac, of the kind that somebody makes with their own characters: the viewer sits in their own car, sees somebody in
// an old cart, gets out, walks over, picks up a can, fills the cart up, gets one glance, and watches it drive away. Everybody in it is a plain figure of our
// own, see shapes.js. The Autopilot makes it as it makes every such film: one scene, a look at it, and then it waits for a yes. Here the test says that yes.
import fs from 'node:fs';
import path from 'node:path';
import { findEye } from '../../public/composite/find-eyes.js';
import { findWheels } from '../../public/composite/find-wheels.js';
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { soundsOf } from '../../public/composite/sound.js';
import { nextOfStory } from '../../public/composite/stories.js';
import { inWords } from '../../public/review-words.js';
import { waysHere } from '../drawer.js';
import { probe } from '../film.js';
import { canInspect } from '../inspect/gather.js';
import { readJson, writeJson } from '../storage.js';
import { FFMPEG, run } from '../video.js';
import * as second from './second.js';
import * as shapes from './shapes.js';

const NAME = 'The Autopilot makes a film of seven scenes, and waits for a yes after each one';
const minutes = (s) => (s < 90 ? `${Math.round(s)} seconds` : `${(s / 60).toFixed(1)} minutes`);
const projectOf = (id) => readJson(path.join(second.copyDir(), 'projects', id, 'project.json'), null);
const fileOf = (id, file, folder = 'media') => path.join(second.copyDir(), 'projects', id, folder, path.basename(file));

// project: a first-person meeting with its opening. Gives all seven scenes: [{ title, composite }]. What comes after the opening is the story that the app puts
// together for everybody who makes such a film, one scene after the other. So this tests the very scenes that a person gets.
export function scenesOf(project) {
  const [opening] = project.scenes;
  const scenes = [{ ...opening, composite: cleanScene(opening.composite) }];
  for (let next = nextOfStory({ ...project, scenes }); next; next = nextOfStory({ ...project, scenes })) scenes.push({ title: next.title, composite: next.composite });
  return scenes;
}

// The ground goes from side to side by half a hundredth of the picture, as if the wind took the soil along. Nothing else moves with it.
const shaken = ({ width, height }) => {
  const [far, top] = [2 * Math.max(1, Math.round(width * 0.003)), 2 * Math.round(height * 0.3)];
  return `split[a][b];[b]crop=${width - 2 * far}:${height - top}:${far}+${far}*sin(4.5*t):${top}:exact=1[c];[a][c]overlay=${far}:${top}`;
};
// Wrong clips for each of the four things that the app looks at in a scene: how, as a filter for FFmpeg, and in which row it has to say so.
const WRONG = [
  { n: 2, row: 'ground', name: 'a ground that shakes', how: shaken },
  { n: 2, row: 'joins', name: 'a scene in which everything is suddenly a little nearer', how: ({ width, height }) => `scale=${Math.round((width * 1.05) / 2) * 2}:-2,crop=${width}:${height}` },
  { n: 3, row: 'alike', name: 'a figure that is a little too wide', how: ({ width, height }) => `scale=${Math.round((width * 1.12) / 2) * 2}:${height},crop=${width}:${height}` },
  { n: 3, row: 'alike', name: 'a figure in other colours', how: () => 'hue=h=70' },
  { n: 6, row: 'glance', name: 'a glance that never comes', how: ({ fps, looks }) => `select='not(between(t,${(looks.from - 0.1).toFixed(2)},${(looks.to + 1).toFixed(2)}))',fps=${fps}` },
];

const png = async (picture, file) => {
  const raw = `${file}.raw`;
  fs.writeFileSync(raw, picture.data);
  await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${picture.width}x${picture.height}`, '-i', raw, '-frames:v', '1', file]);
  fs.rmSync(raw);
  return fs.readFileSync(file);
};

export async function firstPerson(t) {
  if (!waysHere().length) { t.left(NAME, 'There is nothing on this Mac that could draw it while no page is open.'); return; }
  await second.open(t.check);
  const dir = t.dir('first-person');
  let id = null;
  await t.try('Pictures come in, and the eyes and wheels in them are found', async () => {
    const [cart, rider, can] = [await second.bring('Old cart.png', await png(shapes.cart(), path.join(dir, 'cart.png')), { type: 'vehicle' }), await second.bring('Pip.png', await png(shapes.rider(), path.join(dir, 'rider.png')), { type: 'character' }),
      await second.bring('Blue can.png', await png(shapes.can(), path.join(dir, 'can.png')), { type: 'prop' })];
    const picture = shapes.both();
    const both = await second.bring('Pip in the old cart.png', await png(picture, path.join(dir, 'both.png')), { profile: cart.profile });
    const eyes = shapes.PUPILS.map(([x, y]) => findEye(picture, x / picture.width, y / picture.height)).filter(Boolean).map(({ sure, ...eye }) => eye);
    const wheels = findWheels(picture).map(({ sure, ...wheel }) => wheel);
    await second.call('PUT', `/api/library/${cart.profile}/files/${both.asset}`, { name: 'Pip in the old cart', joined: { who: rider, in: cart, x: shapes.SIZE[0] / shapes.SIZE[1] / 2, y: 0.5, size: 1, cut: 1 }, eyes, wheels });
    const made = await second.call('POST', '/api/composites', { title: 'A can for Pip', meeting: { vehicle: { profile: cart.profile, asset: both.asset }, fuel: can } });
    await second.call('PUT', `/api/projects/${made.id}`, { scenes: scenesOf(projectOf(made.id)) });
    ({ id } = made);
    return { ok: eyes.length === 2 && wheels.length === 2, says: `${eyes.length} eyes and ${wheels.length} wheels. Pip, the old cart and the blue can are plain figures of the test.` };
  });
  if (!id) return;
  // The opening picture of every scene, a yes to each of them, and the way in which it all moves. A person says that on the pages of the app.
  await t.runs(id, { kind: 'pictures' }, { minutes: 30 });
  await second.sayYes(id);
  writeJson(path.join(second.copyDir(), 'motion-test', 'roadside.json'), { saved: { id: 'c', way: 'manual' } });
  // As in the rest of this test, nothing waits for what a person has asked for in the evenings, such as twenty free gigabytes.
  await second.call('PUT', '/api/autopilot/settings', { mode: 'manual', only: 'film', keepFree: 5, plugged: false, lab: false });

  const { scenes } = projectOf(id);
  const made = []; // of every scene: { n, title, seconds, took, rows }
  const live = async (kind) => { const now = await second.call('GET', '/api/autopilot'); return { ...now, job: now.jobs.find((j) => j.kind === kind) ?? null }; };
  const goes = ({ job, working, waiting }) => {
    if (['failed', 'paused', 'stopped'].includes(job?.state)) throw new Error(job.error ?? job.note ?? 'It was stopped.');
    if (!working && waiting?.what === 'disk') throw new Error(waiting.text); // nobody makes room while the test runs
    if (job) t.say([job.title, working?.run?.step ?? waiting?.text ?? job.stepName].filter(Boolean).join(': '));
  };
  await t.try(NAME, async () => {
    const began = Date.now();
    await second.call('POST', '/api/autopilot/film', {});
    for (const [i, scene] of scenes.entries()) {
      const n = i + 1;
      const { job, film } = await t.until(async () => { const now = await live('scene'); goes(now); return now.job?.state === 'asking' && now.job.asks?.n === n && now; }, { minutes: 60, what: `Scene ${n} was not finished` });
      made.push({ n, title: scene.title, seconds: scene.composite.seconds, took: Math.round(job.worked), rows: job.asks.rows, there: film.scenes.filter((s) => s.url).length });
      await second.call('PUT', `/api/autopilot/jobs/${job.id}`, { what: 'answer', yes: true, ...(n < scenes.length && { pick: 'next' }) });
    }
    const early = made.find((s) => s.there !== s.n);
    const long = made.reduce((sum, s) => sum + s.seconds, 0);
    t.fact('scenes', made);
    return { ok: !early, says: early ? `After scene ${early.n} there were ${early.there} of them already.` : `${long.toFixed(0)} seconds of film in ${minutes((Date.now() - began) / 1000)}. Before every yes only the scenes up to that one were there.` };
  });
  if (made.length < scenes.length) return;
  const rows = (what) => made.flatMap((s) => s.rows.filter((r) => r.id === what).map((r) => ({ ...r, n: s.n })));
  // What is very small or behind something else in a scene can't be compared, and the app says so. That is no mistake.
  const says = (r) => `Scene ${r.n}: ${r.text}`;
  const LOOKS = [
    ['Every scene begins exactly where the one before ended', 'joins', (all) => `All ${all} places where two scenes meet were compared.`],
    ['Everybody looks like the pictures that were brought in', 'alike', (all, fine) => `The same lines, proportions and colours in ${fine} of ${all} comparisons${all > fine ? ', and in the others it can\'t be told' : ''}.`],
    ['The glance to the side can be seen', 'glance', () => 'Once, after the engine has started, and then forward again.'],
    ['The ground stands still', 'ground', (all) => `Looked at in ${all} scenes. Only blades of grass move a little in the wind.`],
  ];
  const can = canInspect();
  for (const [name, what, right] of LOOKS) {
    const [all, fine, found] = [rows(what), rows(what).filter((r) => r.state === 'fine'), rows(what).filter((r) => r.state === 'found')];
    if (!can) t.left(name, 'What the app measures with is not installed.');
    else t.note(name, !found.length && (what === 'alike' ? fine.length > 0 : fine.length > 0 && fine.length === all.length), found.length || !fine.length ? (found.length ? found : all).map(says).join(' ') || 'Nothing was compared.' : right(all.length, fine.length));
  }

  let file = null;
  await t.try('All scenes are joined to one film, and it keeps its direction', async () => {
    await second.call('POST', '/api/autopilot/film', { join: true }); // with the add-on of the movement test on this Mac, the video AI could film them first
    let job = null;
    await t.until(async () => { const now = await live('joined'); goes(now); job = now.job ?? job; return job && !now.job; }, { minutes: 60, what: 'The film was not joined' });
    const project = projectOf(id);
    const film = project.exports.find((x) => x.film && !x.preview);
    file = fileOf(id, film.file, 'exports');
    const { seconds, width, height } = await probe(file);
    const { direction } = await second.call('GET', `/api/projects/${id}/direction`);
    const by = (state) => direction.rules.filter((r) => r.state === state);
    // It takes longer than the film of the person should, so that rule has to be broken here, and only that one.
    const wrong = by('found').filter((r) => r.id !== 'long');
    t.fact('film', { seconds, width, height, rules: direction.rules.map((r) => ({ id: r.id, state: r.state, says: r.items.map((x) => x.text).join(' ') || r.how })) });
    // What was measured in the finished video, such as a picture so dark that nothing can be seen in it. The person finds it below their video.
    const told = (film.seen?.problems ?? []).map(inWords);
    return { ok: !wrong.length && !told.length, says: `${seconds.toFixed(0)} seconds in ${width}x${height}. ${told.map((x) => `${x} `).join('')}${wrong.length ? wrong.map((r) => `${r.name}: ${r.items.map((x) => x.text).join(' ')}`).join(' ') : `${by('fine').length} of ${direction.rules.length} rules are kept, ${by('open').length} can't be told here, and it says that this film is too long, which is right.`}` };
  });
  if (file) {
    await t.film('A first-person film with plain figures of our own, made scene by scene. These are not your characters', file);
    await t.show('Some moments of it: your own car, the door, the way there, the can, the fuel, and how it drives away', file, [0.03, 0.12, 0.3, 0.4, 0.56, 0.86]);
  }
  if (!can) return;
  await t.try('Mistakes that were put into its scenes are noticed', async () => {
    const seen = [];
    for (const { n, row, name, how } of WRONG) {
      const [project, right] = [projectOf(id), path.join(dir, `right-${n}.mp4`)];
      const scene = project.scenes[n - 1];
      const clip = fileOf(id, project.media[scene.id].clips.at(-1).file);
      const looks = planOf(project, scene.composite).you.does.find((d) => d.what === 'looks') ?? null;
      const look = async () => {
        await second.call('POST', `/api/projects/${id}/direction`, { scene: scene.id });
        const now = await t.until(async () => { const d = await second.call('GET', `/api/projects/${id}/direction`); return !d.looking && d; }, { minutes: 10, what: 'It was not compared' });
        return now.scenes.find((s) => s.scene === scene.id).rows.find((r) => r.id === row) ?? { state: null, text: '' };
      };
      fs.copyFileSync(clip, right);
      const { width, height, fps } = await probe(right);
      try {
        await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', right, '-vf', how({ width, height, fps: Math.round(fps) || 24, looks }), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'copy', clip]);
        seen.push({ name, ...(await look()) });
      } finally { fs.copyFileSync(right, clip); }
      seen.at(-1).again = (await look()).state; // and with the right one in its place again nothing is said
    }
    t.fact('wrong', seen);
    const [missed, alarms] = [seen.filter((s) => s.state !== 'found'), seen.filter((s) => s.again !== 'fine')];
    return { ok: !missed.length && !alarms.length, says: `${missed.length ? `It missed ${missed.map((s) => s.name).join(', and ')}.` : `It noticed ${seen.map((s) => s.name).join(', ')}.`} ${alarms.length ? 'But it also says something about the right one.' : 'With the right clip in its place again it said nothing.'}` };
  });
  // The same for the finished film: the door of the own car opens, and nothing is heard of it.
  await t.try('A sound that is missing in the finished film is noticed', async () => {
    const project = projectOf(id);
    const [out, film] = [project.scenes[1], project.exports.find((x) => x.film && !x.preview)];
    const door = soundsOf(planOf(project, out.composite)).hits.filter((h) => h.name.startsWith('car-door')).map((h) => film.starts.find((s) => s.id === out.id).at + h.at);
    const now = async () => { const { direction, checked } = await second.call('GET', `/api/projects/${id}/direction`); return { checked, ...direction.rules.find((r) => r.id === 'sounds') }; };
    const right = path.join(dir, 'right-film.mp4');
    const before = await now();
    fs.copyFileSync(file, right);
    try {
      const silent = `volume=0:enable='between(t,${(door[0] - 0.1).toFixed(2)},${(door.at(-1) + 0.5).toFixed(2)})'`;
      await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', right, '-c:v', 'copy', '-af', silent, '-c:a', 'aac', file]);
      await second.call('POST', `/api/projects/${id}/inspect`, {});
      const after = await t.until(async () => { goes(await live('inspect')); const s = await now(); return s.checked !== before.checked && s; }, { minutes: 20, what: 'The film was not looked at once more' });
      const said = after.items.map((x) => x.text).join(' ');
      t.fact('missing', { before: before.state, state: after.state, says: said });
      return { ok: before.state !== 'found' && after.state === 'found' && /door/.test(said), says: after.state === 'found' ? said : 'Two seconds of its sound were taken out, and it said nothing about that.' };
    } finally { fs.copyFileSync(right, file); }
  });
}
