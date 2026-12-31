// Stand-ins for the AI tools, so the whole app can be tested without the real models:
// a small ComfyUI server that returns coloured pictures and clips, plus fake Gemma and "say".
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ffmpeg = (...args) => {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
};

export function fakeTools(dir, answer) {
  const local = path.join(dir, 'NostalgiaLocal');
  const make = (file, text, mode) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, { mode });
  };
  const modules = path.join(dir, 'modules');
  // Its eyes, see scripts/look_closely.py, answer from what setEyes gets.
  const eyes = path.join(modules, 'eyes.json');
  make(path.join(local, 'venv/bin/python'), `#!/bin/sh
case "$1" in */look_closely.py) exec python3 "${fileURLToPath(new URL('fake-eyes.py', import.meta.url))}" "${eyes}";; esac
PYTHONPATH="${modules}" exec python3 "$@"
`, 0o755);
  const gemma = path.join(local, 'huggingface/hub/models--mlx-community--gemma-3-12b-it-4bit/snapshots/abc');
  make(path.join(gemma, 'config.json'), '{}');
  make(path.join(gemma, 'model.safetensors'), '');
  make(path.join(local, 'ComfyUI/models/mlx/FLUX.2-klein-4B-Q8/x'), '');
  make(path.join(local, 'ComfyUI/models/mlx/LTX-2.3-Q8/transformer-distilled-1.1.safetensors'), '');
  make(path.join(local, 'ComfyUI/main.py'), '');
  make(path.join(modules, 'mlx/__init__.py'), '');
  make(path.join(modules, 'mlx/core.py'), 'class random:\n    seed = staticmethod(lambda n: None)\n');
  make(path.join(modules, 'mlx_lm/sample_utils.py'), 'def make_sampler(**k): return None\n');
  make(path.join(modules, 'answer.txt'), answer);
  make(path.join(modules, 'mlx_lm/__init__.py'), fs.readFileSync(new URL('fake-gemma.py', import.meta.url), 'utf8'));
  // The words come in where FFmpeg listens for keys. On a busy computer it would hear a "c" in them, and wait for a command for ever.
  const say = path.join(dir, 'say');
  make(say, `#!/bin/sh
if [ "$2" = "?" ]; then echo "Samantha            en_US    # Hello"; echo "Thomas              fr_FR    # Bonjour"; exit; fi
while [ "$1" != "-o" ]; do shift; done
fails=$(cat "${path.join(modules, 'hoarse.txt')}" 2>/dev/null || echo 0)
if [ "$fails" -gt 0 ]; then echo $((fails - 1)) > "${path.join(modules, 'hoarse.txt')}"; echo "Speaking failed" >&2; exit 1; fi
exec ffmpeg -nostdin -y -v error -f lavfi -i "sine=frequency=300:duration=2.4" -f aiff "$2"
`, 0o755);
  process.env.NOSTALGIA_LOCAL_DIR = local;
  process.env.SAY_PATH = say;
  const [asked, loaded] = ['asked.txt', 'loaded.txt'].map((f) => path.join(modules, f));
  return {
    setAnswer: (text) => fs.writeFileSync(path.join(modules, 'answer.txt'), text),
    fallOver: (times) => fs.writeFileSync(path.join(modules, 'falls.txt'), String(times)),
    hoarse: (times) => fs.writeFileSync(path.join(modules, 'hoarse.txt'), String(times)), // so many lines can't be said
    // scenes: for every scene that is looked at, in their order: { living: [{ who, looks, size }], things: ['yes', …] }.
    setEyes: (scenes, more = {}) => fs.writeFileSync(eyes, JSON.stringify({ scenes, ...more })),
    looked: () => fs.readFileSync(`${eyes}.job`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)),
    // Everything that the free writer was asked since the last time, and how often its model was loaded for that.
    asked: () => { const all = fs.existsSync(asked) ? fs.readFileSync(asked, 'utf8').split('\n<<<END>>>\n').filter(Boolean) : []; fs.rmSync(asked, { force: true }); return all; },
    loaded: () => { const times = fs.existsSync(loaded) ? fs.readFileSync(loaded, 'utf8').split(' ').length - 1 : 0; fs.rmSync(loaded, { force: true }); return times; },
  };
}

