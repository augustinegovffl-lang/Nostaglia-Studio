// Recordings of real things in the place of the sound that the video model makes up: which one, when, and how loud. The sounds are cut
// and measured by the real FFmpeg.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const { behind, hitIn, inWords, recordingsFor, recordingsIn, soundsIn, USED } = await import('../src/heard.js');
const { decode, library, RATE, SOUNDS } = await import('../src/mix.js');
const { layRecordings } = await import('../src/recorded.js');
const { withoutNoise } = await import('../src/production/words.js');
const at = (name) => path.join(dir, name);
const heard = (names, does, who) => recordingsFor({ names, does, who });
const names = (...said) => heard(...said).play.map((p) => p.names[0]);

test('every recording that can be asked for is there, was given away by its maker, and says what it is', () => {
  const all = library();
  for (const name of USED) {
    assert.ok(all[name], `${name} is not in the library`);
    assert.ok(all[name].what && all[name].from, name);
    assert.ok(fs.statSync(path.join(SOUNDS, all[name].file)).size > 1000, name);
  }
  assert.equal(inWords(['clock', 'gone']).length, 1);
});

test('what writers ask for becomes a recording', () => {
  // The first ones were written by the free writer on this computer, the others are in the ready stories.
  for (const [text, wanted] of Object.entries({
    'splash': 'splash-2', 'gentle creak': 'creak-wood', 'footsteps on wood': 'steps-wood', 'brush on wood': 'scrub', 'quiet breathing': 'breath', 'humming voices': 'murmur', 'gentle rain': 'rain-soft', 'soft wind': 'wind-soft',
    'soft sigh': 'sigh', 'lapping water': 'water-lap', 'dripping water': 'drip', 'rustling leaf': 'leaves', 'soft scraping': 'scrape', 'glass that clinks softly': 'clink', 'a clock that ticks': 'clock', 'one pair of hands that claps': 'claps',
    'glass that shatters on the floor': 'glass-1', 'a phone rings in the distance': 'phone', 'steps on dry leaves': 'steps-leaves', 'the engine coughs to life': 'engine-start', 'a man coughs': 'cough', 'nothing but the wind': 'wind-soft', 'thunder': 'thunder',
  })) assert.deepEqual([names(text), heard(text).all], [[wanted], true], text);
  // What stories of the app asked for and got wrong: a boat that got a slap in the face, and a phone that rang when it was picked up.
  for (const [text, wanted] of Object.entries({
    'water that slaps against a wooden boat': 'water-lap', 'a slap in the face': 'slap', 'a storm over the open sea': 'wind', 'an alarm bell that rings in the bank': 'hand-bell', 'an old doorbell that rings': 'ding', 'a seat belt that clicks': 'switch',
    'an old phone that rings twice': 'phone', 'a phone receiver that clicks': 'switch', 'a mobile phone that buzzes': 'ding', 'a mobile phone that rings like an old phone': 'phone', 'small rubber tires that squeak': 'squeak-2', 'an iron chain that rattles': 'keys',
  })) assert.deepEqual([names(text), heard(text).all], [[wanted], true], text);
  // Two sounds, and a word that is about the thing before it.
  assert.deepEqual(names('glass that slides over cloth, and then shatters'), ['slide-glass', 'glass-1']);
  assert.deepEqual(names('a small engine, and glass that breaks far away'), ['engine', 'glass-1']);
  // What pops is said by what happens.
  assert.deepEqual([names('loud pop'), names('loud pop', 'The bubble gum bursts over his nose.')], [['pop'], ['balloon-pop']]);
  // How it sounds decides how loud it is.
  const louder = (text) => heard(text).play.at(-1).louder;
  assert.ok(louder('a car horn, far away') < louder('a soft car horn') && louder('a soft car horn') < louder('a car horn') && louder('a car horn') < louder('a loud car horn'));
});

