import test from 'node:test';
import assert from 'node:assert/strict';
import { generateStoryboard, sanitizeScenes, totalDuration } from '../src/storyboard.js';

test('generates the requested number of scenes from an idea', () => {
  const scenes = generateStoryboard('  Saturday   morning cartoons ', 4);
  assert.equal(scenes.length, 4);
  assert.match(scenes[0].narration, /Saturday morning cartoons/);
  assert.equal(scenes.at(-1).title, 'Call back');
  for (const s of scenes) assert.match(s.color, /^#[0-9a-f]{6}$/);
});

test('rejects an empty idea', () => {
  assert.throws(() => generateStoryboard('   '), /idea is required/);
});

test('sanitizes scenes from the browser', () => {
  const [s] = sanitizeScenes([{ title: '', durationSec: 99, color: 'red', narration: 'x'.repeat(1000) }]);
  assert.equal(s.title, 'Scene 1');
  assert.equal(s.durationSec, 15);
  assert.match(s.color, /^#/);
  assert.equal(s.narration.length, 400);
  assert.throws(() => sanitizeScenes(new Array(13).fill({})), /at most 12/);
  assert.equal(totalDuration([{ durationSec: 2 }, { durationSec: 3.5 }]), 5.5);
});
