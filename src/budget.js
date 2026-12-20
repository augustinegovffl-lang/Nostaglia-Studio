// Cost estimates, hard spending cap, and the approval gate for paid generation.
//
// Money is handled in integer cents to avoid floating point drift.
// The hard cap comes from config/budget.json and cannot be changed through the API.
//
// A paid generation can only run when ALL of these hold:
//   1. an approval request exists for that exact estimate (cap checked on creation),
//   2. a person approved it by typing the exact amount (cap checked again),
//   3. config enables paid generation AND names a provider (both off by default),
//   4. the cap still holds at run time (checked a third time).
// No paid provider is implemented yet, so step 3 always stops the run.
import fs from 'node:fs';
import path from 'node:path';
import { dataDir, readJson, writeJson, newId, isValidId } from './storage.js';
import { totalDuration } from './storyboard.js';

const CONFIG_PATH = () =>
  path.resolve(process.env.NOSTALGIA_BUDGET_CONFIG || path.join('config', 'budget.json'));
const LEDGER_PATH = () => path.join(dataDir(), 'ledger.json');
const APPROVALS_PATH = () => path.join(dataDir(), 'approvals.json');

export const toCents = (usd) => Math.round(Number(usd) * 100);
export const toUsd = (cents) => Math.round(cents) / 100;
// Round up to whole cents, ignoring float noise (3 * 0.04 = 0.12000000000000001).
export const ceilCents = (usd) => Math.ceil(Number((usd * 100).toFixed(6)));

export function loadConfig() {
  const raw = JSON.parse(fs.readFileSync(CONFIG_PATH(), 'utf8'));
  const cap = Number(raw.hardCapUsd);
  if (!Number.isFinite(cap) || cap < 0) throw new Error('config/budget.json: hardCapUsd must be a number >= 0');
  return {
    currency: raw.currency || 'USD',
    hardCapCents: toCents(cap),
    paidGenerationEnabled: raw.paidGenerationEnabled === true,
    paidProvider: typeof raw.paidProvider === 'string' && raw.paidProvider ? raw.paidProvider : null,
    prices: {
      imagePerScene: Number(raw.prices?.imagePerScene) || 0,
      videoPerSecond: Number(raw.prices?.videoPerSecond) || 0,
      voicePer1kChars: Number(raw.prices?.voicePer1kChars) || 0,
    },
  };
}

const loadLedger = () => readJson(LEDGER_PATH(), []);
const loadApprovals = () => readJson(APPROVALS_PATH(), []);
const saveApprovals = (list) => writeJson(APPROVALS_PATH(), list);

// What a future paid generation of this storyboard would cost (estimate only).
export function estimatePaid(scenes, config = loadConfig()) {
  const { prices } = config;
  const seconds = totalDuration(scenes);
  const chars = scenes.reduce((n, s) => n + (s.narration || '').length, 0);
  const lines = [
    { item: 'Images', qty: scenes.length, unit: 'scene', unitUsd: prices.imagePerScene },
    { item: 'Video motion', qty: seconds, unit: 'second', unitUsd: prices.videoPerSecond },
    { item: 'Voiceover', qty: Math.ceil(chars / 1000), unit: '1k chars', unitUsd: prices.voicePer1kChars },
  ].map((l) => ({ ...l, cents: ceilCents(l.qty * l.unitUsd) }));
  const cents = lines.reduce((n, l) => n + l.cents, 0);
  return {
    lines: lines.map(({ cents: c, ...l }) => ({ ...l, totalUsd: toUsd(c) })),
    totalCents: cents,
    totalUsd: toUsd(cents),
  };
}

export function budgetStatus(config = loadConfig()) {
  const spentCents = loadLedger().reduce((n, e) => n + e.cents, 0);
  const reservedCents = loadApprovals()
    .filter((a) => a.status === 'approved')
    .reduce((n, a) => n + a.estimateCents, 0);
  const remainingCents = Math.max(0, config.hardCapCents - spentCents - reservedCents);
  return {
    currency: config.currency,
    hardCapUsd: toUsd(config.hardCapCents),
    spentUsd: toUsd(spentCents),
    reservedUsd: toUsd(reservedCents),
    remainingUsd: toUsd(remainingCents),
    remainingCents,
    paidGenerationEnabled: config.paidGenerationEnabled,
    paidProvider: config.paidProvider,
    prices: config.prices,
  };
}

