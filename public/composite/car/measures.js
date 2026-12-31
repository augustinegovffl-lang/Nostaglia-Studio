// The measures of the viewer's own car, in metres. Its shapes are made with them (scripts/car/parts.mjs), and whoever sits in it moves by them (seat.js).
// x: to the back of the car, y: up from the lower edge of the window, z: into the car from the plane of the window. It is the door on the right of the car.
export const CAR = {
  hinge: [-0.74, -0.03], // where the door turns: x and z
  latch: 0.36,
  ground: -1.33,
  sill: -0.742,
  floor: -0.775,
  window: [[-0.605, 0], [-0.07, 0.595], [0.3, 0.595], [0.345, 0]],
  lever: [-0.437, 0.06], // where the handle turns: x and z
  mirror: { at: [-0.2, 0.019, -0.137], round: 1, square: 3 }, // round: the radius of its glass, which is a part of a ball. square: how square it is, 2 would be an ellipse
  eye: [0, 0.31, 0.422],
};
