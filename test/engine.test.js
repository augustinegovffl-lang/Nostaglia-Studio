// The app starts ComfyUI by itself, survives a crash of it, and can stop it in the middle of a clip.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeTools, shotsAnswer } from './fake-ai.js';

const dir = sandbox();
fakeTools(dir, shotsAnswer(1));
const port = await new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => resolve(p)); });
});
process.env.COMFY_URL = `http://127.0.0.1:${port}`;
process.env.NOSTALGIA_POLL_MS = '20';
// Crashes on the first picture, makes the second, and never finishes a clip.
fs.writeFileSync(path.join(dir, 'NostalgiaLocal/ComfyUI/main.py'), `
import base64, json, os, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
open("starts", "a").write("x")
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
clip = False
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def answer(self, data):
        self.send_response(200); self.end_headers(); self.wfile.write(data if isinstance(data, bytes) else json.dumps(data).encode())
    def do_GET(self):
        if self.path == "/queue": return self.answer({"queue_running": [[0, "job"]] if clip else [], "queue_pending": []})
        if self.path.startswith("/history"): return self.answer({} if clip else {"job": {"status": {}, "outputs": {"4": {"images": [{"filename": "a.png"}]}}}})
        self.answer(PNG if self.path.startswith("/view") else {})
    def do_POST(self):
        global clip
        body = self.rfile.read(int(self.headers["content-length"]))
        if self.path == "/prompt":
            clip = b"LTX2MLXGenerate" in body
            self.answer({"prompt_id": "job"})
            if len(open("starts").read()) == 1: os._exit(1)
        else: self.answer({"name": "up.png"})
HTTPServer(("127.0.0.1", int(sys.argv[sys.argv.index("--port") + 1])), H).serve_forever()
`);
const store = await import('../src/storage.js');
const { generateStoryboard, sanitizeOptions } = await import('../src/storyboard.js');
const { listRuns, startRun, stopRun } = await import('../src/runs.js');
const { comfyRunning, stopComfy } = await import('../src/local.js');
test.after(stopComfy);

const until = async (check) => {
  for (let i = 0; i < 4800; i += 1) { // four minutes, because other tests may be running beside this one
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out: ${JSON.stringify(listRuns())}`);
};

test('a clip is not slow because the Mac slept in the middle of it', async () => {
  const { workClock } = await import('../src/local.js');
  const now = Date.now();
  mock.timers.enable({ apis: ['Date'], now });
  try {
    const started = workClock();
    mock.timers.setTime(now + 9000);
    assert.equal(workClock() - started, 9000);
    mock.timers.setTime(now + 9000 + 8 * 60 * 60 * 1000);
    assert.equal(workClock() - started, 9000);
    mock.timers.setTime(now + 12000 + 8 * 60 * 60 * 1000);
    assert.equal(workClock() - started, 12000);
  } finally {
    mock.timers.reset();
  }
});

test('starts the engine, retries after a crash, and stops during a clip', async () => {
  const project = store.saveProject({ id: store.newId(), title: 't', idea: 'fort', options: sanitizeOptions(), scenes: generateStoryboard('fort', 1) });
  startRun(project.id, { kind: 'video' });
  await until(() => listRuns()[0].step.startsWith('Making clip'));
  assert.equal(fs.readFileSync(path.join(dir, 'NostalgiaLocal/ComfyUI/starts'), 'utf8'), 'xx', 'started again once');
  stopRun(project.id);
  await until(() => listRuns()[0].status === 'stopped');
  await until(async () => !(await comfyRunning()));
});
