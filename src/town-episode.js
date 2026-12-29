// Episodes in the film look, inside the app: from the lines of a project to a timed plan, which pictures belong to which
// line, and from the finished clips to a video. The same engine as scripts/town/town.mjs, with the open page as the camera.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOSENESS, CROWD, DOES, FEELS, LIGHT, MOMENT, PLACE, WHO } from '../public/film/choices.js';
import { cleanStage } from '../public/stage-words.js';
import { guessEpisode, merge, needsRecording, recordEpisode, refreshEpisode, settingsOf, standard, timeEpisode } from './episode.js';
import { COLOURS, COLOUR_TAGS, output, quiet, videoCodec } from './film.js';
import { mixAside } from './mix.js';
import { checkRules } from './rules.js';
import { fitting, mediaDir, mediaOf } from './shot-files.js';
import { dataDir, projectDir, readJson, writeJson } from './storage.js';
import { fingerprint } from './storyboard.js';
import { ruleOf } from './stories.js';
import { directTown } from './town-director.js';
import { FFMPEG } from './video.js';
import { voiceNow } from './voices.js';

// ---------- Settings ----------
// The standard is town/settings.json. What somebody changes in the app counts for all their new episodes, and every
// project keeps the settings it was made with.
const mineFile = () => path.join(dataDir(), 'episode-settings.json');
const bounded = (value, [low, high], otherwise) =>
  Number.isFinite(Number(value)) && value !== null && value !== '' ? Math.min(high, Math.max(low, Number(value))) : otherwise;
const whole = (value, limits, otherwise) => Math.round(bounded(value, limits, otherwise));
// "From" pushes "to" up when it has to, and the other way round.
const range = (wanted, limits, now) => {
  const [least, most] = [whole(wanted?.least, limits, now.least), whole(wanted?.most, limits, now.most)];
  if (least <= most) return { least, most };
  return wanted?.least === undefined ? { least: most, most } : { least, most: least };
};
// Only what makes sense to change in the app.
function changeable({ length, words, shots, jokes, narrator, picture, captions }) {
  return {
    length,
    words,
    shots,
    jokes,
    narrator: { wordsAMinute: narrator.wordsAMinute, pitch: narrator.pitch },
    picture: { fps: picture.fps },
    captions,
  };
}
// A longer episode gets more words, shots and jokes, and a faster narrator more words.
function scaled({ length, words, shots, jokes, narrator }, ideal, wordsAMinute) {
  const long = ideal / length.ideal;
  const by = (group, f, step = 1) => ({
    least: Math.max(1, Math.round((group.least * f) / step) * step),
    most: Math.max(1, Math.round((group.most * f) / step) * step),
  });
  return {
    length: { least: Math.round(length.least * long), ideal, most: Math.round(length.most * long) },
    words: by(words, (long * wordsAMinute) / narrator.wordsAMinute, 5),
    shots: by(shots, long),
    jokes: by(jokes, long),
  };
}
export function adjustSettings(now, change = {}) {
  const normal = changeable(standard());
  if (change.standard === true) return normal;
  const next = merge(normal, now);
  const speed = whole(change.narrator?.wordsAMinute, [150, 240], next.narrator.wordsAMinute);
  const ideal = whole(change.length?.ideal, [15, 120], next.length.ideal);
  const fresh = scaled(normal, ideal, speed);
  if (ideal !== next.length.ideal) Object.assign(next, fresh);
  else if (speed !== next.narrator.wordsAMinute) next.words = fresh.words;
  next.narrator = { wordsAMinute: speed, pitch: bounded(change.narrator?.pitch, [1, 2], next.narrator.pitch) };
  next.words = range(change.words, [20, 450], next.words);
  next.shots = range(change.shots, [3, 60], next.shots);
  next.jokes = range(change.jokes, [1, 15], next.jokes);
  next.picture = { fps: Number(change.picture?.fps ?? next.picture.fps) === 60 ? 60 : 30 };
  const most = whole(change.captions?.most, [1, 5], next.captions.most);
  next.captions = { most, letters: Math.max(normal.captions.letters, most * 4 - 1) };
  return next;
}
export const episodeSettings = () => ({ standard: adjustSettings({}), mine: adjustSettings(readJson(mineFile(), {})) });
export function saveEpisodeSettings(change) {
  writeJson(mineFile(), adjustSettings(readJson(mineFile(), {}), change));
  return episodeSettings();
}
// How many lines a story of this length has.
export const lineCount = ({ words }) => Math.min(40, Math.max(5, Math.round((words.least + words.most) / 2 / 5.4)));

