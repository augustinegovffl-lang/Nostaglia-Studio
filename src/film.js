// Joins the finished clips into one 1080x1920 video with narration, captions, natural
// sound and optional music. Everything runs in FFmpeg on this computer.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { SOON, atMost, lateBy } from './ends.js';
import { pythonPath } from './local.js';
import { isPhonePhoto, unpacked } from './phone-photos.js';
import { sizeOf } from './pixels.js';
import { savePlain } from './screen-colours.js';
import { writeTune, writeNoise } from './sounds.js';
import { FFMPEG, ffmpegCaps, run } from './video.js';

export const FILM = { width: 1080, height: 1920, fps: 24 };
const CAPTION = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'caption.py');
// Seconds of quiet before and after the narration in each shot.
const PACE = { memory: { lead: 0.25, tail: 0.35 }, story: { lead: 0.04, tail: 0.08 } };
const ZOOM = 0.14;
export const ENDING = 2.6;
// How loud a finished video is, in LUFS: as loud as others where somebody speaks or music plays. Wind as loud as a voice would be noise.
export const LIKE_OTHERS = -14;
export const ONLY_WORLD = -20;
// Nothing in a finished film is louder. Packing the sound adds up to 1.5 dB to a sharp clink, which has to stay below full.
export const HOLD = 0.79;
// How loud the wind and the steps are under a narrator.
const UNDER = -26;
export const FINISH = ['-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart'];
export const quiet = ['-y', '-hide_banner', '-loglevel', 'error'];
// Pictures from a browser are full range and in the older colour system. Video apps expect the other one, so without this
// the greens and blues of the film look come out too dark.
export const COLOUR_TAGS = ['-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
export const COLOURS = ['-vf', 'scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709', ...COLOUR_TAGS];
// Clips that the page has drawn, and pictures and clips of the AI models are in the older system too, some without saying so. In a large video, a deep red would
// turn orange. FFmpeg's quick way from one to the other makes everything about 2.5 of 255 darker, which takes a tenth of its light from a meadow in the evening. So
// it is asked for the exact one. With FFmpeg 9 that takes no longer.
export const NEWER = 'scale=out_color_matrix=bt709:out_range=tv:flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p';
// A film that is handed to the video AI has to be in the older system and has to say so. The library that reads it there (PyAV) goes by what the file says since
// its version 17, and before that it took every film for an older one. The first drawings said that they were newer ones, and weren't: within four pictures the red
// sky of a film became orange.
export const HANDED = { scale: 'out_color_matrix=bt601:out_range=tv', tags: ['-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt470bg'] };

// ffprobe sits next to ffmpeg.
const ffprobe = () => {
  const ffmpeg = FFMPEG();
  return ffmpeg.includes('/') ? path.join(path.dirname(ffmpeg), 'ffprobe') : 'ffprobe';
};

// What a program answers. None of those that are asked this way needs as long as that, so whatever does is ended.
export function output(cmd, args, input, onChild = () => {}, { timeoutMs = 30 * 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = atMost(spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] }), timeoutMs);
    onChild(child);
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err = (err + d).slice(-2000)));
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(child.late ? lateBy(path.basename(cmd), timeoutMs) : err.trim().split('\n').pop() || `exit ${code}`))));
    child.stdin.end(input);
  });
}

