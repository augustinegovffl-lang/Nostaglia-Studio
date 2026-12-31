// The film look, before anything is filmed: reading a story, planning its shots, and hanging them on the words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.js';

sandbox();
const { DIRECTED, READY, readyScenes } = await import('../src/ready-stories.js');
const { hussStory } = await import('../src/huss.js');
const { directTown } = await import('../src/town-director.js');
const { guessEpisode, settingsOf } = await import('../src/episode.js');
const { adjustSettings, lineCount } = await import('../src/town-episode.js');
const { SPEED, clockOf, cutsOf, matchWords, wordsOf } = await import('../public/film/timing.js');
const { tooAlike } = await import('../public/film/framing.js');
const { PARKED, TOWER, ground, inCar, slope } = await import('../public/film/places.js');
const choices = await import('../public/film/choices.js');
const { STOCK, banned, howMany, inStock, twins } = await import('../src/town-stock.js');
const { engine, names } = await import('../scripts/town/names.mjs');
const { groupWords, placeCaption } = await engine('captions');
const known = await names();

const settings = settingsOf({});
const huss = hussStory('few');
const STORIES = [
  { title: 'huss', cast: huss.cast, scenes: huss.scenes },
  ...Object.keys(READY).map((title) => ({ title, cast: {}, scenes: readyScenes(title) })),
];
const MOON = Object.keys(DIRECTED)[0];
const plans = STORIES.map((story) => directTown(story, { settings }));
const withNotes = (story, line, notes) =>
  directTown({ ...story, scenes: story.scenes.map((s, i) => (i === line ? { ...s, notes } : s)) }, { settings });
const nameOf = (p) => p.as || p.who || p.kind;
const everybody = (shot) => [...(shot.people || []), ...(shot.animals || [])];

// Every moment in a plan has to be a word that is really said in that shot, or a number.
const MOMENTS = [
  'at',
  'arrive',
  'hit',
  'pop',
  'when',
  'squashAt',
  'hitAt',
  'openAt',
  'shutAt',
  'goneAt',
  'popAt',
  'onAt',
  'tippedAt',
  'ticketAt',
  'appear',
  'gone',
  'from',
  'until',
  'start',
  'lasts',
];
function faults(plan) {
  const { shots, words } = guessEpisode(plan);
  const wrong = [];
  const clocks = shots.map(({ from, to }, i) => clockOf({ from, to, words: words.filter((w) => w.shot === i) }));
  shots.forEach((shot, i) => {
    const check = (key, moment, when) => {
      try {
        assert.ok(Number.isFinite(when(moment)));
      } catch (err) {
        wrong.push(`shot ${i + 1}, ${key}: ${err.message}`);
      }
    };
    const look = (thing, clock) => {
      if (Array.isArray(thing)) for (const x of thing) look(x, clock);
      else if (thing && typeof thing === 'object') {
        const when = thing.began ? clocks[i - thing.began] : clock; // it goes on from an earlier line of the same take
        for (const [key, value] of Object.entries(thing)) {
          if (key === 'talk' || key === 'chew') for (const moment of (value || []).flat()) check(key, moment, when);
          else if (MOMENTS.includes(key) && typeof value === 'string' && !(key === 'from' && /^[a-z]+$/.test(value)))
            check(key, value, when);
          else look(value, when);
        }
      }
    };
    look(shot, clocks[i]);
    const all = everybody(shot).map(nameOf);
    if (new Set(all).size !== all.length) wrong.push(`shot ${i + 1}: somebody is there twice`);
  });
  return wrong;
}

test('every finished story becomes a whole plan by itself', () => {
  plans.forEach((plan, n) => {
    const { title } = STORIES[n];
    assert.deepEqual(faults(plan), [], title);
    const cuts = plan.shots.filter((s) => !s.continues);
    // A story that is directed line by line may cut as often as the short that this look was measured on: 34 cuts in 75 seconds.
    const most = DIRECTED[title] ? 34 : settings.shots.most;
    assert.ok(cuts.length >= settings.shots.least && cuts.length <= most, `${title}: ${cuts.length} camera shots`);
    assert.ok(plan.jokes.length >= settings.jokes.least, `${title}: ${plan.jokes.length} funny moments`);
    assert.ok(plan.twist > plan.shots.length / 2, `${title}: the twist comes late`);
    assert.deepEqual(
      plan.shots
        .map((s) => s.says)
        .join(' ')
        .split(/\s+/),
      STORIES[n].scenes
        .map((s) => s.narration)
        .join(' ')
        .split(/\s+/),
      `${title}: every word is kept`,
    );
    assert.ok(
      plan.shots.every((s) => everybody(s).length || s.crowds?.length),
      `${title}: no empty places`,
    );
    assert.ok(new Set(plan.shots.map((s) => s.where)).size >= 5, `${title}: the story goes places`);
  });
});

