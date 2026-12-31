// Who and what should be in a scene, and that somebody's own characters and things are compared with the pictures that they gave of them.
// All characters here were made up for the tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const shot = (picture, direct = {}) => ({ title: 'Scene', picture, motion: 'Moss looks up.', direct: { face: 'calm', then: 'happy', eyes: 'me', body: 'still', camera: 'stand', hands: 'none', ...direct }, line: '' });
const SHOTS = ['Moss sits on the bench of an old bus stop, and Betsy stands behind Moss.', 'Moss holds the Oil lamp up.', 'Moss waves, and a dog sits beside the bench.', 'Moss stands in the rain.'];
const tools = fakeTools(dir, JSON.stringify({ title: 'The bus stop', same: 'An old bus stop.', shots: SHOTS.map((s) => shot(s)) }));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { expectedIn, knownKey, knownOf, wordsFor } = await import('../src/expected.js');
const { addFaces, hintsFrom, unmeasured, whoIsNew, whoIsWrong } = await import('../src/eyes.js');
const { cleanDirect } = await import('../src/direct.js');
const { readNumbers } = await import('../src/sight/index.js');
const { narratorPython } = await import('../src/local.js');
const store = await import('../src/storage.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); });
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body, type) => { const res = await fetch(`${base}${url}`, { method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body) }); return { status: res.status, body: await res.json() }; };
// Whenever the app shows somebody's own pictures beside what came out of them, they say yes.
async function finished(id) {
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) {
      const p = (await call('GET', `/api/projects/${id}`)).body;
      if (!p.asks?.length) return { run, p };
      for (const ask of p.asks) assert.ok((await call('POST', `/api/projects/${id}/approval/${ask.id}`, { answer: 'yes' })).status < 300);
    }
    await new Promise((r) => setTimeout(r, 40));
  }
}
const here = path.dirname(fileURLToPath(import.meta.url));

// ---------- Who should be there ----------
const MOSS = { id: 'a1', type: 'character', name: 'Moss', description: 'green wool, a red cap and a yellow scarf', pictures: ['moss-1.png', 'moss-2.png'] };
const ELIAS = { id: 'a2', type: 'character', name: 'Elias', description: 'an old man in a blue coat', pictures: ['elias.png'] };
const BETSY = { id: 'a3', type: 'vehicle', name: 'Betsy', description: 'An old red delivery van with a dented door, full of dust', pictures: ['betsy.png'] };
const LAMP = { id: 'a4', type: 'prop', name: 'Elias\' Oil lamp', description: 'brass, rusty', pictures: ['lamp.png'] };
const scene = (visual, more = {}) => ({ id: `s${visual.length}`, visual, motion: '', start: 'words', direct: cleanDirect(more.direct), durationSec: 5, ...more });
const video = (uses, scenes, media = {}) => ({ id: '00000000-0000-4000-8000-000000000001', options: { kind: 'scenes' }, uses, scenes, media });
const who = (uses, visual, more) => { const s = scene(visual, more); return expectedIn(video(uses, [s]), s); };
const named = ({ people }) => people && people.map((p) => p.name).join(', ');

