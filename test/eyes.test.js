// The second pair of eyes: Gemma says what it sees, the app compares that with the plan, and what comes out is a hint for a person and
// never more. Nothing is kept, rejected or made again because of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, 'no');
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { dressedWrong, hintsFrom, readLiving, whoIsWrong } = await import('../src/eyes.js');
const { kindOf } = await import('../src/living.js');
const { narratorPython } = await import('../src/local.js');
const { eyesSoFar } = await import('../src/record.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); });
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body) => { const res = await fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: res.status, body: await res.json() }; };
const runOf = async (id) => (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
async function finished(id) {
  for (;;) {
    const run = await runOf(id);
    if (!['queued', 'running'].includes(run.status)) return { run, p: (await call('GET', `/api/projects/${id}`)).body };
    await new Promise((r) => setTimeout(r, 40));
  }
}

const CAT = [{ name: 'the cat', looks: 'an orange clay cat with a white chest and a brown bow tie' }];
const being = (who, looks = '', size = 'large') => ({ who, looks, where: 'middle', size });
const says = (...beings) => JSON.stringify(beings);

test('what a small model says about a picture is read, however it writes it', () => {
  assert.deepEqual(['a cat', 'kitten', 'beaver', 'man', 'an old woman', 'a man with a dog', 'flower', 'a round baker with an apron', 'my sister, twelve', 'a fluffy dog who is the mayor', 'a guard dog', 'a cat lady'].map(kindOf), ['cat', 'cat', 'wild', 'person', 'person', 'person', null, 'person', 'person', 'dog', 'dog', 'person']);
  assert.deepEqual(readLiving('```json\n[{"who": "cat", "looks": "orange fur", "where": "left", "size": "large"}]\n```').map((b) => [b.kind, b.looks]), [['cat', 'orange fur']]);
  assert.equal(readLiving('[{"who": "cat", "looks": "orange"}, {"who": "man", "looks": "blue co').length, 1, 'an answer that was cut off');
  assert.deepEqual(readLiving('[{"who": "cat"}, {"who": "flowers"}, {"who": "portrait of a man"}, {"who": "man", "size": "tiny"}]').map((b) => b.who), ['cat'], 'things, pictures and dots are nobody');
  assert.deepEqual(readLiving('[{"who": "person\'s hand", "looks": "green sleeve"}, {"who": "human legs", "looks": "blue jeans"}, {"who": "robot"}]').map((b) => b.who), ['robot'], 'the viewer\'s own hands and legs are nobody else');
  assert.deepEqual(readLiving('[{"who": "cat", "looks": "orange fur"}, {"who": "animal", "looks": "green grass"}, {"who": "creature", "looks": "Tall, dry grass."}, {"who": "horse", "looks": "brown, in the grass"}, {"who": "man", "looks": "straw hat"}]', { animal: 'Yes.' }).map((b) => b.who), ['cat', 'horse', 'man'], 'what only grows there is no animal');
  assert.deepEqual(readLiving('[{"who": "cat", "looks": "orange fur"}, {"who": "man", "looks": "dark hair, formal attire, portrait"}, {"who": "boy", "looks": "black-framed glasses"}]').map((b) => b.who), ['cat', 'boy'], 'somebody on the wall is nobody');
  assert.deepEqual(readLiving('[{"who": "cat"}, {"who": "A dog"}, {"who": "man"}]', { cat: 'Yes.', dog: 'No.' }).map((b) => b.who), ['cat', 'man'], 'asked for the dog alone, it says that there is none');
  assert.deepEqual(readLiving('[]'), []);
  assert.equal(readLiving('I see a cat.'), null);
});

test('what it says is compared with the plan', () => {
  const who = (...seen) => whoIsWrong(CAT, seen.map((b) => ({ ...b, kind: kindOf(b.who) }))).map((w) => w.what).join();
  assert.equal(who(being('cat')), '');
  assert.equal(who(being('cat'), being('kitten')), 'twice');
  assert.equal(who(being('cat'), being('man')), 'stranger');
  assert.equal(who(being('man')), 'stranger,gone', 'somebody else instead of the cat');
  assert.equal(who(), 'gone');
  assert.deepEqual(whoIsWrong([], []), []);
  assert.deepEqual(whoIsWrong([{ name: 'Otto', looks: 'a tiny green snail' }, { name: 'Pim', looks: 'a snail with a red shell' }], [being('snail'), being('snail')].map((b) => ({ ...b, kind: 'snail' }))), []);
  // Only what both of them name in other colours counts as other clothes.
  const boy = { name: 'the boy', looks: 'a bald boy in a teal hoodie and black trousers' };
  const worn = (looks) => !!dressedWrong(boy, [{ kind: 'person', who: 'boy', looks }]);
  assert.deepEqual([worn('green hoodie, black pants'), worn('red jacket, black pants'), worn('a funny face'), worn('hoodie'), worn('green hoodie, trousers, brown hair'), worn('turquoise hoodie, dark blue trousers')], [false, true, false, false, false, false], 'a colour belongs to what comes right after it, and its neighbours count as the same');
});

test('one odd moment is not enough for a hint, most of them are', () => {
  const [one, two] = [says(being('cat', 'orange fur')), says(being('cat', 'orange fur'), being('cat', 'orange fur'))];
  const hints = (...living) => hintsFrom({ people: CAT, things: [] }, living.map((l) => ({ living: l, things: [] }))).map((h) => h.what);
  assert.deepEqual(hints(two, one, one), []);
  assert.deepEqual(hints(two, one, two), ['twice']);
  assert.deepEqual(hints(two, 'no idea', 'no idea'), ['twice'], 'what could not be read does not count');
  assert.deepEqual(hints('?', '?', '?'), []);
  const beside = (who, where) => says(being('cat', 'orange fur'), { ...being(who, 'brown fur', 'small'), where });
  assert.deepEqual(hints(beside('dog', 'left'), beside('mouse', 'right'), one), [], 'somebody else in every moment is made up');
  assert.deepEqual(hints(beside('dog', 'left'), beside('man', 'left'), one), []);
  assert.deepEqual(hints(beside('dog', 'left'), one, beside('puppy', 'right')), ['stranger']);
  assert.deepEqual(hints(beside('dog', 'left'), one, beside('beaver', 'left')), ['stranger'], 'an animal is easily taken for another one');
  const face = (answer, ...living) => hintsFrom({ people: CAT, things: [] }, living.map((l) => ({ living: l, things: [] })), answer).map((h) => h.what);
  assert.deepEqual([face('No.', one, one, one), face('Yes.', one, one, one), face('I can not tell.', one, one, one), face('No.', two, two, one)], [['face'], [], [], ['twice']], 'with two of them, nobody knows whose face it was');
  assert.deepEqual(hintsFrom({ people: null, things: ['a red can'] }, [['no'], ['No.'], ['yes']].map((things) => ({ things }))).map((h) => h.text), ['It can\'t find a red can.']);
  // It says yes easily. How much likelier yes was than no counts more than its word.
  const sure = (...more) => hintsFrom({ people: null, things: ['a red can'] }, more.map((x) => ({ things: ['Yes.'], more: [x] }))).length;
  assert.deepEqual([sure(-2, -1, 3), sure(2, 1, -3), sure(null, null, null)], [1, 0, 0]);
});

const shot = (line, picture, scene = {}) => ({ line, picture, motion: 'Otto stretches his neck.', scene: { who: ['Otto'], things: [], ...scene } });
const SNAIL = {
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the finish line first' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: [
    shot('Nobody had told Otto that the race ended four hours ago.', 'Otto sits on the hill.', { things: [{ what: 'a blue flag', where: 'next to the path' }] }),
    shot('But the broom man is already rolling up the finish line.', 'Otto looks at the white line.'),
    shot('So Otto lets go, crashes into the prizes and wears the cup.', 'Otto wears a gold cup.'),
    shot('Otto crosses it first, backwards, and the winner calls it a tie.', 'Otto lies on the white line.'),
  ],
};
const otto = being('snail', 'green body, yellow shell');
let id;
let scenes;

