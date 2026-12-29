// What somebody likes: what a video was like, what is counted from their word about it, and what a new video gets from it. The videos here are
// plain colours, and nobody writes or paints anything, except in the last test.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { madeAll, sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
process.env.NOSTALGIA_PILOT_MS = '20';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '10';
const LINES = ['Nobody had told Otto that the race ended four hours ago.', 'Otto only wants to cross one finish line, just once.', 'But the broom man is already rolling up the finish line.', 'So Otto holds on to the ribbon and gets rolled up with it.', 'He lets go, lands in the prizes and wears the gold cup as a hat.', 'Now the crowd runs after its cup, and Otto runs in front.', 'So Otto crosses the line first, because everybody follows him.', 'The race is over, and the clock starts again for the snail.'];
const tools = fakeTools(dir, JSON.stringify({
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, because everybody follows him' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: LINES.map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: [], size: ['wide', 'close', 'medium'][n % 3] } })),
}));
const comfy = await fakeComfy(dir);
const store = await import('../src/storage.js');
const { add, all, change, one } = await import('../src/autopilot/db.js');
const { heardIn, believe, called, catchUp, describeTaste, evidence, leastKnown, lightOf, likenessOf, mainIn, measured, state, tasteFor, tasteVote, ASPECTS } = await import('../src/autopilot/taste.js');
const { partsAsked, saidAbout, tell } = await import('../src/autopilot/feedback.js');
const { MODES, saveUsual } = await import('../src/modes.js');
const { createServer } = await import('../server.js');
const { pretend } = await import('../src/autopilot/guard.js');
const { quiet } = await import('../src/autopilot/engine.js');
pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal' });
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.closeAllConnections(); server.close(); comfy.close(); });
async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { ...await res.json(), code: res.status };
}

