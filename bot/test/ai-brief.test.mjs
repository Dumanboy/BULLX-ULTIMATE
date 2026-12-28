import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAstraTelegramBrief } from '../src/ai-brief.mjs';

test('buildAstraTelegramBrief posts bounded non-secret opportunity context to BULLX AI', async () => {
  let captured;
  const event = {
    chain: 'arbitrum', pair: 'WETH/USDC', strategy: 'CROSS_DEX',
    inputAmount: '0.5', inputToken: 'WETH', netProfitUsd: '4.20',
    netProfitPercent: '0.84', provider: 'Aave V3', capacity: '100000',
    status: 'OPPORTUNITY_DETECTED_NOT_EXECUTED',
    buy: { dex: 'Uniswap V3' }, sell: { dex: 'Camelot' },
    privateKey: 'must-never-be-sent',
  };
  const result = await buildAstraTelegramBrief(async (path, options) => {
    captured = { path, options };
    return { answer: 'نامزد پایش‌شده است؛ سود تخمینی است و معامله‌ای اجرا نشده.', model: 'openai/gpt-6.3-astra', provider: 'VERCEL_AI_GATEWAY' };
  }, event);

  assert.equal(captured.path, '/api/ai');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.timeoutMs, 10_000);
  assert.equal(captured.options.body.context.opportunity.chain, 'arbitrum');
  assert.equal(captured.options.body.context.opportunity.estimatedNetProfitUsd, 4.2);
  assert.equal('privateKey' in captured.options.body.context.opportunity, false);
  assert.equal(result.provider, 'VERCEL_AI_GATEWAY');
  assert.match(result.answer, /سود تخمینی/);
});

test('buildAstraTelegramBrief returns null for an empty AI response', async () => {
  const result = await buildAstraTelegramBrief(async () => ({ answer: '  ' }), { chain: 'base' });
  assert.equal(result, null);
});

test('buildAstraTelegramBrief rejects a missing API callback', async () => {
  await assert.rejects(() => buildAstraTelegramBrief(null, {}), /apiRequest/);
});
