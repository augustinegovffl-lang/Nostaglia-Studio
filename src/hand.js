// The last steps of a clip that was filmed without the viewer's hand. The hand with the can is laid over it, always the same cut-out
// from the approved picture, so it can't change, vanish or turn into something else, and nobody but the hero is ever in the clip.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { SOON } from './ends.js';
import { COLOUR_TAGS, EXACT, FILM, NEWER, quiet, toned, videoCodec } from './film.js';
import { stepsOf } from './take-sound.js';
import { FFMPEG, run } from './video.js';

const { width: W, height: H } = FILM;
// A hand with something heavy in it is never quite still. Slow waves, added up: [how much, times a second, where it begins].
const SWAY = {
  x: [[4, 0.17, 0], [2, 0.39, 1]], // in pixels
  y: [[5, 0.25, 0.7], [2, 0.53, 0]],
  turn: [[0.006, 0.21, 0.4], [0.0035, 0.47, 1.9]], // the can swings a little below the fist, as a part of the circle's radius
};
const FIST = { x: 0.57 * W, y: 0.63 * H };
// How long the hand holds the can out, and then goes down with it, in seconds, and how far, in pixels.
const [OFFER, DOWN, UP, OUT] = [0.6, 0.8, 34, 900];
const MELT = 1 / 3; // seconds
// While the viewer walks, the picture rises and falls a little with every step, and the hand more than the picture. With the foot that is
// put down it is at its lowest. Sideways and turning it takes two steps. In pixels, and parts of the circle's radius.
const STEPS = { picture: { y: 5, x: 4, turn: 0.0011, larger: 0.016 }, hand: { y: 9, x: 5, turn: 0.012 } };

