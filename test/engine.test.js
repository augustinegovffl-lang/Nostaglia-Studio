// The app starts ComfyUI by itself, survives a crash of it, and can stop it in the middle of a clip.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
import base64, json, os, subprocess, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
open("starts", "a").write("x")
open("helper", "w").write(str(subprocess.Popen([sys.executable, "-c", "import time; time.sleep(300)", os.getcwd() + "/custom_nodes/painter.py"]).pid)) # the picture model runs in a program of its own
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
const { listRuns, startRun, stopAll, stopRun, takeTurn } = await import('../src/runs.js');
const { comfyRunning, endLeftovers, ensureComfy, leftBehind, ownsComfy, stopComfy } = await import('../src/local.js');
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

const kit = (name) => fs.readFileSync(path.join(dir, 'NostalgiaLocal/ComfyUI', name), 'utf8');
const alive = (pid) => { try { process.kill(pid, 0); return process.platform !== 'linux' || !/ Z /.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8')); } catch (err) { return !['ESRCH', 'ENOENT'].includes(err.code); } };

test('starts the engine, retries after a crash, and stops during a clip', async () => {
  const project = store.saveProject({ id: store.newId(), title: 't', idea: 'fort', options: sanitizeOptions(), scenes: generateStoryboard('fort', 1) });
  startRun(project.id, { kind: 'video' });
  await until(() => listRuns()[0].step.startsWith('Making the first') || fs.existsSync(path.join(dir, 'NostalgiaLocal/ComfyUI/helper')));
  const first = Number(kit('helper'));
  await until(() => listRuns()[0].step.startsWith('Making clip'));
  assert.notEqual(Number(kit('helper')), first);
  assert.ok(!alive(first), 'what the engine that fell over had started is gone, too');
  assert.equal(fs.readFileSync(path.join(dir, 'NostalgiaLocal/ComfyUI/starts'), 'utf8'), 'xx', 'started again once');
  stopRun(project.id);
  await until(() => listRuns()[0].status === 'stopped');
  await until(async () => !(await comfyRunning()));
});

test('an engine that stands still is started again, and nothing that it started stays behind', async () => {
  await until(() => !alive(Number(kit('helper'))));
  process.env.NOSTALGIA_PATIENCE_MINUTES = '0.02';
  const project = store.saveProject({ id: store.newId(), title: 't', idea: 'fort', options: sanitizeOptions(), scenes: generateStoryboard('fort', 1) });
  startRun(project.id, { kind: 'video' });
  const mine = () => listRuns().find((r) => r.projectId === project.id);
  await until(() => mine().status === 'failed');
  delete process.env.NOSTALGIA_PATIENCE_MINUTES;
  assert.match(mine().error, /did not get any further, not even after it was started again/);
  assert.equal(kit('starts'), 'xxxx', 'once for the picture, and once more for the clip that did not end');
  assert.ok(alive(Number(kit('helper'))));
  await stopComfy();
  await until(() => !alive(Number(kit('helper'))));
  assert.ok(!leftBehind());
});

test('an app that was ended hard leaves its engine behind, and the next one ends it before anything else', async () => {
  await ensureComfy();
  const pid = Number(fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'comfyui.pid'), 'utf8'));
  assert.ok(alive(pid) && alive(Number(kit('helper'))));
  assert.ok(leftBehind());
  await endLeftovers();
  await until(() => !alive(pid) && !alive(Number(kit('helper'))));
  assert.ok(!leftBehind());
  // Whoever was just writing or looking for that app holds the memory of a whole model. It is ended as well, and only when nobody is there who waits for it.
  const helper = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'look_closely.py');
  const alone = Number(spawnSync('/bin/sh', ['-c', `python3 -c "import time; time.sleep(300)" "${helper}" > /dev/null 2>&1 & echo $!`], { encoding: 'utf8' }).stdout);
  const mine = spawn('python3', ['-c', 'import time; time.sleep(300)', helper], { stdio: 'ignore' });
  await until(() => alive(alone) && alive(mine.pid));
  await endLeftovers();
  await until(() => !alive(alone));
  assert.ok(alive(mine.pid), 'the one that somebody waits for goes on');
  mine.kill('SIGKILL');
  // Another program that has the same number by chance is left alone.
  fs.writeFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'comfyui.pid'), String(process.pid));
  await endLeftovers();
  assert.ok(!leftBehind());
});

test('whoever stops in the moment before something begins finds nothing running afterwards', async () => {
  // The AI engine: it looks for what was left behind first, and in that moment there is nothing to end yet.
  let stopped = false;
  const starting = ensureComfy(() => { if (stopped) throw new Error('somebody stopped it'); });
  stopped = true;
  await stopComfy();
  await assert.rejects(starting, /somebody stopped it/);
  assert.ok(!ownsComfy() && !leftBehind());
  // Every other program: it is ended as soon as it says how.
  let [ended, go] = [0, null];
  const thinking = takeTurn({ title: 'Thinking' }, async (run) => {
    await new Promise((r) => { go = r; });
    run.kill = () => { ended += 1; };
  });
  await until(() => go);
  stopAll();
  assert.equal(ended, 0);
  go();
  await assert.rejects(thinking, /It was stopped/);
  assert.equal(ended, 1);
});