test('the moon story knows who is up there, who has the switch, and how much time is left', () => {
  const { shots } = directTown({ title: MOON, cast: {}, scenes: readyScenes(MOON) }, { settings });
  const shot = (text) => shots.find((s) => s.says.includes(text));
  const up = (text) => shot(text).people.filter((p) => p.do === 'dangle').map(nameOf);
  assert.deepEqual(up("That's my dad."), ['dad']);
  assert.deepEqual(up('had a suitcase'), ['dad']);
  assert.deepEqual(up('very quiet'), ['kevin'], 'since the one second');
  assert.deepEqual(up("Mike's turn"), ['kevin']);
  assert.ok(shot('in my bed').people.some((p) => nameOf(p) === 'dad'), 'dad is down here again');
  assert.ok(shots.slice(0, 5).every((s) => !/suitcase/.test(JSON.stringify(s))), 'the suitcase is a surprise');
  // Everybody can see where the pigeon is, except for the one who looks for it.
  const rides = (s) => (s.animals || []).find((a) => a.kind === 'pigeon' && a.stick)?.stick.to;
  for (const text of ['a wedding', 'a wall', 'another town', 'on my head']) assert.equal(rides(shot(text)), 'kevin', text);
  assert.ok(!rides(shot('Please move')) && !rides(shot('I pushed it')), 'only in between');
  // The clock on the post only runs down, until it is the next one's turn.
  const left = shots.flatMap((s) => (s.things || []).filter((t) => t.kind === 'switch' && t.left).map((t) => t.left.split(':').map(Number)));
  const [first, ...later] = left.map(([m, sec]) => m * 60 + sec);
  const again = later.lastIndexOf(9 * 60) < 0 ? later.length : later.findIndex((v, i) => i && v > later[i - 1]);
  assert.equal(first, 9 * 60);
  assert.ok(new Set(later).size > 4 && later.slice(0, again).every((v, i) => v <= (i ? later[i - 1] : first)), later.join(' '));
});

test('a line of the moon story can be changed or taken out', () => {
  const scenes = readyScenes(MOON);
  const told = (changed) => faults(directTown({ title: MOON, cast: {}, scenes: changed }, { settings }));
  for (const [i, s] of scenes.entries()) {
    if (!i) continue; // the first line says which story it is
    assert.deepEqual(told(scenes.map((x) => (x === s ? { ...x, narration: 'My teacher ate a very old sandwich.' } : x))), [], s.narration);
    assert.deepEqual(told(scenes.filter((x) => x !== s)), [], `without "${s.narration}"`);
  }
  assert.deepEqual(told(scenes.map((s) => ({ narration: s.narration, notes: { camera: 'close' } }))), []);
});

test('a plan only uses what the film engine has', () => {
  const lists = { do: [...known.moves, ...known.tricks], feel: known.feelings, kind: null, mood: known.light, size: known.sizes };
  plans.forEach((plan, n) => {
    for (const [i, shot] of plan.shots.entries()) {
      for (const p of everybody(shot)) {
        for (const beat of [p, ...(p.beats || [])]) {
          for (const key of ['do', 'feel'])
            if (beat[key]) assert.ok(lists[key].includes(beat[key]), `${STORIES[n].title}, shot ${i + 1}: ${key} "${beat[key]}"`);
        }
      }
      assert.ok(!shot.mood || lists.mood.includes(shot.mood), shot.mood);
      if (shot.place) assert.ok(known.rooms.includes(shot.place), shot.place);
      for (const c of [shot.camera, ...[shot.camera.then || []].flat()]) if (c.size) assert.ok(lists.size.includes(c.size), c.size);
      for (const s of shot.sounds || []) assert.ok(known.sounds.includes(s.play), JSON.stringify(s));
    }
  });
});

test('cameras are compared by where they look from', () => {
  const kevin = { on: 'kevin', size: 'full' };
  assert.ok(tooAlike({ ...kevin, from: 10 }, { ...kevin, from: 350 }), 'around north');
  assert.ok(!tooAlike({ ...kevin, from: 10 }, { ...kevin, from: 100 }));
  assert.ok(tooAlike(kevin, { ...kevin, side: 30, up: 6 }));
  assert.ok(!tooAlike(kevin, { ...kevin, on: 'mike' }) && !tooAlike(undefined, kevin));
});

test('two camera shots after each other never look the same', () => {
  // What the camera shows just before the cut: where it went last in that line, or where it was all along.
  const lastView = ({ then, ...camera }) => ({ ...camera, ...[then || []].flat().at(-1) });
  plans.forEach((plan, n) => {
    plan.shots.forEach((s, i) => {
      const before = plan.shots[i - 1];
      if (!i || s.continues || s.where !== before.where) return;
      const view = lastView(before.camera);
      if ((view.from === undefined) !== (s.camera.from === undefined)) return; // one from a side of the town, one from somebody's side
      assert.ok(!tooAlike(view, s.camera), `${STORIES[n].title}: ${before.says} | ${s.says}`);
    });
  });
});

test('a take over several lines is one piece: nobody vanishes, jumps or starts over', () => {
  const id = (p) => p.as || p.who || `${p.kind}|${p.at}`;
  const flat = (at) => (at.length > 2 ? [at[0], at[2]] : at);
  let lines = 0;
  plans.forEach((plan, n) => {
    const { shots: timed } = guessEpisode(plan);
    plan.shots.forEach((shot, i) => {
      if (!shot.continues) return;
      lines += 1;
      const before = plan.shots[i - 1];
      const where = `${STORIES[n].title}, shot ${i + 1}`;
      const crowds = (s) => (s.crowds || []).map(({ began: _, ...c }) => c);
      assert.deepEqual(crowds(shot), crowds(before), where);
      const light = (s) => [s.mood, s.fill, (s.lights || []).map(({ at, power }) => [at, power])];
      assert.deepEqual(light(shot), light(before), `${where}: the light stays`);
      for (const key of ['people', 'animals', 'things', 'cars', 'effects']) {
        const now = new Map((shot[key] || []).map((p) => [id(p), p]));
        for (const old of before[key] || []) {
          const p = now.get(id(old));
          assert.ok(p, `${where}: ${id(old)} is gone`);
          if (p.began) {
            const { began: _, ...same } = p;
            const { began = 0, ...first } = old;
            assert.deepEqual([p.began, same], [began + 1, first], `${where}: ${id(old)} goes on`);
          } else if (key === 'people' || key === 'animals') {
            assert.deepEqual(flat(p.at), flat(old.to || old.at), `${where}: ${id(old)} stays where they are, or is where they went`);
            if (!old.to) continue;
            const far = Math.hypot(flat(old.to)[0] - flat(old.at)[0], flat(old.to)[1] - flat(old.at)[1]);
            const { from, to } = timed[i - 1];
            assert.ok(far / (old.speed || SPEED[old.do]) < to - from, `${where}: ${id(old)} was still on the way`);
          }
        }
      }
    });
  });
  assert.ok(lines > 40);
});