test('nobody sighs, laughs or coughs with the voice of somebody else', () => {
  const [elias, rosa, otto] = ['Elias. a man in his seventies, grey cap, round glasses', 'Rosa. a woman of about forty, blue coat', 'Otto. a small green snail'];
  assert.deepEqual([elias, rosa, otto, `${elias}. ${rosa}`].map((who) => names('a soft sigh', 'The head sinks.', who)[0]), ['sigh-man', 'sigh-woman', 'sigh', 'sigh']);
  assert.deepEqual([elias, rosa, 'Tim. a boy of eight'].map((who) => names('quiet laughter', '', who)[0]), ['laugh-man', 'laugh-woman', 'laugh-kid']);
  assert.deepEqual([names('coughing', '', rosa), names('a sharp gasp', '', elias), names('the crowd gasps', '', elias)], [['cough-woman'], ['gasp-man'], ['crowd-gasp']]);
  // The sound itself says it best, and what happens says it better than who is there.
  assert.deepEqual([names('a woman sighs', 'He turns away.', elias), names('a sigh', 'She looks at the empty chair.', `${elias}. ${rosa}`)], [['sigh-woman'], ['sigh-woman']]);
  // Nobody recorded a woman who screams, so the clip keeps its own sound.
  assert.deepEqual(heard('a loud scream', '', rosa), { play: [], silent: false, all: false });
});

test('what is heard in a scene comes from its plan, with the looks of who and what is in it', () => {
  const project = { assets: [{ kind: 'character', name: 'Elias', description: 'a man in his seventies' }, { kind: 'place', name: 'the lake', description: 'a grey lake at night' }] };
  const plan = { sound: 'a soft sigh', action: 'The boat turns slowly.', things: [{ what: 'a blue boat', where: 'on the water' }], who: ['elias'], place: 'The Lake' };
  const sounds = soundsIn(project, { plan });
  assert.deepEqual(sounds, { names: 'a soft sigh', does: 'The boat turns slowly.. a blue boat', who: 'elias. a man in his seventies', looks: 'The Lake. a grey lake at night' });
  assert.deepEqual([recordingsFor(sounds).play[0].names, behind(sounds.looks)], [['sigh-man'], ['water-lap', 'crickets']]);
  // Somebody wrote this scene new, so its old plan says nothing about it.
  assert.deepEqual([soundsIn(project, { plan, mine: true }), soundsIn(project, {}), recordingsFor(null).play], [null, null, []]);
});

test('silence is silence, a hum is not missed, and what nobody recorded stays with the clip', () => {
  for (const text of ['silence', 'Complete silence.', 'nothing', 'silent pop']) assert.deepEqual(heard(text), { play: [], silent: true, all: true }, text);
  for (const text of ['humming electricity', 'whirring projector', 'crackling', 'static', '']) assert.deepEqual(heard(text), { play: [], silent: false, all: true }, text);
  for (const text of ['a soft paw on wood', 'soft cloth on glass', 'a kettle whistles', 'rain, and a kettle that whistles']) assert.equal(heard(text).all, false, text);
  // The video model isn't told about noise either.
  assert.deepEqual(['humming electricity', 'rain and a buzzing lamp', 'crackling, a door that slams', 'soft wind'].map(withoutNoise), ['', 'rain', 'a door that slams', 'soft wind']);
});

test('a place outside has its own quiet background, and a room has none', () => {
  assert.deepEqual(behind('the old dock. a small wooden dock on a grey lake'), ['water-lap', 'birds']);
  assert.deepEqual(behind('the dock. a small wooden dock at the foot of a lighthouse at night, with a calm dark sea all around it'), ['waves'], 'nothing chirps in the open sea');
  assert.deepEqual(behind('the hill. a grassy hill at night, under the stars'), ['crickets']);
  assert.deepEqual(behind('the street. a wet street with closed shops, one lamp in the night'), ['street', 'crickets']);
  assert.deepEqual(behind('the beach at dawn'), ['waves']);
  assert.deepEqual(behind('a rainy bus stop beside a road'), ['rain-soft']);
  assert.deepEqual(behind('the café. a small busy café with round tables'), ['murmur']);
  for (const inside of ['the empty cinema. rows of worn red seats', 'the kitchen. a yellow kitchen with a window to the garden', 'the empty café', '']) assert.deepEqual(behind(inside), [], inside);
});

