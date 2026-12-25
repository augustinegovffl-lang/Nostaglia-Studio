// The people of the town. Every look is a short list, so a story can only ask for "Kevin" and always gets the same Kevin.
import { dice, pick } from './chance.js';

export const CAST = {
  kevin: {
    name: 'Kevin',
    size: 1,
    skin: '#f3c9a2',
    face: { eyes: 'dots', buck: true, rest: { smile: 0.5 } },
    hair: { style: 'none' },
    top: { kind: 'hoodie', colour: '#12a5a0' },
    legs: { kind: 'trousers', colour: '#3b3f58', on: 'denim' },
    shoes: '#f2f0ea',
    flash: '#12a5a0',
    extras: ['plaster'],
  },
  mike: {
    name: 'Mike',
    size: 1.03,
    wide: 1.04,
    skin: '#e8b48c',
    face: { eyes: 'silly', brow: '#7a3b1e', freckles: true, gapTooth: true, mouthWide: 104 },
    hair: { style: 'messy', colour: '#c9622c' },
    hat: { kind: 'propeller', colour: '#3aa0ff' },
    top: { kind: 'stripes', colour: '#e94b3c', second: '#fff3dc', tag: true },
    print: { text: 'FRONT', ink: '#23262e', size: [0.95, 0.36], y: 0.84, back: true },
    legs: { kind: 'shorts', colour: '#4a6fb0', on: 'denim', socks: ['#ffd23f', '#5ac48a'] },
    shoes: ['#e94b3c', '#3a7fc4'],
    extras: [],
  },
  dad: {
    name: 'Dad',
    size: 1.1,
    tall: 1.14,
    wide: 1.08,
    belly: 0.7,
    skin: '#edbd96',
    face: { eyes: 'big', eyeSize: [46, 74], brow: '#5a3a26', gap: 84, stubble: true },
    hair: { style: 'balding', colour: '#5a3a26' },
    beard: { kind: 'moustache', colour: '#5a3a26' },
    top: { kind: 'shirt-short', colour: '#f4d35e', tie: ['#d8406a', '#3a7fc4'] },
    legs: { kind: 'trousers', colour: '#9a7f5c', on: 'fabric', crease: true },
    shoes: '#6b4630',
    shoe: 'smart',
    extras: ['tag', 'receipts'],
  },
  mom: {
    name: 'Mom',
    size: 1.07,
    tall: 1.12,
    wide: 0.94,
    skin: '#f0c6a4',
    face: { eyes: 'big', eyeSize: [46, 76], gap: 84, brow: '#4a2a1c', lashes: true, browAt: 140, mouthWide: 62 },
    hair: { style: 'bun', colour: '#6b3a24' },
    top: { kind: 'blazer', colour: '#27365e', shirt: '#ffffff', buttons: '#e8c45a' },
    legs: { kind: 'trousers', colour: '#27365e', on: 'fabric', crease: true },
    shoes: '#1d2233',
    shoe: 'smart',
    glasses: '#b03048',
    extras: ['glasses', 'pencil', 'whistle', 'earrings'],
  },
  grandma: {
    name: 'Grandma',
    size: 0.92,
    tall: 0.86,
    wide: 1.02,
    head: 1.12,
    arms: 1.72,
    skin: '#f0c9ac',
    face: { eyes: 'big', eyeSize: [38, 60], gap: 82, brow: '#c9c5cf', browThick: 13, wrinkles: true, mouthWide: 66 },
    hair: { style: 'curls', colour: '#e9e6ef' },
    top: { kind: 'cardigan', colour: '#8d63c4', shirt: '#ffe3ea', on: 'knit' },
    legs: { kind: 'skirt', colour: '#5a7fb8', dots: '#ffd34d', on: 'fabric', long: 0.74, socks: ['#d9c7b6', '#d9c7b6'] },
    shoes: '#e88aa8',
    shoe: 'slipper',
    glasses: '#d8b24a',
    extras: ['round-glasses', 'pearls', 'earrings'],
  },
  mayor: {
    name: 'Mayor',
    size: 1.1,
    tall: 1.02,
    wide: 1.3,
    belly: 0.8,
    skin: '#f0b99a',
    face: { eyes: 'big', eyeSize: [44, 66], gap: 80, brow: '#8d8f99', browThick: 21, mouthWide: 74 },
    hair: { style: 'balding', colour: '#a9abb5' },
    hat: { kind: 'tiny', colour: '#5a2d94' },
    beard: { kind: 'moustache', colour: '#b4b6c0' },
    top: { kind: 'coat', colour: '#6b3fa8', shirt: '#fff7e6', buttons: '#ffce45', double: true, long: 0.5 },
    legs: { kind: 'trousers', colour: '#33294d', on: 'fabric', crease: true },
    shoes: '#1b1524',
    shoe: 'smart',
    bow: '#f2c23a',
    extras: ['sash', 'cash', 'bow'],
  },
  greg: {
    name: 'Officer Greg',
    size: 1.12,
    tall: 1.16,
    wide: 1.1,
    skin: '#dca37c',
    face: { eyes: 'shades', brow: '#33241c', browAt: 120, mouthWide: 60 },
    hair: { style: 'short', colour: '#33241c' },
    hat: { kind: 'police', colour: '#27324f' },
    beard: { kind: 'brush', colour: '#33241c' },
    top: { kind: 'uniform', colour: '#4a6fae' },
    legs: { kind: 'trousers', colour: '#222b45', on: 'fabric', crease: true },
    shoes: '#14161c',
    shoe: 'smart',
    glasses: '#d8b24a',
    belt: '#1b1e27',
    extras: ['shades', 'belt', 'pouches'],
  },
  chad: {
    name: 'Chad',
    size: 1.1,
    tall: 1.14,
    wide: 1.12,
    arms: 1.14,
    skin: '#e0a06c',
    face: { eyes: 'shades', brow: '#c9973c', browAt: 118, mouthWide: 92 },
    hair: { style: 'slick', colour: '#f0c24a' },
    top: { kind: 'polo', colour: '#ff7fae', popped: true },
    legs: { kind: 'trousers', colour: '#f6f1e4', on: 'fabric', crease: true },
    shoes: '#8a4f2c',
    shoe: 'smart',
    glasses: '#ffc93a',
    belt: '#8a4f2c',
    extras: ['shades', 'chain', 'watch', 'belt'],
  },
  dave: {
    name: 'Homeless Dave',
    size: 1.08,
    tall: 1.1,
    wide: 1.06,
    skin: '#d9a07a',
    face: { eyes: 'big', eyeSize: [44, 66], gap: 84, brow: '#8d8278', browThick: 20, wrinkles: true },
    hair: { style: 'messy', colour: '#8d8278' },
    hat: { kind: 'beanie', colour: '#5f7f52' },
    beard: { kind: 'long', colour: '#9a8f86' },
    top: { kind: 'coat', colour: '#7a6248', shirt: '#b9a98c', on: 'fabric', long: 0.62, elbow: '#8a4f3c' },
    legs: { kind: 'trousers', colour: '#5c5a52', on: 'denim', patch: '#8a6a3f' },
    shoes: ['#6b4a34', '#59503f'],
    shoe: 'smart',
    gloves: '#3f4a3a',
    scarf: '#b5523c',
    extras: ['patches', 'scarf'],
  },
};

