import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOpenAIResponsesBrief } from '../src/openai-responses.mjs';

const ENV = {
  OPENAI_API_KEY: 'test-secret-do-not-log',
  OPENAI_BASE_URL: 'https://api.openai.com/v1',
  OPENAI_MODEL: 'gpt-6.3-astra',
};

function response(payload) {
  return { ok: true, status: 200, json: async () => payload };
}

test('OpenAI Responses uses structured output and only a sanitized opportunity allowlist', async () => {
  let observed;
  const result = await buildOpenAIResponsesBrief({
    chain: 'arbitrum', pair: 'WETH/USDC', strategy: 'CROSS_DEX',
    inputAmount: '5', inputToken: 'WETH', netProfitUsd: 12,
    netProfitPercent: 0.8, provider: 'Aave V3', capacity: '100000',
    intelligence: { score: 91, tier: 'A+', executionAuthorized: false },
    privateKey: 'must-never-be-sent', intent_json: 'hidden-intent',
  }, {
    env: ENV,
    fetchImpl: async (url, options) => {
      observed = { url, options, body: JSON.parse(options.body) };
      return response({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({
        verdict: 'REVIEW', confidence: 0.86, summary: 'فرصت فقط نیازمند بازبینی است.',
        risks: ['هزینهٔ گس نهایی مشخص نیست.'], dataGaps: ['تاریخ Quote در منبع اعلام نشده.'],
      }) }] }] });
    },
  });
  assert.equal(observed.url, 'https://api.openai.com/v1/responses');
  assert.equal(observed.options.headers.authorization, 'Bearer ' + ENV.OPENAI_API_KEY);
  assert.equal(observed.body.model, ENV.OPENAI_MODEL);
  assert.equal(observed.body.store, false);
  assert.equal(observed.body.text.format.type, 'json_schema');
  const prompt = JSON.stringify(observed.body.input);
  assert.match(prompt, /WETH\/USDC/);
  assert.match(prompt, /91/);
  assert.equal(prompt.includes('must-never-be-sent'), false);
  assert.equal(prompt.includes('hidden-intent'), false);
  assert.equal(result.provider, 'OPENAI_RESPONSES');
  assert.equal(result.assessment.verdict, 'REVIEW');
  assert.match(result.answer, /بازبینی/);
});

test('OpenAI provider stays inactive until its server-side API key is configured', async () => {
  const result = await buildOpenAIResponsesBrief({}, {
    env: {},
    fetchImpl: async () => { throw new Error('must not fetch'); },
  });
  assert.equal(result, null);
});

test('OpenAI Responses rejects insecure URLs and does not leak API keys from errors', async () => {
  await assert.rejects(() => buildOpenAIResponsesBrief({}, {
    env: { ...ENV, OPENAI_BASE_URL: 'http://example.com/v1' },
    fetchImpl: async () => { throw new Error('must not fetch'); },
  }), /HTTPS/);
  await assert.rejects(() => buildOpenAIResponsesBrief({}, {
    env: ENV,
    fetchImpl: async () => ({ ok: false, status: 401, text: async () => ENV.OPENAI_API_KEY }),
  }), (error) => error.message === 'OpenAI Responses request failed with HTTP 401'
    && !error.message.includes(ENV.OPENAI_API_KEY));
});

test('malformed structured output is rejected without trusting free-form provider text', async () => {
  await assert.rejects(() => buildOpenAIResponsesBrief({}, {
    env: ENV,
    fetchImpl: async () => response({ output_text: '{"verdict":"EXECUTE","confidence":9,"summary":"x"}' }),
  }), /invalid structured analysis/i);
});
