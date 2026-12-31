// "You" in the scene builder: what the viewer does in a scene, as a list of short sentences. Walk there, pick it up, hand it over. Most of the time the
// next one that makes sense is offered by itself, so one click after the other puts a whole story together. What it means for the picture is worked out
// in composite/you.js, and here it only gets its words and its buttons.
import { skillsOf } from './composite/meetings.js';
import { guessCap } from './composite/cap.js';
import { PACE } from './composite/drive.js';
import { clamp, widthOf } from './composite/moves.js';
import { MOST_SWAY } from './composite/plan.js';
import { LONG } from './composite/seat.js';
import { firstPart, secondsToSay } from './composite/spoken.js';
import { isSmall, isYou as isThere } from './composite/you.js';

const isYou = (plan) => plan?.camera?.kind === 'you' && isThere(plan); // only then there is a list of what they do
import { el } from './dom.js';

export { firstPart, secondsToSay };

const two = (v) => Math.round(v * 100) / 100;
const seconds = (v) => `${(Math.round(v * 10) / 10).toFixed(1)} s`;
const WAYS = { right: 'to the right', left: 'to the left', away: 'away from you', closer: 'towards you' };
const ALONG = 'away along the road, until it is gone behind the hill';
const LOOKS = { you: 'at you', left: 'to the left', right: 'to the right', picture: 'as in the picture' };