test('nobody stands in a car', () => {
  const flat = (at) => (at.length > 2 ? [at[0], at[2]] : at);
  plans.forEach((plan, n) => {
    plan.shots.forEach((shot, i) => {
      const cars = (shot.cars || []).filter((c) => !(c.y > 1.5)).map((c) => [c.kind || 'hatch', c.at, c.face || 0]);
      if (!shot.place) cars.push(...PARKED.map(([kind, , x, z, face]) => [kind, [x, z], face]));
      for (const p of [
        ...(shot.people || []),
        ...(shot.crowds || []).flatMap((c) => (c.spots || []).map((at) => ({ who: 'a guest', at }))),
      ]) {
        if (p.rides || p.do === 'sky-fall') continue;
        for (const [kind, at, face] of cars)
          assert.ok(inCar(...flat(p.at), kind, at, (face * Math.PI) / 180) <= 0.2, `${STORIES[n].title}, shot ${i + 1}: ${p.as || p.who}`);
      }
    });
  });
});

test('when nobody runs, the police stop a snail', () => {
  const tell = (...lines) => directTown({ title: 't', cast: {}, scenes: lines.map((narration) => ({ narration })) }, { settings });
  const plan = tell('In this town, running is illegal.', 'So nobody runs.', 'I was late for school.');
  const snails = plan.shots.flatMap((s) => (s.things || []).filter((t) => t.kind === 'snail'));
  assert.deepEqual(
    snails.map((t) => t.ticket.replace(/\n/g, ' ')),
    ['TOO FAST', 'TOO FAST AGAIN'],
  );
  assert.deepEqual(faults(plan), []);
});

test('a mayor who turns out to be a goose is there once', () => {
  const plan = directTown(
    { title: 't', cast: {}, scenes: ['Then the mayor did it.', 'In this town, the mayor is a goose,'].map((narration) => ({ narration })) },
    { settings: { ...settings, shots: { least: 1, most: 2 } } },
  );
  assert.deepEqual(faults(plan), []);
  assert.equal(plan.shots.at(-1).animals.filter((a) => a.as === 'mayor').length, 1);
});

test('a change by hand shows in its own line and leaves the other lines alone', () => {
  const story = STORIES[1];
  const usual = plans[1];
  const line = 4;
  for (const notes of [
    { do: 'dance' },
    { feel: 'cry' },
    { hold: 'pizza' },
    { camera: 'eyes' },
    { who: 'grandma' },
    { moment: 'launch' },
    { crowd: 20 },
    { again: 1 },
  ]) {
    const plan = withNotes(story, line, notes);
    const what = JSON.stringify(notes);
    const of = (p, i) => JSON.stringify(p.shots.filter((s) => s.line === i));
    assert.notEqual(of(plan, line), of(usual, line), `${what} is seen`);
    const others = story.scenes.map((_, i) => i).filter((i) => i !== line && of(plan, i) !== of(usual, i));
    assert.ok(others.length <= 2, `${what} also changed lines ${others.map((i) => i + 1)}`);
    assert.deepEqual(faults(plan), [], what);
  }
  // Another place counts until the story goes somewhere else.
  const plan = withNotes(story, line, { place: 'club', light: 'night' });
  assert.equal(plan.shots.find((s) => s.line === line).place, 'club');
});

test('everything in the lists of the page can be chosen for any line', () => {
  const lists = {
    who: choices.WHO,
    do: choices.DOES,
    feel: choices.FEELS,
    hold: choices.HOLDS,
    camera: choices.CLOSENESS,
    moment: choices.MOMENT,
    crowd: choices.CROWD,
    place: choices.PLACE,
    light: choices.LIGHT,
  };
  let turn = 0;
  for (const [key, list] of Object.entries(lists)) {
    for (const value of Object.keys(list)) {
      const n = turn % STORIES.length;
      const line = (turn * 7) % STORIES[n].scenes.length;
      turn += 1;
      const notes = choices.cleanNotes({ [key]: value });
      assert.ok(notes && key in notes, `${key}=${value} is kept`);
      assert.deepEqual(faults(withNotes(STORIES[n], line, notes)), [], `${key}=${value} in ${STORIES[n].title}, line ${line + 1}`);
    }
  }
  assert.equal(choices.cleanNotes({ place: 'the moon', do: 'constructor', camera: 5 }), null);
});

test('the weather in the words is the weather in the picture, until something else is said', () => {
  const lines = [
    ['In this town, it rains every day.', 'rain', ['rain']],
    ['So everybody owns a boat.', 'rain', ['rain']],
    ['Then it snowed.', 'snow', ['snow']],
    ['The mayor blamed me.', 'snow', ['snow']],
    ['Then the sun came out.', 'day', []],
  ];
  const plan = directTown({ title: 'weather', scenes: lines.map(([narration]) => ({ narration })) }, { settings });
  const falling = (s) => (s.effects || []).map((e) => e.kind).filter((kind) => kind === 'rain' || kind === 'snow');
  assert.deepEqual(
    plan.shots.map((s) => [s.says, s.mood, falling(s)]),
    lines,
  );
  const hats = directTown({ title: 'hats', scenes: [{ narration: 'In this town, it rained hats.' }] }, { settings });
  assert.deepEqual(falling(hats.shots[0]), [], 'hats fall from a dry sky');
});

