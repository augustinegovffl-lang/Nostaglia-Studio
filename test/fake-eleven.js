// A stand-in for ElevenLabs. In its takes every word is a tone of 0.3 s, a breath of noise comes before every line but the first, and
// lines are 1.2 s apart.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

export const KEY = `sk_${'b'.repeat(40)}`;
export const SEAN = { voice_id: 'v1', name: 'Sean - Expressive and Conversational' };
const ALL = 121000;

// plan: what the account looks like, to be changed by a test. slow: how many milliseconds it takes to answer. asked: every take that was
// asked for. again: 'all' or 'last', the lines whose last word the voice says once more, as real ones do now and then. Nobody wrote that. drawl: how many times longer it takes from
// one word to the next.
export async function fakeEleven(dir) {
  const plan = { left: 100000, voices: [{ voice_id: 'v2', name: 'Seana' }, SEAN], library: [], letters: true, busy: 0, slow: 0, drawl: 1, strict: false, added: [] };
  const asked = [];
  function takeOf(text) {
    const [characters, starts, ends, sounds] = [[], [], [], []];
    let at = 0.2;
    const lines = text.split('\n');
    for (const [n, line] of lines.entries()) {
      if (sounds.length) sounds.push(['anoisesrc=a=0.1', at - 0.45, 0.2]);
      for (const part of line.split(/(\[[^\]]*\]|\s+)/).filter(Boolean)) {
        const word = !/^[[\s]/.test(part);
        for (const letter of part) { characters.push(letter); starts.push(at); ends.push(word ? at + 0.3 : at); }
        if (word) { sounds.push(['sine=frequency=300', at, 0.3]); at += 0.35 * plan.drawl; }
      }
      characters.push('\n'); starts.push(at); ends.push(at);
      if (plan.again === 'all' || (plan.again && n === lines.length - 1)) sounds.push(['sine=frequency=300', at + 0.25, 0.3]);
      at += 1.2;
    }
    const file = path.join(dir, 'take.mp3');
    const inputs = sounds.flatMap(([kind, , seconds]) => ['-f', 'lavfi', '-i', `${kind}:d=${seconds}`]);
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', `${sounds.map(([, from], i) => `[${i}]adelay=${Math.round(from * 1000)}:all=1[s${i}]`).join(';')};${sounds.map((_, i) => `[s${i}]`).join('')}amix=inputs=${sounds.length}:normalize=0[a]`, '-map', '[a]', file], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return { audio_base64: fs.readFileSync(file).toString('base64'), alignment: plan.letters ? { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } : null };
  }
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const json = (status, data, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(data)); };
    if (req.url.startsWith('/sample/')) { res.writeHead(200, { 'content-type': 'audio/mpeg' }); return res.end('a sample'); }
    if (req.headers['xi-api-key'] !== KEY) return json(401, { detail: { status: 'invalid_api_key', message: `bad ${req.headers['xi-api-key']}` } });
    // A key that was just made and may do nothing yet, word for word as ElevenLabs answers since 2026.
    if (plan.restricted) return json(401, { detail: { type: 'authentication_error', code: 'unauthorized', message: 'The API key you used is missing the permission user_read to execute this operation.', status: 'missing_permissions', request_id: 'r1' } });
    if (req.url === '/v1/user/subscription') return json(200, { character_count: ALL - plan.left, character_limit: ALL, next_character_count_reset_unix: 1893456000 });
    if (req.url.startsWith('/v2/voices')) return json(200, { voices: plan.voices });
    if (req.url.startsWith('/v1/shared-voices')) return json(200, { voices: plan.library });
    if (req.url.startsWith('/v1/voices/add/') && plan.readOnly) return json(401, { detail: { status: 'missing_permissions', message: 'The API key you used is missing the permission voices_write' } });
    if (req.url.startsWith('/v1/voices/add/')) { const id = req.url.split('/').at(-1); plan.added.push(id); return json(200, { voice_id: id }); }
    if (req.url.startsWith('/v1/voices/')) return json(200, { preview_url: `${process.env.NOSTALGIA_ELEVENLABS_URL}/sample/x.mp3` });
    if (plan.busy) { plan.busy -= 1; return json(429, { detail: { status: 'too_many_concurrent_requests' } }); }
    if (plan.refuse) { const { http: number = 400, ...detail } = typeof plan.refuse === 'string' ? { status: plan.refuse } : plan.refuse; return json(number, { detail: { ...detail, message: `${JSON.parse(Buffer.concat(chunks)).text} is refused` } }); }
    const id = req.url.split('/')[3];
    if (plan.strict && !plan.added.includes(id)) return json(404, { detail: { status: 'voice_not_found' } });
    asked.push({ url: req.url, voice: id, ...JSON.parse(Buffer.concat(chunks)) });
    const cost = asked.at(-1).text.length;
    plan.left -= cost;
    if (plan.slow) await new Promise((r) => { setTimeout(r, plan.slow); });
    return json(200, takeOf(asked.at(-1).text), { 'character-cost': String(cost) });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  process.env.NOSTALGIA_ELEVENLABS_URL = `http://127.0.0.1:${server.address().port}`;
  return { plan, asked, close: () => server.close() };
}
