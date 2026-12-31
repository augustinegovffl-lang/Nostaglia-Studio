// Presses buttons in any order, as somebody could, also Stop in the middle of the work. After every press it looks whether anything of theirs was painted
// from, filmed or put into a finished video without their yes. In the end there has to be a finished video, whatever was pressed before.
// The buttons come from a number, so the same ones can be pressed again: ROUND=7 STEPS=200 node --test test/any-button.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools, shotsAnswer } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, shotsAnswer(3));
tools.setAnswer('Order: The dress is blue.\n{"looks": "a blue dress"}');
const comfy = await fakeComfy(dir, { delay: 5 });
const { createServer } = await import('../server.js');
const { asksOf } = await import('../src/approval/index.js');
const { broughtTo } = await import('../src/approval/painted.js');
const { orders } = await import('../src/approval/redraw.js');
const { currentPicture, shotBefore } = await import('../src/media.js');
const { listRuns, stopRun } = await import('../src/runs.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { madeOf } = await import('../src/versions.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

const ff = (...args) => assert.equal(spawnSync('ffmpeg', ['-y', '-v', 'error', ...args]).status, 0);
// One clip for every length and size, so that hundreds of them take no time.
comfy.film = ({ width, height, num_frames: frames, frame_rate: rate }, target) => {
  const file = path.join(dir, `clip-${width}-${height}-${frames}-${rate}.mp4`);
  if (!fs.existsSync(file)) ff('-f', 'lavfi', '-i', `testsrc2=s=${width}x${height}:r=24:d=${frames / rate}`, '-f', 'lavfi', '-i', `sine=frequency=200:duration=${frames / rate}`, '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', file);
  fs.copyFileSync(file, target);
  return true;
};
const colour = (name) => { const file = path.join(dir, `${name}.png`); if (!fs.existsSync(file)) ff('-f', 'lavfi', '-i', `color=${name}:s=300x400`, '-frames:v', '1', file); return fs.readFileSync(file); };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const nameOf = (url) => path.basename(String(url));
const isClip = (graph) => Object.values(graph).some((n) => /LTX|NostalgiaTake|NostalgiaFollow/.test(n.class_type));
const NOTES = ['The dress is blue.', 'A hat is missing.', 'It should be brighter.', 'The bench is red.'];
const LOOKS = 'a girl in a red coat';
const library = new Map();

async function play(kind, round, steps) {
  let state = round * 7919 + kind.length;
  const rnd = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const chance = (p) => rnd() < p;
  const [pressed, wrong] = [[], []];
  const [yes, seen] = [new Set(), new Set()]; // the files that they said yes to, and what was looked at already
  let filmed = comfy.log.length;
  let id;
  const now = () => getProject(id);
  const at = (scene) => `scene ${now().scenes.findIndex((s) => s.id === scene.id) + 1}`;

  async function call(method, url, body, type) {
    const res = await fetch(base + url, { method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body) });
    const said = await res.json();
    pressed.push(`${method} ${url.replaceAll(id ?? '-', '')} ${type ? '' : JSON.stringify(body ?? {}).replaceAll(id ?? '-', '')} ${res.status}${res.ok ? '' : ` ${said.error}`}`);
    if (res.status >= 500) wrong.push(`${method} ${url} gave ${res.status}: ${said.error}`);
    return { ok: res.ok, body: said };
  }
  const mine = (what, ...rest) => call(rest[1] ?? 'POST', `/api/projects/${id}/${what}`, rest[0]);

  // ---------- Nothing without a yes ----------
  function look() {
    const p = now();
    const theirs = (scene) => broughtTo(p, scene).some((b) => !b.style);
    for (const scene of p.scenes) {
      const { pictures = [], clips = [] } = p.media?.[scene.id] ?? {};
      for (const v of pictures.filter((x) => !seen.has(x.file))) {
        seen.add(v.file);
        for (const f of v.made?.from ?? []) {
          const drawn = p.assets?.find((a) => a.file && [a, ...(a.earlier ?? [])].some((e) => e.made?.file === f));
          const itself = p.assets?.find((a) => a.file === f);
          if (drawn && !yes.has(f)) wrong.push(`${at(scene)} was painted from a drawing of ${drawn.name} without a yes`);
          if (itself?.person && itself.way !== 'preserve') wrong.push(`${at(scene)} was painted from the picture of ${itself.name}, who may be real`);
          if (p.star?.file === f && !yes.has(f)) wrong.push(`${at(scene)} was painted from a star without a yes`);
          if (p.reference?.file === f && p.reference.way !== 'preserve') wrong.push(`${at(scene)} was painted from the picture of the star itself, and they had not chosen that`);
          if (Object.values(p.partVersions ?? {}).some((all) => all.some((x) => x.file === f)) && !yes.has(f)) wrong.push(`${at(scene)} was painted from a place that nobody approved`);
        }
      }
      for (const c of clips.filter((x) => !seen.has(x.file))) {
        seen.add(c.file);
        if (kind !== 'nostalgia' && theirs(scene) && !shotBefore(p, scene) && !yes.has(c.picture)) wrong.push(`${at(scene)} was filmed from a picture without a yes`);
      }
    }
    // One long take goes through the pictures of all scenes.
    if (kind === 'nostalgia' && comfy.log.slice(filmed).some(isClip)) for (const s of p.scenes) { const v = currentPicture(p, s); if (v && theirs(s) && !yes.has(v.file)) wrong.push(`the film was made before the yes to ${at(s)}`); }
    filmed = comfy.log.length;
    for (const x of p.exports.filter((e) => !e.preview && !seen.has(e.file))) {
      seen.add(x.file);
      for (const s of madeOf(p, x.file)?.scenes ?? []) { const scene = p.scenes.find((y) => y.id === s.id); if (scene && s.picture && theirs(scene) && !shotBefore(p, scene) && !yes.has(s.picture)) wrong.push(`the finished video shows ${at(scene)} without a yes`); }
    }
    for (const a of p.assets ?? []) if (a.made && a.file && !a.way) wrong.push(`${a.name} was drawn before they had chosen how`);
  }
  // Waits until nothing is made any more. Now and then somebody presses Stop.
  async function rest(stops = 0.3) {
    const busy = () => ['queued', 'running'].includes(listRuns().find((r) => r.projectId === id)?.status);
    if (chance(stops) && busy()) { await wait(rnd() * 500); if (busy()) { stopRun(id); pressed.push('   Stop'); } }
    for (let i = 0; i < 30000 && busy(); i += 1) await wait(10);
    const run = listRuns().find((r) => r.projectId === id);
    if (busy()) wrong.push(`it never ends: ${run.kind}, ${run.step}`);
    if (run?.status === 'failed') wrong.push(`it failed: ${run.error}`);
    look();
  }

  // ---------- The video ----------
  const start = async (options, visuals, more = {}) => {
    ({ body: { id } } = await call('POST', '/api/projects', { idea: 'Fern waters the garden', options, wait: true, ...more }));
    assert.ok(id, pressed.at(-1));
    const p = now();
    const [first = {}] = p.scenes;
    p.scenes = visuals.map((visual, i) => ({ ...(kind === 'scenes' && { ...structuredClone(first), start: 'words' }), id: `s${i}-${id}`, title: `Scene ${i + 1}`, visual, motion: 'The camera moves a little.', narration: '', durationSec: 4, ...(kind === 'nostalgia' && i && { follows: true }) }));
    saveProject(p);
  };
  const bring = (name, as, sort) => call('POST', `/api/projects/${id}/assets?${new URLSearchParams({ kind: as, name, sort })}`, colour(pick(['red', 'orange', 'purple'])), 'image/png');
  const shelf = async (type, name) => {
    if (library.has(name)) return library.get(name);
    const { body } = await call('POST', '/api/library', { type, name });
    await call('POST', `/api/library/${body.id}/pictures`, colour(pick(['green', 'brown'])), 'image/png');
    return library.set(name, body.id).get(name);
  };
  if (kind === 'planned') await start({ look: 'cartoon' }, ['Fern stands in the garden with a watering can.', 'Fern and Tin sit on a bench in the garden.', 'An empty road in the rain.'], { mode: 'cartoon', setup: { seconds: 15 } });
  if (kind === 'star') { await start({ kind, look: 'clay' }, ['STAR sits on a throne of reeds.', 'STAR and Tin row a boat.']); await call('POST', `/api/projects/${id}/reference`, colour('red'), 'image/png'); }
  if (kind === 'scenes') await start({ kind }, ['Moss sits on a bench.', 'Moss stands beside the Old Van.', 'An empty road.'], { mode: 'scenes', empty: true, uses: [await shelf('character', 'Moss'), await shelf('vehicle', 'Old Van')] });
  if (kind === 'nostalgia') await start({ kind, light: 'red' }, ['HERO stands beside the Old Van on a grassy hill.', 'HERO sits on the grass.'], { uses: [await shelf('character', 'Moss'), await shelf('vehicle', 'Old Van')] });
  const added = ['planned', 'star'].includes(kind);
  if (added) await bring('Tin', 'character', 'prop');
  if (kind === 'planned') {
    await bring('Fern', 'character', 'character');
    // A place of the story, for which they have brought a picture of their own.
    const p = now();
    fs.writeFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media', 'own-garden.png'), colour('olive'));
    p.assets.push({ id: 'garden00', kind: 'place', name: 'the garden', description: 'A small garden', file: 'own-garden.png', person: false });
    saveProject(p);
  }

  // ---------- The buttons ----------
  const say = async (ask, body) => { const { ok } = await mine(`approval/${ask.id}`, body); if (ok && body.answer === 'yes' && ask.result) yes.add(nameOf(ask.result.url)); };
  async function answer(stops) {
    const asks = asksOf(now());
    if (!asks.length) return false;
    if (chance(0.2) && asks.every((a) => a.result)) { if ((await mine('approval/all', {})).ok) for (const a of asks) if (a.choices.includes('yes')) yes.add(nameOf(a.result.url)); } else {
      const ask = pick(asks);
      const said = chance(0.6) && ask.choices.includes('yes') ? 'yes' : pick(ask.choices);
      await say(ask, { answer: said, note: said === 'change' ? pick(NOTES) : said === 'create' ? LOOKS : '' });
    }
    await rest(stops);
    return true;
  }
  async function parts() {
    const { body } = await mine('', undefined, 'GET');
    if (!body.toApprove?.length) return false;
    const files = body.toApprove.map((n) => now().parts[n].file);
    if ((await mine('parts/approve', {})).ok) for (const f of files) yes.add(f);
    await rest();
    return true;
  }
  const buttons = {
    async work() {
      const { scenes, assets = [], oneTake } = now();
      const { id: sceneId } = pick(scenes);
      const own = assets.filter((a) => a.made);
      const takes = oneTake ? (await mine('', undefined, 'GET')).body.oneTake?.parts?.map((t) => ({ kind: 'take', sceneId: t.id })) ?? [] : [];
      await mine('runs', pick([
        { kind: 'pictures' }, { kind: 'video' }, { kind: 'video' }, { kind: 'preview' }, { kind: 'redo' }, { kind: 'fix' }, { kind: 'picture', sceneId }, { kind: 'picture', sceneId, tries: 2 }, { kind: 'picture', sceneId, instruction: pick(NOTES) },
        { kind: 'picture', sceneId, instruction: pick(NOTES), then: 'video' }, { kind: 'clip', sceneId }, { kind: 'clip', sceneId, instruction: 'It moves faster.' }, ...own.flatMap((a) => [{ kind: 'sheet', sceneId: a.id }, { kind: 'sheet', sceneId: a.id, instruction: pick(NOTES) }]), ...(kind === 'star' ? [{ kind: 'star' }] : []), ...takes, ...takes,
      ]));
      await rest();
    },
    async answer() { if (!await parts() && !await answer()) await buttons.work(); },
    async ways() {
      const all = [...(now().assets ?? []).filter((a) => a.file).map((a) => a.id), ...(now().uses ?? []).map((u) => u.id), ...(kind === 'star' ? ['star'] : [])];
      const way = pick(['preserve', 'adapt', 'create']);
      await mine('approval/ways', chance(0.6) && all.length ? { of: pick(all), way, words: LOOKS } : { all: { [pick(['character', 'vehicle', 'prop', 'place'])]: way } }, 'PUT');
    },
    async words() {
      const { scenes } = now();
      const s = pick(scenes);
      if (chance(0.5)) s.visual = `${s.visual.replace(/ It is \w+\.$/, '')} It is ${pick(['evening', 'noon'])}.`; else s.motion = pick(['A leaf falls.', 'The camera moves a little.']);
      await mine('', { scenes }, 'PUT');
    },
    async review() {
      const { id: sceneId } = pick(now().scenes);
      const picture = currentPicture(now(), now().scenes.find((s) => s.id === sceneId));
      const said = chance(0.3) ? { state: 'kept' } : { state: 'wrong', mistakes: [pick(['look', 'twice', 'place'])], note: pick(NOTES) };
      // Whoever keeps a scene has seen it.
      if ((await mine('review', { sceneId, ...said })).ok && said.state === 'kept' && picture) yes.add(picture.file);
    },
    async back() {
      const { scenes, assets = [], media = {} } = now();
      const older = assets.flatMap((a) => (a.earlier ?? []).filter((e) => e.made).map((e) => [a, e.made.file]));
      if (older.length && chance(0.6)) { const [a, file] = pick(older); if ((await mine(`assets/${a.id}/earlier`, { file })).ok) yes.add(file); return; } // they have picked exactly this one
      const s = pick(scenes);
      const v = pick(media[s.id]?.pictures ?? []);
      if (v) await mine(`shots/${s.id}/version`, { kind: 'picture', file: v.file });
    },
    async bring() {
      const { assets = [] } = now();
      if (!added) return;
      const all = [['Fern', 'character', 'character'], ['Tin', 'character', 'prop']].filter(([n]) => !assets.some((a) => a.name === n));
      if (all.length) await bring(...pick(all)); else if (chance(0.5)) await mine(`assets/${pick(assets.filter((a) => a.kind === 'character')).id}`, undefined, 'DELETE');
      else await mine(`assets/${pick(assets).id}`, { description: pick(['a girl with a long braid', 'an old robot']) }, 'PUT');
    },
  };
  for (let n = 0; n < steps && !wrong.length; n += 1) {
    await buttons[pick(['work', 'work', 'work', 'work', 'answer', 'answer', 'answer', 'answer', 'answer', 'ways', 'words', 'review', 'back', 'bring'])]();
    look();
  }

  // Whatever was pressed: somebody who says yes to everything gets a finished video.
  const films = now().exports.filter((e) => !e.preview).length;
  for (let n = 0; n < 25 && !wrong.length; n += 1) {
    const asks = asksOf(now());
    if (asks.length) { for (const a of asks) await say(a, { answer: a.about === 'way' ? 'preserve' : 'yes' }); await rest(0); continue; }
    if (await parts()) continue;
    if (now().exports.filter((e) => !e.preview).length > films && !orders(now()).length) break;
    const next = kind === 'nostalgia' && now().oneTake ? { kind: 'take', sceneId: (await mine('', undefined, 'GET')).body.oneTake.parts.find((t) => !t.clip)?.id ?? 'finish' } : { kind: 'video' };
    await mine('runs', next);
    await rest(0);
    if (n === 24) wrong.push('there is no finished video after 25 times of yes');
  }
  assert.deepEqual(wrong, [], `Round ${round}. What was pressed last:\n${pressed.slice(-40).join('\n')}`);
}

const steps = Number(process.env.STEPS) || 40;
const rounds = process.env.ROUND ? process.env.ROUND.split(',').map(Number) : [1];
const kinds = { planned: 'a planned video', star: 'a video about their picture', scenes: 'the scene editor', nostalgia: 'a gaming video' };
for (const [kind, name] of Object.entries(kinds)) for (const round of rounds) test(`nothing of theirs is used without a yes in ${name}, whatever they press`, { skip: process.env.KIND && process.env.KIND !== kind && 'another kind was asked for' }, () => play(kind, round, steps));