// ---------- The plan ----------
const dirOf = (project) => path.join(projectDir(project.id), 'episode');
const readyFile = (project) => path.join(dirOf(project), 'ready.json');
const settingsFor = (project) => settingsOf({ settings: project.episode });
const EMPTY = JSON.stringify(cleanStage(null));
const recordingOf = (project, scene) => mediaOf(project, scene.id).recording?.file || null;

const storyOf = (project) => ({
  title: project.seed || ruleOf(project.idea),
  cast: project.cast || {},
  // Stories of the older 3D look come with a stage for every line, which says who does what.
  scenes: project.scenes.map(({ narration, stage, notes }) => ({ narration, notes, ...(JSON.stringify(stage) !== EMPTY && { stage }) })),
});
function planOf(project) {
  const plan = directTown(storyOf(project), { settings: settingsFor(project) });
  plan.shots.forEach((shot, i) => {
    const scene = project.scenes[shot.line];
    const file = recordingOf(project, scene);
    if (file) shot.own = path.join(mediaDir(project.id), file);
    if (scene.say && plan.shots[i - 1]?.line !== shot.line) shot.say = scene.say;
    if (scene.edit?.take && plan.shots[i - 1]?.line !== shot.line) shot.take = scene.edit.take;
  });
  return { ...plan, settings: project.episode };
}

// The page asks for the same episode again and again, so the last few are kept.
const kept = new Map();
function remember(key, make) {
  const found = kept.get(key) || make();
  kept.delete(key);
  kept.set(key, found);
  if (kept.size > 8) kept.delete(kept.keys().next().value);
  return found;
}
const inputs = (project) => [
  storyOf(project),
  project.episode,
  voiceNow(project),
  project.scenes.map((s) => recordingOf(project, s)),
  ...(project.scenes.some((s) => s.say) ? [project.scenes.map((s) => s.say)] : []),
];
const recordedAt = (project) => fs.statSync(readyFile(project), { throwIfNoEntry: false })?.mtimeMs || 0;
const stampOf = (project) =>
  fingerprint(
    project.id,
    recordedAt(project),
    inputs(project),
    project.scenes.map((s) => s.id),
  );

// The timed plan. For lines that the narrator hasn't said yet, the times are guessed from the letters (guessed: true).
export function episodeOf(project) {
  return remember(`plan ${stampOf(project)}`, () => {
    const plan = planOf(project);
    const voice = voiceNow(project);
    if (!voice) return guessEpisode(plan);
    const ready = readJson(readyFile(project), null);
    if (ready?.voice) ready.voice.file = path.join(dirOf(project), 'voice.wav');
    return ready && !needsRecording(plan, ready, voice)
      ? refreshEpisode(plan, ready)
      : timeEpisode(plan, { workDir: dirOf(project), voice });
  });
}
const hasVoice = (episode) => !episode.guessed && !episode.unmixed;
export const needsVoice = (project) => !!voiceNow(project) && !hasVoice(episodeOf(project));

// Gives the credits it took, for a voice from ElevenLabs. acts: see recordEpisode.
export async function recordVoice(project, { acts, onChild, onStep }) {
  const plan = planOf(project);
  const pace = acts && (acts.pace * settingsFor(project).narrator.wordsAMinute) / standard().narrator.wordsAMinute;
  const ready = await recordEpisode(plan, { workDir: dirOf(project), voice: voiceNow(project), acts: acts && { ...acts, pace }, onChild, onStep });
  const part = `${readyFile(project)}.part`;
  fs.writeFileSync(part, JSON.stringify(ready));
  fs.renameSync(part, readyFile(project));
  return ready.credits;
}

