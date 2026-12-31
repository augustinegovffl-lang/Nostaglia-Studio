// Whoever stands in grass has some of it in front of their feet. The place alone, as it is seen right now, already shows these blades: a little further back,
// because nobody stood there when it was painted. So they are only left as they are, in front of the feet, and they are the same grass, as sharp, in the same
// light and in the same wind. When something is lifted out of them they stay behind.
//
// The lowest few centimetres are hidden altogether, as thick as grass is there. Above them only what is clearly brighter than what is around it counts as a
// blade, and the higher up, the brighter it has to be, so each of them ends in a point. The same goes for stones.
//
// It goes into the shaders of flat pictures (engine.js) and of 3D files (figures.js), behind the one of wind.js. The viewer's own shoes are seen from above and
// have their own way, see in-the-grass.js.
export const BLADES = `
  float bladeLight(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
  // here: the place alone, and in its alpha how much of the ground is grass. size: of it, in points. at: the spot in the world. up: metres above the ground
  // there. tall: how high the grass is. only: 1 when nothing but grass counts, and no stones. dark: how dark its own shadow is.
  // Gives how much of this point they hide, how much light is left for them, and how much for what is behind them.
  vec3 bladesAt(sampler2D here, vec2 size, vec3 at, float up, float tall, float only, float dark) {
    float metre = max(1e-5, length(vec2(dFdx(up), dFdy(up)))); // so much of the world is one point of the picture
    float k = up / (tall * (1. + .2 * blowCloud(at.xz * 13.) + .12 * blowCloud(at.xz * 41. + 5.3))); // no two tufts are as high as each other
    vec4 grass = textureLod(here, gl_FragCoord.xy / size, max(0., log2(size.y / 1920.)));
    float usual = bladeLight(textureLod(here, gl_FragCoord.xy / size, clamp(log2(.06 / metre), 2., 8.)).rgb);
    float blade = clamp((bladeLight(grass.rgb) - usual) / (usual * .8 + .003), -1., 1.);
    float line = mix(-1.25, -.05, smoothstep(.2, .5, k)) + 1.3 * pow(clamp((k - .45) / .55, 0., 1.), 1.5);
    float grows = mix(1., smoothstep(.08, .3, grass.a), only);
    // It throws its shadow towards the viewer in the evening, so they are in it, their tips the least. And little light gets down between them.
    return vec3(smoothstep(line - .2, line + .2, blade) * step(k, 1.) * grows, 1. - dark * (1. - .55 * clamp(k, 0., 1.)), mix(1., mix(.4, 1., smoothstep(0., 1.1, max(0., k))), grows));
  }
`;
