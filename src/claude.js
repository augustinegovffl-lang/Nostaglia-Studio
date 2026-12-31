// Claude as the script writer. It costs money, so it only works after somebody adds their own key in the app, it never goes past
// the limits below, and every script's real price is written down. Pictures, clips and voices never go through here.
//
// The key is kept in <data>/claude.json, which only this user can read. It is never sent to the page, logged or put in an error.
// What is sent to Anthropic is the text of the question: the idea, the settings, and lines of stories that were liked before.
import fs from 'node:fs';
import path from 'node:path';
import { itTook, mayGoOnline, onlyHere, staysHere } from './alone.js';
import { dataDir, readJson, writeJson } from './storage.js';

export const MODEL = 'claude-opus-5-6';
const PRICE = { input: 4 / 1e6, cacheWrite: 5 / 1e6, cacheRead: 0.2 / 1e6, output: 20 / 1e6 }; // dollars for each token, platform.claude.com, December 2026
const LIMIT = { least: 0.5, most: 50, usual: 5 }; // dollars a month
const PER_SCRIPT = 0.25; // dollars, also when a story is written twice
const LEAST_ANSWER = 3000; // tokens. With less room than this an answer would be cut off, and paid for nothing.
const MOST_ANSWER = 12000;
const FIRST_GUESS = 0.1; // until real prices are known

const keyFile = () => path.join(dataDir(), 'claude.json');
const spendingFile = () => path.join(dataDir(), 'claude-spending.json');
const saved = () => ({ key: '', on: false, limitUsd: LIMIT.usual, ...readJson(keyFile(), {}) });
const spending = () => readJson(spendingFile(), []);
const cents = (usd) => Math.round(usd * 1000) / 1000;

function save(settings) {
  // Made private before the key is in it.
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.closeSync(fs.openSync(keyFile(), 'a', 0o600));
  fs.chmodSync(keyFile(), 0o600);
  fs.writeFileSync(keyFile(), JSON.stringify(settings));
}

const month = (date) => `${date.getFullYear()}-${date.getMonth()}`;
export const spentThisMonth = () => spending().filter((s) => month(new Date(s.at)) === month(new Date())).reduce((n, s) => n + s.usd, 0);

// What one script usually costs here: the middle of the last ones.
function usualPrice() {
  const each = new Map();
  for (const { script, usd } of spending()) each.set(script, (each.get(script) || 0) + usd);
  const last = [...each.values()].slice(-9).sort((a, b) => a - b);
  return last.length ? last[Math.floor(last.length / 2)] : FIRST_GUESS;
}

// What the page may know. Never the key itself.
export function claudeStatus() {
  const { key, on, limitUsd } = saved();
  const spent = spentThisMonth();
  return { hasKey: !!key, on: !!key && on && !staysHere('claude'), onlyHere: onlyHere(), limitUsd, spentUsd: cents(spent), usualUsd: cents(usualPrice()), measured: spending().length > 0, mostUsd: PER_SCRIPT, room: spent + PER_SCRIPT <= limitUsd };
}
export const claudeWrites = () => claudeStatus().on;

const problem = (message, status = 400) => Object.assign(new Error(message), { status });

async function connect(key) {
  mayGoOnline('claude');
  let Anthropic;
  try {
    ({ default: Anthropic } = await import('@anthropic-ai/sdk'));
  } catch {
    throw problem('the part that talks to Claude is not installed. Paste the install line again to add it');
  }
  // Only the key from the app counts, whatever else is set on this computer.
  return { Anthropic, client: new Anthropic({ apiKey: key, authToken: null, baseURL: process.env.NOSTALGIA_CLAUDE_URL || 'https://api.anthropic.com' }) };
}