// ---------- Which pictures belong to which line ----------
// Everything that can be seen in a line decides its key. When the key is the same, its clip can stay.
export function partsOf(project) {
  return remember(`parts ${stampOf(project)}`, () => {
    const { fps, shots, words, captions, people } = episodeOf(project);
    const picture = (t) => Math.round(t * fps);
    const parts = {};
    project.scenes.forEach((scene, line) => {
      const first = shots.findIndex((s) => s.line === line);
      if (first < 0) return;
      const last = shots.findLastIndex((s) => s.line === line);
      // A take is one long shot over several lines. When a part of it changes, all of it is filmed again.
      let [from, to] = [first, last];
      while (shots[from].continues) from -= 1;
      while (shots[to + 1]?.continues) to += 1;
      const start = shots[from].from;
      const take = shots
        .slice(from, to + 1)
        .map(({ sounds, ambience, quiet: silent, says, say, hold, least, own, line: of, ...look }) => ({
          ...look,
          from: picture(look.from - start),
          to: picture(look.to - start),
        }));
      const said = words
        .filter((w) => w.shot >= from && w.shot <= to)
        .map((w) => [
          w.text,
          w.shot - from,
          Math.round((w.start - start) * 1000),
          Math.round((w.end - start) * 1000),
          !!w.key,
          !!w.fresh,
          !!w.loud,
        ]);
      const text = JSON.stringify(take);
      const [a, b] = [picture(shots[first].from), picture(shots[last].to)];
      parts[scene.id] = {
        first: a,
        frames: b - a,
        key: fingerprint(
          'film town 1',
          take,
          said,
          Object.entries(people || {}).filter(([id]) => text.includes(`"${id}"`)),
          a - picture(start),
          b - a,
          captions,
          fps,
        ),
        // One picture to look at for every cut in this line, from the middle of what happens.
        stills: shots
          .map((s, i) => ({ s, i }))
          .filter(({ s, i }) => s.line === line && (i === first || !s.continues))
          .map(({ s, i }) => {
            let end = i;
            while (end < last && shots[end + 1].continues) end += 1;
            return picture(s.from + (shots[end].to - s.from) * 0.62);
          }),
      };
    });
    return parts;
  });
}

// ---------- Clips ----------
// small: the quick preview. Both kinds are kept, so a change in one line films only that line again.
export function pictureOf(project, small) {
  const { picture, preview } = settingsFor(project);
  const { width, height, passes } = small ? preview : picture;
  return { width, height, passes, shutter: picture.shutter, fps: picture.fps, captions: project.options.captions };
}
const clipKey = (project, part, small) => fingerprint(part.key, pictureOf(project, small));
export function clipOf(project, scene, small) {
  const part = partsOf(project)[scene.id];
  if (!part) return null;
  const key = clipKey(project, part, small);
  return fitting(mediaOf(project, scene.id).clips, null, (v) => v.key === key);
}
// When every line begins in the finished video, and when the picture cuts, in seconds.
export function timesOf(project) {
  const { fps, shots } = episodeOf(project);
  const parts = partsOf(project);
  return {
    begins: project.scenes.filter((s) => parts[s.id]).map((s) => ({ id: s.id, at: Math.round((parts[s.id].first / fps) * 100) / 100 })),
    cuts: shots.filter((s) => !s.continues && s.from > 0).map((s) => s.from),
  };
}
// What there is of a line now, for the review: its clip in the best size, and a name for what the director decided about it.
export const lineNow = (project, scene) =>
  safely(
    () => ({
      clip: clipOf(project, scene, false) ?? clipOf(project, scene, true),
      key: partsOf(project)[scene.id]?.key ?? null,
    }),
    { clip: null, key: null },
  );
const KEEP = 2; // clips of the same size per line, so a change can be taken back without filming again
// needed: files that the review still compares with, see versions.js.
export function addClip(project, sceneId, version, needed = new Set()) {
  const m = mediaOf(project, sceneId);
  const same = m.clips.filter((v) => v.small === version.small);
  const old = same.filter((v) => !needed.has(v.file));
  for (const v of old.slice(0, Math.max(0, same.length + 1 - KEEP))) {
    for (const file of [v.file, v.seen?.moments].filter(Boolean)) fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
    m.clips.splice(m.clips.indexOf(v), 1);
  }
  m.clips.push(version);
  m.clip = version.file;
}
// A new version of the engine films everything again when a video is made. Until then the old clips are fine to look at.
let engine = null;
export function engineVersion() {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'film');
  engine ||= fingerprint(
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.js') && !['check.js', 'choices.js'].includes(f))
      .sort()
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8')),
  );
  return engine;
}
// The lines that still have to be filmed, in order.
export const linesToFilm = (project, small) =>
  project.scenes.filter((scene) => partsOf(project)[scene.id] && clipOf(project, scene, small)?.engine !== engineVersion());
