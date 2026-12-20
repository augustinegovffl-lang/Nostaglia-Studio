import test from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.js';

sandbox({ hardCapUsd: 1.0 });
const budget = await import('../src/budget.js');
const { generateStoryboard } = await import('../src/storyboard.js');

const project = (n = 5, id = 'p1') => ({ id, scenes: generateStoryboard('VHS tapes', n) });

test('estimate adds up per line in cents', () => {
  const est = budget.estimatePaid(project(5).scenes);
  // 5 images * 0.04 + 14s * 0.10 + 1k chars * 0.30 = 0.20 + 1.40 + 0.30
  assert.equal(est.totalUsd, 1.9);
});

test('hard cap blocks an approval request over the cap', () => {
  assert.throws(() => budget.requestApproval(project(5)), (e) => e.status === 402 && /hard cap/.test(e.message));
});

test('approval needs the exact typed amount and reserves budget', () => {
  const p = { id: 'p2', scenes: generateStoryboard('VHS tapes', 3).map((s) => ({ ...s, durationSec: 1 })) };
  const a = budget.requestApproval(p); // 3*0.04 + 3*0.10 + 0.30 = 0.72
  assert.equal(a.estimateUsd, 0.72);
  assert.equal(a.status, 'pending');
  assert.equal(budget.budgetStatus().reservedUsd, 0, 'pending requests reserve nothing');

  assert.throws(() => budget.decideApproval(a.id, { decision: 'approve', confirmAmountUsd: 0.7 }), /exact amount/);
  const ok = budget.decideApproval(a.id, { decision: 'approve', confirmAmountUsd: 0.72 });
  assert.equal(ok.status, 'approved');
  assert.equal(budget.budgetStatus().reservedUsd, 0.72);
  assert.equal(budget.budgetStatus().remainingUsd, 0.28);

  // A second identical request no longer fits under the cap.
  assert.throws(() => budget.requestApproval(p), (e) => e.status === 402);

  // Even approved, paid generation is refused because no provider is enabled; nothing is spent.
  assert.throws(() => budget.runPaidGeneration(a.id, p), (e) => e.status === 403 && /Nothing was charged/.test(e.message));
  assert.equal(budget.budgetStatus().spentUsd, 0);

  // Approvals can't be decided twice.
  assert.throws(() => budget.decideApproval(a.id, { decision: 'reject' }), (e) => e.status === 409);
});

test('paid generation refuses unapproved or changed storyboards', () => {
  const p = { id: 'p3', scenes: generateStoryboard('arcades', 1).map((s) => ({ ...s, durationSec: 1, narration: '' })) };
  const a = budget.requestApproval(p); // 0.04 + 0.10 = 0.14, fits in the 0.28 left
  assert.throws(() => budget.runPaidGeneration(a.id, p), (e) => e.status === 403 && /pending/.test(e.message));
  budget.decideApproval(a.id, { decision: 'approve', confirmAmountUsd: '0.14' });
  p.scenes[0].durationSec = 5; // now costs more than approved
  assert.throws(() => budget.runPaidGeneration(a.id, p), (e) => e.status === 409);
  assert.throws(() => budget.runPaidGeneration(a.id, { ...p, id: 'other' }), (e) => e.status === 404);
});