test('the camera always follows somebody who is there, also when only a crowd of animals runs', () => {
  for (const line of [
    'Nine hundred dogs chased one ball.',
    'A rabbit ran after nine hundred dogs.',
    'All the cats chased all the cows.',
    'Four thousand pigeons ran after him.',
    'The stairs ran after nine hundred dogs.',
    'Twelve cows chased the mayor.',
    'My teacher chased four thousand pigeons.',
  ]) {
    const scenes = ['In this town, every dog has a job.', line, 'Down the street.'].map((narration) => ({ narration }));
    for (const shot of directTown({ title: 'chase', cast: {}, scenes }, { settings }).shots) {
      const here = new Set([...everybody(shot).map(nameOf), ...(shot.cars || []).map((car) => car.as)]);
      const followed = [shot.camera, ...[shot.camera.then || []].flat()].flatMap((camera) => camera.on || []);
      const seen = everybody(shot).map((p) => p.look);
      for (const id of [...followed, ...seen])
        if (typeof id === 'string' && !['camera', 'nothing'].includes(id)) assert.ok(here.has(id), `"${line}", ${shot.says}: nobody called ${id}`);
    }
  }
});

test('names and people who are animals are kept in mind through the whole story', () => {
  const plan = directLines(
    'In this town, the school bell is a man called Gary.',
    'Gary said, "Ding."',
    'The police are pigeons.',
    'Officer Greg stopped my dad.',
    'So my dad got a lawyer.',
    'His lawyer is a dog.',
    'His lawyer said, "Woof."',
    'The old man next door laughed.',
  );
  const about = (words) => plan.shots.find((s) => s.says.includes(words));
  const there = (words) => everybody(about(words)).map(nameOf);
  assert.ok(there('Ding').includes('man'), 'Gary is the man from the first line');
  assert.ok(about('Ding').people.find((p) => p.who === 'man').talk, 'and he says it himself');
  const greg = about('stopped my dad').animals.find((a) => a.as === 'greg');
  assert.equal(greg.kind, 'pigeon', 'the police are pigeons from then on');
  assert.equal(greg.hat.kind, 'police', 'with their cap');
  assert.ok(there('got a lawyer').includes('lawyer'));
  const lawyer = about('Woof').animals.find((a) => a.as === 'lawyer');
  assert.equal(lawyer.kind, 'dog');
  assert.ok(lawyer.talk, 'the dog says it, and not dad');
  assert.ok(there('old man').includes('oldman'));
});

test('whoever does it too shows what everybody did, and whoever is out of breath stands still', () => {
  const lines = ['In this town, nobody runs.', 'I ran out of breath.', 'The teacher counted us. "Sixty-five... sixty-six..."', '"SIX SEVEN!"', 'The mayor yelled, "Stop doing that!"', 'Then the mayor did it.', 'Nobody did it.'];
  const shots = directTown({ title: 'x', cast: {}, scenes: lines.map((narration) => ({ narration })) }, { settings }).shots;
  const about = (words) => shots.find((s) => words.test(s.says));
  const does = (who, words) => { const p = everybody(about(words)).find((x) => nameOf(x) === who); return [p.do, ...(p.beats || []).map((b) => b.do)]; };
  assert.ok(does('mayor', /mayor did it/).includes('six-seven'));
  assert.ok(does('kevin', /out of breath/).includes('pant') && !does('kevin', /out of breath/).includes('run'));
  assert.ok(!everybody(about(/Nobody did it/)).some((p) => p.do === 'six-seven'), 'nobody is nobody');
});

test('where kids fall from the sky, a rabbit problem rains rabbits, and all the kids walk home with whoever takes them', () => {
  const told = (lines) => directTown({ title: 'x', cast: {}, scenes: lines.map((narration) => ({ narration })) }, { settings }).shots;
  const rule = 'In this town, every time somebody yawns, a kid falls out of the sky.';
  const lines = ['So nobody yawns.', 'It rained kids until lunch.', 'The teacher counted them.', 'So I took them all home.', 'Then my rabbit yawned.', 'Now we have a rabbit problem.'];
  const shots = told([rule, ...lines]);
  const home = shots.find((s) => /them all/.test(s.says));
  assert.equal(home.people[0].who, 'kevin');
  assert.ok(home.crowds[0]?.of.length >= 9 && home.crowds[0].of.every((id) => id.startsWith('kid-')), 'all of them are kids');
  const rabbits = (s) => (s.animals || []).filter((a) => a.kind === 'rabbit');
  assert.ok(rabbits(shots.at(-1)).length >= 9 && rabbits(shots.at(-1)).every((a) => a.do === 'sky-fall'));
  // Where nothing falls, there are simply many of them.
  const plain = told(['In this town, everybody has to wave at cows.', ...lines.slice(0, 1), 'I waved at a rabbit.', 'Now we have a rabbit problem.']).at(-1);
  assert.ok(rabbits(plain).length > 1 && rabbits(plain).every((a) => a.do !== 'sky-fall'), `${rabbits(plain).length} rabbits`);
});

test('an animal keeps the name the story gives it, and falls from the sky itself', () => {
  const plan = directLines(
    'In this town, I have a goose named Peter.',
    'Peter stole a sandwich.',
    'So Peter ran home.',
    'Then a cow fell from the sky.',
    'Four thousand pigeons landed on the street.',
    'A teacher landed on a goose.',
  );
  const about = (words) => plan.shots.find((s) => s.says.includes(words));
  assert.equal(about('stole a sandwich').moment, 'grab');
  assert.ok(about('stole a sandwich').animals.some((a) => a.kind === 'goose' && a.do === 'run'));
  assert.ok(about('ran home').animals.some((a) => a.kind === 'goose' && a.do === 'run'), 'Peter runs, and not the boy');
  assert.ok(!(about('ran home').people || []).some((p) => p.who === 'kevin' && p.do === 'run'));
  const falls = (words) => everybody(about(words)).filter((p) => p.do === 'sky-fall').map((p) => p.kind || p.who);
  assert.deepEqual(falls('cow fell'), ['cow']);
  assert.ok(falls('Four thousand').length > 6 && falls('Four thousand').every((kind) => kind === 'pigeon'), 'a whole flock');
  assert.deepEqual(falls('landed on a goose'), ['teacher']);
});

