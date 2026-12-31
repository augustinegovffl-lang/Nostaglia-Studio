// The sharp copy of a drawing that is seen from close by: its edges get narrow, along a smooth line, nothing gets into it that isn't in the file, and from further
// away the file itself is seen as before. All shapes are painted here: a disc, a bar and a thin line.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { noPage, openPage } from './in-page.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
const { createServer } = await import('../server.js');
const { stillAt } = await import('../src/composite/film.js');
const { getProject } = await import('../src/storage.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { drawnIn, enlarged } = await import('../public/composite/crisp.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const skip = BROWSER ? false : 'needs a browser without a window';

// Shapes as a drawing program saves them: every point is the mean of what lies in it. at: the colour of a spot.
const paint = (width, height, at) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const sum = [0, 0, 0, 0];
    for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) { const [r, g, b, a] = at(x + (i + 0.5) / 4, y + (j + 0.5) / 4) ?? [0, 0, 0, 0]; sum[0] += r * a; sum[1] += g * a; sum[2] += b * a; sum[3] += a; }
    if (sum[3]) data.set([sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3], sum[3] / 16], (y * width + x) * 4);
  }
  return { data, width, height };
};
const [RED, DARK, PALE] = [[200, 40, 40, 255], [24, 20, 30, 255], [240, 200, 120, 255]];
const S = 96;
// A red disc with a dark outline on nothing, with a slanted pale bar and a line that is one and a half points wide.
const SHAPE = paint(S, S, (x, y) => {
  const r = Math.hypot(x - 48, y - 48);
  if (r > 44) return null;
  if (r > 39) return DARK;
  const across = (x - 48) * Math.cos(0.4) + (y - 48) * Math.sin(0.4);
  return Math.abs(across + 16) < 5 ? PALE : Math.abs(across - 14) < 0.75 ? DARK : RED;
});
const at = ({ data, width }, x, y) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];
const read = (file) => spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout;
// How many points of a line lie on the way from one colour to the other, where it goes over once: more than a tenth and less than nine tenths of it.
const wayOver = (line) => { const [a, b] = [line[0], line.at(-1)]; return line.filter((v) => (v - a) / (b - a) > 0.1 && (v - a) / (b - a) < 0.9).length; };

test('it is told apart from a photograph', () => {
  assert.equal(drawnIn(SHAPE), 1);
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const noisy = paint(S, S, () => [120 + 60 * next(), 110 + 60 * next(), 90 + 60 * next(), 255]);
  assert.equal(drawnIn(noisy), 0);
  // A drawing that was saved with losses is one too.
  const saved = { ...SHAPE, data: SHAPE.data.map((v, i) => (i % 4 === 3 ? v : v + 4 * next() - 2)) };
  assert.equal(drawnIn(saved), 1);
  assert.equal(drawnIn({ data: new Uint8ClampedArray(16), width: 2, height: 2 }), 0);
});

