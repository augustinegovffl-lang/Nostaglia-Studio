// Shows one 3D figure by itself, for the library: it stands on a plate, can be turned with the mouse, and its movements can be watched.
import * as THREE from 'three';
import { load } from './figure3d.js';

export async function showFigure(canvas, url, { width, height }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const sharp = Math.min(2, globalThis.devicePixelRatio || 1);
  renderer.setPixelRatio(sharp);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let figure;
  try { figure = await load(url); } catch (err) { renderer.dispose(); renderer.forceContextLoss(); throw err; }
  const scene = new THREE.Scene();
  const { x, y, z } = figure.size;
  const large = Math.max(0.001, x, y, z);
  const tall = Math.max(0.001, y);
  scene.add(figure.object, new THREE.HemisphereLight(0xffffff, 0x8a8a92, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(large * 1.2, large * 2.2, large * 1.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -large, right: large, top: large * 1.4, bottom: -large, near: large * 0.1, far: large * 7 });
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.002;
  sun.shadow.normalBias = large * 0.004;
  const plate = new THREE.Mesh(new THREE.CircleGeometry(large * 1.6, 48), new THREE.ShadowMaterial({ opacity: 0.35 }));
  plate.rotation.x = -Math.PI / 2;
  plate.receiveShadow = true;
  scene.add(sun, sun.target, plate);
  const camera = new THREE.PerspectiveCamera(28, width / height, large / 50, large * 40);
  let [yaw, pitch] = [28, 8];
  const show = (t, state = {}) => {
    figure.set(t, state);
    // Far enough away that it fits from every side.
    const wide = Math.hypot(x, z);
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const away = Math.max((tall * 0.56) / half, (wide * 0.56) / (half * camera.aspect)) + wide / 2;
    const [a, b] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180];
    camera.position.set(Math.sin(a) * Math.cos(b) * away, tall * 0.5 + Math.sin(b) * away, Math.cos(a) * Math.cos(b) * away);
    camera.lookAt(0, tall * 0.5, 0);
    renderer.render(scene, camera);
  };
  let from = null;
  const down = (e) => { from = [e.clientX, e.clientY, yaw, pitch]; canvas.setPointerCapture(e.pointerId); };
  const move = (e) => { if (from) { yaw = from[2] - (e.clientX - from[0]) * 0.6; pitch = Math.min(80, Math.max(-5, from[3] + (e.clientY - from[1]) * 0.4)); } };
  const up = () => { from = null; };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  return {
    info: figure.info, size: figure.size, show,
    picture: () => { show(0, { clip: figure.info.clips[0]?.name }); return new Promise((done) => { canvas.toBlob(done, 'image/png'); }); },
    close() {
      for (const [name, fn] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) canvas.removeEventListener(name, fn);
      figure.dispose();
      plate.geometry.dispose();
      plate.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
