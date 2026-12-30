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
// painted in the light of the place, so nothing is done to it here.
import * as THREE from 'three';

const VERTEX = 'varying vec2 at; void main() { at = vec2(position.x + .5, .5 - position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const flat = new THREE.PlaneGeometry(1, 1);

// load, texture: how a picture is fetched and given to the graphics chip. colour: the shader's toLight().
export function standsIn(scene, { load, texture, colour }) {
  const here = new Map(); // address of its picture -> { mesh, x }
  const put = ({ mesh, x }) => {
    mesh.position.set(x.side, (x.low ?? 0) + x.tall / 2, -x.far);
    mesh.scale.set(x.wide, x.tall, 1);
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
            uniforms: { picture: { value: texture(image, { premultiply: true }) } },
            vertexShader: VERTEX,
            fragmentShader: `
              precision highp float;
              ${colour}
              uniform sampler2D picture;
              varying vec2 at;
              void main() {
                vec4 p = texture2D(picture, at);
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
      for (const [url, { mesh }] of here) {
        mesh.visible = visible;
        mesh.renderOrder = order(url);
        mesh.rotation.y = Math.atan2(eyes.x - mesh.position.x, eyes.z - mesh.position.z);
        mesh.material.blendSrc = cuts ? THREE.ZeroFactor : THREE.OneFactor;
      }
    },
    close() { for (const url of [...here.keys()]) drop(url); },
  };
}
