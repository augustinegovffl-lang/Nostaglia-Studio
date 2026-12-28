// The emotional voice on this Mac, against a stand-in for the voice model: the cues, long scripts in parts, lost words, and the app around it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const LINES = ['[quiet] Hey, Bill.', '', "[soft nervous laugh] You don't remember me, do you?", '[swallows] I brought the gas.'];
const dir = sandbox();
fakeTools(dir, JSON.stringify({ title: 'Gas', same: '', shots: LINES.map((line, i) => ({ title: `Scene ${i + 1}`, picture: `HERO waits by a jeep, view ${i + 1}.`, motion: 'HERO nods slowly.', line })) }));
const local = process.env.NOSTALGIA_LOCAL_DIR;
const say = path.join(dir, 'said.jsonl');
const lose = path.join(dir, 'lose'); // while it exists, the second line is left out
// One stand-in for both Pythons. Every word is a tone of 0.3 s, and lines are a second apart.
const stand = path.join(dir, 'stand.py');
fs.writeFileSync(stand, `
import json, os, re, sys, wave, math, array
name, mode = os.path.basename(sys.argv[1]), sys.argv[2:]
job = json.load(sys.stdin)
if name == "feeling.py" and mode == ["say"]:
    open(${JSON.stringify(say)}, "a").write(json.dumps(job) + "\\n")
    print("Loading<<<ANSWER>>>" + json.dumps({"codes": [128266] * 14, "whole": True}))
elif name == "feeling.py":
    said = json.loads(open(${JSON.stringify(say)}).read().split("\\n")[-2])["text"]
    if os.path.exists(${JSON.stringify(lose)}): said = said.split("<")[0]
    words, sound, at = [], array.array("h"), 0
    for word in re.sub(r"<[^>]*>", "", said).split():
        words.append({"text": word, "start": at, "end": at + 0.3})
        sound.extend(int(9000 * math.sin(i / 9)) for i in range(7200))
        rest = 24000 if re.search(r"[.?!]$", word) else 1200
        sound.extend([0] * rest); at += 0.3 + rest / 24000
    with wave.open(job["out"], "wb") as w: w.setparams((1, 2, 24000, 0, "NONE", "NONE")); w.writeframes(sound.tobytes())
    open(${JSON.stringify(path.join(dir, 'words.json'))}, "w").write(json.dumps(words))
elif name == "listen.py": print(open(${JSON.stringify(path.join(dir, 'words.json'))}).read())
`);
const python = (file) => {
  const real = fs.existsSync(file) ? `${file}.real` : null;
  if (real) fs.renameSync(file, real);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `#!/bin/sh\ncase "$1" in *feeling.py|*listen.py) exec python3 "${stand}" "$@";; esac\n${real ? `exec "${real}" "$@"` : 'exit 1'}\n`, { mode: 0o755 });
};
python(path.join(local, 'venv/bin/python'));
python(path.join(local, 'voice/venv/bin/python'));
const put = (file) => { fs.mkdirSync(path.dirname(path.join(local, file)), { recursive: true }); fs.writeFileSync(path.join(local, file), ''); };
put('voice/parakeet-110m-en/model.int8.onnx');
const asked = () => (fs.existsSync(say) ? fs.readFileSync(say, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);

const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { cued, partsOf } = await import('../src/feeling.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); });
async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function finished(id) {
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) {
      assert.equal(run.status, 'done', run.error);
      const p = (await call('GET', `/api/projects/${id}`)).body;
      if (!p.toApprove.length) return p;
      await call('POST', `/api/projects/${id}/parts/approve`, {});
    }
    await new Promise((r) => setTimeout(r, 40));
  }
}

test('acting cues become sounds that the voice knows, and the others are left out', () => {
  assert.equal(cued('[quiet] Hey. [soft nervous laugh] You [swallows] left, [shaky exhale] and [voice cracking, almost whispering] I [long pause] cried.'), 'Hey. <chuckle> You <gulp> left, <exhale> and <cry> I ... cried.');
});

test('a long script is said in equal parts, and no line is lost or cut', () => {
  const lines = Array.from({ length: 14 }, (_, i) => `${'word '.repeat(9)}end${i}.`);
  const parts = partsOf(lines);
  assert.deepEqual(parts.flat(), lines);
  assert.deepEqual(parts.map((p) => p.length), [5, 4, 5]);
  assert.equal(partsOf(['Hey, Bill.', 'One more.']).length, 1);
});

let id;
test('it takes over from the plain voice once it is installed, and nothing went wrong', async () => {
  const { body } = await call('POST', '/api/projects', { idea: 'Bill is out of gas', mode: 'gaming', setup: { seconds: 20 }, options: { narrator: true }, then: 'pictures' });
  id = body.id;
  await finished(id);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  let p = await finished(id);
  assert.match(p.exports[0].warnings.join(' '), /flatter than the emotional narrator/);
  assert.equal(asked().length, 0);

  put('voice/maya1/model.safetensors');
  put('voice/maya1/decoder.onnx');
  assert.equal((await call('GET', '/api/narrator')).body.here, true);
  p = await call('GET', `/api/projects/${id}`).then((r) => r.body);
  assert.notEqual(p.exports[0].key, p.filmKey);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  p = await finished(id);
  assert.deepEqual(p.exports[0].warnings || [], []);
  assert.equal(p.exports[0].key, p.filmKey);
  assert.deepEqual(p.scenes.map((s) => !!p.shots[s.id].take), LINES.map(Boolean));
  assert.equal(asked().length, 1);
  assert.equal(asked()[0].text, "Hey, Bill. <chuckle> You don't remember me, do you? <gulp> I brought the gas.");
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  await finished(id);
  assert.equal(asked().length, 1, 'the same words are not said again');
});

test('when words are missing it tries again, and then the plain voice says them', async () => {
  fs.writeFileSync(lose, '');
  const { body } = await call('GET', `/api/projects/${id}`);
  await call('PUT', `/api/projects/${id}`, { scenes: body.scenes.map((s, i) => (i ? s : { ...s, narration: 'Hello, Bill.' })) });
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  const p = await finished(id);
  assert.equal(asked().length, 4);
  assert.equal(new Set(asked().slice(1).map((a) => a.seed)).size, 3);
  assert.match(p.exports[0].warnings.join(' '), /A free voice .* left out words/);
  assert.notEqual(p.exports[0].key, p.filmKey, 'it can be made again');
});
