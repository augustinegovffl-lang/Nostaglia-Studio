// Cuts a directed video: the finished clips, the recorded lines and the cutting rules of its kind become one 1080x1920 file, with soft
// camera moves, words on screen that leave faces alone, even colours and even sound. What is decided here for every scene comes from
// cutOf in production/editor.js. Everything runs in FFmpeg on this computer. All other videos are joined by joinFilm in film.js.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { SOON } from './ends.js';
import { COLOUR_TAGS, FILM, FINISH, HOLD, LIKE_OTHERS, loudnessOf, NEWER, ONLY_WORLD, output, probe, quiet, seenPart, standing, underVoice, videoCodec } from './film.js';
import { narratorPython, pythonPath } from './local.js';
import { recordingsIn } from './heard.js';
import { findFaces } from './look.js';
import { layRecordings } from './recorded.js';
import { cutOf, spreadWords, wordsOnScreen } from './production/editor.js';
import { filmRate } from './smooth.js';
import { writeTune } from './sounds.js';
import { FFMPEG, run } from './video.js';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { width: W, height: H } = FILM;
const fixed = (n) => n.toFixed(3);
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

// ---------- Movement ----------
// How a picture moves that nobody filmed. The camera already moves a little when a scene begins and still does when it ends, so one scene
// flows into the next; only in the last one it comes to rest. The amount grows with the time, so it is never hurried. focus: the point
// that stays where it is, from 0 to 1. everyFrame: over a clip instead of a single picture.
export function moveOf(camera, frames, { last = false, focus = { x: 0.5, y: 0.42 }, everyFrame = false, fps = FILM.fps } = {}) {
  const seconds = frames / fps;
  const p = `((on-1)/${Math.max(1, frames - 1)})`;
  const e = last ? `(${p}*(2-${p}))` : `(0.5*${p}+0.5*${p}*${p}*(3-2*${p}))`;
  const near = Math.min(0.16, 0.03 * seconds);
  const across = Math.min(0.9, 0.2 * seconds);
  const [low, high] = [0.5 - across / 2, 0.5 + across / 2].map((n) => n.toFixed(3));
  const there = `(${low}+${across.toFixed(3)}*${e})`;
  const back = `(${high}-${across.toFixed(3)}*${e})`;
  const [fx, fy] = [focus.x, focus.y].map((n) => Math.min(1, Math.max(0, n)).toFixed(3));
  const [zoom, x, y] = {
    'push in': [`1+${near.toFixed(4)}*${e}`, fx, fy],
    'pull back': [`${(1 + near).toFixed(4)}-${near.toFixed(4)}*${e}`, fx, fy],
    'pan left': ['1.14', back, fy], 'pan right': ['1.14', there, fy], follow: ['1.14', there, fy],
    'tilt up': ['1.14', fx, back], 'tilt down': ['1.14', fx, there],
  }[camera] ?? [`1+${Math.min(0.045, 0.009 * seconds).toFixed(4)}*${e}`, fx, fy]; // a picture that stands quite still looks like a mistake
  return `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},format=yuv420p,${everyFrame ? '' : `${standing(fps)},`}`
    + seenPart({ zoom, left: `(W-W/(${zoom}))*${x}`, top: `(H-H/(${zoom}))*${y}` });
}

// ---------- Colours ----------
// How white looks in a picture: the usual tint of everything that is nearly grey. A close picture and one from far away have different
// colours, but in the same light the same white. pixels: planes of light, u and v. Null when hardly anything in it is grey.
export function whiteOf(pixels, size) {
  const [us, vs] = [[], []];
  for (let i = 0; i < size; i += 1) {
    const [light, u, v] = [pixels[i], pixels[size + i], pixels[2 * size + i]];
    if (light > 60 && light < 225 && Math.abs(u - 128) < 13 && Math.abs(v - 128) < 13) { us.push(u); vs.push(v); }
  }
  return us.length > size * 0.06 ? { u: middle(us), v: middle(vs) } : null;
}
const SMALL = { width: 96, height: 168 };
async function whiteIn(file, at) {
  const { stdout } = await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', ...(at ? ['-ss', fixed(at)] : []), '-i', file,
    '-vf', `scale=${SMALL.width}:${SMALL.height}:flags=area,format=yuv444p`, '-frames:v', '1', '-f', 'rawvideo', '-'], { ...SOON, encoding: 'buffer' });
  return whiteOf(stdout, SMALL.width * SMALL.height);
}
// What has to be added to the tint of every scene, so that white is the same everywhere in the same place. Never much: a picture that is
// meant to be different stays different.
export function evenWhites(whites, places) {
  return whites.map((white, i) => {
    const same = whites.filter((w, k) => w && places[i] && places[k] === places[i]);
    if (!white || same.length < 2) return null;
    const off = (key) => Math.max(-5, Math.min(5, (middle(same.map((w) => w[key])) - white[key]) * 0.7));
    const tint = { u: off('u'), v: off('v') };
    return Math.abs(tint.u) + Math.abs(tint.v) > 1 ? tint : null;
  });
}

