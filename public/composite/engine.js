// Draws one scene that is put together from a background and from what somebody brought along: pictures with transparency, movements and 3D
// figures. What they brought is shown as it is in their file. The app only decides where it stands, how large it is there, and how the light, the
// air and the ground of the place act on it.
//
// The background is not a flat backdrop. It is laid onto the ground and onto the distance from the place where it was seen, so when the viewer
// takes a step, the ground near the feet passes faster than the hills. Everything works in real amounts of light, and a picture that nothing is
// put into comes out exactly as it went in.
import * as THREE from 'three';
import { AROUND_FRAGMENT, AROUND_VERTEX, coveredBy, kindsAre, smaller, surroundings, TURNS } from './surroundings.js';
import { EYES, eyesAtTime, eyesWithin, MOST_EYES, piecesOf, seedOf } from './eyes.js';
import { levelAt } from './along.js';
import { driveOf, dustOf, shownFrom } from './drive.js';
import { dustIn } from './dust.js';
import { FRONTS, frontsOf, MOST_FRONTS, placeFronts } from './fronts.js';
import { figuresIn, putThere } from './figures.js';
import { Frames } from './frames.js';
import { jointsWithin } from './joints.js';
import { layersIn, towards } from './towards.js';
import { drawAboard, pointsAboard } from './aboard.js';
import { leftOut } from './behind.js';
import { BLADES } from './blades.js';
import { drawnIn, enlarged } from './crisp.js';
import { brighter, grainOf, guessHorizon, guessLight, lightAt, readPlace } from './light.js';
import { clamp, cropOf, facingAt, FAR, filmTime, focal, phaseAt, RAD, soft as ease, thingAt, toGroundFrom, toPicture as toPictureOf, toPictureFrom, widthOf } from './moves.js';
import { behindDoor, BRIGHTER, duskOf, usedTo } from './dark.js';
import { momentsOf } from './moments.js';
import { joinsOf, lensOf, mirrorOf, MOST_NEARER, turnOf } from './nearer.js';
import { judgedAt, stepOf } from './steady.js';
import { shownAt } from './plan.js';
import { unlike } from './same.js';
import { pointsIn } from './shrink.js';
import { standsIn } from './stands.js';
import { squareFor, squareOf, STEEP } from './above.js';
import { ROOM, wheelsApart } from './wheels.js';
import { GUSTS, ACROSS as LEAVES, horizonOf, kindsIn, leavesOf } from './wind.js';
import { CAP, capAt, HAND } from './cap.js';
import { carAt, eyesOf, goesAlong, gripOf, isYou, leansAt, spoutOf, takenAt, takesAt, tiltAt, turnedAt, turnsAlong, whereOf, youOf } from './you.js';

const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LENS = 0.0014; // half of how wide a lens is, in metres: about as wide as the eye opens in the evening
const V4 = (x = 0, y = 0, z = 1, w = 1) => new THREE.Vector4(x, y, z, w);

// ---------- Shaders ----------
const COLOUR = `
  vec3 toLight(vec3 c) { return mix(c / 12.92, pow((max(c, 0.) + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
  vec3 toShown(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
  float bright(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
`;
// The background at a point of the world, seen from where it was painted or filmed. crop: which part of the picture is seen.
const PLACE = `
  uniform sampler2D place;
  uniform vec4 crop;
  uniform vec2 screen; // its size in points while the viewer stands where the background was seen, otherwise nothing
  varying vec4 seenAt;
  vec2 placeUv() {
    vec2 p = screen.x > 0. ? gl_FragCoord.xy / screen : seenAt.w > .02 ? seenAt.xy / seenAt.w * .5 + .5 : vec2(.5, 0.);
    return crop.xy + vec2(p.x, 1. - p.y) * crop.zw;
  }
`;
const placeMaterial = (shared, more = {}) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: false, depthTest: false,
    uniforms: { ...shared, piece: { value: null }, pieceBox: { value: V4(0, 0, 1, 1) }, isPiece: { value: false } },
    vertexShader: `
      uniform mat4 base;
      varying vec4 seenAt;
      void main() { vec4 w = modelMatrix * vec4(position, 1.); seenAt = base * w; gl_Position = projectionMatrix * viewMatrix * w; }
    `,
    fragmentShader: `
      precision highp float;
      ${COLOUR}${PLACE}
      uniform sampler2D piece; // what stands in front, by itself, and where in the background it is
      uniform vec4 pieceBox;
      uniform bool isPiece;
      void main() {
        vec2 uv = placeUv();
        if (!isPiece) { gl_FragColor = vec4(toLight(texture2D(place, uv).rgb), 1.); return; }
        vec2 q = (uv - pieceBox.xy) / pieceBox.zw;
        if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) discard;
        vec4 p = texture2D(piece, q);
        if (p.a < .003) discard;
        gl_FragColor = vec4(toLight(p.rgb / p.a) * p.a, p.a);
      }
    `,
    ...more,
  });

// Every flat picture is a card that stands on the ground, with the point where it touches the ground at its spot. What it is used for:
const [CARD, MIRROR, SHADE, TOUCH] = [0, 1, 2, 3];
const CARD_VERTEX = `
  uniform mat4 base;
  uniform vec3 spot; // where it touches the ground
  uniform vec2 size, pivot; // metres of the whole picture, and which point of the picture touches the ground
  uniform float lean, flip, above, away, wide, deep;
  uniform float slope; // how much the ground below it rises to the right, as an angle
  uniform float yaw; // how far it is turned towards somebody at its side, around the point hold of the world
  uniform mat3 tip; // and tipped for somebody who looks down at it
  uniform vec3 hold;
  uniform vec2 falls; // where the shadow goes for each metre of height: to the right and towards the viewer
  uniform vec2 level; // where its wheels touch the ground, see feetOf
  uniform float roomy; // metres beside the picture, for a body that moves above its wheels
  uniform int use;
  varying vec4 seenAt;
  varying vec3 point; // in the world
  varying vec2 at; // in the picture
  varying float high; // metres above the ground
  varying vec2 on; // metres on the ground, beside the spot
  vec3 around(vec3 w) { vec2 d = w.xz - hold.xz; float c = cos(yaw), s = sin(yaw); return vec3(hold.x + c * d.x + s * d.y, w.y, hold.z - s * d.x + c * d.y); }
  void main() {
    vec2 p = position.xy; // 0 to 1, from the top left
    if (use == ${SHADE}) { vec2 more = .18 * size.y / size; p = p * (1. + 2. * more) - more; } // it is softer than the picture, so it needs room beside it
    if (use == ${CARD}) { vec2 more = roomy / size; p = p * (1. + 2. * more) - more; }
    vec3 o; // along the ground, above it, and towards the viewer, from the spot
    if (use == ${TOUCH}) {
      on = vec2(mix(-wide, wide, p.x), mix(-deep, deep, p.y));
      at = pivot;
      high = 0.;
      o = vec3(on.x, level.x + level.y * on.x, on.y);
    } else {
      vec2 q = vec2((p.x - pivot.x) * size.x * flip, (pivot.y - p.y) * size.y);
      float c = cos(lean), s = sin(lean);
      q = mat2(c, s, -s, c) * q;
      at = p;
      high = q.y + above;
      on = vec2(q.x, 0.);
      o = vec3(q.x, use == ${SHADE} ? 0. : use == ${MIRROR} ? -high : high, 0.);
      if (use == ${SHADE}) {
        // As far as to the ground below it, which goes through the feet of its wheels too.
        float far_ = (high - level.x - level.y * q.x) / max(.5, 1. + level.y * falls.x);
        o += vec3(falls.x * far_, 0., falls.y * far_);
        o.y = level.x + level.y * o.x;
      }
    }
    float cg = cos(slope), sg = sin(slope);
    vec3 w = around(spot + vec3(cg * o.x - sg * o.y, sg * o.x + cg * o.y, o.z));
    if (use == ${CARD}) w = hold + tip * (w - hold);
    point = w;
    seenAt = base * vec4(w, 1.);
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  }
`;
const WHEELS = 4;
const LARGER = [1.05, 1.5]; // so many points of the screen for one point of a file: from here on its sharp copy is seen, and from there on only that
const CARD_FRAGMENT = `
  precision highp float;
  ${COLOUR}${PLACE}
  uniform sampler2D map; // with its transparency multiplied in, as the browser unpacks it
  uniform sampler2D fineMap; // the same with sharp edges, for when it is seen enlarged, see layFiner
  uniform float finer; // how many of its points there are for one point of the file it comes from, and 0 without such a copy
  uniform vec2 points, size, pivot; // how many points it has
  uniform vec3 all, fromGround, fromSky, air, sun;
  uniform float shape, wrap, haze, seen, sink, grain, seed, tall, soft, dark, blur, mirror, flip, above, deep, keep, fine; // fine: how much of the background is behind one point of the picture
  uniform vec2 ground; // how high it is below it, and 1 where only grass can be in front of it, see groundOf
  uniform vec4 wheel[${WHEELS}]; // where in the picture, how large, and how far it has turned
  uniform vec4 shoe[2]; // for somebody whose legs move: metres beside the spot and before it, above the ground, and how long half of it is
  uniform vec2 ahead; // where they point
  uniform vec2 level; // where its wheels touch the ground, see feetOf
  uniform vec2 tread[${WHEELS}]; // and each of them: how many metres to the right of its foot it stands, and its radius
  uniform vec3 below; // for what stands on wheels: how high the lower edge of its body is, how deep the body is, and how much light it takes away
  uniform vec4 box; // what the picture covers of itself: nothing is taken from beyond it
  uniform vec4 lid; // the cap of its tank, see lids.js: where, how large in metres, and how far it is open. The picture has a hole there, and is darker around it
  // For what drives: the picture taken apart into its wheels and the rest of it, see wheels.js.
  uniform sampler2D wheelMap, bodyMap, coverMap;
  uniform vec3 wheelSheet; // how many wheels are in their sheet, how many points each of them has there, and whether something is in front of them
  uniform vec2 wheelEdge[${WHEELS}]; // how large each of them really is, and where its lowest point is, both in the picture
  uniform float apart; // how much it is shown like that, from 0 to 1
  uniform vec3 springs; // how far its body has gone up above its wheels, in metres, and the cosine and sine of how it has turned
  // For somebody who sits in the picture of a vehicle and is turned towards the viewer, see towards.js: the two files that the picture is made of, and where they are in it.
  uniform sampler2D whoMap, rideMap, behindMap; // the last one: how much of them is left out behind a part of the vehicle, see behind.js
  uniform vec3 whoAt[2], rideAt[2];
  uniform vec3 seat; // below which line of the picture nothing of them is seen, whether they are in front of the vehicle, and how much it is shown like that, from 0 to 1
  uniform vec2 faceAt; // the middle of their face in the picture, and in the world, and which way the picture goes from there for whoever is turned
  uniform vec3 faceSpot, faceRight, faceUp;
  uniform float roomy;
  uniform sampler2D bare; // the place alone, as it is seen right now, its size in points, and how much that counts instead of the picture of the place
  uniform vec3 bareSize;
  uniform int use;
  varying vec2 at, on;
  varying float high;
  varying vec3 point;
  ${FRONTS}
  float noise(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float bell(vec2 p) { return sqrt(-2. * log(max(1e-5, noise(p)))) * cos(6.2831853 * noise(p + 17.31)); }
  vec4 look(vec2 uv, float lod) { return (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) ? vec4(0.) : textureLod(map, uv, lod); }
  float within(vec2 uv) { return step(0., uv.x) * step(0., uv.y) * step(uv.x, 1.) * step(uv.y, 1.); }
  // How much is covered around a point, softly: r in metres.
  float covered(vec2 uv, float r) {
    float lod = max(0., log2(max(1., r * .9 * points.y / size.y)));
    float turn = noise(gl_FragCoord.xy + seed) * 6.2831853;
    float sum = 0.;
    for (int i = 0; i < 14; i++) {
      float k = float(i);
      float far = sqrt((k + .5) / 14.) * r;
      float a = k * 2.39996 + turn;
      sum += look(uv + vec2(cos(a), sin(a)) * far / size, lod * .8).a;
    }
    return sum / 14.;
  }
  float edgeAt(vec2 uv, float lod) { return look(uv, lod).a; }
  // What the place shows here: in its own picture at uv, or as it is seen right now.
  vec3 placeAt(vec2 uv, float lod, float now) {
    vec3 c = bareSize.z < 1. ? toLight(textureLod(place, uv, lod).rgb) : vec3(0.);
    return bareSize.z > 0. ? mix(c, textureLod(bare, gl_FragCoord.xy / bareSize.xy, max(0., now + log2(bareSize.y / 1920.))).rgb, bareSize.z) : c;
  }
  ${GUSTS}${BLADES}
  ${EYES}
  // Whoever sits in it, seen on a picture that is turned around the middle of their face. What of the vehicle is in front of them stays in front of them.
  // usual: the picture at its point is, where nobody is turned. y: how far down in it that is. Gives it with them, and where they are seen, is and foot are
  // about the point of them.
  vec4 seated(vec4 usual, float y, float lod, inout vec2 is, inout float foot) {
    vec3 ray = point - cameraPosition, n = cross(faceRight, faceUp);
    vec3 d = cameraPosition + ray * dot(faceSpot - cameraPosition, n) / dot(ray, n) - faceSpot;
    vec3 there = vec3(is, 1.), here = vec3(faceAt + vec2(dot(d, faceRight), dot(d, faceUp)), 1.);
    vec2 p = vec2(dot(whoAt[0], here), dot(whoAt[1], here)), was = vec2(dot(whoAt[0], there), dot(whoAt[1], there)), q = vec2(dot(rideAt[0], there), dot(rideAt[1], there));
    float above_ = clamp(.5 + (seat.x - y) / max(1e-6, fwidth(y)), 0., 1.);
    vec4 who = texture2D(whoMap, p, lod) * within(p) * above_;
    vec4 ride = texture2D(rideMap, q, lod) * within(q);
    // Turned, they are wider, and nobody may come out behind their own seat.
    if (seat.y <= 0.) who *= 1. - smoothstep(.3, .7, textureLod(behindMap, is, 0.).r);
    vec4 both = seat.y > 0. ? who + ride * (1. - who.a) : ride + who * (1. - ride.a);
    vec2 wide_ = here.xy * vec2(points.x / points.y, 1.);
    float foot_ = max(length(dFdx(wide_)), length(dFdy(wide_)));
    // Where they neither are now nor in the picture, it stays the picture itself, point by point. Their edge is a little wider in the picture than in their own
    // file, so a smaller copy of that is read, or a thin line would stay behind where they were.
    float turned_ = seat.z * step(.004, max(who.a, texture2D(whoMap, was, lod + 2.5).a * above_));
    if (who.a * (seat.y > 0. ? 1. : 1. - ride.a) > .5 * both.a) { is = here.xy; foot = foot_; }
    return mix(usual, both, turned_);
  }
  void main() {
    if (use == ${TOUCH} && shoe[0].w + shoe[1].w > 0.) {
      // Below each shoe by itself, wherever that is on the ground, and lost as soon as it is lifted.
      float light_ = 1.;
      for (int i = 0; i < 2; i++) if (shoe[i].w > 0.) {
        vec2 d = on - shoe[i].xy;
        d = vec2(dot(d, ahead), 2. * dot(d, vec2(-ahead.y, ahead.x))) / shoe[i].w;
        float r = dot(d, d), up = (shoe[i].z + above) / shoe[i].w;
        light_ *= (1. - dark * exp(-1.1 * r * r - 3. * up)) * (1. - .5 * dark * exp(-.3 * r / (1. + up) - 1.2 * up));
      }
      float a = min(.94, 1. - light_) * seen * freeAt(point);
      if (a < .002) discard;
      gl_FragColor = vec4(0., 0., 0., a);
      return;
    }
    if (use == ${TOUCH}) {
      // Light can't get between the ground and what stands on it: dark right below, and lost within a few centimetres.
      float out_ = abs(on.y), up_ = above + level.x + level.y * on.x;
      vec2 uv = pivot + vec2(on.x * flip / size.x, -(out_ * .8 + tall * .012 + up_) / size.y);
      float c = covered(uv, out_ * .9 + tall * .02);
      float a = dark * c * exp(-out_ / (tall * .05 + .015)) * seen * exp(-above / (.08 * tall + .02));
      float wide_ = covered(pivot + vec2(on.x * flip / size.x, -(out_ * .5 + tall * .06 + up_) / size.y), tall * .09) * exp(-out_ / (tall * .16 + .02)) * dark * .55 * seen * exp(-above / (.25 * tall + .02));
      a = 1. - (1. - a) * (1. - wide_);
      // Right where a tire stands there is no light at all, and that is lost within a hand's breadth. It is about as wide as half of its height.
      for (int i = 0; i < ${WHEELS}; i++) if (tread[i].y > 0.) {
        float d = (on.x - tread[i].x) / tread[i].y, away_ = max(on.y, -on.y - tread[i].y) / tread[i].y;
        away_ = max(0., away_);
        float tight = min(1., 2.1 * dark) * seen * exp(-above / (.2 * tread[i].y));
        a = 1. - (1. - a) * (1. - tight * exp(-6. * d * d - 6. * away_)) * (1. - .45 * tight * exp(-1.2 * d * d - 2. * away_));
      }
      if (below.z > 0.) {
        // Its body begins where the picture stands and goes on behind it. This is the part of the sky that it hides from this spot.
        float reach_ = on.y + below.y;
        float hides = .5 * (reach_ / length(vec2(reach_, below.x)) - on.y / length(vec2(on.y, below.x)));
        vec2 above_ = pivot + vec2(on.x * flip / size.x, -below.x * 1.5 / size.y);
        float body = smoothstep(.15, .85, textureLod(map, clamp(above_, 0., 1.), max(0., log2(.7 * below.x * points.y / size.y))).a);
        body *= smoothstep(-.6, .6, min(above_.x, 1. - above_.x) * size.x / below.x); // and lost softly before and behind it
        a = 1. - (1. - a) * (1. - below.z * hides * body * seen * exp(-above / below.x));
      }
      a = min(.94, a) * freeAt(point);
      if (a < .002) discard;
      gl_FragColor = vec4(0., 0., 0., a);
      return;
    }
    if (use == ${SHADE}) {
      if (high < 0.) discard;
      // The further from the ground, the softer its edge, because the sun is not a point.
      float r = (.006 + blur * .16 * high / tall) * tall + .002;
      float a = covered(at, r) * dark * seen * mix(1., .55, clamp(high / tall, 0., 1.)) * freeAt(point);
      if (a < .002) discard;
      gl_FragColor = vec4(0., 0., 0., a);
      return;
    }
    vec3 blades = vec3(0., 1., 1.); // the grass in front of it, see blades.js
    vec2 uv = at, form = at;
    vec2 here_ = at * vec2(points.x / points.y, 1.);
    float foot = max(length(dFdx(here_)), length(dFdy(here_)));
    float lod = soft + (use == ${MIRROR} ? 1. + 5. * high / tall : 0.);
    vec4 t = vec4(0.);
    if (apart > 0.) {
      // Which point of the body is here now, and in front of it the wheels, which stay where they stand. What of a wheel would be below the ground isn't seen.
      vec2 q = vec2((at.x - pivot.x) * size.x * flip, (pivot.y - at.y) * size.y - springs.x);
      q = vec2(springs.y * q.x + springs.z * q.y, springs.y * q.y - springs.z * q.x);
      uv = pivot + vec2(q.x * flip / size.x, -q.y / size.y);
      t = texture2D(bodyMap, uv, lod) * within(uv);
      vec2 is = uv;
      float foot_ = foot;
      if (seat.z > 0.) {
        // Whoever sits in it goes with the body. The picture of the vehicle alone still has its wheels in it, so it isn't taken there.
        vec4 with_ = seated(t, uv.y, lod, is, foot_);
        bool wheel_ = false;
        for (int i = 0; i < ${WHEELS}; i++) if (wheelEdge[i].x > 0. && length((uv - wheel[i].xy) * points / points.y) < 1.04 * wheelEdge[i].x) wheel_ = true;
        if (wheel_) { is = uv; foot_ = foot; } else t = with_;
      }
      for (int i = 0; i < ${WHEELS}; i++) if (wheelEdge[i].x > 0.) {
        vec2 d = (at - wheel[i].xy) * points / points.y;
        float c = cos(wheel[i].w), s = sin(wheel[i].w), half_ = wheelEdge[i].x * ${ROOM.toFixed(2)};
        vec2 p = .5 + .5 * (mat2(c, -s, s, c) * d) / half_;
        if (min(p.x, p.y) <= 0. || max(p.x, p.y) >= 1.) continue;
        vec4 w = textureLod(wheelMap, vec2((float(i) + p.x) / wheelSheet.x, p.y), max(0., log2(max(1e-6, foot * wheelSheet.y / (2. * half_)))) + lod);
        w *= 1. - smoothstep(-.7, .7, (at.y - wheelEdge[i].y) / max(1e-6, foot));
        t = w + t * (1. - w.a);
      }
      if (wheelSheet.z > 0.) { vec4 w = texture2D(coverMap, uv, lod) * within(uv); t = w + t * (1. - w.a); }
      form = uv = is;
      foot = foot_;
    }
    if (apart < 1.) {
      vec2 own = at;
      for (int i = 0; i < ${WHEELS}; i++) if (wheel[i].z > 0.) {
        vec2 d = (own - wheel[i].xy) * points / points.y;
        if (length(d) < wheel[i].z) { float c = cos(wheel[i].w), s = sin(wheel[i].w); own = wheel[i].xy + mat2(c, -s, s, c) * d * points.y / points; }
      }
      vec4 whole = lod > .01 ? texture2D(map, own, lod) : texture2D(map, own);
      if (finer > 0.) whole = mix(whole, texture2D(fineMap, own, lod), smoothstep(${LARGER[0].toFixed(2)}, ${LARGER[1].toFixed(2)}, finer * exp2(-lod) / max(1e-6, points.y * min(length(dFdx(here_)), length(dFdy(here_))))));
      if (roomy > 0.) whole *= within(at);
      vec2 is = own;
      float foot_ = foot;
      if (seat.z > 0.) whole = seated(whole, at.y, lod, is, foot_);
      if (apart > 0.) t = mix(whole, t, apart);
      else { t = whole; uv = is; foot = foot_; if (is != own) form = is; }
    }
    float a = t.a;
    if (a < .003) discard;
    vec3 c = t.rgb / a;
    if (lid.w > 0.) { a *= 1. - lid.w * smoothstep(1., -1., (length((uv - lid.xy) * size) - .87 * lid.z) / max(1e-6, foot * size.y)); if (a < .003) discard; }
    if (eyeSize.x > 0.) c = withEyes(c, uv, foot * exp2(lod));
    c = toLight(c);
    if (lid.z > 0.) { float d = length((uv - lid.xy) * size - vec2(0., .16 * lid.z)) / lid.z; c *= 1. - .62 * exp(-3.6 * max(0., d - .9)); }
    if (keep < .5) {
      // The outline says roughly how it is rounded, so its side to the sun gets a little more light. In the middle nothing changes.
      float r = .032 * tall;
      vec2 e = r / size;
      float lodE = max(0., log2(r * points.y / size.y) - .6);
      vec2 g = vec2(edgeAt(form - vec2(e.x, 0.), lodE) - edgeAt(form + vec2(e.x, 0.), lodE), edgeAt(form + vec2(0., e.y), lodE) - edgeAt(form - vec2(0., e.y), lodE));
      g.x *= flip;
      float l = min(.96, length(g));
      vec3 n = vec3(l > 0. ? g / max(1e-4, length(g)) * l : vec2(0.), sqrt(1. - l * l));
      float lit = clamp(1. + shape * (dot(n, sun) - sun.z), .35, 1.9);
      float h = clamp(high / tall, 0., 1.);
      c *= all * lit;
      c *= mix(vec3(1.), fromSky, clamp(max(0., n.y) * .55 + .18 * h, 0., .6));
      c *= mix(vec3(1.), fromGround, clamp(max(0., -n.y) * .55 + .45 * (1. - h) * (1. - h), 0., .7));
      c *= 1. - .3 * dark * exp(-max(0., high - above) / (.035 * tall + .01)) * exp(-above / .05); // the last centimetres above the ground
      // A bright background shines around the edges a little, as in every lens.
      vec2 back = placeUv();
      vec3 behind = placeAt(back, 5., 5.);
      float inner = 1. - smoothstep(.35, 1., edgeAt(form, max(0., log2(.012 * tall * points.y / size.y))));
      c = mix(c, behind, clamp(wrap * inner * smoothstep(.02, .5, bright(behind)), 0., .7));
      c = mix(c, air, haze);
      if (sink > 0.) {
        blades = bladesAt(bare, bareSize.xy, point, high - ground.x, sink, ground.y, dark * exp(-max(0., above - ground.x) / .05));
        c *= blades.z;
      }
      if (grain > 0.) c = toLight(toShown(c) + bell(gl_FragCoord.xy + seed * 7.13) * grain / 255. * (1. - .5 * bright(c)));
    }
    if (use == ${MIRROR}) a *= mirror * mix(1., .25, clamp(high / tall, 0., 1.));
    a *= seen * freeAt(point);
    gl_FragColor = vec4(c * a * (1. - blades.x), a * (1. - blades.x * blades.y)); // what is left of the place where they are gets only as dark as it is there
  }
`;
const SCREEN = 'varying vec2 uv_; void main() { uv_ = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