test('its edges get narrow where they were, its lines stay as wide as they are, and every plain area keeps its colour', () => {
  const [k, sharp, usual] = [4, enlarged(SHAPE, 4), enlarged(SHAPE, 4, 0)];
  assert.deepEqual([sharp.width, sharp.height, sharp.data.length], [S * k, S * k, S * S * k * k * 4]);
  // Straight across the outer edge of the outline, and from it into the red.
  const row = (p, from, to, q) => Array.from({ length: to - from }, (_, i) => at(p, from + i, 48 * k)[q]);
  const [out, into] = [[(48 + 40.5) * k, (48 + 47) * k, 3], [(48 + 36) * k, (48 + 41.5) * k, 0]];
  assert.ok(wayOver(row(sharp, ...out)) <= 3 && wayOver(row(usual, ...out)) >= 4, `${wayOver(row(sharp, ...out))} and ${wayOver(row(usual, ...out))} points at its outer edge`);
  assert.ok(wayOver(row(sharp, ...into)) <= 3 && wayOver(row(usual, ...into)) >= 4, `${wayOver(row(sharp, ...into))} and ${wayOver(row(usual, ...into))} points at the inner one`);
  // Nothing has moved: as much of it is covered as before, and the thin line is as dark over its width as it was.
  const all = (p, q) => p.data.reduce((n, v, i) => (i % 4 === q ? n + v : n), 0) / 255 / k / k;
  assert.ok(Math.abs(all(sharp, 3) - Math.PI * 44 * 44) < 20, `${all(sharp, 3)} points of ${Math.PI * 44 * 44}`);
  const dark = (p) => { let n = 0; for (let x = 58 * k; x < 68 * k; x += 1) n += (200 - at(p, x, 48 * k)[0]) / 176 / k; return n; };
  assert.ok(Math.abs(dark(sharp) - 1.5 / Math.cos(0.4)) < 0.25 && Math.abs(dark(sharp) - dark(usual)) < 0.2, `the line is ${dark(sharp)} points wide, and was ${dark(usual)}`);
  // Along the round outline there are no steps: every point of the edge is as far from the middle.
  const rims = [];
  for (let a = 0; a < 360; a += 3) for (let r = 47; r > 41; r -= 0.05) if (at(sharp, Math.floor((48 + r * Math.cos((a * Math.PI) / 180)) * k), Math.floor((48 + r * Math.sin((a * Math.PI) / 180)) * k))[3] > 127) { rims.push(r); break; }
  assert.ok(Math.max(...rims) - Math.min(...rims) < 0.45, `its rim is ${Math.min(...rims)} to ${Math.max(...rims)} points away from the middle`);
  // Every colour in it is one of those of the file, or lies between two of them that are beside each other there. In the middle of an area it is exactly that.
  for (const [x, y, colour] of [[48, 48, RED], [40, 60, RED], [33, 48, PALE]]) assert.deepEqual(at(sharp, x * k, y * k), colour);
  let beyond = 0;
  for (let y = 0; y < S * k; y += 1) for (let x = 0; x < S * k; x += 1) {
    const now = at(sharp, x, y);
    if (now[3] < 250) continue;
    const [cx, cy] = [Math.floor(x / k), Math.floor(y / k)];
    for (let q = 0; q < 3; q += 1) {
      let [low, high] = [255, 0];
      for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) { const p = at(SHAPE, Math.min(S - 1, Math.max(0, cx + i)), Math.min(S - 1, Math.max(0, cy + j))); if (p[3] > 100) { low = Math.min(low, p[q]); high = Math.max(high, p[q]); } }
      if (now[q] < low - 3 || now[q] > high + 3) beyond += 1;
    }
  }
  assert.equal(beyond, 0, 'a colour that isn\'t in the file');
  // What nobody sees doesn't get into its edge.
  const rim = []; for (let i = 0; i < sharp.data.length; i += 4) if (sharp.data[i + 3] > 40 && sharp.data[i + 3] < 200) rim.push(sharp.data[i]);
  assert.ok(rim.length > 100 && rim.every((v) => Math.abs(v - DARK[0]) < 12), 'the edge of the outline has the colour of the outline');
});

test('a soft change of colour stays one, and half as sure means less of it', () => {
  const soft = paint(S, S, (x) => [40 + 1.6 * x, 90, 200 - x, 255]);
  const [sharp, usual] = [enlarged(soft, 2), enlarged(soft, 2, 0)];
  assert.ok(sharp.data.every((v, i) => Math.abs(v - usual.data[i]) <= 1));
  const [none, half, all] = [0, 0.5, 1].map((much) => enlarged(SHAPE, 2, much).data);
  let [beyond, moved] = [0, 0];
  for (let i = 0; i < all.length; i += 4) if (none[i + 3] === 255 && all[i + 3] === 255) for (let q = i; q < i + 3; q += 1) {
    if (half[q] < Math.min(none[q], all[q]) - 2 || half[q] > Math.max(none[q], all[q]) + 2) beyond += 1;
    if (Math.abs(all[q] - none[q]) > 20 && Math.abs(half[q] - none[q]) > 6 && Math.abs(half[q] - all[q]) > 6) moved += 1;
  }
  assert.ok(beyond === 0 && moved > 500, `${beyond} beyond, ${moved} in between`);
});

