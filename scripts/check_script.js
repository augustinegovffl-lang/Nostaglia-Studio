// Checks a script from the Terminal: node scripts/check_script.js --mode town --seconds 70 [--title "…"] [--cover "…"] [--json] story.txt
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { inShort } from '../public/script-page.js';
import { scriptLines } from '../public/script-lines.js';
import { packHooks, packTitle } from '../src/pack.js';
import { checkScript, checkTitle, KINDS } from '../src/story/index.js';

const { values: { mode, seconds, title, cover, json }, positionals: [file] } = parseArgs({
  allowPositionals: true, options: { mode: { type: 'string', default: 'town' }, seconds: { type: 'string', default: '70' }, title: { type: 'string' }, cover: { type: 'string' }, json: { type: 'boolean' } },
});
if (!file || !KINDS[mode]) {
  console.error(`node scripts/check_script.js --mode ${Object.keys(KINDS).join('|')} --seconds 70 story.txt`);
  process.exit(1);
}
const lines = scriptLines(fs.readFileSync(file, 'utf8'));
const check = checkScript({ mode, lines, seconds: Number(seconds) });
const pair = title || cover ? checkTitle({ mode, title, cover, lines }) : null;
const [hook] = await packHooks(lines.slice(0, 1)) ?? [];
const packed = await packTitle(title, cover);
if (json) console.log(JSON.stringify({ check, title: pair, pack: { hook, title: packed } }, null, 1));
else {
  console.log(`${KINDS[mode].name}, ${seconds} seconds, ${check.words} words\n${inShort(check)}\n`);
  for (const { id, points, of, evidence } of check.parts) console.log(`${id}  ${points} of ${of}\n${evidence.map((e) => `  ${e.good ? 'yes' : 'NO '} ${e.text}${e.kind === 'judged' ? ' (an impression)' : ''}`).join('\n')}`);
  for (const f of [...check.findings, ...(pair?.findings ?? [])]) console.log(`\n${f.serious ? 'Fix this: ' : ''}${f.text} ${f.fix}${f.line >= 0 && f.line !== null ? `\n  line ${f.line + 1}: ${lines[f.line]}` : ''}`);
  if (check.slow.length) console.log(`\nWhere it might drag, a guess from the words: ${check.slow.map((s) => `${s.at} s`).join(', ')}`);
  if (hook) console.log(`\nSecond opinion, not counted: hookscore.py ${hook.verdict} of 100${packed ? `, title.py ${packed.score} of 100` : ''}`);
  console.log(`\nNot known from words: ${check.unverified.join(', ')}.`);
}