// delay: how long each job takes, in ms. Set paint(inputs, target, fileOf) to decide what a picture shows, and film(…) for a clip; it
// returns false to leave it to the stand-in. fileOf(name) gives the uploaded picture.
export async function fakeComfy(dir, { delay = 30 } = {}) {
  const jobs = new Map();
  const uploads = new Map();
  const log = [];
  const state = { delay, failNext: null, log, uploads };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const chunks = [];
    try { for await (const c of req) chunks.push(c); } catch { return; } // the app was closed in the middle of it, which some tests do on purpose
    const body = Buffer.concat(chunks);
    const json = (data, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (url.pathname === '/system_stats') return json({});
    if (url.pathname === '/object_info/NostalgiaTake') return json(state.oldEngine ? {} : { NostalgiaTake: {} });
    if (url.pathname === '/object_info/NostalgiaEdit') return json(state.oldEngine ? {} : { NostalgiaEdit: {} });
    if (url.pathname === '/object_info/NostalgiaFollow') return json(state.oldEngine ? {} : { NostalgiaFollow: {} });
    if (url.pathname === '/upload/image') {
      const name = /filename="([^"]+)"/.exec(body.toString('latin1'))[1];
      uploads.set(name, body.length);
      const start = body.indexOf('\r\n\r\n', body.indexOf('filename="')) + 4;
      fs.writeFileSync(path.join(dir, `up-${name}`), body.subarray(start, body.lastIndexOf('\r\n--'))); // without the line that ends a form
      return json({ name, subfolder: '', type: 'input' });
    }
    if (url.pathname === '/prompt') {
      const { prompt } = JSON.parse(body);
      for (const n of Object.values(prompt)) {
        if (n.class_type === 'LoadImage' && !uploads.has(n.inputs.image)) return json({ error: 'no such image' }, 400);
      }
      const id = crypto.randomUUID();
      const job = { id, prompt, entry: null, error: state.failNext };
      state.failNext = null;
      log.push(prompt);
      jobs.set(id, job);
      setTimeout(() => finish(job), state.delay);
      return json({ prompt_id: id });
    }
    if (url.pathname === '/queue') return json({ queue_running: [...jobs.values()].filter((j) => !j.entry).map((j) => [0, j.id]), queue_pending: [] });
    if (url.pathname.startsWith('/history/')) {
      const job = jobs.get(url.pathname.split('/')[2]);
      return json(job?.entry ? { [job.id]: job.entry } : {});
    }
    if (url.pathname.endsWith('/cancel')) {
      jobs.delete(url.pathname.split('/')[3]);
      return json({ cancelled: true });
    }
    if (url.pathname === '/view') {
      res.writeHead(200);
      return res.end(fs.readFileSync(path.join(dir, url.searchParams.get('filename'))));
    }
    return json({}, 404);
  });

  let n = 0;
  function finish(job) {
    if (!jobs.has(job.id)) return;
    if (job.error) {
      job.entry = { status: { status_str: 'error', messages: [['execution_error', { exception_message: job.error }]] }, outputs: {} };
      return;
    }
    n += 1;
    const colour = `0x${crypto.createHash('md5').update(String(n)).digest('hex').slice(0, 6)}`;
    const [node, { inputs }] = Object.entries(job.prompt).find(([, v]) => ['RunnerGenerate', 'RunnerEdit', 'NostalgiaEdit', 'LTX2MLXGenerate', 'NostalgiaTake', 'NostalgiaFollow'].includes(v.class_type));
    const size = `${inputs.width}x${inputs.height}`;
    const video = !!inputs.num_frames;
    const filename = `${n}.${video ? 'mp4' : 'png'}`;
    const given = (node) => path.join(dir, `up-${job.prompt[node[0]].inputs.image}`);
    if (video && state.film?.(inputs, path.join(dir, filename), given)) {
      // it was made there
    } else if (video) {
      const seconds = inputs.num_frames / inputs.frame_rate;
      ffmpeg('-f', 'lavfi', '-i', `testsrc2=s=${size}:r=24:d=${seconds}`, '-f', 'lavfi', '-i', `sine=frequency=200:duration=${seconds}`,
        '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', path.join(dir, filename));
    } else if (!state.paint?.(inputs, path.join(dir, filename), given)) {
      // The can in the hand comes back as it was drawn, a little brighter.
      if (/the fist/.test(inputs.prompt) && inputs.image) ffmpeg('-i', given(inputs.image), '-vf', `eq=brightness=0.02,scale=${size.replace('x', ':')}`, '-frames:v', '1', path.join(dir, filename));
      else ffmpeg('-f', 'lavfi', '-i', `color=${colour}:s=${size}`, '-frames:v', '1', path.join(dir, filename));
    }
    const report = job.prompt[node].class_type === 'NostalgiaEdit' && { [node]: { report: [JSON.stringify({ pictures: ['image', 'image_2', 'image_3', 'image_4'].filter((k) => inputs[k]).map(() => [640, 1152]), memory: 9e9 })] } };
    job.entry = { status: { status_str: 'success' }, outputs: { ...report, [video ? node : '4']: { images: [{ filename, subfolder: 'nostalgia-studio', type: 'output' }] } } };
  }

  server.listen(Number(process.env.FAKE_COMFY_PORT) || 0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  process.env.COMFY_URL = `http://127.0.0.1:${server.address().port}`;
  process.env.NOSTALGIA_POLL_MS = '20';
  return Object.assign(state, { close: () => server.close() });
}

export const shotsAnswer = (count) => `Here you go:\n\`\`\`json\n${JSON.stringify({
  title: 'The blanket fort',
  year: 1998,
  same: 'Two sisters in yellow pyjamas.',
  shots: Array.from({ length: count }, (_, i) => ({
    title: `Beat ${i + 1}`, picture: `A blanket fort in a living room, view ${i + 1}.`, motion: 'The blanket sways. Rain on the window.', line: `We built it from every blanket we had, number ${i + 1}.`,
  })),
}).replace(/\]\}$/, '],}')}\n\`\`\``;
