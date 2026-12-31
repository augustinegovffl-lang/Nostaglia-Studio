// The report of the test of this Mac. As one page that opens everywhere, with its pictures inside, to send to Claude, and as a text to paste.
// First what works, in the words of the person's own list. Behind that every number, for whoever has to find out why something does not.
// No key, no name and no folder of the person is in it.
import fs from 'node:fs';
import { GB } from '../autopilot/guard.js';
import { version } from '../autopilot/letter.js';
import { plainPath } from './here.js';
import { describeTest, lastTest, shownFile } from './index.js';
import { lastWords } from './second.js';

const MARK = { ok: '✓', part: '◐', bad: '✗', left: '–', waiting: '–', working: '…' };
const WORD = { ok: 'works', part: 'works in part', bad: 'does not work', left: 'not tried', waiting: 'not tried', working: 'being tried' };
const when = (at) => (at ? new Date(at).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const long = (s) => (s < 90 ? `${Math.max(1, Math.round(s))} s` : `${(s / 60).toFixed(1)} min`);
const gb = (n) => `${(n / GB).toFixed(1)} GB`;
export const summary = ({ counted, state }) => `${counted.ok} of ${counted.of} work on this Mac${counted.tried < counted.of ? `, ${counted.of - counted.tried} ${counted.of - counted.tried === 1 ? 'was' : 'were'} not tried` : ''}${state === 'stopped' ? '. The test was stopped before its end' : ''}.`;

export function reportText() {
  const [t, r] = [describeTest(), lastTest()];
  if (!r) return '';
  const lines = [`Nostalgia Studio, test of this Mac. ${when(r.began)}, version ${version()}.`, summary(t), ''];
  for (const s of t.stations) {
    lines.push(`${MARK[s.state]} ${s.name}: ${WORD[s.state]}${s.took ? `, ${long(s.took)}` : ''}${r.stations[s.id]?.most ? `, at most ${gb(r.stations[s.id].most)} of memory` : ''}`);
    if (s.says) lines.push(`    ${s.says}`);
    for (const n of s.notes) lines.push(`    ${n.ok === null ? '–' : n.ok ? '✓' : '✗'} ${n.name}. ${n.says}${n.took ? ` (${long(n.took)}${n.memory ? `, ${gb(n.memory)}` : ''})` : ''}`);
    if (s.error) lines.push(`    It broke off: ${s.error}`);
  }
  return plainPath(lines.join('\n'));
}

const safe = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inside = (file, type) => { try { return `data:${type};base64,${fs.readFileSync(shownFile(file)).toString('base64')}`; } catch { return null; } };
export function reportPage() {
  const [t, r] = [describeTest(), lastTest()];
  if (!r) return null;
  const part = (s) => {
    const mine = r.stations[s.id];
    const pictures = (mine?.shown ?? []).map(({ says, file }) => { const src = inside(file, 'image/jpeg'); return src ? `<figure><img src="${src}" alt="${safe(says)}"><figcaption>${safe(says)}</figcaption></figure>` : ''; }).join('');
    const film = mine?.film && inside(mine.film.file, 'video/mp4');
    return `<section class="${s.state}"><h2><b>${MARK[s.state]}</b> ${safe(s.name)} <small>${WORD[s.state]}${s.took ? `, ${long(s.took)}` : ''}</small></h2><p>${safe(s.about)}</p>${s.says ? `<p>${safe(s.says)}</p>` : ''}
<ul>${s.notes.map((n) => `<li class="${n.ok === null ? 'left' : n.ok ? 'ok' : 'bad'}"><b>${n.ok === null ? '–' : n.ok ? '✓' : '✗'}</b> ${safe(n.name)}<br><span>${safe(n.says)}</span></li>`).join('')}</ul>${s.error ? `<p class="error">It broke off: ${safe(s.error)}</p>` : ''}${pictures}${film ? `<figure><video controls playsinline src="${film}"></video><figcaption>${safe(mine.film.says)}</figcaption></figure>` : ''}</section>`;
  };
  // Everything that was measured, for Claude. The pictures are above already.
  const numbers = plainPath(JSON.stringify({ version: version(), ...r, app: lastWords(4000) }, null, 1));
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nostalgia Studio: the test of this Mac</title>
<style>
body{background:#0b0c0a;color:#eceee6;font:16px/1.5 -apple-system,"Helvetica Neue",Arial,sans-serif;margin:0 auto;max-width:820px;padding:32px 20px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:19px;margin:0}h2 b{display:inline-block;width:1.2em}h2 small{color:#a4a89a;font-weight:400}
section{border-top:1px solid #2b2e26;margin-top:22px;padding-top:18px}section p{color:#a4a89a;margin:4px 0 8px 1.5em}ul{list-style:none;margin:0;padding:0 0 0 1.5em}li{margin:8px 0}li span{color:#a4a89a;padding-left:1.3em;display:inline-block}
.ok b{color:#d4ff00}.bad b{color:#ff6b57}.part b{color:#ffc24b}.left b,.waiting b{color:#a4a89a}.error{color:#ff6b57!important}figure{margin:14px 0 14px 1.5em}img,video{max-width:100%;border-radius:8px}video{max-width:260px}figcaption{color:#a4a89a;font-size:14px}pre{white-space:pre-wrap;word-break:break-word;font-size:12px;color:#a4a89a}
</style></head><body>
<h1>${safe(summary(t).replace(/\.$/, ''))}</h1><p>Nostalgia Studio, test of this Mac, ${safe(when(r.began))}, version ${safe(version())}</p>
${t.stations.map(part).join('\n')}
<section><h2>The numbers behind it, for Claude</h2><details><summary>Show them</summary><pre id="numbers">${safe(numbers)}</pre></details></section>
</body></html>`;
}
export const reportName = () => `Nostalgia test of this Mac ${new Date(lastTest()?.began ?? Date.now()).toLocaleDateString('en-CA')}.html`;