// ---------- In words ----------
// One step as a sentence. name: id of a thing -> what it is called.
export function sentenceOf(a, name = (id) => id) {
  const thing = a.thing ? name(a.thing) : 'it';
  const to = typeof a.to === 'string' ? name(a.to) : null;
  switch (a.what) {
    case 'walk': return to || a.thing ? `Walk to ${to ?? thing}` : 'Walk to a spot on the ground';
    case 'look': return a.at === 'feet' ? 'Look down at your feet' : a.at === 'ahead' ? 'Look straight ahead' : `Look at ${to ?? thing}`;
    case 'take': return `Pick up ${thing}`;
    case 'give': return `Give ${thing} to ${to ?? 'nobody yet'}`;
    case 'pour': return `Fill up ${to ?? 'nothing yet'} with ${thing}`;
    case 'put': return `Put ${thing} down`;
    case 'touch': return `Lay your hand on ${to ?? 'nothing yet'}`;
    case 'wave': return to ? `Wave to ${to}` : 'Wave';
    case 'back': return 'Take a step back';
    case 'closer': return 'Lean closer to see better';
    case 'wait': return 'Wait a moment';
    case 'say': return 'Say your words';
    case 'out': return 'Open the door and get out of your car';
    case 'starts': return `The engine of ${thing} starts`;
    case 'drives': return `${thing} drives ${a.way === 'road' ? ALONG : WAYS[a.way ?? 'right']}`;
    case 'looks': return `${thing} looks ${a.at === 'ahead' ? 'ahead again' : LOOKS[a.at ?? 'you']}`; // the story says so after the glance to the side
    case 'comes': return `${thing} appears`;
    case 'goes': return `${thing} disappears`;
    default: return '';
  }
}
export const swayInWords = (v) => (v < 0.05 ? 'None' : v < 2 ? 'Calm' : v < 6 ? 'As when somebody films while walking' : 'A lot, like a camera in the hand');
// ---------- What could come next ----------
const kindOf = (asset) => (asset?.from?.type === 'vehicle' || asset?.figure?.can?.roll || (asset?.wheels?.length > 1 && asset?.from?.type !== 'character') ? 'vehicle' : asset?.from?.type === 'character' || asset?.figure?.moves?.length ? 'character' : 'thing');
const canLook = (asset) => !!(asset?.eyes?.length || asset?.figure?.can?.look || asset?.figure?.can?.eyes);
// Whether the viewer sits in their own car, when the list has been done.
export const sitsInCar = (plan) => isYou(plan) && !!plan.you.car && !plan.you.car.out && !plan.you.car.leaves;
// Whether something runs out of that thing which this one needs, such as fuel into a car.
const fillsUp = (all, thing, x) => x.kind === 'vehicle' && !!all.find((y) => y.id === thing)?.pours;
// Something drives away: along the road of the place, when it has one and the file is a picture. A picture is always seen from the side there.
export const drivesAway = (plan, thing) => ({ what: 'drives', thing, ...(plan.background.road && plan.assets[plan.things.find((x) => x.id === thing)?.asset]?.kind === 'picture' && { way: 'road' }) });
// How everything is when the list has been done: what is in the hands, what is still there, and who is who.
function standing(plan, list) {
  const you = isYou(plan) ? plan.you : null;
  const hands = Object.values(you?.ends.has ?? {});
  const gone = new Set(list.filter((a) => (a.what === 'give' && a.then !== 'stays') || a.what === 'goes' || a.what === 'drives').map((a) => a.thing));
  const all = plan.things.map((x) => { const asset = plan.assets[x.asset]; return { id: x.id, name: x.name, asset, tall: x.tall, wide: widthOf(asset, x.tall, x.look?.facing), small: isSmall(asset, x.tall, x.look?.facing), kind: kindOf(asset), pours: skillsOf({ ...asset, from: { ...asset?.from, name: x.name ?? asset?.from?.name } }).pours, looks: canLook(asset), far: x.keys[0].far, by: hands.includes(x.id) ? null : (you?.ends.moved[x.id]?.by ?? x.by)?.who }; });
  return { hands, all, there: all.filter((x) => !gone.has(x.id) && !hands.includes(x.id)).sort((a, b) => a.far - b.far) };
}
// plan: from planOf. list: scene.you.does. words: what the viewer says in this scene. Gives [{ label, does, main }], the most likely first.
export function ideasFor(plan, list = [], { words = '' } = {}) {
  const { hands, all, there } = standing(plan, list);
  const name = (id) => all.find((x) => x.id === id)?.name ?? 'it';
  const ideas = [];
  const add = (...does) => { const label = sentenceOf(does[0], name); if (!ideas.some((x) => x.label === label)) ideas.push({ label, does }); };
  const [small, large] = [there.filter((x) => x.small && !x.by), there.filter((x) => !x.small)]; // what somebody was given, they keep
  const last = list.at(-1);
  const met = [...list].reverse().find((a) => ['give', 'pour', 'walk', 'touch', 'wave'].includes(a.what) && typeof a.to === 'string')?.to;
  const with_ = large.find((x) => x.id === met) ?? large[0];
  const says = words.trim() && !list.some((a) => a.what === 'say');
  const sits = sitsInCar(plan);
  const giveTo = (thing, x) => ({ what: 'give', thing, to: x.id, ...(x.kind === 'character' && { then: 'stays' }) });
  const pourInto = (thing, x) => ({ what: 'pour', thing, to: x.id });
  if (!list.length && small.length && large.length) {
    // The whole story at once, for whoever has something to bring to somebody. Given to a car it is gone, and whoever fills the car up still has it.
    const [s, x] = [small[0], large.find((y) => y.kind !== 'thing') ?? large[0]];
    const looks = x.looks ? [{ what: 'looks', thing: x.id }] : [];
    const after = x.kind === 'vehicle' ? [{ what: 'starts', thing: x.id, wait: false }, ...looks, { what: 'back' }, drivesAway(plan, x.id)] : looks;
    const first = [...(sits ? [{ what: 'out' }] : []), ...(says ? [{ what: 'say', wait: false }] : [])];
    const story = (how, step) => ({ label: `${sits ? 'Get out of your car, pick up' : 'Pick up'} ${s.name} and ${how}${x.kind === 'vehicle' ? ', then it drives away' : ''}`, does: [...first, { what: 'take', thing: s.id }, step, ...after] });
    ideas.push({ main: true, ...story(`give it to ${x.name}`, giveTo(s.id, x)) });
    if (fillsUp(all, s.id, x)) ideas.push(story(`fill up ${x.name} with it`, pourInto(s.id, x)));
  }
  if (sits) add({ what: 'out' });
  if (['give', 'pour'].includes(last?.what)) { add({ what: 'back' }); }
  if (with_ && ['give', 'pour', 'back', 'say', 'looks'].includes(last?.what)) {
    if (with_.looks && last.what !== 'looks') add({ what: 'looks', thing: with_.id });
    if (with_.kind === 'vehicle') add(drivesAway(plan, with_.id));
  }
  const filled = (h, x) => list.some((a) => a.what === 'pour' && a.to === x.id && (a.thing ?? h) === h);
  for (const h of hands) { for (const x of large.slice(0, 3)) if (!filled(h, x)) { add(giveTo(h, x)); if (fillsUp(all, h, x)) add(pourInto(h, x)); } add({ what: 'put', thing: h }); }
  if (hands.length < 2) for (const x of small.slice(0, 3)) add({ what: 'take', thing: x.id });
  if (says) add({ what: 'say' });
  for (const x of large.slice(0, 3)) if (!(['walk', 'give', 'pour', 'touch'].includes(last?.what) && last.to === x.id)) add({ what: 'walk', to: x.id });
  for (const x of large) if (x.kind === 'character' && last?.what !== 'wave') add({ what: 'wave', to: x.id });
  if (!list.length || ideas.length < 3) { if (!plan.things.length) add({ what: 'walk', to: { side: 0, far: 4 } }); if (last?.at !== 'feet') add({ what: 'look', at: 'feet' }); }
  return ideas;
}
// What the viewer can do with one thing, for whoever has selected it.
export function ideasWith(plan, list, id) {
  const { hands, all } = standing(plan, list);
  const x = all.find((y) => y.id === id);
  if (!x) return [];
  const name = (one) => all.find((y) => y.id === one)?.name ?? 'it';
  const say = (what, label, more = {}) => ({ label, does: [{ what, ...more }] });
  if (hands.includes(id)) return [say('put', 'Put it down', { thing: id }), ...all.filter((y) => !y.small).slice(0, 2).flatMap((y) => [say('give', `Give it to ${y.name}`, { thing: id, to: y.id, ...(y.kind === 'character' && { then: 'stays' }) }), ...(fillsUp(all, id, y) ? [say('pour', `Fill up ${y.name} with it`, { thing: id, to: y.id })] : [])])];
  if (x.small) return [say('take', x.by ? `Take it from ${name(x.by)}` : 'Pick it up', { thing: id }), say('walk', 'Walk to it', { to: id }), say('look', 'Look at it', { to: id })];
  return [
    ...hands.flatMap((h) => [say('give', `Give it ${name(h)}`, { thing: h, to: id, ...(x.kind === 'character' && { then: 'stays' }) }), ...(fillsUp(all, h, x) ? [say('pour', `Fill it up with ${name(h)}`, { thing: h, to: id })] : [])]), say('walk', 'Walk to it', { to: id }),
    ...(x.kind === 'character' ? [say('wave', 'Wave to it', { to: id })] : []), say('touch', 'Lay your hand on it', { to: id }),
    ...(x.looks ? [say('looks', 'It looks at you', { thing: id })] : []), ...(x.kind === 'vehicle' ? [say('drives', 'It drives away', drivesAway(plan, id))] : []),
  ];
}
// Everything there is, for the list to choose from. Only what is possible with what the scene has.
export function choicesFor(plan, list = []) {
  const { hands, all, there } = standing(plan, list);
  const last = list.at(-1);
  const [small, large] = [there.find((x) => x.small) ?? all.find((x) => x.small), there.find((x) => !x.small) ?? all.find((x) => !x.small)];
  const any = there[0] ?? all[0];
  const vehicle = there.find((x) => x.kind === 'vehicle') ?? large;
  const looker = there.find((x) => x.looks) ?? all.find((x) => x.looks);
  const own = [
    ['walk', 'Walk to', any ? { to: (large ?? any).id } : { to: { side: 0, far: 4 } }], ['look', 'Look at', any ? { to: any.id } : { at: 'feet' }], ['take', 'Pick up', small && { thing: small.id }],
    ['give', 'Give', large && (hands[0] ?? small?.id) && { thing: hands[0] ?? small.id, to: large.id, ...(large.kind === 'character' && { then: 'stays' }) }], ['pour', 'Fill something up', large && (hands[0] ?? small?.id) && { thing: hands[0] ?? small.id, to: (vehicle ?? large).id }], ['put', 'Put down', hands[0] && { thing: hands[0] }],
    ['touch', 'Lay your hand on', (large ?? any) && { to: (large ?? any).id }], ['wave', 'Wave', { ...((large ?? any) && { to: (large ?? any).id }) }], ['back', 'Take a step back', {}],
    ['out', 'Get out of your car', sitsInCar(plan) && {}], ['say', 'Say your words', !list.some((a) => a.what === 'say') && {}], ['closer', 'Lean closer to see better', last?.what !== 'closer' && {}], ['wait', 'Wait', last?.what !== 'wait' && {}],
  ];
  const others = [['starts', 'An engine starts', vehicle && { thing: vehicle.id }], ['drives', 'Something drives away', vehicle && drivesAway(plan, vehicle.id)], ['looks', 'Somebody looks', looker && { thing: looker.id }], ['comes', 'Something appears', any && { thing: any.id }], ['goes', 'Something disappears', any && { thing: any.id }]];
  const usable = (group) => group.filter(([, , more]) => more).map(([what, label, more]) => ({ what, label, step: { what, ...more } }));
  return { 'You do': usable(own), 'The others do': usable(others) };
}
// The list with new steps at its end, or after one of them. Every step gets an id of its own.
export function withSteps(list, steps, after = null) {
  const next = [...list];
  let at = after === null ? next.length : next.findIndex((a) => a.id === after) + 1;
  for (const s of steps) { let n = 1; while (next.some((a) => a.id === `a${n}`)) n += 1; next.splice(at, 0, { id: `a${n}`, ...s }); at += 1; }
  return next;
}

