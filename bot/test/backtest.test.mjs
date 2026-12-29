import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrateThresholds, summarizeQuoteHistory } from '../src/backtest.mjs';

function record(i, profit = 0.2 + i / 10) {
  return { capturedAt: new Date(1_700_000_000_000 + i * 60_000).toISOString(), chain: 'arbitrum',
    opportunities: [{ positiveNet: true, profitability: 'ESTIMATED_NET_PROFIT', netProfitUsd: String(profit), netProfitPercent: '0.5' }] };
}
test('quote replay counts all positive quotes without a configured dollar threshold', () => {
  const result = summarizeQuoteHistory([record(1, 6), record(2, 5.5), record(3, 0.01)]);
  assert.equal(result.mode, 'HISTORICAL_QUOTE_REPLAY_ONLY');
  assert.equal(result.realizedPnlUsd, null);
  assert.equal(result.positiveNetCandidates, 3);
  assert.equal(Object.hasOwn(result, 'minNetProfitUsd'), false);
  assert.equal(Object.hasOwn(result, 'minNetProfitPercent'), false);
});
test('threshold calibration refuses too few observations', () => {
  const result = calibrateThresholds([record(1), record(2)], [0.25], 30);
  assert.equal(result.status, 'INSUFFICIENT_OBSERVATIONS');
  assert.equal(result.suggestedMinNetProfitUsd, null);
});
test('threshold calibration uses time-ordered holdout and minimum validation count', () => {
  const records = Array.from({ length: 60 }, (_, i) => record(i, 0.5 + (i % 5)));
  const result = calibrateThresholds(records, [0.25, 0.5, 1], 30);
  assert.equal(result.status, 'HOLDOUT_HEURISTIC_READY');
  assert.equal(result.trainingObservations, 42);
  assert.equal(result.validationObservations, 18);
  assert.ok(result.candidates.every((candidate) => candidate.acceptedObservations >= 3));
});