// ---------- Pictures ----------
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
async function loadPicture(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('a picture of this scene is missing');
  return createImageBitmap(await res.blob());
}
function textureOf(image, { wrap = THREE.ClampToEdgeWrapping, sharp = 8, premultiply = false } = {}) {
  const t = new THREE.Texture(image);
  Object.assign(t, { flipY: false, premultiplyAlpha: premultiply, colorSpace: THREE.NoColorSpace, wrapS: wrap, wrapT: wrap, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: sharp, needsUpdate: true });
  return t;
}
// The pieces of its eyes, with three smaller copies of them for when they are seen from far away.
function eyeTexture({ size, data, eyes }) {
  const mipmaps = [];
  for (let [w, h, list] = [size * 4, size * eyes.length, data]; ; ) {
    mipmaps.push({ data: Uint16Array.from(list, (v) => THREE.DataUtils.toHalfFloat(v)), width: w, height: h });
    if (mipmaps.length === 4) break;
    const [nw, nh] = [w / 2, h / 2];
    const next = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y += 1) for (let x = 0; x < nw; x += 1) for (let q = 0; q < 4; q += 1) { const k = (2 * y * w + 2 * x) * 4 + q; next[(y * nw + x) * 4 + q] = (list[k] + list[k + 4] + list[k + w * 4] + list[k + w * 4 + 4]) / 4; }
    [w, h, list] = [nw, nh, next];
  }
  const t = new THREE.DataTexture(mipmaps[0].data, size * 4, size * eyes.length, THREE.RGBAFormat, THREE.HalfFloatType);
  return Object.assign(t, { mipmaps, generateMipmaps: false, colorSpace: THREE.NoColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
}
// The numbers that further pictures of the place need in its shader, see nearer.js. As long as there are none it is one point of one picture.
function nearerNumbers() {
  const none = Object.assign(new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1), { needsUpdate: true });
  const each = (one) => ({ value: Array.from({ length: MOST_NEARER }, one) });
  return { nearer: { value: none, none }, many: { value: 0 }, joins: { value: V2(-1, -1) }, judgeA: { value: V3() }, judgeS: { value: V3() }, judgeD: { value: V3() }, judgeStep: { value: V2() }, judgeMuch: { value: 0 }, judgeLate: { value: 1 }, judgeSees: { value: new THREE.Matrix4() }, nearTurn: each(() => new THREE.Matrix3()), nearSpot: each(() => V3()), nearLens: each(() => V2(1, 1)), nearMirror: each(() => V3()) };
}
const REACH = 0.15; // metres: what is wider than this in a square of the ground is a part of its colour, not of its blades and stones
// The colour of a list with three numbers for each point, from one of them on.
const meanOf = (data, from) => { const sum = [0, 0, 0]; for (let i = from * 3; i < data.length; i += 1) sum[i % 3] += data[i]; return sum; };
// How strong the wind is. In front of a film the grass already moves by itself.
const windOf = ({ background }) => (background.kind === 'picture' ? background.wind ?? 0 : 0);
// Whether anybody wants to know where in the picture of the place there is grass: the wind, and whoever stands in it.
const asksForGrass = ({ background, things }) => background.kind === 'picture' && (background.wind > 0 || things.some((x) => x.sink > 0));
// A copy of a picture that is large enough to tell grass from earth.
function littleOf(picture) {
  const w = Math.min(LEAVES, picture.width);
  const h = Math.max(2, Math.round((w * picture.height) / picture.width));
  return pointsIn(picture, w, h);
}
// How much the wind moves each point of a picture, see wind.js. line: where its horizon lies, in parts of its height.
function leavesIn(picture, line, kinds) {
  const little = littleOf(picture);
  return { data: leavesOf(little, line * little.height, kinds), width: little.width, height: little.height };
}
// All of these pictures in one, each as large as the first. What the wind moves in them is in the fourth byte, which they don't need themselves. squares: the
// ground from above that is cut out of those that look down, see above.js.
function stackOf(pictures, list, eye, kinds) {
  const { width, height } = pictures[0];
  const data = new Uint8Array(width * height * 4 * pictures.length);
  const squares = [];
  pictures.forEach((picture, i) => {
    const pen = canvasOf(width, height).getContext('2d', { willReadFrequently: true });
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, 0, 0, width, height);
    const bytes = pen.getImageData(0, 0, width, height).data;
    const leaves = leavesIn(picture, horizonOf(list[i]), kinds);
    for (let y = 0, k = 3; y < height; y += 1) { const row = Math.floor((y * leaves.height) / height) * leaves.width; for (let x = 0; x < width; x += 1, k += 4) bytes[k] = leaves.data[row + Math.floor((x * leaves.width) / width)]; }
    data.set(bytes, i * width * height * 4);
    if ((list[i].pitch ?? 0) <= STEEP) {
      const whole = canvasOf(picture.width, picture.height).getContext('2d', { willReadFrequently: true });
      whole.drawImage(picture, 0, 0);
      const seen = whole.getImageData(0, 0, picture.width, picture.height);
      for (const grass of [true, false]) squares.push(squareOf(seen, { ...list[i], width: picture.width, height: picture.height }, eye, leaves, grass, REACH));
    }
    picture.close?.();
  });
  return { squares, stack: Object.assign(new THREE.DataArrayTexture(data, width, height, pictures.length), { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true }) };
}
// A part of a picture on a canvas of its own, not larger than the graphics chip can take.
function cutOut(image, [x, y, w, h], most) {
  const s = Math.min(1, most / Math.max(w, h));
  const canvas = canvasOf(w * s, h * s);
  const pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// What stands in front is also painted on the background behind it. As soon as the viewer moves, it would be seen twice, so there the background goes
// on as it is around it. holes: [{ image, at: [x, y, w, h] in points of the picture }]. It gets smaller and smaller copies of the picture without
// the holes, and every hole is filled from the largest one that has something there.
function fillBehind(picture, holes) {
  const { width: w, height: h } = picture;
  const levels = [canvasOf(w, h)];
  const pen = levels[0].getContext('2d');
  pen.drawImage(picture, 0, 0);
  pen.globalCompositeOperation = 'destination-out';
  const r = Math.max(2, Math.max(w, h) / 500);
  for (const { image, at: [x, y, bw, bh] } of holes) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) pen.drawImage(image, x + dx * r, y + dy * r, bw, bh);
  while (Math.max(levels.at(-1).width, levels.at(-1).height) > 2) {
    const last = levels.at(-1);
    const next = canvasOf(last.width / 2, last.height / 2);
    next.getContext('2d').drawImage(last, 0, 0, next.width, next.height);
    levels.push(next);
  }
  for (let i = levels.length - 2; i >= 0; i -= 1) {
    const under = levels[i].getContext('2d');
    under.globalCompositeOperation = 'destination-over';
    under.imageSmoothingQuality = 'high';
    under.drawImage(levels[i + 1], 0, 0, levels[i].width, levels[i].height);
  }
  return levels[0];
}