const [w, h] = [540, 960];
// The app with the disc in its library, and a scene with it.
async function withDisc(more) {
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  test.after(() => { server.close(); server.closeAllConnections(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body, type = 'application/json') => (await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) })).json();
  const file = path.join(dir, 'disc.png');
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${S}x${S}`, '-i', '-', '-frames:v', '1', file], { input: Buffer.from(SHAPE.data.buffer) }).status, 0);
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=disc.png`, fs.readFileSync(file), 'application/octet-stream');
  const { profile, asset } = (await call('PUT', `/api/library/trays/${id}`, { type: 'prop' })).added.at(-1);
  const made = await call('POST', '/api/composites', { title: 'A disc', uses: [{ profile, asset }], ...more });
  return { base, project: getProject(made.id) };
}

test('in the drawing of a scene it is seen only from close by, and from further away the picture is the same point by point', { skip }, async () => {
  const { project } = await withDisc({ seconds: 2 });
  const [scene] = project.scenes;
  const seen = async (name, keys, t) => {
    const things = [{ ...scene.composite.things[0], tall: 1, turn: undefined, sway: undefined, keys, shadow: false, look: { asIs: true } }];
    scene.composite = cleanScene({ ...scene.composite, seconds: 2, background: { colour: '#c9ced6' }, view: { horizon: 0.5, eye: 0.5, fov: 60 }, things });
    const out = path.join(dir, `${name}.png`);
    await stillAt(project, t, out, { width: w, height: h, sceneId: scene.id });
    return read(out);
  };
  const [far, close] = [{ side: 0, far: 14 }, { side: 0, far: 2 }];
  // The same first moment, once where it comes close later on, and once where it never does.
  const [first, alone] = [await seen('first', [{ t: 0, ...far }, { t: 0.5, ...far }, { t: 1.8, ...close }], 0), await seen('alone', [{ t: 0, ...far }], 0)];
  assert.ok(first.equals(alone), 'nothing changes from far away');
  assert.ok(new Set(Array.from({ length: h }, (_, y) => first[(y * w + w / 2) * 4])).size > 2, 'it can be seen there');
  // From close by one of its points is 4.3 points of the picture wide. The outline is dark on a pale background there.
  const near = await seen('near', [{ t: 0, ...close }], 0);
  const line = Array.from({ length: w / 2 }, (_, x) => near[((h / 2) * w + w / 2 + x) * 4 + 2]);
  const rim = line.findLastIndex((v) => v < 60);
  assert.ok(rim > 150, `${rim}`);
  const over = line.slice(rim - 4, rim + 12);
  assert.ok(wayOver(over) <= 3, `${wayOver(over)} points at its edge: ${over}`);
});

// Every picture that a program of the graphics chip reads takes one of its places. A Mac has 16 for one program and other computers have more, so a scene that needs
// 17 would be drawn here and be missing there.
test('no program of a scene reads more pictures than a Mac allows', { skip: noPage }, async () => {
  const { base, project } = await withDisc({ background: { place: 'evening-hill' }, seconds: 6 });
  const page = await openPage(base);
  try {
    const plan = planOf(project, cleanScene({ ...project.scenes[0].composite, camera: { kind: 'you' }, you: { does: [{ id: 'a1', what: 'out' }], wait: 0, car: { side: 'left' } } }));
    const programs = await page.run(async (plan) => {
      const made = [];
      const link = WebGL2RenderingContext.prototype.linkProgram;
      WebGL2RenderingContext.prototype.linkProgram = function (program) { link.call(this, program); made.push([this, program]); };
      const { createComposition } = await import('/composite/engine.js');
      const scene = await createComposition(document.createElement('canvas'), { width: 90, height: 160 });
      await scene.lay(plan);
      await scene.ready(3);
      scene.draw(3);
      const kinds = Object.entries(Object.getOwnPropertyDescriptors(WebGL2RenderingContext)).filter(([name]) => /^(UNSIGNED_|INT_)?SAMPLER_/.test(name)).map(([, { value }]) => value);
      return made.map(([gl, program]) => Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, i) => gl.getActiveUniform(program, i)).filter((u) => kinds.includes(u.type)).flatMap((u) => Array(u.size).fill(u.name)));
    }, plan);
    for (const name of ['fineMap', 'nearer', 'boneTexture', 'cPattern']) assert.ok(programs.some((p) => p.includes(name)), `${name} is read: a thing, the place, the viewer and their car are drawn`);
    const most = programs.reduce((a, b) => (b.length > a.length ? b : a));
    assert.ok(most.length <= 16, `${most.length}: ${most}`);
  } finally { await page.close(); }
});

