// The sound of an episode, and the pages that explain it all: they have to match what the app really has.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const { cuesOf, decode, library, loudness, mixEpisode } = await import('../src/mix.js');
const { guessEpisode, settingsOf } = await import('../src/episode.js');
const { directTown } = await import('../src/town-director.js');
const { checkRules } = await import('../src/rules.js');
const { READY, readyScenes } = await import('../src/ready-stories.js');
const { hussStory } = await import('../src/huss.js');
const { names } = await import('../scripts/town/names.mjs');
const root = path.join(import.meta.dirname, '..');
const sounds = library();

test('every sound effect is there, free to use, and says where it comes from', () => {
  const { licence } = JSON.parse(fs.readFileSync(path.join(root, 'town', 'sounds', 'library.json'), 'utf8'));
  assert.match(licence, /^CC0/);
  assert.ok(Object.keys(sounds).length >= 70);
  for (const [name, s] of Object.entries(sounds)) {
    assert.ok(fs.statSync(path.join(root, 'town', 'sounds', s.file)).size > 500, name);
    assert.ok(s.what && s.from, name);
  }
});

test('a whole story gets its sounds at the right moments, and is as loud as it should be', async () => {
  const lines = [
    'In this town, every time you lie, a goose appears.',
    'So nobody lies.',
    'My dad said, "I love this soup."',
    'The goose came through the wall.',
  ];
  const settings = settingsOf({});
  const plan = guessEpisode(directTown({ title: 'geese', cast: {}, scenes: lines.map((narration) => ({ narration })) }, { settings }));
  const cues = cuesOf(plan);
  assert.ok(cues.length >= 4, `${cues.length} sounds`);
  for (const c of cues) assert.ok(sounds[c.play] && (c.hit ?? c.at) >= 0 && (c.hit ?? c.at) < plan.seconds, JSON.stringify(c));
  const voice = path.join(dir, 'voice.wav');
  spawnSync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    `sine=frequency=320:duration=${plan.seconds - 0.5}`,
    '-ar',
    '48000',
    '-ac',
    '1',
    voice,
  ]);
  const out = path.join(dir, 'sound.wav');
  const made = await mixEpisode(plan, { out, voice, settings });
  assert.ok(Math.abs(made.loudness - settings.sound.loudness) < 1.5, `${made.loudness} LUFS`);
  assert.ok(made.peak <= -0.9, `${made.peak} dB`);
  const heard = await decode(out, { channels: 2 });
  const sides = [0, 1].map((side) => heard.filter((_, i) => i % 2 === side));
  assert.ok(Math.abs(sides[0].length / 48000 - plan.seconds) < 0.1);
  assert.ok(Math.abs(loudness(sides) - made.loudness) < 0.3, 'measured again from the file');
  assert.ok(
    sides[0].some((v, i) => Math.abs(v - sides[1][i]) > 0.01),
    'left and right are not the same',
  );
  // Without effects there is only the voice, just as loud.
  const quiet = await mixEpisode(plan, { out, voice, settings, effects: false });
  assert.equal(quiet.cues, 0);
  assert.ok(Math.abs(quiet.loudness - made.loudness) < 1.5);
});

test('no story has a sound that comes after its shot, however fast it is told', () => {
  const stories = [
    hussStory(),
    ...Object.keys(READY).map((title) => ({ title, cast: {}, scenes: readyScenes(title) })),
  ];
  for (const wordsAMinute of [150, 210, 260])
    for (const story of stories) {
      const plan = { ...directTown(story, { settings: settingsOf({}) }), settings: { narrator: { wordsAMinute } } };
      const timed = guessEpisode(plan);
      for (const c of cuesOf(timed)) {
        const from = c.hit === undefined ? c.at : c.hit - c.hitAt / (c.pitch ?? 1);
        const long = c.loop ? (c.lasts ?? c.until - from) : (c.until ?? Infinity) - from;
        assert.ok(long > 0 && (c.hit ?? c.at) < timed.seconds, `${story.title} at ${wordsAMinute}: ${JSON.stringify(c)}`);
      }
    }
});

test('the rules say what a story still misses', () => {
  const settings = settingsOf({});
  const about = (lines) =>
    checkRules(
      guessEpisode(directTown({ title: 't', cast: {}, scenes: lines.map((narration) => ({ narration })) }, { settings })),
      settings,
    )
      .map((r) => r.text ?? r)
      .join(' | ');
  const short = about(['Hello there.', 'Bye.']);
  assert.match(short, /words/i);
  assert.match(short, /In this town/);
  const whole = about(Object.values(READY)[0]);
  assert.ok(!/In this town/.test(whole), whole);
});

test('the skill pages name everything that exists, and nothing that does not', async () => {
  const page = (skill, file) => fs.readFileSync(path.join(root, '.claude', 'skills', skill, file), 'utf8');
  const text = ['library.md', 'plan-format.md'].map((file) => page('in-this-town-production', `references/${file}`)).join('\n');
  const known = await names();
  const written = (name) => new RegExp(`(^|[^\\w-])${name}([^\\w-]|$)`).test(text);
  for (const list of ['moves', 'feelings', 'people', 'things', 'animals', 'tricks', 'cars', 'rooms', 'outside', 'light', 'sizes']) {
    const missing = known[list].filter((name) => !written(name));
    assert.deepEqual(missing, [], `${list} that the pages don't mention`);
  }
  // Every file and command that the pages point to has to be there.
  for (const [skill, files] of [
    [
      'in-this-town-production',
      ['SKILL.md', 'references/engine.md', 'references/plan-format.md', 'references/review.md', 'references/library.md', 'references/words.md'],
    ],
    [
      'in-this-town-director',
      ['SKILL.md', 'references/shots.md', 'references/storytelling.md', 'references/cast.md', 'references/approved.md'],
    ],
  ]) {
    for (const file of files) {
      for (const [, target] of page(skill, file).matchAll(
        /`((?:src|public|scripts|town|references)\/[\w./-]+\.(?:js|mjs|json|md|html|py))`/g,
      )) {
        const at = target.startsWith('references/') ? path.join(root, '.claude', 'skills', skill, target) : path.join(root, target);
        assert.ok(fs.existsSync(at), `${skill}/${file} points to ${target}`);
      }
    }
  }
});
