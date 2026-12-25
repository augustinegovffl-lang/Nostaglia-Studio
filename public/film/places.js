// The map: every place in town and the spots where people, animals and things go there. Only numbers, so a plan can be
// written (and checked) without drawing anything.
//
// Outside, one map for the whole town: north is -z, Main Street runs north to south along x = 0, Maple Street west to east along z = 0.
// Inside, every room has its own middle at [0, 0], and its back wall is in the north.
// spot: { at: [x, z] or [x, height, z], face: degrees (0 looks south, to the camera; 90 east; 180 north; 270 west), seat: height of a chair }
export const SEAT = 1.05;
export const TABLE = 1.72;
export const ROAD = 13; // width of the road
export const WALK = 4.6; // width of a pavement
// The water tower: a round deck runs around the tank, high above the roofs.
export const TOWER = { at: [58, -88], tank: 7.3, reach: 12, high: 25.6 };
// The nearest spot on the deck, so nobody steps off it by accident.
export function onDeck(x, z) {
  const [dx, dz] = [x - TOWER.at[0], z - TOWER.at[1]];
  const far = Math.hypot(dx, dz) || 1;
  const f = Math.min(TOWER.reach - 1, Math.max(TOWER.tank + 0.8, far)) / far;
  return [TOWER.at[0] + dx * f, TOWER.at[1] + dz * f];
}
// How high the ground is outside: road, pavement, town square, lawn, or the deck of the water tower.
export function ground(x, z) {
  const [a, b, edge] = [Math.abs(x), Math.abs(z), ROAD / 2 + WALK];
  if (Math.hypot(x - TOWER.at[0], z - TOWER.at[1]) <= TOWER.reach) return TOWER.high;
  if (a < 32 && z < -70 && z > -122) return 0.18;
  if ((a < ROAD / 2 && b < 165) || (b < ROAD / 2 && a < 165)) return 0;
  if ((a < edge && b < 165) || (b < edge && a < 165)) return 0.23;
  return -0.12;
}
const STEP = 0.5; // anything higher than this is not a step but a wall, such as the edge of the tower's deck
const around = Array.from({ length: 40 }, (_, i) => [0.8 * Math.sqrt((i + 0.5) / 40), i * 2.4]).map(([r, a]) => [
  r * Math.cos(a),
  r * Math.sin(a),
]);
const sides = (r) => [
  [r, 0],
  [-r, 0],
  [0, r],
  [0, -r],
];
// Is there a curb within reach of somebody's feet?
export const uneven = (x, z, reach = 1.3) => sides(reach).some(([a, b]) => ground(x + a, z + b) !== ground(x, z));
// How high a body is while it goes over a curb: a short slope instead of a jump.
export function slope(x, z) {
  const here = ground(x, z);
  if (!uneven(x, z, 0.8)) return here;
  const heights = around.map(([a, b]) => ground(x + a, z + b));
  return heights.reduce((sum, h) => sum + (Math.abs(h - here) < STEP ? h : here), 0) / heights.length;
}

// How wide and how long every kind of car is, and the ones that are always parked: [kind, colour, x, z, degrees].
export const CARS = { hatch: [4.2, 8.9], police: [4.2, 8.9], open: [4.2, 8.9], sport: [4.4, 9.1], tractor: [4.4, 6.2], bus: [5.8, 17.8] };
export const PARKED = [
  ['hatch', '#c4483a', 4.4, 82, 0],
  ['hatch', '#3f7fb0', -4.4, 33, 180],
  ['hatch', '#e9e4d8', -4.4, 97, 180],
  ['hatch', '#4d9a6a', 4.4, 104, 0],
  ['hatch', '#e2b23a', 4.4, -57, 0],
  ['hatch', '#7d6bb8', -4.4, -44, 180],
  ['hatch', '#d98a4a', 31.6, 53.6, -90],
];
// How far a spot is inside a car. Below zero it is next to it. turn: where the car looks, in radians.
export function inCar(x, z, kind, [cx, cz], turn) {
  const [wide, long] = CARS[kind];
  const [dx, dz, cos, sin] = [x - cx, z - cz, Math.cos(turn), Math.sin(turn)];
  return Math.min(wide / 2 - Math.abs(dx * cos - dz * sin), long / 2 - Math.abs(dx * sin + dz * cos));
}

