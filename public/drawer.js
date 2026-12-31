// The page that draws while no page of the app is open, see src/drawer.js. Nobody sees it, so it shows nothing: it asks the app for the next
// scene, draws it and sends it back, until the app closes it.
import { drawWhile } from './blocks.js';

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const key = new URLSearchParams(location.search).get('key') ?? '';
async function api(path, { method = 'GET', body, raw, type } = {}) {
  const res = await fetch(`${path}${path.includes('?') ? '&' : '?'}drawer=${encodeURIComponent(key)}`, { method, headers: { 'content-type': type || 'application/json' }, body: raw ?? (body && JSON.stringify(body)) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Something went wrong (${res.status})`), { fromServer: true });
  return data;
}
// What draws here: the graphics chip, or only the processor, which would take hours.
function chip() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return null;
  const more = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return String(name);
}

let open = true;
let missed = 0;
try {
  ({ open } = await api('/api/draw/hello', { method: 'POST', body: { chip: chip(), agent: navigator.userAgent } }));
} catch (err) { console.error(err); open = false; }
while (open && missed < 5) {
  // This only comes back when the app doesn't answer. Then it was closed, or it is busy for a moment.
  await drawWhile(async () => open, async (path, options) => { const said = await api(path, options); missed = 0; if (said.over) open = false; return said; });
  if (!open) break;
  missed += 1;
  await wait(1500);
}
document.querySelector('#says').textContent = 'There is nothing to draw any more. You can close this page.';
window.close();
