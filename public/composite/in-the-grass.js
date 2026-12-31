// The viewer's own shoes stand in the grass and not on it. What grows around a shoe leans over the edge of its sole, and the picture of the place already shows
// these blades: they go on below the shoe, because nobody was standing there when it was painted. So close to the edge the bright ones among them are drawn over
// the shoe again, a little dimmer, because it is dark right there. The further in, the brighter a blade has to be, so each of them ends in a point. It is the
// same grass, as sharp, in the same light and in the same wind, and there is nothing that has to fit.
//
// bare: the place alone as it is seen right now, and in its alpha how much of the ground is grass, see engine.js. A road has none, so nothing changes there.
import * as THREE from 'three';

const DEEP = 0.034; // metres that the longest blades come in over the edge
const LIFTED = 0.045; // so high above the ground a shoe is out of them

// materials: of the shoes. Their shapes know how far each point is from the edge of the sole (rim), see shoe.js. size: of the body, 1 is as it was made.
export function inTheGrass(materials, { size }) {
  const u = { gMuch: { value: 0 }, gSize: { value: size } };
  for (const material of materials) {
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, r) => {
      before?.call(material, shader, r);
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float rim;\nuniform float gSize;\nvarying vec4 gAt;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec3 gw = (modelMatrix * vec4(transformed, 1.)).xyz; gAt = vec4(gw.x, -gw.z, gw.y - position.y * gSize, rim * gSize); }');
      // Behind everything else, also behind the light of the place, because the blades already have it.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D cBare;\nuniform float gMuch;\nvarying vec4 gAt; // where it is on the ground, how far it is lifted, and how far from the edge\nfloat gBright(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }\nfloat gDice(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\nfloat gCloud(vec2 p) { vec2 i = floor(p), f = fract(p), k = f * f * (3. - 2. * f); return mix(mix(gDice(i), gDice(i + vec2(1., 0.)), k.x), mix(gDice(i + vec2(0., 1.)), gDice(i + 1.), k.x), k.y) * 2. - 1.; }')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          if (gMuch > 0.) {
            vec2 gHas = vec2(textureSize(cBare, 0)), gHere = gl_FragCoord.xy / gHas;
            float gLod = log2(gHas.y / 1920.);
            vec4 gGround = textureLod(cBare, gHere, max(0., gLod));
            // Brighter than what is right around it, and also than the meadow as a whole: a dim one would only be a notch in a light shoe.
            float gUsual = max(gBright(textureLod(cBare, gHere, max(0., gLod + 4.)).rgb), 1.15 * gBright(textureLod(cBare, gHere, max(0., gLod + 7.)).rgb));
            float gBlade = clamp((gBright(gGround.rgb) - gUsual) / (gUsual * .8 + .003), -1., 1.);
            float gIn = gAt.w / (${DEEP} * (.65 + .35 * gCloud(gAt.xy * 42.))) + max(0., gAt.z) / ${LIFTED};
            float gGrass = gMuch * smoothstep(.08, .3, gGround.a);
            gl_FragColor.rgb *= 1. - .55 * gGrass * exp(-2.2 * gIn); // little light gets down between them
            float gLine = mix(.06, 1.2, gIn);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, gGround.rgb * .8, smoothstep(gLine - .22, gLine + .22, gBlade) * step(gIn, 1.) * gGrass);
          }`);
    };
  }
  return {
    // much: from 0 to 1. The picture of the place itself (cBare) comes with everything else that a figure knows about it, see dress in figures.js.
    show(much) { u.gMuch.value = much; },
  };
}
