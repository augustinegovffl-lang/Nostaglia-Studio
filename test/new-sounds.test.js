// A film that is joined already, and a newer version of the app that has more sounds for it. Nothing about it is wrong then, and with one press it is joined once more,
// with those in it. The film is put together here as an older version has left it, and nothing is drawn or joined.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, call, add } = await ownLibrary(test);
const { nextOfStory } = await import('../public/composite/stories.js');
const { lookKey } = await import('../src/approval/look.js');
const { add: write, edit, newId, one } = await import('../src/autopilot/db.js');
const { describeFilm, makeNext } = await import('../src/autopilot/directed.js');
const { addJob, stopJob } = await import('../src/autopilot/engine.js');
const { goingOn } = await import('../src/autopilot/going-on.js');
const { keepClip } = await import('../src/composite/film.js');
const { heardInAll, nameOf } = await import('../src/composite/sound.js');
const { say } = await import('../src/review.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

const who = await add('betsy', 'can');
const { id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
const p = getProject(id);
for (let next = nextOfStory(p); next; next = nextOfStory(p)) p.scenes = [...p.scenes, ...sanitizeScenes([{ ...next, visual: next.title, narration: '' }])];
const [first] = p.scenes;
p.approval = { looks: { [first.id]: { key: lookKey(p, first), eyes: first.composite.things.map((t) => t.id), said: 'yes', pictures: [] } } };
for (const s of p.scenes) { keepClip(p, s, { file: `${s.id}.mp4`, seconds: s.composite.seconds }, new Set()); say(p, s, { state: 'kept' }); }
const all = heardInAll(p, p.scenes);
const laid = [...all.hits.map((h) => [h.name, h.at]), ...all.moving.map((m) => [nameOf(m), m.from])];
const isNew = ([name]) => name === 'starter' || name.startsWith('slosh-');
const joined = (more) => { p.exports = [{ file: `video-${more.n}.mp4`, film: true, preview: false, durationSec: all.seconds, createdAt: new Date().toISOString(), scenes: p.scenes.map((s) => `${s.id}.mp4`).join(' '), ...more }]; saveProject(p); };

test('A film that was joined before the app had some sounds gets them with one press, and every yes stays', { skip: noPage }, async (t) => {
  const many = laid.filter(isNew).length;
  assert.ok(many >= 3 && laid.length > 30, `${many} of ${laid.length}`);
  joined({ n: 1, laid: laid.filter((x) => !isNew(x)) });
  const film = () => describeFilm(getProject(id));
  assert.deepEqual([film().whole, film().joins, film().sounds], [true, null, { many, kinds: ['the can', 'the engine when it starts'] }]);
  assert.equal(goingOn().says, 'Your film is finished.');

  // On the page it stands under the film, and the button to watch it is still the bright one.
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  await page.size(746, 800);
  const seen = await page.run(async () => {
    document.querySelector('#pilot-open').click();
    const box = await until(() => document.querySelector('#pilot .can-be-better'), 'The new sounds');
    const [answers, sent] = [globalThis.fetch, []];
    globalThis.fetch = async (url, more = {}) => { if (!/autopilot\/film/.test(url)) return answers(url, more); sent.push(JSON.parse(more.body)); return answers('/api/autopilot'); };
    const card = document.querySelector('#pilot .pilot-film');
    const looks = { text: box.innerText.replace(/\s+/g, ' ').trim(), bright: [...card.querySelectorAll('.primary')].map((b) => b.textContent), wide: document.querySelector('#pilot').scrollWidth <= document.querySelector('#pilot').clientWidth + 1 };
    box.querySelector('button').click();
    await until(() => sent.length, 'What was pressed');
    return { ...looks, sent };
  });
  assert.deepEqual(seen, {
    text: `The app has ${many} new sounds for this film by now: the can and the engine when it starts. Put them into the film Your scenes stay exactly as they are. They are joined once more, and the film that you have now stays too.`,
    bright: ['Watch your film'], wide: true, sent: [{ join: true, of: id }],
  });

  // That joins it once more, and says so until it is there. Whatever has joined the film before may still wait for its look at it, and that is another piece of work.
  const look = addJob({ kind: 'joined', title: p.title, project: id, wants: {} });
  edit('jobs', look, { step: 'joined', later: '2999-01-01T00:00:00.000Z' });
  assert.equal(film().joins, null);
  const job = await makeNext({ join: true });
  assert.notEqual(job, look);
  stopJob(look);
  assert.deepEqual([one('SELECT kind FROM jobs WHERE id = ?', job).kind, film().whole, film().joins?.state, film().sounds], ['joined', true, 'waiting', null]);
  assert.match(goingOn().says, /they are joined to one film now\.$/);
  stopJob(job);
  assert.equal(film().sounds.many, many, 'and it is offered again when somebody has stopped it');
  assert.deepEqual(film().scenes.map((s) => s.state), Array(7).fill('kept'));

  // The app has kept that list only since this version. But every film was looked at right after it was joined, and that report has every sound that was in it.
  const [hits, moving] = [all.hits, all.moving].map((x) => x.filter(({ name }) => !isNew([name])));
  const sounds = { all: hits.map(({ name, at }) => ({ name, at })), moving: moving.map((m) => ({ name: nameOf(m), planned: [m.from, m.to] })) };
  write('inspections', { id: newId(), at: new Date().toISOString(), project: id, file: 'video-4.mp4', mode: 'composite', title: p.title, by_rules: 1, seconds: 1, report: { evidence: { sounds } }, band: 'open', critical: 0 });
  joined({ n: 4 });
  assert.equal(film().sounds.many, many);

  // With all of them in it there is nothing to join again. The same goes for a film of which nobody knows it.
  for (const [n, list] of [[2, laid], [3, undefined]]) {
    joined({ n, laid: list });
    assert.equal(film().sounds, null);
    const { status, body } = await call('POST', '/api/autopilot/film', { join: true });
    assert.deepEqual([status, body.error], [409, 'Every scene has your yes, and the film is joined.']);
  }
});
