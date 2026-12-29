import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyOpportunity, evaluateStrategyOpportunity, strategyRegistry } from '../src/strategy-engine.mjs';

const profitable = { pair: 'WETH/USDC', positiveNet: true, profitability: 'ESTIMATED_NET_PROFIT',
  netProfitUsd: '6.25', netProfitPercent: '0.24', inputAmount: '1000', inputToken: 'USDC', outputToken: 'WETH' };

test('classifies cross-DEX only when two distinct venues and pools are explicit', () => {
  assert.equal(classifyOpportunity({ ...profitable, buy: { dex: 'Uniswap', pool: '0x1' }, sell: { dex: 'Sushi', pool: '0x2' } }), 'CROSS_DEX');
  assert.equal(classifyOpportunity({ ...profitable, buy: { dex: 'Uniswap' }, sell: { dex: 'Sushi', pool: '0x2' } }), 'UNCLASSIFIED');
});
test('classifies fee-tier only when same DEX has different explicit tiers', () => {
  assert.equal(classifyOpportunity({ ...profitable, buy: { dex: 'Uni', feeTier: 500 }, sell: { dex: 'uni', feeTier: 3000 } }), 'FEE_TIER');
  assert.equal(classifyOpportunity({ ...profitable, buy: { dex: 'Uni', feeTier: 500 }, sell: { dex: 'uni', feeTier: 500 } }), 'UNCLASSIFIED');
});
test('strategy accepts every positive net quote and rejects zero/negative net', () => {
  const op = { ...profitable, buy: { dex: 'Uniswap', pool: '0x1' }, sell: { dex: 'Sushi', pool: '0x2' } };
  assert.equal(evaluateStrategyOpportunity(op).eligible, true);
  assert.equal(evaluateStrategyOpportunity({ ...op, positiveNet: false }).eligible, false);
  assert.equal(evaluateStrategyOpportunity({ ...op, netProfitUsd: '0.01', netProfitPercent: '0' }).eligible, true);
  assert.equal(evaluateStrategyOpportunity({ ...op, netProfitUsd: '0.000001', netProfitPercent: '0.000001' }, { minNetProfitUsd: 500 }).eligible, true);
  assert.equal(evaluateStrategyOpportunity({ ...op, netProfitUsd: '0' }).reason, 'NET_NOT_POSITIVE');
  assert.equal(evaluateStrategyOpportunity({ ...op, netProfitUsd: '-0.01' }).reason, 'NET_NOT_POSITIVE');
  assert.equal(evaluateStrategyOpportunity({ ...profitable }).reason, 'STRATEGY_METADATA_INCOMPLETE');
});
test('registry labels unsupported strategies as disabled', () => {
  const registry = Object.fromEntries(strategyRegistry().map((entry) => [entry.id, entry]));
  assert.equal(registry.triangular.mode, 'disabled');
  assert.equal(registry.newPool.mode, 'disabled');
  assert.equal(registry.crossDex.mode, 'quote-only');
});