// Four seconds of hiss with two clicks, as the video model makes them, and a glass that breaks after 1.4 seconds, or none.
function sound(name, { glass }) {
  const hiss = ['-f', 'lavfi', '-i', 'anoisesrc=d=4:a=0.004:c=pink:r=48000:seed=3', '-f', 'lavfi', '-i', "aevalsrc='0.5*between(t,0.6,0.602)+0.4*between(t,2.9,2.9015)':d=4:s=48000"];
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...hiss, ...(glass ? ['-i', path.join(SOUNDS, library()['glass-1'].file)] : []), '-filter_complex',
    glass ? '[2]adelay=1400,volume=0.25[g];[0][1][g]amix=inputs=3:normalize=0:duration=first' : '[0][1]amix=inputs=2:normalize=0:duration=first', at(name)]);
  return at(name);
}
const breaks = sound('breaks.wav', { glass: true });
const clicks = sound('clicks.wav', { glass: false });

test('the moment of a hit is found in the sound of a clip, and a click is not taken for one', async () => {
  const moment = await hitIn(breaks);
  assert.ok(Math.abs(moment - 1.41) < 0.04, String(moment));
  assert.ok(Math.abs(await hitIn(breaks, { from: 1, seconds: 2 }) - 0.41) < 0.04, 'counted from where the clip begins in the film');
  assert.equal(await hitIn(clicks), null);
});

const cuts = [0, 1, 2, 3].map((i) => ({ start: i * 3, seconds: 3, from: 0, voiceAt: 0.15 }));
const scene = (wanted, more = {}) => ({ file: breaks, spoken: 1.8, sounds: { names: wanted, does: '', looks: 'the hill. a grassy hill' }, ...more });

test('what breaks is heard when it breaks, and nothing takes its place when nobody knows the moment', async () => {
  const { hits, scenes } = await recordingsIn([scene('glass that slides over cloth, and then shatters'), scene('glass that shatters', { file: clicks }), scene('a soft sigh', { file: clicks }), scene('glass that shatters', { still: true })], cuts, { voice: -18 });
  const [slide, glass, sigh, still] = hits;
  assert.deepEqual(hits.map((h) => h.name), ['slide-glass', 'glass-1', 'sigh', 'glass-1']);
  assert.ok(Math.abs(glass.at - 1.41) < 0.04);
  const begins = slide.at - library()['slide-glass'].hit;
  assert.ok(Math.abs(begins + slide.lasts - glass.at) < 0.02, 'the glass slides until it breaks');
  assert.deepEqual(scenes.map((s) => s.own), [false, true, false, false], 'where the moment is not known, the clip keeps its own quiet sound');
  assert.ok(sigh.at > 6 + 0.15 + 1.8, 'a sigh is an answer to the line');
  assert.ok(still.at > 9 && still.at < 9.6, 'a picture shows it from its first moment on');
});

test('what goes on behind several scenes does not start again, and steps back behind the voice', async () => {
  const four = [scene('birds'), scene('soft wind'), scene('silence'), scene('soft wind', { spoken: 0 })];
  const { loops, scenes } = await recordingsIn(four, cuts, { voice: -18 });
  assert.deepEqual(loops.map((l) => [l.name, l.at, l.to]), [['birds', 0, 6], ['wind-soft', 3, 6], ['wind-soft', 9, 12], ['birds', 9, 12]]);
  assert.deepEqual(scenes.map((s) => s.play), [['birds'], ['wind-soft', 'birds'], [], ['wind-soft', 'birds']]);
  assert.ok(scenes.every((s) => !s.own), 'no sound of the video model is left');
  assert.ok(loops[2].gain > loops[1].gain, 'where nobody speaks it may be a little louder');
  const quieter = await recordingsIn(four, cuts, { voice: -28 });
  assert.ok(Math.abs(loops[1].gain - quieter.loops[1].gain - 10) < 0.2, 'a quiet voice has a quiet world');
});

