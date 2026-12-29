// Where everything that is seen at one moment was in the picture of another one, a moment before or after. The stage knows that exactly, also
// of a hand that crosses the view in a tenth of a second. The pictures between those of a film are drawn with it, see scripts/smooth_clip.py.
//
// It is a picture too: every point has the way to the right and the way down as its colour, in eighths of a point and 2048 more, twelve bits
// each. The first eight are the red, the next four and the first four of the other are the green, and the rest is the blue. What was hidden
// at the other moment, or outside the picture, is black.
import * as THREE from 'three';

// blind: only to see what is in front of what.
const glsl = ({ moves = false, before = '', bend = '', blind = false } = {}) => ({
  vertexShader: `
    #include <common>
    #include <skinning_pars_vertex>
    ${moves ? 'attribute vec3 was;' : ''}
    uniform mat4 view;
    varying vec4 there;
    ${before}
    void main() {
      #include <skinbase_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      ${bend}
      #include <project_vertex>
      ${moves ? 'there = view * vec4(was, 1.);' : `
      vec4 still = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        still = instanceMatrix * still;
      #endif
      there = view * modelMatrix * still;`}
    }
  `,
  fragmentShader: blind ? 'void main() { gl_FragColor = vec4(1.); }' : `
    uniform sampler2D deep;
    uniform float near, far;
    varying vec4 there;
    void main() {
      gl_FragColor = vec4(0., 0., 0., 1.);
      if (there.w < near) return;
      ivec2 size = textureSize(deep, 0);
      vec2 at = (there.xy / there.w * .5 + .5) * vec2(size);
      if (at.x < 0. || at.y < 0. || at.x > float(size.x) || at.y > float(size.y)) return;
      // How far something else stood in front of it, asked of the four points around it.
      float over = 1e6;
      for (int i = 0; i < 4; i++) {
        float d = texelFetch(deep, clamp(ivec2(floor(at - .5)) + ivec2(i & 1, i >> 1), ivec2(0), size - 1), 0).r;
        over = min(over, there.w - near * far / (far - d * (far - near)));
      }
      if (over > .004 + there.w * .004) return;
      ivec2 way = clamp(ivec2(floor((at - gl_FragCoord.xy) * vec2(8., -8.) + .5)) + 2048, 1, 4095);
      gl_FragColor.rgb = vec3(way.x >> 4, ((way.x & 15) << 4) | (way.y >> 8), way.y & 255) / 255.;
    }
  `,
});

// The same as makePaint in paint.js gets, and what both need to know about the stage.
export function makeWays({ r, scene, camera, put, clear, land, whose, isThere, only }) {
  const was = new Map(); // where every point of a mesh was at the other moment
  const dressed = new Map(); // the geometry of a mesh with these places
  const uniforms = { view: { value: new THREE.Matrix4() }, deep: { value: null }, near: { value: 0 }, far: { value: 0 } };
  const material = (how, more = {}) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uniforms, ...more }, ...glsl(how) });
  const wind = { before: land.wind.words, bend: land.wind.bend };
  const materials = { things: material({ moves: true }), land: material(), grass: material(wind, land.wind.uniforms) };
  const blind = { land: material({ blind: true }), grass: material({ ...wind, blind: true }, land.wind.uniforms) };
  let target = null; // how far away everything was at the other moment

  function bring(t) {
    put(t);
    scene.updateMatrixWorld(true);
    camera.clearViewOffset();
    camera.updateMatrixWorld();
  }
  const v = new THREE.Vector3();
  function remember(mesh) {
    const n = mesh.geometry.attributes.position.count;
    if (was.get(mesh)?.count !== n) was.set(mesh, new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const places = was.get(mesh);
    // What wasn't there, like the inside of a closed mouth, was in the eyes themselves, where nothing is seen.
    const there = isThere(mesh);
    for (let i = 0; i < n; i += 1) (there ? mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld) : v.copy(camera.position)).toArray(places.array, i * 3);
    places.needsUpdate = true;
  }
  // The mouth is a new geometry for every face, so it is looked at each time.
  function withPlaces(mesh) {
    const [g, places, old] = [mesh.geometry, was.get(mesh), dressed.get(mesh)];
    if (old?.of === g && old.made.attributes.was === places) return old.made;
    old?.made.dispose();
    const made = new THREE.BufferGeometry();
    made.setIndex(g.index);
    for (const name of ['position', 'skinIndex', 'skinWeight']) if (g.attributes[name]) made.setAttribute(name, g.attributes[name]);
    made.setAttribute('was', places);
    dressed.set(mesh, { of: g, made });
    return made;
  }

  const dress = (set, mesh, made) => set(mesh, 'material', Array.isArray(mesh.material) ? mesh.material.map(() => made) : made);

  return function draw(t, other) {
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    if (target?.width !== size.x || target.height !== size.y) {
      target?.depthTexture.dispose();
      target?.dispose();
      target = new THREE.WebGLRenderTarget(size.x, size.y, { depthBuffer: true });
      target.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
      uniforms.deep.value = target.depthTexture;
    }
    bring(other);
    uniforms.view.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    Object.assign(uniforms.near, { value: camera.near });
    Object.assign(uniforms.far, { value: camera.far });
    only((set) => {
      for (const [mesh, name] of whose()) {
        if (clear([mesh.material].flat()[0])) { set(mesh, 'visible', false); continue; }
        if (name !== 'land') remember(mesh);
        dress(set, mesh, mesh.name === 'grass' ? blind.grass : blind.land);
      }
      r.setRenderTarget(target);
      r.clear();
      r.render(scene, camera);
      r.setRenderTarget(null);
    });
    bring(t);
    only((set) => {
      for (const [mesh, name] of whose()) {
        if (mesh !== land.dome && clear([mesh.material].flat()[0])) { set(mesh, 'visible', false); continue; }
        dress(set, mesh, name !== 'land' ? materials.things : mesh.name === 'grass' ? materials.grass : materials.land);
        if (name !== 'land') set(mesh, 'geometry', withPlaces(mesh));
      }
      set(land.dome, 'visible', true); // the sky is so far away that it only turns
      r.setClearColor(0, 1);
      r.clear();
      r.render(scene, camera);
    });
  };
}
