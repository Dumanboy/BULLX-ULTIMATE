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
  }, event, { env: {} });

  assert.equal(captured.path, '/api/ai');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.timeoutMs, 10_000);
  assert.equal(captured.options.body.context.opportunity.chain, 'arbitrum');
  assert.equal(captured.options.body.context.opportunity.estimatedNetProfitUsd, 4.2);
  assert.equal('privateKey' in captured.options.body.context.opportunity, false);
  assert.equal(result.provider, 'VERCEL_AI_GATEWAY');
  assert.match(result.answer, /سود تخمینی/);
});

test('buildAstraTelegramBrief prefers NVIDIA NIM when configured', async () => {
  let workerCalled = false;
  const result = await buildAstraTelegramBrief(async () => {
    workerCalled = true;
    return { answer: 'fallback' };
  }, { chain: 'base', netProfitUsd: 2 }, {
    env: {
      NVIDIA_NIM_BASE_URL: 'https://integrate.api.nvidia.com/v1',
      NVIDIA_NIM_API_KEY: 'nim-test-key',
      NVIDIA_NIM_MODEL: 'nvidia/test-model',
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: 'خلاصهٔ NVIDIA' } }] }),
    }),
  });
  assert.equal(workerCalled, false);
  assert.equal(result.provider, 'NVIDIA_NIM');
  assert.equal(result.answer, 'خلاصهٔ NVIDIA');
});

test('buildAstraTelegramBrief falls back to BULLX AI if NVIDIA NIM is unavailable', async () => {
  let workerCalled = false;
  const result = await buildAstraTelegramBrief(async () => {
    workerCalled = true;
    return { answer: 'خلاصهٔ BULLX', provider: 'BULLX_AI' };
  }, { chain: 'base' }, {
    env: {
      NVIDIA_NIM_BASE_URL: 'https://integrate.api.nvidia.com/v1',
      NVIDIA_NIM_API_KEY: 'bad-key',
      NVIDIA_NIM_MODEL: 'nvidia/test-model',
    },
    fetchImpl: async () => ({ ok: false, status: 503 }),
  });
  assert.equal(workerCalled, true);
  assert.equal(result.provider, 'BULLX_AI');
});

test('buildAstraTelegramBrief returns null for an empty AI response', async () => {
  const result = await buildAstraTelegramBrief(async () => ({ answer: '  ' }), { chain: 'base' }, { env: {} });
  assert.equal(result, null);
});

test('buildAstraTelegramBrief rejects a missing API callback', async () => {
  await assert.rejects(() => buildAstraTelegramBrief(null, {}), /apiRequest/);
});

test('buildAstraTelegramBrief prefers OpenAI Responses before NVIDIA NIM and BULLX AI', async () => {
  let workerCalled = false;
  const result = await buildAstraTelegramBrief(async () => {
    workerCalled = true;
    return { answer: 'fallback' };
  }, { chain: 'base', netProfitUsd: 2 }, {
    env: { OPENAI_API_KEY: 'test-openai-key', OPENAI_MODEL: 'gpt-6.3-astra' },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        output_text: JSON.stringify({
          verdict: 'MONITOR_ONLY',
          confidence: 0.9,
          summary: 'این فقط نامزد پایش است.',
          risks: [],
          dataGaps: ['Quote اجرایی موجود نیست.'],
        }),
      }),
    }),
  });
  assert.equal(workerCalled, false);
  assert.equal(result.provider, 'OPENAI_RESPONSES');
  assert.match(result.answer, /پایش/);
});
