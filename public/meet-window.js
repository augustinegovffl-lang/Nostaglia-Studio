// The window for a meeting at the roadside: who is met, their vehicle, and what the viewer brings, each chosen from the own library. One button then does all
// the rest: it takes the backgrounds away, finds the wheels, puts them into the seat and stands them in the opening picture. All three files stay as they
// are, and when one is missing its place stays empty. See src/composite/meeting.js.
import { joinAnew, putAboard, wheelsIn } from './aboard-window.js';
import { touchedUp } from './composite/aboard.js';
import { el } from './dom.js';
import { choicesOf, firstOf, usable } from './library-choices.js';
import { bringFiles, cutItOut, dropOn, hasBackground } from './shelf-page.js';

const SLOTS = [
  { key: 'who', type: 'character', title: 'Who you meet', none: 'Nobody extra' },
  { key: 'vehicle', type: 'vehicle', title: 'Their vehicle' },
  { key: 'fuel', type: 'prop', title: 'What you bring them', none: 'Nothing' },
];
const ACCEPTS = 'image/*,.png,.webp,.jpg,.jpeg,.heic';
// hooks: { api, safely, open(project): shows the new video, changed(): the library has changed }
export function meetingWindow(dialog, { api, open, changed = () => {} }) {
  let library = [];
  let chosen = {};
  let busy = null; // what is being done right now, in words
  let wrong = null;
  const button = (textContent, onclick, props = {}) => el('button', { type: 'button', textContent, onclick, ...props });

  async function load(last = null) {
    library = await api('/api/library');
    for (const { key, type } of SLOTS) {
      const choices = choicesOf(library, type);
      const same = chosen[key] && choices.find((c) => c.key === chosen[key].key);
      if (same) chosen[key] = same; else if (chosen[key] !== null || last) chosen[key] = firstOf(choices, last?.[key]);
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
  async function make() {
    const say = (text) => { busy = text; const line = dialog.querySelector('.meet-says'); if (line) line.textContent = text; };
    wrong = null;
    busy = 'Opening your pictures';
    draw();
    try {
      const { who, vehicle, fuel } = chosen;
      say(`Taking ${vehicle.name} out of its picture`);
      let car = await ready(vehicle);
      if (!car.asset.wheels?.length) {
        say('Looking for the wheels');
        const wheels = await wheelsIn(car.asset);
        if (wheels.length) { const profile = await api(`/api/library/${car.profile.id}/files/${car.asset.id}`, { method: 'PUT', body: { wheels } }); car = { profile, asset: profile.assets.find((a) => a.id === car.asset.id) }; }
      }
      if (who && !vehicle.joined) {
        say(`Taking ${who.name} out of the picture`);
        const rider = await ready(who);
        say(`Putting ${who.name} into the seat`);
        // The same two may sit there already, the way somebody has put them. There they stay, also when one of them was touched up since.
        const had = usable(car.profile).findLast((a) => a.joined?.who.asset === rider.asset.id && a.joined.in.asset === car.asset.id);
        car = fileOf(await putAboard(api, { vehicle: car, rider, place: had?.joined, before: had }));
      } else if (touchedUp(library, car.asset).length) {
        say(`Putting ${vehicle.name} together once more, with what you have touched up`);
        car = fileOf(await joinAnew(api, car.asset));
      }
      let can = null;
      if (fuel) { say(`Taking ${fuel.name} out of its picture`); can = await ready(fuel); }
      changed();
      say('Putting all of it into the opening picture');
      const made = await api('/api/composites', { method: 'POST', body: { title: who ? `Meeting ${who.name}` : `Meeting ${car.asset.name}`, meeting: { vehicle: { profile: car.profile.id, asset: car.asset.id }, ...(can && { fuel: { profile: can.profile.id, asset: can.asset.id } }) } } });
      busy = null;
      dialog.close();
      await open(made);
    } catch (err) { wrong = err.message; await load().catch(() => {}); } finally { busy = null; if (dialog.open) draw(); }
  }

  function card(slot) {
    const choices = choicesOf(library, slot.type);
    const now = chosen[slot.key];
    // Somebody sits in the picture of the vehicle already.
    const inside = slot.key === 'who' && chosen.vehicle?.joined;
    const pick = el('input', { type: 'file', accept: ACCEPTS, hidden: true, onchange: () => add(slot, [...pick.files]) });
    const large = el('div', { class: 'meet-large see-through' }, now && !inside ? [el('img', { src: now.url, alt: now.name })] : [el('span', { class: 'hint', textContent: inside ? 'Sits in the vehicle already' : choices.length ? slot.none ?? '' : 'Drop a picture here' })]);
    const small = inside ? [] : [
      ...choices.map((c) => button('', () => { chosen[slot.key] = c; draw(); }, { class: `meet-one see-through${c.key === now?.key ? ' on' : ''}`, title: c.name, 'aria-label': c.name, 'aria-pressed': String(c.key === now?.key), disabled: !!busy })),
      ...(slot.none && choices.length ? [button(slot.none, () => { chosen[slot.key] = null; draw(); }, { class: `meet-none${now ? '' : ' on'}`, 'aria-pressed': String(!now), disabled: !!busy })] : []),
    ];
    choices.forEach((c, i) => { if (small[i]) small[i].append(el('img', { src: c.asset?.thumbUrl ?? c.url, alt: '', loading: 'lazy' })); });
    const box = el('div', { class: 'meet-slot' }, [el('h3', { textContent: slot.title }), large, el('strong', { textContent: inside ? '' : now?.name ?? '' }), el('div', { class: 'meet-small' }, small), el('div', { class: 'row' }, [button('Add a picture', () => pick.click(), { class: 'quiet', disabled: !!busy }), pick])]);
    dropOn(box, (files) => add(slot, files));
    return box;
  }
  function draw() {
    const { who, vehicle } = chosen;
    const missing = !vehicle ? 'Choose or add the vehicle first.' : null;
    dialog.replaceChildren(
      el('div', { class: 'between' }, [el('h2', { textContent: 'First-person meeting' }), button('Close', () => dialog.close(), { class: 'quiet', disabled: !!busy })]),
      el('p', { class: 'hint', textContent: 'You sit in your car. Across the road somebody waits in their vehicle, and the sun goes down. Choose your own pictures, and the app puts them there. Nothing about them is drawn anew, and your files stay as they are.' }),
      el('div', { class: 'meet-slots' }, SLOTS.map(card)),
      // One file for both can't be turned, see public/composite/towards.js.
      ...(vehicle && !vehicle.joined && !who ? [el('p', { class: 'hint', textContent: `Does somebody sit in this picture of ${vehicle.name} already? Then their face looks about half as wide when you stand beside it. Better are two pictures, one of them and one of the vehicle: the app puts them into the seat and turns them towards you.` })] : []),
      ...(wrong ? [el('p', { class: 'banner error', role: 'alert', textContent: wrong })] : []),
      el('div', { class: 'row' }, busy
        ? [el('progress'), el('span', { class: 'meet-says', role: 'status', textContent: busy })]
        : [button(who && !vehicle?.joined ? `Put ${who.name} into the opening picture` : 'Put them into the opening picture', make, { class: 'primary', disabled: !!missing }), el('span', { class: 'hint', textContent: missing ?? 'You can move, light and shade everything afterwards.' })]),
    );
  }
  return {
    async open() {
      const last = await api('/api/composites');
      chosen = {};
      wrong = null;
      await load(last);
      draw();
      if (!dialog.open) dialog.showModal();
    },
  };
}
