import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNvidiaNimBrief } from '../src/nvidia-nim.mjs';

const ENV = {
  NVIDIA_NIM_BASE_URL: 'https://integrate.api.nvidia.com/v1',
  NVIDIA_NIM_API_KEY: 'test-secret-do-not-log',
  NVIDIA_NIM_MODEL: 'nvidia/llama-3.1-nemotron-70b-instruct',
};

test('NVIDIA NIM uses the OpenAI-compatible chat-completions API and sanitized context', async () => {
  let observed;
  const result = await buildNvidiaNimBrief({
    chain: 'arbitrum',
    pair: 'WETH/USDC',
    netProfitUsd: 4.2,
    netProfitPercent: 0.84,
    privateKey: 'must-never-be-sent',
    supervisorVerdict: 'REVIEW',
    agentEvidence: {
      GOPLUS_SECURITY: { status: 'HIGH_RISK', highRisk: true, riskFlags: ['HONEYPOT'] },
      FORTA_WATCHER: { status: 'CRITICAL_ALERTS', criticalCount: 1 },
      UNKNOWN_AGENT: { privateKey: 'never-forward-this' },
    },
    buy: { dex: 'Uniswap V3' },
    sell: { dex: 'SushiSwap V2' },
  }, {
    env: ENV,
    fetchImpl: async (url, options) => {
      observed = { url, options, body: JSON.parse(options.body) };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          model: ENV.NVIDIA_NIM_MODEL,
          choices: [{ message: { content: 'این فقط سود تخمینی است؛ هیچ معامله‌ای اجرا نشده است.' } }],
        }),
      };
    },
  });

  assert.equal(observed.url, 'https://integrate.api.nvidia.com/v1/chat/completions');
  assert.equal(observed.options.headers.authorization, 'Bearer ' + ENV.NVIDIA_NIM_API_KEY);
  assert.equal(observed.body.model, ENV.NVIDIA_NIM_MODEL);
  assert.equal(observed.body.temperature, 0.1);
  assert.match(observed.body.messages[1].content, /WETH\/USDC/);
  assert.equal(observed.body.messages[1].content.includes('must-never-be-sent'), false);
  assert.match(observed.body.messages[1].content, /HUMMINGBOT_SCOUT|GOPLUS_SECURITY/);
  assert.match(observed.body.messages[1].content, /REVIEW/);
  assert.equal(observed.body.messages[1].content.includes('never-forward-this'), false);
  assert.equal(observed.body.messages[1].content.includes('UNKNOWN_AGENT'), false);
  assert.equal(result.provider, 'NVIDIA_NIM');
  assert.match(result.answer, /سود تخمینی/);
});

test('NVIDIA NIM is inactive until all server-side settings are present', async () => {
  const result = await buildNvidiaNimBrief({}, { env: {}, fetchImpl: async () => { throw new Error('must not fetch'); } });
  assert.equal(result, null);
});

test('NVIDIA NIM rejects insecure non-local endpoints and hides provider response bodies', async () => {
  await assert.rejects(
    () => buildNvidiaNimBrief({}, {
      env: { ...ENV, NVIDIA_NIM_BASE_URL: 'http://example.com' },
      fetchImpl: async () => { throw new Error('must not fetch'); },
    }),
    /HTTPS/,
  );
  await assert.rejects(
    () => buildNvidiaNimBrief({}, {
      env: ENV,
      fetchImpl: async () => ({ ok: false, status: 401, text: async () => ENV.NVIDIA_NIM_API_KEY }),
    }),
    /HTTP 401/,
  );
});