test('a crowd that runs at us is still in the picture when the line is over', () => {
  for (const line of ['So everybody ran home.', 'Then the whole town ran down the street as fast as it could.', 'Everybody ran.']) {
    const { shots } = guessEpisode(directLines('In this town, nobody runs.', line));
    const shot = shots.find((s) => s.crowds?.some((x) => x.do === 'run'));
    const { spots, go } = shot.crowds.find((x) => x.do === 'run');
    const along = (at) => at[0] * go[0] + at.at(-1) * go[1];
    const ahead = spots.filter((q) => along(q) + SPEED.run * (shot.to - shot.from) < along(shot.camera.eyeTo) - 2);
    assert.ok(ahead.length > spots.length / 2, `"${line}": ${ahead.length} of ${spots.length} are still in front of the camera`);
  }
});

test('one crowd goes in and we see their backs, the next one comes out, and no picture is empty', () => {
  const plan = directLines(
    'In this town, the school bell is a man called Gary.',
    'He stands in the hallway.',
    'One ding, everybody goes in.',
    'One ding, everybody goes out.',
    'Then I stood in front of the school.',
    'Everybody ran back into the school.',
    'Everybody ran out.',
  );
  const crowd = (words) => plan.shots.find((s) => s.says.includes(words)).crowds?.[0];
  assert.ok(crowd('goes in').go[1] < 0 && crowd('goes in').face % 360 === 180, 'away from us');
  assert.ok(crowd('goes out').go[1] > 0 && crowd('goes out').face % 360 === 0, 'towards us');
  for (const words of ['back into', 'ran out']) assert.ok(crowd(words).spots.length >= 4, `${words}: somebody has to be there`);
});

test('small words do not turn into big scenes', () => {
  const plan = directLines(
    'In this town, everybody has to be home by nine.',
    'A man called Peter lives here.',
    'At night, the diner calls it lunch.',
    'That was in March.',
    'My dad bit the judge.',
    'She cooks for the mayor.',
    'Everybody marched to the town hall.',
    'Then a man called the police.',
  );
  const about = (words) => plan.shots.find((s) => s.says.includes(words));
  const phones = (words) => everybody(about(words)).filter((p) => !p.extra && [p.hold].flat().some((h) => (h?.kind || h) === 'phone'));
  assert.equal(phones('called Peter').length, 0, 'a name is no phone call');
  assert.equal(phones('calls it lunch').length, 0, 'and neither is a word for something');
  assert.equal(phones('called the police').length, 1, 'but this is one');
  assert.ok(!everybody(about('in March')).some((p) => p.do === 'march'), 'a month is not a parade');
  assert.ok(!everybody(about('bit the judge')).some((p) => p.do === 'eat'), 'and a judge is no meal');
  assert.ok(!everybody(about('She cooks')).some((p) => p.who === 'baker'), 'nobody else comes in to cook');
  const parade = about('Everybody marched');
  assert.ok([...everybody(parade), ...(parade.crowds || [])].some((p) => p.do === 'march'), 'but a parade is one');
});

test('a car somebody lives in, a wedding somebody runs through, and a fridge that was there before', () => {
  const plan = directLines(
    'In this town, the police are pigeons.',
    'So we live in the car now.',
    'The man in the next car is my godfather.',
    'Now a pigeon drives his car.',
    'Then a dog stole my shoe.',
    'I chased it down the street.',
    'It ran right through a wedding.',
    'That night, I slept in my own bed.',
    'In the morning, I went to the kitchen.',
    'There was a pigeon in front of the fridge.',
    'That means stop.',
  );
  const about = (words) => plan.shots.find((s) => s.says.includes(words));
  assert.equal(about('live in the car').moment, 'stuck');
  assert.ok(about('live in the car').cars.length >= 2, 'one car behind the other');
  const [at] = about('drives his car').animals;
  assert.deepEqual([at.kind, at.do, at.rides], ['pigeon', 'drive', 'their-car']);
  assert.equal(about('drives his car').cars[0].tint, about('live in the car').cars[0].tint, 'a car that was seen before is still red');
  assert.equal(about('through a wedding').moment, 'wedding');
  assert.ok(everybody(about('through a wedding')).some((p) => p.kind === 'dog'), 'it is the dog that runs');
  const night = about('my own bed');
  assert.equal(night.people.find((p) => p.who === 'kevin').do, 'lie-back', 'nobody sleeps on his feet beside a bed');
  const fridge = about('the fridge');
  assert.equal(fridge.where, 'kitchen');
  assert.ok(!(fridge.things || []).some((t) => t.kind === 'fridge'), 'the kitchen has one already');
  const pigeon = (words) => about(words).animals.find((a) => a.kind === 'pigeon');
  assert.deepEqual(pigeon('That means stop').at, pigeon('the fridge').at, 'and the pigeon stays in front of it');
});

test('grandma says on the street what she says on the street', () => {
  const plan = directLines(
    'In this town, nobody walks.',
    'Then my grandma got out on the street.',
    'She said, "I\'ll walk."',
    'She was home in one minute.',
  );
  const about = (words) => plan.shots.find((s) => s.says.includes(words));
  assert.equal(about('I\'ll walk').where, about('got out').where);
  assert.equal(about('home in one minute').where, 'home');
});

test('strange, short and empty lines still make a plan', () => {
  for (const lines of [
    ['Hi.'],
    ['In this town, it rains.', '', '"', 'And?'],
    ['In this town, 404 geese owe me $5.', 'constructor.', 'Hé, señor Müller!'],
    ['x'.repeat(400)],
  ]) {
    const scenes = lines.map((narration) => ({ narration }));
    assert.deepEqual(faults(directTown({ title: 't', cast: {}, scenes }, { settings })), [], lines.join('|'));
  }
});

