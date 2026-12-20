// Nostalgia Studio: local-first server. No dependencies, no paid APIs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as store from './src/storage.js';
import { generateStoryboard, sanitizeScenes, cleanIdea } from './src/storyboard.js';
import * as budget from './src/budget.js';
import { renderTestVideo, ffmpegCaps } from './src/video.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 5173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 256 * 1024) throw new HttpError(413, 'request body too large');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid JSON');
  }
}

function needProject(id) {
  const p = store.getProject(id);
  if (!p) throw new HttpError(404, 'project not found');
  return p;
}

function serveFile(res, file, root) {
  const resolved = path.resolve(file);
  if (!resolved.startsWith(path.resolve(root) + path.sep)) throw new HttpError(404, 'not found');
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new HttpError(404, 'not found');
  res.writeHead(200, {
    'content-type': MIME[path.extname(resolved)] || 'application/octet-stream',
    'content-length': fs.statSync(resolved).size,
  });
  fs.createReadStream(resolved).pipe(res);
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean);
  const m = req.method;

  // Only accept JSON writes from this page (blocks simple cross-site form posts).
  if (m !== 'GET' && m !== 'HEAD' && !String(req.headers['content-type'] || '').startsWith('application/json')) {
    throw new HttpError(415, 'content-type must be application/json');
  }

  if (parts[0] === 'api') {
    const [, a, b, c, d] = parts;

    if (a === 'health' && m === 'GET') return send(res, 200, { ok: true, ffmpeg: await ffmpegCaps() });

    if (a === 'budget' && m === 'GET') {
      return send(res, 200, { ...budget.budgetStatus(), approvals: budget.listApprovals() });
    }

    if (a === 'approvals' && b && c === 'decide' && m === 'POST') {
      return send(res, 200, budget.decideApproval(b, await readBody(req)));
    }

    if (a === 'projects') {
      if (!b && m === 'GET') return send(res, 200, store.listProjects());
      if (!b && m === 'POST') {
        const body = await readBody(req);
        const idea = cleanIdea(body.idea);
        if (!idea) throw new HttpError(400, 'Enter a nostalgia idea first.');
        const project = {
          id: store.newId(),
          title: idea.length > 48 ? idea.slice(0, 45) + '...' : idea,
          idea,
          scenes: generateStoryboard(idea, body.sceneCount),
          exports: [],
          createdAt: new Date().toISOString(),
        };
        return send(res, 201, store.saveProject(project));
      }
      if (b && !c) {
        if (m === 'GET') return send(res, 200, needProject(b));
        if (m === 'PUT') {
          const project = needProject(b);
          const body = await readBody(req);
          if (body.title !== undefined) project.title = String(body.title).trim().slice(0, 80) || project.title;
          if (body.idea !== undefined) project.idea = cleanIdea(body.idea) || project.idea;
          if (body.scenes !== undefined) project.scenes = sanitizeScenes(body.scenes);
          return send(res, 200, store.saveProject(project));
        }
        if (m === 'DELETE') {
          needProject(b);
          store.deleteProject(b);
          return send(res, 200, { ok: true });
        }
      }
      if (b && c === 'regenerate' && m === 'POST') {
        const project = needProject(b);
        const body = await readBody(req);
        project.scenes = generateStoryboard(project.idea, body.sceneCount ?? project.scenes.length);
        return send(res, 200, store.saveProject(project));
      }
      if (b && c === 'estimate' && m === 'GET') {
        return send(res, 200, budget.estimatePaid(needProject(b).scenes));
      }
      if (b && c === 'export' && m === 'POST') {
        const project = needProject(b);
        const result = await renderTestVideo(project);
        const fresh = needProject(b); // re-read in case scenes were saved during the render
        fresh.exports = [result, ...(fresh.exports || [])].slice(0, 10);
        store.saveProject(fresh);
        return send(res, 200, result);
      }
      if (b && c === 'approvals' && !d && m === 'POST') {
        return send(res, 201, budget.requestApproval(needProject(b)));
      }
      if (b && c === 'paid-generate' && m === 'POST') {
        const body = await readBody(req);
        return send(res, 200, budget.runPaidGeneration(body.approvalId, needProject(b)));
      }
    }
    throw new HttpError(404, 'unknown endpoint');
  }

  if (parts[0] === 'files' && m === 'GET') {
    const [, id, folder, file] = parts;
    if (!store.isValidId(id) || !['exports', 'frames'].includes(folder) || !/^[\w.-]+$/.test(file || '')) {
      throw new HttpError(404, 'not found');
    }
    return serveFile(res, path.join(store.projectDir(id), folder, file), store.dataDir());
  }

  if (m === 'GET') {
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    return serveFile(res, path.join(PUBLIC, rel), PUBLIC);
  }
  throw new HttpError(404, 'not found');
}

export function createServer() {
  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      const status = err.status || (/not found|already running|no scenes|required/i.test(err.message) ? 400 : 500);
      if (status >= 500) console.error(err);
      if (!res.headersSent) send(res, status, { error: err.message });
      else res.end();
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  budget.loadConfig(); // fail fast on a broken budget config
  createServer().listen(PORT, HOST, () => {
    console.log(`Nostalgia Studio running at http://${HOST}:${PORT}`);
    console.log(`Data folder: ${store.dataDir()}`);
  });
}
