// Opens the drawing page in a hidden browser, for work without the app: checks, sheets, previews and full renders.
// It needs Playwright with Chromium, which Claude's cloud machines have. The app itself never needs this.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, '..', '..', 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };

// Only the app's own page files, only for this computer.
function serve() {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0]);
    const file = name === '/' ? path.join(HERE, 'page.html') : path.join(PUBLIC, path.normalize(name));
    if ((name !== '/' && !file.startsWith(PUBLIC + path.sep)) || !fs.existsSync(file) || !fs.statSync(file).isFile())
      return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    return fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function playwright() {
  try {
    return createRequire(import.meta.url)('playwright');
  } catch {
    throw new Error('This needs Playwright with Chromium. In the app on the Mac, use the app itself instead: its page draws the pictures.');
  }
}

// size: [width, height]. small: less detail in shadows and grass, for quick looks.
export async function openPage(plan, { size, small = false, onError = console.error } = {}) {
  const { chromium } = playwright();
  const server = await serve();
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const close = async () => {
    await browser.close();
    server.close();
  };
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(0);
    page.on('console', (m) => {
      if (m.type() === 'error') onError(m.text().slice(0, 600));
    });
    page.on('pageerror', (e) => onError(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.ready, null, { timeout: 20000 });
    const detail = small ? { sunMap: 1024, skyMap: 512, tufts: 2500 } : {};
    const info = await page.evaluate(([a, b]) => window.load(a, b), [plan, { width: size[0], height: size[1], ...detail }]);
    return {
      ...info,
      close,
      check: (options) => page.evaluate((o) => window.check(o), options),
      part: (from, to) => page.evaluate(([a, b]) => window.part(a, b), [from, to]), // what the app keeps about a part, in seconds
      async draw(frame, target, options) {
        const url = await page.evaluate(([n, o]) => window.frame(n, o), [frame, options]);
        fs.writeFileSync(`${target}.part`, Buffer.from(url.split(',')[1], 'base64'));
        fs.renameSync(`${target}.part`, target);
      },
    };
  } catch (err) {
    await close();
    throw err;
  }
}