const chairs = (list, face, seat = SEAT) => list.map(([x, z]) => ({ at: [x, z], face, seat }));
const grid = (xs, zs) => zs.flatMap((z) => xs.map((x) => [x, z]));

// ---------- Rooms. size: width, depth, height ----------
export const ROOMS = {
  classroom: {
    size: [17, 15, 7],
    spots: {
      star: { at: [0.4, -3.2], face: 0 },
      second: { at: [-2.2, -3.4], face: 40 },
      third: { at: [3, -3.1], face: -40 },
      boss: { at: [-1.4, -5.2], face: 0 },
      door: { at: [6.6, -4.6], face: 270 },
    },
    seats: chairs(grid([-5, -1.7, 1.7, 5], [0.65, 3.65, 6.65]), 180),
    standing: grid([-6.6, 6.8], [-1.5, 1.6]),
  },
  hallway: {
    size: [10, 30, 6.6],
    spots: {
      star: { at: [0, 3], face: 0 },
      second: { at: [-1.9, 1.4], face: 30 },
      third: { at: [2, 0.8], face: -30 },
      boss: { at: [2.6, 4.4], face: 250 },
      door: { at: [3.6, 5], face: 270 },
      far: { at: [0.4, -11], face: 0 },
    },
    seats: [],
    standing: [
      [-3.2, -1.5],
      [3.1, -3],
      [-2.6, -5],
      [2.4, -7],
      [-3, -9.5],
      [0.6, -5.8],
      [2.8, -11.5],
      [-1.2, -12],
    ],
  },
  canteen: {
    size: [20, 17, 7.4],
    spots: {
      star: { at: [0.2, -2.6], face: 0 },
      second: { at: [-2.6, -2.9], face: 40 },
      third: { at: [3, -2.6], face: -40 },
      boss: { at: [-2, -7.2], face: 0 },
      door: { at: [8.8, 3.6], face: 270 },
    },
    seats: [-5.6, 0.2, 6].flatMap((x) =>
      [0.6, 5.2].flatMap((z) =>
        [-1, 1].flatMap((e) => [-1.2, 1.2].map((o) => ({ at: [x + o, z + e * 1.45], face: e > 0 ? 180 : 0, seat: SEAT }))),
      ),
    ),
    standing: [
      [-8.6, -2.6],
      [8.4, -3],
      [8.6, 0.6],
    ],
  },
  gym: {
    size: [30, 21, 11],
    spots: {
      star: { at: [0, 1], face: 0 },
      second: { at: [-2.6, -0.4], face: 40 },
      third: { at: [2.9, -0.6], face: -40 },
      boss: { at: [6.4, 0.6], face: 280 },
      door: { at: [13.6, 5.8], face: 270 },
      hoop: { at: [-11, 0], face: 270 },
    },
    seats: [0, 1, 2].flatMap((r) =>
      [-9, -6.8, -4.6, -2.4, -0.2, 2, 4.2, 6.4].map((x) => ({
        at: [x + 0.6 * (r % 2), 1.2 + r * 0.95 - SEAT, -7.45 - r],
        face: 0,
        seat: SEAT,
      })),
    ),
    standing: [
      [-6.8, -3.4],
      [7.4, -3.6],
      [-9, 1.4],
      [9.4, 2],
    ],
  },
  home: {
    size: [15, 12, 6.4],
    spots: {
      star: { at: [-0.4, 2.9], face: 0 },
      second: { at: [-3.2, 2.3], face: 40 },
      third: { at: [2.8, 2.1], face: -40 },
      boss: { at: [4.4, -1.6], face: 300 },
      door: { at: [5.2, -4.6], face: 0 },
    },
    seats: chairs(
      [
        [-1.3, -2.35],
        [0.6, -2.35],
      ],
      0,
      1.12,
    ),
    standing: [
      [-5.4, 0.2],
      [4.8, 0.4],
    ],
  },
  kitchen: {
    size: [14, 12, 6.4],
    spots: {
      star: { at: [-3.4, 3.2], face: 20 },
      second: { at: [3.4, 2.6], face: -40 },
      third: { at: [-3.6, -1.6], face: 40 },
      boss: { at: [2.6, -3.4], face: 330 },
      door: { at: [5.8, 2], face: 270 },
    },
    seats: [
      [-1, -0.85, 0],
      [1, -0.85, 0],
      [-1, 2.85, 180],
      [1, 2.85, 180],
    ].map(([x, z, face]) => ({ at: [x, z], face, seat: SEAT })),
    standing: [
      [-5.4, 0.6],
      [4.8, -1.2],
    ],
  },
  bedroom: {
    size: [13, 12, 6.2],
    spots: {
      star: { at: [0.6, 2.4], face: 0 },
      second: { at: [3.4, 0.8], face: -40 },
      third: { at: [-1, 0.8], face: 30 },
      boss: { at: [4.6, 2.6], face: 270 },
      door: { at: [5.4, 2.5], face: 270 },
      bed: { at: [-3.6, 1.35, -3.4], face: 0 },
    },
    seats: chairs([[-1.95, -1.2]], 60, 1.25),
    standing: [
      [5, -2],
      [0.6, -2.6],
    ],
  },
  shop: {
    size: [18, 15, 6.6],
    spots: {
      star: { at: [-0.6, 3.4], face: 0 },
      second: { at: [-3.4, 2.6], face: 40 },
      third: { at: [2.3, 2.9], face: -40 },
      boss: { at: [7.8, 2.6], face: 270 },
      door: { at: [-8, 3.4], face: 90 },
      till: { at: [4.9, 2.4], face: 90 },
      aisle: { at: [-1, -4], face: 90 },
    },
    seats: [],
    standing: [
      [-6.4, -3.8],
      [-1, -4.2],
      [4.2, -4.4],
      [-6.6, 0.4],
      [3.9, -1.2],
    ],
  },
  diner: {
    size: [18, 13, 6.4],
    spots: {
      star: { at: [0.4, 0], face: 0 },
      second: { at: [-2.4, -0.3], face: 40 },
      third: { at: [3.2, -0.2], face: -40 },
      boss: { at: [1, -5.5], face: 0 },
      door: { at: [8, 3.4], face: 270 },
    },
    seats: [
      ...[-6, -0.8, 4.4].flatMap((x) => [
        { at: [x + 1.6, 2.8], face: 270, seat: SEAT },
        { at: [x - 1.6, 2.8], face: 90, seat: SEAT },
      ]),
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ at: [-3.4 + i * 1.8, -2.9], face: 180, seat: 1.57 })),
    ],
    standing: [
      [-7.4, -2.6],
      [7.4, -2],
    ],
  },
  police: {
    size: [16, 13, 6.4],
    spots: {
      star: { at: [-3, 2], face: 20 },
      second: { at: [-5.4, 1.4], face: 60 },
      third: { at: [0.2, 1.8], face: 330 },
      boss: { at: [-3, -3.3], face: 0, seat: SEAT },
      door: { at: [7, 3.6], face: 270 },
      cell: { at: [4.8, -3.4], face: 0 },
    },
    seats: chairs(
      [
        [3.6, -5.3],
        [6.2, -5.3],
      ],
      0,
    ),
    standing: [
      [-6.6, -1.2],
      [1.2, 3.6],
    ],
  },
  hospital: {
    size: [17, 13, 6.4],
    spots: {
      star: { at: [0, 1.8], face: 0 },
      second: { at: [-2.8, 1.4], face: 40 },
      third: { at: [2.9, 1.2], face: -40 },
      boss: { at: [2.4, -1], face: 250 },
      door: { at: [7.6, 3], face: 270 },
      bed: { at: [0, 1.62, -3.6], face: 0 },
      bed2: { at: [-5.4, 1.62, -3.6], face: 0 },
      bed3: { at: [5.4, 1.62, -3.6], face: 0 },
    },
    seats: [],
    standing: [
      [-6.8, 0.8],
      [6.4, 0.4],
    ],
  },
  office: {
    size: [17, 13, 7.4],
    spots: {
      star: { at: [0, 1.6], face: 20 },
      second: { at: [-2.6, 1], face: 40 },
      third: { at: [2.8, 1.1], face: 320 },
      boss: { at: [0, -4.1], face: 0, seat: 1.25 },
      door: { at: [7.4, 3], face: 270 },
    },
    seats: [],
    standing: [
      [-5.6, -0.6],
      [5.6, -0.8],
    ],
  },
  bank: {
    size: [18, 15, 7.6],
    spots: {
      star: { at: [-0.6, 2.6], face: 0 },
      second: { at: [-3.4, 1.8], face: 40 },
      third: { at: [2.4, 2.2], face: -40 },
      boss: { at: [0, -4.3], face: 0 },
      till: { at: [0, -1.4], face: 180 },
      door: { at: [-7.6, 4.2], face: 90 },
      vault: { at: [5.8, -4.6], face: 0 },
    },
    seats: chairs([[7.6, 1.6]], 270),
    standing: [
      [-6.2, -0.6],
      [6.4, -1.2],
      [-5.6, 4.4],
      [5.4, 3.8],
    ],
  },
  // Cars drive through it from north to south, between the brushes.
  'car wash': {
    size: [15, 26, 8],
    spots: {
      star: { at: [0, 0.6], face: 0 },
      second: { at: [-3.4, 4.6], face: 30 },
      third: { at: [3.4, 4.4], face: -30 },
      boss: { at: [5, 7], face: 300 },
      door: { at: [5.6, 9], face: 270 },
    },
    seats: [],
    standing: [
      [-5.8, 7.6],
      [5.9, 5],
    ],
  },
  club: {
    size: [22, 18, 9],
    spots: {
      star: { at: [0, 2.6], face: 0 },
      second: { at: [-2.5, 1.4], face: 30 },
      third: { at: [2.7, 1.2], face: -30 },
      boss: { at: [0, 1.3, -7.7], face: 0 },
      door: { at: [10, 5], face: 270 },
      bar: { at: [-10.2, 2], face: 90 },
    },
    seats: [],
    standing: [
      [-4.8, 0.2],
      [5, 0],
      [-1.6, -1.6],
      [1.8, -1.9],
      [-3.6, -2.4],
      [4.4, -2.6],
      [0.2, -3.2],
      [-5.6, 3],
      [5.8, 2.8],
      [-6.6, -1.4],
      [7, -0.8],
    ],
  },
};

