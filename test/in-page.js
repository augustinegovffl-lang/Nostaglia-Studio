// A page of the app in a real browser without a window, for what only a page can do, such as putting two pictures together on a canvas. It uses nothing but
// Node: the browser is asked through a pipe, in its own language for tools (the Chrome DevTools Protocol).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
export const noPage = !BROWSER && 'there is no browser here that could open the page';
// A page that draws or waits still answers a small question in between. One that doesn't for so long hangs for good, which happens to this browser now and then without
// any fault of the page, and the test would wait for it until somebody looks.
const STUCK = Number(process.env.NOSTALGIA_TEST_STUCK_MS) || 4 * 60000;
const FORGOTTEN = Number(process.env.NOSTALGIA_TEST_FORGOTTEN_MS) || 30000; // an address that was given for so long and nothing came

// Gives { go, run, first, paint, size, close }. go(url): opens another address, or an empty page without one. run(fn, ...args): what a function gives that runs in the page. It knows nothing from outside, can
// use press() and until() from below, and import() takes the modules of the page. paint(points): a stroke with the mouse, along points of the window.
// size(width, height): a window of that size from now on. first(fn, ...args): runs in every page that is opened from now on, before its own scripts.
export async function openPage(url) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-page-'));
  const child = spawn(BROWSER, ['--headless=new', '--no-sandbox', `--user-data-dir=${folder}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update',
    '--disable-domain-reliability', '--disable-default-apps', '--no-pings', '--mute-audio', '--window-size=1280,1400', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--remote-debugging-pipe', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const [to, from] = child.stdio.slice(3);
  const open = new Map();
  let [asked, rest] = [0, ''];
  from.setEncoding('utf8');
  from.on('data', (text) => {
    const all = (rest + text).split('\0');
    rest = all.pop();
    for (const { id, result, error, method, sessionId: where } of all.map((x) => JSON.parse(x))) {
      // Whoever leaves the page while something is being made is asked whether they want to, and nobody is there to answer. See first().
      if (method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }, where).catch(() => {});
      const one = open.get(id); open.delete(id);
      if (error) one?.reject(new Error(error.message)); else one?.resolve(result);
    }
  });
  for (const pipe of [to, from]) pipe.on('error', () => {});
  let [since, stuck, lives] = [0, false, null]; // since: when it was asked the small question that it hasn't answered yet
  const gone = () => child.exitCode !== null || child.signalCode !== null;
  const over = () => new Error(stuck ? `The browser gave no answer for ${Math.round(STUCK / 1000)} seconds, so it was ended. It may have been its own fault: run this check once more.` : 'The browser has closed.');
  child.once('exit', () => { clearInterval(lives); for (const one of open.values()) one.reject(over()); open.clear(); });
  const send = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => { if (gone()) { reject(over()); return; } asked += 1; open.set(asked, { resolve, reject }); to.write(`${JSON.stringify({ id: asked, method, params, sessionId })}\0`); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  lives = setInterval(() => {
    if (since) { if (Date.now() - since > STUCK) { stuck = true; child.kill('SIGKILL'); } return; }
    if (!open.size) return;
    since = Date.now();
    send('Runtime.evaluate', { expression: '1' }, sessionId).catch(() => {}).finally(() => { since = 0; });
  }, Math.min(10000, STUCK / 4)).unref();
  const run = async (fn, ...args) => {
    const { result, exceptionDetails: wrong } = await send('Runtime.evaluate', { expression: `(async () => { const until = ${until}; const press = ${press}; return (${fn})(...${JSON.stringify(args)}); })()`, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId);
    if (wrong) throw new Error(`In the page: ${wrong.exception?.description ?? wrong.text}`);
    return result.value;
  };
  // From an empty page, because an address that only ends in another way would not open anything anew. Now and then this browser forgets an address that comes right after the
  // empty page, and never says so: it stays empty for good. So it is asked again.
  async function go(next = null) {
    await send('Page.navigate', { url: 'about:blank' }, sessionId);
    if (!next) return;
    for (let came = null; !came;) {
      let late;
      came = await Promise.race([send('Page.navigate', { url: next }, sessionId), new Promise((r) => { late = setTimeout(r, FORGOTTEN, null); })]).finally(() => clearTimeout(late));
    }
    for (;;) { if (await run(() => document.readyState === 'complete' && location.href !== 'about:blank').catch(() => false)) return; if (gone()) throw over(); await new Promise((r) => { setTimeout(r, 40); }); }
  }
  async function paint(points) {
    const mouse = (type, [x, y]) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }, sessionId);
    await mouse('mousePressed', points[0]);
    for (const p of points.slice(1)) await mouse('mouseMoved', p);
    await mouse('mouseReleased', points.at(-1));
  }
  const first = async (fn, ...args) => { await send('Page.enable', {}, sessionId); await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${fn})(...${JSON.stringify(args)})` }, sessionId); };
  await go(url);
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
  return {
    go, run, first, paint, size,
    async close() {
      const ended = gone() ? null : new Promise((r) => { child.once('exit', r); });
      await send('Browser.close').catch(() => {});
      child.kill('SIGKILL');
      await ended;
      // Its helpers end a moment later, and on a busy computer they are still writing then. What stays of its folder is no fault of the test.
      try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* it lies with the temporary files */ }
    },
  };
}

// ---------- In the page ----------
// Waits until something is there, at most two minutes: without a graphics chip, the first drawing of a large scene alone can take twenty seconds, and on a busy computer more.
// what: in words, for the message when it never comes.
async function until(find, what) {
  for (const began = Date.now(); Date.now() - began < 120000;) { const found = await find(); if (found) return found; await new Promise((r) => { setTimeout(r, 40); }); }
  throw new Error(`${what} never came. The page says: ${document.body.innerText.replace(/\s+/g, ' ').slice(0, 1500)}`);
}
// Clicks on a button as soon as it is there and can be pressed. says: all of its words, or how they begin.
async function press(says, { inside = 'body', begins = false } = {}) {
  const words = (b) => (b.getAttribute('aria-label') ?? b.textContent).trim();
  const button = await until(() => [...document.querySelectorAll(`${inside} button`)].find((b) => (begins ? words(b).startsWith(says) : words(b) === says) && !b.disabled && b.checkVisibility()), `The button "${says}"`);
  button.click();
}
