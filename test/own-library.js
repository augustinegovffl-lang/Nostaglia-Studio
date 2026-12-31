// A small library of somebody's own characters, for the tests: Moss is made of boxes and Pebble is a smaller one of the same kind, Elias and Fern are flat
// drawings, Wren and Robin are flat too and can move their eyes, Betsy is an old cart, and then there are a lamp, a red can and a hill. All of them are drawn here.
// The app runs beside it, with stand-ins for the AI models.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { findEye } from '../public/composite/find-eyes.js';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { cart, robot } from './figure-shapes.js';
import { sandbox } from './helpers.js';

const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
export const noBrowser = !BROWSER && 'there is no browser here that could draw the scenes';
const CLEAR = [0, 0, 0, 0];

// answer: what the stand-in for the writer says. t: the tests of one file, so that everything is closed after them.
export async function ownLibrary(t, answer = {}) {
  const dir = sandbox();
  if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
  Object.assign(process.env, { NOSTALGIA_SCENES: '180x320x24x1', NOSTALGIA_PILOT_MS: '20', NOSTALGIA_PILOT_MINUTE_MS: '10' });
  const tools = fakeTools(dir, JSON.stringify(answer));
  tools.setEyes(Array(8).fill({ living: [{ who: 'robot', looks: 'red shirt', where: 'middle', size: 'large' }], things: ['yes'] }));
  const comfy = await fakeComfy(dir);
  const { createServer } = await import('../server.js');
  const { pretend } = await import('../src/autopilot/guard.js');
  const { one } = await import('../src/autopilot/db.js');
  const { quiet } = await import('../src/autopilot/engine.js');
  pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal' });
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => { server.once('listening', r); });
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); server.closeAllConnections(); comfy.close(); });
  // Keeps a drawing from being finished until what this gives is called: the pictures that arrive wait. So a test can do something while a scene is being drawn, however
  // quick or busy the computer is. what: other addresses that wait, such as a clip that a page opens.
  const [answers] = server.listeners('request');
  let held = null;
  function hold(what = /^\/api\/draw\/[^/]+\/frames/) { let go; held = { what, over: new Promise((r) => { go = r; }) }; return () => { held = null; go(); }; }
  server.removeAllListeners('request');
  server.on('request', async (req, res) => { if (held?.what.test(req.url)) await held.over; answers.call(server, req, res); });

  async function call(method, url, body, type = 'application/json') {
    const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  }
  // The same, when it has to work. Gives what comes back.
  async function ok(...asked) { const { status, body } = await call(...asked); assert.ok(status < 300, `${asked[0]} ${asked[1]}: ${status} ${body.error ?? ''}`); return body; }
  // Waits until a piece of work is over, or asks something. Gives the row of the database.
  const STILL = ['done', 'failed', 'stopped', 'paused', 'asking'];
  const over = async (id) => { for (;;) { const job = one('SELECT * FROM jobs WHERE id = ?', id); if (STILL.includes(job.state)) { await quiet(); return job; } await new Promise((r) => { setTimeout(r, 20); }); } };
  // The same, and whenever it shows somebody's own pictures beside what came out of them, they say yes on the page of the video. Gives the row, and in
  // seen how many of them there were.
  async function agreed(id, seen = []) {
    for (;;) {
      const job = await over(id);
      const { asks = [] } = job.state === 'asking' && job.project ? await ok('GET', `/api/projects/${job.project}`) : {};
      if (!asks.length) return Object.assign(job, { seen });
      for (const ask of asks) { seen.push(ask.id); await ok('POST', `/api/projects/${job.project}/approval/${ask.id}`, { answer: 'yes' }); }
    }
  }

  const pointsOf = (w, h, point) => { const pixels = Buffer.alloc(w * h * 4); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(point(x, y), (y * w + x) * 4); return pixels; };
  function painted(name, w, h, point) {
    const pixels = pointsOf(w, h, point);
    const file = path.join(dir, name);
    assert.equal(spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels }).status, 0);
    return file;
  }
  const shape = (name, figure) => { const file = path.join(dir, name); fs.writeFileSync(file, figure.glb()); return file; };
  // Brings a file, or the pictures of one movement, into the library as somebody does on the page. It is called like its file. Gives its id.
  async function bring(files, type) {
    const { id } = await ok('POST', '/api/library/trays', {});
    for (const file of [files].flat()) await ok('POST', `/api/library/trays/${id}?name=${encodeURIComponent(path.basename(file))}`, fs.readFileSync(file), 'application/octet-stream');
    const { problems, added } = await ok('PUT', `/api/library/trays/${id}`, { type });
    assert.deepEqual(problems, []);
    return added[0].profile;
  }
  // ball: where a ball flies, for somebody who throws one up again and again.
  const doll = (coat, ball) => (x, y) => {
    if (ball && Math.hypot(x - ball[0], y - ball[1]) < 11) return [220, 60, 50, 255];
    const round = (cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
    if (round(88, 85, 5, 6) || round(112, 85, 5, 6)) return [30, 30, 40, 255];
    if (round(100, 85, 35, 41)) return [238, 196, 160, 255];
    if (y > 122 && y < 280 && Math.abs(x - 100) < 31 + (y - 122) * 0.12) return [...coat, 255];
    if (y >= 280 && y < 390 && Math.abs(Math.abs(x - 100) - 17) < 12) return [60, 66, 96, 255];
    return CLEAR;
  };
  // Somebody with a white, an iris and a pupil in each eye, and a line around it. As on the page, one click on each pupil says where the eyes are.
  const looker = (coat) => (x, y) => {
    for (const cx of [162, 238]) {
      const [a, r] = [((x - cx) / 27) ** 2, Math.hypot(x - cx, y - 168)];
      if (a + ((y - 168) / 22) ** 2 < 1) return r < 6 ? [20, 16, 14, 255] : r < 13 ? [60, 104, 150, 255] : [246, 243, 236, 255];
      if (((x - cx) / 30) ** 2 + ((y - 168) / 25) ** 2 < 1) return [40, 28, 24, 255];
    }
    if (((x - 200) / 88) ** 2 + ((y - 172) / 98) ** 2 < 1) return [238, 196, 160, 255];
    if (y > 252 && y < 560 && Math.abs(x - 200) < 62 + (y - 250) * 0.12) return [...coat, 255];
    if (y >= 560 && y < 785 && Math.abs(Math.abs(x - 200) - 34) < 24) return [60, 66, 96, 255];
    return CLEAR;
  };
  async function withEyes(name, coat) {
    const [w, h, point] = [400, 800, looker(coat)];
    const id = await bring(painted(`${name}.png`, w, h, point), 'character');
    const eyes = [162, 238].map((x) => findEye({ data: pointsOf(w, h, point), width: w, height: h }, x / w, 168 / h));
    assert.ok(eyes.every(Boolean), 'both eyes are found');
    const [asset] = (await ok('GET', '/api/library')).find((p) => p.id === id).assets;
    await ok('PUT', `/api/library/${id}/files/${asset.id}`, { eyes });
    return id;
  }
  const makes = {
    moss: () => bring(shape('Moss.glb', robot()), 'character'),
    pebble: () => bring(shape('Pebble.glb', robot({ big: 0.6 })), 'character'),
    elias: () => bring(painted('Elias.png', 200, 400, doll([60, 130, 80])), 'character'),
    juggler: () => bring([0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * 2 * Math.PI; return painted(`Kit_${i + 1}.png`, 200, 400, doll([150, 110, 50], [150 + 24 * Math.cos(a), 60 + 44 * Math.sin(a)])); }), 'character'),
    fern: () => bring(painted('Fern.png', 200, 400, doll([60, 90, 170])), 'character'),
    wren: () => withEyes('Wren', [170, 70, 110]),
    robin: () => withEyes('Robin', [70, 130, 120]),
    betsy: () => bring(shape('Betsy.glb', cart()), 'vehicle'),
    lamp: () => bring(painted('Old lamp.png', 80, 240, (x, y) => (Math.hypot(x - 40, (y - 35) * 1.1) < 28 ? [250, 220, 140, 255] : Math.abs(x - 40) < 5 && y > 60 ? [60, 60, 70, 255] : CLEAR)), 'prop'),
    can: () => bring(painted('Red can.png', 600, 800, (x, y) => ((y > 170 && y < 790 && x > 40 && x < 560) || (y > 20 && y < 190 && x > 130 && x < 470 && !(y > 70 && y < 150 && x > 190 && x < 410)) ? [196, 44, 36, 255] : CLEAR)), 'prop'),
    hill: () => bring(painted('Hill.png', 540, 960, (x, y) => (y < 432 ? [110, 150, 210, 255] : Math.abs(x - 270) < 20 + (y - 432) / 3 ? [180, 140, 100, 255] : [70, 110, 60, 255])), 'place'),
  };
  // Two pictures that show how somebody looks, which the picture model needs. Nothing is in them but a colour.
  const pictures = async (id) => { for (const c of [[200, 80, 60, 255], [190, 90, 70, 255]]) await ok('POST', `/api/library/${id}/pictures`, fs.readFileSync(painted('look.png', 400, 600, () => c)), 'image/png'); };
  return { dir, base, tools, comfy, call, ok, over, agreed, hold, painted, bring, pictures, add: async (...names) => { const ids = {}; for (const name of names) ids[name] = await makes[name](); return ids; } };
}