// ---------- Words that leave faces alone ----------
const HEIGHTS = { usual: [0.7, 0.78, 0.24], higher: [0.24, 0.32] };
const TALL = { beat: 0.075, line: 0.11 };
// How high the words of a scene stand: at the usual height, unless a face is there. faces: [{ x, y, w, h }] from 0 to 1.
export function heightFor(faces, how, { higher = false } = {}) {
  const over = (at) => faces.reduce((n, f) => {
    const wide = Math.max(0, Math.min(f.x + f.w, 0.88) - Math.max(f.x, 0.12));
    const high = Math.max(0, Math.min(f.y + f.h, at + TALL[how] / 2) - Math.max(f.y, at - TALL[how] / 2));
    return n + (wide * high) / (f.w * f.h);
  }, 0);
  const all = HEIGHTS[higher ? 'higher' : 'usual'].map((at) => ({ at, over: over(at) }));
  return (all.find((h) => h.over < 0.05) ?? all.reduce((a, b) => (b.over < a.over ? b : a))).at;
}
// Every face that is seen in each of the scenes, looked for in three moments of it.
async function facesIn(shots, workDir) {
  if (!fs.existsSync(narratorPython()) || !shots.some(Boolean)) return shots.map(() => []);
  try {
    const pictures = [];
    for (const [i, shot] of shots.entries()) {
      if (!shot) continue;
      const fit = 'scale=432:768:force_original_aspect_ratio=increase:flags=area,crop=432:768';
      const name = path.join(workDir, `face-${i}-%d.jpg`);
      await run(FFMPEG(), [...quiet, ...(shot.still ? ['-i', shot.file, '-vf', fit, '-frames:v', '1'] : ['-ss', fixed(shot.from), '-t', fixed(shot.seconds), '-i', shot.file, '-vf', `fps=${(3 / shot.seconds).toFixed(3)},${fit}`, '-frames:v', '3']), '-q:v', '3', name]);
      for (let n = 1; n <= 3; n += 1) if (fs.existsSync(name.replace('%d', n))) pictures.push({ i, file: name.replace('%d', n) });
    }
    const found = await findFaces(pictures.map((p) => p.file));
    return shots.map((_, i) => pictures.flatMap((p, n) => (p.i === i ? found[n] : [])));
  } catch (err) {
    console.error(err); // then the words stand at the usual height
    return shots.map(() => []);
  }
}

// ---------- Sound ----------
// The own sound of the clips in the finished film, under a voice and where nobody speaks: how loud at most, in LUFS, and how high its
// highest peaks, in dB. It is the sound of the video model, which clicks and hisses. So it is only ever made quieter, also when the voice
// gets louder at the end, and under a voice what is above "soft" Hz fades, which takes the sharpness out of the clicks.
const WORLD = { under: { loud: -33, peak: -28, soft: 3000 }, alone: { loud: -25, peak: -14 } };
const CLIP = -12; // where the limiter holds, in dB
const worldOf = (own, { loud, peak, soft }) => {
  const first = CLIP - peak;
  return [`volume=${(first + (own === null ? 0 : Math.min(0, loud - own))).toFixed(1)}dB`, soft && `lowpass=f=${soft}:poles=1,lowpass=f=${soft}:poles=1`,
    `alimiter=limit=${(10 ** (CLIP / 20)).toFixed(3)}:attack=1:release=40:level=false`, first && `volume=${-first}dB`].filter(Boolean).join(',');
};
const FLOWS = { cut: 0.3, blink: 0.2, melt: 0.6 }; // how long a scene is still heard after the next one has begun

