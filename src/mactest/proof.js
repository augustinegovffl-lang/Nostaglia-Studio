// What is proven about each part of the app, and by what. That something is built proves nothing yet, so every kind of proof has its own column:
// the tests that run before every new version, whole runs with stand-ins in place of the AI models, runs with the real models on another computer,
// and this Mac. The first ones were counted there and are written down here by hand. The last one comes from the test of this Mac, see index.js, and
// from nowhere else: as long as nobody has pressed that button, it stays empty.
import fs from 'node:fs';

export const COUNTED_ON = 'December 30, 2026';
// tests: the files in test/, or [file, which of its tests]. pretend: a whole run with stand-ins. real: with the real models, but not on this Mac. station: the part of
// the test of this Mac that shows it, and shows: what it wrote down there that says the most (only: nothing else there says anything about it). partly: which column shows that it works only in part.
// Null means that nobody has shown it that way.
export const PARTS = [
  { id: 'video', name: 'Autonomous job execution', tests: ['autopilot-engine', 'autopilot-server', 'autopilot-stories', 'autopilot-watch', 'making'], station: 'video', shows: 'The video is finished',
    pretend: 'All 33 finished stories that can be painted went through it, from the idea to the report. None failed.', real: null },
  { id: 'lab', name: 'AI Lab experiments', tests: ['lab'], station: 'lab', shows: 'Only one thing is different',
    pretend: 'Three first lines for one story. Everything else in the three videos was the same.',
    real: 'Of two texts, Gemma chose the better one in 35 of 39 pairs of stories, 27 of 30 first lines and 12 of 12 ideas.' },
  { id: 'inspect', partly: 'real', name: 'Visual inspection', tests: ['inspect', 'eyes', 'worth', 'review'], station: 'inspect', shows: 'Mistakes that can be measured',
    pretend: 'Black, flashes, a still picture, a cut that nobody planned, a zoomed still, no voice and a voice that is too quiet were put into a film. All were found.',
    real: 'In 39 scenes of three older videos Gemma found 17 of 18 doubled or strange people (1 false alarm), 10 of 15 missing things (1 false alarm) and only 2 of 7 changed clothes (none).' },
  { id: 'story', partly: 'real', name: 'Is a story worth watching', tests: ['stories', 'story', 'understand'], station: null,
    pretend: null, real: 'Gemma noticed 9 of 10 stories without a plot and called none of 17 finished ones bad. It can\'t tell a weak story from a good one.' },
  { id: 'repair', name: 'Automatic scene repair', tests: ['repair', 'mend'], station: 'repair', shows: 'The mistake is gone', pretend: 'Only the broken scene was made again. The files of the others stayed the same, and the better version was kept.', real: null },
  { id: 'memory', name: 'Memory, feedback and your taste', tests: ['learning', 'taste', 'record'], station: 'memory', shows: 'The next video begins with what you liked', pretend: 'After an opinion the app was closed and opened. The next video began with that opinion.', real: null },
  { id: 'crash', name: 'Crash recovery', tests: ['autopilot-crash', ['autopilot-engine', /fell over|loses nothing/], ['mend', /after a crash/]], station: 'crash', shows: 'It goes on by itself', pretend: 'The app was ended in the middle of painting. It went on at the same step. After about 120 crashes, stops and pauses at random moments every video was finished, and whole.', real: null },
  { id: 'stop', name: 'Emergency stop', tests: [['autopilot-engine', /emergency stop/], ['autopilot-server', /emergency stop/]], station: 'stop', shows: 'Everything ends at once', pretend: 'In the middle of filming every program was gone in less than a second, and nothing began again by itself. At random moments it took about a second at most.', real: null },
  { id: 'room', name: 'Resource management', tests: [['autopilot-engine', /limits of this Mac|stays awake|in the way|take longer/], ['engine', /behind/]], station: 'room', shows: 'The memory was enough', pretend: 'It waits when the disk is too full, on battery and when the memory is short. Nothing stayed in the memory afterwards.', real: null },
  { id: 'town', name: 'In This Town without an open page', tests: ['drawer', 'autopilot-town'], station: 'town', shows: 'The town is drawn without an open page', pretend: null, real: 'A browser without a window drew 8.4 seconds of the town with captions while no page was open.' },
  { id: 'own', name: 'Your own characters, in three ways', tests: ['own-characters', 'own-films', 'animate', 'composite', 'figures3d', 'imports'], station: 'own', shows: 'The same scene in all three ways',
    pretend: 'Whole videos with figures that were drawn for the test, from the library to the finished file: your files moved, the video AI, and both together.', real: null },
  { id: 'you', name: 'You walk through a scene yourself, with hands', tests: ['you-in-scene', 'surroundings', ['own-characters', /hands it over/], ['figures3d', /with their own hand/]], station: 'own', shows: 'The Autopilot makes a small meeting with it by itself', only: true,
    pretend: null, real: 'A browser without a window drew 8.3 seconds of a meeting that the Autopilot had put together: the viewer picks up a can and hands it over, and the figure takes it with its own hand.' },
  { id: 'like', partly: 'real', name: 'Somebody twice or gone in what the video AI made of your pictures', tests: [['own-films', /noticed next to the picture/], ['expected', /who else is in a picture|as long as nobody changes|compared with the picture/], ['animate', /who can be seen in it/]], station: 'own', shows: 'Gemma notices when your figure is there twice, or gone', only: true,
    pretend: 'A second figure was put into a clip. It was noticed next to the first picture, and only that clip was filmed again.',
    real: 'The free tool "Things" noticed all 24 pictures in which a drawn figure was there twice, strange or gone, and called none of 18 good ones wrong. In 30 clips of two older videos it raised no false alarm, but in 12 it could not tell. How often Gemma is right, nobody has counted yet.' },
  { id: 'alike', partly: 'real', name: 'Your own pictures stay as they are', tests: ['alike'], station: 'film', shows: 'Everybody looks like the pictures that were brought in', only: true,
    pretend: null, real: 'Mistakes were put into pictures and short films that the app had drawn out of six test files: somebody else, melted lines, a larger head, another head, other colours. It noticed 1,543 of 1,655 and called none of 380 right ones wrong. It hardly notices a small pattern in other colours, and it can\'t tell anything about 3D files.' },
  { id: 'scenes', name: 'A whole first-person film, scene by scene', tests: ['scene-by-scene', 'mac-film'], station: 'film', shows: 'The Autopilot makes a film of seven scenes, and waits for a yes after each one', only: true,
    pretend: null, real: 'A browser without a window drew a film of seven scenes out of plain figures, 54 seconds: your own car, the way there, the can, the fuel, the glance, and how it drives away. After every scene it waited for a yes.' },
  { id: 'along', name: 'The video AI films your scenes, and your own files are laid over that', tests: ['along', 'along-more', 'along-next', 'which-film', 'lay-over', 'movement-own'], station: null,
    pretend: 'Films that go away from their drawing by as much as the one that your Mac made on December 29, 2 to 5 of 1080 points. Your files went along with them: they were off by half a point to 1 point usually, and by 1 to 2 when all of the ground was painted anew. A film that shows something else was thrown away, and the scene stayed as the app draws it.', real: null },
  { id: 'direction', name: 'Your direction, checked after every scene', tests: ['direction', 'shown', 'sounding'], station: 'film', shows: 'All scenes are joined to one film, and it keeps its direction', only: true,
    pretend: 'A film out of plain shapes that keeps 22 rules, such as one glance, one can and no jump between two scenes, and the same film with one rule broken at a time. Each was found, and no other one with it.', real: null },
  { id: 'ground', name: 'The ground stands still', tests: ['ground'], station: 'film', shows: 'The ground stands still', only: true,
    pretend: null, real: 'Small pieces of the ground were followed through seven scenes. Where the soil stands still they lie at most 0.8 of 1080 points beside themselves, where the wind took it along 1.5 to 8, and in a scene of a real Mac, in which the meadow shook, 5 to 10.' },
  { id: 'move', partly: 'real', name: 'Faces, things and steps', tests: ['sight'], station: 'inspect', shows: 'Faces, things and steps are measured', only: true,
    pretend: null, real: 'With three free tools: 91 of 100 scenes with somebody else (2 of 100 false alarms), 11 of 12 missing things (none of 20), 93 of 114 feet that slide (1 of 58). Hands with one finger too many: no tool notices them.' },
];