// The timed plan without what only this computer needs to know, and a key that says if two of them are the same.
const forPage = (project) =>
  remember(`page ${stampOf(project)}`, () => {
    const { voice, spoken, settings, ...episode } = episodeOf(project);
    episode.shots = episode.shots.map(({ own, ...shot }) => shot);
    return { episode, episodeKey: fingerprint(episode) };
  });
// What the page needs to film one line, and what to write down about the clip. What the page measures in the 3D scene is written down with it.
export function filmJob(project, scene, small) {
  const part = partsOf(project)[scene.id];
  const version = { key: clipKey(project, part, small), engine: engineVersion(), small };
  return {
    shot: {
      ...forPage(project),
      first: part.first,
      frames: part.frames,
      ...pictureOf(project, small),
      measured: (facts) => {
        version.measured = facts;
      },
    },
    version,
  };
}
// Clips are only an in-between step, so they are saved quickly and almost without loss.
export async function clipCodec(small) {
  const [, name] = await videoCodec();
  const how = { libx264: ['-preset', 'veryfast', '-crf', small ? '20' : '12'], h264_videotoolbox: ['-b:v', small ? '10M' : '60M'] }[
    name
  ] || ['-q:v', small ? '4' : '1'];
  return ['-c:v', name, ...how, ...COLOURS];
}

// ---------- For the page ----------
export function describeEpisode(project) {
  const has = safely(
    () =>
      project.scenes.map((scene) => ({
        full: clipOf(project, scene, false),
        small: clipOf(project, scene, true),
        part: partsOf(project)[scene.id],
      })),
    [],
  );
  return Object.fromEntries(
    project.scenes.map((scene, i) => {
      const { full = null, small = null, part = null } = has[i] || {};
      const url = (v) => (v ? `/files/${project.id}/media/${v.file}` : null);
      return [
        scene.id,
        {
          picture: null,
          oldPicture: null,
          clip: url(full || small),
          ready: !part || !!full,
          previewed: !part || !!small || !!full,
          pictures: [],
          clips: [],
          recording: url(mediaOf(project, scene.id).recording),
        },
      ];
    }),
  );
}
// A story without a single word has no plan yet.
function safely(make, otherwise) {
  try {
    return make();
  } catch {
    return otherwise;
  }
}
// A story of the older 3D looks can go back to them. One that was only written as lines can't, because nothing says what to draw.
export const hasOldShots = (project) => project.scenes.some((s) => s.visual || JSON.stringify(s.stage) !== EMPTY);
// Changes whenever a new video would come out different from the last one.
export const episodeKey = (project) =>
  fingerprint(
    'film town',
    inputs(project),
    project.options.captions,
    project.options.effects,
    project.music?.file,
    project.music && project.options.musicLevel,
  );

