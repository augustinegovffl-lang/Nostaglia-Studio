// What the window of the Autopilot says when a voice can't say the lines of a film: their plan has too few credits, or doesn't include that voice. It is said before anybody presses, as far as
// the app can know it, and once afterwards, with the way out beside it. ElevenLabs is a stand-in here, and the clips of the scenes are only names.
import assert from 'node:assert/strict';
import path from 'node:path';
import test, { mock } from 'node:test';
import { fakeEleven, KEY } from './fake-eleven.js';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, add, over } = await ownLibrary(test);
const { nextOfStory } = await import('../public/composite/stories.js');
const { lookKey } = await import('../src/approval/look.js');
const { all } = await import('../src/autopilot/db.js');
const { linesOf } = await import('../src/autopilot/lines.js');
const { GROUND, keepClip } = await import('../src/composite/film.js');
const { say } = await import('../src/review.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

const eleven = await fakeEleven(path.dirname(dataDir()));
test.before(() => mock.method(console, 'error', () => {})); // without real files the scenes can't be laid next to each other
test.after(() => { mock.restoreAll(); eleven.close(); });

// Every scene has its yes, and two of them have words.
const who = await add('betsy', 'can');
const { id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
const all7 = getProject(id);
for (let next = nextOfStory(all7); next; next = nextOfStory(all7)) all7.scenes = [...all7.scenes, ...sanitizeScenes([{ ...next, visual: next.title, narration: '' }])];
saveProject(all7);
await ok('PUT', `/api/projects/${id}`, { words: { opening: 'Hm. Hello.', walk: 'It is a quiet road.' } });
const p = getProject(id);
const [first] = p.scenes;
p.approval = { looks: { [first.id]: { key: lookKey(p, first), eyes: first.composite.things.map((t) => t.id), said: 'yes', pictures: [] } } };
for (const s of p.scenes) { keepClip(p, s, { file: `${s.id}.mp4`, seconds: s.composite.seconds, ground: GROUND, beside: { rows: [] } }, new Set()); say(p, s, { state: 'kept' }); }
saveProject(p);

const lines = () => all("SELECT id, state, error, ended FROM jobs WHERE kind = 'lines' ORDER BY made").at(-1);
const NOBODY = 'Nobody has said your lines yet, because your ElevenLabs plan';
let page;
test.after(() => page?.close());
// What the card of the film says, the bright buttons of the window and all buttons of the card, and how often the reason stands there, without the list of everything that has happened.
const seen = () => page.run(async (nobody) => {
  const [needs, card] = ['#pilot .needs', '#pilot .pilot-film'].map((x) => document.querySelector(x));
  const buttons = [...card.querySelectorAll('.row button')];
  return { says: [...card.querySelectorAll(':scope > p:not(.hint)')].map((x) => x.textContent), bright: [...document.querySelectorAll('#pilot .primary')].map((b) => b.textContent), offers: buttons.map((b) => b.textContent), told: `${needs.innerText} ${card.innerText}`.split(nobody).length - 1 };
}, NOBODY);
// Somebody presses a button there, and waits for what comes out of it.
const pressed = async (words) => {
  const before = lines()?.ended;
  await page.run((text) => press(text, { inside: '#pilot' }), words);
  for (let i = 0; i < 400; i += 1) { const now = lines(); if (now?.state === 'asking' || (now?.state === 'failed' && now.ended !== before)) break; await new Promise((r) => { setTimeout(r, 25); }); }
  const row = await over(lines().id);
  await page.run((text) => until(() => document.querySelector('#pilot .needs').innerText.includes(text), text), row.error ?? 'Do your lines sound right?');
  return row;
};

test('Too few credits are named before anybody presses, with the day on which new ones come, and a refusal is read once', { skip: noPage }, async () => {
  eleven.plan.left = 40;
  await ok('PUT', '/api/voices', { key: KEY });
  const { by, few } = linesOf(getProject(id));
  assert.deepEqual([by, few.left, few.until], ['Sean', 40, '2030-01-01T00:00:00.000Z']);
  page = await openPage(`${base}/`);
  await page.size(746, 800);
  await page.run(async () => { document.querySelector('#pilot-open').click(); await until(() => document.querySelector('#pilot .pilot-film .film-scenes'), 'The card of the film'); });
  const SAYS = ['Every scene has your yes. Now your 2 lines need a voice.', `Sean from your ElevenLabs plan can say them. That can take up to ${few.need} credits, and only 40 are left. New ones come on ${new Date(few.until).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.`];
  let now = await seen();
  assert.deepEqual([now.says, now.bright, now.offers.slice(0, 2), now.told], [SAYS, [], ['Let Sean say them', 'Leave the words out'], 0]);

  const row = await pressed('Let Sean say them');
  assert.deepEqual([row.state, row.error, eleven.asked.length], ['failed', `${NOBODY} has too few credits left this month.`, 0]);
  now = await seen();
  assert.deepEqual([now.says, now.bright, now.told], [SAYS, ['Try it again'], 1], 'the reason stands there once');
  assert.equal(getProject(id).options.voice, '', 'and he isn\'t the voice of this film because of that');
});

test('When a plan doesn\'t include a voice, another one can be taken right there, and it says the lines', { skip: noPage }, async () => {
  Object.assign(eleven.plan, { left: 100000, refuse: { http: 403, status: 'voice_access_denied' } });
  const row = await pressed('Try it again');
  assert.match(row.error, /does not let an app use this voice\. That needs one of their paid plans, or another voice under Voices\.$/);
  const now = await seen();
  assert.deepEqual([now.bright, now.offers.slice(0, 3), now.told], [['Try it again'], ['Listen to the voices', 'Let Sean say them', 'Leave the words out'], 1]);
  assert.match(now.says[1], /^Sean from your ElevenLabs plan says them in one go, .* \(100,000 left\), and no money\.$/);

  const gaming = (await ok('GET', '/api/voices')).kinds.find((k) => k.id === 'gaming');
  const other = gaming.choices.find((v) => v.id !== gaming.now);
  await ok('PUT', '/api/voices', { kind: 'gaming', voice: other.id });
  // What is said about Sean is over with that, and the bright button names who speaks now.
  await page.run((name) => until(() => [...document.querySelectorAll('#pilot .primary')].find((b) => b.textContent === `Let ${name} say them`), 'The other voice'), other.name);
  assert.deepEqual([lines().state, (await seen()).told], ['stopped', 0]);
  delete eleven.plan.refuse;
  const { state, error } = await pressed(`Let ${other.name} say them`);
  assert.deepEqual([state, eleven.asked.map((a) => a.voice)], ['asking', [other.id]], error);
  assert.deepEqual(linesOf(getProject(id)).open, []);
});