const titles = (file) => { try { return [...fs.readFileSync(new URL(`../../test/${file}.test.js`, import.meta.url), 'utf8').matchAll(/^test\('(.*?)', /gm)].map((m) => m[1]); } catch { return []; } };
const count = (tests) => tests.reduce((n, t) => { const [file, which = /./] = [t].flat(); return n + titles(file).filter((title) => which.test(title)).length; }, 0);
let counted = null; // the files don't change while the app is open
// What the test of this Mac says about it. When something did not work, that comes first.
function onThisMac(station, shows, only) {
  if (!station || ['waiting', 'working'].includes(station.state)) return null;
  if (only) {
    const note = station.notes.find((n) => n.name === shows);
    return note ? { state: note.ok === null ? 'left' : note.ok ? 'ok' : 'bad', says: note.says } : null;
  }
  const said = station.notes.find((n) => n.ok === false) ?? station.notes.find((n) => n.name === shows) ?? station.notes[0];
  return { state: station.state, says: station.error ? `It broke off: ${station.error}` : !said ? '' : said.ok ? `${said.name}. ${said.says}`.trim() : said.says };
}
// stations: what the test of this Mac has found out, see describeTest().
export function describeProof(stations) {
  counted ??= Object.fromEntries(PARTS.map((p) => [p.id, count(p.tests)]));
  return { on: COUNTED_ON, rows: PARTS.map(({ id, name, station, shows, only = false, built = true, pretend, real, partly = null }) => ({ id, name, built, partly, tests: counted[id], pretend, real, here: onThisMac(stations.find((s) => s.id === station), shows, only), can: !!station })) };
}