// Films of one plain colour: warm and bright, warm and dim, cool and bright, cool and dim.
const COLOURS = { 'warm bright': '0xe8b060', 'warm dim': '0x603010', 'cool bright': '0x90b8e8', 'cool dim': '0x101c38' };
for (const [name, colour] of Object.entries(COLOURS)) assert.equal(spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=${colour}:s=180x320:r=24:d=2`, '-pix_fmt', 'yuv420p', path.join(dir, `${name}.mp4`)]).status, 0);
let n = 0;
function video({ mode = 'cartoon', look = 'cartoon', camera = 'still', feeling = 'calm', main = 'a small green snail', light = 'warm bright', scenes = 3, seconds = 8, words = LINES.slice(0, 3), from = null } = {}) {
  n += 1;
  const id = store.newId();
  fs.mkdirSync(path.join(store.projectDir(id), 'exports'), { recursive: true });
  fs.copyFileSync(path.join(dir, `${light}.mp4`), path.join(store.projectDir(id), 'exports', `v${n}.mp4`));
  return store.saveProject({
    id, title: `Video ${n}`, idea: `Idea ${n}`, mode, setup: { base: mode, seconds }, options: { look, movement: 'all', pace: 'quick', kind: 'memory' }, from, assets: [{ kind: 'character', name: 'Otto', description: main }],
    scenes: Array.from({ length: scenes }, (_, i) => ({ id: `s${i}`, narration: words[i % words.length], plan: { who: ['Otto'], camera, feeling } })),
    exports: [{ film: true, file: `v${n}.mp4`, durationSec: seconds, starts: Array(scenes).fill({}), voice: { name: 'Bella (free)', free: true } }],
  });
}
const say = (p, what) => tell(p, { file: p.exports[0].file, ...what });
const fresh = () => { for (const table of ['likeness', 'taste', 'feedback', 'experiments', 'versions']) change(`DELETE FROM ${table}`); };

test('somebody\'s own words say which part was good and which was bad, and only what is clear is taken', () => {
  const cases = {
    'the voice sounds like a robot': { voice: false }, 'wasnt funny or instresting at all': { story: false }, 'no plot': { story: false }, 'it looks plasticky, his face looks like a button': { realism: false },
    'The light is beautiful but the hands are weird': { light: true, movement: false }, 'I love the voice and the style, but it is too slow': { voice: true, pace: false }, 'it doesn\u2019t look nostalgic or realistic': { feeling: false, realism: false },
    'the walking looks natural': { movement: true }, 'The first second is good, the ending makes no sense': { hook: true, story: false }, 'sound is not loud enough': { sound: false },
    'music would be nice': {}, 'make it shorter': {}, trash: {}, '': {},
  };
  for (const [words, found] of Object.entries(cases)) assert.deepEqual(heardIn(words), found, words);
  // It counts like a press for that part, until somebody presses something else, and it goes when the words go.
  fresh();
  const p = video();
  assert.deepEqual(say(p, { words: 'The voice is great, but the story is boring' }), { liked: null, rating: null, words: 'The voice is great, but the story is boring', parts: { voice: true, story: false }, heard: ['voice', 'story'] });
  assert.deepEqual(say(p, { parts: { story: true } }).parts, { voice: true, story: true });
  assert.deepEqual(say(p, { words: '' }), { liked: null, rating: null, words: '', parts: { story: true }, heard: [] });
  assert.deepEqual(partsAsked().filter((a) => !a.more).map((a) => a.id), ['hook', 'story', 'feeling', 'voice', 'look', 'movement']);
  assert.ok(Object.keys(ASPECTS).every((id) => partsAsked().some((a) => a.id === id)), 'each of the ten can be judged');
});

test('what a video was like is written down once, with the light as it was measured in the file', async () => {
  for (const name of Object.keys(COLOURS)) assert.equal((await lightOf(path.join(dir, `${name}.mp4`))).is, name);
  assert.equal(await lightOf(path.join(dir, 'nothing.mp4')), null);
  const film = (p) => likenessOf(p, p.exports[0]);
  const { story, ...is } = film(video({ look: 'clay', camera: 'push in', feeling: 'terrified', main: 'an old man with a grey beard' }));
  assert.deepEqual(is, { camera: 'moves', realism: 'made', feeling: 'strong', movement: 'all', voice: 'Bella (free)', people: 'person', pace: 'quick', look: 'clay' });
  assert.equal(story.opening, 'something is wrong or forbidden');
  assert.deepEqual([film(video({ camera: 'follow' })).camera, film(video({ look: 'real', mode: 'cinematic' })).realism, film(video()).realism, film(video({ scenes: 2, seconds: 12 })).pace, film(video({ main: 'a brave little toaster' })).people], ['along', 'real', 'drawn', 'calm', 'thing']);
  assert.deepEqual(['A cat has to guard a fish', 'My uncle hid a goose', 'A red phone booth rings'].map(mainIn), ['animal', 'person', 'thing']);
  // In the town the director, the look and the cast are always the same, so nothing is said about them.
  const town = video({ mode: 'town', look: 'town' });
  town.scenes.forEach((s) => { delete s.plan; });
  assert.deepEqual(Object.keys(film(town)).sort(), ['look', 'movement', 'pace', 'realism', 'story', 'voice']);
  fresh();
  const p = video({ look: 'clay', light: 'cool dim' });
  say(p, { liked: true });
  await measured();
  // What is changed in its settings later doesn't change what somebody has seen.
  store.saveProject({ ...store.getProject(p.id), options: { ...p.options, look: 'anime' } });
  say(store.getProject(p.id), { rating: 9 });
  const rows = all('SELECT * FROM likeness');
  assert.deepEqual([rows.length, rows[0].traits.look, rows[0].traits.light, rows[0].mode], [1, 'clay', 'cool dim', 'cartoon']);
  // Somebody has judged a video before there was a taste.
  change('DELETE FROM likeness');
  catchUp();
  await measured();
  assert.equal(one('SELECT count(*) AS n FROM likeness').n, 1);
});

test('few videos are only a first sign, a press says more than a thumb, and what somebody says themselves always wins', async () => {
  fresh();
  const of = (aspect) => { const { choice, how, against, never } = believe(aspect, 'cartoon'); return { choice, how, against, never }; };
  say(video({ look: 'clay', camera: 'push in' }), { liked: true });
  assert.deepEqual(of('look'), { choice: null, how: 'open', against: [], never: [] }, 'one thumb says nearly nothing');
  say(video({ look: 'clay', camera: 'push in' }), { rating: 9 });
  assert.deepEqual(of('look'), { choice: 'clay', how: 'hint', against: [], never: [] });
  const bad = video({ look: 'anime' });
  say(bad, { parts: { look: false } });
  assert.deepEqual(of('look'), { choice: 'clay', how: 'hint', against: ['anime'], never: [] });
  assert.deepEqual(of('realism').against, ['drawn'], 'how it looks also says something about how real it looks');
  say(video({ look: 'anime' }), { parts: { look: false } });
  assert.deepEqual(of('look').never, ['anime']);
  assert.deepEqual(called('look', 'cartoon'), { good: 0, bad: 2 });
  assert.deepEqual(believe('look', 'cinematic').how, 'open', 'every kind of video for itself');
  // Enough of both, and clearly apart.
  for (let i = 0; i < 4; i += 1) { say(video({ look: 'clay' }), { parts: { look: true } }); say(video({ look: 'anime' }), { parts: { look: false } }); }
  assert.deepEqual(of('look'), { choice: 'clay', how: 'counted', against: ['anime'], never: ['anime'] });
  state('cartoon', 'look', 'anime');
  assert.deepEqual(of('look'), { choice: 'anime', how: 'said', against: [], never: [] });
  state('cartoon', 'look', null);
  assert.equal(of('look').how, 'counted');
  for (const [mode, aspect, choice] of [['cartoon', 'look', 'town'], ['cartoon', 'voice', 'Jade'], ['town', 'light', 'cool dim'], ['nothing', 'look', 'clay'], ['cartoon', 'story', 'x'], ['pov', 'camera', 'still']]) assert.throws(() => state(mode, aspect, choice), /can't be chosen/);
});

test('a choice in the Lab counts for the one thing that was different', () => {
  fresh();
  const experiment = (variable, mine, versions) => {
    const id = store.newId();
    add('experiments', { id, at: new Date().toISOString(), title: variable, wants: { mode: 'cartoon' }, variable, state: 'done', mine });
    versions.forEach((v, i) => add('versions', { id: `${id}-${i}`, experiment: id, letter: 'ABC'[i], label: v.label, change: v.change ?? {}, project: video({ from: 'lab', ...v.video }).id }));
    if (mine !== null) change('UPDATE experiments SET mine = ? WHERE id = ?', mine === 'none' ? 'none' : `${id}-${mine}`, id);
    return id;
  };
  const three = [{ label: 'As it was cut', change: { cut: 0 } }, { label: 'Faster cuts', change: { cut: -1 } }, { label: 'More air', change: { cut: 1 } }];
  experiment('pace', 1, three);
  assert.deepEqual(evidence().map((e) => [e.aspect, e.choice, e.liked, e.from]), [['pace', 'middle', false, 'lab'], ['pace', 'quick', true, 'lab'], ['pace', 'calm', false, 'lab']]);
  experiment('pace', 'none', three);
  experiment('pace', null, three);
  assert.equal(evidence().length, 3, 'who chose none of them, or has not chosen yet, says nothing');
  assert.deepEqual([believe('pace', 'cartoon').choice, believe('pace', 'cartoon').how], ['quick', 'hint']);
  experiment('style', 0, [{ label: 'Clay', video: { look: 'clay' } }, { label: 'Comic book', video: { look: 'comic' } }]);
  assert.deepEqual([believe('look', 'cartoon').choice, believe('realism', 'cartoon').choice], ['clay', 'made']);
  experiment('hook', 0, [{ label: 'The first one', video: { words: ['Nobody may wake the king.', 'A mouse forgot that.'] } }, { label: 'Another', video: { words: ['A king sleeps.', 'A mouse forgot that.'] } }]);
  assert.deepEqual(evidence().filter((e) => e.aspect === 'story').map((e) => [e.choice.opening, e.liked]), [['something is wrong or forbidden', true], ['something simply happens', false]]);
  // The next time the app is asked which version is better, that is one of its votes. How often it is right about it counts like for the others.
  const [a, b] = all('SELECT * FROM versions WHERE experiment = ?', experiment('pace', null, three.slice(1)));
  const vote = tasteVote('pace', 'cartoon', b, a);
  assert.deepEqual([vote.chose, vote.aspect, vote.why], [a.id, 'taste', 'It is more like what you liked before: quick cuts.']);
  assert.ok(vote.weight > 0 && vote.weight <= 1);
  assert.equal(tasteVote('pace', 'pov', a, b), null, 'nobody knows that for another kind of video');
  assert.equal(tasteVote('sound', 'cartoon', a, b), null);
  // What somebody has said themselves needs no experiment any more.
  assert.deepEqual(leastKnown('cartoon'), ['camera', 'hook', 'pace']);
  state('cartoon', 'camera', 'still');
  assert.deepEqual(leastKnown('cartoon'), ['hook', 'pace']);
});

test('a new video gets what somebody likes: the look at the first sign, and lines for the writer only when it is clear', async () => {
  fresh();
  assert.deepEqual(tasteFor('cartoon'), { options: {}, how: {}, wishes: [], main: null, because: [] });
  for (const light of ['warm dim', 'warm dim']) say(video({ look: 'clay', light, camera: 'push in', feeling: 'terrified' }), { liked: true, parts: { light: true } });
  await measured();
  assert.deepEqual([tasteFor('cartoon').options, tasteFor('cartoon').wishes], [{ look: 'clay', pace: 'quick' }, []]);
  state('cartoon', 'light', 'warm dim');
  state('cartoon', 'people', 'animal');
  const { wishes, main, because } = tasteFor('cartoon');
  assert.deepEqual([wishes, main], [['Let it happen in warm, dim light, such as the last sun or a lamp in the evening.'], 'animal']);
  assert.ok(because.some((b) => b.text === 'Clay. Only a first sign, from few videos.') && because.some((b) => b.text === 'Warm, dim light. You said so.'));
  assert.deepEqual(tasteFor('cartoon', { idea: 'A cat on a rainy night' }).wishes, [], 'whoever writes about the light in the idea has decided it');
  // The usual look, again and again called bad, makes room for another one.
  fresh();
  for (let i = 0; i < 2; i += 1) say(video({ look: 'cartoon' }), { parts: { look: false } });
  const { options, because: why } = tasteFor('cartoon');
  assert.deepEqual([options.look, why.find((b) => b.aspect === 'look').text], ['clay', 'Clay, because you did not like Cartoon again and again.']);
  // At most four lines, and the movement gets simple when somebody calls it bad again and again.
  fresh();
  for (let i = 0; i < 2; i += 1) say(video(), { parts: { movement: false } });
  assert.match(tasteFor('cartoon').wishes.join(), /one simple movement/);
  for (const [aspect, choice] of [['light', 'warm dim'], ['camera', 'moves'], ['feeling', 'strong']]) state('cartoon', aspect, choice);
  assert.equal(tasteFor('cartoon').wishes.length, 4);
});

test('the start page begins with the look that somebody likes', async () => {
  fresh();
  const mine = async () => (await call('GET', '/api/learned')).pov?.look ?? null;
  assert.equal(await mine(), null); // two videos that nobody judged say nothing
  say(video({ mode: 'pov', look: 'super8' }), { liked: true });
  say(video({ mode: 'pov', look: 'super8' }), { liked: true });
  assert.equal(await mine(), 'super8');
  // The text for Claude says it in one line.
  const { text } = await call('GET', '/api/autopilot/letter');
  assert.match(text, /WHAT YOU LIKE[^\n]*\n {2}First-Person POV: [^\n]*Super 8 \(a first sign\)/);
  state('pov', 'look', 'camcorder');
  assert.equal(await mine(), 'camcorder');
  state('pov', 'look', null);
  assert.equal(await mine(), 'super8');
});

test('the page shows what is believed, from which videos, and everything can be corrected', async () => {
  fresh();
  const [good, bad] = [video({ look: 'clay' }), video({ look: 'comic' })];
  say(good, { liked: true, parts: { look: true }, words: 'The style is lovely' });
  say(bad, { liked: false });
  await measured();
  const now = await call('GET', '/api/autopilot/taste');
  assert.deepEqual([now.mode, now.kinds.find((k) => k.id === 'cartoon').judged, now.judged], ['cartoon', 2, 2], 'it begins with the kind that is known best');
  assert.deepEqual(now.aspects.map((a) => a.name), ['Camera work', 'Realism', 'Emotional intensity', 'Animation quality', 'Voice delivery', 'Storytelling', 'Lighting', 'Character appearance', 'Editing speed', 'Overall visual style']);
  const look = now.aspects.at(-1);
  assert.deepEqual([look.state, look.says, look.used, look.called], ['A first sign', ['You seem to like Clay.'], ['Clay. Only a first sign, from few videos.'], { good: 1, bad: 0 }]);
  assert.deepEqual([look.choices.length, look.choices.find((c) => c.believed).id, look.choices.some((c) => c.on)], [8, 'clay', false]);
  assert.deepEqual([now.liked.map((v) => v.title), now.rejected.map((v) => v.title), now.liked[0].words], [[good.title], [bad.title], 'The style is lovely']);
  // Somebody says it themselves, takes it back, and leaves a video out.
  const said = await call('PUT', '/api/autopilot/taste', { mode: 'cartoon', aspect: 'look', choice: 'anime' });
  assert.deepEqual([said.aspects.at(-1).state, said.aspects.at(-1).choices.find((c) => c.on).id, said.aspects.at(-1).used], ['You said so', 'anime', ['Anime. You said so.']]);
  assert.equal((await call('PUT', '/api/autopilot/taste', { mode: 'cartoon', aspect: 'look', choice: null })).aspects.at(-1).state, 'A first sign');
  const without = await call('PUT', '/api/autopilot/taste', { mode: 'cartoon', project: good.id, file: good.exports[0].file, counts: false });
  assert.deepEqual([without.aspects.at(-1).state, without.liked[0].on], ['Not known yet', false]);
  assert.equal((await call('PUT', '/api/autopilot/taste', { mode: 'cartoon', project: good.id, file: good.exports[0].file, counts: true })).aspects.at(-1).state, 'A first sign');
  assert.deepEqual([(await call('PUT', '/api/autopilot/taste', { mode: 'cartoon', aspect: 'look', choice: 'nothing' })).code, (await call('PUT', '/api/autopilot/taste', { mode: 'cartoon', project: 'x', file: 'y' })).code], [400, 404]);
  for (const mode of Object.keys(MODES)) assert.equal((await call('GET', `/api/autopilot/taste?mode=${mode}`)).aspects.length, 10, mode);
  // A video that was deleted since then still counts.
  fs.rmSync(store.projectDir(good.id), { recursive: true });
  assert.deepEqual(describeTaste('cartoon').liked.map((v) => [v.title, v.url]), [[good.title, null]]);
});

test('the Autopilot makes its next video with it, and somebody\'s own usual settings count more than what was only counted', async () => {
  fresh();
  await madeAll('cartoon');
  state('cartoon', 'light', 'cool bright');
  say(video({ look: 'clay' }), { parts: { look: true } });
  await measured();
  const make = async (idea) => {
    tools.asked();
    const { jobs } = await call('POST', '/api/autopilot/jobs', { mode: 'cartoon', idea });
    const { id } = jobs.at(-1);
    for (const end = Date.now() + 200000; ;) {
      const j = one('SELECT * FROM jobs WHERE id = ?', id);
      if (one("SELECT state FROM steps WHERE job = ? AND name = 'story'", id)?.state === 'done') { await call('PUT', `/api/autopilot/jobs/${id}`, { what: 'stop' }); await quiet(); return { p: store.getProject(j.project), asked: tools.asked().join('\n'), events: all('SELECT text FROM events WHERE job = ?', id).map((e) => e.text).join('\n') }; }
      assert.ok(j.state !== 'failed' && Date.now() < end, j.error ?? 'it stands still');
      await new Promise((r) => { setTimeout(r, 20); });
    }
  };
  const first = await make('A snail runs a race that is over');
  assert.equal(first.p.options.look, 'clay');
  assert.match(first.asked, /cool, bright daylight/);
  assert.match(first.events, /From your taste: Clay\. Only a first sign, from few videos\. Cool, bright light\. You said so\./);
  // An idea that names its look, and settings that somebody saved for every new cartoon.
  assert.equal((await make('A comic book short about a snail who runs a race')).p.options.look, 'comic');
  saveUsual('cartoon', { options: { look: 'puppet' } });
  assert.equal((await make('A snail runs a race that is over')).p.options.look, 'puppet');
  state('cartoon', 'look', 'clay');
  assert.equal((await make('A snail runs a race that is over')).p.options.look, 'clay', 'what they said about their taste is newer and clearer');
  saveUsual('cartoon', null);
  assert.equal(saidAbout('nobody', 'x').liked, null);
});
