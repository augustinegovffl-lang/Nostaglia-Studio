// Tiny JSON-file storage. Everything lives under DATA_DIR (default ./data).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ID_RE = /^[a-z0-9-]{1,64}$/;

export function dataDir() {
  return path.resolve(process.env.NOSTALGIA_DATA_DIR || 'data');
}

export function isValidId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

export function newId() {
  return crypto.randomUUID();
}

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

// Write to a temp file then rename, so a crash never leaves half-written JSON.
export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

export function projectDir(id) {
  if (!isValidId(id)) throw new Error('invalid project id');
  return path.join(dataDir(), 'projects', id);
}

export function listProjects() {
  const root = path.join(dataDir(), 'projects');
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter(isValidId)
    .map((id) => readJson(path.join(root, id, 'project.json'), null))
    .filter(Boolean)
    .map(({ id, title, idea, updatedAt, from }) => ({ id, title, idea, updatedAt, ...(from && { from }) })) // from: 'autopilot' or 'lab', when no person started it
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function getProject(id) {
  if (!isValidId(id)) return null;
  return readJson(path.join(projectDir(id), 'project.json'), null);
}

export function saveProject(project) {
  project.updatedAt = new Date().toISOString();
  writeJson(path.join(projectDir(project.id), 'project.json'), project);
  return project;
}
// The app has brought something in it up to date by itself, such as a newer painting of its place. Nobody has worked on it, so it keeps its place in the list, and the
// film on the first page stays the one that somebody works on, see theFilm() in src/autopilot/directed.js.
export function saveQuietly(project) {
  const file = path.join(projectDir(project.id), 'project.json');
  const { atime, mtime } = fs.statSync(file);
  writeJson(file, project);
  fs.utimesSync(file, atime, mtime);
  return project;
}

// A new video that looks exactly like one that is there already and that nobody has touched: then the older one is opened, and the list doesn't
// fill with empty ones. Only the marks that say which one it is may differ. Gives back the one to open.
const bare = ({ id, createdAt, updatedAt, scenes = [], ...rest }) => JSON.stringify({ ...rest, scenes: scenes.map(({ id: own, ...s }) => s) });
export function orUntouched(fresh) {
  const same = bare(JSON.parse(JSON.stringify(fresh)));
  const older = listProjects().map((p) => getProject(p.id)).find((p) => p.id !== fresh.id && bare(p) === same);
  if (!older) return fresh;
  deleteProject(fresh.id);
  return saveProject(older);
}

export function deleteProject(id) {
  fs.rmSync(projectDir(id), { recursive: true, force: true });
}
