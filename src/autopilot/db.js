// The memory of the Autopilot and the AI Lab: one database file on this Mac, <data>/autopilot.sqlite. It holds the line of jobs with a
// checkpoint after every step, what was inspected, repaired, compared and measured, and what somebody said about it. The videos
// themselves stay where they always were, in their projects, and what every picture and clip was made with stays in record.js.
//
// It is SQLite, which comes with Node, so nothing has to be installed. A change is either written completely or not at all, also when the
// power goes out in the middle of it.
import fs from 'node:fs';
import path from 'node:path';
import { dataDir, newId } from '../storage.js';

const file = () => path.join(dataDir(), 'autopilot.sqlite');
const now = () => new Date().toISOString();

// Every step up from an older database. Never change one that is out, add another one.
const STEPS_UP = [`
  CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
  CREATE TABLE jobs (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, state TEXT NOT NULL, origin TEXT NOT NULL, place REAL NOT NULL,
    project TEXT, experiment TEXT, wants TEXT NOT NULL, step TEXT, note TEXT, error TEXT, tries INTEGER NOT NULL DEFAULT 0, later TEXT, result TEXT,
    made TEXT NOT NULL, began TEXT, ended TEXT, worked REAL NOT NULL DEFAULT 0
  ) STRICT;
  CREATE INDEX jobs_state ON jobs (state, place);
  CREATE TABLE steps (job TEXT NOT NULL, name TEXT NOT NULL, state TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, began TEXT, ended TEXT, gave TEXT, error TEXT, PRIMARY KEY (job, name)) STRICT;
  CREATE TABLE events (id INTEGER PRIMARY KEY, at TEXT NOT NULL, job TEXT, level TEXT NOT NULL, text TEXT NOT NULL, more TEXT) STRICT;
  CREATE INDEX events_at ON events (at);
  CREATE TABLE inspections (
    id TEXT PRIMARY KEY, at TEXT NOT NULL, job TEXT, project TEXT, experiment TEXT, file TEXT, mode TEXT, title TEXT, by_rules INTEGER NOT NULL, seconds REAL, report TEXT NOT NULL,
    earned REAL, possible REAL, percent REAL, band TEXT NOT NULL, critical INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX inspections_project ON inspections (project, at);
  CREATE TABLE repairs (
    id TEXT PRIMARY KEY, at TEXT NOT NULL, job TEXT, project TEXT NOT NULL, scene TEXT NOT NULL, n INTEGER, mode TEXT, what TEXT NOT NULL, step TEXT, why TEXT, try INTEGER NOT NULL,
    outcome TEXT NOT NULL, before TEXT, after TEXT, seconds REAL
  ) STRICT;
  CREATE TABLE experiments (id TEXT PRIMARY KEY, at TEXT NOT NULL, title TEXT NOT NULL, wants TEXT NOT NULL, variable TEXT NOT NULL, state TEXT NOT NULL, story TEXT, picked TEXT, sure REAL, reasons TEXT, mine TEXT, mine_at TEXT, blind INTEGER, note TEXT) STRICT;
  CREATE TABLE versions (id TEXT PRIMARY KEY, experiment TEXT NOT NULL, letter TEXT NOT NULL, label TEXT NOT NULL, change TEXT NOT NULL, project TEXT, file TEXT, inspection TEXT, weak TEXT, kept INTEGER NOT NULL DEFAULT 0, error TEXT) STRICT;
  CREATE TABLE comparisons (id INTEGER PRIMARY KEY, at TEXT NOT NULL, experiment TEXT NOT NULL, aspect TEXT NOT NULL, by_whom TEXT NOT NULL, first TEXT NOT NULL, second TEXT NOT NULL, chose TEXT, sure REAL, why TEXT) STRICT;
  CREATE TABLE feedback (id INTEGER PRIMARY KEY, at TEXT NOT NULL, project TEXT, file TEXT, scene TEXT, experiment TEXT, mode TEXT, kind TEXT NOT NULL, value REAL, words TEXT, about TEXT, score REAL) STRICT;
  CREATE TABLE usage (id INTEGER PRIMARY KEY, at TEXT NOT NULL, job TEXT, step TEXT NOT NULL, seconds REAL NOT NULL, memory REAL, swap REAL, disk REAL, credits REAL NOT NULL DEFAULT 0, dollars REAL NOT NULL DEFAULT 0) STRICT;
`, `
  CREATE TABLE likeness (id INTEGER PRIMARY KEY, at TEXT NOT NULL, project TEXT NOT NULL, file TEXT NOT NULL, mode TEXT NOT NULL, title TEXT, traits TEXT NOT NULL, off INTEGER NOT NULL DEFAULT 0, UNIQUE (project, file)) STRICT;
  CREATE TABLE taste (id INTEGER PRIMARY KEY, at TEXT NOT NULL, mode TEXT NOT NULL, aspect TEXT NOT NULL, choice TEXT NOT NULL, UNIQUE (mode, aspect)) STRICT;
`, `
  ALTER TABLE versions ADD COLUMN checks TEXT;
`];
// What is kept as text and is really something with parts.
const PARTS = new Set(['wants', 'result', 'gave', 'more', 'report', 'before', 'after', 'story', 'reasons', 'change', 'weak', 'checks', 'about', 'traits']);