// A tick is over before it counts as loud. Set by its loudness only, it came out higher than the voice, and crackled beside it.
test('ticks, steps, knocks and paper never come out as high as the voice', async () => {
  const said = ['a clock that ticks', 'footsteps on a street', 'a typewriter', 'somebody knocks on the door', 'a light switch clicks', 'slime that squelches'];
  const each = said.map((_, i) => ({ start: i * 3, seconds: 3, from: 0, voiceAt: 0.15 }));
  const { loops, hits, scenes } = await recordingsIn(said.map((s) => scene(s, { still: true })), each, { voice: -14 });
  assert.deepEqual(scenes.map((s) => s.play[0]), ['clock', 'steps-street', 'typewriter', 'knock', 'switch', 'slime']);
  const target = at('sharp.wav');
  await layRecordings({ seconds: 18, loops: loops.filter((l) => scenes.some((s) => s.play[0] === l.name)), hits, target });
  const x = await decode(target, { channels: 2 });
  const peaks = said.map((_, i) => 20 * Math.log10(x.subarray(i * 6 * RATE, (i + 1) * 6 * RATE).reduce((most, v) => Math.max(most, Math.abs(v)), 1e-6)));
  // The peaks of a voice as loud as this are at about -1.
  for (const [i, peak] of peaks.entries()) assert.ok(peak < (i < 3 ? -13 : -4) && peak > -32, `${said[i]}: ${peak.toFixed(1)} dB`);
});

test('a phone that rings twice rings twice, and stops before the scene is over', async () => {
  const each = [{ start: 0, seconds: 4.4, from: 0, voiceAt: 0.15 }, { start: 4.4, seconds: 3, from: 0, voiceAt: 0.15 }, { start: 7.4, seconds: 0.9, from: 0, voiceAt: 0.1 }];
  const { hits, scenes } = await recordingsIn(['an old phone that rings twice', 'an old phone that rings', 'an old phone that rings twice'].map((s) => scene(s, { still: true })), each, { voice: -14 });
  assert.deepEqual(scenes.map((s) => s.play[0]), ['phone', 'phone', 'phone']);
  const [first, second, next, short] = hits;
  assert.equal(hits.length, 4, 'there is no time for two in the last one');
  assert.ok(second.at - first.at > 1.5 && second.at - first.at < 3, `${first.at} ${second.at}`);
  assert.ok(second.at + second.lasts <= 4.4 + 0.5 && next.at > 4.4 && short.at > 7.4, JSON.stringify(hits));
  assert.equal(first.gain, second.gain);
});

test('knocks are counted, and what comes from behind a wall answers the line', async () => {
  const asked = (names) => recordingsFor({ names }).play[0];
  assert.deepEqual(['one knock on a wall', 'two knocks on wood', 'somebody who knocks three times', 'a knock on the door', 'a boy who knocks twice'].map((s) => asked(s).names[0]), ['knock-one', 'knock-two', 'knock-three', 'knock', 'knock-two']);
  assert.equal(asked('a boy who knocks twice').twice, undefined, 'the recording has both of them already');
  const each = [0, 5].map((start) => ({ start, seconds: 5, from: 0, voiceAt: 0.3 }));
  const { hits, scenes } = await recordingsIn(['two knocks on a wall', 'two knocks from behind the wall'].map((s) => scene(s, { still: true, spoken: 2 })), each, { voice: -14 });
  assert.deepEqual(scenes.map((s) => s.play[0]), ['knock-two', 'knock-two']);
  assert.ok(hits[0].at < 0.5 && !hits[0].soft, 'somebody is seen knocking');
  assert.ok(hits[1].at > 7.3 && hits[1].at < 7.6 && hits[1].soft < 2000, `after the line, and muffled: ${JSON.stringify(hits[1])}`);
});

test('no bird sings while it thunders or pours', async () => {
  const garden = (names) => { const s = scene(names, { still: true, spoken: 2 }); return { ...s, sounds: { ...s.sounds, looks: 'the garden. a green garden in the morning' } }; };
  const { scenes } = await recordingsIn([garden('birds in a garden'), garden('thunder that rolls'), garden('heavy rain'), garden('a soft wind')], [0, 3, 6, 9].map((start) => ({ start, seconds: 3, from: 0, voiceAt: 0.3 })), { voice: -14 });
  assert.deepEqual(scenes.map((s) => s.play), [['birds'], ['thunder'], ['rain-heavy'], ['wind-soft', 'birds']]);
});

