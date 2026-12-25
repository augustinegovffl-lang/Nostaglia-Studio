// The film light. Every finished frame is the average of several complete drawings of the scene.
// Each drawing has its own tiny camera shift (smooth edges), lens position (soft background),
// moment (motion blur), sun position (soft shadow edges) and one light from a random part of the sky.
// Averaged, those sky lights give the soft shading in corners and under feet that games leave out.
// The averaging idea comes from krisuuu2/code-animation-skill (MIT licence); the sky light and moods are ours.
import * as THREE from 'three';
import { clamp, mix } from './kit.js';

const halton = (i, b) => {
  let f = 1;
  let r = 0;
  let n = i + 1;
  while (n > 0) {
    f /= b;
    r += f * (n % b);
    n = Math.floor(n / b);
  }
  return r;
};
const rgb = (hex) => new THREE.Color(hex);

// ---------- Moods: the light of a place. sun: [where from], sky: how much soft light, and so on ----------
export const MOODS = {
  day: {
    sun: { from: [-0.55, 0.8, 0.5], tint: '#fff1d6', power: 3.6, soft: 0.03 },
    sky: { top: '#6fb2f2', low: '#dfeefb', power: 1.35 },
    ground: { tint: '#b9a78c', power: 0.42 },
    view: { top: '#2f86dc', low: '#bfe3fa', haze: '#c4e0f5', far: [95, 420] },
    grade: { exposure: 0.8, tint: [1.02, 1, 0.98], sat: 1.14, contrast: 1.06 },
    stars: 0,
    lamps: 0,
  },
  morning: {
    sun: { from: [0.8, 0.46, 0.45], tint: '#ffd9a0', power: 3.7, soft: 0.035 },
    sky: { top: '#7fb4ea', low: '#ffe6c8', power: 1.15 },
    ground: { tint: '#c9a27c', power: 0.4 },
    view: { top: '#4a96dd', low: '#ffe9cf', haze: '#f3e2cd', far: [85, 400] },
    grade: { exposure: 0.84, tint: [1.04, 1, 0.95], sat: 1.12, contrast: 1.07 },
    stars: 0,
    lamps: 0,
  },
  golden: {
    sun: { from: [-0.86, 0.3, 0.3], tint: '#ffb060', power: 4.4, soft: 0.04 },
    sky: { top: '#7f9fdc', low: '#ffc89a', power: 1.0 },
    ground: { tint: '#b98a68', power: 0.38 },
    view: { top: '#4f7ed0', low: '#ffc995', haze: '#eebf98', far: [80, 420] },
    grade: { exposure: 0.84, tint: [1.03, 0.99, 0.95], sat: 1.14, contrast: 1.1 },
    stars: 0,
    lamps: 0.5,
  },
  dusk: {
    sun: { from: [-0.8, 0.26, -0.45], tint: '#ff9a6a', power: 1.5, soft: 0.06 },
    sky: { top: '#4a5fb4', low: '#d98fa4', power: 0.62 },
    ground: { tint: '#5a4a78', power: 0.24 },
    view: { top: '#22306f', low: '#f0977a', haze: '#9a7a98', far: [60, 330] },
    grade: { exposure: 0.98, tint: [1.02, 0.98, 1.04], sat: 1.16, contrast: 1.1 },
    stars: 0.5,
    lamps: 1,
  },
  night: {
    sun: { from: [0.55, 0.62, 0.5], tint: '#a9c4ff', power: 1.5, soft: 0.04 },
    sky: { top: '#5468a8', low: '#6f7fae', power: 0.42 },
    ground: { tint: '#3a4468', power: 0.22 },
    view: { top: '#0b1230', low: '#34466f', haze: '#2a3a60', far: [60, 330] },
    grade: { exposure: 1.06, tint: [0.99, 1, 1.02], sat: 1.12, contrast: 1.08 },
    stars: 1,
    lamps: 1,
  },
  rain: {
    sun: { from: [-0.3, 0.9, 0.35], tint: '#cfdcec', power: 0.9, soft: 0.16 },
    sky: { top: '#8a9cb2', low: '#b9c6d4', power: 1.25 },
    ground: { tint: '#6b7484', power: 0.32 },
    view: { top: '#6f8298', low: '#b4c2cf', haze: '#a9b8c6', far: [22, 150] },
    grade: { exposure: 0.86, tint: [0.96, 1, 1.04], sat: 0.98, contrast: 1.05 },
    stars: 0,
    lamps: 0.8,
  },
  snow: {
    sun: { from: [-0.4, 0.74, 0.5], tint: '#e9f0ff', power: 1.25, soft: 0.14 },
    sky: { top: '#9db4d2', low: '#dbe6f2', power: 1.05 },
    ground: { tint: '#c3d1e4', power: 0.42 },
    view: { top: '#7f97b6', low: '#cfdbe8', haze: '#c2cfde', far: [32, 210] },
    grade: { exposure: 0.74, tint: [0.98, 1, 1.03], sat: 1.12, contrast: 1.08 },
    stars: 0,
    lamps: 0.8,
  },
  room: {
    sun: { from: [-0.5, 0.72, 0.62], tint: '#ffe6c0', power: 2.5, soft: 0.06 },
    sky: { top: '#fff2dd', low: '#ffe9d0', power: 1.25 },
    ground: { tint: '#b48a66', power: 0.42 },
    view: { top: '#8cc4f2', low: '#dff0fb', haze: '#e9e2d6', far: [60, 300] },
    grade: { exposure: 0.78, tint: [1.03, 1, 0.97], sat: 1.1, contrast: 1.06 },
    stars: 0,
    lamps: 0.4,
  },
  // A room after dark: the lamps do the work and the corners stay dim.
  evening: {
    sun: { from: [-0.35, 0.86, 0.42], tint: '#ffc583', power: 1.9, soft: 0.1 },
    sky: { top: '#ffd9a8', low: '#c98f72', power: 0.5 },
    ground: { tint: '#8a5a48', power: 0.3 },
    view: { top: '#0b1230', low: '#34466f', haze: '#2a2440', far: [60, 300] },
    grade: { exposure: 0.92, tint: [1.03, 0.99, 0.97], sat: 1.14, contrast: 1.1 },
    stars: 1,
    lamps: 1,
  },
  club: {
    sun: { from: [0.3, 0.85, -0.4], tint: '#7a5cff', power: 0.5, soft: 0.05 },
    sky: { top: '#3a2a80', low: '#5a2a78', power: 0.3 },
    ground: { tint: '#3a1f56', power: 0.18 },
    view: { top: '#0c0720', low: '#1e1040', haze: '#24124a', far: [20, 90] },
    grade: { exposure: 1.1, tint: [1.02, 0.97, 1.06], sat: 1.22, contrast: 1.1 },
    stars: 0,
    lamps: 1,
  },
};