// shots, in their order: { file, still, seconds, voice, spoken, words, parts, rest, text, place, camera, nudge, show, stands, loud }
//   file     the clip, or the picture of a still scene       seconds  how long a still scene was planned
//   voice    the file of its line, "spoken" seconds long     words    when every word of it is said, or parts, when every sentence is
//   show     where somebody wants the words: "higher" or "off"      loud     how loud the sound of the clip is, when it is known
//   stands   how long the clip stands before it moves        sounds   what the plan wants to be heard, see recordingsIn in heard.js
//   hush     what is not heard: "clip", its own sound, or "all", so that only the voice is left
//   travels  whether the camera's move is made here, over the clip, because it was filmed with a camera that stands still
// edit: the cutting rules of this kind of video, see production/direction.js. tune: "piano" plays the app's own when there is no music.
// Returns { warnings, plain, starts, seconds, cuts, sounds }, with sounds: for every scene { own, play }, see recordingsIn.
export async function cutFilm({ shots, edit, quick = false, captions = true, music = null, tune = 'none', musicLevel = 'quiet', workDir, target, plain = null, onStep = () => {} }) {
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  if (!music && tune !== 'none') writeTune(music = path.join(workDir, 'tune.wav'));
  const warnings = [];
  try {
    const codec = await videoCodec('final');
    const files = await Promise.all(shots.map(async (s) => (s.still ? { seconds: s.seconds, audio: false } : await probe(s.file))));
    const own = files.map((f, i) => f.audio && !shots[i].hush); // whether the clip's own sound is in the film
    const fps = shots.every((s) => s.still) ? FILM.fps * 2 : filmRate(files.map((f) => f.fps));
    const cuts = cutOf(shots.map((s, i) => ({ ...s, clip: files[i].seconds })), edit, { quick });
    const total = cuts.reduce((n, c) => n + c.seconds, 0);

    // ---------- What is heard besides the voice ----------
    let real = null;
    if (shots.some((s) => s.sounds)) {
      try {
        const said = (await Promise.all(shots.map((s) => (s.voice ? loudnessOf(s.voice) : null)))).filter((l) => l !== null);
        real = await recordingsIn(shots.map((s, i) => ({ ...s, silent: !files[i].audio })), cuts, { voice: said.length ? middle(said) : null });
        if (real.loops.length + real.hits.length) await layRecordings({ seconds: total, loops: real.loops, hits: real.hits, target: path.join(workDir, 'real.wav') });
      } catch (err) {
        console.error(err); // then the clips keep their own sound
        real = null;
      }
    }
    const recorded = !!real && real.loops.length + real.hits.length > 0;
    real?.scenes.forEach((s, i) => { own[i] &&= s.own; });

    // ---------- What is said, when it is seen, and where ----------
    const speaks = shots.map((s) => captions && s.show !== 'off' && !!s.text);
    const faces = await facesIn(shots.map((s, i) => (speaks[i] || s.still || s.travels ? { ...s, ...cuts[i] } : null)), workDir);
    const wanted = shots.flatMap((s, i) => {
      if (!speaks[i]) return [];
      const { voiceAt, seconds } = cuts[i];
      const later = (list) => list.map((w) => ({ ...w, start: w.start + voiceAt, end: w.end + voiceAt }));
      const y = heightFor(faces[i], edit.words, { higher: s.show === 'higher' });
      const seen = s.words?.length ? wordsOnScreen(later(s.words), edit.words, seconds)
        : s.voice ? wordsOnScreen(later((s.parts?.length ? s.parts : [{ text: s.text, start: 0, end: s.spoken }]).flatMap((p) => spreadWords(p.text, p.start, p.end))), edit.words, seconds)
          // Without a voice everybody reads at their own pace, so a whole sentence stays.
          : edit.words === 'beat' ? wordsOnScreen(spreadWords(s.text, 0.1, seconds - 0.2), 'beat', seconds) : [{ text: s.text, start: 0.15, end: seconds - 0.1 }];
      return seen.map((w, n) => ({ ...w, shot: i, y, how: edit.words, out: path.join(workDir, `words-${i}-${n}.png`) }));
    });
    let written = [];
    if (wanted.length) {
      try {
        const boxes = JSON.parse(await output(pythonPath(), [path.join(here, 'scripts', 'captions.py')], JSON.stringify({ width: W, height: H, captions: wanted.map(({ text, out, how, y }) => ({ text, out, how, y })) })));
        written = wanted.map((w, n) => ({ ...w, box: boxes[n] }));
      } catch (err) {
        console.error(err);
        warnings.push('Captions could not be drawn, so there are none.');
      }
    }

    // ---------- Colours and loudness ----------
    const places = shots.map((s) => s.place ?? null);
    const several = places.some((p, i) => p && places.indexOf(p) !== i);
    const tints = several ? evenWhites(await Promise.all(shots.map((s, i) => whiteIn(s.file, s.still ? 0 : cuts[i].from))), places) : [];
    const louds = await Promise.all(shots.map((s, i) => (own[i] ? s.loud ?? loudnessOf(s.file) : null)));
    const worlds = shots.map((s, i) => worldOf(louds[i], s.voice ? WORLD.under : WORLD.alone));

    for (const [i, shot] of shots.entries()) {
      onStep(i);
      const { seconds, from, voiceAt, held, into } = cuts[i];
      const frames = Math.round(seconds * fps);
      const next = cuts[i + 1]?.into;
      const last = i === shots.length - 1;
      const inputs = ['-i', shot.file];
      const add = (...args) => { inputs.push(...args); return inputs.filter((a) => a === '-i').length - 1; };

      // ---------- The picture ----------
      const face = faces[i].length ? faces[i].reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)) : null;
      const move = { last: last && edit.close > 0, fps, ...(face && { focus: { x: face.x + face.w / 2, y: face.y + face.h / 2 } }) };
      const look = [
        shot.still ? moveOf(shot.camera, frames, move) : `fps=${fps},trim=start=${fixed(from)},setpts=PTS-STARTPTS,tpad=stop=-1:stop_mode=clone`,
        // Where the voice needs longer than the clip, its last picture stays. A slow move over the whole scene keeps that from looking frozen.
        !shot.still && (shot.travels || held > 0.15 ? moveOf(shot.travels ? shot.camera : 'still', frames, { ...move, everyFrame: true }) : `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}`),
        'setsar=1', tints[i] && `format=yuv420p,lutyuv=u='clip(val+${fixed(tints[i].u)},0,255)':v='clip(val+${fixed(tints[i].v)},0,255)'`,
        edit.grain && 'format=yuv420p,unsharp=5:5:0.4:5:5:0,noise=c0s=3:c0f=t', `trim=end_frame=${frames}`,
      ].filter(Boolean);
      const filters = [];
      let picture = `[0:v]${look.join(',')}`;
      if (next === 'melt') {
        // The next scene starts with the last picture of this one, without its words.
        filters.push(`${picture},split[seen][kept]`, `[kept]trim=start_frame=${frames - 1},format=rgb24[end]`);
        picture = '[seen]null';
      }
      if (into === 'melt') picture += `[new];[${add('-loop', '1', '-framerate', String(fps), '-t', '0.5', '-i', `end-${i - 1}.png`)}:v]format=rgba,fade=t=out:d=0.5:alpha=1[old];[new][old]overlay=eof_action=pass`;
      written.filter((w) => w.shot === i).forEach((w, n) => {
        const [first, over] = [w.start, w.end].map((t) => Math.round(t * fps));
        const long = (over - first) / fps;
        const at = add('-loop', '1', '-framerate', String(fps), '-t', fixed(long), '-i', w.out);
        const { x, y, width, height } = w.box;
        // Large words jump up a little when they are said. Small ones come and go softly.
        const comes = w.how === 'beat' ? `scale=w='iw*min(1,0.8+2.4*t)':h='ih*min(1,0.8+2.4*t)':eval=frame` : `fade=t=in:d=0.1:alpha=1,fade=t=out:st=${fixed(Math.max(0, long - 0.1))}:d=0.1:alpha=1`;
        picture += `[p${n}];[${at}:v]format=rgba,${comes},setpts=PTS+${first}/${fps}/TB[w${n}];[p${n}][w${n}]overlay=x='${x}+(${width}-w)/2':y='${y}+(${height}-h)/2':enable='gte(t,${fixed(first / fps - 0.01)})*lt(t,${fixed(over / fps - 0.01)})'`;
      });
      const fades = [
        into === 'blink' && 'fade=t=in:d=0.16', next === 'blink' && `fade=t=out:st=${fixed(seconds - 0.12)}:d=0.12`,
        last && edit.close > 0 && `fade=t=out:st=${fixed(seconds - edit.close)}:d=${edit.close}`,
      ].filter(Boolean);
      filters.push(`${picture},${[...fades, NEWER, `trim=end_frame=${frames}`].join(',')}[v]`);

      // ---------- The sound ----------
      // Played forwards and then backwards, the sound of a clip never ends too early, and nobody hears where it turns.
      const world = ['[silence]'];
      const heard = (input, at, long, level, fadesOf, name) => {
        const both = [`${name}a`, `${name}b`, `${name}c`];
        filters.push(`[${input}:a]aresample=48000,aformat=channel_layouts=stereo,asplit[${both[0]}][${both[1]}]`, `[${both[1]}]areverse[${both[2]}]`,
          `[${both[0]}][${both[2]}]concat=n=2:v=0:a=1,atrim=start=${fixed(at)}:duration=${fixed(long)},asetpts=PTS-STARTPTS,${level},${fadesOf},apad,atrim=duration=${fixed(seconds)}[${name}]`);
        world.push(`[${name}]`);
      };
      filters.push(`[${add('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo')}:a]atrim=duration=${fixed(seconds)},asplit[silence][quiet]`);
      const flows = Math.min(FLOWS[into] ?? 0, seconds / 2);
      const under = i > 0 && own[i - 1] && flows > 0;
      if (own[i]) heard(0, from, seconds, worlds[i], `afade=t=in:d=${under ? flows : 0.05}:curve=qsin`, 'own');
      if (under) heard(add('-i', shots[i - 1].file), cuts[i - 1].from + cuts[i - 1].seconds, flows, worlds[i - 1], `afade=t=out:d=${fixed(flows)}:curve=qsin`, 'before');
      filters.push(`${world.join('')}amix=inputs=${world.length}:normalize=0:duration=first[world]`);
      if (shot.voice) filters.push(`[${add('-i', shot.voice)}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(voiceAt * 1000)}:all=1,apad,atrim=duration=${fixed(seconds)}[voice]`);
      filters.push(shot.voice ? '[quiet][voice]amix=inputs=2:normalize=0:duration=first[a]' : '[quiet]anull[a]');
      // Two sounds: the voice, and the own sound of the clips, which the last step must not make louder.
      await run(FFMPEG(), [...quiet, ...inputs, '-filter_complex', filters.join(';'), '-map', '[v]', '-map', '[a]', '-map', '[world]', ...codec, ...COLOUR_TAGS, '-r', String(fps), '-c:a', 'pcm_s16le', `part-${i}.mkv`,
        ...(next === 'melt' ? ['-map', '[end]', '-frames:v', '1', `end-${i}.png`] : [])], { cwd: workDir, timeoutMs: 600000 });
    }

    // ---------- One film ----------
    onStep(shots.length);
    fs.writeFileSync(path.join(workDir, 'parts.txt'), shots.map((_, i) => `file 'part-${i}.mkv'`).join('\n'));
    const parts = ['-f', 'concat', '-i', 'parts.txt'];
    const ends = edit.close > 0 ? `,afade=t=out:st=${fixed(total - edit.close)}:d=${edit.close}` : '';
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const finish = async (withMusic, file) => {
      const mixed = `mixed-${withMusic ? 1 : 0}.wav`;
      const heard = [recorded ? ['-i', 'real.wav'] : [], withMusic ? ['-stream_loop', '-1', '-i', music] : []];
      const all = recorded ? '[0:a:0][1:a]amix=inputs=2:normalize=0:duration=first[all]' : '[0:a:0]anull[all]';
      await run(FFMPEG(), [...quiet, ...parts, ...heard.flat(), '-filter_complex', `${all};${withMusic ? underVoice({ voice: '[all]', music: `[${recorded ? 2 : 1}:a]`, level: musicLevel, seconds: total }) : '[all]anull'}${ends}[a]`, '-map', '[a]', '-c:a', 'pcm_f32le', mixed], { cwd: workDir, timeoutMs: 600000 });
      // One gain for the whole film, so a whisper stays a whisper. Only the highest peaks are held back. The own sound of the clips comes
      // in after that gain.
      const loud = await loudnessOf(path.join(workDir, mixed));
      const [wants, most] = withMusic || shots.some((s) => s.voice) ? [LIKE_OTHERS, 24] : [ONLY_WORLD, 0];
      const gain = loud === null || loud < -65 ? 0 : Math.max(-20, Math.min(most, wants - loud));
      await run(FFMPEG(), [...quiet, ...parts, '-i', mixed, '-filter_complex', `[1:a]volume=${gain.toFixed(2)}dB[said];[0:a:1]anull${ends}[world];[said][world]amix=inputs=2:normalize=0:duration=first,alimiter=limit=${HOLD}:attack=3:release=60:level=false[a]`,
        '-map', '0:v', '-map', '[a]', ...FINISH, '-ar', '48000', '-t', fixed(total), file], { cwd: workDir, timeoutMs: 600000 });
      if (most || music || recorded) return;
      const heardIn = await loudnessOf(file);
      if (heardIn !== null && heardIn < ONLY_WORLD - 6) warnings.push('This video is quiet. Only the sounds of the clips are in it, and louder they would crackle, because the video AI makes them. With a voice or your own music there is more to hear.');
    };
    await finish(!!music, target);
    // The same video without the music, for adding a song in TikTok or YouTube while posting.
    if (music && plain) await finish(false, plain);
    return { warnings, plain: !!(music && plain), starts: cuts.map((c) => Math.round(c.start * 100) / 100), seconds: Math.round(total * 10) / 10, cuts, sounds: real?.scenes ?? null };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