// The graphics chip is reset now and then, for example as a Mac wakes up. Everything on it is gone then, and the browser gives an empty canvas back. Most comes into it again
// with the next picture, but not the light that a 3D figure stands in, so the clothes of the viewer would be dark for the rest of the film, and nobody would notice it.
test('a film in the middle of which the graphics chip was reset is drawn again from its first picture, and the page brings its scene back', { skip: noPage }, async () => {
  const { base, project } = await withDisc({ background: { place: 'evening-hill' }, seconds: 6 });
  const page = await openPage(base);
  try {
    const plan = planOf(project, cleanScene({ ...project.scenes[0].composite, camera: { kind: 'you' }, you: { does: [{ id: 'a1', what: 'out' }], wait: 0, car: { side: 'left' } } }));
    const said = await page.run(async (plan) => {
      const chips = new Map();
      const [context, blob] = [HTMLCanvasElement.prototype.getContext, HTMLCanvasElement.prototype.toBlob];
      HTMLCanvasElement.prototype.getContext = function (kind, ...more) { const gl = context.call(this, kind, ...more); if (kind === 'webgl2' && gl) chips.set(this, gl); return gl; };
      let made = 0;
      // After its third picture the chip is reset, and everything is over before the next one is drawn.
      HTMLCanvasElement.prototype.toBlob = function (then, ...more) {
        made += 1;
        if (made !== 3) { blob.call(this, then, ...more); return; }
        const chip = chips.get(this).getExtension('WEBGL_lose_context');
        blob.call(this, (picture) => {
          this.addEventListener('webglcontextrestored', () => { setTimeout(() => then(picture), 50); }, { once: true });
          chip.loseContext();
          setTimeout(() => chip.restoreContext(), 50);
        }, ...more);
      };
      const { drawWhile } = await import('/blocks.js');
      const job = { id: 'one', composition: plan, compositionKey: 'one', width: 90, height: 160, frames: 5, fps: 5, passes: 1, png: true };
      const said = [];
      let open = true;
      try {
        await drawWhile(async () => open, async (path, { body } = {}) => {
          if (path.startsWith('/api/draw?')) return { drawing: job };
          if (path.includes('/measured')) return {};
          said.push(body?.message ?? `${path.match(/from=\d+&count=\d+/)}`);
          if (path.includes('/frames')) open = false;
          return {};
        });
      } finally { Object.assign(HTMLCanvasElement.prototype, { getContext: context, toBlob: blob }); }
      return [...said, `${chips.size} times`];
    }, plan);
    assert.deepEqual(said, ['the graphics chip has let go of it', 'from=0&count=5', '2 times'], 'with a new drawing, in which nothing is missing');

    // The page of the film, which nobody touches.
    await page.go(`${base}/#${project.id}`);
    const back = await page.run(async () => {
      const there = () => { const c = document.querySelector('.composer-canvas'); return c?.width > 1 && document.querySelector('.composer-veil')?.hidden ? c : null; };
      const first = await until(there, 'the scene');
      const chip = first.getContext('webgl2').getExtension('WEBGL_lose_context');
      chip.loseContext();
      await new Promise((r) => { setTimeout(r, 100); }); // it can only be given back once the page has heard of it
      chip.restoreContext();
      const next = await until(() => { const c = there(); return c !== first && c; }, 'the scene after the chip was reset');
      return !next.getContext('webgl2').isContextLost();
    });
    assert.ok(back, 'it is drawn anew, on a canvas of its own');
  } finally { await page.close(); }
});
