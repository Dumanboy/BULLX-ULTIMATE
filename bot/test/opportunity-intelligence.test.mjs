import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreOpportunityIntelligence } from '../src/opportunity-intelligence.mjs';

const opportunity = {
  chain: 'arbitrum', pair: 'WETH/USDC', inputToken: 'WETH', outputToken: 'USDC',
  inputAmount: '5', netProfitUsd: 12, netProfitPercent: 0.8,
  positiveNet: true, profitability: 'ESTIMATED_NET_PROFIT', notEvaluableReason: null,
  buy: { dex: 'Uniswap V3', pool: '0xpool-a' },
  sell: { dex: 'SushiSwap', pool: '0xpool-b' },
};

test('scores a capacity-confirmed, supported quote deterministically', () => {
  const input = {
    opportunity, strategy: 'CROSS_DEX',
    strategyDecision: { eligible: true },
    capacityCheck: { available: true, provider: 'Aave V3' },
  };
  const first = scoreOpportunityIntelligence(input);
  const second = scoreOpportunityIntelligence(input);
  assert.deepEqual(first, second);
  assert.ok(first.score >= 85);
  assert.equal(first.monitorEligible, true);
  assert.equal(first.executionAuthorized, false);
});

test('missing capacity and strategy gates cannot be promoted by a high model score', () => {
  const result = scoreOpportunityIntelligence({
    opportunity, strategy: 'CROSS_DEX',
    strategyDecision: { eligible: true },
    capacityCheck: { available: false, reason: 'CAPACITY_MISSING' },
  });
  assert.equal(result.monitorEligible, false);
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.components.capacityEvidence, 0);
});

test('discovery-only or incomplete profit fields lower the deterministic score', () => {
  const result = scoreOpportunityIntelligence({
    opportunity: { ...opportunity, positiveNet: false, profitability: 'DISCOVERY_ONLY', netProfitUsd: null },
    strategy: 'UNCLASSIFIED',
    strategyDecision: { eligible: false },
    capacityCheck: { available: false },
  });
  assert.ok(result.score < 50);
  assert.equal(result.monitorEligible, false);
});

test('score contains only bounded numerical/reason metadata and never copies secrets', () => {
  const result = scoreOpportunityIntelligence({
    opportunity: { ...opportunity, privateKey: 'secret', intent_json: '{"key":"secret"}' },
    strategy: 'CROSS_DEX',
    strategyDecision: { eligible: true },
    capacityCheck: { available: true, provider: 'Aave V3' },
  });
  assert.equal(JSON.stringify(result).includes('secret'), false);
  assert.equal(result.executionAuthorized, false);
});
