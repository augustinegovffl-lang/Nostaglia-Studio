import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

// A page that is closed in the moment in which it opens a connection leaves one behind that was never used. For such a one a server that was closed
// waits for ever, and a group of tests in which every test has passed never ends. So whatever is still open some seconds later is closed as well.
const close = http.Server.prototype.close;
http.Server.prototype.close = function closeAndEnd(...args) {
  setTimeout(() => this.closeAllConnections(), 3000).unref();
  return close.apply(this, args);
};

// Point the app at a throwaway data folder and budget config.
export function sandbox(budget = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-'));
  const config = path.join(dir, 'budget.json');
  fs.writeFileSync(
    config,
    JSON.stringify({
      currency: 'USD',
      hardCapUsd: 1.0,
      paidGenerationEnabled: false,
      paidProvider: null,
      prices: { imagePerScene: 0.04, videoPerSecond: 0.1, voicePer1kChars: 0.3 },
      ...budget,
    }),
  );
  process.env.NOSTALGIA_DATA_DIR = path.join(dir, 'data');
  process.env.NOSTALGIA_BUDGET_CONFIG = config;
  process.env.NOSTALGIA_PRESET ??= 'ultrafast';
  process.env.NOSTALGIA_DRAWER ??= 'off'; // no browser is opened, except where a test asks for one
  return dir;
}

// As if every finished story of these kinds had been made already, so that the writer has to write. Gives their ids.
export async function madeAll(...modes) {
  const { newId, saveProject } = await import('../src/storage.js');
  const { finishedIdeas } = await import('../src/autopilot/ideas.js');
  const all = modes.flatMap((mode) => finishedIdeas(mode).map(({ text }) => ({ id: newId(), title: text, idea: text, mode, options: { look: mode === 'town' ? 'town' : 'cartoon' }, scenes: [], exports: [] })));
  all.forEach(saveProject);
  return all.map((p) => p.id);
}

// Says yes to everything that waits for it in a video, as somebody does on its page after they have seen it beside their originals. Gives how many there were.
// way: what happens with a picture that may show a real person, see src/approval/ways.js.
export async function sayYes(id, { way = 'adapt' } = {}) {
  const { getProject, saveProject } = await import('../src/storage.js');
  const { answerAsk, asksOf } = await import('../src/approval/index.js');
  const project = getProject(id);
  const open = asksOf(project);
  for (const ask of open) answerAsk(project, ask.id, { answer: ask.choices.includes('yes') ? 'yes' : way });
  if (open.length) saveProject(project);
  return open.length;
}
// The same over the addresses of the app, one answer after the other, until nothing waits any more. The last one starts whatever waited for it.
// finished(id): waits until nothing is made in that video. Gives what the questions were about, in their order.
export async function agree(id, { call, finished, way = 'adapt' }) {
  const asked = [];
  for (;;) {
    const { body: { asks: [ask] } } = await call('GET', `/api/projects/${id}`);
    if (!ask) return asked;
    asked.push(ask.about);
    const { status, body } = await call('POST', `/api/projects/${id}/approval/${ask.id}`, { answer: ask.choices.includes('yes') ? 'yes' : way });
    if (status !== 200) throw new Error(body.error);
    await finished(id);
  }
}
// For tests whose film goes on by itself after every yes. Gives whether anything waited for one.
export async function yesTo(id, call, way = 'adapt') {
  const { body: { asks } } = await call('GET', `/api/projects/${id}`);
  for (const ask of asks) await call('POST', `/api/projects/${id}/approval/${ask.id}`, { answer: ask.choices.includes('yes') ? 'yes' : way });
  return asks.length > 0;
}
