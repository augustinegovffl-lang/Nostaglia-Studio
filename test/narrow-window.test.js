// A window that is only half as wide as the screen, because it stands beside another app, and a wide and low one. In both, every window that the page opens has to fit:
// whatever lies outside of an edge is not looked for, also when it could be scrolled into sight. A table once had its most important column there.
import assert from 'node:assert/strict';
import test from 'node:test';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, add } = await ownLibrary(test);
const who = await add('betsy', 'can');
await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });

// In the page: opens one window after the other, goes through its parts, unfolds what is folded, and gives what is seen and lies outside of the edge: [where, what, its words].
async function outside(buttons) {
  const found = [];
  const look = (where) => {
    const box = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
    for (const d of box.querySelectorAll('details')) d.open = true;
    const edge = box.getBoundingClientRect();
    for (const one of box.querySelectorAll('*')) {
      const r = one.getBoundingClientRect();
      if (r.width && r.height && one.checkVisibility() && (r.right > Math.min(innerWidth, edge.right) + 1 || r.left < Math.max(0, edge.left) - 1)) found.push([where, `${one.tagName}.${one.className}`, one.textContent.trim().slice(0, 30)]);
    }
  };
  look('the page');
  for (const id of buttons) {
    document.querySelector(id).click();
    const box = await until(() => document.querySelector('dialog[open]'), `The window behind ${id}`);
    // Everything that it asks the app for has arrived, and is on the page.
    const there = async () => {
      for (let calm = 0; calm < 3;) { await new Promise((r) => { setTimeout(r, 60); }); calm = globalThis.asks() ? 0 : calm + 1; }
      await until(() => !/One moment/.test(box.innerText), `What stands in ${id}`);
    };
    await there();
    look(id);
    for (const part of [...box.querySelectorAll('.pilot-tabs button')].map((b) => b.textContent)) {
      [...box.querySelectorAll('.pilot-tabs button')].find((b) => b.textContent === part).click();
      await there();
      look(`${id}, ${part}`);
    }
    box.close();
  }
  return found.slice(0, 12);
}

for (const [width, height] of [[746, 800], [1406, 673]]) {
  test(`In a window of ${width} by ${height} points nothing lies outside of the edge`, { skip: noPage }, async (t) => {
    const page = await openPage();
    t.after(() => page.close());
    await page.size(width, height);
    // Counts what the page has asked for and doesn't have yet.
    await page.first(() => { const real = globalThis.fetch; let open = 0; globalThis.asks = () => open; globalThis.fetch = async (...a) => { open += 1; try { return await real(...a); } finally { open -= 1; } }; });
    await page.go(`${base}/`);
    assert.deepEqual(await page.run(outside, ['#pilot-open', '#lab-open', '#writer-open', '#voices-open', '#script-open', '#record-open', '#tests-open', '#shelf-open', '#meet-open', '#animate']), []);
  });
}