test('moments can be words, numbers and both', () => {
  const words = [
    ['a', 1, 1.2],
    ['kid', 1.2, 1.5],
    ['falls', 1.6, 2],
    ['a', 2.1, 2.2],
  ].map(([text, start, end]) => ({ text, start, end }));
  const when = clockOf({ from: 1, to: 3, words });
  const near = (moment, seconds) => assert.ok(Math.abs(when(moment) - seconds) < 1e-9, `${moment} is ${when(moment)}`);
  near('kid', 0.2);
  near('kid.end', 0.5);
  near('a#2', 1.1);
  near('falls+0.4-0.1', 0.9);
  near('end-0.5', 1.5);
  near('start+0.25', 0.25);
  near(0.7, 0.7);
  assert.equal(when(undefined, 9), 9);
  assert.throws(() => when('goose'), /"goose" is not said in this shot/);
});

test('words that were heard wrong still get their time', () => {
  const heard = [
    ['In', 0.1, 0.2],
    ['this', 0.2, 0.4],
    ['town', 0.4, 0.8],
    ['us', 1, 1.2],
    ['falls', 1.6, 2],
  ].map(([text, start, end]) => ({ text, start, end }));
  const words = matchWords(wordsOf('In this town, "huss" everybody falls.'), heard, 0, 2.2);
  assert.deepEqual(
    words.map((w) => Number(w.start.toFixed(1))),
    [0.1, 0.2, 0.4, 1, 1.2, 1.6],
  );
  assert.ok(words.every((w, i) => w.end > w.start && (!i || w.start >= words[i - 1].start)));
  // Nothing heard at all: the time is shared.
  const guessed = matchWords(wordsOf('one two three'), [], 0, 1.5);
  assert.ok(guessed.every((w, i) => w.end > w.start && (!i || w.start >= guessed[i - 1].end)) && guessed[2].end <= 1.5);
  assert.deepEqual(wordsOf('Forty-one sons!'), ['Forty-', 'one', 'sons!']);
});

test('cuts follow the words', () => {
  const cuts = cutsOf([{ says: 'a' }, { says: 'b', hold: 0.6 }, { lasts: 1.5 }], [{ start: 0.1, end: 1 }, { start: 1.4, end: 2 }, null]);
  assert.deepEqual(cuts, [
    { from: 0, to: 1.35 },
    { from: 1.35, to: 2.6 },
    { from: 2.6, to: 4.1 },
  ]);
});

test('captions come in small groups, and stay off faces', () => {
  const said = wordsOf('In this town, every time you lie, a goose appears. So nobody lies.');
  let at = 0;
  const words = said.map((text, i) => ({ text, start: at, end: (at += 0.25), shot: i < 10 ? 0 : 1 }));
  for (const most of [1, 2, 4]) {
    const groups = groupWords(
      words.map((w) => ({ ...w })),
      { most, letters: Math.max(15, most * 4 - 1) },
    );
    assert.ok(
      groups.every((g) => g.words.length <= most),
      `at most ${most}`,
    );
    assert.deepEqual(
      groups.flatMap((g) => g.words.map((w) => w.text)).join(' '),
      'In this town every time you lie a goose appears So nobody lies',
    );
    assert.ok(
      groups.every((g, i) => g.end > g.start && (!i || g.start >= groups[i - 1].end - 1e-6)),
      'one group at a time',
    );
  }
  const covers = (y, box) => y + 0.075 > box.top && y - 0.075 < box.bottom;
  const face = { left: 0.3, right: 0.7, top: 0.55, bottom: 0.75 };
  assert.ok(!covers(placeCaption([face]), face));
  // A face that fills the picture: over the forehead, not over the eyes or the mouth.
  const huge = { left: -0.1, right: 1.1, top: 0.05, bottom: 0.85 };
  assert.ok(placeCaption([huge]) < huge.top + 0.36 * 0.8);
});

test('a body goes over a curb in small steps, and never down the side of the tower', () => {
  for (const [from, to] of [
    [0, 16],
    [16, 0],
  ]) {
    let last = slope(from, 40);
    for (let i = 1; i <= 400; i += 1) {
      const now = slope(from + ((to - from) * i) / 400, 40);
      assert.ok(Math.abs(now - last) < 0.03, 'no jump at the edge of the road or the lawn');
      last = now;
    }
    assert.equal(last, ground(to, 40));
  }
  assert.ok(Math.abs(slope(TOWER.at[0] + TOWER.reach - 0.2, TOWER.at[1]) - TOWER.high) < 1e-6);
});

const directLines = (...lines) => directTown({ title: 'test', cast: {}, scenes: lines.map((narration) => ({ narration })) }, { settings });

test('stairs and a toilet come to life when the story lets them, and only then', () => {
  const plan = directLines(
    'In this town, stairs only work if you compliment them.',
    'The stairs said, "You said that yesterday."',
    'I said, "Nice railing?"',
    'Then the stairs ran away.',
    'So I chased them.',
    'They carried me all the way up.',
    'I opened the door to the toilet.',
    'The toilet said, "And what about me?"',
  );
  assert.deepEqual(faults(plan), []);
  const shot = (words) => plan.shots.find((s) => s.says.includes(words));
  const alive = (words, kind) => shot(words).animals.find((a) => a.kind === kind);
  assert.ok(alive('stairs only work', 'stairs'), 'they are there from the first line on');
  assert.ok(alive('You said that', 'stairs').talk, 'they move their own mouth');
  assert.ok(!everybody(shot('You said that')).some((p) => p.who && p.talk), 'and nobody else does');
  assert.ok(alive('Nice railing', 'stairs'), 'whoever is spoken to is in the picture');
  assert.equal(alive('ran away', 'stairs').do, 'run');
  assert.ok(alive('chased them', 'stairs'), '"them" are the stairs');
  assert.equal(shot('carried me').people.find((p) => p.who === 'kevin').rides, 'stairs');
  assert.ok(alive('opened the door', 'toilet'), 'whoever speaks next stands behind the door');
  assert.ok(alive('what about me', 'toilet').talk);

  const plain = directLines('In this town, nobody can be late.', 'I went up the stairs.', 'Then I ran to the toilet.');
  for (const s of plain.shots) assert.ok(!everybody(s).some((a) => ['stairs', 'toilet'].includes(a.kind)), s.says);
});