// A beam of light in the air, for a cone that hangs down from its lamp. It is brightest in its middle and near the
// lamp, and fades out before the ground.
export const softBeam = (tint, long, power = 0) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { tint: { value: new THREE.Color(tint) }, power: { value: power }, far: { value: long } },
    vertexShader: `
      varying float down;
      varying vec3 n, v;
      uniform float far;
      void main() {
        down = -position.y / far;
        vec4 p = modelViewMatrix * vec4(position, 1.);
        n = normalize(normalMatrix * normal);
        v = normalize(-p.xyz);
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying float down;
      varying vec3 n, v;
      uniform vec3 tint;
      uniform float power;
      void main() {
        float side = abs(dot(normalize(n), normalize(v)));
        float a = pow(side, 2.6) * pow(max(1. - down, 0.), 1.7);
        gl_FragColor = vec4(tint * a * power, 1.);
      }
    `,
  });

const VS = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

export function createFilm(canvas, { width = 1080, height = 1920, sunMap = 2048, skyMap = 1024 } = {}) {
  let [W, H] = [width, height];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const target = (w, h, type, more = {}) =>
    new THREE.WebGLRenderTarget(w, h, {
      type,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      ...more,
    });
  // Adding up many drawings needs fine colour steps. A computer that can't do that gets coarser ones, which look almost the same.
  const fine = ['EXT_color_buffer_float', 'EXT_float_blend', 'OES_texture_float_linear'].every((name) => renderer.extensions.has(name));
  let pass;
  let sum;
  let soft;
  const LEVELS = 5;
  let down = [];
  let up = [];
  function sizes() {
    for (const t of [pass, sum, soft, ...down, ...up]) t?.dispose();
    pass = target(W, H, THREE.HalfFloatType, { depthBuffer: true });
    pass.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    sum = target(W, H, fine ? THREE.FloatType : THREE.HalfFloatType);
    soft = target(W, H, THREE.HalfFloatType);
    down = [];
    up = [];
    for (let i = 0; i < LEVELS; i += 1) {
      const [w, h] = [Math.max(2, W >> (i + 2)), Math.max(2, H >> (i + 2))];
      down.push(target(w, h, THREE.HalfFloatType));
      up.push(target(w, h, THREE.HalfFloatType));
    }
  }
  sizes();

  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const flatScene = new THREE.Scene();
  flatScene.add(quad);
  const stamp = (material, to) => {
    quad.material = material;
    const was = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(to);
    renderer.render(flatScene, flat);
    renderer.autoClear = was;
  };
  const shader = (fs, uniforms, more = {}) =>
    new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: `precision highp float; varying vec2 vUv;\n${fs}`,
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      ...more,
    });
  const tex = () => ({ value: null });
  const px = () => ({ value: new THREE.Vector2() });
  const adder = shader(
    `
      uniform sampler2D t;
      uniform float k;
      void main() {
        vec3 c = texture2D(t, vUv).rgb;
        if (!(c.r < 1e5 && c.g < 1e5 && c.b < 1e5)) c = vec3(0.);
        gl_FragColor = vec4(min(c, vec3(24.)) * k, 1.);
      }
    `,
    { t: tex(), k: { value: 1 } },
    {
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquation: THREE.AddEquation,
      transparent: true,
    },
  );
  // Fills the gaps between the lens positions, so a soft background has no ghost edges.
  const filler = shader(
    `
      uniform sampler2D t, d;
      uniform vec2 px;
      uniform float near, far, focus, blur, most;
      float z(vec2 u) {
        float v = texture2D(d, u).r;
        return near*far / (far - v*(far-near));
      }
      float coc(vec2 u) {
        float a = z(u);
        return clamp(abs(a - focus) / a * blur, 0., most);
      }
      void main() {
        float c0 = coc(vUv);
        vec3 s = texture2D(t, vUv).rgb;
        if (c0 < .6) {
          gl_FragColor = vec4(s, 1.);
          return;
        }
        float w = 1.;
        float z0 = z(vUv);
        for (int i = 0; i < 16; i++) {
          float a = float(i)*2.39996 + 0.7;
          float r = sqrt((float(i)+.5)/16.) * c0;
          vec2 u = vUv + vec2(cos(a), sin(a))*r*px;
          float c = coc(u);
          float k = z(u) > z0 - .4 ? 1. : smoothstep(r*.6, r, c);
          s += texture2D(t, u).rgb * k;
          w += k;
        }
        gl_FragColor = vec4(s / w, 1.);
      }
    `,
    {
      t: tex(),
      d: tex(),
      px: px(),
      near: { value: 0.1 },
      far: { value: 1000 },
      focus: { value: 10 },
      blur: { value: 0 },
      most: { value: 12 },
    },
  );
  const smaller = shader(
    `
      uniform sampler2D t;
      uniform vec2 px;
      uniform float thr;
      void main() {
        vec3 s = vec3(0.);
        for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
          vec3 c = texture2D(t, vUv + vec2(x,y)*px).rgb;
          float w = (x==0?2.:1.)*(y==0?2.:1.);
          if (thr > 0.) {
            float l = max(c.r, max(c.g, c.b));
            c *= max(l - thr, 0.) / max(l, 1e-4);
          }
          s += c*w;
        }
        gl_FragColor = vec4(s/16., 1.);
      }
    `,
    { t: tex(), px: px(), thr: { value: 0 } },
  );
  const larger = shader(
    `
      uniform sampler2D a, b;
      uniform vec2 px;
      uniform float r;
      void main() {
        vec3 s = vec3(0.);
        for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
          float w = (x==0?2.:1.)*(y==0?2.:1.);
          s += texture2D(b, vUv + vec2(x,y)*px).rgb*w;
        }
        gl_FragColor = vec4(texture2D(a, vUv).rgb + s/16.*r, 1.);
      }
    `,
    { a: tex(), b: tex(), px: px(), r: { value: 1 } },
  );
  // The film curve works half on each colour and half on the brightness, so toy colours stay bright without burning out.
  const finish = shader(
    `
      uniform sampler2D t, b;
      uniform float exposure, bloom, sat, contrast, vig, grain, seed, fade, flash;
      uniform vec3 tint;
      vec3 film(vec3 v) {
        v *= .74;
        return clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14), 0., 1.);
      }
      float h(vec2 p) {
        vec3 q = fract(vec3(p.xyx)*.1031);
        q += dot(q, q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      void main() {
        vec2 d = vUv-.5;
        vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb*bloom;
        c *= exposure*tint;
        c *= 1. - vig*smoothstep(.3, .95, length(d*vec2(.85,1.05)))*1.3;
        float l = max(dot(c, vec3(.2126,.7152,.0722)), 1e-5);
        vec3 each = film(c);
        vec3 kept = c * (film(vec3(l)).r / l);
        float over = max(kept.r, max(kept.g, kept.b));
        kept = mix(kept, vec3(min(over, 1.)), smoothstep(.9, 2.2, over)*.65);
        c = mix(each, clamp(kept, 0., 1.), .5);
        c = mix(c*12.92, 1.055*pow(max(c, 1e-6), vec3(1./2.4))-.055, step(.0031308, c));
        c = mix(vec3(dot(c, vec3(.2126,.7152,.0722))), c, sat);
        c = (c-.5)*contrast+.5;
        c = mix(c, vec3(1.), flash);
        c *= 1. - fade;
        c += (h(gl_FragCoord.xy+seed*17.)+h(gl_FragCoord.xy*1.3+seed*31.)-1.)*grain;
        gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
      }
    `,
    {
      t: tex(),
      b: tex(),
      exposure: { value: 1 },
      bloom: { value: 0.5 },
      sat: { value: 1 },
      contrast: { value: 1 },
      vig: { value: 0.2 },
      grain: { value: 0.012 },
      seed: { value: 0 },
      fade: { value: 0 },
      flash: { value: 0 },
      tint: { value: new THREE.Vector3(1, 1, 1) },
    },
  );

  // draw(t, { scene, camera, update, lights, passes, shutter, aperture, focus, grade })
  function draw(t, { scene, camera, update, lights, passes = 16, shutter = 1 / 60, aperture = 0, focus = 10, grade = {} }) {
    renderer.setRenderTarget(sum);
    renderer.setClearColor(0, 1);
    renderer.clear();
    const depthOf = typeof focus === 'function' ? focus : () => focus;
    for (let i = 0; i < passes; i += 1) {
      const h = [halton(i, 2), halton(i, 3), halton(i, 5), halton(i, 7)];
      // The pass in the middle of the shutter comes last, because its depth is used for the soft background.
      const moment = passes > 1 ? (((i + 1) * 0.618034) % 1) - 0.5 : 0;
      if (i === 0 || shutter) update(t + (i === passes - 1 ? 0 : moment * shutter));
      lights?.jitter(i, passes, h);
      camera.aspect = W / H;
      camera.setViewOffset(W, H, passes > 1 ? h[0] - 0.5 : 0, passes > 1 ? h[1] - 0.5 : 0, W, H);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      if (aperture && passes > 1) {
        // move over the lens, but keep the sharp distance in place
        const f = depthOf();
        const a = Math.PI * 2 * h[2];
        const r = Math.sqrt(h[3]) * aperture;
        const [dx, dy] = [Math.cos(a) * r, Math.sin(a) * r];
        const e = camera.projectionMatrix.elements;
        e[8] -= (dx * e[0]) / f;
        e[9] -= (dy * e[5]) / f;
        e[12] -= dx * e[0];
        e[13] -= dy * e[5];
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      renderer.setRenderTarget(pass);
      renderer.render(scene, camera);
      adder.uniforms.t.value = pass.texture;
      adder.uniforms.k.value = 1 / passes;
      stamp(adder, sum);
    }
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    let picture = sum;
    if (aperture) {
      const f = depthOf();
      const reach = (aperture * 2 * (H / 2)) / Math.tan((camera.fov * Math.PI) / 360) / f; // width of the blur in pixels, far away
      Object.assign(filler.uniforms.t, { value: sum.texture });
      filler.uniforms.d.value = pass.depthTexture;
      filler.uniforms.px.value.set(1 / W, 1 / H);
      filler.uniforms.near.value = camera.near;
      filler.uniforms.far.value = camera.far;
      filler.uniforms.focus.value = f;
      filler.uniforms.blur.value = ((reach * 1.1) / Math.sqrt(passes)) * 0.75;
      filler.uniforms.most.value = 14 * (H / 1920);
      stamp(filler, soft);
      picture = soft;
    }
    let src = picture.texture;
    let [sw, sh] = [W, H];
    for (let i = 0; i < LEVELS; i += 1) {
      smaller.uniforms.t.value = src;
      smaller.uniforms.px.value.set(1 / sw, 1 / sh);
      smaller.uniforms.thr.value = i ? 0 : 1.15;
      stamp(smaller, down[i]);
      src = down[i].texture;
      sw = down[i].width;
      sh = down[i].height;
    }
    let low = down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i -= 1) {
      larger.uniforms.a.value = down[i].texture;
      larger.uniforms.b.value = low.texture;
      larger.uniforms.px.value.set(1 / low.width, 1 / low.height);
      larger.uniforms.r.value = 0.85;
      stamp(larger, up[i]);
      low = up[i];
    }
    const u = finish.uniforms;
    const g = { ...lights?.mood.grade, ...grade };
    u.t.value = picture.texture;
    u.b.value = up[0].texture;
    u.exposure.value = g.exposure ?? 1;
    u.bloom.value = g.bloom ?? 0.28;
    u.sat.value = g.sat ?? 1;
    u.contrast.value = g.contrast ?? 1;
    u.vig.value = g.vig ?? 0.2;
    u.grain.value = g.grain ?? 0.01;
    u.fade.value = g.fade ?? 0;
    u.flash.value = g.flash ?? 0;
    u.seed.value = (t * 13) % 7;
    u.tint.value.set(...(g.tint || [1, 1, 1]));
    stamp(finish, null);
  }

  // ---------- The lights of one scene ----------
  function lightUp(scene, moodName, { reach = 18, target: aim = [0, 0, 0], change = {} } = {}) {
    const base = typeof moodName === 'string' ? MOODS[moodName] : moodName;
    const mood = {
      ...base,
      ...change,
      sun: { ...base.sun, ...change.sun },
      sky: { ...base.sky, ...change.sky },
      ground: { ...base.ground, ...change.ground },
      view: { ...base.view, ...change.view },
      grade: { ...base.grade, ...change.grade },
    };
    const sun = new THREE.DirectionalLight(mood.sun.tint, mood.sun.power);
    const sky = new THREE.DirectionalLight('#ffffff', 1);
    const bounce = new THREE.HemisphereLight('#000000', mood.ground.tint, mood.ground.power * 3);
    const lit = [
      [sun, sunMap, 1.6],
      [sky, skyMap, 3.2],
    ];
    for (const [light, size, radius] of lit) {
      light.castShadow = true;
      light.shadow.mapSize.set(size, size);
      light.shadow.radius = radius;
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.03;
      scene.add(light, light.target);
    }
    scene.add(bounce);
    const top = rgb(mood.sky.top);
    const low = rgb(mood.sky.low);
    const from = new THREE.Vector3(...mood.sun.from).normalize();
    const side = new THREE.Vector3()
      .crossVectors(from, Math.abs(from.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0))
      .normalize();
    const over = new THREE.Vector3().crossVectors(side, from);
    let span = reach;
    const middle = new THREE.Vector3(...aim);
    const dir = new THREE.Vector3();
    const FAR = 240;
    const stand = (light, d) => {
      light.target.position.copy(middle);
      light.position.copy(middle).addScaledVector(d, FAR / 2);
      light.updateMatrixWorld();
      light.target.updateMatrixWorld();
    };
    function frame(newAim, newReach) {
      if (newAim) middle.set(...newAim);
      if (newReach) span = newReach;
      for (const [light, size] of lit) {
        const c = light.shadow.camera;
        const s = light === sky ? span * 1.15 : span;
        if (c.right !== s) {
          Object.assign(c, { left: -s, right: s, top: s, bottom: -s, near: 1, far: FAR });
          c.updateProjectionMatrix();
        }
        light.shadow.normalBias = clamp((s / size) * 2.6, 0.012, 0.16);
      }
    }
    frame();
    const { dome, fog, env } = skyDome(scene, mood);
    return {
      mood,
      sun,
      sky,
      frame,
      dome,
      // One scene can hold several moods; only one of them shines at a time.
      show(on) {
        for (const l of [sun, sky, bounce, dome]) l.visible = on;
        if (on) {
          scene.fog = fog;
          scene.environment = env;
        }
      },
      jitter(i, n, h) {
        const a = Math.PI * 2 * ((i * 0.754877 + 0.31) % 1);
        const r = Math.sqrt((i * 0.56984 + 0.5) % 1) * mood.sun.soft;
        stand(
          sun,
          dir
            .copy(from)
            .addScaledVector(side, Math.cos(a) * r)
            .addScaledVector(over, Math.sin(a) * r)
            .normalize(),
        );
        // One direction out of an even spread over the whole sky.
        const height = n > 1 ? mix(0.985, 0.13, (i + 0.5) / n) : 0.85;
        const turn = i * 2.39996 + 0.9;
        const flatLen = Math.sqrt(1 - height * height);
        dir.set(Math.cos(turn) * flatLen, height, Math.sin(turn) * flatLen);
        stand(sky, dir);
        sky.color.copy(low).lerp(top, Math.pow(height, 0.6));
        const glow = Math.max(0, dir.dot(from));
        sky.intensity = mood.sky.power * 2 * (0.82 + 0.6 * glow * glow);
      },
      close() {
        scene.remove(sun, sun.target, sky, sky.target, bounce, dome);
        sun.dispose();
        sky.dispose();
        sun.shadow.map?.dispose();
        sky.shadow.map?.dispose();
      },
    };
  }

  // The sky you see: a colour fade, a sun or moon with a glow, stars, and soft blocky clouds are added by the town.
  function skyDome(scene, mood) {
    const v = mood.view;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(420, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        uniforms: {
          top: { value: rgb(v.top) },
          low: { value: rgb(v.low) },
          sunDir: { value: new THREE.Vector3(...mood.sun.from).normalize() },
          sunTint: { value: rgb(mood.sun.tint) },
          stars: { value: mood.stars },
          disc: { value: mood.sun.power },
          seen: { value: mood.disc ?? 1 },
        },
        vertexShader: `
          varying vec3 d;
          void main() {
            d = normalize(position);
            vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.);
            gl_Position = p.xyww;
          }
        `,
        fragmentShader: `
          precision highp float;
          varying vec3 d;
          uniform vec3 top, low, sunDir, sunTint;
          uniform float stars, disc, seen;
          float h(vec3 p) {
            p = fract(p*.3183099+.1);
            p *= 17.;
            return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
          }
          void main() {
            vec3 n = normalize(d);
            float y = max(n.y, 0.);
            vec3 c = mix(low, top, pow(smoothstep(0., .62, y), .72));
            float s = max(dot(n, sunDir), 0.);
            c += sunTint * (pow(s, 6.)*.12 + pow(s, 60.)*.3) * min(disc, 2.);
            if (stars > 0.) {
              vec3 q = floor(n*190.);
              float k = h(q);
              vec3 f = fract(n*190.)-.5;
              c += vec3(1.,.97,.9) * stars * step(.9965, k) * smoothstep(.42, .05, length(f)) * (.4 + 1.6*fract(k*733.)) * smoothstep(.04, .3, y);
            }
            float edge = stars > .4 ? .99945 : .9994;
            c = mix(c, sunTint * (stars > .4 ? 2.4 : 5.), seen * smoothstep(edge - .00012, edge, s));
            gl_FragColor = vec4(c, 1.);
          }
        `,
      }),
    );
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    scene.add(dome);
    const fog = new THREE.Fog(v.haze, ...v.far);
    scene.fog = fog;
    // Reflections: the same sky, very soft.
    const pm = new THREE.PMREMGenerator(renderer);
    const box = new THREE.Scene();
    const small = new THREE.Mesh(
      new THREE.SphereGeometry(40, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          top: { value: rgb(mood.sky.top) },
          low: { value: rgb(mood.sky.low) },
          g: { value: rgb(mood.ground.tint).multiplyScalar(0.5) },
          k: { value: Math.min(1, mood.sky.power) },
        },
        vertexShader: `
          varying vec3 d;
          void main() {
            d = normalize(position);
            gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
          }
        `,
        fragmentShader: `
          varying vec3 d;
          uniform vec3 top, low, g;
          uniform float k;
          void main() {
            vec3 n = normalize(d);
            vec3 c = n.y > 0. ? mix(low, top, pow(n.y,.6)) : mix(low*.6, g, min(1., -n.y*4.));
            c += vec3(1.6)*smoothstep(.75,.95,n.y);
            gl_FragColor = vec4(c*k, 1.);
          }
        `,
      }),
    );
    box.add(small);
    const env = pm.fromScene(box, 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.32;
    pm.dispose();
    small.geometry.dispose();
    small.material.dispose();
    return { dome, fog, env: env.texture };
  }

  return {
    renderer,
    draw,
    lightUp,
    get size() {
      return [W, H];
    },
    resize(w, h) {
      W = w;
      H = h;
      renderer.setSize(W, H, false);
      sizes();
    },
    close() {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