// ---------- On the page ----------
// ui: what the scene builder lends to it, see composer-page.js. look(scene, camera) gives a scene another camera.
export function youPart(ui) {
  const { button, choice, slider, tick, edit, fresh, go } = ui;
  let open = null; // the step whose details are shown
  const list = () => ui.scene().composite.you?.does ?? [];
  const nameIn = (plan) => (id) => plan.things.find((x) => x.id === id)?.name ?? 'something that is gone';
  const change = (id, fn, hold) => edit((d) => { const a = d.you?.does.find((x) => x.id === id); if (a) fn(a, d); }, hold && `${id} ${hold}`);

  // Adds steps, and shows the moment in which the first of them begins.
  function add(steps, after = null) {
    let first = null;
    edit((d) => {
      if (d.camera.kind !== 'you') ui.look(d, { kind: 'you', much: 1 });
      d.you = { ...d.you, does: withSteps(d.you?.does ?? [], steps, after) };
      // Nobody fills up a vehicle without opening it first. Whether it has a cap, and where, can be changed in the step.
      for (const s of steps) if (s.what === 'pour' && !s.spot) { const x = d.things.find((y) => y.id === s.to); const asset = ui.plan().assets[x?.asset]; if (x && x.cap === undefined && asset?.kind === 'picture' && kindOf(asset) === 'vehicle') x.cap = guessCap(asset, x.turn); }
      const known = new Set(list().map((a) => a.id));
      first = d.you.does.find((a) => !known.has(a.id))?.id;
    });
    open = null;
    show(first);
    fresh();
  }
  const show = (id) => { const does = ui.plan().you?.does.filter((x) => x.id === id) ?? []; if (does.length) go(Math.max(0, does[0].from - 0.05)); };
  function inShort() {
    const all = list();
    const plan = ui.plan();
    if (!all.length) return sitsInCar(plan) ? 'You sit in your car and look out' : 'You stand there and look around';
    return `${sentenceOf(all[0], nameIn(plan))}${all.length > 1 ? `, and ${all.length - 1} more` : ''}`;
  }

  // The picture of something, to click on the point that is meant. value: { x, y } from its top left, or nothing.
  function pointPad(asset, value, use, label) {
    if (!asset?.urls || asset.kind !== 'picture') return null;
    const [bx, by, bw, bh] = asset.box ?? [0, 0, 1, 1];
    const aspect = (bw * asset.width) / (bh * asset.height);
    const dot = el('i', { hidden: !value });
    const pad = el('div', { class: 'point-pad', tabIndex: 0, role: 'button', 'aria-label': label }, [Object.assign(el('img', { src: asset.urls.original, alt: '', draggable: false }), { style: `width:${100 / bw}%;left:${(-100 * bx) / bw}%;top:${(-100 * by) / bh}%` }), dot]);
    pad.style.aspectRatio = String(aspect);
    pad.style.width = `${Math.round(Math.min(150, 150 * aspect))}px`;
    const put = (v) => { dot.hidden = false; dot.style.left = `${v.x * 100}%`; dot.style.top = `${v.y * 100}%`; };
    if (value) put(value);
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = pad.getBoundingClientRect(); const v = { x: two(clamp((e.clientX - r.left) / r.width)), y: two(clamp((e.clientY - r.top) / r.height)) }; put(v); use(v); fresh(); });
    return el('div', { class: 'point-row' }, [pad, el('div', {}, [el('p', { class: 'hint', textContent: label }), value ? button('Let the app choose', () => { use(undefined); fresh(); }, { class: 'quiet' }) : null].filter(Boolean))]);
  }

  // Whether something has a cap on its tank, and where. id: of a thing in the scene.
  function capParts(id) {
    const plan = ui.plan();
    const x = plan.things.find((y) => y.id === id);
    const asset = plan.assets[x?.asset];
    if (asset?.kind !== 'picture') return [];
    const cap = (value) => edit((d) => { const y = d.things.find((z) => z.id === id); if (value) y.cap = value; else delete y.cap; });
    return [
      tick('It has a cap: you take it off first, and put it back afterwards', !!x.cap, (on) => cap(on ? guessCap(asset, x.turn) : null)),
      x.cap ? pointPad(asset, x.cap, (v) => cap(v ?? guessCap(asset, x.turn)), 'Click where its cap is. The app lays a small black cap over it there, and your picture stays as it is.') : null,
    ].filter(Boolean);
  }

  // Everything that can be changed about one step.
  function details(a, plan) {
    const { all } = standing(plan, []);
    const set = (key, usual) => (v, hold) => change(a.id, (x) => { x[key] = v === usual || v === '' ? undefined : v; }, hold);
    const some = (fits, label, key, more = []) => { const fit = all.filter(fits); return fit.length + more.length > 1 ? choice(label, [...fit.map((x) => [x.id, x.name]), ...more], typeof a[key] === 'string' ? a[key] : more[0]?.[0] ?? '', (v) => change(a.id, (x) => { x[key] = v; })) : null; };
    const assetOf = (id) => plan.assets[plan.things.find((x) => x.id === id)?.asset];
    const last = (usual, most = 10, least = 0.3) => slider('How long', a.seconds ?? usual, [least, most, 0.1], set('seconds'), { as: seconds });
    const hand = choice('Which hand', [['', 'The one that is free'], ['right', 'Your right hand'], ['left', 'Your left hand']], a.hand ?? '', set('hand', ''));
    const spot = (id, label) => pointPad(assetOf(id), a.spot, (v) => change(a.id, (x) => { x.spot = v; }), label);
    const everybody = () => true;
    // Where it goes in: below a cap that is opened first, or into any point of it.
    const tank = (x) => { const parts = capParts(x.to); return plan.things.find((y) => y.id === x.to)?.cap ? parts : [...parts, spot(x.to, 'Click where it goes in, for example where the tank is.')]; };
    const parts = {
      walk: () => [
        choice('Where to', [...all.map((x) => [x.id, x.name]), ['spot', 'A spot on the ground']], typeof a.to === 'string' ? a.to : 'spot', (v) => change(a.id, (x) => { x.to = v === 'spot' ? { side: 0, far: 4 } : v; delete x.thing; delete x.near; })),
        ...(a.to?.far !== undefined ? [slider('How far ahead', a.to.far, [-5, 30, 0.1], (v, hold) => change(a.id, (x) => { x.to.far = v; }, hold), { as: (v) => `${two(v)} m` }), slider('To the side', a.to.side, [-10, 10, 0.1], (v, hold) => change(a.id, (x) => { x.to.side = v; }, hold), { as: (v) => (Math.abs(v) < 0.05 ? 'Straight ahead' : `${two(Math.abs(v))} m to the ${v > 0 ? 'right' : 'left'}`) })]
          : [slider('How close you go', a.near ?? 1.15, [0.4, 6, 0.05], set('near'), { as: (v) => (a.near === undefined ? 'As the app thinks fits' : `${two(v)} m away`) })]),
        slider('How fast you walk', a.pace ?? 1.35, [0.5, 2.4, 0.05], set('pace', 1.35), { as: (v) => `${two(v)} m a second${v < 0.95 ? ', slowly' : v > 1.7 ? ', in a hurry' : ''}` }),
        tick('On a longer way you glance down at your feet', a.glance !== false, (on) => change(a.id, (x) => { x.glance = on ? undefined : false; })),
        ...(a.glance === false && typeof a.to === 'string' ? [tick('You see your empty hands swing beside you', a.sees === 'hands', (on) => change(a.id, (x) => { x.sees = on ? 'hands' : undefined; }))] : []),
      ],
      look: () => [choice('At what', [['feet', 'Your own feet'], ['ahead', 'Straight ahead'], ...all.map((x) => [x.id, x.name])], a.at ?? a.to ?? '', (v) => change(a.id, (x) => { delete x.thing; if (v === 'feet' || v === 'ahead') { x.at = v; delete x.to; } else { x.to = v; delete x.at; } })), last(1.2)],
      take: () => [some((x) => x.tall < 1.3, 'What', 'thing'), hand, spot(a.thing, 'Click where your hand takes it. The app takes the top of it.')],
      give: () => [some((x) => x.tall < 1.3, 'What', 'thing'), some((x) => x.id !== a.thing, 'To whom', 'to'), tick('It is still seen there afterwards', a.then === 'stays', (on) => change(a.id, (x) => { x.then = on ? 'stays' : undefined; })), spot(a.to, 'Click where it goes, for example where the tank is.')],
      pour: () => [some((x) => x.tall < 1.3, 'Out of what', 'thing'), some((x) => x.id !== a.thing, 'What you fill up', 'to'), choice('Which side goes down', [['', 'The one on which your hand is'], ['right', 'The right one'], ['left', 'The left one']], a.way ?? '', set('way', '')), last(1.1), ...tank(a)],
      put: () => [some((x) => x.tall < 1.3, 'What', 'thing')],
      touch: () => [some(everybody, 'On what', 'to'), hand, last(2.4), spot(a.to, 'Click where you lay your hand.')],
      wave: () => [some(everybody, 'To whom', 'to'), hand, last(2.2, 8)],
      back: () => [slider('How far', a.near ?? 1.6, [0.4, 5, 0.1], set('near', 1.6), { as: (v) => `${two(v)} m` })],
      closer: () => [last(1.7, 8, 0.6)],
      wait: () => [last(1)],
      out: () => [last(LONG, 9.8, 3.5), tick('You look where you put your foot', a.glance !== false, (on) => change(a.id, (x) => { x.glance = on ? undefined : false; }))],
      say: () => {
        const next = list()[list().findIndex((x) => x.id === a.id) + 1];
        return [ui.words(), next?.what === 'pour'
          ? tick('You say them while it runs, and it runs as long as your words last', a.runs === true, (on) => change(a.id, (x) => { x.runs = on || undefined; }))
          : tick('You go on with the next thing while you speak', a.wait === false, (on) => change(a.id, (x) => { x.wait = on ? false : undefined; })),
        next && next.what !== 'pour' && a.wait === false ? tick('But only after your first sentence', !!a.upTo, (on) => change(a.id, (x) => { x.upTo = on ? firstPart(ui.scene().narration) : undefined; })) : null].filter(Boolean);
      },
      starts: () => [some(everybody, 'Of what', 'thing'), tick('You go on with the next thing meanwhile', a.wait === false, (on) => change(a.id, (x) => { x.wait = on ? false : undefined; }))],
      drives: () => {
        const road = a.way === 'road';
        const can = road || drivesAway(plan, a.thing).way;
        return [
          some(everybody, 'What', 'thing'), choice('Where to', [...(can ? [['road', 'Along the road, until it is gone behind the hill']] : []), ...Object.entries(WAYS)], a.way ?? 'right', set('way', 'right')),
          ...(road ? [slider('How fast it drives', a.pace ?? PACE, [1.5, 8, 0.1], set('pace', PACE), { as: (v) => `${two(v)} m a second${v < 2.3 ? ', slowly' : v > 4.6 ? ', in a hurry' : ''}` }), tick('You look after it', !a.still, (on) => change(a.id, (x) => { x.still = on ? undefined : true; }))] : [last(4.5, 15)]),
        ];
      },
      looks: () => [some((x) => x.looks, 'Who', 'thing'), choice('Where to', Object.entries(LOOKS), a.at === 'ahead' ? 'picture' : a.at ?? 'you', set('at', 'you')), tick('With half closed eyes', (a.lid ?? 0) > 0, (on) => change(a.id, (x) => { x.lid = on ? 0.45 : undefined; })), last(1.6)],
      comes: () => [some(everybody, 'What', 'thing')],
      goes: () => [some(everybody, 'What', 'thing')],
    }[a.what]?.() ?? [];
    const all_ = list();
    const at = all_.findIndex((x) => x.id === a.id);
    const move = (by) => () => { edit((d) => { const does = d.you.does; const i = does.findIndex((x) => x.id === a.id); [does[i], does[i + by]] = [does[i + by], does[i]]; }); fresh(); };
    return el('div', { class: 'step-details' }, [...parts.filter(Boolean), el('div', { class: 'row' }, [button('Earlier', move(-1), { disabled: at <= 0 }), button('Later', move(1), { disabled: at >= all_.length - 1 })])]);
  }

  function steps(plan) {
    const name = nameIn(plan);
    const { does, problems } = plan.you;
    const at = ui.time();
    const on = does.findLast((x) => at >= x.from - 0.06 && at < x.to)?.id;
    return el('div', { class: 'step-list' }, list().flatMap((a, i) => {
      const own = does.filter((x) => x.id === a.id);
      const main = own.find((x) => !x.added);
      const before = own.filter((x) => x.added && x.what !== 'shut').map((x) => ({ take: 'you pick it up', out: 'you get out of your car', open: 'you take its cap off' })[x.what] ?? 'you walk there');
      const shuts = own.some((x) => x.what === 'shut') ? '. Afterwards you put the cap back' : '';
      const wrong = problems.find((p) => p.id === a.id);
      return [
        el('div', { class: `step-row${a.id === on ? ' on' : ''}${wrong ? ' wrong' : ''}` }, [
          button(String(i + 1), () => { show(a.id); fresh(); }, { class: 'round', title: main ? `It begins at ${seconds(own[0].from)}` : '', 'aria-label': `Go to: ${sentenceOf(a, name)}` }),
          button('', () => { open = open === a.id ? null : a.id; fresh(); }, { class: 'step-words', 'aria-expanded': String(open === a.id) }),
          button('✕', () => { edit((d) => { d.you.does = d.you.does.filter((x) => x.id !== a.id); }); if (open === a.id) open = null; fresh(); }, { class: 'quiet', 'aria-label': `Leave out: ${sentenceOf(a, name)}`, title: 'Leave it out' }),
        ]),
        ...(wrong ? [el('p', { class: 'hint step-wrong', textContent: wrong.text })] : []),
        ...(open === a.id ? [details(a, plan)] : []),
      ].map((node, n) => { if (!n) node.children[1].append(el('strong', { textContent: sentenceOf(a, name) }), ...(before.length ? [el('small', { textContent: `First ${before.join(', then ')}, by yourself${shuts}` })] : [])); return node; });
    }));
  }

  // How the scene begins for the viewer: they stand there, or sit in their own car, at one of its doors. When the scene goes on from the one before,
  // that is already so.
  const sit = (side) => { edit((d) => { ui.look(d, { kind: 'you', much: d.camera.kind === 'you' ? d.camera.much ?? 1 : 1, hands: d.camera.hands }); d.you = { ...(d.you ?? { does: [] }), car: side ? { side } : undefined }; if (!side) d.you.does = d.you.does.filter((a) => a.what !== 'out'); }); go(0); fresh(); };
  function begins() {
    const { start, car } = ui.scene().composite.you ?? {};
    if (start) return car && !car.out ? el('p', { class: 'hint', textContent: 'You still sit in your car, as at the end of the scene before.' }) : null;
    return choice('In the beginning', [['', 'You stand there'], ['right', 'You sit in your own car, the door on your right'], ['left', 'You sit in your own car, the door on your left']], car?.side ?? '', sit);
  }
  function parts() {
    const plan = ui.plan();
    const all = list();
    const ideas = ideasFor(plan, isYou(plan) ? all : [], { words: ui.scene().narration ?? '' });
    const main = ideas.find((x) => x.main);
    if (!isYou(plan)) return [
      el('p', { class: 'hint', textContent: 'You can be in this scene yourself, with your own hands and feet: walk around, pick things up, hand them over and wave.' }),
      main && !all.length ? el('div', { class: 'row' }, [button(main.label, () => add(main.does), { class: 'primary' })]) : null,
      el('div', { class: 'row' }, [button(all.length ? 'Go on with what you do there' : main ? 'Or choose step by step what you do' : 'Be there yourself', () => { edit((d) => { ui.look(d, { kind: 'you', much: 1 }); d.you ??= { does: [] }; }); go(0); fresh(); }, { class: main && !all.length ? '' : 'primary' }), ...(all.length ? [] : [button('Begin in your own car', () => sit('right'))])]),
    ].filter(Boolean);
    const more = choicesFor(plan, all);
    return [
      begins(),
      all.length ? steps(plan) : el('p', { class: 'hint', textContent: 'Choose what you do first. The app puts in the ways in between by itself.' }),
      main ? el('div', { class: 'row' }, [button(main.label, () => add(main.does), { class: 'primary' })]) : null,
      el('p', { class: 'between step-next' }, [el('span', { textContent: all.length ? 'And then?' : main ? 'Or step by step:' : 'What do you do?' })]),
      el('div', { class: 'row' }, [
        ...ideas.filter((x) => !x.main).slice(0, 4).map((x) => button(x.label, () => add(x.does))),
        el('select', { 'aria-label': 'Something else', onchange: (e) => { const [group, n] = e.target.value.split('|'); if (n) add([more[group][Number(n)].step]); } }, [el('option', { value: '', textContent: 'Something else…' }), ...Object.entries(more).map(([group, items]) => el('optgroup', { label: group }, items.map((x, n) => el('option', { value: `${group}|${n}`, textContent: x.label }))))]),
      ]),
      all.length ? slider('Before the first thing you wait', ui.scene().composite.you.wait ?? 0.6, [0, 5, 0.1], (v, hold) => edit((d) => { d.you.wait = Math.abs(v - 0.6) < 0.01 ? undefined : v; }, hold), { as: seconds }) : null,
      // In a film that is one single movement the next scene goes on at once, see stories.js.
      all.length ? slider('And after the last one', ui.scene().composite.you.stay ?? 0, [Math.min(0, ui.scene().composite.you.stay ?? 0), 8, 0.1], (v, hold) => edit((d) => { d.you.stay = Math.abs(v) < 0.01 ? undefined : v; }, hold), { as: (v) => (v > 0.01 ? `${seconds(v)} more` : v < -0.01 ? 'The next scene goes on at once' : 'It ends') }) : null,
      slider('How your head sways, in all scenes', ui.scene().composite.camera.much ?? 1, [0, MOST_SWAY, 0.25], (v, hold) => edit((d) => { d.camera.much = v; }, hold), { as: swayInWords }),
      choice('Your hands, in all scenes', [['real', 'Like in a photo'], ['drawn', 'Drawn, for a cartoon']], ui.scene().composite.camera.hands ?? 'real', (v) => edit((d) => { d.camera.hands = v === 'drawn' ? v : undefined; })),
    ].filter(Boolean);
  }
  // What can be done with whoever is selected, as buttons.
  function buttonsWith(id) {
    const plan = ui.plan();
    const ideas = ideasWith(plan, isYou(plan) ? list() : [], id);
    if (!ideas.length) return null;
    return el('div', { class: 'with-it' }, [el('span', { class: 'hint', textContent: 'You:' }), ...ideas.map((x) => button(x.label, () => { ui.openYou(); add(x.does); }))]);
  }
  // Every step on the line below the picture, and what happens at a moment.
  function onTheLine(plan) {
    if (!isYou(plan) || !plan.you.does.length) return [];
    const name = nameIn(plan);
    const all = list();
    return all.map((a) => { const own = plan.you.does.filter((x) => x.id === a.id); return own.length && { id: a.id, from: own[0].from, to: own.at(-1).to, words: sentenceOf(a, name) }; }).filter(Boolean);
  }
  return { inShort, parts, capParts, buttonsWith, onTheLine, add };
}
