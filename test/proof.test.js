// The table that says what is proven and by what: it may not promise more than there is.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { describeProof, PARTS } from '../src/mactest/proof.js';
import { STATIONS } from '../src/mactest/stations.js';

const read = (file) => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const row = (id, stations = []) => describeProof(stations).rows.find((r) => r.id === id);

test('every test that the table counts is there, also after one got another name', () => {
  for (const p of PARTS) {
    for (const t of p.tests) {
      const [file, which = /./] = [t].flat();
      const titles = [...read(`./${file}.test.js`).matchAll(/^test\('(.*?)', /gm)].map((m) => m[1]);
      assert.ok(titles.some((title) => which.test(title)), `${p.id}: ${file} ${which}`);
    }
    if (p.built !== false) assert.ok(row(p.id).tests > 0, p.id);
  }
});

test('what is not built says so everywhere, and what nobody has shown stays empty', () => {
  for (const r of describeProof([]).rows) {
    assert.equal(r.here, null, `${r.id}: nothing is known about this Mac before its test`);
    if (!r.built) assert.deepEqual([r.tests, r.pretend, r.real, r.can], [0, null, null, false], r.id);
  }
});

test('the last column says what the test of this Mac has found out, and a failure comes first', () => {
  const notes = [{ name: 'It begins by itself', ok: true, says: 'Nobody gave it an idea.' }, { name: 'The video is finished', ok: true, says: '8 seconds.' }];
  const said = (station) => row('video', [{ id: 'video', notes: [], ...station }]).here;
  assert.deepEqual(said({ state: 'ok', notes }), { state: 'ok', says: 'The video is finished. 8 seconds.' });
  assert.deepEqual(said({ state: 'part', notes: [...notes, { name: 'It has checked its own work', ok: false, says: 'There is no report.' }] }), { state: 'part', says: 'There is no report.' });
  assert.deepEqual(said({ state: 'bad', error: 'no more memory', notes }), { state: 'bad', says: 'It broke off: no more memory' });
  for (const state of ['waiting', 'working']) assert.equal(said({ state, notes }), null);
});

test('what only one sentence of a station is about takes nothing else from there', () => {
  const said = (...notes) => row('move', [{ id: 'inspect', state: 'ok', notes: [{ name: 'Mistakes that can be measured', ok: true, says: '7 of 7 were found.' }, ...notes] }]).here;
  assert.equal(said(), null);
  assert.deepEqual(said({ name: 'Faces, things and steps are measured', ok: null, says: 'None of the three free tools is here.' }), { state: 'left', says: 'None of the three free tools is here.' });
  assert.equal(said({ name: 'Faces, things and steps are measured', ok: false, says: 'But it did not find his red bucket.' }).state, 'bad');
});

test('each part points to a station that there is, and to a sentence that it writes down', () => {
  const written = ['stations', 'first-person'].map((file) => read(`../src/mactest/${file}.js`)).join('\n');
  for (const p of PARTS.filter((x) => x.station)) {
    assert.ok(STATIONS.some((s) => s.id === p.station), p.station);
    assert.ok(written.includes(`'${p.shows}'`), p.shows);
  }
});