// Everybody else: neighbours, shoppers, party guests. The same number always gives the same neighbour.
const SKINS = ['#f7d3b0', '#f0c39a', '#dfa678', '#c98a5c', '#a86a42', '#7d4c30', '#5f3a26'];
const HAIRS = ['#2b1d18', '#4a2f22', '#7a4a2b', '#a9662f', '#e0b04a', '#c9562c', '#1c1c24', '#8b8b96', '#e9e6ef', '#8d5fd0', '#3fb0c9'];
const TOPS = [
  '#ff6b4a',
  '#3aa0ff',
  '#ffc93a',
  '#5ac48a',
  '#b06be0',
  '#ff7fae',
  '#f4efe2',
  '#2f8f8a',
  '#e94b3c',
  '#5a78d8',
  '#ff9a3c',
  '#8fd14f',
];
const LEGS = ['#34406b', '#3b3f58', '#5c5a52', '#7a5a3c', '#2f5f5a', '#59435f', '#9a7f5c', '#23262e'];
export function neighbour(seed, { kid = null, party = false, top = null, lady = null } = {}) {
  const r = dice(seed * 101 + 13);
  const young = kid ?? r() < 0.35;
  const either = r() < 0.5;
  const long = lady ?? either;
  const c = top || pick(TOPS, r());
  const second = pick(TOPS, r());
  const kind = pick(
    young
      ? ['tee', 'hoodie', 'stripes', 'dungarees', 'tee']
      : ['tee', 'shirt', 'sweater', 'blazer', 'cardigan', 'hoodie', 'polo', 'coat', 'vest', 'dungarees'],
    r(),
  );
  const skin = pick(SKINS, r());
  const hair = pick(HAIRS, r());
  const extras = [];
  if (r() < 0.24) extras.push(r() < 0.5 ? 'glasses' : 'round-glasses');
  if (young && r() < 0.3) extras.push('backpack');
  if (!young && long && r() < 0.35) extras.push('pearls');
  if (r() < 0.08) extras.push('headphones');
  if (r() < 0.12 && kind !== 'hoodie') extras.push('scarf');
  if (kind === 'shirt' && r() < 0.5) extras.push('bow');
  return {
    name: `Neighbour ${seed}`,
    size: young ? 0.86 + 0.1 * r() : 1.04 + 0.1 * r(),
    tall: young ? 0.94 : 1.04 + 0.16 * r(),
    wide: 0.94 + 0.22 * r() ** 2,
    belly: !young && r() < 0.3 ? 0.5 + 0.4 * r() : 0,
    skin,
    face: {
      eyes: r() < 0.24 ? 'dots' : 'big',
      eyeSize: [42 + 8 * r(), 64 + 18 * r()],
      gap: 80 + 10 * r(),
      brow: hair,
      lashes: long,
      mouthWide: 66 + 26 * r(),
      freckles: r() < 0.14,
      stubble: !long && !young && r() < 0.2,
    },
    hair: {
      style: long
        ? pick(['bob', 'long', 'ponytail', 'plaits', 'bun', 'curly'], r())
        : pick(['short', 'messy', 'curly', 'mohawk', 'slick', 'short', ...(young ? ['messy'] : ['balding', 'none'])], r()),
      colour: hair,
    },
    ...(party
      ? { hat: { kind: 'party', colour: pick(TOPS, r()) } }
      : r() < 0.16
        ? { hat: { kind: pick(['cap', 'beanie', 'cap'], r()), colour: second, back: r() < 0.3 } }
        : {}),
    ...(!long && !young && r() < 0.28 ? { beard: { kind: pick(['brush', 'moustache'], r()), colour: hair } } : {}),
    top: { kind, colour: c, second, shirt: '#fffaf0', on: ['sweater', 'cardigan'].includes(kind) ? 'knit' : 'fabric' },
    legs: {
      kind: long && r() < 0.35 ? 'skirt' : young && r() < 0.4 ? 'shorts' : 'trousers',
      colour: pick(LEGS, r()),
      on: r() < 0.6 ? 'denim' : 'fabric',
      long: 0.6,
      socks: ['#ffffff', '#ffffff'],
    },
    shoes: pick(['#f2f0ea', '#e94b3c', '#3a7fc4', '#23262e', '#8a4f2c', '#ffc93a'], r()),
    shoe: young || r() < 0.6 ? 'trainer' : 'smart',
    bow: second,
    scarf: second,
    bag: second,
    extras,
  };
}
// The forty-one brothers: the same boy again and again, only the size changes a little.
export const brother = (i) => ({
  name: `Son ${i + 1}`,
  size: 0.7 + 0.16 * (((i * 37) % 41) / 41),
  tall: 0.88,
  skin: '#edbd96',
  face: { eyes: 'dots', brow: '#5a3a26', buck: i % 5 === 2 },
  hair: { style: 'short', colour: '#6b4128' },
  top: { kind: 'tee', colour: '#e5413a' },
  print: { text: String(i + 1), ink: '#ffffff', size: [0.62, 0.5], y: 0.62 },
  legs: { kind: 'shorts', colour: '#34507f', on: 'denim', socks: ['#ffffff', '#ffffff'] },
  shoes: '#f2f0ea',
  extras: ['band'],
});
export const lookOf = (who) =>
  typeof who === 'object'
    ? who
    : CAST[who] || (/^son-/.test(who) ? brother(Number(who.slice(4)) || 0) : neighbour(Number(String(who).replace(/\D/g, '')) || 1));