test('whoever says something to me looks at me, whatever name is in it', () => {
  const plan = directLines(
    'In this town, kids fall from the sky.',
    'A kid landed in the wedding cake.',
    'He looked at me and said, "Dad?"',
    'I said, "I am nine."',
  );
  const people = everybody(plan.shots.find((s) => s.says.includes('Dad?')));
  assert.equal(people.find((p) => p.talk).look, 'kevin');
  assert.ok(!people.some((p) => p.who === 'dad'), 'so nobody sends for the real one');
});

test('things turn up on their word, next to the right person', () => {
  const plan = directLines(
    'In this town, it is illegal to smile.',
    'Nobody argued, because Grandma owns a tank.',
    'Chad bought forty bags of pepper.',
    "Mom put a bucket on Kevin's head.",
    'He bought a burger.',
    'By lunch, the town had two hundred mayors.',
    'Mike got ten years.',
    'It was the mayor, in his pajamas, with a teddy bear.',
  );
  const shot = (words) => plan.shots.find((s) => s.says.includes(words));
  const things = (words, kind) => (shot(words).things || []).filter((o) => o.kind === kind);
  const people = (words) => everybody(shot(words)).map(nameOf);
  assert.equal(things('smile', 'nosign')[0].text, 'SMILING');
  const [tank] = things('tank', 'tank');
  assert.match(tank.enter.at, /^tank/, 'it lands on its own word');
  assert.deepEqual(people('tank'), ['grandma']);
  assert.ok(things('pepper', 'shaker').length > 6, 'forty is a heap');
  assert.equal(things('bucket', 'bucket')[0].stick.to, 'kevin');
  assert.ok(people('bucket').includes('mom'));
  assert.equal(everybody(shot('burger')).find((p) => p.hold)?.hold.kind, 'burger');
  assert.equal(things('burger', 'bucket').length, 1, 'and the bucket is still on his head');
  assert.ok(everybody(shot('hundred mayors')).filter((p) => p.who === 'mayor').length > 6);
  assert.equal(shot('ten years').stamps[0].text, 'TEN YEARS');
  assert.ok(people('ten years').includes('mike'));
  assert.equal(things('pajamas', 'hat')[0].stick.to, 'mayor');
  assert.deepEqual(people('teddy'), ['mayor']);
});

test('signs, numbers and crowds of twins are read from plain words', () => {
  const signs = (text) => banned(text).map((x) => x.text);
  assert.deepEqual(signs('The cat banned Mondays, vacuum cleaners, and Dad.'), ['MONDAYS', 'VACUUM CLEANERS', 'DAD']);
  assert.deepEqual(signs('Somebody made the moon illegal.'), ['MOON']);
  assert.deepEqual(signs('It is against the law to run.'), ['RUNNING']);
  assert.deepEqual(signs('Dad got banned three more times.'), ['DAD']);
  assert.deepEqual(signs('The mayor banned Dad again.'), ['DAD']);
  assert.deepEqual(signs('The mayor smiled.'), []);
  assert.deepEqual(
    ['two ', 'forty bags of ', 'a ', 'the whole box was full of '].map((words) => howMany(words, false)),
    [2, 16, 1, 16],
  );
  assert.equal(twins('Behind Kevin, two hundred mayors went home.').who, 'mayor');
  assert.equal(twins('The mayor went home.'), null);
  assert.equal(inStock('He hid under his bed.'), null, 'that one is in his bedroom already');
  assert.equal(inStock('Dad sold the car for a horse.').what, 'horse');
});

test('the whole town meets outside, because it does not fit in a room', () => {
  const plan = directLines('In this town, it is illegal to smile.', 'Kevin walked into the bank.', 'The whole town held their breath.');
  const [bank, town] = ['bank', 'whole town'].map((words) => plan.shots.find((s) => s.says.includes(words)));
  assert.equal(bank.place, 'bank');
  assert.ok(!town.place, town.place);
});

test('whoever is asleep stays asleep, and a surprise stays in the room where it was found', () => {
  const plan = directLines(
    'In this town, sleeping is illegal.',
    'Mike sleeps standing up, in the middle of the road.',
    'Cars drive around him.',
    'One night, Kevin hid under his bed.',
    'Somebody was already there.',
    'It was the mayor.',
    'The mayor whispered, "I made the law so I could have the quiet."',
  );
  const about = (words) => plan.shots.find((s) => s.says.includes(words));
  const does = (words, who) => about(words).people.find((p) => p.who === who)?.do;
  for (const words of ['Mike sleeps', 'middle of the road', 'Cars drive']) assert.equal(does(words, 'mike'), 'slump', words);
  assert.equal(does('already there', 'kevin'), 'gasp');
  assert.ok(!about('already there').people.some((p) => p.who === 'mike'), 'nobody knows yet who it is');
  for (const words of ['It was the mayor', 'made the law']) assert.equal(about(words).place, 'bedroom', words);
  assert.equal(about('made the law').mood, 'night');
});