// ---------- Outside ----------
// wide: a first view that shows the whole place. cars: a spot where a car can stand. path: a way that people walk or run along.
export const OUTSIDE = {
  street: {
    middle: [0, 52],
    spots: {
      star: { at: [0.4, 52], face: 0 },
      second: { at: [-2.4, 51], face: 30 },
      third: { at: [3.1, 50.8], face: -30 },
      boss: { at: [5, 54], face: 260 },
      door: { at: [-14.6, 41.6], face: 90 },
    },
    wide: { eye: [-4.4, 7.4, 76], aim: [0.4, 3.4, 47], lens: 40 },
    cars: [
      [2.75, 46, -10],
      [-3.3, 41, 190],
    ],
    path: [
      [0.4, 24],
      [0.4, 80],
    ],
    standing: [
      [-8.8, 47],
      [8.9, 46],
      [-8.6, 57],
      [8.6, 58.5],
      [-9.4, 40],
      [9.2, 38],
      [-3.4, 44],
      [3.6, 42],
    ],
  },
  home: {
    middle: [-9, 40],
    spots: {
      star: { at: [-9, 41], face: 60 },
      second: { at: [-10.4, 38.6], face: 80 },
      third: { at: [-9.4, 43.6], face: 100 },
      boss: { at: [-6.6, 45], face: 240 },
      door: { at: [-14.6, 41.6], face: 90 },
    },
    wide: { eye: [6, 5.4, 52], aim: [-17, 4.2, 39.4], lens: 46 },
    cars: [[-4, 47, 180]],
    path: [
      [-9, 24],
      [-9, 70],
    ],
    standing: [
      [-12.6, 45.6],
      [-8.8, 47],
      [-9.2, 33],
    ],
  },
  crossing: {
    middle: [0, 14],
    spots: {
      star: { at: [0.4, 14], face: 0 },
      second: { at: [-2.2, 13], face: 30 },
      third: { at: [3, 12.8], face: -30 },
      boss: { at: [2, 11], face: 340 },
      door: { at: [-9, 14], face: 90 },
    },
    wide: { eye: [6.6, 8.4, 33], aim: [0, 2.6, 6], lens: 42 },
    cars: [[-3.2, 21, 180]],
    path: [
      [0.4, 34],
      [0.4, -12],
    ],
    standing: [
      [-8.8, 12.4],
      [8.9, 12.2],
      [-8.8, 16],
      [8.8, 17],
      [-3.8, 9.4],
      [5.4, 9.8],
    ],
  },
  'bus stop': {
    middle: [8.4, 24],
    spots: {
      star: { at: [8.2, 24.4], face: 270 },
      second: { at: [8.8, 21.8], face: 285 },
      third: { at: [8.6, 27], face: 250 },
      boss: { at: [8.2, 18.4], face: 320 },
      door: { at: [9, 34], face: 180 },
    },
    wide: { eye: [-7, 4.2, 28], aim: [8.6, 2.9, 24], lens: 46 },
    cars: [[3, 24, 0]],
    path: [
      [8.2, 44],
      [8.2, 14],
    ],
    standing: [
      [9.2, 19.6],
      [8.4, 29.6],
    ],
  },
  shops: {
    middle: [0, -34],
    spots: {
      star: { at: [0.2, -31], face: 0 },
      second: { at: [-2.4, -32.2], face: 30 },
      third: { at: [3, -32], face: -30 },
      boss: { at: [5.6, -29.6], face: 280 },
      door: { at: [9, -33], face: 270 },
      mart: { at: [10.5, -14.7], face: 270 },
    },
    wide: { eye: [-3.4, 6.6, -8], aim: [0.4, 3.8, -40], lens: 44 },
    cars: [[-3.6, -26, 180]],
    path: [
      [0.2, -10],
      [0.2, -62],
    ],
    standing: [
      [-8.6, -28],
      [8.8, -26.4],
      [-8.8, -38],
      [8.7, -41],
      [-1.3, -42],
      [3.4, -45],
    ],
  },
  square: {
    roof: [0, 18.7, -118.6],
    middle: [0, -80],
    spots: {
      star: { at: [0, -79], face: 0 },
      second: { at: [-2.7, -80.2], face: 30 },
      third: { at: [2.9, -80.4], face: -30 },
      boss: { at: [0, 2.35, -117.2], face: 0 },
      door: { at: [0, -112], face: 0 },
    },
    wide: { eye: [-5, 7.4, -52], aim: [0, 7.6, -104], lens: 46 },
    cars: [],
    path: [
      [-20, -78],
      [20, -78],
    ],
    standing: [
      [-9, -84],
      [9.4, -84.6],
      [-12, -90],
      [12.4, -91],
      [-6.4, -99],
      [7, -99.6],
      [-14.4, -80],
      [15, -81],
      [-4.6, -83.8],
      [5.4, -84],
    ],
  },
  park: {
    middle: [-60, 34],
    spots: {
      star: { at: [-59, 34], face: 0 },
      second: { at: [-61.8, 33], face: 30 },
      third: { at: [-56.2, 32.8], face: -30 },
      boss: { at: [-53, 35], face: 280 },
      door: { at: [-46, 30], face: 270 },
    },
    wide: { eye: [-50, 6.4, 58], aim: [-62, 2.6, 34], lens: 44 },
    cars: [],
    path: [
      [-44, 34],
      [-78, 34],
    ],
    standing: [
      [-64, 30.6],
      [-54.4, 29.4],
      [-67, 33],
      [-51, 31],
    ],
  },
  'forty-one house': {
    middle: [15, 66],
    spots: {
      star: { at: [12.5, 66], face: 270 },
      second: { at: [11.6, 63], face: 290 },
      third: { at: [11.8, 69], face: 250 },
      boss: { at: [8.8, 61], face: 320 },
      door: { at: [18.6, 66], face: 270 },
    },
    wide: { eye: [-6.9, 7.2, 66.6], aim: [18, 4.6, 66.1], lens: 53 },
    cars: [],
    path: [
      [9, 90],
      [9, 44],
    ],
    standing: [
      [14, 60.6],
      [14, 71.4],
      [15.4, 63],
      [15.6, 69],
    ],
  },
  school: {
    middle: [64, -10],
    spots: {
      star: { at: [64, -9.6], face: 0 },
      second: { at: [61.2, -10.2], face: 30 },
      third: { at: [66.9, -10.4], face: -30 },
      boss: { at: [69.8, -9], face: 290 },
      door: { at: [64, -15.4], face: 0 },
    },
    wide: { eye: [58, 6.4, 12], aim: [64, 5.6, -20], lens: 50 },
    cars: [[74, -3, 90]],
    path: [
      [44, -9],
      [86, -9],
    ],
    standing: [
      [56.6, -10.6],
      [72.6, -10.8],
      [59, -9],
      [76, -9.4],
    ],
  },
  police: {
    middle: [-34, -10],
    spots: {
      star: { at: [-34, -9.4], face: 0 },
      second: { at: [-36.8, -10], face: 30 },
      third: { at: [-31.2, -10.2], face: -30 },
      boss: { at: [-28.4, -9], face: 290 },
      door: { at: [-34, -15.4], face: 0 },
    },
    wide: { eye: [-27, 5.6, 10], aim: [-34, 5, -18], lens: 50 },
    cars: [[-24, -3.4, 90]],
    path: [
      [-14, -9],
      [-52, -9],
    ],
    standing: [
      [-40.6, -9.6],
      [-26, -10.4],
    ],
  },
  // The biggest house in town, at the quiet end of Maple Street.
  mansion: {
    middle: [-78, -10],
    spots: {
      star: { at: [-78, -9.2], face: 0 },
      second: { at: [-80.8, -9.8], face: 30 },
      third: { at: [-75.2, -10], face: -30 },
      boss: { at: [-72.8, -9], face: 290 },
      door: { at: [-78, -20.4], face: 0 },
    },
    wide: { eye: [-71, 5.4, 11], aim: [-79, 6, -20], lens: 54 },
    cars: [[-70, -3.4, 90]],
    path: [
      [-58, -9],
      [-98, -9],
    ],
    standing: [
      [-85.4, -9.6],
      [-70.4, -10.2],
    ],
  },
  // High up: the tank is behind everybody on the right, the sky and the whole town on the left. deck: the spots are on the ring.
  'water tower': {
    middle: [51, -81],
    deck: true,
    spots: {
      star: { at: [50.2, -81.4], face: 0 },
      second: { at: [48.3, -83.3], face: 40 },
      third: { at: [55.9, -79], face: 300 },
      boss: { at: [47.5, -86.4], face: 60 },
      door: { at: [63, -78.4], face: 0 },
      switch: { at: [52.7, -80.5], face: -12 },
    },
    wide: { eye: [31, 34, -52], aim: [56, 28.6, -87], lens: 46 },
    cars: [],
    path: [
      [47.6, -86],
      [57, -78.2],
    ],
    standing: [
      [58.8, -78.4],
      [47.4, -87.6],
    ],
  },
  hospital: {
    middle: [108, -10],
    spots: {
      star: { at: [108, -9.4], face: 0 },
      second: { at: [105.2, -10], face: 30 },
      third: { at: [110.8, -10.2], face: -30 },
      boss: { at: [113.6, -9], face: 290 },
      door: { at: [108, -15.4], face: 0 },
    },
    wide: { eye: [101, 6, 12], aim: [108, 7, -20], lens: 52 },
    cars: [[118, -3.4, 90]],
    path: [
      [90, -9],
      [126, -9],
    ],
    standing: [
      [101.6, -9.6],
      [115.4, -10.4],
    ],
  },
};

export const isRoom = (name) => name in ROOMS;
export const placeOf = (name, inside = false) => (inside ? ROOMS[name] || OUTSIDE[name] : OUTSIDE[name] || ROOMS[name]);
// The light a room has by itself. Night outside turns its lamps on and its windows dark.
export const moodOf = (room, mood) => (room === 'club' ? 'club' : ['night', 'dusk', 'evening'].includes(mood) ? 'evening' : 'room');