// hand: { file, x, y, width } on a picture of the size `on`, or null when there is none any more.
// from: how much of the film is over before this clip, so that the hand goes on moving where it was in the clip before.
// gives: the second at which the hero has taken the can. Just before, the hand holds it out and sinks out of the picture with it.
// walk: when the viewer walks, see walkOf in take-sound.js, or null.
// tone: how much red, green and blue it needs, see lightOff.
// sound: the file that the sound comes from, when it isn't the clip's own.
// begin: the picture that it goes on from, when it was only filmed towards that one, see turnAround. It melts into the clip.
// fps: how many pictures a second the clip has.
export async function finishClip(clip, target, { hand = null, on, from = 0, gives = null, walk = null, tone = null, sound = null, begin = null, fps = FILM.fps }) {
  const time = `(on-1)/${fps}`;
  const waves = (list) => list.map(([much, often, begin]) => `${much}*sin(2*PI*${often}*(${from}+${time})+${begin})`).join('+');
  // From 0 to 1 between two moments, gently.
  const ease = (a, b) => { const p = `clip((${time}-${a.toFixed(3)})/${(b - a).toFixed(3)},0,1)`; return `${p}*${p}*(3-2*${p})`; };
  const lowered = gives === null ? '' : (() => {
    const end = Math.max(DOWN, gives - 0.05);
    const begin = end - DOWN;
    const up = UP * Math.min(1, begin / OFFER); // without the time for it, it only goes down
    return `-${up}*${ease(Math.max(0, begin - OFFER), Math.max(0.01, begin))}+${OUT + up}*${ease(begin, end)}`;
  })();
  // How far the viewer is into a step, for the picture and, a moment later, for the hand.
  const walking = walk && `${ease(walk.from, walk.from + 0.6)}*(1-${ease(Math.max(walk.from + 0.6, walk.to - 0.5), Math.max(walk.from + 0.7, walk.to + 0.2))})`;
  const step = (much, both, late) => `${much}*${walking}*${both ? 'sin' : 'cos'}(${both ? 1 : 2}*PI*(${time}-${(stepsOf(walk)[0] + late).toFixed(3)})/${walk.every})`;
  // Where the four corners of a picture go: turned a little around a point, moved, and made a little larger.
  const move = ({ around, turn, x: aside, y: up, larger = null }) => {
    const corner = (x, y) => [`${x}-(${y - around.y})*(${turn})+${aside}`, `${y}+(${x - around.x})*(${turn})+${up}`].map((v, i) => (larger ? `${v}+(${[x, y][i] - [W, H][i] / 2})*${larger}` : v));
    return `perspective=${[[0, 0], [W, 0], [0, H], [W, H]].flatMap(([x, y], i) => { const [a, b] = corner(x, y); return [`x${i}='${a}'`, `y${i}='${b}'`]; }).join(':')}:interpolation=cubic:sense=destination:eval=frame`;
  };

  const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase:${EXACT},crop=${W}:${H},setsar=1,unsharp=5:5:0.4:5:5:0`;
  const filters = [`[0:v]fps=${fps},${fit},format=gbrp${toned(tone)}[${begin ? 'later' : 'clip'}]`];
  const inputs = ['-i', clip];
  if (begin) {
    const melt = Math.round(MELT * fps);
    filters.push(`[1:v]${fit},format=rgba,loop=${melt}:1,settb=1/${fps},setpts=N,fade=out:0:${melt}:alpha=1[begin]`, '[later][begin]overlay=format=gbrp:eof_action=pass[clip]');
    inputs.push('-i', begin);
  }
  if (walk) {
    const { x, y, turn, larger } = STEPS.picture;
    filters.push(`[clip]${move({ around: { x: W / 2, y: H * 0.8 }, turn: step(turn, true, 0), x: step(x, true, 0), y: step(-y, false, 0), larger: `${larger}*${walking}` })}[walked]`);
  }
  const film = walk ? '[walked]' : '[clip]';
  if (hand) {
    inputs.push('-i', hand.file);
    const k = W / on.width;
    const [width, x, y] = [hand.width * k, hand.x * k, hand.y * k - (on.height * k - H) / 2].map(Math.round);
    const also = (what, both) => (walk ? `+${step(STEPS.hand[what], both, 0.09)}` : '');
    const sways = move({ around: FIST, turn: `${waves(SWAY.turn)}${also('turn', true)}`, x: `${waves(SWAY.x)}${also('x', true)}`, y: `${waves(SWAY.y)}${also('y', false)}${lowered}` });
    filters.push(
      `[${inputs.length / 2 - 1}:v]format=gbrap,scale=${width}:-1:flags=bicubic,pad=${W * 3}:${H * 3}:${W + x}:${H + y}:color=black@0,crop=${W}:${H}:${W}:${H},format=yuva444p,loop=-1:1,settb=1/${fps},setpts=N,${sways},format=gbrap[hand]`,
      `${film}[hand]overlay=format=gbrp:shortest=1,${NEWER}[v]`,
    );
  } else filters.push(`${film}${NEWER}[v]`);
  if (sound) inputs.push('-i', sound);
  await run(FFMPEG(), [...quiet, ...inputs, '-filter_complex', filters.join(';'), '-map', '[v]', '-map', `${sound ? inputs.length / 2 - 1 : 0}:a?`, ...await videoCodec('master'), ...COLOUR_TAGS, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', target], { timeoutMs: 600000 });
}

// Plays a clip from its end to its beginning.
export async function turnAround(clip) {
  const turned = `${clip}.turned.mp4`;
  try {
    await run(FFMPEG(), [...quiet, '-i', clip, '-vf', 'reverse', '-af', 'areverse', ...await videoCodec('master'), '-c:a', 'aac', '-b:a', '192k', turned], { timeoutMs: 600000 });
    fs.renameSync(turned, clip);
  } finally {
    fs.rmSync(turned, { force: true });
  }
}

// How much red, green and blue a clip needs to have the light of the picture that it starts on, in levels. The video model and the ways
// through several files change it a little, everywhere by the same amount.
export async function lightOff(picture, clip) {
  const [size, most] = [{ w: 54, h: 96 }, 12];
  const [there, here] = await Promise.all([picture, clip].map(async (file) => (await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file,
    '-vf', `scale=${size.w}:${size.h}:flags=area+accurate_rnd+full_chroma_int,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'], { ...SOON, encoding: 'buffer', maxBuffer: 2 ** 24 })).stdout));
  return [0, 1, 2].map((c) => {
    const off = [];
    for (let i = c; i < there.length; i += 3) off.push(there[i] - here[i]);
    // Between the middle ones, so that whatever moves already doesn't count.
    const near = off.sort((a, b) => a - b).slice(Math.floor(off.length * 0.3), Math.ceil(off.length * 0.7));
    return Math.min(most, Math.max(-most, near.reduce((a, b) => a + b, 0) / near.length));
  });
}