test('it looks at every scene once, and only says what seems odd to it', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  id = (await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'video' })).body.id;
  let { p } = await finished(id);
  scenes = p.scenes.map((s) => s.id);
  assert.equal(p.review.eyes.left, 4);
  assert.ok(p.review.eyes.minutes >= 1);
  assert.deepEqual(p.review.scenes.map((s) => s.hints), [null, null, null, null]);
  tools.setEyes([{ living: [otto, being('dog', 'brown fur', 'small')], sure: { snail: 'Yes.', dog: 'No.' }, things: ['no'] }, { living: [otto, otto], things: [] }, { living: [otto], things: [] }, { living: [otto, being('man', 'grey suit')], things: [] }]);
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'look' })).status, 202);
  const end = await finished(id);
  assert.equal(end.run.status, 'done', end.run.error);
  ({ p } = end);
  assert.deepEqual(p.review.scenes.map((s) => s.hints.map((h) => h.id)), [['twice'], ['twice'], [], ['twice']]);
  assert.match(p.review.scenes[0].hints[0].text, /can't find a blue flag/);
  assert.match(p.review.scenes[1].hints[0].text, /sees two snails, and there should be one snail/);
  assert.match(p.review.scenes[3].hints[0].text, /not in the plan: man, grey suit/);
  assert.deepEqual(p.review.scenes.map((s) => s.state), ['open', 'open', 'open', 'open'], 'a hint decides nothing');
  assert.equal(p.review.counts.wrong, 0);
  const [job] = tools.looked();
  assert.equal(job.looks.length, 12, 'three moments of every clip');
  assert.ok(job.there.every(([width, height]) => width > 100 && height > 100));
  assert.ok(!JSON.stringify(job.looks.map((l) => l.asks[0])).includes('snail'), 'it is not told who should be there, because it likes to agree');
  assert.ok(job.looks[0].asks[0].each.includes('{who}'), 'it is asked for everybody in its list again');
  assert.equal(p.review.eyes.left, 0);
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'look' })).status, 409);
});

