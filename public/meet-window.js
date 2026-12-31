// The window for a meeting at the roadside: who is met, their vehicle, and what the viewer brings, each chosen from the own library. One button then does all
// the rest: it takes the backgrounds away, finds the wheels, puts them into the seat and stands them in the opening picture. All three files stay as they
// are, and when one is missing its place stays empty. One picture that shows somebody in their vehicle is used once, also when it was added for both. Beside the own
// things stands what comes with the app, such as a real gas can. It is only chosen by itself when somebody has chosen it in their last film. See src/composite/meeting.js
// and things.js. A meeting always begins a new film. Whoever is in the middle of one reads that here, and the bright button leads back to it.
import { joinAnew, putAboard, sumOf, wheelsIn } from './aboard-window.js';
import { touchedUp } from './composite/aboard.js';
import { el, madeBy } from './dom.js';
import { choicesOf, firstOf, isNamed, sameFile, showsVehicle, usable } from './library-choices.js';
import { bringFiles, cutItOut, dropOn, hasBackground } from './shelf-page.js';

const SLOTS = [
  { key: 'who', type: 'character', title: 'Who you meet', none: 'Nobody extra' },
  { key: 'vehicle', type: 'vehicle', title: 'Their vehicle' },
  { key: 'fuel', type: 'prop', title: 'What you bring them', none: 'Nothing' },
];
const ACCEPTS = 'image/*,.png,.webp,.jpg,.jpeg,.heic';
// hooks: { api, open(project): shows the new video, film(id): shows the one that somebody is in the middle of, changed(): the library has changed }
export function meetingWindow(dialog, { api, open, film = () => {}, changed = () => {} }) {
  let library = [];
  let things = []; // what comes with the app: [{ id, name, type, url, from }]
  let chosen = {};
  let begun = null; // the film that somebody is in the middle of: { id, title }, or null
  let busy = null; // what is being done right now, in words
  let wrong = null;
  let asked = null; // a question in the middle of it: { text, yes, no, answer }
  const button = (textContent, onclick, props = {}) => el('button', { type: 'button', textContent, onclick, ...props });

  // Everything that can be chosen for one of the three: the own pictures, and behind them what comes with the app.
  const choicesFor = (type) => [...choicesOf(library, type), ...things.filter((x) => x.type === type).map((x) => ({ key: `app ${x.id}`, app: x.id, url: x.url, name: x.name, by: x.from }))];
  // How much higher than wide each picture is.
  const shapesOf = async (choices) => new Map(await Promise.all(choices.map(async (c) => {
    const img = el('img', { src: c.url });
    await img.decode().catch(() => {});
    return [c.key, img.naturalHeight / img.naturalWidth];
  })));
  async function load(last = null) {
    library = await api('/api/library');
    for (const { key, type } of SLOTS) {
      const choices = choicesOf(library, type);
      const same = chosen[key] && choicesFor(type).find((c) => c.key === chosen[key].key);
      if (same) { chosen[key] = same; continue; }
      if (chosen[key] === null && !last) continue;
      const brought = key === 'fuel' && last?.app && choicesFor(type).find((c) => c.app === last.app);
      if (brought) { chosen[key] = brought; continue; }
      chosen[key] = firstOf(choices, last?.[key]);
      if (chosen[key]?.picture) chosen[key] = firstOf(choices, last?.[key], await shapesOf(choices.filter((c) => c.profile.id === chosen[key].profile.id)));
    }
  }
  async function add(slot, files) {
    if (busy || !files.length) return;
    wrong = null;
    busy = 'Bringing it in';
    draw();
    try {
      const { added, problems } = await bringFiles(api, files, { type: slot.type });
      if (problems.length) wrong = problems[0].why;
      changed();
      await load();
      const one = added.at(-1);
      if (one) chosen[slot.key] = choicesOf(library, slot.type).find((c) => c.key === `${one.profile} ${one.asset}`) ?? chosen[slot.key];
    } catch (err) { wrong = err.message; } finally { busy = null; draw(); }
  }
  // The file for scenes behind a choice, without its background. Gives { profile, asset } as they are in the library then.
  async function ready(choice) {
    let id = choice.asset?.id;
    let profile = choice.profile;
    if (!id) { const { asset, ...saved } = await api(`/api/library/${profile.id}/files/from`, { method: 'POST', body: { picture: choice.picture } }); [id, profile] = [asset, saved]; }
    const now = () => profile.assets.find((a) => a.id === id);
    if (hasBackground(now())) profile = await cutItOut(api, profile.id, id);
    if (hasBackground(now())) throw new Error(`${profile.name} still has the background. Paint over what belongs to it, then try once more.`);
    return { profile, asset: now() };
  }
  const fileOf = ({ profile, asset }) => ({ profile, asset: profile.assets.find((a) => a.id === asset) });
  // Gives true for the first answer, false for the second one, and null when the window was closed.
  const ask = (text, yes, no) => new Promise((ok) => { asked = { text, yes, no, answer: (v) => { asked = null; draw(); ok(v); } }; draw(); });
  dialog.addEventListener('close', () => asked?.answer(null));
  // A file of somebody that shows their vehicle as well, once more in the library as that vehicle. What was painted by hand to cut it out counts there, too.
  async function asVehicle({ profile, asset }) {
    const blob = await (await fetch(asset.cut?.way === 'marks' ? asset.urls.shown : asset.urls.original)).blob();
    const sum = await sumOf(blob);
    const find = (is) => choicesOf(library, 'vehicle').find((c) => c.asset && is(c));
    const there = find((c) => sum && c.asset.original[0].sha256 === sum);
    if (there) return there;
    const { added: [one], problems } = await bringFiles(api, [new File([blob], asset.cut?.way === 'marks' ? `${profile.name}.png` : asset.original[0].name)], { type: 'vehicle', ...(isNamed(profile.name) && { name: `${profile.name}'s vehicle` }) });
    if (!one) throw new Error(problems[0]?.why ?? 'That picture could not be read.');
    library = await api('/api/library');
    return find((c) => c.key === `${one.profile} ${one.asset}`);
  }
  async function make() {
    const say = (text) => { busy = text; const line = dialog.querySelector('.meet-says'); if (line) line.textContent = text; };
    wrong = null;
    busy = 'Opening your pictures';
    draw();
    try {
      const { who, fuel } = chosen;
      let { vehicle } = chosen;
      let rider = null;
      if (who && !vehicle.joined && !sameFile(who.asset, vehicle.asset)) {
        say(`Taking ${who.name} out of the picture`);
        rider = await ready(who);
        // Whoever has put the two together before has seen how that looks.
        const before = usable(vehicle.profile).some((a) => a.joined?.who.asset === rider.asset.id);
        if (!before && showsVehicle(rider.asset, await wheelsIn(rider.asset))) {
          const alone = await ask(`${isNamed(who.name) ? `The picture of ${who.name}` : 'The picture of who you meet'} shows a vehicle, too. Do they sit in it already?`, 'Yes, this one picture is enough', `No, put them into ${vehicle.name}`);
          if (alone === null) return;
          if (alone) { say('Taking them out of the picture together'); vehicle = await asVehicle(rider); rider = null; }
        }
      }
      say(`Taking ${vehicle.name} out of its picture`);
      let car = await ready(vehicle);
      if (sameFile(rider?.asset, car.asset)) rider = null;
      if (!car.asset.wheels?.length) {
        say('Looking for the wheels');
        const wheels = await wheelsIn(car.asset);
        if (wheels.length) { const profile = await api(`/api/library/${car.profile.id}/files/${car.asset.id}`, { method: 'PUT', body: { wheels } }); car = { profile, asset: profile.assets.find((a) => a.id === car.asset.id) }; }
      }
      if (rider) {
        say(`Putting ${who.name} into the seat`);
        // The same two may sit there already, the way somebody has put them. There they stay, also when one of them was touched up since.
        const had = usable(car.profile).findLast((a) => a.joined?.who.asset === rider.asset.id && a.joined.in.asset === car.asset.id);
        car = fileOf(await putAboard(api, { vehicle: car, rider, place: had?.joined, before: had }));
      } else if (touchedUp(library, car.asset).length) {
        say(`Putting ${vehicle.name} together once more, with the newest cut-outs`);
        car = fileOf(await joinAnew(api, car.asset));
      }
      let can = null;
      if (fuel && !fuel.app) { say(`Taking ${fuel.name} out of its picture`); can = await ready(fuel); }
      changed();
      say('Putting all of it into the opening picture');
      const met = vehicle.joined ? vehicle.name : who?.name ?? car.profile.name;
      const made = await api('/api/composites', { method: 'POST', body: { title: isNamed(met) ? `Meeting ${met}` : 'Meeting by the road', meeting: { vehicle: { profile: car.profile.id, asset: car.asset.id }, ...(fuel?.app && { fuel: { app: fuel.app } }), ...(can && { fuel: { profile: can.profile.id, asset: can.asset.id } }) } } });
      busy = null;
      dialog.close();
      await open(made);
    } catch (err) { wrong = err.message; await load().catch(() => {}); } finally { busy = null; if (dialog.open) draw(); }
  }

  function card(slot) {
    const choices = choicesFor(slot.type);
    const now = chosen[slot.key];
    // Somebody sits in the picture of the vehicle already, or it is the same picture.
    const same = slot.key === 'who' && sameFile(now?.asset, chosen.vehicle?.asset);
    const inside = slot.key === 'who' && (chosen.vehicle?.joined || same);
    const pick = el('input', { type: 'file', accept: ACCEPTS, hidden: true, onchange: () => add(slot, [...pick.files]) });
    const large = el('div', { class: 'meet-large see-through' }, now && !inside ? [el('img', { src: now.url, alt: now.name })] : [el('span', { class: 'hint', textContent: inside ? 'Sits in the vehicle already' : choices.length ? slot.none ?? '' : 'Drop a picture here' })]);
    const small = inside && !same ? [] : [
      ...choices.map((c) => button('', () => { chosen[slot.key] = c; draw(); }, { class: `meet-one see-through${c.key === now?.key ? ' on' : ''}`, title: c.name, 'aria-label': c.name, 'aria-pressed': String(c.key === now?.key), disabled: !!busy })),
      ...(slot.none && choices.length ? [button(slot.none, () => { chosen[slot.key] = null; draw(); }, { class: `meet-none${now ? '' : ' on'}`, 'aria-pressed': String(!now), disabled: !!busy })] : []),
    ];
    choices.forEach((c, i) => { if (small[i]) small[i].append(el('img', { src: c.asset?.thumbUrl ?? c.url, alt: '', loading: 'lazy' })); });
    const box = el('div', { class: 'meet-slot' }, [el('h3', { textContent: slot.title }), large, el('strong', { textContent: inside ? '' : now?.name ?? '' }), ...(now?.by && !inside ? [el('small', { class: 'hint' }, madeBy(now.by))] : []), el('div', { class: 'meet-small' }, small), el('div', { class: 'row' }, [button('Add a picture', () => pick.click(), { class: 'quiet', disabled: !!busy }), pick])]);
    dropOn(box, (files) => add(slot, files));
    return box;
  }
  function draw() {
    const { who, vehicle } = chosen;
    const same = sameFile(who?.asset, vehicle?.asset);
    const missing = vehicle ? null : who ? 'Now add their vehicle. If they sit in it in this same picture, add the picture there, too. It is used once.' : 'Choose or add the vehicle first.';
    // One file for both can't be turned, see public/composite/towards.js.
    const flat = 'Then their face looks about half as wide when you stand beside it. Better are two pictures, one of them and one of the vehicle: the app puts them into the seat and turns them towards you.';
    const hint = !vehicle || vehicle.joined ? null
      : same ? `One picture shows both, so it is used once. ${flat.replace('Then their', 'Their')}`
        : who ? `Is somebody in the picture of ${vehicle.name} already? Then choose “Nobody extra”, or two of them sit in it.`
          : `Does somebody sit in this picture of ${vehicle.name} already? ${flat}`;
    dialog.replaceChildren(
      el('div', { class: 'between' }, [el('h2', { textContent: 'First-person meeting' }), button('Close', () => dialog.close(), { class: 'quiet', disabled: !!busy })]),
      el('p', { class: 'hint', textContent: 'You sit in your car. Across the road somebody waits in their vehicle, and the sun goes down. Choose your own pictures, and the app puts them there. Nothing about them is drawn anew, and your files stay as they are.' }),
      el('div', { class: 'meet-slots' }, SLOTS.map(card)),
      ...(hint && !asked ? [el('p', { class: 'hint', textContent: hint })] : []),
      ...(begun && !busy && !asked ? [el('p', { class: 'meet-begun', textContent: `You are in the middle of your film "${begun.title}". Here you begin another one, from its opening picture on. Yours stays as it is.` })] : []),
      ...(wrong ? [el('p', { class: 'banner error', role: 'alert', textContent: wrong })] : []),
      ...(asked ? [el('div', { class: 'banner', role: 'alert' }, [el('p', { textContent: asked.text }), el('div', { class: 'row' }, [button(asked.yes, () => asked.answer(true), { class: 'primary' }), button(asked.no, () => asked.answer(false))])])] : [el('div', { class: 'row' }, busy
        ? [el('progress'), el('span', { class: 'meet-says', role: 'status', textContent: busy })]
        : begun ? [button(`Go on with "${begun.title}"`, () => { dialog.close(); film(begun.id); }, { class: 'primary' }), button('Begin a new film with these', make, { disabled: !!missing }), ...(missing ? [el('span', { class: 'hint', textContent: missing })] : [])]
          : [button(who && !vehicle?.joined && isNamed(who.name) ? `Put ${who.name} into the opening picture` : 'Put them into the opening picture', make, { class: 'primary', disabled: !!missing }), el('span', { class: 'hint', textContent: missing ?? 'You can move, light and shade everything afterwards.' })])]),
    );
  }
  return {
    // from: the video on whose page somebody has pressed it, if there is one.
    async open(from = null) {
      const last = await api(`/api/composites${from?.direction ? `?of=${from.id}` : ''}`);
      things = last.things ?? [];
      begun = last.film ?? null;
      chosen = {};
      wrong = null;
      await load(last);
      draw();
      if (!dialog.open) dialog.showModal();
    },
  };
}