test('in the scene editor the library and the words of a scene say who should be there', () => {
  const one = who([MOSS, BETSY], 'Moss sits on a bench, and Betsy stands behind Moss.');
  assert.deepEqual([named(one), one.things, one.loose, one.walks], ['Moss', ['your Betsy'], false, true]);
  assert.match(one.own['your Betsy'].picture, /betsy\.png$/);
  assert.deepEqual([one.alone.name, one.alone.own, one.alone.model.map((f) => path.basename(f))], ['Moss', true, ['moss-1.png', 'moss-2.png']]);
  assert.deepEqual(who([ELIAS, LAMP], 'Elias holds Elias\' Oil lamp.').things, ['Elias\' Oil lamp']);
  assert.equal(named(who([MOSS], 'Moss waves, and a dog sits beside the bench.')), 'Moss, the dog');
  assert.equal(who([MOSS], 'Moss waves, and a dog sits beside the bench.').alone, null, 'with two of them nobody knows whose face it is');
  assert.equal(named(who([ELIAS], 'Elias stands there. The man smiles.')), 'Elias', 'the man is Elias');
  assert.equal(named(who([ELIAS], 'Elias stands there, and another old man waves.')), 'Elias, the man');
  assert.equal(named(who([MOSS], 'Moss runs through a crowd of people.')), null, 'a crowd can\'t be counted');
  assert.equal(named(who([MOSS], 'An empty bench in the rain.')), 'Moss', 'the main character is in every scene');
  assert.equal(named(who([MOSS], 'An empty bench in the rain.', { direct: { who: 'nobody' } })), '', 'unless somebody said that nobody is');
  assert.equal(who([{ ...ELIAS, person: true }], 'Elias stands there.').alone, null, 'whoever was made out of a photo looks different on purpose');
  const bare = who([{ ...MOSS, pictures: [] }, { ...BETSY, pictures: [] }], 'Moss sits on a bench, and Betsy stands behind Moss.');
  assert.deepEqual([named(bare), bare.things, bare.own, bare.alone], ['Moss', [], {}, { name: 'Moss' }], 'without a picture there is nothing to compare with');
});
test('somebody\'s own thing is looked for in words that others know too', () => {
  const words = (name, description) => wordsFor({ name, description });
  assert.deepEqual(wordsFor(BETSY), ['a betsy', 'a red betsy', 'an old red delivery van'], 'nobody knows Betsy, but everybody knows a van');
  assert.deepEqual(wordsFor(LAMP), ['an oil lamp', 'a brass oil lamp'], 'a list of what it is like is no name for it');
  assert.deepEqual(words('Fuel can', 'a red metal can with a black cap'), ['a fuel can', 'a red fuel can', 'a red metal can']);
  assert.deepEqual(words('Red kite', 'A red kite'), ['a red kite']);
  assert.deepEqual([words('The Radio'), words('My old radio', '')], [['a radio'], ['an old radio']]);
});
test('nobody knows who else is in a picture that somebody brought', () => {
  const base = { whole: 'w.png', crop: 'c.png', face: false };
  const scenes = [scene('Moss stands on the hill.', { start: 'blend' }), scene('Moss waves on the hill now.', { start: 'follow' }), scene('Moss sits on a wall.')];
  const p = video([MOSS, BETSY], scenes, { [scenes[0].id]: { pictures: [], clips: [], base } });
  const [first, second, third] = scenes.map((s) => expectedIn(p, s));
  assert.deepEqual([named(first), named(second), named(third)], [null, null, 'Moss'], 'also when a scene carries on from it');
  assert.deepEqual([!!first.alone, !!second.alone], [true, true], 'nobody else had a face in it, so the face can be compared');
  base.face = true;
  assert.equal(expectedIn(p, scenes[0]).alone, null);
  Object.assign(base, { face: false });
  Object.assign(scenes[0], { start: 'mine', visual: 'Moss and Betsy on the hill.' });
  assert.deepEqual([expectedIn(p, scenes[0]).things, expectedIn(p, scenes[0]).alone], [[], null], 'as it is, whatever is in it is right');
  // So the clip is compared with that picture, unless its words bring somebody in, or many.
  const like = (motion, how) => { scenes[0].motion = motion; return expectedIn(p, scenes[0], how).like ?? null; };
  assert.deepEqual([like('Moss waves.'), like('Moss pats a dog.')], [{ first: null, most: 1 }, { first: null, most: 2 }], 'the words say how many there are at least');
  assert.deepEqual(['A dog runs into the picture.', 'Somebody comes in.', 'Moss joins a crowd.', 'Her friends appear.', 'Moss waves at another dog.'].map((m) => like(m)), Array(5).fill(null));
  assert.equal(like('Moss waves.', { still: true }), null, 'in the picture itself nothing is wrong');
  assert.deepEqual([like('My hand opens the door.'), like('I walk over to Moss.'), like('Moss waves in it.')].map((x) => x?.own ?? false), [true, true, false], 'who sees it through their own eyes may have their hands in it');
  assert.equal(third.like, undefined, 'and the app paints this one, so its words say who is there');
  const none = scene('Two old photos.', { start: 'mine' });
  const own = { options: { kind: 'scenes' }, uses: [], scenes: [none], media: { [none.id]: { pictures: [], clips: [], base } } };
  assert.deepEqual([expectedIn(own, none).people, expectedIn(own, none).like], [null, { first: null, most: 0 }], 'also without a library');
});