// What the director decided for a line, in the names of the lists that the page shows.
function decided({ where, place, mood, moment = 'none', people = [], animals = [], crowds = [], camera = {} }) {
  const cameras = [camera, ...[camera.then || []].flat()];
  const id = cameras.map((c) => c.on).find((on) => typeof on === 'string');
  const all = [...people, ...animals];
  const star = all.find((p) => (p.as || p.who || p.kind) === id) || all.find((p) => !p.extra) || {};
  const others = people.filter((p) => p.extra).length + crowds.reduce((n, c) => n + (c.spots?.length ?? c.count ?? 8), 0);
  const out = {
    place: Object.keys(PLACE).find((key) => PLACE[key][0] === where && PLACE[key][1] === !!place),
    light: mood,
    who: star.who || star.kind,
    do: star.do,
    feel: star.feel,
    camera: cameras.map((c) => c.size).find(Boolean),
    moment,
    crowd: Object.keys(CROWD).sort((a, b) => Math.abs(a - others) - Math.abs(b - others))[0],
  };
  const lists = { place: PLACE, light: LIGHT, who: WHO, do: DOES, feel: FEELS, camera: CLOSENESS, moment: MOMENT, crowd: CROWD };
  return Object.fromEntries(Object.entries(out).filter(([key, value]) => Object.hasOwn(lists[key], value)));
}
// Only what the person can do something about.
function remarksOn(episode, settings) {
  const words = episode.words.length;
  return checkRules(episode, settings).flatMap(
    ({ kind, shot }) =>
      ({
        opening: 'The first line has to start with "In this town".',
        words: `The story has ${words} words. Your aim is ${settings.words.least} to ${settings.words.most}.`,
        length: `It lasts ${Math.round(episode.seconds)} seconds. Your aim is ${settings.length.least} to ${settings.length.most}.`,
        'worn-out words': `Line ${episode.shots[shot - 1]?.line + 1} says something that every video says. Say what happens instead.`,
      })[kind] || [],
  );
}
// Changes whenever the page needs the plan again.
export const planKey = (project) => safely(() => forPage(project).episodeKey, null);
// The plan with everything the page shows about it: a picture for every cut, and how the story measures up to the settings.
export function episodeView(project) {
  if (!project.scenes.some((s) => /[\p{L}\p{N}]/u.test(s.narration))) return null;
  const { episode, episodeKey: key } = forPage(project);
  const lines = Object.entries(partsOf(project)).map(([id, part]) => {
    const at = project.scenes.findIndex((s) => s.id === id);
    return [id, { key: part.key, stills: part.stills, decided: decided(episode.shots.find((s) => s.line === at)) }];
  });
  return {
    key,
    episode,
    lines: Object.fromEntries(lines),
    recorded: !episode.guessed,
    seconds: Math.round(episode.seconds),
    words: episode.words.length,
    shots: episode.shots.filter((s) => !s.continues).length,
    jokes: episode.jokes.length,
    remarks: remarksOn(episode, settingsFor(project)),
  };
}

// ---------- The finished video ----------
const MUSIC_BELOW = { quiet: 16, normal: 11, loud: 6 }; // dB under the voice
export async function joinEpisode(project, { small, target, onChild }) {
  const episode = episodeOf(project);
  const settings = settingsFor(project);
  settings.sound.musicBelowVoice = MUSIC_BELOW[project.options.musicLevel] ?? MUSIC_BELOW.quiet;
  const media = mediaDir(project.id);
  const clips = project.scenes.map((scene) => clipOf(project, scene, small)).filter(Boolean);
  const work = path.join(projectDir(project.id), 'join');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try {
    const sound = path.join(work, 'sound.wav');
    const list = path.join(work, 'clips.txt');
    fs.writeFileSync(list, clips.map((c) => `file '${path.join(media, c.file).replaceAll("'", "'\\''")}'`).join('\n'));
    await mixAside(
      episode,
      {
        out: sound,
        voice: hasVoice(episode) ? episode.voice.file : null,
        settings,
        music: project.music ? path.join(media, project.music.file) : null,
        effects: project.options.effects,
      },
      onChild,
    );
    // Every picture gets its place by counting, so the voice and the lips stay together to the last second.
    const [codec, name, ...how] = await videoCodec();
    await output(
      FFMPEG(),
      [
        ...quiet,
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        list,
        '-i',
        sound,
        '-map',
        '0:v',
        '-map',
        '1:a',
        '-vf',
        `setpts=N/(${episode.fps}*TB)`,
        codec,
        name,
        ...(small && name === 'libx264' ? ['-preset', 'veryfast', '-crf', '22'] : how),
        ...COLOUR_TAGS,
        '-r',
        String(episode.fps),
        '-c:a',
        'aac',
        '-b:a',
        small ? '160k' : '256k',
        '-movflags',
        '+faststart',
        target,
      ],
      undefined,
      onChild,
    );
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  const warnings =
    !hasVoice(episode) && voiceNow(project)
      ? ['The voice did not work, so this video has no spoken words. Press the button again to try once more.']
      : [];
  return { seconds: Math.round(episode.seconds * 10) / 10, warnings };
}