test('a clock ticks in one spot, and the wind is all around', async () => {
  const { loops } = await recordingsIn([scene('a clock that ticks'), scene('silence'), scene('soft wind'), scene('silence')], cuts, { voice: -18 });
  const target = at('laid.wav');
  await layRecordings({ seconds: 12, loops: loops.filter((l) => ['clock', 'wind-soft'].includes(l.name)), target });
  const x = await decode(target, { channels: 2 });
  // How loud it is from one second to another, and how much the two sides differ.
  const between = (from, to) => { let [all, off] = [0, 0]; for (let i = from * RATE; i < to * RATE; i += 1) { all += x[2 * i] ** 2 + x[2 * i + 1] ** 2; off += (x[2 * i] - x[2 * i + 1]) ** 2; } return [all / RATE, off / (all || 1)]; };
  const [clock, none, wind, after] = [[0, 3], [3, 6], [6, 9], [9, 12]].map(([from, to]) => between(from, to));
  assert.ok(clock[0] > 1e-5 && wind[0] > 1e-5 && none[0] < clock[0] / 1000 && after[0] < wind[0] / 1000, 'each one is only heard in its own scene');
  assert.ok(clock[1] < 0.001 && wind[1] > 0.1, `${clock[1]} ${wind[1]}`);
});

test('steps behind a scene do not crunch, and flow on without a click', async () => {
  const { loops } = await recordingsIn([scene('footsteps on gravel')], [{ ...cuts[0], seconds: 9 }], { voice: -18 });
  const steps = loops.find((l) => l.name === 'steps-dirt');
  const sharp = (await recordingsIn([scene('soft wind')], cuts, { voice: -18 })).loops[0];
  assert.deepEqual([steps.soft > 0, sharp.soft], [true, undefined], 'nothing else changes');
  const [soft, as] = [at('soft.wav'), at('as-it-is.wav')];
  await layRecordings({ seconds: 9, loops: [steps], target: soft });
  await layRecordings({ seconds: 9, loops: [{ ...steps, soft: null }], target: as });
  const level = async (file, above) => { const f = at('above.wav'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-af', `highpass=f=${above},highpass=f=${above}`, f]); const x = await decode(f); return 10 * Math.log10(x.reduce((sum, v) => sum + v * v, 0) / x.length + 1e-12); };
  assert.ok(await level(as, 4000) - await level(soft, 4000) > 15, `${await level(as, 4000)} against ${await level(soft, 4000)}`);
  assert.ok(await level(as, 20) - await level(soft, 20) < 6, 'the steps themselves are still there');
  // The recording is shorter than the scene, so it begins again in between. A click there is a jump much larger than those around it.
  const x = await decode(soft);
  const seam = Math.round(library()['steps-dirt'].seconds * RATE);
  const jump = (from, to) => { let top = 0; for (let i = from + 1; i < to; i += 1) top = Math.max(top, Math.abs(x[i + 1] - 2 * x[i] + x[i - 1])); return top; };
  assert.ok(jump(seam - 50, seam + 50) < jump(seam - RATE, seam + RATE) * 0.9, 'no click where it begins again');
});

test('somebody who does not want the sound of a clip gets only recordings, and after that only the voice', async () => {
  const { hits, loops, scenes } = await recordingsIn([scene('a soft paw on wood', { hush: 'clip' }), scene('glass that shatters', { hush: 'clip' }), scene('glass that shatters', { hush: 'all' }), { file: breaks, spoken: 1 }], cuts, { voice: -18 });
  assert.deepEqual(scenes, [{ own: false, play: ['birds'] }, { own: false, play: ['glass-3', 'birds'] }, { own: false, play: [] }, { own: true, play: [] }]);
  assert.deepEqual([hits.length, loops.length, loops[0].to], [1, 1, 6]);
});
