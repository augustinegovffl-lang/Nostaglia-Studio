// What stands at a place and reaches up in front of what is far away, like a bush beside the road. Painted into a picture of the place it only fits for
// whoever stands where it was painted: such a picture is laid onto the ground and onto the distance, so from everywhere else its foot and its top slide
// apart, and it leans over. So it has a picture of its own with nothing around it, and it stands where it stands:
//
//   { file, side, far, low, wide, tall }
//     side, far   where, in metres, as for everything else in a scene
//     low         how high the lower edge of its picture is above the ground, usually a little below it
//     wide, tall  how large its whole picture is, in metres
//
// It always shows its front to the viewer, as the pictures do that somebody brought along, and whoever goes past behind it is hidden by it. Its picture was
// painted in the light of the place, so nothing is done to that here. When there is a wind in the grass, it goes through its leaves as well.
import * as THREE from 'three';
import { GUSTS } from './wind.js';

const VERTEX = 'varying vec2 at; void main() { at = vec2(position.x + .5, .5 - position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const flat = new THREE.PlaneGeometry(1, 1);
// Where a leaf has come from. The foot stays where it is, and the higher something is, the further it goes: up to about three centimetres at the very top of
// something as high as a bush. It leans with the same gusts as the grass around it, only slower, one branch a little before the other, and every leaf trembles
// in its own time. As with the grass, everything is where it was painted at the first moment of a film.
const SWUNG = `
  ${GUSTS}
  uniform vec4 card; // where it stands, to the right and ahead, how wide its picture is, and how high
  uniform vec3 side; // which way is to the right on it, as seen by the viewer, in the same two directions, and how high its lower edge is
  vec2 swung(vec2 m, float high, float t) {
    float gust = blowGust(vec2(dot(card.xy, windAlong), dot(card.xy, windAcross)), t), branch = .5 * blowCloud(m * .9 + card.xy), leaves = .4 * blowCloud(m * 12.);
    float slow = sin(6.2831853 * (.43 * t + branch)), quick = sin(6.2831853 * (.81 * t + 1.7 * branch + .2));
    float lean = gust * (.7 + .4 * slow) * dot(side.xy, windAlong) + (.35 + .5 * gust) * (.55 * slow + .25 * quick);
    vec2 trembles = vec2(sin(6.2831853 * (2.3 * t + leaves)), sin(6.2831853 * (1.9 * t + 1.3 * leaves + .3)));
    return .03 * pow(high, 1.5) * vec2(lean, 0.) + .005 * smoothstep(0., .3, high) * (.3 + .7 * gust) * trembles;
  }
  vec2 cameFrom(vec2 at) {
    vec2 m = vec2((at.x - .5) * card.z, (1. - at.y) * card.w + side.z);
    float high = clamp(m.y / max(.3, card.w + side.z), 0., 1.);
    if (wind.x <= 0. || high <= 0.) return at;
    vec2 by = wind.x * (swung(m, high, wind.y) - swung(m, high, 0.));
    return at - vec2(by.x, -by.y) / card.zw;
  }
`;

// load, texture: how a picture is fetched and given to the graphics chip. colour: the shader's toLight(). wind: the wind of the place, see wind.js.
export function standsIn(scene, { load, texture, colour, wind }) {
  const here = new Map(); // address of its picture -> { mesh, x }
  const put = ({ mesh, x }) => {
    mesh.position.set(x.side, (x.low ?? 0) + x.tall / 2, -x.far);
    mesh.scale.set(x.wide, x.tall, 1);
    mesh.material.uniforms.card.value.set(x.side, x.far, x.wide, x.tall);
  };
  const drop = (url) => {
    const { mesh } = here.get(url);
    scene.remove(mesh);
    mesh.material.uniforms.picture.value.dispose();
    mesh.material.dispose();
    here.delete(url);
  };
  return {
    async lay(list) {
      for (const url of [...here.keys()]) if (!list.some((x) => x.url === url)) drop(url);
      for (const x of list) {
        if (!here.has(x.url)) {
          const image = await load(x.url);
          const material = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            uniforms: { picture: { value: texture(image, { premultiply: true }) }, wind, card: { value: new THREE.Vector4() }, side: { value: new THREE.Vector3() } },
            vertexShader: VERTEX,
            fragmentShader: `
              precision highp float;
              ${colour}
              uniform sampler2D picture;
              varying vec2 at;
              ${SWUNG}
              void main() {
                vec4 p = texture2D(picture, cameFrom(at));
                if (p.a < .003) discard;
                gl_FragColor = vec4(toLight(p.rgb / p.a) * p.a, p.a);
              }
            `,
          });
          const mesh = new THREE.Mesh(flat, material);
          mesh.frustumCulled = false;
          scene.add(mesh);
          here.set(x.url, { mesh, x });
        }
        const one = here.get(x.url);
        one.x = x;
        put(one);
      }
    },
    // eyes: where the viewer is, in the axes of the drawing. order: in which order it is drawn, see rank in engine.js. cuts: it only takes away what it hides,
    // for a picture of the things alone.
    show(eyes, { order, visible = true, cuts = false }) {
      for (const [url, { mesh, x }] of here) {
        mesh.visible = visible;
        mesh.renderOrder = order(url);
        mesh.rotation.y = Math.atan2(eyes.x - mesh.position.x, eyes.z - mesh.position.z);
        mesh.material.uniforms.side.value.set(Math.cos(mesh.rotation.y), Math.sin(mesh.rotation.y), x.low ?? 0);
        mesh.material.blendSrc = cuts ? THREE.ZeroFactor : THREE.OneFactor;
      }
    },
    close() { for (const url of [...here.keys()]) drop(url); },
  };
}