test('how often it was right is counted from what a person says', async () => {
  const say = async (n, body) => { const { status, body: p } = await call('POST', `/api/projects/${id}/review`, { sceneId: scenes[n], ...body }); assert.equal(status, 200, p.error); return p; };
  await say(0, { state: 'kept' }); // the flag is there after all
  await say(1, { state: 'wrong', mistakes: ['twice'] });
  await say(2, { state: 'wrong', mistakes: ['look'] });
  const p = await say(3, { state: 'wrong', mistakes: ['move'] });
  assert.deepEqual(p.review.eyes.soFar.twice, { right: 1, false: 2, missed: 0, clean: 1 });
  assert.deepEqual(p.review.eyes.soFar.look, { right: 0, false: 0, missed: 1, clean: 3 });
  // Whoever changes their mind counts once.
  await say(3, { state: 'wrong', mistakes: ['twice'] });
  assert.deepEqual(eyesSoFar().twice, { right: 2, false: 1, missed: 0, clean: 1 });
});

test('the face of a person who is there alone is compared with the one in the clean picture', async () => {
  tools.setAnswer(JSON.stringify({ ...SNAIL, title: 'A Boy Runs' }).replace(/a tiny green snail[^"]*/, 'a small boy with red curls, a yellow raincoat and a blue headband'));
  const boys = (await call('POST', '/api/projects', { idea: 'A boy wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'video' })).body.id;
  await finished(boys);
  // The face finder sees a wheel in every picture. It sees no face in the second scene, and none in the last moment of the others.
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  fs.writeFileSync(narratorPython(), `#!/usr/bin/env node
const face = { x: 0.4, y: 0.2, w: 0.2, h: 0.1, sure: 0.9 };
const wheel = { x: 0.5, y: 0.5, w: 0.4, h: 0.3, sure: 0.8 };
let job = '';
process.stdin.on('data', (d) => { job += d; }).on('end', () => console.log(JSON.stringify(JSON.parse(job).pictures.map((p) => (/(1-.|-2).png$/.test(p) ? [wheel] : [wheel, face])))));
`, { mode: 0o755 });
  try {
    const boy = being('boy', 'red hair, yellow raincoat');
    tools.setEyes([{ living: [boy], things: ['yes'], face: 'No.' }, { living: [boy], things: [], face: 'No.' }, { living: [boy], things: [] }, { living: [boy, boy], things: [], face: 'No.' }]);
    await call('POST', `/api/projects/${boys}/runs`, { kind: 'look' });
    const { run, p } = await finished(boys);
    assert.equal(run.status, 'done', run.error);
    assert.deepEqual(p.review.scenes.map((s) => s.hints.map((h) => h.text)), [['It thinks that Otto has another face here.'], [], [], ['It sees two people, and there should be one person.']]);
    assert.equal(p.review.scenes[0].hints[0].id, 'look');
    const job = tools.looked().at(-1);
    const sizes = Object.fromEntries(job.looks.flatMap((l) => l.pictures).map((file, n) => [file, job.there[n]]));
    const faces = job.looks.filter((l) => l.asks[0].id === 'face');
    assert.deepEqual(faces.map((l) => l.id), ['0 face', '2 face', '3 face']);
    assert.equal(new Set(faces.map((l) => l.pictures[0])).size, 1, 'always next to the same clean picture');
    assert.ok(faces.every((l) => l.pictures.length === 2 && l.pictures.every((file) => sizes[file][0] === 640 && Math.abs(sizes[file][1] - 640) < 12)), 'only the head, as large as it gets');
  } finally {
    fs.rmSync(narratorPython());
  }
});

test('stopped in the middle, it knows what it saw and goes on from there', async () => {
  tools.setAnswer(JSON.stringify({ ...SNAIL, title: 'Another Race' }));
  const other = (await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'video' })).body.id;
  await finished(other);
  tools.setEyes(Array(4).fill({ living: [otto], things: ['yes'] }), { stops: 2 });
  await call('POST', `/api/projects/${other}/runs`, { kind: 'look' });
  for (;;) { const p = (await call('GET', `/api/projects/${other}`)).body; if (p.review.eyes.left === 2) break; await new Promise((r) => setTimeout(r, 40)); }
  await call('POST', `/api/projects/${other}/stop`);
  let end = await finished(other);
  assert.equal(end.run.status, 'stopped');
  assert.deepEqual(end.p.review.scenes.map((s) => s.hints), [[], [], null, null]);
  tools.setEyes(Array(2).fill({ living: [otto], things: [] }), { fails: 1 });
  await call('POST', `/api/projects/${other}/runs`, { kind: 'look' });
  end = await finished(other);
  assert.equal(end.run.status, 'failed');
  assert.match(end.run.error, /Gemma could not look: not enough memory/);
  assert.equal(end.p.review.eyes.left, 1);
});

const until = async (project, is) => { for (;;) { const p = (await call('GET', `/api/projects/${project}`)).body; if (is(p.review)) return p; await new Promise((r) => setTimeout(r, 40)); } };
const make = async (title) => {
  tools.setAnswer(JSON.stringify({ ...SNAIL, title }));
  return (await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'video' })).body.id;
};
test('after a video is finished it looks by itself, locks nothing, and makes room for whatever somebody starts', async () => {
  process.env.NOSTALGIA_CALM = '0';
  try {
    // It gets stuck at the third scene, so there is time to do something else.
    tools.setEyes(Array(4).fill({ living: [otto, otto], things: ['yes'] }), { stops: 2 });
    const first = await make('A Third Race');
    let p = await until(first, (r) => r.scenes.length && r.eyes?.now?.done === 2);
    assert.deepEqual(p.review.scenes.map((s) => s.hints?.length ?? null), [1, 1, null, null]);
    assert.deepEqual((await call('GET', '/api/status')).body.looking, { projectId: first, done: 2, total: 4 });
    assert.equal((await runOf(first)).status, 'done', 'the video is finished, and nobody waits for Gemma');
    assert.equal((await call('POST', `/api/projects/${first}/review`, { sceneId: p.scenes[0].id, state: 'kept' })).status, 200);
    // Something else is started, on this video or on another one. It begins at once, and Gemma goes on when that is done.
    const jobs = tools.looked().length;
    tools.setEyes(Array(2).fill({ living: [otto], things: ['yes'] }));
    assert.equal((await call('POST', `/api/projects/${first}/runs`, { kind: 'join' })).status, 202);
    assert.equal((await finished(first)).run.status, 'done');
    p = await until(first, (r) => r.eyes.left === 0 && !r.eyes.now);
    assert.deepEqual(p.review.scenes.map((s) => s.hints.length), [1, 1, 0, 0]);
    assert.equal(p.review.scenes[0].state, 'kept', 'what somebody said meanwhile stays');
    assert.equal(tools.looked().length, jobs + 1, 'only the two scenes that were missing');
    // Deleted while it looks.
    tools.setEyes(Array(4).fill({ living: [otto], things: ['yes'] }), { slow: 0.3 });
    const second = await make('A Fourth Race');
    await until(second, (r) => r.eyes?.now?.done === 1);
    assert.equal((await call('DELETE', `/api/projects/${second}`, {})).status, 200);
    while ((await call('GET', '/api/status')).body.looking) await new Promise((r) => setTimeout(r, 40));
  } finally {
    delete process.env.NOSTALGIA_CALM;
  }
});

test('the emergency stop of the Autopilot ends the look, too, and nothing looks again by itself', async () => {
  process.env.NOSTALGIA_CALM = '0';
  try {
    // It gets stuck at the third scene, so it is at work when somebody presses.
    tools.setEyes(Array(4).fill({ living: [otto], things: ['yes'] }), { stops: 2 });
    const id = await make('A Fifth Race');
    await until(id, (r) => r.eyes?.now?.done === 2);
    assert.equal((await call('POST', '/api/autopilot/emergency', {})).status, 200);
    assert.ok(!(await call('GET', '/api/status')).body.looking);
    tools.setEyes(Array(2).fill({ living: [otto], things: ['yes'] }));
    const jobs = tools.looked().length;
    await new Promise((r) => setTimeout(r, 400));
    const { eyes } = (await call('GET', `/api/projects/${id}`)).body.review;
    assert.deepEqual([eyes.left, eyes.now ?? null, tools.looked().length], [2, null, jobs]);
    // The button is still there.
    assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'look' })).status, 202);
    assert.equal((await finished(id)).run.status, 'done');
    assert.equal((await call('GET', `/api/projects/${id}`)).body.review.eyes.left, 0);
  } finally {
    delete process.env.NOSTALGIA_CALM;
  }
});

test('what the page draws itself needs no second pair of eyes', async () => {
  const { body: p } = await call('POST', '/api/projects', { idea: 'In this town, the moon has to be switched on by hand, and today it is your turn', mode: 'town', options: { look: 'town' } });
  assert.equal((await call('GET', `/api/projects/${p.id}`)).body.review.eyes, undefined);
});
