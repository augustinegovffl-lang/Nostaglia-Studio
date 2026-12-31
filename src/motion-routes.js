// What the window "Animate something" and the scene editor ask for: movements, what the models can do, and the movement test.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { abilities } from './abilities.js';
import { ADDONS, bringAddon, hasAddon, megabytes } from './encounter/addons.js';
import { waysHere } from './guide.js';
import { addMotion, changeMotion, listMotions, needMotion, removeMotion, showMotion } from './motions.js';
import { approveMotionTest, describeMotionTest, keepMotionTest, makeMotionTest, prepareMotionTest, rateMotionTest, VERSIONS, whyNoMotionTest } from './motion-test.js';
import { check, engineThatFollows, followPatience, generate, takeTurn } from './runs.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const MOST = 400 * 1024 * 1024;
let reading = null; // { step, failed }: a video that is being read, or an add-on that is being fetched
let testing = null; // the turn of the test, as long as it waits or runs

// Is there something for which these pieces are missing? On the page as a choice, never fetched by itself.
const ways = () => [
  { id: 'manual', name: 'Move my own pictures', says: 'Your cut-out characters and vehicles are moved exactly as you set it. No video AI, so nothing drifts, and nothing is made up.', ready: fs.existsSync(new URL('./composite/film.js', import.meta.url)), why: 'It is still being built and comes with one of the next updates.' },
  { id: 'ai', name: 'Let the AI animate it', says: 'You add reference pictures and describe the movement. The video AI makes it, and can surprise you.', ready: true },
  { id: 'hybrid', name: 'Both together', says: 'The app draws the movement of the camera and your hand on your picture, and the video AI is shown that film and makes it look real. A finished scene of your own files can be filmed as well: press "Let the video AI film it" below that scene.', ready: hasAddon('real') || hasAddon('depth'), why: `To follow a movement, the video AI needs one free file, once: ${megabytes('real')} MB or ${megabytes('depth')} MB. A scene of your own files needs none. Nothing is fetched before you press a button that says so.` },
];
export async function describeMove() {
  return { ways: ways(), abilities: await abilities(), motions: listMotions(), reading, test: { ...describeMotionTest(), waits: !!testing && !describeMotionTest().running, why: whyNoMotionTest() }, addons: Object.keys(ADDONS).filter((id) => id !== 'strong').map((id) => ({ id, does: ADDONS[id].does, have: hasAddon(id), megabytes: megabytes(id) })) };
}

async function upload(req, name) {
  if (reading && !reading.failed) throw fail('Another video is being read right now.', 409);
  if (!String(req.headers['content-type']).startsWith('video/')) throw fail('Choose a video.', 415);
  if (Number(req.headers['content-length']) > MOST) throw fail('That video is too large.', 413);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-motion-'));
  const raw = path.join(dir, 'video');
  let size = 0;
  reading = { step: 'Reading the video' };
  try {
    await pipeline(req, async function* limit(source) { for await (const c of source) { size += c.length; if (size > MOST) throw fail('That video is too large.', 413); yield c; } }, fs.createWriteStream(raw));
    // It answers when it is done, which can take two minutes. The page asks meanwhile how far it is.
    reading = { step: 'Working out how the camera moved. This can take two minutes' };
    const made = await addMotion(raw, name);
    reading = null;
    return showMotion(made);
  } catch (err) {
    reading = null;
    throw err;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const tools = (run) => ({
  check: check(run), step: (words) => { run.step = words; }, follows: () => engineThatFollows(run), patience: followPatience,
  generate: (build, target, more) => generate(run, build, target, more),
});
// real: whether the real gas can of the app is brought in the short test. draw: the app draws that test right away, because its first picture is the opening picture that
// somebody has said yes to already.
function prepare({ uses, opening, real, draw }) {
  if (testing) throw fail('The test is running already.', 409);
  let me;
  testing = takeTurn({ title: opening ? 'The short test of your film' : 'The first picture of the movement test' }, async (run) => {
    me = run;
    await prepareMotionTest({ uses, opening, real }, { check: check(run), step: (words) => { run.step = words; } });
    if (opening && draw) await makeMotionTest(tools(run), { only: 'd' });
  }).catch((err) => { if (!err.stopped) console.error(err); }).finally(() => { testing = null; });
  stop = () => { if (me) me.stopping = true; };
}
function begin(options) {
  const { approved } = describeMotionTest();
  if (!approved) throw fail('Say yes to the first picture before anything is filmed.', 409);
  const why = options.only === 'd' ? null : whyNoMotionTest(); // what the app draws alone needs nothing of that
  if (why) throw fail(why, 409);
  if (testing) throw fail('The test is running already.', 409);
  let me;
  testing = takeTurn({ title: 'The movement test' }, (run) => {
    me = run;
    run.kill = null;
    return makeMotionTest(tools(run), options);
  }).catch((err) => { if (!err.stopped) console.error(err); }).finally(() => { testing = null; });
  stop = () => { if (me) { me.stopping = true; me.kill?.(); } };
}
let stop = () => {};

// parts: what stands after /api/move. Gives undefined where there is nothing.
export async function motionRoute(m, [a, b], query, read, req) {
  if (!a && m === 'GET') return describeMove();
  if (a === 'motions' && !b && m === 'GET') return listMotions().map((x) => ({ ...x, ways: waysHere(x.id) }));
  if (a === 'motions' && !b && m === 'POST') return upload(req, query.get('name'));
  if (a === 'motions' && b && m === 'GET') { needMotion(b); return { ...showMotion(needMotion(b)), ways: waysHere(b) }; }
  if (a === 'motions' && b && m === 'PUT') return showMotion(changeMotion(b, await read()));
  if (a === 'motions' && b && m === 'DELETE') { await read(); removeMotion(b); return listMotions(); }
  if (a === 'addon' && m === 'POST') {
    const { id } = await read();
    if (!Object.hasOwn(ADDONS, id)) throw fail('There is no such file.');
    if (reading && !reading.failed) throw fail('Something is being fetched or read already.', 409);
    reading = { step: `Fetching ${megabytes(id)} MB` };
    bringAddon(id, { onProgress: (p) => { reading = { step: `Fetching ${megabytes(id)} MB: ${Math.round(p * 100)} of 100` }; } }).then(() => { reading = null; }, (err) => { reading = { step: '', failed: err.message }; });
    return describeMove();
  }
  if (a === 'test' && m === 'POST') {
    const { what, id, stars, about, bring, uses, opening, real, draw } = await read();
    if (what === 'stop') stop();
    else if (what === 'rate') rateMotionTest(id, { what: about, stars });
    else if (what === 'keep') await keepMotionTest(id);
    else if (what === 'prepare') prepare({ uses: uses && typeof uses === 'object' ? Object.fromEntries(Object.entries(uses).filter(([, v]) => typeof v === 'string' && v).map(([k, profile]) => [k, { profile }])) : null, opening: opening === true, real: real === true, draw: draw === true });
    else if (what === 'approve') approveMotionTest();
    else if (what === 'start') begin({ only: Object.hasOwn(VERSIONS, id ?? '') ? id : null, bring: (Array.isArray(bring) ? bring : []).filter((x) => Object.values(VERSIONS).some((v) => v.addon === x)) });
    else throw fail('unknown change');
    return describeMove();
  }
  return undefined;
}