export async function probe(file) {
  const info = JSON.parse(await output(ffprobe(), ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,avg_frame_rate', '-of', 'json', file], undefined, undefined, { timeoutMs: 60000 }));
  const film = (info.streams || []).find((s) => s.codec_type === 'video');
  const [pictures, seconds] = (film?.avg_frame_rate ?? '0/0').split('/').map(Number);
  return { seconds: Number(info.format?.duration) || 0, audio: (info.streams || []).some((s) => s.codec_type === 'audio'), video: !!film, width: film?.width, height: film?.height, fps: pictures / seconds || null };
}

// How loud a file is, in LUFS. Null without any sound. from: what else FFmpeg needs to know to read it.
export const loudnessOf = (file, { from = [], cwd } = {}) => new Promise((resolve) => {
  const child = atMost(spawn(FFMPEG(), ['-hide_banner', '-nostats', ...from, '-i', file, '-vn', '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], { cwd, stdio: ['ignore', 'ignore', 'pipe'] }), 10 * 60000);
  let said = '';
  child.stderr.setEncoding('utf8').on('data', (d) => { said = (said + d).slice(-4000); });
  child.on('error', () => resolve(null));
  child.on('close', () => { const i = Number(said.match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:\s+-?[\d.]+ LUFS)/)?.[1] ?? NaN); resolve(i > -69 ? i : null); });
});
// Brings a whole sound to a loudness with one fixed step, so that nothing is pumped up in the quiet moments, and holds back the peaks.
// raise: by how many dB it may become louder. What the video model makes crackles and hisses, so on its own it only ever gets quieter.
const levelled = (loud, { goal, raise = 0, peak }) => `volume=${(loud === null ? 0 : Math.max(-20, Math.min(raise, goal - loud))).toFixed(1)}dB,alimiter=limit=${peak}:level=false`;

// Turn any recording the browser or phone makes into a clean, even voice track.
export const cleanVoice = (source, target) =>
  run(FFMPEG(), [...quiet, '-i', source, '-vn', '-af', 'highpass=f=80,loudnorm=I=-16:TP=-2', '-ar', '48000', '-ac', '1', target]);

export const cleanMusic = (source, target) =>
  run(FFMPEG(), [...quiet, '-i', source, '-vn', '-af', 'loudnorm=I=-19:TP=-2', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', target]);

// Loops music under a voice, well below it. It dips a little more while somebody talks.
const LEVELS = { quiet: 0.7, normal: 1.15, loud: 1.8 };
export const underVoice = ({ voice, music, level, seconds }) =>
  `${voice}asplit[voice][key];${music}aresample=48000,aformat=channel_layouts=stereo,volume=${LEVELS[level]},atrim=duration=${seconds},afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, seconds - 1.5).toFixed(3)}:d=1.5[bed];`
  + '[bed][key]sidechaincompress=threshold=0.03:ratio=3:attack=60:release=450[low];[voice][low]amix=inputs=2:normalize=0:duration=first';

// One picture with several side by side on plain grey, because the picture model copies from two pictures at most.
export async function referenceSheet(files, target) {
  const tile = { width: 512, height: 768 };
  const parts = files.map((_, i) => `color=0xd9d9d9:s=${tile.width}x${tile.height}[b${i}];[${i}:v]format=rgba,scale=${tile.width - 16}:${tile.height - 16}:force_original_aspect_ratio=decrease:flags=lanczos[t${i}];[b${i}][t${i}]overlay=(W-w)/2:(H-h)/2:shortest=1:format=rgb[v${i}]`);
  const row = files.map((_, i) => `[v${i}]`).join('');
  await run(FFMPEG(), [...quiet, ...files.flatMap((f) => ['-i', f]), '-filter_complex', `${parts.join(';')};${row}${files.length > 1 ? `hstack=inputs=${files.length}` : 'null'}[out]`, '-map', '[out]', '-frames:v', '1', target]);
}

// A supplied picture as the picture model gets it: whole, not larger than needed, and on plain grey where it is see-through.
const GREY = '0xd9d9d9';
// The upper part of a picture, down to y, from 0 to 1.
export const topOf = (source, target, y) => run(FFMPEG(), [...quiet, '-i', source, '-vf', `crop=iw:trunc(ih*${y}):0:0`, '-frames:v', '1', target]);
export const plainReference = (source, target, { width, height, sharper = false }) => run(FFMPEG(), [...quiet, '-i', source, '-filter_complex',
  // Never squeezed: what is over at the sides, less than 16 pixels, is cut off. Something enlarged gets its edges back.
  `[0:v]format=rgba,scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height},setsar=1${sharper ? ',unsharp=5:5:0.6:5:5:0' : ''}[p];color=${GREY}:s=${width}x${height}[b];[b][p]overlay=format=rgb:shortest=1,format=rgb24[out]`, '-map', '[out]', '-frames:v', '1', target]);
export const plainCanvas = (target, { width, height }) => run(FFMPEG(), [...quiet, '-f', 'lavfi', '-i', `color=${GREY}:s=${width}x${height}`, '-frames:v', '1', target]);

// Somebody with a can in front of the chest, as wide as the body: how large it is can't be said in words. hero and can are
// { file, left, top, width, height } from cutOut in pixels.js; without a can it is the app's own drawing.
export async function sizeGuide(hero, can, target) {
  const [width, height] = [768, 1152];
  const cut = ({ left, top, width: w, height: h }) => `crop=iw*${w}:ih*${h}:iw*${left}:ih*${top}`;
  const shape = async ({ file, width: w, height: h }) => { const size = await sizeOf(file); return [size.width * w, size.height * h]; };
  const whole = { file: CAN_ALONE, left: 0, top: 0, width: 1, height: 1 };
  const [[w, h], [cw, ch]] = await Promise.all([hero, can ?? whole].map(shape));
  const scale = Math.min((width - 60) / w, (height - 60) / h);
  const [manW, manH] = [w * scale, h * scale].map(Math.round);
  const canW = Math.round(Math.max(manH * 0.23, manW * 0.5));
  const canH = Math.round((canW * ch) / cw);
  await run(FFMPEG(), [...quiet, '-i', hero.file, '-i', (can ?? whole).file, '-filter_complex',
    `[0:v]format=rgba,${cut(hero)},scale=${manW}:${manH}:flags=lanczos[h];[1:v]format=rgba,${cut(can ?? whole)},scale=${canW}:${canH}:flags=lanczos[c];color=${GREY}:s=${width}x${height}[b];`
    + `[b][h]overlay=(W-w)/2:(H-h)/2:format=rgb:shortest=1[m];[m][c]overlay=(W-w)/2:${Math.round((height - manH) / 2 + manH * 0.36)}:format=rgb,format=rgb24[out]`,
    '-map', '[out]', '-frames:v', '1', target]);
}

// The upper part of a scene: its sky, hills and light, and the hero's face. With the whole scene as an example, the picture model
// repeats the pose and the camera position too.
export const skyOf = (picture, target) => run(FFMPEG(), [...quiet, '-i', picture, '-vf', 'crop=iw:trunc(ih*0.45/2)*2:0:0', '-frames:v', '1', target]);

// A full-size fuel can in a fist, laid over a scene. It is a little darker or paler with the light of the scene.
const CAN_LIGHT = { red: 'colorbalance=rm=.06:bm=-.05', golden: 'null', dusk: 'eq=brightness=-0.12:saturation=0.75', misty: 'eq=saturation=0.75' };
const HELD_CAN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'held-can.png');
export const layCanOver = (scene, target, light) => run(FFMPEG(), [...quiet, '-i', scene, '-i', HELD_CAN,
  '-filter_complex', `[1:v]format=rgba,split[c][a];[a]alphaextract[m];[c]format=gbrp,${CAN_LIGHT[light]},format=gbrp[l];[l][m]alphamerge[can];[0:v]scale=672:1248:flags=lanczos,format=rgba[s];[s][can]overlay=format=rgb,format=rgb24[out]`, '-map', '[out]', '-frames:v', '1', target]);

// Somebody's own can in the fist, as large and in the same place as the app's own. can: { file, width, height, grip } from peel in pixels.js.
const HAND = path.join(path.dirname(HELD_CAN), 'hand.png');
export async function holdCan(can, scene, target, light) {
  const width = 410;
  const height = Math.round((can.height / can.width) * width);
  await run(FFMPEG(), [...quiet, '-i', scene, '-i', can.file, '-i', HAND, '-filter_complex',
    `[1:v]format=rgba,scale=${width}:${height}:flags=lanczos[c];[0:v]scale=672:1248:flags=lanczos,format=rgba[s];[s][c]overlay=${Math.round(382 - can.grip * width)}:796:format=rgb[o];`
    + `[2:v]format=rgba,split[h][a];[a]alphaextract[m];[h]format=gbrp,${CAN_LIGHT[light]},format=gbrp[l];[l][m]alphamerge[hand];[o][hand]overlay=format=rgb,format=rgb24[out]`, '-map', '[out]', '-frames:v', '1', target]);
}
// A place seen from closer by, or turned a little. blur is what a camera does to the things behind somebody who stands close.
export async function viewOf(place, target, { width, height, zoom, x, y, blur }) {
  const [w, h] = [width / zoom, height / zoom].map((v) => Math.round(v / 2) * 2);
  await run(FFMPEG(), [...quiet, '-i', place, '-vf', `scale=${width}:${height}:flags=lanczos,crop=${w}:${h}:(iw-${w})*${x}:(ih-${h})*${y},scale=${width}:${height}:flags=lanczos,setsar=1${blur ? `,gblur=sigma=${blur.toFixed(2)}` : ''}`, '-frames:v', '1', target]);
}
// Without a file, it is the can alone.
const CAN_ALONE = path.join(path.dirname(HELD_CAN), 'can.png');
export const layOver = (picture, target, { file = CAN_ALONE, x, y, width }) => run(FFMPEG(), [...quiet, '-i', picture, '-i', file,
  '-filter_complex', `[1:v]format=rgba,scale=${width}:-1:flags=lanczos[top];[0:v]format=rgba[s];[s][top]overlay=${x}:${y}:format=rgb,format=rgb24[out]`, '-map', '[out]', '-frames:v', '1', target]);

// The box around somebody on a plain background, whose colour is that of the upper corners.
export async function boxOf(file) {
  const [w, h] = [168, 312];
  const { stdout } = await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'], { encoding: 'buffer', ...SOON });
  const at = (x, y) => [0, 1, 2].map((c) => stdout[(y * w + x) * 3 + c]);
  const plain = [at(2, 2), at(w - 3, 2)];
  const other = (x, y) => Math.min(...plain.map((p) => at(x, y).reduce((sum, v, c) => sum + Math.abs(v - p[c]), 0))) > 60;
  // A few stray pixels are not somebody.
  const columns = Array.from({ length: w }, (_, x) => Array.from({ length: h }, (__, y) => other(x, y)).filter(Boolean).length > h * 0.04);
  const rows = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (__, x) => other(x, y)).filter(Boolean).length > w * 0.04);
  if (!columns.includes(true) || !rows.includes(true)) return { left: 672 * 0.3, right: 672 * 0.7, top: 1248 * 0.08, bottom: 1248 * 0.95 };
  const scale = 672 / w;
  return { left: columns.indexOf(true) * scale, right: (columns.lastIndexOf(true) + 1) * scale, top: rows.indexOf(true) * scale, bottom: (rows.lastIndexOf(true) + 1) * scale };
}

// The tall part of somebody's own picture. x and y say which part, from 0 to 1, and zoom how close.
export const cropPicture = (source, target, { width, height, x, y, zoom }) => {
  const w = `(min(iw,ih*${width}/${height})/${zoom})`;
  const h = `(min(ih,iw*${height}/${width})/${zoom})`;
  return filtered(source, target, `crop='${w}':'${h}':'(iw-${w})*${x}':'(ih-${h})*${y}':exact=1,scale=${width}:${height}:flags=lanczos,setsar=1`);
};
// Large enough to cut a sharp part out of later.
export const cleanWhole = (source, target) => convertPicture(source, target, "scale='min(2560,iw)':'min(2560,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2");

// The average red, green and blue of a picture, 0 to 255.
export async function meanColour(file) {
  const { stdout } = await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', 'scale=32:32:flags=area,format=rgb24', '-frames:v', '1', '-f', 'rawvideo', '-'], { encoding: 'buffer', ...SOON });
  return [0, 1, 2].map((c) => { let sum = 0; for (let i = c; i < stdout.length; i += 3) sum += stdout[i]; return sum / (stdout.length / 3); });
}

// The last picture of a clip, so the next one can carry on from exactly there. Clips of all sizes are as wide as the finished video,
// so with another shape something is cut off or mirrored at the top and bottom, where nobody sees it, and nothing is squeezed.
// tone: see toned.
export async function lastFrame(clip, target, { width, height, tone = null }) {
  const [from] = JSON.parse(await output(ffprobe(), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', clip])).streams;
  const high = Math.round((from.height * width) / from.width / 2) * 2;
  const edge = (height - high) / 2;
  const fit = Math.abs(edge) <= 1 ? `scale=${width}:${height}:${EXACT},format=gbrp`
    : `scale=${width}:${high}:${EXACT},format=gbrp,${edge < 0 ? `crop=${width}:${height}` : `pad=${width}:${height}:0:${edge},fillborders=top=${edge}:bottom=${edge}:mode=mirror`}`;
  await run(FFMPEG(), [...quiet, '-sseof', '-0.5', '-i', clip, '-vf', `${fit}${toned(tone)}`, '-update', '1', target]);
}
// A picture in the shape of a clip, twice as large, because the video model presses it together first.
export const fitPicture = (file, target, { width, height }) => run(FFMPEG(), [...quiet, '-i', file, '-vf', `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width * 2}:${height * 2},setsar=1`, '-frames:v', '1', target]);
// Exact colours, for pictures that go through many steps.
export const EXACT = 'flags=lanczos+accurate_rnd+full_chroma_int';
// A little more or less red, green and blue, in levels, as part of a filter for RGB pictures. Black stays black.
export const toned = (tone) => (tone?.some((v) => Math.abs(v) > 0.4) ? `,lutrgb=${['r', 'g', 'b'].map((c, i) => `${c}='clip(val+${tone[i].toFixed(2)}*min(val/24,1),0,255)'`).join(':')}` : '');

// A picture changed by an FFmpeg filter, with colours that mean the same to every program.
const filtered = (file, target, filter) => unpacked(file, async (one, like) => await savePlain(one, target, { out: ['-vf', filter], like })
  || run(FFMPEG(), [...quiet, '-i', one, '-vf', filter, '-frames:v', '1', target]));
// Turn any photo into a PNG the tools can read, changed by an FFmpeg filter.
async function convertPicture(source, target, filter) {
  if (process.platform !== 'darwin' || isPhonePhoto(source)) return filtered(source, target, filter);
  // sips reads every photo format the Mac knows, and FFmpeg may not.
  const png = `${source}.png`;
  try {
    await run('sips', ['-s', 'format', 'png', source, '--out', png]);
    await filtered(png, target, filter);
  } finally {
    fs.rmSync(png, { force: true });
  }
}

// Crop any photo to the tall shape the models use.
export const cleanPicture = (source, target, { width, height }) =>
  convertPicture(source, target, `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`);

// Keep all of a picture that is only copied from, but not larger than the models can use.
export const cleanReference = (source, target) =>
  convertPicture(source, target, "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease");

// big: false for a full sentence, true for story words in the middle, 'low' to keep them off a face.
export const drawCaption = (text, out, big) =>
  output(pythonPath(), [CAPTION], JSON.stringify({ text, out, width: FILM.width, height: FILM.height, big }));

// Stories show one or two words at a time. Each gets a share of the time by its length.
export function captionPieces(text, from, to) {
  const words = text.split(/\s+/).filter(Boolean);
  const pieces = [];
  while (words.length) {
    const first = words.shift();
    const pair = words.length && (first + words[0]).length <= 9 && !/[.,!?]$/.test(first);
    pieces.push(pair ? `${first} ${words.shift()}` : first);
  }
  const total = pieces.reduce((n, p) => n + p.length + 2, 0);
  let at = from;
  return pieces.map((piece) => {
    const start = at;
    at += ((piece.length + 2) / total) * (to - from);
    return { text: piece, start, end: at };
  });
}

// Shows a part of the picture as large as the whole film: zoom times larger, with its left upper corner at left and top. All three can
// change from one picture of the film to the next, "on" counts them from 1. What is seen goes along by fractions of a pixel. Cut out by
// whole ones, a slow move jumps by one pixel now and by two then, and the film seems to stutter.
export function seenPart({ zoom, left, top }) {
  const [w, h] = [`W/(${zoom})`, `H/(${zoom})`];
  const corners = [[left, top], [`${left}+${w}`, top], [left, `${top}+${h}`], [`${left}+${w}`, `${top}+${h}`]];
  return `perspective=${corners.flatMap(([x, y], i) => [`x${i}='${x}'`, `y${i}='${y}'`]).join(':')}:interpolation=cubic:sense=source:eval=frame`;
}
// A single picture as a film that never ends.
export const standing = (fps) => `fps=${fps},loop=-1:1,setpts=N`;

// The same colours in every scene, the small movements of somebody's head, and a soft film finish.
const SWAY = { stand: [6, 9, 0.23, 0.31], walk: [14, 20, 0.95, 1.9], run: [26, 38, 1.4, 2.8] }; // sideways and up, in pixels and times a second
function finishing({ tone, sway = 'none', kind = 'stand', finish }, fps) {
  const { width, height } = FILM;
  const done = [];
  if (tone) done.push(`format=gbrp,lutrgb=${['r', 'g', 'b'].map((c, i) => `${c}='clip(val*${tone[i]},0,255)'`).join(':')}`);
  if (sway !== 'none') {
    const [x, y, fx, fy] = SWAY[kind];
    const much = sway === 'strong' ? 2 : 1;
    const zoom = (1 + (Math.max((x * height) / width, y) * much * 3) / width).toFixed(4); // so that the edge is never seen
    const wave = (size, f) => `${(size * much).toFixed(1)}*(0.75*sin(2*PI*${f}*(on-1)/${fps})+0.25*sin(2*PI*${(f * 0.37).toFixed(3)}*(on-1)/${fps}+1))`;
    done.push(seenPart({ zoom, left: `(W-W/${zoom})/2+${wave(x, fx)}`, top: `(H-H/${zoom})/2+${wave(y, fy)}` }));
  }
  if (finish) done.push('format=yuv420p,unsharp=5:5:0.45:5:5:0,noise=c0s=2:c0f=t');
  return done.map((f) => `,${f}`).join('');
}

// Slowly zoom in or out of a picture, a different way each time.
function moveStill(i, frames, fps) {
  const { width, height } = FILM;
  const p = `(on-1)/${Math.max(1, frames - 1)}`;
  const zoom = i % 2 ? `${1 + ZOOM}-${ZOOM}*${p}` : `1+${ZOOM}*${p}`;
  const side = ['0.5', '0.25', '0.75'][i % 3];
  return `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height},format=yuv420p,${standing(fps)},`
    + seenPart({ zoom, left: `(W-W/(${zoom}))*${side}`, top: `(H-H/(${zoom}))*0.4` });
}

// quick: only to look at while the work goes on. master: goes into another video later, so nothing may get lost.
const CODECS = { final: ['medium', '18', '14M'], quick: ['veryfast', '20', '12M'], master: ['veryfast', '14', '30M'] };
export async function videoCodec(use = 'final') {
  const [slow, crf, rate] = CODECS[use];
  const preset = process.env.NOSTALGIA_PRESET || slow; // the tests don't need small files
  if ((await ffmpegCaps()).libx264) return ['-c:v', 'libx264', '-preset', preset, '-crf', crf];
  if (process.platform === 'darwin') return ['-c:v', 'h264_videotoolbox', '-b:v', rate];
  return ['-c:v', 'mpeg4', '-q:v', '2'];
}

// finish of a shot: { tone, sway, kind, finish }, see finishing. narrator.captions: words appear when they are said.
// narrator: { voices: [{ file, seconds } or null for each shot], place, whispers } for one voice over all shots, see placeLines in narration.js.
// whispers: it stays as quiet as it was said. Any other voice becomes as loud as in other videos.
// shots: [{ clip, still, seconds, voice, narration }]; for a still, clip is a picture. frames: how many a clip has, when its sound is a
// little longer than its pictures. Returns warnings for parts that had to be left out, and spoken: when a narrator says something, as [from, to] in seconds.
// over of a shot: what lies over it for a moment and comes or goes softly: [{ file, from, lasts, comes }], another clip of the very same moments, from a second
// of both on. comes: the shot goes over into it, and otherwise it comes out of it. Or { last, lasts }: the last picture of the clip before it. See src/animate/soft.js.
// fades: whether it comes out of black and goes back into it. quick: only to look at for now.
// fps: how many pictures a second it gets. A shot that has fewer says so in its own fps.
// soundtrack: a sound for the whole film, as long as the film. Then none of the clips' own sound is heard.
export async function joinFilm({ shots, narrator = null, story = false, effects = false, captions, music, tune: builtIn = 'none', musicLevel = 'quiet', fades: soft = true, quick = false, fps = FILM.fps, soundtrack = null, workDir, target, plain, onStep = () => {} }) {
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  const warnings = new Set();
  const { width, height } = FILM;
  const codec = await videoCodec(quick ? 'quick' : 'final');
  const pace = story ? PACE.story : PACE.memory;
  const whoosh = story && effects;
  const noises = {};
  const noise = (name) => {
    if (!noises[name]) writeNoise(noises[name] = path.join(workDir, `${name}.wav`), name);
    return noises[name];
  };
  let tune = music;
  if (!tune && story && builtIn !== 'none') {
    tune = path.join(workDir, 'tune.wav');
    writeTune(tune);
  }
  const parts = [];
  let total = 0;
  let spokenAt = [];
  // A clip that carries on from the one before starts with that one's last picture, which was just seen.
  const seen = (shot) => (shot.after ? 1 / (shot.fps ?? fps) : 0);
  const starts = []; // the second at which each shot begins
  if (narrator) {
    const lengths = [];
    for (const shot of shots) lengths.push(Math.ceil((shot.still ? shot.seconds : (shot.frames ? shot.frames / fps : (await probe(shot.clip)).seconds) - seen(shot)) * fps - 0.01) / fps);
    const { at, last } = narrator.place(narrator.voices.map((v) => v?.seconds || 0), lengths);
    spokenAt = narrator.voices.map((v, i) => v && { file: v.file, at: at[i], seconds: v.seconds || 0 }).filter(Boolean);
    shots.at(-1).least = last;
    // With words on screen, they appear when they are said.
    let from = 0;
    shots.forEach((shot, i) => { if (narrator.captions && at[i] !== null) shot.wordsFrom = Math.max(0, at[i] - from); from += lengths[i]; });
  }
  try {
    for (const [i, shot] of shots.entries()) {
      onStep(i);
      const clip = shot.still ? { seconds: 0, audio: false } : await probe(shot.clip);
      if (shot.frames) clip.seconds = shot.frames / fps;
      if (soundtrack) clip.audio = false;
      const skip = seen(shot);
      clip.seconds = Math.max(0, clip.seconds - skip);
      const speech = shot.voice;
      const spoken = speech ? pace.lead + (await probe(speech)).seconds + pace.tail : 0;
      // Memories hold the last frame when the words are longer than the clip. Stories follow the voice,
      // so there are no pauses between the sentences.
      // The last picture stays a moment, so the ending lands.
      const length = story && speech ? Math.max(spoken, shot.least || 0, i === shots.length - 1 ? ENDING : 0) : Math.max(shot.still ? shot.seconds : clip.seconds, spoken, shot.least || 0);
      const frames = Math.ceil(length * fps - 0.01); // 5.041667 seconds are 121 frames, and one more would stand still
      const seconds = frames / fps;
      starts.push(Math.round(total * 100) / 100);
      total += seconds;

      let words = [];
      if (captions && shot.narration) {
        words = story
          ? (speech && shot.parts?.length ? shot.parts : [{ text: shot.narration, start: 0, end: speech ? spoken - pace.tail - pace.lead : seconds }])
            .flatMap((p) => captionPieces(p.text, p.start + (speech ? pace.lead : 0), p.end + (speech ? pace.lead : 0)))
          : [{ text: shot.narration, start: Math.min(shot.wordsFrom ?? 0, seconds - 0.5), end: seconds }];
        words.at(-1).end = seconds;
        try {
          for (const [n, w] of words.entries()) {
            w.file = path.join(workDir, `caption-${i}-${n}.png`);
            await drawCaption(w.text, w.file, story);
          }
        } catch {
          words = [];
          warnings.add('Captions could not be drawn, so some shots have none.');
        }
      }

      const inputs = ['-i', shot.clip];
      const add = (...args) => { inputs.push(...args); return inputs.filter((a) => a === '-i').length - 1; };
      const fades = story || !soft ? [] : [i === 0 && 'fade=t=in:d=0.4', i === shots.length - 1 && `fade=t=out:st=${(seconds - 0.6).toFixed(3)}:d=0.6`].filter(Boolean);
      let picture = shot.still
        ? `[0:v]${moveStill(i, frames, fps)},setsar=1`
        : `[0:v]fps=${fps}${skip ? `,trim=start_frame=${Math.round(skip * fps)},setpts=PTS-STARTPTS` : ''},scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height},setsar=1,tpad=stop=-1:stop_mode=clone`;
      // What lies over it for a moment, so that it comes out of that or goes over into it softly. The page draws in the older system of colours, and what was laid over
      // a film is in the newer one, so both are brought into that one first. Before, a red sky turned purple where the two met.
      const same = `${NEWER},setparams=colorspace=bt709`;
      if (shot.over?.length) picture += `,${same}`;
      for (const [n, o] of (shot.over ?? []).entries()) {
        const many = Math.max(1, Math.round(o.lasts * fps));
        const rate = o.last ? 0 : (await probe(o.file)).fps;
        const from = o.last ? 0 : Math.round((o.from ?? 0) * rate) / rate; // half a picture before the first one that is wanted, or the one after it would come
        const input = o.last ? add('-sseof', '-0.5', '-i', o.last) : add(...(from ? ['-ss', (from - 0.5 / rate).toFixed(6)] : []), '-t', o.lasts.toFixed(3), '-i', o.file);
        const begins = o.last ? `reverse,trim=end_frame=1,loop=loop=${many}:size=1,setpts=(N+1)/(${fps}*TB)` : `setpts=PTS-STARTPTS,fps=${fps}`;
        const softly = o.comes ? `fade=t=in:st=0:d=${(Math.max(1, many - 3) / fps).toFixed(4)}:alpha=1` : `fade=t=out:st=0:d=${(many / fps).toFixed(4)}:alpha=1`;
        picture += `[p${n}];[${input}:v]${begins},scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height},setsar=1,${same},format=yuva420p,${softly},setpts=${o.last ? `PTS-1/(${fps}*TB)` : `round(PTS+${from.toFixed(6)}/TB)`}[o${n}];`
          + `[p${n}][o${n}]overlay=0:0:eof_action=${o.comes ? 'repeat' : 'pass'}`;
      }
      if (shot.finish) picture += finishing({ ...shot.finish, sway: shot.still ? 'none' : shot.finish.sway }, fps);
      // The magic word hits the picture too: it jumps closer and shakes until the word is over.
      const hits = (shot.parts || []).filter((p) => p.magic).map((p) => `between(t,${(p.start + pace.lead).toFixed(3)},${(p.end + pace.lead + 0.1).toFixed(3)})`);
      if (hits.length) {
        picture += `,split[calm][copy];[copy]scale=${Math.round(width * 0.59) * 2}:-2,crop=${width}:${height}:x='(iw-ow)/2+45*sin(t*70)':y='(ih-oh)/2+40*cos(t*81)'[shaken];`
          + `[calm][shaken]overlay=0:0:enable='${hits.join('+')}'`;
      }
      words.forEach((w, n) => {
        picture += `[b${n}];[b${n}][${add('-i', w.file)}:v]overlay=0:0:enable='gte(t,${w.start.toFixed(3)})*lt(t,${w.end.toFixed(3)})'`;
      });
      const filters = [`${picture},trim=duration=${seconds},${[...fades, NEWER].join(',')}[v]`];
      const natural = clip.audio && !shot.mute ? '0:a' : `${add('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo')}:a`;
      const flowsOn = !!shots[i + 1]?.after;
      const fadeOut = clip.audio && !flowsOn ? `,afade=t=out:st=${Math.max(0, Math.min(clip.seconds, seconds) - 0.08).toFixed(3)}:d=0.08` : '';
      filters.push(`[${natural}]aresample=48000,aformat=channel_layouts=stereo,volume=${speech ? 0.3 : 0.9}${skip ? `,atrim=start=${skip.toFixed(4)},asetpts=PTS-STARTPTS` : ''},afade=t=in:d=${shot.after ? '0.6:curve=qsin' : 0.05}${fadeOut},apad,atrim=duration=${seconds}[n]`);
      const mix = ['[n]'];
      // The sound of the clip before fades out under this one, played backwards from the join, so the wind has no gap either.
      const old = shot.after && !soundtrack && await probe(shot.after);
      if (old?.audio) {
        filters.push(`[${add('-sseof', '-0.7', '-i', shot.after)}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${speech ? 0.3 : 0.9},areverse,afade=t=out:d=0.6:curve=qsin,apad,atrim=duration=${seconds}[before]`);
        mix.push('[before]');
      }
      if (speech) {
        filters.push(`[${add('-i', speech)}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${pace.lead * 1000}:all=1,apad,atrim=duration=${seconds}[s]`);
        mix.push('[s]');
      }
      const sounds = !effects ? [] : shot.sounds?.length ? shot.sounds : whoosh && i > 0 && i % 2 === 0 ? [{ name: 'whoosh', at: 0, volume: 0.35 }] : [];
      sounds.filter((s) => s.at < seconds).forEach((s, n) => {
        filters.push(`[${add('-i', noise(s.name))}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${s.volume},adelay=${Math.round(s.at * 1000)}:all=1,apad,atrim=duration=${seconds}[w${n}]`);
        mix.push(`[w${n}]`);
      });
      filters.push(`${mix.join('')}amix=inputs=${mix.length}:normalize=0:duration=first[a]`);
      const part = `part-${i}.mov`;
      await run(FFMPEG(), [...quiet, ...inputs, '-filter_complex', filters.join(';'), '-map', '[v]', '-map', '[a]',
        ...codec, ...COLOUR_TAGS, '-r', String(fps), '-c:a', 'pcm_s16le', part], { cwd: workDir, timeoutMs: 600000 });
      parts.push(part);
    }

    onStep(shots.length);
    const now = (files) => fs.writeFileSync(path.join(workDir, 'parts.txt'), files.map((p) => `file '${p}'`).join('\n'));
    now(parts);
    if (soundtrack) {
      const fades = soft ? `afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, total - 0.8).toFixed(3)}:d=0.8,` : '';
      await run(FFMPEG(), [...quiet, '-f', 'concat', '-i', 'parts.txt', '-i', soundtrack, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', `aresample=48000,aformat=channel_layouts=stereo,${fades}apad,atrim=duration=${total}`, '-c:a', 'pcm_s16le', 'heard.mov'], { cwd: workDir, timeoutMs: 600000 });
      now(['heard.mov']);
    }
    // A narrator who almost whispers must not be pumped up, and neither must the silence after him. A soundtrack is as loud as it should be.
    const loud = await loudnessOf('parts.txt', { from: ['-f', 'concat'], cwd: workDir });
    const spoken = shots.some((s) => s.voice);
    const even = spokenAt.length || soundtrack ? 'anull' : levelled(loud, { goal: spoken ? -15 : ONLY_WORLD, raise: spoken ? 12 : 0, peak: 0.84 });
    if (spokenAt.length) {
      const voices = spokenAt.flatMap((v) => ['-i', v.file]);
      const lines = (first) => `${spokenAt.map((v, i) => `[${first + i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(v.at * 1000)}:all=1[v${i}]`).join(';')};${spokenAt.map((_, i) => `[v${i}]`).join('')}amix=inputs=${spokenAt.length}:normalize=0:duration=longest`;
      // Somebody who talks is as loud as in other videos, with one step for all lines. A narrator who almost whispers stays as quiet as he is.
      let raise = 3;
      if (!narrator.whispers) {
        await run(FFMPEG(), [...quiet, ...voices, '-filter_complex', `${lines(0)}[a]`, '-map', '[a]', '-c:a', 'pcm_f32le', 'said.wav'], { cwd: workDir, timeoutMs: 600000 });
        const said = await loudnessOf(path.join(workDir, 'said.wav'));
        if (said !== null) raise = Math.max(-20, Math.min(24, LIKE_OTHERS - said));
      }
      // The wind and the footsteps stay clearly there, and only step back a little while somebody speaks. A louder voice doesn't push them further down.
      const dips = Math.max(0.001, Math.min(1, 0.02 * 10 ** ((raise - 3) / 20)));
      await run(FFMPEG(), [...quiet, '-f', 'concat', '-i', 'parts.txt', ...voices, '-filter_complex',
        `${lines(1)},volume=${raise.toFixed(2)}dB,apad,atrim=duration=${total},asplit[voice][key];`
        + `[0:a]${levelled(loud, { goal: UNDER, raise: soundtrack ? 6 : 0, peak: 0.5 })}[world];[world][key]sidechaincompress=threshold=${dips.toFixed(4)}:ratio=2:attack=80:release=700[low];`
        + `[voice][low]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=${narrator.whispers ? 0.85 : `${HOLD}:attack=3:release=60`}:level=false[a]`,
        '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'pcm_s16le', 'spoken.mov'], { cwd: workDir, timeoutMs: 600000 });
      now(['spoken.mov']);
    }
    const args = [...quiet, '-f', 'concat', '-i', 'parts.txt'];
    if (tune) {
      args.push('-stream_loop', '-1', '-i', tune, '-filter_complex',
        `[0:a]${even}[even];${underVoice({ voice: '[even]', music: '[1:a]', level: musicLevel, seconds: total })},alimiter=limit=0.85:level=false[a]`,
        '-map', '0:v', '-map', '[a]');
    } else {
      args.push('-map', '0:v', '-map', '0:a', '-af', even);
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await run(FFMPEG(), [...args, ...FINISH, target], { cwd: workDir, timeoutMs: 600000 });
    // The same video without the music, for adding a song in TikTok or YouTube while posting.
    if (tune && plain) await run(FFMPEG(), [...quiet, '-f', 'concat', '-i', 'parts.txt', '-map', '0:v', '-map', '0:a', '-af', even, ...FINISH, plain], { cwd: workDir, timeoutMs: 600000 });
    return { warnings: [...warnings], plain: !!(tune && plain), starts, seconds: Math.round(total * 10) / 10, spoken: spokenAt.map((v) => [v.at, v.at + v.seconds]) };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