// In plain words, and without anything from the request.
function explain(err, Anthropic) {
  if (/credit balance/i.test(err.message)) return problem('your Claude account has no credit left');
  if (err instanceof Anthropic.AuthenticationError) return problem('Claude did not accept the key');
  if (err instanceof Anthropic.PermissionDeniedError || err instanceof Anthropic.NotFoundError) return problem(`this key may not use ${MODEL}`);
  if (err instanceof Anthropic.RateLimitError) return problem('your Claude account has reached its own limit for now');
  if (err instanceof Anthropic.APIConnectionError) return problem('Claude could not be reached. Check the internet connection');
  if (err instanceof Anthropic.APIError) return problem(`Claude had a problem${err.status ? ` (${err.status})` : ''}`);
  return problem('Claude stopped halfway');
}

// Add or remove the key, switch between the writers, or change the limit. A new key is tried first, which is free.
export async function changeClaude({ key, on, limitUsd }) {
  const next = saved();
  if (key !== undefined) {
    next.key = String(key ?? '').trim();
    next.on = !!next.key;
    if (next.key) {
      if (!/^sk-ant-[\w-]{20,}$/.test(next.key)) throw problem('That does not look like a Claude key. It starts with sk-ant-.');
      const { Anthropic, client } = await connect(next.key);
      try {
        await client.models.retrieve(MODEL);
      } catch (err) {
        throw problem(`The key was not saved, because ${explain(err, Anthropic).message}.`);
      }
    }
  }
  if (on !== undefined) next.on = on === true && !!next.key;
  if (limitUsd !== undefined) {
    const limit = Number(limitUsd);
    if (!(limit >= LIMIT.least && limit <= LIMIT.most)) throw problem(`Choose a limit between $${LIMIT.least.toFixed(2)} and $${LIMIT.most}.`);
    next.limitUsd = Math.round(limit * 100) / 100;
  }
  save(next);
  return claudeStatus();
}

const priceOf = (u) => (u.input_tokens || 0) * PRICE.input + (u.cache_creation_input_tokens || 0) * PRICE.cacheWrite + (u.cache_read_input_tokens || 0) * PRICE.cacheRead + (u.output_tokens || 0) * PRICE.output;

// Ask questions for one script. Each question first makes sure that even its longest answer stays under both limits.
// onStop gets a function that ends the question that is being answered.
export function claudeFor(script, onStop = () => {}) {
  let spent = 0;
  function note(usd, atMost = false) {
    spent += usd;
    writeJson(spendingFile(), [...spending(), { script, usd, ...(atMost && { atMost }), at: new Date().toISOString() }].slice(-2000));
    itTook({ dollars: usd });
  }
  // Letters are counted as if every two were a token, which is more than they ever are in English.
  const roomFor = (system, user) => {
    const left = Math.min(PER_SCRIPT - spent, saved().limitUsd - spentThisMonth());
    return Math.min(MOST_ANSWER, Math.floor((left - ((system.length + user.length) / 2) * PRICE.input) / PRICE.output));
  };
  async function ask({ system, user }) {
    const max = roomFor(system, user);
    if (max < LEAST_ANSWER) throw problem(spent ? 'this script reached its limit' : `your limit of $${saved().limitUsd.toFixed(2)} a month is reached`);
    const { Anthropic, client } = await connect(saved().key);
    const stream = client.messages.stream({ model: MODEL, max_tokens: max, output_config: { effort: 'medium' }, system, messages: [{ role: 'user', content: user }] });
    let begun = false;
    stream.on('streamEvent', () => { begun = true; });
    onStop(() => stream.abort());
    let answer;
    try {
      answer = await stream.finalMessage();
    } catch (err) {
      // What was written so far is paid for, but nobody says how much that was, so count the most it can be.
      if (begun) note(max * PRICE.output + ((system.length + user.length) / 2) * PRICE.input, true);
      throw explain(err, Anthropic);
    }
    note(priceOf(answer.usage));
    if (answer.stop_reason === 'refusal') throw problem('Claude did not want to write this one');
    if (answer.stop_reason !== 'end_turn') throw problem('the answer of Claude was cut off');
    return answer.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  }
  return { ask, more: (system, user) => roomFor(system, user) >= LEAST_ANSWER, spent: () => spent };
}
