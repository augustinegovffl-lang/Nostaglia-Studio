// The last steps of a clip that was filmed without the viewer's hand. The hand with the can is laid over it, always the same cut-out
// from the approved picture, so it can't change, vanish or turn into something else, and nobody but the hero is ever in the clip.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { COLOUR_TAGS, EXACT, FILM, NEWER, quiet, toned, videoCodec } from './film.js';
import { FFMPEG, run } from './video.js';

const { width: W, height: H, fps } = FILM;
// A hand with something heavy in it is never quite still. Slow waves, added up: [how much, times a second, where it begins].
const SWAY = {
  x: [[4, 0.17, 0], [2, 0.39, 1]], // in pixels
  y: [[5, 0.25, 0.7], [2, 0.53, 0]],
  turn: [[0.006, 0.21, 0.4], [0.0035, 0.47, 1.9]], // the can swings a little below the fist, as a part of the circle's radius
};
const FIST = { x: 0.57 * W, y: 0.63 * H };
// How long the hand holds the can out, and then goes down with it, in seconds, and how far, in pixels.
const [OFFER, DOWN, UP, OUT] = [0.6, 0.8, 34, 900];
const MELT = 8; // pictures

// hand: { file, x, y, width } on a picture of the size `on`, or null when there is none any more.
// from: how much of the film is over before this clip, so that the hand goes on moving where it was in the clip before.
// gives: the second at which the hero has taken the can. Just before, the hand holds it out and sinks out of the picture with it.
// tone: how much red, green and blue it needs, see lightOff.
// sound: the clip that the sound comes from, when this one has none. louder: by how many dB, see soundOff.
// begin: the picture that it goes on from, when it was only filmed towards that one, see turnAround. It melts into the clip.
export async function finishClip(clip, target, { hand = null, on, from = 0, gives = null, tone = null, sound = null, louder = 0, begin = null }) {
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
  // Where the four corners of the hand's picture go: turned a little around the fist, and moved.
  const corner = (x, y) => [`${x}-(${y - FIST.y})*(${waves(SWAY.turn)})+${waves(SWAY.x)}`, `${y}+(${x - FIST.x})*(${waves(SWAY.turn)})+${waves(SWAY.y)}${lowered}`];
  const corners = [[0, 0], [W, 0], [0, H], [W, H]].flatMap(([x, y], i) => { const [a, b] = corner(x, y); return [`x${i}='${a}'`, `y${i}='${b}'`]; }).join(':');
  const move = `perspective=${corners}:sense=destination:eval=frame`;

  const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase:${EXACT},crop=${W}:${H},setsar=1,unsharp=5:5:0.4:5:5:0`;
  const filters = [`[0:v]fps=${fps},${fit},format=gbrp${toned(tone)}[${begin ? 'later' : 'clip'}]`];
  const inputs = ['-i', clip];
  if (begin) {
    filters.push(`[1:v]${fit},format=rgba,loop=${MELT}:1,settb=1/${fps},setpts=N,fade=out:0:${MELT}:alpha=1[begin]`, '[later][begin]overlay=format=gbrp:eof_action=pass[clip]');
    inputs.push('-i', begin);
  }
  if (hand) {
    inputs.push('-i', hand.file);
    const k = W / on.width;
    const [width, x, y] = [hand.width * k, hand.x * k, hand.y * k - (on.height * k - H) / 2].map(Math.round);
    filters.push(
      `[${inputs.length / 2 - 1}:v]format=gbrap,scale=${width}:-1:flags=bicubic,pad=${W * 3}:${H * 3}:${W + x}:${H + y}:color=black@0,crop=${W}:${H}:${W}:${H},format=yuva444p,loop=-1:1,settb=1/${fps},setpts=N,${move},format=gbrap[hand]`,
      `[clip][hand]overlay=format=gbrp:shortest=1,${NEWER}[v]`,
    );
  } else filters.push(`[clip]${NEWER}[v]`);
  if (sound) inputs.push('-i', sound);
  await run(FFMPEG(), [...quiet, ...inputs, '-filter_complex', filters.join(';'), '-map', '[v]', '-map', `${sound ? inputs.length / 2 - 1 : 0}:a?`, ...await videoCodec('master'), ...COLOUR_TAGS, '-af', `volume=${louder}dB,alimiter=limit=0.89:level=0`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', target], { timeoutMs: 600000 });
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
    '-vf', `scale=${size.w}:${size.h}:flags=area+accurate_rnd+full_chroma_int,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 2 ** 24 })).stdout));
  return [0, 1, 2].map((c) => {
    const off = [];
    for (let i = c; i < there.length; i += 3) off.push(there[i] - here[i]);
    // Between the middle ones, so that whatever moves already doesn't count.
    const near = off.sort((a, b) => a - b).slice(Math.floor(off.length * 0.3), Math.ceil(off.length * 0.7));
    return Math.min(most, Math.max(-most, near.reduce((a, b) => a + b, 0) / near.length));
  });
}

// How many dB louder a clip has to be, so that its quiet moments, in which only the wind is heard, are as loud as in every other part. The
// video model makes some clips much quieter than others, and the wind would change where two parts meet.
const [WIND, LEAST, MOST] = [-34, -12, 18];
export async function soundOff(clip) {
  const [rate, piece] = [8000, 800]; // a tenth of a second
  const { stdout } = await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', clip, '-map', '0:a:0?', '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { encoding: 'buffer', maxBuffer: 2 ** 26 }).catch(() => ({ stdout: Buffer.alloc(0) }));
  const loud = [];
  for (let i = 0; i + piece * 4 <= stdout.length; i += piece * 4) {
    let sum = 0;
    for (let k = i; k < i + piece * 4; k += 4) sum += stdout.readFloatLE(k) ** 2;
    loud.push(10 * Math.log10(sum / piece));
  }
  const quiet = loud.sort((a, b) => a - b)[Math.floor(loud.length / 5)];
  return quiet > -75 ? Math.round(Math.min(MOST, Math.max(LEAST, WIND - quiet)) * 10) / 10 : 0; // without any sound there is nothing to make louder
}