// ---------- What the app knows about a clip ----------
test('of a clip out of somebody\'s own scene the app knows who should be there, as long as nobody changes what happens', () => {
  const [one, two] = [scene('Moss stands on the left, Betsy behind.', { start: 'mine', motion: 'The character waves.' }), scene('Moss stands there.', { start: 'follow', motion: 'The character walks away from the camera.' })];
  const who = (...all) => all.map(([u, seen]) => ({ profile: u.id, name: u.name, type: u.type, seen }));
  const p = video([MOSS, BETSY, LAMP, ELIAS], [one, two], { [one.id]: { base: { crop: 'base-1.png' } }, [two.id]: {} });
  const knows = (s, all, more = {}) => { p.media[s.id].knows = { who: all, first: `whole-${s.id}.png`, turns: { light: 30, u: 0, v: 0 }, motion: s.motion, key: knownKey(p, s), ...more }; };
  knows(one, who([MOSS, '2'.repeat(11)], [BETSY, '22222222110'], [LAMP, '00000011222']));
  knows(two, who([MOSS, '22222221100'], [ELIAS, '00000001222']), { after: one.id });
  const [first, second] = [one, two].map((s) => expectedIn(p, s));
  assert.deepEqual([named(first), first.things, first.alone.name, first.alone.model.length], ['Moss', ['your Betsy'], 'Moss', 2], 'the lamp is there for too short a time to be looked for');
  assert.deepEqual(first.like, { first: `whole-${one.id}.png`, most: 1, began: 1, stay: [['Moss'], ['Moss'], ['Moss']], sees: [{ began: true, at: [true, true, false] }] });
  assert.deepEqual([second.like.most, second.like.began, second.like.stay, second.alone], [2, 1, [['Moss'], [], []], null], 'who goes away is not missed, and who comes may come');
  p.media[one.id].knows.own = true;
  assert.deepEqual(expectedIn(p, one).like, { ...first.like, own: true });
  delete p.media[one.id].knows.own;
  // What the app itself puts in front of the movement when it makes the clip again changes nothing.
  const still = (motion) => { const was = one.motion; one.motion = motion; const is = [one, two].map((s) => !!knownOf(p, s)); one.motion = was; return is.join(); };
  for (const more of ['Exactly those who are there in the first moment stay in the picture until the last, each of them once.', 'Everybody keeps exactly the same face, colours and clothes as in the first moment.', 'The place and the light stay exactly the same from the first moment to the last.']) assert.equal(still(`${more} The character waves.`), 'true,true', more);
  for (const other of ['The character jumps.', 'A dog barks. The character waves.', 'Elias looks up. The character waves.', 'Somebody comes in. The character waves.', 'Everybody walks away. The character waves.']) assert.equal(still(other), 'false,false', other);
  for (const change of [(s) => { s.durationSec = 4; }, (s) => { s.visual += ' At night.'; }, (s) => { s.direct = { ...s.direct, body: 'leaves' }; }, (s) => { p.media[s.id].base = { crop: 'base-2.png' }; }]) {
    const [s, m] = [structuredClone(one), structuredClone(p.media[one.id])];
    change(one);
    assert.deepEqual([knownOf(p, one), knownOf(p, two)], [null, null], String(change));
    Object.assign(one, s); p.media[one.id] = m;
  }
  assert.ok(knownOf(p, one) && knownOf(p, two));
  p.scenes.reverse();
  assert.deepEqual([!!knownOf(p, one), !!knownOf(p, two)], [true, false], 'a part of a scene needs the part before it');
});
test('a clip is compared with the picture that it began with', () => {
  const being = (who, more = {}) => ({ who, looks: '', where: 'middle', size: 'large', ...more });
  const [bot, man, dog, cat] = [being('robot'), being('man'), being('dog', { where: 'left', looks: 'brown fur' }), being('cat', { where: 'right' })];
  const say = (...all) => ({ living: JSON.stringify(all) });
  const hints = (like, first, ...moments) => hintsFrom({ people: null, things: [], like }, moments.map((m) => say(...m)), '', null, say(...first)).map((h) => `${h.what}: ${h.text} ${h.since}`);
  const known = { most: 1, began: 1, stay: Array(3).fill(['Moss']) };
  assert.deepEqual(hints(known, [bot], [bot], [bot], [bot]), []);
  assert.deepEqual(hints(known, [bot], [bot], [man, man], [bot, man]), ['twice: It sees two living beings, and there should be one. later'], 'whatever it calls them');
  assert.deepEqual(hints(known, [bot], [bot], [bot], [bot, bot]), [], 'one odd moment is not enough');
  assert.deepEqual(hints(known, [bot], [bot], [bot, dog], [bot, dog]), ['stranger: It sees somebody who is not in the scene: dog, brown fur. later']);
  assert.deepEqual(hints(known, [bot], [bot, cat], [bot, dog], [bot]), [], 'somebody that it makes up is another one in the next moment');
  // Next to a fox, a large dog is the same fox once more. Something small and green is easily made up, as in a real scene of a cat: a lizard, then a bird.
  const [fox, large, frog, bird] = [being('fox'), being('dog'), being('lizard', { size: 'small', where: 'left' }), being('bird', { size: 'small', where: 'right' })];
  assert.deepEqual([hints(known, [fox], [fox], [fox, large], [fox, large]).length, hints(known, [fox], [fox], [fox, frog], [fox, bird]), hints(known, [fox], [fox], [fox, bird], [fox, bird]).length], [1, [], 1]);
  assert.deepEqual(hints(known, [bot], [bot], [], []), ['gone: It can\'t find Moss. later']);
  // What it says about the right picture tells how to read the rest.
  assert.deepEqual(hints(known, [], [], [], []), [], 'it takes Moss for a thing');
  assert.deepEqual(hints(known, [bot, man], [bot, man], [man, bot], [man, man]), [], 'somebody is in the background of the photo');
  assert.deepEqual(hints(known, [bot, bot, bot, bot, bot], [bot], [bot], [bot]), [], 'of so many it can\'t name all');
  assert.deepEqual(hintsFrom({ people: null, things: [], like: known }, Array(3).fill(say(bot, bot)), '', null, null), [], 'without that picture there is nothing to compare with');
  // Somebody may come later, and whoever goes away is not missed.
  const [comes, goes] = [{ most: 2, began: 1, stay: Array(3).fill(['Moss']) }, { most: 1, began: 1, stay: [['Moss'], [], []] }];
  assert.deepEqual([hints(comes, [bot], [bot], [bot, man], [bot, man]), hints(comes, [bot], [bot, man, man], [bot, man, man], [bot]).length, hints(goes, [bot], [bot], [], []), hints(goes, [bot], [], [], [])], [[], 1, [], []]);
  assert.deepEqual(whoIsNew({ most: 0, began: 0 }, [], [man].map((b) => ({ ...b, kind: 'person' }))).map((w) => w.text), ['It sees one living being, and there should be nobody.']);
  assert.deepEqual(whoIsNew({ most: 2, began: 2, stay: ['Moss', 'Elias'] }, [{ kind: 'robot' }, { kind: 'person' }], [{ kind: 'robot' }]).map((w) => w.text), ['It sees one living being, and Moss and Elias should be there.']);
  // In a film that is seen through the viewer's own eyes their hands and legs are in the picture, and that is somebody for it, also when it is asked again. These are its own words about
  // pictures of the app, asked on 31 December 2026: it never named a head there, and of everybody else it did.
  const [jacket, legs, hat, driver] = [being('man', { looks: 'brown jacket, pale skin, holding a red container' }), being('person', { looks: 'blue jeans, white shoes, and a green jacket' }), being('man', { looks: 'red beard, blue hat, green plaid shirt, blue jeans' }), being('driver', { looks: 'brown hair, striped orange shirt' })];
  const [mine, nobody] = [{ ...known, own: true }, { most: 0, began: 0, stay: [[], [], []] }];
  assert.deepEqual([hints(nobody, [], [jacket], [legs], [jacket, legs]).length, hints({ ...nobody, own: true }, [], [jacket], [legs], [jacket, legs])], [1, []], 'own hands are nobody else');
  assert.deepEqual([hints({ ...nobody, own: true }, [], [hat], [hat, legs], [jacket, hat]).length, hints({ ...nobody, own: true }, [], [cat], [cat, legs], [cat])], [1, ['stranger: It sees somebody who is not in the scene: cat. later']], 'but somebody who comes is, and an animal');
  assert.deepEqual([hints(mine, [driver], [driver, jacket], [driver], [legs, driver]), hints(mine, [driver, legs], [driver, driver], [driver, driver, jacket], [driver])], [[], ['twice: It sees two living beings, and there should be one. later']]);
  assert.deepEqual([hints(known, [driver], [jacket], [legs], [jacket]), hints(mine, [driver], [jacket], [legs], [jacket])], [[], ['gone: It can\'t find Moss. later']], 'and they don\'t stand in for him when he is gone');
  // Of a picture that somebody brought nobody knows who is in it, only how many it sees.
  assert.deepEqual([hints({ most: 1 }, [dog, dog], [dog, dog], [dog, dog], [dog, dog]), hints({ most: 1 }, [dog], [dog, dog], [dog, dog], [dog]), hints({ most: 1 }, [dog], [], [], [])], [[], ['twice: It sees two living beings, and there should be one. later'], []]);

  // A thing counts as missing where it should be there, and when it was found in the right picture.
  const thing = (sees, began, ...all) => hintsFrom({ people: null, things: ['your Betsy'], like: { most: 0, sees: [sees] } }, all.map((x) => ({ things: [x] })), '', null, { things: [began] }).map((h) => h.text);
  const always = { began: true, at: [true, true, true] };
  assert.deepEqual([thing(always, 'Yes.', 'Yes.', 'No.', 'No.'), thing(always, 'No.', 'No.', 'No.', 'No.'), thing({ began: false, at: [false, true, true] }, 'No.', 'No.', 'No.', 'No.'), thing({ began: true, at: [true, true, false] }, 'Yes.', 'Yes.', 'Yes.', 'No.')],
    [['It can\'t find your Betsy.'], [], ['It can\'t find your Betsy.'], []]);
  // The clothes only count when it called them the same in the right picture.
  const dressed = (began, now) => hintsFrom({ people: [{ name: 'Elias', looks: 'an old man in a blue coat' }], things: [], like: { most: 1, began: 1, stay: [[], [], []] } }, Array(3).fill(say(being('man', { looks: now }))), '', null, say(being('man', { looks: began }))).map((h) => h.what);
  assert.deepEqual([dressed('blue coat', 'red coat'), dressed('red coat', 'red coat'), dressed('blue coat', 'dark blue coat')], [['look'], [], []]);
});
test('without a plan and a library only the words are there', () => {
  const s = scene('A cat sits on the roof.');
  assert.deepEqual([expectedIn({ options: {}, scenes: [s] }, s).loose, named(expectedIn({ options: {}, scenes: [s] }, s))], [true, 'the cat']);
  const planned = { ...s, plan: { who: ['Otto'], things: [{ what: 'a red can', where: 'on the left' }], start: 'Otto sits.', place: '' } };
  const p = { options: {}, scenes: [planned], assets: [{ kind: 'character', name: 'Otto', description: 'a green snail' }] };
  assert.deepEqual([named(expectedIn(p, planned)), expectedIn(p, planned).things, expectedIn(p, planned).walks], ['Otto', ['a red can'], false]);
});
test('somebody of whom nobody said what they are is only counted, and who is only named is not missed', () => {
  const people = who([MOSS], 'Moss waves, and a dog sits beside the bench.').people;
  const seen = (...all) => whoIsWrong(people, all.map((kind) => ({ kind, who: kind }))).map((w) => w.what);
  assert.deepEqual([seen('person', 'dog'), seen('person'), seen('person', 'dog', 'person')], [[], [], ['twice']]);
  const old = who([ELIAS], 'Elias misses his dog.').people;
  assert.deepEqual(whoIsWrong(old, [{ kind: 'person', who: 'man' }]), [], 'the dog is not there, and that is the story');
  assert.deepEqual(whoIsWrong(old, [{ kind: 'dog', who: 'dog' }]).map((w) => w.text), ['It can\'t find Elias.']);
  // The clothes that somebody wrote down for their own character count.
  const coat = (looks) => hintsFrom(who([ELIAS], 'Elias stands there.'), Array(3).fill({ living: JSON.stringify([{ who: 'man', looks }]) })).map((h) => h.what);
  assert.deepEqual([coat('grey hair, blue coat'), coat('grey hair, red coat')], [[], ['look']]);
});