export class BudgetError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function assertWithinCap(cents, config, { excludeApprovalId } = {}) {
  const spent = loadLedger().reduce((n, e) => n + e.cents, 0);
  const reserved = loadApprovals()
    .filter((a) => a.status === 'approved' && a.id !== excludeApprovalId)
    .reduce((n, a) => n + a.estimateCents, 0);
  if (spent + reserved + cents > config.hardCapCents) {
    throw new BudgetError(
      `Blocked by hard cap: $${toUsd(cents).toFixed(2)} requested, ` +
        `$${toUsd(Math.max(0, config.hardCapCents - spent - reserved)).toFixed(2)} remaining of ` +
        `$${toUsd(config.hardCapCents).toFixed(2)}.`,
      402,
    );
  }
}

export function listApprovals(projectId) {
  return loadApprovals()
    .filter((a) => !projectId || a.projectId === projectId)
    .map(publicApproval)
    .reverse();
}

function publicApproval(a) {
  const { estimateCents, ...rest } = a;
  return { ...rest, estimateUsd: toUsd(estimateCents) };
}

// Step 1: ask for approval. Does not spend anything.
export function requestApproval(project) {
  const config = loadConfig();
  if (!project.scenes?.length) throw new BudgetError('Storyboard has no scenes.');
  const estimate = estimatePaid(project.scenes, config);
  if (estimate.totalCents <= 0) throw new BudgetError('Estimate is $0; nothing to approve.');
  assertWithinCap(estimate.totalCents, config);
  const approval = {
    id: newId(),
    projectId: project.id,
    sceneCount: project.scenes.length,
    estimateCents: estimate.totalCents,
    lines: estimate.lines,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  const list = loadApprovals();
  list.push(approval);
  saveApprovals(list);
  return publicApproval(approval);
}

// Step 2: a person approves by typing the exact amount. Re-checks the cap.
export function decideApproval(id, { decision, confirmAmountUsd }) {
  if (!isValidId(id)) throw new BudgetError('invalid approval id');
  const config = loadConfig();
  const list = loadApprovals();
  const approval = list.find((a) => a.id === id);
  if (!approval) throw new BudgetError('approval not found', 404);
  if (approval.status !== 'pending') throw new BudgetError(`approval is already ${approval.status}`, 409);

  if (decision === 'reject') {
    approval.status = 'rejected';
  } else if (decision === 'approve') {
    if (toCents(confirmAmountUsd) !== approval.estimateCents) {
      throw new BudgetError(
        `To approve, type the exact amount: ${toUsd(approval.estimateCents).toFixed(2)}`,
      );
    }
    assertWithinCap(approval.estimateCents, config, { excludeApprovalId: approval.id });
    approval.status = 'approved';
  } else {
    throw new BudgetError('decision must be "approve" or "reject"');
  }
  approval.decidedAt = new Date().toISOString();
  saveApprovals(list);
  return publicApproval(approval);
}

// Step 3+4: run a paid generation. Always stops before any network call in this version.
export function runPaidGeneration(approvalId, project) {
  if (!isValidId(approvalId)) throw new BudgetError('invalid approval id');
  const config = loadConfig();
  const approval = loadApprovals().find((a) => a.id === approvalId);
  if (!approval || approval.projectId !== project.id) throw new BudgetError('approval not found', 404);
  if (approval.status !== 'approved') throw new BudgetError(`approval is ${approval.status}, not approved`, 403);

  const current = estimatePaid(project.scenes, config);
  if (current.totalCents > approval.estimateCents) {
    throw new BudgetError('Storyboard changed and now costs more than was approved. Request a new approval.', 409);
  }
  assertWithinCap(approval.estimateCents, config, { excludeApprovalId: approval.id });

  if (!config.paidGenerationEnabled || !config.paidProvider) {
    throw new BudgetError(
      'Paid generation is disabled (config/budget.json: paidGenerationEnabled=false, no paidProvider). Nothing was charged.',
      403,
    );
  }
  // A future provider integration goes here. It must record the real charge with
  // recordSpend() and mark the approval "consumed". None exists yet.
  throw new BudgetError(`Paid provider "${config.paidProvider}" is not implemented. Nothing was charged.`, 501);
}

// For future provider code: record an actual charge against an approval.
export function recordSpend(approvalId, cents, note = '') {
  const list = loadApprovals();
  const approval = list.find((a) => a.id === approvalId);
  if (!approval || approval.status !== 'approved') throw new BudgetError('no approved approval for this spend');
  if (cents > approval.estimateCents) throw new BudgetError('charge exceeds the approved amount');
  const ledger = loadLedger();
  ledger.push({ id: newId(), approvalId, cents, note, at: new Date().toISOString() });
  writeJson(LEDGER_PATH(), ledger);
  approval.status = 'consumed';
  saveApprovals(list);
}
