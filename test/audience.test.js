// Learning from real viewers is switched off. What is tried out here is only its arithmetic, with made-up numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as audience from '../src/autopilot/audience.js';

const { apart, atShare, chanceAbove, checkShares, nextSort, outcomes, pickOne, planNext, PLATFORMS, pointsAndViewers, SHARES, whatIsKnown } = audience;
// The same numbers in every run.
const chanceFrom = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const bell = (chance) => Math.sqrt(-2 * Math.log(1 - chance())) * Math.cos(2 * Math.PI * chance());
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);
const day = (n) => new Date(Date.UTC(2027, 0, 1) + n * 86400000).toISOString();
// Made-up posts of one account, one a day. good: how much better than usual this one is.
const post = (n, { arm = { mode: 'cartoon' }, platform = 'shorts', good = 1, usual = 1000, days = 7, account = 'one', kept = 60 } = {}) => ({ id: `${platform}${n}`, platform, account, at: day(n), days, arm, numbers: { views: Math.round(usual * good), kept: Math.min(100, kept * good ** 0.3), likes: Math.round(usual * good * 0.04 * good ** 0.5) } });

test('it is switched off: no other file of the app uses it, and it can not reach anything', () => {
  assert.equal(audience.ON, false);
  const root = path.join(import.meta.dirname, '..');
  const files = ['server.js', ...fs.readdirSync(path.join(root, 'src'), { recursive: true }).map((f) => path.join('src', f)), ...fs.readdirSync(path.join(root, 'public')).map((f) => path.join('public', f))].filter((f) => f.endsWith('.js'));
  assert.ok(files.length > 60);
  assert.deepEqual(files.filter((f) => !f.endsWith('audience.js') && /audience\.js/.test(fs.readFileSync(path.join(root, f), 'utf8'))), []);
  const code = fs.readFileSync(path.join(root, 'src/autopilot/audience.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /fetch|https?:|node:|import\(/, 'only arithmetic');
  assert.deepEqual(Object.keys(PLATFORMS), ['shorts', 'youtube', 'reels', 'tiktok']);
});

test('a video is held against what is usual for its account and its platform, so big numbers of one platform mean nothing', () => {
  const both = [...Array.from({ length: 12 }, (_, n) => post(n, { good: n === 6 ? 3 : 1 })), ...Array.from({ length: 12 }, (_, n) => post(n, { platform: 'tiktok', usual: 40000, good: n === 6 ? 3 : 1 }))];
  const seen = outcomes(both);
  const [shorts, tiktok] = ['shorts6', 'tiktok6'].map((id) => seen.find((o) => o.id === id));
  near(shorts.did, tiktok.did, 0.001);
  assert.ok(shorts.did > 0.75 && shorts.did < 1);
  near(seen.find((o) => o.id === 'tiktok2').did, 0.5, 0.001);
  // Too young, or too few others to know what is usual.
  assert.equal(outcomes([post(1, { days: 2 })]).length, 0);
  assert.match(outcomes([post(1), post(2), post(3)])[0].why, /too few to know/);
});

test('an account that grows does not make the newer ways look better, and one hit does not decide', () => {
  const growing = outcomes(Array.from({ length: 60 }, (_, n) => post(n, { usual: 200 * 1.06 ** n, arm: { mode: n < 30 ? 'cartoon' : 'pov' } })));
  const mean = (mode) => { const some = growing.filter((o) => o.arm.mode === mode); return some.reduce((s, o) => s + o.did, 0) / some.length; };
  near(mean('cartoon'), mean('pov'), 0.06);
  const chance = chanceFrom(5);
  const lucky = Array.from({ length: 40 }, (_, n) => post(n, { arm: { mode: n % 5 ? 'cartoon' : 'town' }, good: n === 20 ? 400 : (n % 5 ? 1 : 0.6) * 2 ** (bell(chance) * 0.4) }));
  const seen = outcomes(lucky);
  assert.equal(seen.find((o) => o.id === 'shorts20').hit, true);
  const town = whatIsKnown(seen, 'shorts').find((x) => x.key === 'town');
  assert.notEqual(town.state, 'proven', 'eight videos, one of them with 400 times the usual views');
  assert.ok(town.share < 0.6);
});

test('it is called proven only with enough videos, and every number comes with how sure it is', () => {
  near(chanceAbove(8, 2, 0.5), 1 - 10 / 512, 0.002); // worked out by hand
  near(atShare(3, 3, 0.5), 0.5, 0.005);
  const told = (n, did, arm, platform = 'shorts') => Array.from({ length: n }, () => ({ did, arm, platform }));
  const [good, bad] = [{ mode: 'cartoon', way: 'question first' }, { mode: 'town', way: 'rule first' }];
  const few = whatIsKnown([...told(2, 0.9, good), ...told(2, 0.2, bad)], 'shorts');
  assert.ok(few.every((x) => x.state === 'open' && x.between[1] - x.between[0] > 0.4));
  const many = whatIsKnown([...told(14, 0.85, good), ...told(14, 0.2, bad)], 'shorts');
  assert.deepEqual(many.map((x) => [x.key, x.state, x.videos]), [['cartoon / question first', 'proven', 14], ['town / rule first', 'weak', 14]]);
  // What did well somewhere else counts a little, and is never proven here.
  const [there] = whatIsKnown(told(14, 0.85, good, 'tiktok'), 'shorts');
  assert.deepEqual([there.state, there.videos, there.elsewhere, there.share > 0.5], ['open', 0, 14, true]);
});

test('seven of ten are what works, two are close to it, one is new, and somebody can change that', () => {
  const last = [];
  for (let i = 0; i < 100; i += 1) last.unshift(nextSort(last));
  for (const [k, share] of [['proven', 70], ['near', 20], ['new', 10]]) near(last.filter((x) => x === k).length, share, 2);
  const none = [];
  for (let i = 0; i < 40; i += 1) none.unshift(nextSort(none, SHARES, { proven: false }));
  assert.equal(none.filter((x) => x === 'proven').length, 0, 'nothing is proven yet');
  assert.deepEqual(checkShares({ proven: 0.5, near: 0.3, new: 0.2 }), { proven: 0.5, near: 0.3, new: 0.2 });
  assert.throws(() => checkShares({ proven: 0.9, near: 0.3, new: 0.2 }), /100%/);
  assert.equal(apart({ mode: 'cartoon', way: 'a' }, { mode: 'cartoon', way: 'b' }), 1);
});

test('over many videos it finds the better way, although the numbers jump about, and keeps trying new ones', () => {
  const ways = [{ mode: 'cartoon', way: 'question first' }, { mode: 'cartoon', way: 'action first' }, { mode: 'town', way: 'rule first' }, { mode: 'pov', way: 'place first' }];
  const truth = [1.6, 1, 0.8, 0.7];
  let right = 0;
  const RUNS = 8;
  for (let run = 0; run < RUNS; run += 1) {
    const chance = chanceFrom(100 + run * 7919);
    const posts = [];
    const last = [];
    for (let n = 0; n < 80; n += 1) {
      const plan = planNext({ seen: outcomes(posts), could: ways, platform: 'shorts', last }, chance);
      last.unshift(plan.sort);
      const i = ways.findIndex((w) => apart(w, plan.arm) === 0);
      const viral = chance() < 0.02 ? 30 : 1;
      posts.push(post(n, { arm: ways[i], good: truth[i] * 2 ** (bell(chance) * 0.6) * viral, usual: 300 * 1.02 ** n }));
    }
    const late = posts.slice(40);
    if (late.filter((p) => p.arm.way === 'question first').length > late.length * 0.5) right += 1;
    assert.ok(new Set(posts.map((p) => p.arm.way)).size === 4, 'every way was tried');
  }
  assert.ok(right >= RUNS - 1, `the better way got more than half of the later videos in ${right} of ${RUNS} runs`);
  assert.equal(pickOne([]), null);
});

test('the points of the app and what viewers do stay two different things', () => {
  const chance = chanceFrom(11);
  assert.equal(pointsAndViewers([{ points: 90, did: 0.9 }]).same, null);
  const none = pointsAndViewers(Array.from({ length: 40 }, () => ({ points: 50 + chance() * 50, did: chance() })));
  assert.match(none.text, /say nothing/);
  const some = pointsAndViewers(Array.from({ length: 40 }, (_, i) => ({ points: 50 + i, did: i / 40 + chance() * 0.2 })));
  assert.ok(some.same > 0.8 && /also did better/.test(some.text));
});
