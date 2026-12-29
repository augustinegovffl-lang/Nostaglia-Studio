// three.js makes the soft edge of a shadow out of five looks at it, turned by an angle that depends on the place on the screen. In a wide, soft
// shadow that leaves a fine, regular pattern of dots, on a nose or on a cheek, and the colours of the paintings make it stronger. With twelve
// looks it is gone. chunk: the part of the shaders of three.js that reads the shadows, shadowmap_pars_fragment. If three.js does it in another
// way one day, it stays as it is.
const LOOKS = 12;
const FIVE = /shadow = \(\s*(?:texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \) \)[\s+]*){5}\) \* 0\.2;/;
export const softer = (chunk) => chunk.replace(FIVE, `shadow = 0.0;
			for ( int look = 0; look < ${LOOKS}; look ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( look, ${LOOKS}, phi ) * radius, shadowCoord.z ) );
			shadow /= ${LOOKS}.0;`);
