import test from 'node:test';
import assert from 'node:assert/strict';

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Provider error',
    text: async () => JSON.stringify(payload),
  };
}

const task = { chain: 'bsc', tokenIn: 'USDT', tokenOut: 'USDC', amount: '100' };
const opportunity = {
  chain: 'bsc',
  pair: 'USDT/USDC',
  inputToken: 'USDT',
  outputToken: 'USDC',
  buy: { pool: '0x0000000000000000000000000000000000000011' },
  sell: { pool: '0x0000000000000000000000000000000000000022' },
};

test('RPC Threat Watcher runs with no API key using the public BULLX RPC fallback', async () => {
  const { runRpcThreatWatcher } = await import('../src/agents/rpc-threat-watcher.mjs');
  const calls = [];
  const result = await runRpcThreatWatcher({
    task,
    opportunity,
    env: {},
    fetchImpl: async (url, options) => {
      const body = JSON.parse(options.body);
      calls.push({ url: String(url), method: body.method, body });
      if (body.method === 'eth_blockNumber') return response({ result: '0x1000' });
      if (body.method === 'eth_getLogs') return response({ result: [] });
      throw new Error('Unexpected RPC method: ' + body.method);
    },
  });

  assert.equal(result.id, 'RPC_THREAT_WATCHER');
  assert.equal(result.status, 'NO_RECENT_SECURITY_EVENTS');
  assert.equal(result.source, 'PUBLIC_RPC_NO_API_KEY');
  assert.equal(result.executionEnabled, false);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.url.includes('bsc-dataseed.binance.org')));
  assert.ok(calls.every((call) => call.method === 'eth_blockNumber' || call.method === 'eth_getLogs'));
  assert.equal(calls[1].body.params[0].toBlock, '0x1000');
  assert.equal(calls[1].body.params[0].address.length, 4);
  assert.ok(calls[1].body.params[0].topics[0].length >= 5);
});

test('RPC Threat Watcher reports admin and proxy events for review without hard rejection', async () => {
  const { runRpcThreatWatcher } = await import('../src/agents/rpc-threat-watcher.mjs');
  const ownershipTransferred = '0x8be0079c531659141344cd1fd0a4f28419497f9722a3daafe3b4186f6b6457e0';
  const proxyUpgraded = '0xbc7cd75a20ee27fd9adebab32041f755214dbc6bffa90cc0225b39da2e5c2d3b';
  const logs = [
    {
      address: '0x0000000000000000000000000000000000000011',
      topics: [ownershipTransferred],
      transactionHash: '0xabc',
      blockNumber: '0xff0',
    },
    {
      address: '0x0000000000000000000000000000000000000022',
      topics: [proxyUpgraded],
      transactionHash: '0xdef',
      blockNumber: '0xff1',
    },
  ];
  const result = await runRpcThreatWatcher({
    task,
    opportunity,
    env: {},
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      if (body.method === 'eth_blockNumber') return response({ result: '0x1000' });
      if (body.method === 'eth_getLogs') return response({ result: logs });
      throw new Error('Unexpected RPC method: ' + body.method);
    },
  });

  assert.equal(result.status, 'SECURITY_EVENTS_FOUND');
  assert.equal(result.alertCount, 2);
  assert.equal(result.highCount, 2);
  assert.equal(result.criticalCount, 0);
  assert.equal(result.highRisk, false);
  assert.ok(result.riskFlags.includes('OWNERSHIP_TRANSFERRED'));
  assert.ok(result.riskFlags.includes('PROXY_UPGRADED'));
  assert.equal(result.executionEnabled, false);
});

test('RPC Threat Watcher does not claim clean evidence when the public RPC fails', async () => {
  const { runRpcThreatWatcher } = await import('../src/agents/rpc-threat-watcher.mjs');
  const result = await runRpcThreatWatcher({
    task,
    opportunity,
    env: {},
    fetchImpl: async () => { throw new Error('public RPC unavailable'); },
  });
  assert.equal(result.status, 'DEGRADED');
  assert.equal(result.highRisk, false);
  assert.equal(result.executionEnabled, false);
});
