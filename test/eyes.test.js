// The second pair of eyes: Gemma says what it sees, the app compares that with the plan, and what comes out is a hint for a person and
// never more. Nothing is kept, rejected or made again because of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, 'no');
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { dressedWrong, hintsFrom, kindOf, readLiving, whoIsWrong } = await import('../src/eyes.js');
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
  assert.deepEqual(['a cat', 'kitten', 'man', 'an old woman', 'a man with a dog', 'flower'].map(kindOf), ['cat', 'cat', 'person', 'person', 'person', null]);
  assert.deepEqual(readLiving('```json\n[{"who": "cat", "looks": "orange fur", "where": "left", "size": "large"}]\n```').map((b) => [b.kind, b.looks]), [['cat', 'orange fur']]);
  assert.equal(readLiving('[{"who": "cat", "looks": "orange"}, {"who": "man", "looks": "blue co').length, 1, 'an answer that was cut off');
  assert.deepEqual(readLiving('[{"who": "cat"}, {"who": "flowers"}, {"who": "portrait of a man"}, {"who": "man", "size": "tiny"}]').map((b) => b.who), ['cat'], 'things, pictures and dots are nobody');
  assert.deepEqual(readLiving('[]'), []);
  assert.equal(readLiving('I see a cat.'), null);
});

test('what it says is compared with the plan', () => {
  const who = (...seen) => whoIsWrong(CAT, seen.map((b) => ({ ...b, kind: kindOf(b.who) })))?.what ?? null;
  assert.equal(who(being('cat')), null);
  assert.equal(who(being('cat'), being('kitten')), 'twice');
  assert.equal(who(being('cat'), being('man')), 'stranger');
  assert.equal(who(being('man')), 'stranger', 'somebody else instead of the cat');
  assert.equal(who(), 'gone');
  assert.equal(whoIsWrong([], []), null);
  assert.equal(whoIsWrong([{ name: 'Otto', looks: 'a tiny green snail' }, { name: 'Pim', looks: 'a snail with a red shell' }], [being('snail'), being('snail')].map((b) => ({ ...b, kind: 'snail' }))), null);
  // Only what both of them name in other colours counts as other clothes.
  const boy = { name: 'the boy', looks: 'a bald boy in a teal hoodie and black trousers' };
  const worn = (looks) => !!dressedWrong(boy, [{ kind: 'person', who: 'boy', looks }]);
  assert.deepEqual([worn('green hoodie, black pants'), worn('red jacket, black pants'), worn('a funny face'), worn('hoodie')], [false, true, false, false]);
});

test('one odd moment is not enough for a hint, most of them are', () => {
  const [one, two] = [says(being('cat', 'orange fur')), says(being('cat', 'orange fur'), being('cat', 'orange fur'))];
  const hints = (...living) => hintsFrom({ people: CAT, things: [] }, living.map((l) => ({ living: l, things: [] }))).map((h) => h.what);
  assert.deepEqual(hints(two, one, one), []);
  assert.deepEqual(hints(two, one, two), ['twice']);
  assert.deepEqual(hints(two, 'no idea', 'no idea'), ['twice'], 'what could not be read does not count');
  assert.deepEqual(hints('?', '?', '?'), []);
  assert.deepEqual(hintsFrom({ people: null, things: ['a red can'] }, [['no'], ['No.'], ['yes']].map((things) => ({ things }))).map((h) => h.text), ['It can\'t find a red can.']);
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
  tools.setEyes([{ living: [otto], things: ['no'] }, { living: [otto, otto], things: [] }, { living: [otto], things: [] }, { living: [otto, being('man', 'grey suit')], things: [] }]);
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
  assert.ok(job.there.every((size) => size > 100));
  assert.ok(!JSON.stringify(job.looks.map((l) => l.asks[0])).includes('snail'), 'it is not told who should be there, because it likes to agree');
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

test('what the page draws itself needs no second pair of eyes', async () => {
  const { body: p } = await call('POST', '/api/projects', { idea: 'In this town, the moon has to be switched on by hand, and today it is your turn', mode: 'town', options: { look: 'town' } });
  assert.equal((await call('GET', `/api/projects/${p.id}`)).body.review.eyes, undefined);
});
