import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeAndParseAgentAnalysis } from '../src/agent-analysis-request.mjs';

const validPayload = {
  task: { chain: 'bsc', tokenIn: 'USDT', tokenOut: 'USDC', amount: '100' },
  opportunity: {
    chain: 'bsc',
    pair: 'USDT/USDC',
    inputToken: 'USDT',
    outputToken: 'USDC',
    inputTokenAddress: '0x0000000000000000000000000000000000000001',
    outputTokenAddress: '0x0000000000000000000000000000000000000002',
    buy: { pool: '0x0000000000000000000000000000000000000011' },
    sell: { pool: '0x0000000000000000000000000000000000000022' },
    netProfitUsd: '1.25',
    netProfitPercent: '0.8',
    positiveNet: true,
    profitability: 'ESTIMATED_NET_PROFIT',
  },
};

test('rejects internal analysis calls without the scoped service token', () => {
  const result = authorizeAndParseAgentAnalysis({
    suppliedToken: '',
    expectedToken: 'internal-secret',
    payload: validPayload,
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
  assert.equal(result.error, 'Unauthorized');
});

test('rejects wrong or length-mismatched internal service tokens', () => {
  for (const suppliedToken of ['wrong', 'internal-secre', 'internal-secret-extra']) {
    const result = authorizeAndParseAgentAnalysis({
      suppliedToken,
      expectedToken: 'internal-secret',
      payload: validPayload,
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
  }
});

test('accepts a valid service token and a configured scan candidate', () => {
  const result = authorizeAndParseAgentAnalysis({
    suppliedToken: 'internal-secret',
    expectedToken: 'internal-secret',
    payload: validPayload,
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.value.task, validPayload.task);
  assert.equal(result.value.opportunity.pair, 'USDT/USDC');
  assert.equal(result.value.opportunity.buy.pool, validPayload.opportunity.buy.pool);
});

test('rejects malformed, unsupported or incomplete scan tasks', () => {
  const cases = [
    null,
    {},
    { ...validPayload, task: { ...validPayload.task, chain: 'unknown chain!' } },
    { ...validPayload, task: { ...validPayload.task, tokenIn: 'USDT/USDC' } },
    { ...validPayload, task: { ...validPayload.task, amount: '0' } },
    { ...validPayload, opportunity: [] },
  ];
  for (const payload of cases) {
    const result = authorizeAndParseAgentAnalysis({
      suppliedToken: 'internal-secret',
      expectedToken: 'internal-secret',
      payload,
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
  }
});

test('removes private credentials from nested analysis evidence', () => {
  const payload = {
    ...validPayload,
    opportunity: {
      ...validPayload.opportunity,
      privateKey: 'must-not-survive',
      metadata: {
        apiKey: 'must-not-survive',
        note: 'safe evidence',
      },
    },
    event: { authorization: 'must-not-survive', pair: 'USDT/USDC' },
  };
  const result = authorizeAndParseAgentAnalysis({
    suppliedToken: 'internal-secret',
    expectedToken: 'internal-secret',
    payload,
  });
  assert.equal(result.ok, true);
  const rendered = JSON.stringify(result.value);
  assert.equal(rendered.includes('must-not-survive'), false);
  assert.equal(result.value.opportunity.metadata.note, 'safe evidence');
});

test('rejects oversized agent analysis payloads', () => {
  const payload = {
    ...validPayload,
    opportunity: { ...validPayload.opportunity, large: 'x'.repeat(30_000) },
  };
  const result = authorizeAndParseAgentAnalysis({
    suppliedToken: 'internal-secret',
    expectedToken: 'internal-secret',
    payload,
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 413);
});
