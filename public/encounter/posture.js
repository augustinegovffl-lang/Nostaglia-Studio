// Where the hips, the neck and the eyes of somebody are who walks, stands, bends down or looks down at themselves. Plain numbers, so the page can draw
// the body around them and the server knows as well from where something is seen. Lengths in metres, angles in radians, and -z is ahead.
import { clamp } from './walk.js';

export const BODY = { tall: 1.76, eye: 1.645, shoulder: 1.425, hip: 0.945 };
const RAD = Math.PI / 180;
export const aboutX = (a, [x, y, z]) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
export const aboutY = (a, [x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
export const aboutZ = (a, [x, y, z]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
const plus = (a, b) => a.map((v, i) => v + b[i]);

// walk: from planWalk().at(t). look: { yaw, pitch }. crouch: 0 stands, 1 squats. lean: degrees more to the front. land: how high the ground is.
// size: how tall somebody is, compared with BODY.
// walk.tilt: how far the back leans to the right, when it does more than follow the head.
// middle: the point on the ground below the hips. bow: how far the back is bent. eye: where the eyes are. yaw, pitch, roll: where they look.
export function postureOf({ walk, look, crouch = 0, lean = 0, land = 0, size: s = 1 }) {
  const [cos, sin] = [Math.cos(walk.turn), Math.sin(walk.turn)];
  const settle = walk.settle || 0;
  const middle = [walk.x + cos * walk.sway + sin * settle * 0.55, land + walk.bob - crouch * 0.42 * s, walk.z + sin * walk.sway - cos * settle * 0.55];
  const down = clamp(-look.pitch - 0.25, 0, 1.2);
  const bow = (2.5 + 2.2 * clamp(walk.speed / 1.3) + down * 5 + crouch * 34 + lean + settle * 90) * RAD; // looking down bends the back a little
  // A point of the upper body, that bends and turns above the hips.
  const body = (p) => {
    const [x, y, z] = plus(aboutX(-bow, aboutY(-walk.twist, aboutZ(-walk.roll * 1.6 - (walk.tilt || 0), plus(p, [0, -BODY.hip * s, 0])))), [0, BODY.hip * s, 0]);
    return plus(middle, [cos * x - sin * z, y, sin * x + cos * z]);
  };
  // The head sits on the neck and turns around it, so looking down also moves the eyes forward and down.
  const neck = body([0, 1.5 * s, -0.012 * s]);
  const [yaw, pitch] = [look.yaw + walk.yaw, look.pitch + walk.nod];
  const eye = plus(neck, aboutY(-yaw, aboutX(pitch * 0.72, [0, 0.145 * s, -0.092 * s])));
  return { middle, bow, body, neck, eye, yaw, pitch, roll: walk.roll };
}
