import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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
export async function sayYes(id) {
  const { getProject, saveProject } = await import('../src/storage.js');
  const { answerAsk, asksOf } = await import('../src/approval/index.js');
  const project = getProject(id);
  const open = asksOf(project);
  for (const ask of open) answerAsk(project, ask.id, { answer: 'yes' });
  if (open.length) saveProject(project);
  return open.length;
}