// ---------- What a number means for a picture that somebody gave ----------
test('a picture that is drawn in another way than the video makes nobody somebody else', () => {
  const face = (faces, given = true) => readNumbers({ by: ['faces'], model: true, given, faces }, { who: 'Moss' }).find((r) => r.what === 'face');
  assert.equal(face({ face: 0.2, looks: 0.4, first: 0.2, fits: 0.5 }).state, 'unsure', 'in no scene they look like the picture');
  assert.match(face({ face: 0.2, looks: 0.4, first: 0.2, fits: null }).text, /^Moss looks different here than in your picture\. The app can't tell whether/);
  assert.equal(face({ face: 0.2, looks: 0.4, first: 0.2, fits: 1.1 }).state, 'found', 'in another scene they do');
  assert.equal(face({ face: 0.2, looks: 0.4, first: 0.2 }, false).state, 'found', 'the app draws its own clean pictures in the style of the video');
  assert.equal(face({ face: 0.4, looks: 0.7, first: 0.4, usual: 0.6, fits: 1.2 }).by, 'less');
});

// ---------- From beginning to end ----------
const picture = (colour) => { const file = path.join(dir, `p-${colour}.png`); const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=${colour}:s=400x400`, '-frames:v', '1', file], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return fs.readFileSync(file); };
async function profile(type, name, description, colour) {
  const { body } = await call('POST', '/api/library', { type, name, description });
  assert.equal((await call('POST', `/api/library/${body.id}/pictures`, picture(colour), 'image/png')).status, 201);
  return body.id;
}
test('the app looks for somebody\'s own things in a scene, but only when it knows them from their picture', async () => {
  await profile('character', 'Moss', 'green wool, a red cap and a yellow scarf', 'green');
  await profile('vehicle', 'Betsy', 'An old red delivery van', 'red');
  await profile('prop', 'Oil lamp', '', 'orange');
  const id = (await call('POST', '/api/projects', { idea: 'I find Moss at the bus stop, with Betsy and the Oil lamp', mode: 'scenes', setup: { seconds: 20 }, options: { kind: 'scenes', voice: '' }, then: 'video' })).body.id;
  let { run, p } = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(p.uses.map((u) => u.name).sort(), ['Betsy', 'Moss', 'Oil lamp']);
  const moss = { who: 'gnome', looks: 'green wool, red cap', where: 'middle', size: 'large' };
  const dog = { who: 'dog', looks: 'brown fur', where: 'left', size: 'small' };
  tools.setEyes([{ living: [moss], things: ['No.'] }, { living: [moss], things: ['No.'] }, { living: [moss, dog], things: [] }, { living: [moss, moss], things: [] }], { own: { 'Can you see an old red delivery van in this picture? Answer with one word, yes or no.': 'No.' } });
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'look' })).status, 202);
  ({ run, p } = await finished(id));
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(p.review.scenes.map((s) => s.hints.map((h) => h.text)), [[], ['It can\'t find your Oil lamp.'], [], ['It sees 2 living beings, and there should be 1.']]);
  const [job] = tools.looked();
  assert.deepEqual(job.looks.filter((l) => l.id.startsWith('own')).map((l) => l.asks[0].text), ['Can you see an old red delivery van in this picture? Answer with one word, yes or no.', 'Can you see an oil lamp in this picture? Answer with one word, yes or no.']);
  assert.ok(p.review.scenes.every((s) => s.state === 'open'), 'a hint decides nothing');
  assert.deepEqual(p.review.scenes[0].close, ['There is exactly one Moss, and nobody else.', 'Moss and Betsy look the same as in your pictures.']);
});

test('what the measuring is told about them', async () => {
  const [p] = store.listProjects().map((x) => store.getProject(x.id));
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  fs.writeFileSync(narratorPython(), '#!/bin/sh\n', { mode: 0o755 });
  try {
    const [one, two, three] = unmeasured(p);
    assert.deepEqual([one.who, one.given, one.model.length, one.feet, one.things], ['Moss', true, 1, true, ['your Betsy']]);
    assert.deepEqual([two.own['your Oil lamp'].says, two.own['your Oil lamp'].seen], [['an oil lamp'], 0]);
    // Where the tool found it once, the words for it are good ones.
    p.media[p.scenes[2].id].clips[0].sight = { by: [], things: { 'your Oil lamp': [0.1, 0.44] } };
    assert.equal(unmeasured(p)[1].own['your Oil lamp'].seen, 0.44);
    assert.equal(three.model, undefined);
    assert.deepEqual([one.first, one.should], [undefined, undefined], 'the app painted this one, so the words say who is there');
  } finally { fs.rmSync(narratorPython()); }
});

// The real program with a stand-in for the network: something with a name that it doesn't know is left out.
test('the program only misses a thing that it can find somewhere', () => {
  const python = `
import json, sys
sys.path.insert(0, ${JSON.stringify(path.join(here, '..', 'scripts', 'sight'))})
import things
def pictures(ffmpeg, file, at=None):
    if file == "broken":
        raise ValueError("no picture")
    return [(0, file)]
things.pictures = pictures
FITS = {("betsy", "an old red van"): 0.6, ("one", "a betsy"): 0.01, ("one", "a wug"): 0.1, ("two", "a red can"): 0.5, ("three", "a lamp"): 0.4}
class Finder:
    def find(self, image, names):
        return [(FITS.get((image, n), 0), None) for n in names]
own = {"your Betsy": {"says": ["a betsy", "an old red van"], "picture": "betsy"}, "your Wug": {"says": ["a wug"], "picture": "wug"},
       "your Lamp": {"says": ["a lamp"], "picture": "lamp"}, "your Hat": {"says": ["a hat"], "picture": "hat", "seen": 0.5}}
clips = [{"id": 1, "file": "one", "seconds": 4, "things": ["your Betsy", "your Wug"]}, {"id": 2, "file": "two", "still": True, "things": ["a red can"]},
         {"id": 3, "file": "three", "seconds": 4, "things": ["your Lamp", "your Hat"]}, {"id": 4, "file": "one", "seconds": 4, "things": ["your Lamp"]}, {"id": 5, "file": "broken", "still": True, "things": ["a map"]}]
for clip, told in things.look(Finder(), "", clips, [0.5], own):
    print(clip, json.dumps(told))
`;
  const r = spawnSync('python3', ['-c', python], { encoding: 'utf8' });
  if (/No module named/.test(r.stderr)) return; // this computer has no OpenCV
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n'), [
    '2 {"found": [[0.5]]}',
    '5 {"failed": "no picture"}',
    '1 {"found": [[0.01], null]}', // Betsy is known from her own picture, so she is missing. Nobody can say what a wug is
    '3 {"found": [[0.4], [0]]}', // the hat was found in another scene before
    '4 {"found": [[0]]}', // and the lamp in the scene before this one
  ]);
});

// Somebody's own pictures show nobody else, so a drawn face of which the finder is not so sure counts as well.
const cleanPicture = `
import json, sys
sys.path.insert(0, ${JSON.stringify(path.join(here, '..', 'scripts', 'sight'))})
import numpy as np
import faces
faces.pictures = lambda ffmpeg, file, at=None: [(0, file)]
faces.chest = lambda image, face: None
# Where it finds a face in each picture: how wide, how sure, and whether somebody looks at the camera.
FOUND = {"front": (100, 0.6, True), "large": (150, 0.55, True), "side": (300, 0.95, False), "unsure": (400, 0.45, True), "tiny": (30, 0.9, True)}
class Eyes:
    def find(self, image, least=0.6):
        wide, sure, _ = FOUND[image]
        return [np.array([5.0, 5.0, wide, wide, *[0.0] * 10, sure])] if sure >= least else []
    def who(self, image, face):
        return image if FOUND[image][2] else None
    like = lambda self, image, face: image
def seen(files):
    clean = faces.clean_picture(Eyes(), "", files)
    return clean and [clean["like"], clean["who"]]
print(json.dumps([seen(["side", "front", "large", "unsure", "tiny"]), seen(["side", "unsure"]), seen(["front"]), seen("front"), seen("side"), seen([])]))
`;
test('of several pictures that somebody gave, the one that looks at the camera and is the largest counts', () => {
  const r = spawnSync('python3', ['-c', cleanPicture], { encoding: 'utf8' });
  if (/No module named/.test(r.stderr)) return; // this computer has no OpenCV
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), [['large', 'large'], ['side', null], ['front', 'front'], null, ['side', null], null], 'a clean picture that the app has painted itself needs a face that is sure');
});
test('Gemma is shown the largest head out of those pictures', async () => {
  const [at, frame, small, large] = ['heads', 'frame', 'small', 'large'].map((name) => path.join(dir, name === 'heads' ? name : `${name}.png`));
  fs.mkdirSync(at, { recursive: true });
  for (const file of [frame, small, large]) fs.writeFileSync(file, picture('green'));
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  fs.writeFileSync(narratorPython(), `#!/usr/bin/env node
let job = '';
process.stdin.on('data', (d) => { job += d; }).on('end', () => { job = JSON.parse(job); console.log(JSON.stringify(job.pictures.map((p) => [{ x: 0.3, y: 0.3, w: /large/.test(p) ? 0.3 : 0.2, h: /large/.test(p) ? 0.3 : 0.2, sure: /frame/.test(p) ? 0.9 : 0.55 }].filter((f) => f.sure >= job.least)))); });
`, { mode: 0o755 });
  try {
    const shown = async (model) => {
      const looks = [{ id: '0 0', pictures: [frame], asks: [] }];
      const scenes = [{ model, left: 1 }];
      await addFaces(scenes, looks, at);
      return { left: scenes[0].left, heads: looks.slice(1).map((l) => [l.id, l.pictures.length]) };
    };
    assert.deepEqual(await shown([small, large]), { left: 2, heads: [['0 face', 2]] });
    assert.deepEqual(await shown(small), { left: 1, heads: [] }, 'one clean picture of the app has to show a face that is sure');
  } finally { fs.rmSync(narratorPython()); }
});
