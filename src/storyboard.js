// Local, template-based storyboard generator. No network, no AI, no cost.
import { newId } from './storage.js';

export const PALETTE = ['#c8553d', '#f28f3b', '#588b8b', '#2d4654', '#8c5383', '#d4a373', '#4a7c59'];

const BEATS = [
  {
    title: 'The hook',
    narration: (idea) => `Remember ${idea}?`,
    visual: (idea) => `Close-up that instantly says "${idea}". Warm film grain, soft light.`,
  },
  {
    title: 'The setting',
    narration: () => 'It always started the same way.',
    visual: () => 'Wide shot of the place where it happened. Faded colors, late afternoon sun.',
  },
  {
    title: 'The details',
    narration: () => 'The sounds. The smells. The little things nobody else noticed.',
    visual: () => 'Quick cuts of small objects and textures from that era.',
  },
  {
    title: 'The moment',
    narration: () => 'And for a second, everything felt simple.',
    visual: () => 'Slow push-in on the single most memorable moment.',
  },
  {
    title: 'The return',
    narration: (idea) => `We grew up. But ${idea} never really left.`,
    visual: () => 'Match cut from then to now. Same framing, different era.',
  },
  {
    title: 'Call back',
    narration: () => 'Tag someone who was there.',
    visual: () => 'Title card over a soft blur of the opening shot.',
  },
];

export const LIMITS = {
  minScenes: 1,
  maxScenes: 12,
  minDuration: 1,
  maxDuration: 15,
  maxIdea: 300,
  maxText: 400,
};

export function cleanIdea(raw) {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LIMITS.maxIdea);
}

export function generateStoryboard(rawIdea, sceneCount = 5) {
  const idea = cleanIdea(rawIdea);
  if (!idea) throw new Error('idea is required');
  const count = clampInt(sceneCount, LIMITS.minScenes, Math.min(LIMITS.maxScenes, BEATS.length), 5);
  // Always keep the hook first and the closing beat last.
  const beats = count >= 2 ? [...BEATS.slice(0, count - 1), BEATS[BEATS.length - 1]] : [BEATS[0]];
  return beats.map((beat, i) => ({
    id: newId(),
    title: beat.title,
    narration: beat.narration(idea),
    visual: beat.visual(idea),
    durationSec: i === 0 ? 2 : 3,
    color: PALETTE[i % PALETTE.length],
  }));
}

// Validate and normalise scenes coming from the browser.
export function sanitizeScenes(scenes) {
  if (!Array.isArray(scenes)) throw new Error('scenes must be an array');
  if (scenes.length > LIMITS.maxScenes) throw new Error(`at most ${LIMITS.maxScenes} scenes`);
  return scenes.map((s, i) => ({
    id: typeof s?.id === 'string' && /^[a-z0-9-]{1,64}$/.test(s.id) ? s.id : newId(),
    title: text(s?.title, 80) || `Scene ${i + 1}`,
    narration: text(s?.narration, LIMITS.maxText),
    visual: text(s?.visual, LIMITS.maxText),
    durationSec: clampNum(s?.durationSec, LIMITS.minDuration, LIMITS.maxDuration, 3),
    color: /^#[0-9a-fA-F]{6}$/.test(s?.color) ? s.color.toLowerCase() : PALETTE[i % PALETTE.length],
  }));
}

export function totalDuration(scenes) {
  return scenes.reduce((sum, s) => sum + s.durationSec, 0);
}

function text(v, max) {
  return String(v ?? '').trim().slice(0, max);
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
}

function clampInt(v, min, max, fallback) {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