// ---------- The scene ----------
// see: whether the page of the person shows it. Then it is drawn once a moment and not many times.
export async function createComposition(canvas, { width, height, clear = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: clear, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false;
  const most = Math.min(8192, renderer.capabilities.maxTextureSize);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, width / height, 0.05, 600);
  let aspect = width / height; // of the scene. Only a picture of the place from another spot can have another shape, see nearer.js
  const base = new THREE.Matrix4();
  const target = (samples = 0) => new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, colorSpace: THREE.NoColorSpace, samples });
  let [one, sum] = [target(), target()];
  let layers = []; // the scene with the own files, without them, and where they are, see draw()
  let glass = null; // what wet ground mirrors
  let figures = null; // the 3D figures, once there are any
  let jointed = null; // and the flat pictures with joints
  const nothing = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  nothing.needsUpdate = true;
  // leaf and wind: see wind.js.
  const shared = { base: { value: base }, place: { value: null }, crop: { value: V4(0, 0, 1, 1) }, screen: { value: V2() }, fine: { value: 0 }, leaf: { value: nothing }, wind: { value: V2() } };

  // The place itself, wherever one looks: see surroundings.js.
  const own = { tone: { value: nothing }, soil: { value: nothing }, way: { value: nothing }, lines: { value: nothing }, calm: { value: nothing }, pieceA: { value: nothing }, pieceB: { value: nothing }, above: { value: 0 }, kinds: { value: V2() }, points: { value: height }, lens: { value: V4() }, edge: { value: V4() }, piece: { value: V4(0, 0, 0, 1) }, soft: { value: 0 }, patches: { value: 0 }, reach: { value: 1e4 }, even: { value: 0 }, told: { value: 0 }, grains: { value: V2() }, from: { value: V3() }, ahead: { value: V3() }, across: { value: V3() }, upward: { value: V3() }, rayX: { value: V3() }, rayY: { value: V3() }, leaf: shared.leaf, wind: shared.wind, ...nearerNumbers() };
  const around = { mesh: null, key: null, laid: [] };
  const behind = { value: nothing }; // the way around for the viewer's own car, see park below
  const [later, ONE] = [new THREE.Matrix4(), V3(1, 1, 1)];
  let nearer = { key: '[]', stack: null, squares: [] }; // the same place from other spots, see nearer.js and above.js
  // For what drives: what stands in front of it, see fronts.js, and the place alone as it is seen right now.
  const passing = {
    fronts: { value: null }, frontMany: { value: 0 }, frontTurn: { value: Array.from({ length: MOST_FRONTS }, () => new THREE.Matrix3()) }, frontSpot: { value: Array.from({ length: MOST_FRONTS }, () => V3()) },
    frontLens: { value: Array.from({ length: MOST_FRONTS }, () => V2(1, 1)) }, frontFar: { value: Array(MOST_FRONTS).fill(0) }, bare: { value: null }, bareSize: { value: V3(1, 1, 0) },
  };
  passing.none = Object.assign(new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1), { needsUpdate: true });
  passing.fronts.value = passing.none;
  Object.assign(shared, { bare: passing.bare, now: new THREE.Matrix4(), points: { value: height } }); // now: from the world onto the screen, as it is seen right now
  let masks = { key: '[]', stack: null };
  let bare = null; // the picture for the last of them, once something drives or stands in the grass
  let inGrass = false; // whether something does that right now
  const dust = new Map(); // of everybody who drives
  const stands = standsIn(scene, { load: loadPicture, texture: textureOf, colour: COLOUR, wind: own.wind }); // what stands at the place, see stands.js
  const flat = new THREE.PlaneGeometry(1, 1);
  flat.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
  flat.setIndex([0, 2, 1, 1, 2, 3]);
  const screen = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null);
  screen.frustumCulled = false;
  const eye = new THREE.Camera();
  around.mesh = new THREE.Mesh(screen.geometry, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: AROUND_VERTEX, fragmentShader: `precision highp float; ${COLOUR}${AROUND_FRAGMENT}`, uniforms: { place: shared.place, crop: shared.crop, screen: shared.screen, fine: shared.fine, ...own } }));
  around.mesh.frustumCulled = false;
  scene.add(around.mesh);
  const pass = (fragmentShader, uniforms, more = {}) => new THREE.ShaderMaterial({ vertexShader: SCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more });
  const adding = pass('varying vec2 uv_; uniform sampler2D from; uniform float share; void main() { gl_FragColor = texture2D(from, uv_) * share; }', { from: { value: null }, share: { value: 1 } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  const showing = pass(`varying vec2 uv_; uniform sampler2D from; uniform float shown, used; ${COLOUR} void main() { vec4 c = texture2D(from, uv_); float a = clamp(c.a, 0., 1.); if (a <= 0.) { gl_FragColor = vec4(0.); return; } vec3 l = c.rgb / a; l *= (1. + used) / (1. + used * clamp(max(l.r, max(l.g, l.b)), 0., 1.)); gl_FragColor = vec4(toShown(l) * a * shown, a); }`, { from: { value: null }, shown: { value: 1 }, used: { value: 0 } });
  // The own files alone, out of the whole scene, the same without them, and how much of every point they cover. What is laid over the scene without them gives
  // the whole scene again. So a shadow is as much black as it darkens what is below it, and what shines through it is at most four times
  // as bright as what is seen there in the end, because a picture has only 255 steps for how much of it there is.
  const cutting = pass(`varying vec2 uv_; uniform sampler2D whole, without, there; uniform float used; ${COLOUR}
    vec3 seen(sampler2D from) { vec4 c = texture2D(from, uv_); vec3 l = max(c.rgb, 0.) / max(c.a, 1e-4); return min(l * (1. + used) / (1. + used * clamp(max(l.r, max(l.g, l.b)), 0., 1.)), 1.); }
    void main() {
      vec3 t = seen(whole), y = seen(without), d = abs(toShown(t) - toShown(y));
      float a = clamp(texture2D(there, uv_).a, 0., 1.);
      if (max(d.r, max(d.g, d.b)) > .004) { vec3 k = max((y - t) / max(y, 1e-5), (t - y) / max(min(4. * t, 1.) - y, 1e-5)); a = max(a, clamp(max(k.r, max(k.g, k.b)), 0., 1.)); }
      if (a < .002) { gl_FragColor = vec4(0.); return; }
      gl_FragColor = vec4(toShown(clamp((t - (1. - a) * y) / a, 0., 1.)) * a, a);
    }`, { whole: { value: null }, without: { value: null }, there: { value: null }, used: { value: 0 } });
  const again = pass('varying vec2 uv_; uniform sampler2D from; void main() { gl_FragColor = vec4(textureLod(from, uv_, 0.).rgb, 1.); }', { from: { value: null } });
  // What wet ground mirrors lies on the ground, so whoever stands in front of it hides it.
  const puddle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { from: { value: null }, size: { value: V2(width, height) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'precision highp float; uniform sampler2D from; uniform vec2 size; void main() { vec4 c = texture2D(from, gl_FragCoord.xy / size); if (c.a < .002) discard; gl_FragColor = c; }',
  }));
  puddle.rotation.x = -Math.PI / 2;
  puddle.scale.set(FAR * 6, FAR + 2, 1);
  puddle.position.set(0, 0, -(FAR - 2) / 2);
  Object.assign(puddle, { frustumCulled: false, visible: false, renderOrder: 90 });
  scene.add(puddle);
  const fill = (material, to) => { screen.material = material; renderer.setRenderTarget(to); renderer.render(screen, eye); };

  let plan = null;
  let back = { key: null, picture: null, frames: null, texture: null, at: -1, facts: null };
  const loaded = new Map(); // asset id -> { texture, points, box, frames, at, alpha }
  const cards = new Map(); // thing id -> its four uses
  const pieces = new Map(); // id of a part of the background that stands in front -> { mesh, texture, image, at, url }
  let clean = { key: null, texture: null }; // the background without them

  // ---------- Loading ----------
  async function layBackground(b, view) {
    const key = JSON.stringify([b.kind, b.url, b.frames, b.colour]);
    if (key !== back.key) {
      const next = { key, picture: null, frames: null, texture: null, at: -1, facts: null, size: [b.width || 1080, b.height || 1920] };
      if (b.kind === 'picture') {
        const picture = await loadPicture(b.url);
        next.size = [picture.width, picture.height];
        next.picture = cutOut(picture, [0, 0, picture.width, picture.height], most);
        picture.close?.();
        next.texture = textureOf(next.picture, { wrap: THREE.MirroredRepeatWrapping });
      } else if (b.kind === 'film') {
        next.frames = await Frames.open(b);
        next.size = [next.frames.width, next.frames.height];
        const first = await next.frames.get(0);
        next.picture = cutOut(first, [0, 0, first.width, first.height], most); // a copy: those that were shown a while ago are thrown away
        next.texture = textureOf(first, { wrap: THREE.MirroredRepeatWrapping });
        next.at = 0;
      } else {
        next.picture = canvasOf(8, 8);
        next.picture.getContext('2d').fillStyle = b.colour || '#7d8790';
        next.picture.getContext('2d').fillRect(0, 0, 8, 8);
        next.texture = textureOf(next.picture);
      }
      back.texture?.dispose();
      back.frames?.close();
      back = next;
    }
    crop(b);
    const facts = JSON.stringify([back.key, shared.crop.value.toArray()]);
    if (back.facts?.key !== facts) back.facts = { key: facts, ...readBackground() };
    back.view = view;
  }
  function crop(b) {
    shared.crop.value.set(...cropOf(b, back.size, aspect));
    shared.fine.value = Math.max(0, Math.log2((shared.crop.value.z * back.picture.width) / width));
  }
  // The other pictures of the place. All of them are one texture, so that they need the room of only one on the graphics chip.
  async function layNearer(list, { eye, horizon }) {
    const key = JSON.stringify([...list.map((n) => [n.url, n.pitch]), ...(list.length ? [eye, horizon, back.key] : [])]);
    if (key !== nearer.key) {
      const first = list.length ? littleOf(back.picture) : null;
      const kinds = first && kindsIn(first, (shared.crop.value.y + horizon * shared.crop.value.w) * first.height);
      const { stack, squares } = first ? stackOf(await Promise.all(list.map((n) => loadPicture(n.url))), list, eye, kinds) : { stack: null, squares: [] };
      nearer.stack?.dispose();
      nearer = { key, stack, squares };
      own.nearer.value = stack ?? own.nearer.none;
    }
  }
  // What stands in front in them, as light and dark. They are soft enough at half their size.
  async function layFronts(list) {
    const key = JSON.stringify(list.map((n) => n.front.url));
    if (key === masks.key) return;
    masks.stack?.dispose();
    masks = { key, stack: null };
    if (list.length) {
      const [w, h] = [Math.min(1024, Math.round(list[0].width / 2)), Math.min(2048, Math.round(list[0].height / 2))];
      const data = new Uint8Array(w * h * list.length);
      for (const [i, n] of list.entries()) {
        const picture = await loadPicture(n.front.url);
        const seen = pointsIn(picture, w, h).data;
        picture.close?.();
        for (let k = 0; k < w * h; k += 1) data[i * w * h + k] = seen[k * 4];
      }
      masks.stack = Object.assign(new THREE.DataArrayTexture(data, w, h, list.length), { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
    }
    passing.fronts.value = masks.stack ?? passing.none;
  }
  // Where their eyes were.
  function placeNearer({ background, view }) {
    const list = background.nearer ?? [];
    placeFronts(passing, masks.stack ? frontsOf(list) : [], view.eye);
    list.forEach((n, i) => {
      own.nearTurn.value[i].set(...turnOf(n));
      own.nearSpot.value[i].set(n.x ?? 0, view.eye + (n.y ?? 0), -(n.z ?? 0));
      own.nearLens.value[i].set(...lensOf(n));
      own.nearMirror.value[i].set(...mirrorOf(n));
    });
    own.many.value = nearer.stack ? list.length : 0;
    own.joins.value.set(...joinsOf(list));
  }
  // How the place goes on beyond the picture, and its ground from close by. It is worked out when the viewer moves for the first time, and again when
  // somebody has changed the background or where its horizon is.
  function lookAround() {
    const { view } = plan;
    const key = JSON.stringify([clean.key ?? back.key, shared.crop.value.toArray(), view.eye, view.fov, view.horizon, aspect, asksForGrass(plan), nearer.key, plan.background.edges?.left]);
    if (key === around.key) return;
    around.key = key;
    for (const t of around.laid) t.dispose();
    const at = coveredBy(view, shared.crop.value.toArray(), aspect);
    const picture = clean.texture?.image ?? back.picture;
    const [w, h] = [picture.width, picture.height];
    const rows = (y, many) => { const strip = canvasOf(w, many); const pen = strip.getContext('2d', { willReadFrequently: true }); pen.drawImage(picture, 0, y, w, many, 0, 0, w, many); return pen.getImageData(0, 0, w, many).data; };
    const s = Math.min(clamp(Math.round(80 / shared.crop.value.z), 48, 200) / w, 260 / h, 1);
    const small = smaller(rows, w, h, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
    // Its lower part, where the ground is seen from close by, as large as it is.
    const top = clamp(Math.floor((at.crop[1] + (at.horizon + (at.bottom - at.horizon) / 2.5) * at.crop[3]) * h), 0, h - 2);
    const k = Math.min(1, 2400 / w);
    const lower = () => (k === 1 ? { data: rows(top, h - top), width: w, height: h - top } : smaller((y, many) => rows(top + y, many), w, h - top, Math.round(w * k), Math.max(2, Math.round((h - top) * k))));
    const near = plan.background.kind === 'colour' ? null : { ...lower(), x: 0, y: top * k, whole: [w * k, h * k] };
    const both = [true, false].every((grass) => nearer.squares.some((s) => s?.grass === grass));
    const { tones, ground, share, colours, pieces: cut, patches, way, plain, lines, calm } = surroundings(small, near, at, both, plan.background.edges?.left);
    // Grass and earth from above, where somebody has painted them, instead of what lies at the lower edge of the picture.
    const pieces = cut.map((p, k) => squareFor(colours?.[k] ?? meanOf(ground.data, ground.line * ground.width), nearer.squares) ?? p);
    own.above.value = pieces.some((p) => p && nearer.squares.includes(p)) ? 1 : 0;
    own.kinds.value.set(...kindsAre(colours));
    const half = (rgb, wide, high, alpha = null, more = {}) => {
      const data = new Uint16Array(wide * high * 4);
      for (let i = 0; i < wide * high; i += 1) { for (let k = 0; k < 3; k += 1) data[i * 4 + k] = THREE.DataUtils.toHalfFloat(rgb[i * 3 + k]); data[i * 4 + 3] = THREE.DataUtils.toHalfFloat(alpha?.[i] ?? 0); }
      return Object.assign(new THREE.DataTexture(data, wide, high, THREE.RGBAFormat, THREE.HalfFloatType), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...more, needsUpdate: true });
    };
    own.tone.value = half(tones.data, small.width, small.height);
    own.soil.value = half(ground.data, small.width, small.height, share);
    own.patches.value = patches;
    own.reach.value = at.reach;
    own.grains.value.set(...[0, 1].map((i) => pieces[i]?.grains ?? 0));
    [own.way.value, behind.value] = [way, plain].map((list) => list && Object.assign(new THREE.DataTexture(list, TURNS, 4, THREE.RGBAFormat, THREE.FloatType), { needsUpdate: true }));
    behind.value ??= own.way.value;
    own.lines.value = half(lines.flat(), lines.length, 1);
    own.calm.value = half(calm.data, calm.width, calm.height);
    const [a, b] = pieces.map((p) => p && half(p.data, p.points, p.points, null, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }));
    own.pieceA.value = a ?? nothing;
    own.pieceB.value = b ?? nothing;
    around.laid = [own.tone.value, own.soil.value, own.way.value, plain && behind.value, own.lines.value, own.calm.value, a, b].filter(Boolean);
    own.lens.value.set(at.wide, at.tall, at.horizon, at.eye);
    // What the wind moves in it, and what can be in front of somebody's feet.
    const leaves = asksForGrass(plan) ? leavesIn(picture, at.crop[1] + at.horizon * at.crop[3]) : null;
    own.leaf.value = leaves ? Object.assign(new THREE.DataTexture(leaves.data, leaves.width, leaves.height, THREE.RedFormat, THREE.UnsignedByteType), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, unpackAlignment: 1, needsUpdate: true }) : nothing;
    if (leaves) around.laid.push(own.leaf.value);
    own.edge.value.set(at.left, at.right, at.top, at.bottom);
    own.piece.value.set(1 / (pieces[0]?.metres ?? 1), 1 / (pieces[1]?.metres ?? 1), pieces.length, at.begin);
    around.found = { at, pieces: pieces.map((p) => p?.spot ?? null), kinds: share ? 2 : 1, patches };
  }
  // A small copy of what is seen of it, for the light and the grain.
  function smallOf(picture) {
    const [x, y, w, h] = shared.crop.value.toArray();
    const { width: pw, height: ph } = picture;
    return pointsIn(picture, 48, (48 * height) / width, [x * pw, y * ph, w * pw, h * ph]);
  }
  function readBackground() {
    const [x, y, w, h] = shared.crop.value.toArray();
    const { width: pw, height: ph } = back.picture;
    const n = Math.min(512, Math.floor(w * pw), Math.floor(h * ph));
    const part = canvasOf(n, n);
    const pen2 = part.getContext('2d', { willReadFrequently: true });
    pen2.drawImage(back.picture, x * pw + (w * pw - n) / 2, y * ph + (h * ph - n) * 0.35, n, n, 0, 0, n, n);
    const seen = smallOf(back.picture);
    return { light: readPlace(seen), horizon: guessHorizon(seen), grain: n >= 32 ? grainOf(pen2.getImageData(0, 0, n, n)) : 0 };
  }
  // The light in a film changes while its camera goes on. So it is looked at every half second of the film, and goes over softly in between.
  const LOOK = 0.5;
  const looksAt = (i) => {
    const { starts, seconds } = back.frames;
    const n = starts[clamp(i, 0, starts.length - 1)] / LOOK;
    const key = shared.crop.value.toArray().join();
    return { k: n % 1, two: [Math.floor(n), Math.floor(n) + 1].map((m) => ({ key: `${m} ${key}`, i: back.frames.at(Math.min(m * LOOK, seconds), 'once') })) };
  };
  async function lookInto(i) {
    back.small ??= new Map();
    const { small, frames } = back;
    await Promise.all(looksAt(i).two.filter((x) => !small.has(x.key)).map(async (x) => { const picture = await frames.get(x.i); if (!small.has(x.key)) small.set(x.key, smallOf(picture)); }));
  }
  function lightNow(i) {
    if (!back.frames || !back.small) return { light: back.facts.light, key: back.facts.key };
    const { k, two } = looksAt(i);
    const [a, b] = two.map((x) => back.small.get(x.key));
    if (!a && !b) return back.now ?? { light: back.facts.light, key: back.facts.key }; // still on its way
    const key = `${two[0].key} ${a && b ? k.toFixed(3) : ''}`;
    if (back.now?.at === key) return back.now;
    const one = a ?? b;
    const seen = a && b && k ? { width: a.width, height: a.height, data: a.data.map((v, n) => v + (b.data[n] - v) * k) } : one;
    return (back.now = { at: key, key: `${two[0].key} ${Math.round(k * 8)}`, light: readPlace(seen) });
  }
  async function loadAsset(asset) {
    const key = JSON.stringify([asset.kind, asset.urls, asset.box]);
    const had = loaded.get(asset.id);
    if (had?.key === key) { layEyes(had, asset); await layAboard(had, asset); await layJoints(had, asset); return; }
    let next;
    if (asset.kind === 'model') next = { key, model: true }; // every one in the scene has a figure of its own, see figures.js
    else if (asset.made) {
      const frames = await Frames.open(asset.urls);
      const first = await frames.get(0);
      next = { key, frames, at: 0, texture: textureOf(first, { sharp: 4 }), points: [frames.width, frames.height], cut: asset.made.box, alpha: alphaOf(first) };
    } else {
      const picture = await loadPicture(asset.urls.original);
      const [W, H] = [picture.width, picture.height];
      const x = Math.max(0, Math.floor(asset.box[0] * W) - 2);
      const y = Math.max(0, Math.floor(asset.box[1] * H) - 2);
      const cut = [x, y, Math.min(W, Math.ceil((asset.box[0] + asset.box[2]) * W) + 2) - x, Math.min(H, Math.ceil((asset.box[1] + asset.box[3]) * H) + 2) - y];
      const image = cutOut(picture, cut, most);
      picture.close?.();
      next = { key, image, texture: textureOf(image, { premultiply: true, sharp: 4 }), points: [image.width, image.height], cut, whole: [W, H], alpha: alphaOf(image) };
      layEyes(next, asset);
      await layAboard(next, asset);
      await layJoints(next, asset);
    }
    drop(had);
    loaded.set(asset.id, next);
  }
  // The eyes that somebody has marked in it, cut into their pieces.
  function layEyes(had, asset) {
    if (!had.image) return;
    // Of its sharp copy, when there is one that is larger than the picture.
    const image = had.finer?.image?.width > had.image.width ? had.finer.image : had.image;
    const key = JSON.stringify([asset.eyes ?? [], image.width]);
    if (had.eyes?.key === key) return;
    had.eyes?.texture?.dispose();
    had.eyes = { key, list: asset.eyes?.length ? eyesWithin(asset.eyes, had.cut, had.whole) : [] };
    if (!had.eyes.list.length) return;
    const pieces = piecesOf(image.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, image.width, image.height), had.eyes.list);
    Object.assign(had.eyes, { size: pieces.size, pieces: pieces.eyes, texture: eyeTexture(pieces) });
  }
  // Somebody who sits in a vehicle and that vehicle, each by themselves, for a viewer who stands beside them, see towards.js. Only as long as the two of them
  // together still are the picture: one of them may have been cut out anew since then.
  async function layAboard(had, asset) {
    const at = had.image && asset.urls.who && asset.urls.in ? layersIn(asset) : null;
    const key = at ? JSON.stringify([asset.urls.who, asset.urls.in, asset.joined]) : null;
    if ((had.aboard?.key ?? null) !== key) {
      forgetAboard(had);
      if (!key) return;
      had.aboard = { key };
      const [who, ride] = await Promise.all([asset.urls.who, asset.urls.in].map(async (url) => {
        const picture = await loadPicture(url).catch(() => null);
        const image = picture && cutOut(picture, [0, 0, picture.width, picture.height], most);
        picture?.close?.();
        return image;
      }));
      if (who && ride && areBoth(had, asset.joined, who, ride)) Object.assign(had.aboard, { files: [who, ride], maps: [who, ride].map((image) => textureOf(image, { premultiply: true, sharp: 4 })), alone: eachAlone(had, asset.joined, who, ride) });
    }
    if (!had.aboard?.maps) return;
    // From the whole picture to the part of it that is drawn.
    const { cut: [x, y, w, h], whole: [W, H] } = had;
    const row = ([a, b, c]) => [(a * w) / W, (b * h) / H, (a * x) / W + (b * y) / H + c];
    const spot = ([p, q]) => [(p * W - x) / w, (q * H - y) / h];
    had.aboard.at = { ...at, who: at.who.map(row), in: at.in.map(row), cut: spot([0, at.cut])[1], face: spot(at.face), neck: spot([0, at.neck])[1], box: [...spot(at.box.slice(0, 2)), ...spot(at.box.slice(2))] };
    layBehind(had.aboard);
  }
  // What of them is left out behind a part of the vehicle. Where their face is can change when somebody marks their eyes.
  function layBehind(aboard) {
    const { alone, at: { face, neck, cut } } = aboard;
    const key = JSON.stringify([face, neck, cut]);
    if (aboard.behind?.userData.key === key) return;
    aboard.behind?.dispose();
    aboard.behind = Object.assign(new THREE.DataTexture(leftOut(alone, { face, neck, cut }), alone.width, alone.height, THREE.RedFormat), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, userData: { key }, needsUpdate: true });
  }
  // How much of each of the two there is at every point of the part that is drawn, in a small copy of it.
  function eachAlone({ cut: [x, y, w, h], whole: [W, H] }, joined, who, ride) {
    const { frame: [left, top, right, bottom] } = pointsAboard(joined, ride, who);
    const [wide, high] = [((right - left) * w) / W, ((bottom - top) * h) / H];
    const k = 768 / Math.max(wide, high);
    const pen = canvasOf(wide * k, high * k).getContext('2d', { willReadFrequently: true });
    const { width, height } = pen.canvas;
    const much = (two) => {
      drawAboard(pen, { vehicle: canvasOf(1, 1), rider: canvasOf(1, 1), ...two }, joined, { k, frame: [left + ((right - left) * x) / W, top + ((bottom - top) * y) / H] });
      const { data } = pen.getImageData(0, 0, width, height);
      return Uint8Array.from({ length: width * height }, (_, i) => data[i * 4 + 3]);
    };
    return { width, height, who: much({ rider: who }), ride: much({ vehicle: ride }) };
  }
  function areBoth({ image, cut: [x, y, w, h], whole: [W, H] }, joined, who, ride) {
    const points = pointsAboard(joined, ride, who, 1280);
    const [a, b] = [0, 1].map(() => canvasOf(points.width, points.height).getContext('2d'));
    drawAboard(a, { vehicle: ride, rider: who }, joined, points);
    b.imageSmoothingQuality = 'high';
    b.drawImage(image, (x / W) * points.width, (y / H) * points.height, (w / W) * points.width, (h / H) * points.height);
    const [p, q] = [a, b].map(({ canvas: { width: w, height: h }, canvas }) => { const s = Math.min(1, 160 / Math.max(w, h)); return pointsIn(canvas, w * s, h * s); });
    // The same two files give 0, also when another browser has put them together. What somebody changes in one of them is at least one of a few hundred points.
    return unlike(p.data, q.data, p.width, p.height) < 0.002;
  }
  function forgetAboard(had) { for (const map of [...(had?.aboard?.maps ?? []), had?.aboard?.behind]) map?.dispose(); if (had) had.aboard = null; }
  // What is drawn, and gets so close in this scene that its file is shown enlarged, has a copy with sharp edges for that, see crisp.js. From further away
  // everything is read from the file itself, point by point as before.
  function layFiner() {
    for (const id of new Set(plan.things.map((x) => x.asset))) {
      const [asset, had] = [plan.assets[id], loaded.get(id)];
      if (!had?.image || had.parts) continue;
      // Somebody was put into the picture of a vehicle, and it got as many points as their own file asked for. So the two files are made sharp, and not the picture.
      const [who, ride] = had.aboard?.files ?? [];
      const all = ride && pointsAboard(asset.joined, ride, who);
      const high = ride && had.whole[1] / (all.frame[3] - all.frame[1]); // points of the picture for one height of the vehicle's file
      const grain = ride ? high / ride.height : 1;
      const times = Math.max(...plan.things.filter((x) => x.asset === id).map(closest));
      const k = largerBy(times * grain);
      const key = had.aboard?.key ?? '';
      if (had.finer?.key === key && had.finer.k >= k) continue;
      had.finer?.texture?.dispose();
      had.finer = { key, k };
      if (!k) continue;
      if (!ride) had.finer.image = largerOf(had.image, k);
      else {
        const large = [largerOf(who, largerBy((times * high * asset.joined.size) / who.height)), largerOf(ride, k)];
        if (large.some(Boolean)) had.finer.image = togetherOf(had, asset.joined, large[1] ?? ride, large[0] ?? who, all.frame, k / grain);
        had.aboard.maps = had.aboard.maps.map((map, i) => { if (!large[i]) return map; map.dispose(); return bothIn(had.aboard.files[i], large[i]); });
      }
      if (!had.finer.image) continue;
      Object.assign(had.finer, { grain, texture: textureOf(had.finer.image, { premultiply: true, sharp: 4 }) });
      layEyes(had, asset);
    }
  }
  // How many points of the screen one point of the picture of a thing covers at most in this scene.
  function closest(thing) {
    let most_ = 0;
    for (let t = 0; t < plan.seconds + 0.2; t += 0.2) {
      const now = Math.min(t, plan.seconds);
      const [where, e] = [whereOf(plan, thing, now), eyesOf(plan, now)];
      const { size: [w, h], metre } = sizeOf(thing, where);
      const near = Math.hypot(Math.max(0, Math.abs(where.side - e.x) - w / 2), Math.max(0, plan.view.eye + e.y - (where.above ?? 0) - h), where.far - e.z);
      most_ = Math.max(most_, (metre * focal(plan.view) * height) / Math.max(0.2, near));
    }
    return most_;
  }
  const largerBy = (times) => (times <= LARGER[0] ? 0 : times <= 2 ? 2 : 4);
  // The sharp copy with up to k times as many points to each side, or null: for a photograph, and for what has so many points that it doesn't need one.
  function largerOf(image, k) {
    const by = [4, 2].find((n) => n <= k && n * Math.max(image.width, image.height) <= Math.min(4096, most));
    if (!by) return null;
    const seen = image.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, image.width, image.height);
    const sure = drawnIn(seen);
    if (!sure) return null;
    const { data, width: w, height: h } = enlarged(seen, by, sure);
    const canvas = canvasOf(w, h);
    canvas.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
    return canvas;
  }
  // Both files as the part of the whole picture that is drawn, with up to so many times as many points as it has.
  function togetherOf({ image, cut: [x, y, w, h], whole: [W, H] }, joined, vehicle, rider, [left, top, right, bottom], times) {
    const by = Math.max(1, Math.min(times, Math.min(4096, most) / Math.max(image.width, image.height)));
    const pen = canvasOf(image.width * by, image.height * by).getContext('2d', { willReadFrequently: true });
    drawAboard(pen, { vehicle, rider }, joined, { k: (pen.canvas.width * W) / (w * (right - left)), frame: [left + ((right - left) * x) / W, top + ((bottom - top) * y) / H] });
    return pen.canvas;
  }
  // A file and its sharp copy in one: as long as it isn't seen enlarged, the graphics chip reads the file itself, as before.
  function bothIn(image, large) {
    const texture = textureOf(large, { premultiply: true, sharp: 4 });
    renderer.initTexture(texture);
    const [gl, state, level] = [renderer.getContext(), renderer.state, Math.log2(large.width / image.width)];
    state.activeTexture(gl.TEXTURE0);
    state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(texture).__webglTexture);
    state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, level, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, level);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
    state.unbindTexture();
    return texture;
  }
  // Its wheels and the rest of it by themselves, for when it drives away on its springs, see wheels.js.
  function layWheels(had, asset) {
    if (!had?.image || !asset.wheels?.length) return;
    const wheels = asset.wheels.slice(0, WHEELS);
    const key = JSON.stringify([wheels, had.finer?.k]);
    if (had.apart?.key === key) return;
    forgetWheels(had);
    const { cut, whole: [W, H] } = had;
    const image = had.finer?.image ?? had.image;
    const seen = image.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, image.width, image.height);
    const { sheet, body, cover, list } = wheelsApart(seen, wheels.map((w) => ({ x: (w.x * W - cut[0]) / cut[2], y: (w.y * H - cut[1]) / cut[3], r: (w.r * H) / cut[3] })));
    const lay_ = ({ data, width: w, height: h }) => Object.assign(new THREE.DataTexture(new Uint8Array(data.buffer), w, h, THREE.RGBAFormat, THREE.UnsignedByteType), { colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4, needsUpdate: true });
    had.apart = { key, list, points: sheet.height, sheet: lay_(sheet), body: lay_(body), cover: cover && lay_(cover) };
  }
  function forgetWheels(had) { for (const k of ['sheet', 'body', 'cover']) had?.apart?.[k]?.dispose(); if (had) had.apart = null; }
  // The parts that its joints move. cut: see cutUp in puppet.js.
  async function layJoints(had, asset) {
    if (!had.image) return;
    const { cut: [x, y, w, h], whole: [W, H] } = had;
    const foot = asset.foot ?? { x: 0.5, y: 1 };
    const skin = asset.joints && jointsWithin(asset.joints, had.cut, had.whole);
    const key = skin ? JSON.stringify([skin, foot]) : null;
    if ((had.parts?.key ?? null) === key) return;
    had.parts?.cut.dispose();
    had.parts = null;
    if (skin) had.parts = { key, cut: await (await import('./puppet.js')).cutUp(had.image, skin, [(foot.x * W - x) / h, (foot.y * H - y) / h], had.key) };
  }
  // A small copy of its transparency, to find out what somebody has clicked on.
  function alphaOf(image) {
    const s = 96 / Math.max(image.width, image.height);
    return pointsIn(image, image.width * s, image.height * s);
  }
  function drop(had) {
    had?.texture?.dispose();
    had?.finer?.texture?.dispose();
    had?.eyes?.texture?.dispose();
    had?.parts?.cut.dispose();
    forgetWheels(had);
    forgetAboard(had);
    had?.frames?.close();
  }
  function cardOf(thing) {
    if (cards.has(thing.id)) return cards.get(thing.id);
    const own = {
      map: { value: null }, fineMap: { value: null }, finer: { value: 0 }, points: { value: V2(1, 1) }, size: { value: V2(1, 1) }, pivot: { value: V2(0.5, 1) }, spot: { value: V3() }, lean: { value: 0 }, flip: { value: 1 }, slope: { value: 0 }, yaw: { value: 0 }, tip: { value: new THREE.Matrix3() }, hold: { value: V3() }, above: { value: 0 }, away: { value: 0 }, wide: { value: 1 }, deep: { value: 1 }, falls: { value: V2() }, roomy: { value: 0 },
      all: { value: V3(1, 1, 1) }, fromGround: { value: V3(1, 1, 1) }, fromSky: { value: V3(1, 1, 1) }, air: { value: V3() }, sun: { value: V3(0, 0, 1) }, shape: { value: 0.3 }, wrap: { value: 0.3 }, haze: { value: 0 }, seen: { value: 1 }, sink: { value: 0 }, ground: { value: V2() }, grain: { value: 0 }, seed: { value: 0 }, tall: { value: 1 }, soft: { value: 0 }, dark: { value: 0.5 }, blur: { value: 0.5 }, mirror: { value: 0 }, keep: { value: 0 },
      wheel: { value: Array.from({ length: WHEELS }, () => V4(0, 0, 0, 0)) }, box: { value: V4(0, 0, 1, 1) }, lid: { value: V4(0, 0, 0, 0) }, shoe: { value: [V4(0, 0, 0, 0), V4(0, 0, 0, 0)] }, ahead: { value: V2(0, 1) }, below: { value: V3(0, 0, 0) }, level: { value: V2(0, 0) }, tread: { value: Array.from({ length: WHEELS }, () => V2(0, 0)) },
      wheelMap: { value: null }, bodyMap: { value: null }, coverMap: { value: null }, wheelSheet: { value: V3(1, 1, 0) }, wheelEdge: { value: Array.from({ length: WHEELS }, () => V2(0, 1)) }, apart: { value: 0 }, springs: { value: V3(0, 1, 0) },
      whoMap: { value: null }, rideMap: { value: null }, behindMap: { value: null }, whoAt: { value: [V3(), V3()] }, rideAt: { value: [V3(), V3()] }, seat: { value: V3() }, faceAt: { value: V2() }, faceSpot: { value: V3() }, faceRight: { value: V3(1, 0, 0) }, faceUp: { value: V3(0, 1, 0) },
      eyes: { value: null }, eyeSize: { value: V2(0, 1) }, ...Object.fromEntries(['eyeSpot', 'eyeBox', 'eyeIris', 'eyeLid'].map((k) => [k, { value: Array.from({ length: MOST_EYES }, () => V4(0, 0, 0, 0)) }])), eyeMore: { value: Array.from({ length: MOST_EYES }, () => V3()) },
    };
    const make = (use, more) => {
      const mesh = new THREE.Mesh(flat, new THREE.ShaderMaterial({
        uniforms: { ...shared, ...passing, ...own, use: { value: use }, ...more }, vertexShader: CARD_VERTEX, fragmentShader: CARD_FRAGMENT, side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      }));
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    const card = { own, card: make(CARD), mirror: make(MIRROR), shade: make(SHADE), touch: make(TOUCH), over: null, make };
    cards.set(thing.id, card);
    return card;
  }
  function dropCard(id) {
    const c = cards.get(id);
    dust.get(id)?.close();
    dust.delete(id);
    for (const mesh of [c.card, c.mirror, c.shade, c.touch, c.over].filter(Boolean)) { scene.remove(mesh); mesh.material.dispose(); }
    cards.delete(id);
  }
  async function layPieces(list) {
    for (const [id, p] of pieces) if (!list.some((x) => x.id === id && x.url === p.url)) { scene.remove(p.mesh); p.texture.dispose(); p.mesh.material.dispose(); pieces.delete(id); }
    for (const x of list) {
      if (!pieces.has(x.id)) {
        const picture = await loadPicture(x.url);
        const [W, H] = [picture.width, picture.height];
        const [left, top] = [Math.max(0, Math.floor(x.box[0] * W) - 2), Math.max(0, Math.floor(x.box[1] * H) - 2)];
        const part = [left, top, Math.min(W, Math.ceil((x.box[0] + x.box[2]) * W) + 2) - left, Math.min(H, Math.ceil((x.box[1] + x.box[3]) * H) + 2) - top];
        const image = cutOut(picture, part, most);
        picture.close?.();
        const texture = textureOf(image, { premultiply: true });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), placeMaterial(shared, { transparent: true, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
        mesh.material.uniforms.piece.value = texture;
        mesh.material.uniforms.pieceBox.value.set(part[0] / W, part[1] / H, part[2] / W, part[3] / H);
        mesh.material.uniforms.isPiece.value = true;
        mesh.frustumCulled = false;
        scene.add(mesh);
        pieces.set(x.id, { mesh, texture, image, at: [part[0] / W, part[1] / H, part[2] / W, part[3] / H], url: x.url });
      }
    }
    const key = list.length ? JSON.stringify([back.key, list.map((x) => x.url)]) : null;
    if (key !== clean.key) {
      clean.texture?.dispose();
      const { width: w, height: h } = back.picture;
      clean = { key, texture: key && textureOf(fillBehind(back.picture, list.map((x) => pieces.get(x.id)).map(({ image, at: [x, y, bw, bh] }) => ({ image, at: [x * w, y * h, bw * w, bh * h] }))), { wrap: THREE.MirroredRepeatWrapping }) };
    }
    shared.place.value = clean.texture ?? back.texture;
    placePieces(list);
  }
  function placePieces(list) {
    for (const x of list) {
      const { mesh } = pieces.get(x.id) ?? {};
      if (!mesh) continue;
      mesh.scale.set(x.far * 6 + 20, x.far * 6 + 20, 1);
      mesh.userData.far = x.far;
    }
  }
  // A new plan, or a changed one. Only what is new in it is loaded.
  async function lay(next) {
    aspect = next.aspect ?? width / height;
    await layBackground(next.background, next.view);
    await layNearer(next.background.nearer ?? [], next.view);
    await layFronts(frontsOf(next.background.nearer));
    await stands.lay(next.background.stands ?? []);
    const used = new Set(next.things.map((t) => t.asset));
    for (const id of used) await loadAsset(next.assets[id]);
    for (const [id, had] of loaded) if (!used.has(id)) { drop(had); loaded.delete(id); }
    for (const id of [...cards.keys()]) if (!next.things.some((t) => t.id === id)) dropCard(id);
    await layPieces(next.front ?? []);
    const models = next.things.filter((t) => next.assets[t.asset].kind === 'model');
    if (models.length && !figures) figures = figuresIn({ renderer, scene, shared });
    for (const thing of models) await figures.bring(thing, next.assets[thing.asset]);
    figures?.keepOnly(new Set(models.map((t) => t.id)));
    const withJoints = next.things.filter((t) => loaded.get(t.asset)?.parts);
    if (withJoints.length) jointed ??= (await import('./jointed.js')).jointedIn({ renderer, height });
    for (const thing of withJoints) { const { parts: { cut }, texture, points } = loaded.get(thing.asset); await jointed.bring(thing, { cut, texture, points }); }
    jointed?.keepOnly(new Set(withJoints.map((t) => t.id)));
    // The viewer's own car, and their own body, when they are in the scene themselves. It is as tall as the eyes were high when the background was seen.
    const inCar = !!next.you?.car;
    const closed = next.things.filter((t) => t.cap && !loaded.get(t.asset)?.model); // what has a cap on its tank
    if (isYou(next) || inCar || closed.length) figures ??= figuresIn({ renderer, scene, shared });
    figures?.closed(new Set(closed.map((t) => t.id)));
    // In its mirror, on its glass and on its paint one sees the first picture alone, whatever other pictures the place has, and as it goes on by itself beyond its
    // edges: who has approved the first moment of a film gets it as it was, and nobody sits in the car later on.
    await figures?.park(inCar, { around: { place: shared.place, crop: shared.crop, screen: shared.screen, fine: shared.fine, ...own, way: behind, many: { value: 0 } }, colour: COLOUR });
    if (isYou(next)) {
      const skin = next.camera.hands ?? 'real';
      if (figures.body?.tall !== next.you.tall || figures.body.skin !== skin || figures.inside !== inCar) figures.wear(await (await import('./body.js')).makeBody({ tall: next.you.tall, skin }));
    } else figures?.wear(null);
    // Edges of 3D shapes are drawn four times as fine. Flat pictures have their soft edge already.
    const fine = figures?.size || inCar ? 4 : 0;
    if (one.samples !== fine) { one.dispose(); one = target(fine); }
    plan = next;
    placeNearer(plan);
    layFiner();
    for (const t of plan.things) if (t.drive) layWheels(loaded.get(t.asset), plan.assets[t.asset]);
  }
  // A plan in which only numbers have changed.
  function set(next) {
    plan = next;
    aspect = next.aspect ?? width / height;
    placeNearer(next);
    crop(next.background);
    placePieces(next.front ?? []);
  }

  // ---------- One moment ----------
  const frameAt = (thing, t) => {
    const { frames } = loaded.get(thing.asset) ?? {};
    return frames ? frames.at(phaseAt(thing, frames.seconds, t), thing.play?.loop ?? plan.assets[thing.asset].loop ?? 'again') : -1;
  };
  const backAt = (t) => { const b = plan.background; return back.frames ? back.frames.at((b.from ?? 0) + t * (b.speed ?? 1), b.loop ?? 'once') : -1; };
  // Everything that this moment needs, before it is drawn for the film.
  async function ready(t) {
    await Promise.all([back.frames?.get(backAt(t)), back.frames && lookInto(backAt(t)), ...plan.things.filter((x) => loaded.get(x.asset)?.frames).map((x) => loaded.get(x.asset).frames.get(frameAt(x, t)))]);
  }
  function show(had, i) {
    if (!had?.frames || had.at === i) return;
    const picture = had.frames.ready(i);
    if (!picture) return; // still on its way, so the one before stays a moment longer
    had.texture.image = picture;
    had.texture.needsUpdate = true;
    had.at = i;
  }
  // The size of a picture in the scene: how many metres one of its points is, and which part is on the texture.
  function sizeOf(thing, where) {
    const asset = plan.assets[thing.asset];
    const had = loaded.get(thing.asset);
    const [W, H] = had.whole ?? [asset.width, asset.height];
    const [x, y, w, h] = had.cut;
    const foot = asset.foot ?? { x: 0.5, y: 1 };
    const metre = where.tall / Math.max(1e-3, (foot.y - asset.box[1]) * H);
    return { size: [w * metre, h * metre], pivot: [(foot.x * W - x) / w, (foot.y * H - y) / h], metre, H, W, cut: had.cut, foot };
  }
  // Where it is in the picture, [x, y, w, h] from 0 to 1. For the light that is where it would be in the background as it was painted, and with eyes
  // where it is seen now.
  function boxOf(thing, t, eyes = null) {
    const where = whereOf(plan, thing, t);
    const had = loaded.get(thing.asset);
    const { view } = plan;
    const toPicture = (_, p) => (eyes ? toPictureFrom(view, eyes, p, aspect) : toPictureOf(view, p, aspect));
    if (!had?.cut) {
      const { size } = figures?.of(thing.id) ?? {};
      const turn = facingAt(thing, t) * RAD;
      const wide = size ? ((Math.abs(Math.cos(turn)) * size.x + Math.abs(Math.sin(turn)) * size.z) / Math.max(1e-6, size.y)) * where.tall : where.tall / 2;
      const [a, b] = [toPicture(view, { ...where, side: where.side - wide / 2, above: where.above + where.tall }, aspect), toPicture(view, { ...where, side: where.side + wide / 2 }, aspect)];
      return [a.x, a.y, b.x - a.x, b.y - a.y];
    }
    const { size, pivot } = sizeOf(thing, where);
    const px = flipOf(thing, t) < 0 ? 1 - pivot[0] : pivot[0];
    if ((eyes && goesAlong(plan)) || thing.slope || thing.yaw || where.body) {
      // Seen from the side it is turned, and on a slope it is aslant, so all four corners count.
      const { turn } = eyes && goesAlong(plan) ? leansAt(standing(thing, where), t, [eyes.x, view.eye + eyes.y, -eyes.z], walkOf(eyes)) : { turn: 0 };
      const [yaw, up] = [yawOf(thing, where, eyes ?? { x: 0, y: 0, z: 0 }) * RAD - turn, (where.slope ?? thing.slope ?? 0) * RAD];
      const seen = [-px * size[0], (1 - px) * size[0]].flatMap((x) => [pivot[1] * size[1], (pivot[1] - 1) * size[1]].map((y) => {
        const [along, high] = [Math.cos(up) * x - Math.sin(up) * (y + where.above), Math.sin(up) * x + Math.cos(up) * (y + where.above)];
        return toPicture(view, { side: where.side + Math.cos(yaw) * along, far: where.far + Math.sin(yaw) * along, above: (where.ground ?? 0) + high }, aspect);
      }));
      const [x, y] = ['x', 'y'].map((k) => Math.min(...seen.map((p) => p[k])));
      return [x, y, Math.max(...seen.map((p) => p.x)) - x, Math.max(...seen.map((p) => p.y)) - y];
    }
    const a = toPicture(view, { side: where.side - px * size[0], far: where.far, above: where.above + pivot[1] * size[1] }, aspect);
    const b = toPicture(view, { side: where.side + (1 - px) * size[0], far: where.far, above: where.above - (1 - pivot[1]) * size[1] }, aspect);
    return [a.x, a.y, b.x - a.x, b.y - a.y];
  }
  // How far a flat picture is turned in depth, in degrees. e: the eyes of the viewer.
  const yawOf = (thing, where, e) => (where.body ? shownFrom(where, [e.x, plan.view.eye + e.y, -e.z]) : thing.yaw ?? 0);
  // Which way round a flat picture is shown: 1 as it was drawn, -1 turned over. With joints it may turn around on its way.
  const flipOf = (thing, t) => (jointed?.of(thing.id) ? jointed.flip(thing, t) : thing.turn ? -1 : 1);
  // For a flat picture: who it is, and to which side it shows its front.
  const standing = (thing, where) => ({ ...where, ...(thing.faces && { faces: thing.faces }), ...(turnsAlong(thing, plan.assets[thing.asset]) && { who: true }) });
  // A camera that goes through a film stands where its eyes are.
  const walkOf = (e) => ({ x: e.x, z: -e.z, turn: e.yaw * RAD });
  // The same for the frame around it: a 3D figure is as large as it is in the pose that was drawn last.
  function frameOf(thing, t) {
    const eyes = eyesOf(plan, t);
    const points = loaded.get(thing.asset)?.model ? figures?.outline(thing.id) : null;
    if (!points?.length) return boxOf(thing, t, eyes);
    const seen = points.map(({ x, y, z }) => toPictureFrom(plan.view, eyes, { side: x, above: y, far: -z }, aspect));
    const [a, b] = [['x', 'y'].map((k) => Math.min(...seen.map((p) => p[k]))), ['x', 'y'].map((k) => Math.max(...seen.map((p) => p[k])))];
    return [a[0], a[1], b[0] - a[0], b[1] - a[1]];
  }
  const sunOf = (light) => { const [a, h] = [light.side * RAD, Math.max(6, light.high) * RAD]; return { towards: V3(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)), steep: 1 / Math.tan(h) }; };

  // film: which picture of the background is shown, and in parts of one how far before or after it, so that what stands in a film gets as soft as the film.
  function place(t, { only = 'all', seed = 0, film = backAt(t) }) {
    const { view, light } = plan;
    const along = goesAlong(plan);
    // Seen from where the background was seen. The lens is moved up and down instead of the head, so what stands upright stays upright.
    camera.fov = view.fov;
    camera.aspect = aspect;
    camera.position.set(0, view.eye, 0);
    camera.rotation.set(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = 1 - 2 * (view.across ?? 0.5);
    camera.projectionMatrix.elements[9] = 2 * view.horizon - 1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
    base.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // seen: the place from another spot and through another lens, as somebody has to see it who paints it from there, see nearer.js.
    const e = plan.seen ? { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, ...plan.seen } : eyesOf(plan, t, film);
    // A film that is followed is always seen from where it was filmed.
    // Whoever paints the place anew has to see it without any wind, and at the first moment of a film it is as it was painted. From one scene to the next it blows on.
    const blows = filmTime(plan.you, t);
    own.wind.value.set(along || plan.seen || blows <= 0 ? 0 : windOf(plan), blows);
    if (!along && (own.wind.value.x || Object.values(e).some(Boolean))) shared.screen.value.set(0, 0); else shared.screen.value.set(width, height);
    camera.position.set(e.x, view.eye + e.y, -e.z);
    camera.rotation.set(e.pitch * RAD, -e.yaw * RAD, -e.roll * RAD, 'YXZ');
    camera.updateMatrixWorld(true);
    if (along) base.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    own.even.value = plan.seen?.even ?? 0;
    if (plan.seen) {
      camera.fov = plan.seen.fov;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    shared.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
    shared.points.value = height;
    around.mesh.visible = only !== 'things' && only !== 'cut';
    const files = only !== 'place' && only !== 'you'; // whether the own files are seen
    // What drives along a road right now. It can be seen from anywhere, so what is behind it is taken from the place as it is seen in this moment.
    const driving = new Map(plan.things.filter((x) => x.drive && loaded.has(x.asset)).map((x) => [x.id, driveOf(x.drive)]).filter(([, d]) => t >= d.begins));
    passing.bareSize.value.set(width, height, Math.max(0, ...[...driving.values()].map((d) => ease((t - d.begins) / 0.6))));
    // The same picture of the place alone says which blades of grass are in front of whoever stands in it.
    inGrass = plan.things.some((x) => x.sink > 0 && loaded.has(x.asset) && ((files && standsInGrass(x, whereNow(x, t), t)) || (only !== 'place' && only !== 'things' && isSeen(growsAt(x, whereNow(x, t), t), 0.6))));
    const car = figures?.car ? carAt(plan, t) : null;
    if (car) lookAround(); // its mirror shows what is behind the viewer
    if (inGrass && plan.background.kind === 'picture') lookAround(); // it knows where the grass is
    if (!shared.screen.value.x && (around.mesh.visible || driving.size || inGrass)) {
      lookAround();
      own.points.value = height;
      own.from.value.copy(camera.position);
      judgeFrom(judgedAt(plan, t, e));
      // The first moment is exactly the picture. So its lower edge gets soft only while the viewer moves away from there.
      own.soft.value = 0.14 * ease(Math.hypot(e.x, e.y, e.z) / 0.4 + Math.hypot(e.yaw, e.pitch) / 12);
      const { elements: m } = camera.projectionMatrix;
      const turn = (x, y, z) => V3(x, y, z).applyQuaternion(camera.quaternion);
      own.ahead.value.copy(turn(m[8] / m[0], m[9] / m[5], -1));
      own.across.value.copy(turn(1 / m[0], 0, 0));
      own.upward.value.copy(turn(0, 1 / m[5], 0));
      own.rayX.value.copy(own.across.value).multiplyScalar(2 / width);
      own.rayY.value.copy(own.upward.value).multiplyScalar(2 / height);
    }
    show(back, Math.round(film));
    const lit = lightNow(Math.round(film));
    // Where the ground ends in this picture.
    const level = along ? levelAt(view, e) : view;

    // The viewer's own body first: what a hand holds is where the hand is.
    const self = isYou(plan) && figures?.body ? youOf(plan).body(t) : null;
    if (self) poseSelf(self);
    // And then every 3D figure that was given something.
    if (figures) for (const x of plan.things) if (figures.of(x.id) && Object.keys(takesAt(plan, x.id, t)).length) figures.stand(x, whereOf(plan, x, t), t, plan, e);
    // The same for a flat picture with joints. Its card has to know how it is turned before.
    if (jointed) for (const thing of plan.things) if (jointed.of(thing.id)) {
      const where = whereNow(thing, t);
      const { own: card } = cardOf(thing);
      settle(card, thing, where, t, e, view, along ? walkOf(e) : self?.walk);
      jointed.stand(thing, where, t, plan, e, card, sizeOf(thing, where).size[1]);
    }
    // What somebody has in their hand is right in front of them, however they are turned.
    const kept = new Map(!jointed ? [] : plan.things.flatMap((x) => { const h = jointed.of(x.id) && jointed.holds(x.id); return h ? [[h.what, x]] : []; }));
    const farOf = (x) => (kept.has(x.id) ? Math.min(whereNow(x, t).far, whereNow(kept.get(x.id), t).far - 1e-3) : whereNow(x, t).far);
    const sun = sunOf(light);
    const awayFrom = (where) => Math.hypot(where.side - e.x, where.far - e.z);
    const rank = [...plan.things.map((x) => ({ id: x.id, far: driving.has(x.id) ? awayFrom(whereNow(x, t)) : farOf(x) - e.z })), ...(plan.front ?? []).map((x) => ({ id: x.id, far: x.far - e.z })), ...(plan.background.stands ?? []).map((x) => ({ id: x.url, far: awayFrom(x) }))].sort((a, b) => b.far - a.far);
    const orderOf = (id) => rank.findIndex((x) => x.id === id);
    for (const [id, p] of pieces) {
      p.mesh.visible = only !== 'place' && only !== 'things';
      p.mesh.material.blendSrc = only === 'cut' ? THREE.ZeroFactor : THREE.OneFactor; // takes away what is behind it
      p.mesh.position.set(0, view.eye, -p.mesh.userData.far);
      p.mesh.renderOrder = 1000 + orderOf(id);
    }
    stands.show(camera.position, { order: (id) => 1000 + orderOf(id), visible: !plan.seen, cuts: only === 'things' || only === 'cut' });
    const [solid, caps] = [[], []];
    for (const thing of plan.things) {
      const had = loaded.get(thing.asset);
      if (!had) continue;
      const where = whereNow(thing, t);
      const order = orderOf(thing.id);
      const drive = driving.get(thing.id) ?? null;
      const shines = lightAt(lit.light, level, boxOf(thing, drive ? drive.begins : t, along ? e : null), { much: thing.look?.much ?? light.much ?? 0.65, bright: (light.bright ?? 0) + (thing.look?.bright ?? 0), warm: (light.warm ?? 0) + (thing.look?.warm ?? 0) });
      if (had.model) { solid.push({ thing, where, order, shines, ground: groundOf(thing, where, t).tells, grows: growsAt(thing, where, t) }); continue; }
      const c = cardOf(thing);
      show(had, frameAt(thing, t));
      const { size: own_, pivot: foot } = sizeOf(thing, where);
      const u = c.own;
      settle(u, thing, where, t, e, view, along ? walkOf(e) : self?.walk);
      // With joints its parts are laid into a sheet of its own first, and that is what stands there.
      const puppet = jointed?.of(thing.id);
      const { map, points, size, pivot } = puppet ? sheetOf(puppet, own_, foot) : { map: had.texture, points: had.points, size: own_, pivot: foot };
      u.map.value = map;
      u.points.value.set(...points);
      u.fineMap.value = (!puppet && had.finer?.texture) || null;
      u.finer.value = u.fineMap.value ? had.finer.grain : 0;
      u.size.value.set(...size);
      u.pivot.value.set(...pivot);
      u.tall.value = where.tall;
      const shade = thing.shade ?? {};
      u.falls.value.set(-Math.sin(light.side * RAD) * sun.steep, Math.sign(Math.cos(light.side * RAD) || 1) * Math.max(0.3, Math.abs(Math.cos(light.side * RAD))) * sun.steep).multiplyScalar(shade.long ?? 1);
      // Up on the hill the light comes over the ground from everywhere, and nobody looks down on it any more.
      const gone = drive ? ease(where.way / 6) : 0;
      // From where it stood before, so that the haze on it doesn't change in the moment in which its engine starts. That may be long before it rolls, or it never does.
      const stood = drive ? whereOf(plan, thing, drive.begins) : where;
      const away = stood.far + awayFrom(where) - awayFrom(stood);
      const [low, body_] = bodyOf(plan.assets[thing.asset].wheels, had, own_, away - e.z, view.eye + e.y);
      const body = body_ + (Math.min(body_, 2) - body_) * gone;
      if (drive) {
        // The sun stays where it is while the picture turns.
        const [c, s] = [Math.cos(u.yaw.value), Math.sin(u.yaw.value)];
        const { x, y } = u.falls.value;
        const turned = ease(where.way / 1.5);
        u.falls.value.set(x + (c * x - s * y - x) * turned, y + (s * x + c * y - y) * turned).multiplyScalar(1 - gone);
      }
      u.wide.value = Math.max(pivot[0], 1 - pivot[0]) * size[0] + Math.max(0.12 * where.tall, low);
      u.deep.value = Math.max(0.45 * where.tall + 0.03, body + low);
      u.all.value.set(...shines.all);
      u.fromGround.value.set(...shines.ground);
      u.fromSky.value.set(...shines.sky);
      u.air.value.set(...shines.air);
      u.sun.value.copy(sun.towards);
      u.shape.value = thing.look?.shape ?? 0.15;
      u.wrap.value = thing.look?.wrap ?? 0.3;
      u.haze.value = (thing.look?.haze ?? light.haze ?? 0) * (1 - Math.exp(-away / 18));
      u.soft.value = thing.look?.soft ?? 0;
      u.dark.value = thing.shadow === false ? 0 : clamp((light.shadow ?? 0.5) * (shade.much ?? 1));
      apart(u, had, drive && had.apart ? ease((t - drive.begins) / 0.25) : 0, where.body);
      turning(u, puppet || thing.flat ? null : had.aboard);
      u.blur.value = shade.soft ?? light.blur ?? 0.5;
      u.below.value.set(low, body, low ? Math.min(1, 2.1 * u.dark.value) : 0);
      const feet = puppet ? null : feetOf(plan.assets[thing.asset].wheels, had, own_, foot, u.flip.value);
      u.level.value.set(...(feet?.level ?? [0, 0]));
      u.tread.value.forEach((x, i) => x.set(feet?.list[i]?.x ?? 0, feet?.list[i]?.r ?? 0));
      u.sink.value = thing.sink ?? 0;
      u.ground.value.set(...groundOf(thing, where, t).tells);
      u.mirror.value = thing.mirror ?? 0;
      u.grain.value = (light.grain ?? 1) * back.facts.grain;
      u.seed.value = seed;
      u.seen.value = where.seen;
      u.keep.value = thing.look?.asIs ? 1 : 0;
      const wheels = plan.assets[thing.asset].wheels ?? [];
      const shown = { ...thing, turn: u.flip.value < 0, ...(drive && !thing.rolls && { rolls: 1 }) };
      if (puppet) {
        wheelsAt(puppet.wheel.value, wheels, had, shown, where, own_);
        lookingAt(puppet.eyes, had, shown, t);
        shoesOf(u, puppet, own_[1]);
        puppet.draw();
      } else {
        wheelsAt(u.wheel.value, wheels, had, shown, where, own_);
        lookingAt(u, had, shown, t);
      }
      const there = where.seen > 0.001;
      c.card.visible = there && files;
      c.shade.visible = c.touch.visible = there && files && only !== 'bare' && u.dark.value > 0;
      c.mirror.visible = there && files && only !== 'bare' && u.mirror.value > 0;
      c.mirror.renderOrder = 100 + order;
      c.shade.renderOrder = 200 + order;
      c.touch.renderOrder = 300 + order;
      c.card.renderOrder = 1000 + order;
      // And their fingers are in front of what they have.
      const has = puppet && there && files ? jointed.holds(thing.id) : null;
      if (has) {
        c.over ??= c.make(CARD, { map: { value: null }, seen: { value: 1 } });
        c.over.material.uniforms.map.value = puppet.arm(has.hand);
        c.over.material.uniforms.seen.value = where.seen * has.has;
        c.over.renderOrder = 1000.5 + orderOf(has.what);
      }
      if (c.over) c.over.visible = !!has;
      if (drive) raise(thing, where, t, { order: 1000 + order, air: shines.air, only });
      if (thing.cap) caps.push(capNow(u, thing, had, t, shines, there && files)); else u.lid.value.set(0, 0, 0, 0);
    }
    for (const c of caps) c.run = c.held ? runNow(c.job, t, 1000.4 + orderOf(c.id)) : null;
    for (const [id, d] of dust) if (!driving.has(id)) d.hide();
    if (!figures) return;
    figures.lightFrom(JSON.stringify([lit.key, view, light.much]), lit.light, level, light.much ?? 0.65);
    const near = brighter(usedNow(t, true)); // the viewer and their car
    const mine = self && { state: self, shines: lightAt(lit.light, level, [0.12, 0.5, 0.76, 0.5], { much: light.much ?? 0.65, bright: (light.bright ?? 0) + near, warm: light.warm ?? 0 }) };
    figures.place(solid, t, { plan, sunAt: sun.towards, eyes: e, grain: (light.grain ?? 1) * back.facts.grain, seed, only, self: mine, caps });
    if (figures.car) figures.drive(car, { plan, sunAt: sun.towards, sky: around.key, shines: lightAt(lit.light, level, [0.12, 0.5, 0.76, 0.5], { much: light.car?.much ?? light.much ?? 0.65, bright: (light.bright ?? 0) + (light.car?.bright ?? 0) + near }), down: -(self?.look.pitch ?? 0) / RAD, grain: (light.grain ?? 1) * back.facts.grain, seed, only });
    // Wet ground shows everybody upside down. That is a picture of its own, laid over the ground before anything else.
    puddle.visible = files && only !== 'bare' && solid.some(({ thing }) => thing.mirror > 0) && figures.mirrored(solid, () => {
      glass ??= target(4);
      for (const o of [around.mesh, puddle]) o.visible = false;
      const flats = [...cards.values()].flatMap((c) => [c.card, c.mirror, c.shade, c.touch, c.over].filter(Boolean)).concat([...pieces.values()].map((p) => p.mesh)).filter((m) => m.visible);
      for (const m of flats) m.visible = false;
      renderer.setRenderTarget(glass);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      for (const m of flats) m.visible = true;
      around.mesh.visible = only !== 'things' && only !== 'cut';
      puddle.material.uniforms.from.value = glass.texture;
    });
  }
  // The dust behind the wheels of what drives, a little more of it where there is more to see.
  function raise(thing, where, t, { order, air, only }) {
    if (['place', 'bare', 'you'].includes(only) || thing.dust === 0) { dust.get(thing.id)?.hide(); return; }
    if (!dust.has(thing.id)) dust.set(thing.id, dustIn(scene, passing));
    dust.get(thing.id).set(dustOf(thing.drive, t), { order, air, seen: where.seen * (thing.dust ?? 1) });
  }
  // Whoever sits in it is turned towards a viewer who stands beside it, see towards.js, and the vehicle stays as it is.
  function turning(u, aboard) {
    u.seat.value.z = 0;
    if (!aboard?.at) return;
    const { who, in: ride, cut, front, face, box } = aboard.at;
    const { at: spot, right, up, out } = placeOn(u, face);
    const now = towards({ right: right.toArray(), up: up.toArray(), out: out.toArray() }, V3().subVectors(camera.position, spot).toArray());
    if (!now.by) return;
    const [wide, high] = [u.size.value.x * u.flip.value, u.size.value.y];
    const [across, upward] = [V3(...now.right), V3(...now.up)];
    [u.whoMap.value, u.rideMap.value] = aboard.maps;
    who.forEach((row, i) => u.whoAt.value[i].set(...row));
    ride.forEach((row, i) => u.rideAt.value[i].set(...row));
    u.faceAt.value.set(...face);
    u.faceSpot.value.copy(spot);
    u.faceRight.value.copy(across).divideScalar(wide);
    u.faceUp.value.copy(upward).divideScalar(-high);
    u.seat.value.set(cut, front ? 1 : 0, ease(now.by / 1.5));
    u.behindMap.value = aboard.behind;
    // Turned, they may reach beyond the edges of the picture, so there has to be room beside it, and as much for its springs as before.
    const [eyes, springs] = [camera.position, u.roomy.value];
    const before = V3().subVectors(spot, eyes).dot(out);
    for (const [x, y] of [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]) {
      const ray = V3().copy(spot).addScaledVector(across, (x - face[0]) * wide).addScaledVector(upward, (face[1] - y) * high).sub(eyes);
      const on = ray.multiplyScalar(before / ray.dot(out)).add(eyes).sub(spot);
      const [p, q] = [face[0] + on.dot(right) / wide, face[1] - on.dot(up) / high];
      u.roomy.value = Math.max(u.roomy.value, springs + clamp(Math.max(Math.max(-p, p - 1) * Math.abs(wide), -q * high), 0, 2));
    }
  }
  // Its wheels stay where they stand, and its body goes up, down and to and fro above them. much: how far it is taken apart, from 0 to 1.
  function apart(u, had, much, body) {
    u.apart.value = much;
    u.roomy.value = much ? 0.16 : 0;
    if (!much) { for (const w of u.wheelEdge.value) w.set(0, 1); return; }
    const { list, sheet, body: rest, cover, points } = had.apart;
    [u.wheelMap.value, u.bodyMap.value, u.coverMap.value] = [sheet, rest, cover];
    u.wheelSheet.value.set(list.length, points, cover ? 1 : 0);
    u.wheelEdge.value.forEach((w, i) => (list[i] ? w.set(list[i].r, list[i].low) : w.set(0, 1)));
    u.springs.value.set(body.up, Math.cos(body.turn), Math.sin(body.turn));
  }
  // Where the card of a flat picture stands, and how it is turned.
  function settle(u, thing, where, t, e, view, walk) {
    u.spot.value.set(where.side, where.ground ?? 0, -where.far);
    u.lean.value = -((thing.lean ?? 0) + swayAt(thing, t)) * RAD;
    u.flip.value = flipOf(thing, t);
    u.above.value = where.above;
    u.slope.value = (where.slope ?? thing.slope ?? 0) * RAD;
    tipping(u, t, { ...standing(thing, where), yaw: yawOf(thing, where, e) * RAD, tip: (thing.tip ?? 0) * RAD }, e, view, walk);
  }
  // Where a point of a picture is in the world right now, and which way is right, up and out of it there. It goes the same way as CARD_VERTEX, with its body
  // above its wheels, so the cap of a tank stays where it is on its car. x, y: from 0 to 1 of the texture.
  function placeOn(u, [x, y]) {
    const [size, pivot, flip] = [u.size.value, u.pivot.value, u.flip.value];
    const turn = ([a, b], c, s) => [c * a - s * b, s * a + c * b];
    const at = (right, up) => {
      let p = [(x - pivot.x) * size.x * flip + right, (pivot.y - y) * size.y + up];
      if (u.apart.value > 0) { const { x: lift, y: c, z: s } = u.springs.value; p = turn(p, c, s); p[1] += lift; }
      p = turn(p, Math.cos(u.lean.value), Math.sin(u.lean.value));
      p = turn([p[0], p[1] + u.above.value], Math.cos(u.slope.value), Math.sin(u.slope.value));
      const [hold, { x: sx, y: sy, z: sz }] = [u.hold.value, u.spot.value];
      const [dx, dz, c, s] = [sx + p[0] - hold.x, sz - hold.z, Math.cos(u.yaw.value), Math.sin(u.yaw.value)];
      return V3(c * dx + s * dz, sy + p[1] - hold.y, c * dz - s * dx).applyMatrix3(u.tip.value).add(hold);
    };
    const [middle, right, up] = [at(0, 0), at(0.1, 0), at(0, 0.1)];
    right.sub(middle).normalize();
    up.sub(middle).normalize();
    return { at: middle, right, up, out: right.clone().cross(up) };
  }
  // The same for a point of the whole file, from 0 to 1.
  const inTexture = ({ cut, whole }, asset, { x, y }) => { const [w, h] = whole ?? [asset.width, asset.height]; return [(x * w - cut[0]) / cut[2], (y * h - cut[1]) / cut[3]]; };
  // The cap of its tank: on the picture, or in the hand that has taken it off, see cap.js.
  function capNow(u, thing, had, t, shines, visible) {
    const { box: [bx, by, bw, bh] } = plan.assets[thing.asset];
    const [x, y] = inTexture(had, plan.assets[thing.asset], { x: bx + thing.cap.x * bw, y: by + thing.cap.y * bh });
    const self = isYou(plan) && figures.body;
    const job = self ? youOf(plan).you.caps?.findLast((j) => j.thing === thing.id && t >= j.off) : null;
    const { on, turned } = capAt(job, t);
    const held = on ? null : figures.body.capOf(thing.id);
    u.lid.value.set(x, y, CAP.ring * HAND * (plan.you?.size ?? 1) * (held ? 1 : CAP.wide / CAP.ring), held ? 1 : 0);
    return { id: thing.id, frame: placeOn(u, [x, y]), held, turned, shines, visible, haze: u.haze.value, job };
  }
  // What runs into the opening right now out of a can that is tipped: from its spout, which goes with the can. It needs a moment to fall.
  const can = new THREE.Object3D();
  function runNow({ run } = {}, t, order) {
    const FALLS = 0.13;
    const thing = run && t > run.at && t < run.to + FALLS ? plan.things.find((x) => x.id === run.from) : null;
    const [had, asset] = [loaded.get(thing?.asset), plan.assets[thing?.asset]];
    if (!had?.cut && !asset?.pours) return null;
    if (asset.pours) putThere(can, asset.figure.size, thing, whereNow(thing, t), t);
    const at = asset.pours ? can.localToWorld(V3(...asset.pours.spout)) : placeOn(cardOf(thing).own, inTexture(had, asset, spoutOf(thing, asset, run.down))).at;
    return { at, begin: clamp((t - run.to) / FALLS) ** 2, end: clamp((t - run.at) / FALLS) ** 2, t, order };
  }
  // The sheet of somebody with joints is larger than the picture, so there is room for the arms. size, pivot: of the picture, as from sizeOf().
  function sheetOf({ sheet, frame: [left, top, right, bottom], points }, [wide, unit], [px, py]) {
    return { map: sheet.texture, points, size: [(right - left) * unit, (bottom - top) * unit], pivot: [((px * wide) / unit - left) / (right - left), (py - top) / (bottom - top)] };
  }
  // The shoes of somebody whose legs move, for what is dark below them. What else is in the picture stands on the ground too, and then all of it is looked at.
  function shoesOf(u, { shoes: { ahead, long, list }, skin, measures }, unit) {
    const flip = Math.sign(u.flip.value);
    u.ahead.value.set(flip * ahead[0], ahead[1]).normalize();
    for (const [i, x] of u.shoe.value.entries()) { const s = measures.grounded && !skin.more && list[i]; if (s) x.set(flip * s[0] * unit, s[1] * unit, s[2] * unit, 0.8 * long * unit); else x.set(0, 0, 0, 0); }
  }
  // How far something is above the ground, and what the grass in front of it has to know: how high the ground is there, and 1 where nothing but grass can be in
  // front of it. As long as somebody has it in a hand, that is the ground on which it stood before. Where the viewer has put it down there may be a road.
  function groundOf(thing, where, t) {
    const { above = 0 } = where;
    const high = where.held ? thingAt(thing, t).above ?? 0 : where.by ? 0 : above;
    const other = !where.held && !!plan.you?.holds?.some((h) => h.thing === thing.id && t >= (h.to ?? Infinity));
    return { up: above - high, tells: [high, thing.grass || other ? 1 : 0] };
  }
  // For which spots of the eyes the paintings of the place are chosen, see steady.js.
  function judgeFrom({ a, begins, ends, much, late }) {
    const at = (e) => [e.x, plan.view.eye + e.y, -e.z];
    own.judgeA.value.set(...at(a));
    own.judgeS.value.set(...at(begins));
    own.judgeD.value.set(...at(ends));
    own.judgeStep.value.set(...stepOf(ends));
    own.judgeMuch.value = much;
    own.judgeLate.value = late;
    later.compose(own.judgeD.value, new THREE.Quaternion().setFromEuler(new THREE.Euler(ends.pitch * RAD, -ends.yaw * RAD, -ends.roll * RAD, 'YXZ')), ONE);
    own.judgeSees.value.multiplyMatrices(camera.projectionMatrix, later.invert());
  }
  // Whether any of it is so low, and on the screen.
  function standsInGrass(thing, where, t) {
    if (groundOf(thing, where, t).up >= thing.sink || where.seen <= 0) return false;
    return isSeen({ ...where, above: (where.above ?? 0) + where.tall / 2 }, Math.max(where.tall, widthOf(plan.assets[thing.asset], where.tall)));
  }
  // Whether anything of that size around a spot is on the screen.
  function isSeen(spot, size) {
    if (!spot) return false;
    const p = V4(spot.side, spot.above, -spot.far, 1).applyMatrix4(shared.now);
    const large = 1 + (size * camera.projectionMatrix.elements[0]) / Math.max(1e-3, p.w);
    return p.w > 0 && Math.max(Math.abs(p.x), Math.abs(p.y)) < large * p.w;
  }
  // Where grass grows around the foot of a 3D thing, see tufts.js: where it stands, and as long as somebody has it, where it stood before.
  function growsAt(thing, where, t) {
    if (!(thing.sink > 0) || !thing.grass || !loaded.get(thing.asset)?.model || where.by) return null;
    const spot = where.held ? thingAt(thing, t) : where;
    return { side: spot.side, far: spot.far, above: spot.above ?? 0, facing: (where.held ? null : where.facing) ?? facingAt(thing, t) };
  }
  // Where a thing is. What is in the viewer's hand hangs exactly where the body has its hand, and what a 3D figure was given where that one has its own.
  function whereNow(thing, t) {
    const where = whereOf(plan, thing, t);
    const held = where.held && figures?.body?.now?.t === t ? figures.body.held(thing.id) : null;
    const by = held ? held.hold.then?.by : where.by;
    const palm = !by ? null : figures?.of(by.who)?.info.can.reach ? figures.of(by.who).palm(by.hand) : jointed?.palm(by.who, by.hand) ?? null;
    const hangs = (at, { side, above } = gripOf(thing, plan.assets[thing.asset], where.tall)) => ({ side: at.x - side, above: at.y - above, far: -at.z, grip: at });
    if (!held) return palm ? { ...where, ...hangs(palm) } : where;
    let { hold, at } = held;
    if (palm) {
      // From the hand that gives it into the one that takes it, in the moment in which the first one opens.
      const [out, opens] = hold.acts.slice(-2);
      if (t >= opens.at) at = V3(...out.to).lerp(palm, THREE.MathUtils.smoothstep(t, opens.at, opens.at + 0.3));
      hold = { ...hold, then: { ...hold.then, ...hangs(t >= opens.at ? palm : V3(...out.to), hold.grip) } };
    }
    const { turn } = youOf(plan).body(t).walk;
    const tilt = tiltAt(hold, t) * RAD; // around the hand, and to the side as the viewer sees it
    const now = { ...where, ...hangs(at, hold.grip), hold, ...(tilt && { tipped: { by: tilt, axis: V3(-Math.sin(turn), 0, Math.cos(turn)) } }) };
    if (hold.facing === undefined) return now;
    // A 3D thing turns with the hand, and back only when nobody has it any more.
    const own = hold.stood.facing ?? facingAt(thing, t);
    return { ...now, facing: own + (hold.facing + turnedAt(hold, t) - turn / RAD - own) * takenAt(hold, t)[0] };
  }
  // Somebody at the side turns to a viewer who walks around, and what is small leans back for one who looks down at it, see you.js: on the ground around
  // the spot where it stands, and in the hand around what the hand holds.
  function tipping(u, t, where, e, { eye }, walk) {
    const { tipped, yaw: own, tip: back } = where;
    u.tip.value.identity();
    u.yaw.value = own;
    u.hold.value.copy(u.spot.value);
    const { turn, lean } = walk ? leansAt(where, t, [e.x, eye + e.y, -e.z], walk) : { turn: 0, lean: 0 };
    if (!turn && !lean && !tipped && !back) return;
    if (walk) u.hold.value.copy(where.grip ?? V3(where.side, (where.ground ?? 0) + where.above, -where.far));
    u.yaw.value = own - turn;
    const along = V3(Math.cos(u.yaw.value), 0, -Math.sin(u.yaw.value));
    const tip = new THREE.Matrix4().makeRotationAxis(along, -lean - back);
    if (tipped) tip.multiply(new THREE.Matrix4().makeRotationAxis(V3(-Math.sin(turn), 0, Math.cos(turn)), -tipped.by));
    if (lean || back || tipped) u.tip.value.setFromMatrix4(tip);
  }
  // A card that hangs or stands loosely may sway a little as a whole. That is all a single flat picture can do by itself.
  function swayAt(thing, t) { const s = thing.sway; return s ? s.much * (0.7 * Math.sin((t * 2 * Math.PI) / s.every) + 0.3 * Math.sin((t * 2 * Math.PI) / (s.every * 0.43) + 1)) : 0; }
  // Two wheels carry a body: how high its lower edge is above the ground, and how deep it is, both in metres. That is about as in an ordinary car. Whatever
  // ground is seen through below it, from so far away and with the eyes so high, lies in its shadow too: there are the other wheels and all that is
  // between them, which nobody can see in a flat picture.
  function bodyOf(wheels, had, size, away, eye) {
    if (!(wheels?.length > 1)) return [0, 0];
    if (had.body?.wheels !== wheels) had.body = { wheels, ...gapOf(wheels, had) };
    const low = had.body.low * size[1];
    return [low, Math.min(30, Math.max(0.7 * had.body.apart * size[0], (1.15 * away * low) / Math.max(0.1, eye - low)))];
  }
  // The same in shares of the picture. The gap is measured between the outermost wheels, in the middle one of all its columns.
  function gapOf(wheels, { cut, whole, alpha: { data, width, height } }) {
    const [W, H] = whole ?? [cut[2], cut[3]];
    const list = wheels.map((w) => ({ x: (w.x * W - cut[0]) / cut[2], y: (w.y * H - cut[1]) / cut[3], r: (w.r * H) / cut[3] })).sort((a, b) => a.x - b.x);
    const [a, b] = [list[0], list.at(-1)];
    const wide = (a.r * cut[3]) / cut[2]; // a wheel is as wide as it is high
    const foot = Math.max(...list.map((w) => w.y + w.r));
    const gaps = [];
    for (let x = Math.ceil((a.x + wide * 1.15) * width); x < (b.x - wide * 1.15) * width; x += 1) {
      let y = Math.min(height - 1, Math.round(foot * height) - 1);
      while (y > 0 && data[(y * width + x) * 4 + 3] < 128) y -= 1;
      gaps.push(foot - (y + 1) / height);
    }
    const found = gaps.sort((p, q) => p - q)[Math.floor(gaps.length / 2)] ?? 0.9 * a.r;
    return { low: Math.min(2 * a.r, Math.max(0.35 * a.r, found)), apart: b.x - a.x };
  }
  // A wheel turns exactly as far as it has rolled.
  function wheelsAt(list, wheels, { points, cut, whole }, thing, where, size) {
    const asset = plan.assets[thing.asset];
    const [W, H] = whole ?? [asset.width, asset.height];
    const rolls = thing.rolls ?? 0; // -1 turns them the other way
    for (let i = 0; i < WHEELS; i += 1) {
      const w = wheels[i];
      if (!w || !rolls) { list[i].set(0, 0, 0, 0); continue; }
      const r = (w.r * H) / cut[3]; // in heights of the texture
      list[i].set((w.x * W - cut[0]) / cut[2], (w.y * H - cut[1]) / cut[3], r, (where.rolled / (r * size[1])) * rolls * (thing.turn ? -1 : 1));
    }
    return points;
  }

  // The two outermost wheels of a drawing are seldom drawn equally low, and only the lowest point of the picture stands on the ground. Without this the other
  // one would hang in the air, with no shade below it. list: each wheel, how many metres to the right of the foot of the picture it stands, how high above it,
  // and how large it is. level: how high the ground lies at that foot, and how much it rises for each metre to the right. Only out of the numbers, so it is the same
  // before the wheels are cut out to turn.
  function feetOf(wheels, { cut, whole }, size, pivot, flip) {
    if (!wheels?.length) return null;
    const [W, H] = whole ?? [cut[2], cut[3]];
    const list = wheels.slice(0, WHEELS).map((w) => ({
      x: ((w.x * W - cut[0]) / cut[2] - pivot[0]) * size[0] * flip,
      up: clamp(pivot[1] - ((w.y + w.r) * H - cut[1]) / cut[3], 0, 0.2) * size[1],
      r: ((w.r * H) / cut[3]) * size[1],
    }));
    const [a, b] = [list.reduce((p, q) => (q.x < p.x ? q : p)), list.reduce((p, q) => (q.x > p.x ? q : p))];
    const rises = b.x - a.x > 0.1 * size[0] ? (b.up - a.up) / (b.x - a.x) : 0;
    return { list, level: [a.up - rises * a.x, rises] };
  }

  // Where its eyes look, and how far they are closed. Somebody who is turned around has left and right the other way round in the picture.
  function lookingAt(u, { eyes, points }, thing, t) {
    const acts = thing.eyes;
    u.eyeSize.value.set(0, 1);
    if (!eyes?.texture || !acts) return;
    const now = eyesAtTime(thing.turn ? { ...acts, keys: acts.keys?.map((k) => (k.x === undefined ? k : { ...k, x: -k.x })) } : acts, eyes.list, t, { aspect: points[0] / points[1], seed: seedOf(thing.id) });
    if (!now.some((e) => e.on > 0 || e.lid > 0)) return;
    u.eyes.value = eyes.texture;
    u.eyeSize.value.set(eyes.size, eyes.list.length);
    for (let i = 0; i < MOST_EYES; i += 1) {
      const [eye, piece, e] = [eyes.list[i], eyes.pieces[i], now[i]];
      if (!eye) { u.eyeSpot.value[i].set(0, 0, 0, 0); u.eyeLid.value[i].set(0, 0, 0, 0); continue; }
      const { box, reach, line, thick } = piece;
      u.eyeSpot.value[i].set(eye.x, eye.y, piece.soft, e.on);
      u.eyeBox.value[i].set(box[0], box[1], 1 / box[2], 1 / box[3]);
      u.eyeIris.value[i].set(e.x, e.y, 1 / (reach[0] * (1 - 0.12 * e.side ** 2)), 1 / reach[1]);
      u.eyeLid.value[i].set(...line, e.lid);
      u.eyeMore.value[i].set(piece.span, thick * THREE.MathUtils.smoothstep(e.lid, 0, 0.12), 0.35 * e.lid * thick);
    }
  }

  // Who looks out of a car sees what is far away sharply, and the car right in front of the eyes a little softly, as every lens does. Each of the moments
  // that are averaged is seen from another spot of the lens, and a part of a point beside the others, which also makes every edge smooth. The place itself
  // is a picture and stays as sharp as it is.
  function lensAt(t) {
    const car = figures?.car ? carAt(plan, t) : null;
    if (!car || car.open > 12) return { wide: 0, sharp: 9 };
    const down = -(youOf(plan).body(t)?.look.pitch ?? 0) / RAD;
    return { wide: LENS * car.size * (1 - ease((down - 4) / 14)) * (1 - ease(car.open / 12)), sharp: 9 };
  }
  function seenThrough({ wide, sharp }, i, n) {
    const { elements: m } = camera.projectionMatrix;
    const [r, a] = [wide * Math.sqrt((i + 0.5) / n), i * 2.399963];
    const [dx, dy] = [r * Math.cos(a), r * Math.sin(a)];
    camera.position.add(V3(dx, dy, 0).applyQuaternion(camera.quaternion));
    m[8] -= (m[0] * dx) / sharp + ((((i + 0.5) / n + 0.25) % 1) - 0.5) * (2 / width);
    m[9] -= (m[5] * dy) / sharp + (((i * 0.618034 + 0.5) % 1) - 0.5) * (2 / height);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
  }

  // How much more light the eyes of the viewer let in right now, see dark.js. inCar: only from what is in their own car with them.
  function usedNow(t, inCar = false) {
    const shut = behindDoor(plan, t);
    const much = usedTo(plan, t) * (inCar ? shut : 1 - shut);
    if (!much) return 0;
    const [r, g, b] = lightNow(Math.round(backAt(t))).light.part(0, clamp(plan.view.horizon + 0.05, 0.1, 0.92), 1, 1);
    return BRIGHTER * much * duskOf(0.2126 * r + 0.7152 * g + 0.0722 * b);
  }

  // The viewer's own body as it is at a moment. state: from youOf(plan).body(t).
  const poseSelf = (state) => figures.body.set(state, youOf(plan).you, { at: youOf(plan).body, from: 0, to: plan.seconds });
  // Where their fingers and arms are then, for moments.js.
  function fingersAt(t) {
    poseSelf(youOf(plan).body(t));
    const { near } = figures.body;
    return [...near.right, ...near.left].map(([, end]) => ({ side: end.x, far: -end.z, above: end.y }));
  }

  // The average of several moments of one picture. into: where it goes. Without that, a single moment stays where it was drawn. Gives where it is.
  function average(t, { passes, shutter, fps, only, seed }, into = null) {
    const lens = passes > 1 ? lensAt(t) : null;
    const film = backAt(t); // one picture of it, also when the moments of this one reach into the next
    for (let i = 0; i < passes; i += 1) {
      const off = passes === 1 ? 0 : ((i + 0.5) / passes - 0.5) * shutter;
      const at = Math.max(0, t + off / fps);
      place(at, { only, seed, film: film < 0 ? film : film + off });
      if (lens) seenThrough(lens, i, passes);
      const alone = passing.bareSize.value.z > 0 || inGrass || (figures?.inGrass && around.mesh.visible) ? around.mesh.material : null;
      if (alone) {
        // The place first, by itself, and then the same picture of it behind everything.
        bare ??= new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
        own.told.value = 1;
        fill(alone, bare);
        own.told.value = 0;
        [passing.bare.value, again.uniforms.from.value, around.mesh.material] = [bare.texture, bare.texture, again];
      }
      renderer.setRenderTarget(one);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      if (alone) around.mesh.material = alone;
      if (passes === 1 && !into) return one;
      adding.uniforms.from.value = one.texture;
      adding.uniforms.share.value = 1 / passes;
      if (i === 0) { renderer.setRenderTarget(into ?? sum); renderer.clear(); }
      fill(adding, into ?? sum);
    }
    return into ?? sum;
  }
  // passes: how many moments of one picture are averaged, for the soft edge of what moves, and more of them while it moves quickly. shutter: how long it is
  // open, in parts of a picture.
  // only: 'things' without the background, 'place' without the things, 'bare' without shadows. Or the whole scene in two layers, so that somebody else, such as
  // a video AI, can make the first one anew and the own files stay as they are. 'you': everything but the own files, exactly as it is with them, so the
  // place, the viewer's body and their car, and what stands in front. 'files': the own files alone, see-through, with their shadows, and with holes where
  // something of the first layer is in front of them. Laid over it as amounts of light, they are the whole scene again. A layer doesn't get dark at its end.
  function draw(t, { passes = 1, shutter = 0.5, fps = 24, only = 'all', seed = Math.round(t * fps) % 997 } = {}) {
    if (!plan) return;
    // A quick picture is the average of more of them, see moments.js. A camera that goes along with a film is where that film is at the moment.
    const film = backAt(t);
    const eyes = film < 0 ? {} : { eyes: (at) => eyesOf(plan, at, film + (at - t) * fps) };
    const hands = isYou(plan) && figures?.body ? fingersAt : null;
    const how = { passes: momentsOf(plan, t, passes, shutter / fps, { aspect, ...eyes, hands }), shutter, fps, seed };
    let last = showing;
    if (only === 'files') {
      last = cutting;
      ['all', 'you', 'cut'].forEach((kind, i) => { layers[i] ??= target(); average(t, { ...how, only: kind }, layers[i]); });
      ['whole', 'without', 'there'].forEach((name, i) => { cutting.uniforms[name].value = layers[i].texture; });
    } else {
      showing.uniforms.from.value = average(t, { ...how, only }).texture;
      showing.uniforms.shown.value = only === 'all' ? shownAt(plan, t) : 1;
    }
    last.uniforms.used.value = usedNow(t);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    fill(last, null);
  }

  // The thing at a point of the picture, the nearest one first. x, y: from 0 to 1.
  function pick(x, y, t) {
    const found = plan.things.map((thing) => ({ thing, where: whereOf(plan, thing, t), box: frameOf(thing, t) })).filter(({ where, box: [bx, by, bw, bh] }) => where.seen > 0 && x >= bx && y >= by && x <= bx + bw && y <= by + bh)
      .sort((a, b) => a.where.far - b.where.far);
    const hit = found.find(({ thing, box: [bx, by, bw, bh] }) => {
      const { alpha } = loaded.get(thing.asset) ?? {};
      if (!alpha) return true;
      const u = clamp((x - bx) / bw);
      const at = Math.min(alpha.height - 1, Math.floor(((y - by) / bh) * alpha.height)) * alpha.width + Math.min(alpha.width - 1, Math.floor((flipOf(thing, t) < 0 ? 1 - u : u) * alpha.width));
      return alpha.data[at * 4 + 3] > 24;
    });
    return (hit ?? found[0])?.thing.id ?? null;
  }
  function resize(w, h) {
    if (w === width && h === height) return;
    [width, height] = [w, h];
    renderer.setSize(w, h, false);
    for (const x of [one, sum, glass, bare, ...layers]) x?.dispose();
    [one, sum, glass, bare, layers] = [target(figures?.size ? 4 : 0), target(), null, null, []];
    puddle.material.uniforms.size.value.set(w, h);
    jointed?.fit(h);
    aspect = plan?.aspect ?? w / h;
    if (plan) crop(plan.background);
  }
  function close() {
    for (const id of [...cards.keys()]) dropCard(id);
    for (const had of loaded.values()) drop(had);
    loaded.clear();
    for (const p of pieces.values()) { p.texture.dispose(); p.mesh.material.dispose(); }
    clean.texture?.dispose();
    back.texture?.dispose();
    back.frames?.close();
    for (const x of [...around.laid, nothing, own.nearer.none, nearer.stack, passing.none, masks.stack]) x?.dispose();
    figures?.close();
    jointed?.close();
    for (const d of dust.values()) d.close();
    stands.close();
    for (const x of [one, sum, glass, bare, ...layers]) x?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  // Until the graphics chip has really drawn what it was asked for. Its very first picture can take a second, because it gets everything ready for it then.
  async function drawn(most = 8000) {
    const gl = renderer.getContext();
    const asked = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!asked) return;
    gl.flush();
    for (const since = performance.now(); performance.now() - since < most && !gl.isContextLost() && gl.clientWaitSync(asked, 0, 0) === gl.TIMEOUT_EXPIRED;) await new Promise((r) => { setTimeout(r, 10); });
    gl.deleteSync(asked);
  }
  return {
    canvas, lay, set, ready, draw, drawn, pick, resize, close,
    get body() { return figures?.body ?? null; }, // the viewer's own, when they are in the scene themselves
    get car() { return figures?.car ?? null; }, // and their own car
    boxOf: (id, t) => { const thing = plan?.things.find((x) => x.id === id); return thing && loaded.has(thing.asset) ? frameOf(thing, t) : null; },
    groundAt: (x, y, t = 0) => toGroundFrom(plan.view, eyesOf(plan, t), x, y, aspect),
    footAt: (id, t) => { const thing = plan.things.find((x) => x.id === id); return thing && toPictureFrom(plan.view, eyesOf(plan, t), { ...whereOf(plan, thing, t), above: whereOf(plan, thing, t).ground ?? 0 }, aspect); },
    figureOf: (id) => figures?.of(id) ?? jointed?.of(id) ?? null, // a 3D figure itself, or a picture with joints, with what it can do in info
    get around() { return around.found ?? null; }, // how the place goes on beyond the picture
    guess: (view) => guessLight(back.facts.light, view),
    get horizon() { return back.facts?.horizon ?? null; },
    get size() { return back.size; },
    get plan() { return plan; },
    soon: (t, n) => { back.frames?.soon(backAt(t), n); if (back.frames) lookInto(backAt(t)).catch(() => {}); for (const x of plan?.things ?? []) loaded.get(x.asset)?.frames?.soon(frameAt(x, t), n); },
  };
}

export { focal };
