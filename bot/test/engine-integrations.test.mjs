import test from 'node:test';
import assert from 'node:assert/strict';
import {
  probeTradingEngineIntegrations,
  tradingEngineConfigStatus,
  tradingEngineSummary,
} from '../src/engine-integrations.mjs';

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => typeof payload === 'string' ? payload : JSON.stringify(payload),
  };
}

test('six trading engines are listed without pretending to be installed', () => {
  const rows = tradingEngineConfigStatus({});
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.map((row) => row.id), [
    'HUMMINGBOT_CONDOR',
    'HUMMINGBOT_GATEWAY',
    'FREQTRADE_FREQAI',
    'OCTOBOT',
    'NAUTILUS_TRADER',
    'CCXT_BRIDGE',
  ]);
  assert.ok(rows.every((row) => row.executionEnabled === false && row.canPlaceOrders === false));
  assert.ok(rows.every((row) => row.status === 'NOT_CONFIGURED'));
});

test('Hummingbot Gateway checks only read-only status and connector GET routes', async () => {
  const calls = [];
  const rows = await probeTradingEngineIntegrations({
    HUMMINGBOT_API_URL: 'https://hummingbot.internal',
    HUMMINGBOT_API_USER: 'bot-user',
    HUMMINGBOT_API_PASS: 'private-pass',
  }, async (url, options) => {
    calls.push({ url: String(url), method: options.method, authorization: options.headers.authorization });
    if (String(url).endsWith('/gateway/status')) return response({ status: 'running' });
    if (String(url).endsWith('/gateway/connectors')) return response({ data: [{ name: 'jupiter' }, { name: 'uniswap' }] });
    throw new Error('Unexpected request');
  });
  const gateway = rows.find((row) => row.id === 'HUMMINGBOT_GATEWAY');
  assert.equal(gateway.status, 'GATEWAY_READY');
  assert.equal(gateway.connectorCount, 2);
  assert.ok(calls.every((call) => call.method === 'GET'));
  assert.ok(calls.every((call) => call.authorization.startsWith('Basic ')));
  assert.equal(JSON.stringify(rows).includes('private-pass'), false);
});

test('Freqtrade/FreqAI uses the documented ping endpoint and does not send control commands', async () => {
  let captured;
  const rows = await probeTradingEngineIntegrations({
    FREQTRADE_API_URL: 'https://freqtrade.internal',
    FREQTRADE_API_USER: 'freq-user',
    FREQTRADE_API_PASS: 'freq-pass',
  }, async (url, options) => {
    captured = { url: String(url), method: options.method };
    return response({ status: 'pong' });
  });
  const engine = rows.find((row) => row.id === 'FREQTRADE_FREQAI');
  assert.equal(captured.url, 'https://freqtrade.internal/api/v1/ping');
  assert.equal(captured.method, 'GET');
  assert.equal(engine.status, 'API_CONNECTED');
  assert.equal(engine.freqAiModelStatus, 'UNVERIFIED');
});

test('OctoBot node reachability is not mislabeled as live trading', async () => {
  const rows = await probeTradingEngineIntegrations({ OCTOBOT_NODE_URL: 'https://octobot.internal' },
    async (url, options) => {
      assert.equal(String(url), 'https://octobot.internal/');
      assert.equal(options.method, 'GET');
      return response('<html>OctoBot</html>');
    });
  const engine = rows.find((row) => row.id === 'OCTOBOT');
  assert.equal(engine.status, 'NODE_UI_REACHABLE');
  assert.equal(engine.tradingState, 'NOT_EXPOSED_BY_NODE_ROOT_CHECK');
});

test('Condor, NautilusTrader and CCXT bridge require their own health endpoints', async () => {
  const rows = await probeTradingEngineIntegrations({
    CONDOR_HEALTH_URL: 'https://condor.internal/health',
    NAUTILUS_HEALTH_URL: 'https://nautilus.internal/health',
    CCXT_BRIDGE_HEALTH_URL: 'https://ccxt.internal/health',
  }, async (url) => {
    const value = String(url);
    if (value.includes('condor')) return response({ status: 'healthy' });
    if (value.includes('nautilus')) return response({ ok: true, status: 'ready' });
    return response({ status: 'ok', ccxtAvailable: true });
  });
  assert.equal(rows.find((row) => row.id === 'HUMMINGBOT_CONDOR').status, 'HEALTHY_EXTERNAL_HARNESS');
  assert.equal(rows.find((row) => row.id === 'NAUTILUS_TRADER').status, 'BRIDGE_HEALTHY');
  assert.equal(rows.find((row) => row.id === 'CCXT_BRIDGE').status, 'CCXT_BRIDGE_HEALTHY');
  assert.ok(rows.every((row) => row.executionEnabled === false));
});

test('failed probes degrade instead of appearing ready', async () => {
  const rows = await probeTradingEngineIntegrations({
    FREQTRADE_API_URL: 'https://freqtrade.internal',
  }, async () => response({ error: 'unauthorized' }, 401));
  assert.equal(rows.find((row) => row.id === 'FREQTRADE_FREQAI').status, 'DEGRADED');
});

test('engine summary counts configured and reachable services only', () => {
  const summary = tradingEngineSummary([
    { id: 'a', configured: true, status: 'API_CONNECTED' },
    { id: 'b', configured: true, status: 'DEGRADED' },
    { id: 'c', configured: false, status: 'NOT_CONFIGURED' },
  ]);
  assert.equal(summary.engineCount, 3);
  assert.equal(summary.configuredCount, 2);
  assert.equal(summary.reachableCount, 1);
  assert.equal(summary.executionEnabled, false);
});