// Node has it since version 22. Before that the app works as always, only without the Autopilot.
const sqlite = () => process.getBuiltinModule?.('node:sqlite') ?? null;
export const canRemember = () => !!sqlite();
export const isThere = () => fs.existsSync(file());

let open = null; // { from, db, asked }
function connect() {
  const from = file();
  if (open?.from === from) return open;
  open?.db.close();
  open = null;
  const lite = sqlite();
  if (!lite) throw Object.assign(new Error('The Autopilot needs a newer version of Node. Paste the install line again to get it.'), { status: 409 });
  fs.mkdirSync(path.dirname(from), { recursive: true });
  const Database = lite.Database ?? lite.DatabaseSync;
  let db = null;
  const start = () => {
    db = new Database(from);
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
    if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok') throw new Error('the database is damaged');
  };
  try {
    start();
  } catch (err) {
    if (!/not a database|malformed|damaged/i.test(err.message)) throw err;
    // A damaged file is put aside and never deleted, and the Autopilot begins a new one. No video is in there.
    try { db?.close(); } catch { /* it was never open */ }
    const aside = `${from}.damaged-${Date.now()}`;
    fs.renameSync(from, aside);
    for (const more of ['-wal', '-shm']) fs.rmSync(from + more, { force: true });
    console.error(`The memory of the Autopilot was damaged. It is now ${aside}`);
    start();
  }
  const { user_version: at } = db.prepare('PRAGMA user_version').get();
  for (let n = at; n < STEPS_UP.length; n += 1) db.exec(`BEGIN; ${STEPS_UP[n]} PRAGMA user_version = ${n + 1}; COMMIT;`);
  open = { from, db, asked: new Map() };
  return open;
}
export function close() {
  open?.db.close();
  open = null;
}

const ask = (sql) => {
  const { db, asked } = connect();
  if (!asked.has(sql)) asked.set(sql, db.prepare(sql));
  return asked.get(sql);
};
const forFile = (v) => (v === undefined || v === null ? null : typeof v === 'boolean' ? Number(v) : typeof v === 'object' ? JSON.stringify(v) : v);
const parts = (text) => { try { return JSON.parse(text); } catch { return text; } };
const asRow = (row) => (row ? Object.fromEntries(Object.entries(row).map(([k, v]) => [k, PARTS.has(k) && typeof v === 'string' ? parts(v) : v])) : null);

export const all = (sql, ...values) => ask(sql).all(...values.map(forFile)).map(asRow);
export const one = (sql, ...values) => asRow(ask(sql).get(...values.map(forFile)));
export const change = (sql, ...values) => ask(sql).run(...values.map(forFile));
// Several changes that only make sense together.
export function together(work) {
  const { db } = connect();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
// Names of tables and columns only ever come from this app, never from outside.
export function add(table, values) {
  const names = Object.keys(values);
  const { lastInsertRowid } = change(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, ...Object.values(values));
  return values.id ?? Number(lastInsertRowid);
}
export function edit(table, id, values) {
  const names = Object.keys(values);
  change(`UPDATE ${table} SET ${names.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`, ...Object.values(values), id);
}

// ---------- Settings ----------
export function setting(name, usual = null) {
  if (!open && !isThere()) return usual;
  const row = one('SELECT value FROM settings WHERE name = ?', name);
  return row ? JSON.parse(row.value) : usual;
}
export const setSetting = (name, value) => { change('INSERT INTO settings (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value', name, JSON.stringify(value)); return value; };

// The memory of the copy of the app that the test of this Mac works with, see src/mactest. It is only read.
function inside(from, read) {
  const lite = sqlite();
  if (!lite || !fs.existsSync(from)) return null;
  const db = new (lite.Database ?? lite.DatabaseSync)(from, { readOnly: true });
  try { return read(db); } finally { db.close(); }
}
export const settingIn = (from, name) => inside(from, (db) => { const row = db.prepare('SELECT value FROM settings WHERE name = ?').get(name); return row ? JSON.parse(row.value) : null; });
// What a step of a job gave.
export const gaveIn = (from, job, step) => inside(from, (db) => { const row = db.prepare('SELECT gave FROM steps WHERE job = ? AND name = ?').get(job, step); return row?.gave ? JSON.parse(row.gave) : null; });
// Whether nothing in it is torn, as SQLite itself checks it.
export const isWhole = (from) => inside(from, (db) => Object.values(db.prepare('PRAGMA integrity_check').get())[0] === 'ok');

// ---------- What happened ----------
// level: 'info', 'good', 'warn' or 'bad'. text: one sentence for the page.
export const note = (text, { job = null, level = 'info', more = null } = {}) => add('events', { at: now(), job, level, text, more });

// ---------- What it took ----------
export const used = ({ job = null, step, seconds, memory = null, swap = null, disk = null, credits = 0, dollars = 0 }) => add('usage', { at: now(), job, step, seconds, memory, swap, disk, credits, dollars });

export { newId, now };