test('a town that fell asleep sleeps on, until somebody wakes it', () => {
  const plan = directLines(
    'In this town, sleeping is illegal.',
    'Mike sleeps standing up, in the middle of the road.',
    'Cars drive around him.',
    'The whole town fell asleep in the street.',
    'Even Officer Greg was snoring standing up, just like Mike.',
    'Only Homeless Dave was awake.',
    'The next morning, everybody woke up.',
    'Kevin went to the park.',
  );
  const about = (words) => plan.shots.find((s) => s.says.includes(words));
  const person = (words, who) => about(words).people.find((p) => p.who === who);
  assert.equal(about('Mike sleeps').where, 'street', 'the first half of the line happens on the road too');
  assert.equal(about('Cars drive').moment, 'swerve');
  assert.equal(about('Cars drive').cars.length, 2);
  for (const [words, who] of [
    ['Cars drive', 'mike'],
    ['Greg was snoring', 'greg'],
    ['just like Mike', 'mike'],
  ])
    assert.equal(person(words, who).feel, 'asleep', words);
  for (const words of ['Greg was snoring', 'Only Homeless Dave'])
    for (const p of about(words).people.filter((x) => x.extra)) assert.equal(p.feel, 'asleep', words);
  assert.notEqual(person('Only Homeless Dave', 'dave').feel, 'asleep');
  assert.ok(!about('to the park').people.some((p) => p.feel === 'asleep'), 'the next day they are up again');
});

test('whoever sleeps in a bed stays in it, and is filmed from above', () => {
  const plan = directLines(
    'In this town, sleeping is illegal.',
    'Chad bought a robot to sleep for him.',
    'Kevin ran home, but somebody was already in his bed.',
    'The mayor was sleeping in it with a teddy bear.',
    'The mayor whispered, "I made the law so I could have some quiet."',
  );
  const about = (words) => plan.shots.find((s) => s.says.includes(words));
  const mayor = (words) => about(words).people.find((p) => p.who === 'mayor');
  assert.ok(!about('Chad bought').people.some((p) => p.feel === 'asleep'), 'the robot was for that');
  assert.equal(about('already in his bed').people.find((p) => p.who === 'kevin').do, 'gasp');
  assert.equal(about('teddy bear').moment, 'sleep');
  assert.deepEqual([mayor('teddy bear').do, mayor('teddy bear').feel], ['lie-back', 'asleep']);
  assert.deepEqual(mayor('made the law').at, mayor('teddy bear').at);
  assert.equal(mayor('made the law').do, 'lie-back');
  assert.ok(mayor('made the law').talk);
  const kinds = about('made the law').things.map((o) => o.kind);
  for (const kind of ['teddy', 'blanket', 'hat']) assert.ok(kinds.includes(kind), kind);
  const { eye } = about('made the law').camera;
  assert.ok(eye[1] > 5, 'over the blanket');
});

test('somebody without secrets goes on thinking until he points at somebody else', () => {
  const plan = directLines(
    'In this town, you pay for everything with secrets.',
    'Mike wanted a soda.',
    'The cashier said, "That\'ll be one secret."',
    "But Mike didn't have any secrets, so he used Kevin's.",
  );
  const [before, now] = ["didn't", 'used'].map((word) =>
    plan.shots.find((s) => s.says.includes(word)).people.find((p) => p.who === 'mike'),
  );
  assert.equal(before.beats.at(-1).do, 'think');
  assert.equal(now.do, 'think');
  assert.equal(now.beats[0].do, 'point');
});

test('everything in the storeroom has words, and everything with words is in the storeroom', () => {
  for (const { what, hat } of STOCK) assert.ok(known.things.includes(what), `${what} ${hat || ''}`);
});

test('nobody moves their lips when a thing without a face talks', () => {
  const plan = directLines('In this town, kitchens have opinions.', 'The fridge said, "Close me."', 'I said, "Sorry."');
  const talking = (words) => everybody(plan.shots.find((s) => s.says.includes(words))).filter((p) => p.talk);
  assert.equal(talking('Close me').length, 0);
  assert.deepEqual(talking('Sorry').map(nameOf), ['kevin']);
});

test('episode settings follow each other and stay sensible', () => {
  const usual = adjustSettings({});
  assert.deepEqual(
    [usual.length.ideal, usual.words, usual.shots, usual.jokes, usual.narrator.wordsAMinute],
    [70, { least: 190, most: 220 }, { least: 15, most: 25 }, { least: 4, most: 6 }, 210],
  );
  assert.equal(usual.picture.fps, 30);
  assert.ok(lineCount(usual) >= 30 && lineCount(usual) <= 40, `${lineCount(usual)} lines`);
  const short = adjustSettings(usual, { length: { ideal: 35 } });
  assert.ok(short.length.least < 35 && short.length.most > 35);
  assert.ok(short.words.most < 120 && short.words.least > 80, 'a shorter video has fewer words');
  assert.ok(short.shots.most < usual.shots.most);
  const slow = adjustSettings(usual, { narrator: { wordsAMinute: 180 } });
  assert.ok(slow.words.most < usual.words.most, 'a slower narrator says fewer words in the same time');
  assert.equal(slow.length.ideal, 70);
  const wild = adjustSettings(usual, {
    length: { ideal: 9000 },
    words: { least: 'x', most: -4 },
    narrator: { pitch: 99, wordsAMinute: 'fast' },
    captions: { most: 40 },
    picture: { fps: 7 },
    evil: true,
  });
  assert.equal(wild.length.ideal, 120);
  assert.ok(wild.words.least <= wild.words.most && wild.words.least >= 20);
  assert.ok(wild.narrator.pitch <= 2 && Number.isFinite(wild.narrator.wordsAMinute));
  assert.ok(wild.captions.most <= 5 && [30, 60].includes(wild.picture.fps));
  assert.ok(!('evil' in wild));
  assert.deepEqual(adjustSettings(wild, { standard: true }), usual);
});
