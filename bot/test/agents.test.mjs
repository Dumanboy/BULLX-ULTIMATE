import test from 'node:test';
import assert from 'node:assert/strict';
import { runHummingbotScout } from '../src/agents/hummingbot-scout.mjs';
import { runZeroXQuoteAuditor } from '../src/agents/zerox-quote-auditor.mjs';
import { runGoPlusSecurityAgent } from '../src/agents/goplus-security-agent.mjs';
import { runFortaWatcher } from '../src/agents/forta-watcher.mjs';
import { runTenderlySimulator } from '../src/agents/tenderly-simulator.mjs';
import { runMevGuardian } from '../src/agents/mev-guardian.mjs';
import { superviseAgentEvidence, getAgentTeamStatus } from '../src/agents/bullx-ai-supervisor.mjs';
import { runBullxAgentTeam } from '../src/agents/agent-team.mjs';
import { buildAstraTelegramBrief } from '../src/ai-brief.mjs';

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
  inputAmount: '100',
  netProfitUsd: '1.2',
  netProfitPercent: '0.8',
  buy: { dex: 'PancakeSwap V3', pool: '0x0000000000000000000000000000000000000011' },
  sell: { dex: 'Uniswap V3', pool: '0x0000000000000000000000000000000000000022' },
};

test('Hummingbot Scout is read-only and reports missing credentials accurately', async () => {
  const result = await runHummingbotScout({ task, env: {} });
  assert.equal(result.status, 'NOT_CONFIGURED');
  assert.equal(result.executionEnabled, false);
});

test('Hummingbot Scout compares bids and asks only across distinct connectors', async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith('/connectors/')) return response({ data: [{ name: 'binance' }, { name: 'kraken' }] });
    if (url.endsWith('/tickers/binance')) return response({ data: [{ trading_pair: 'USDT-USDC', bid: '0.999', ask: '1.001' }] });
    if (url.endsWith('/tickers/kraken')) return response({ data: [{ trading_pair: 'USDT-USDC', bid: '1.002', ask: '1.003' }] });
    throw new Error('Unexpected Hummingbot URL: ' + url);
  };
  const result = await runHummingbotScout({
    task,
    env: { HUMMINGBOT_API_URL: 'https://hummingbot.example', HUMMINGBOT_API_USER: 'bot', HUMMINGBOT_API_PASS: 'secret' },
    fetchImpl,
  });
  assert.equal(result.status, 'OBSERVED');
  assert.equal(result.bestCrossConnector.sellConnector, 'kraken');
  assert.equal(result.bestCrossConnector.buyConnector, 'binance');
  assert.ok(result.crossConnectorSpreadBps > 0);
  assert.equal(result.executionEnabled, false);
});

test('0x Quote Auditor returns a clear not-configured status without an API key', async () => {
  const result = await runZeroXQuoteAuditor({ task, opportunity, env: {} });
  assert.equal(result.status, 'NOT_CONFIGURED');
  assert.equal(result.mode, 'INDICATIVE_PRICE_ONLY');
});

test('0x Quote Auditor gets an indicative price without requiring a taker address', async () => {
  let requested;
  const result = await runZeroXQuoteAuditor({
    task,
    opportunity,
    env: { ZEROX_API_KEY: 'test-api-key' },
    fetchImpl: async (url, options) => {
      requested = { url: String(url), options };
      return response({
        chainId: 56,
        blockNumber: '123456',
        liquidityAvailable: true,
        buyAmount: '999000000000000000',
        minBuyAmount: '990000000000000000',
        gas: '120000',
        gasPrice: '3000000000',
        route: { fills: [{ source: 'PancakeSwap_V3' }, { source: 'Uniswap_V3' }] },
        issues: { simulationIncomplete: false },
      });
    },
  });
  const url = new URL(requested.url);
  assert.equal(url.searchParams.get('chainId'), '56');
  assert.equal(url.searchParams.has('taker'), false);
  assert.equal(requested.options.headers['0x-api-key'], 'test-api-key');
  assert.equal(result.status, 'INDICATIVE_QUOTE');
  assert.deepEqual(result.routeSources, ['PancakeSwap_V3', 'Uniswap_V3']);
  assert.equal(result.executionEnabled, false);
});

test('GoPlus honors the explicit disable flag', async () => {
  const result = await runGoPlusSecurityAgent({ task, opportunity, env: { GOPLUS_ENABLED: 'false' }, fetchImpl: async () => { throw new Error('must not fetch'); } });
  assert.equal(result.status, 'DISABLED');
});

test('Forta honors the explicit disable flag', async () => {
  const result = await runFortaWatcher({ task, opportunity, env: { FORTA_ENABLED: 'false' }, fetchImpl: async () => { throw new Error('must not fetch'); } });
  assert.equal(result.status, 'DISABLED');
});

test('GoPlus marks a honeypot token as a high-risk result', async () => {
  let requestUrl = '';
  const result = await runGoPlusSecurityAgent({
    task,
    opportunity,
    env: {},
    fetchImpl: async (url) => {
      requestUrl = String(url);
      return response({
        code: 1,
        message: 'OK',
        result: {
          '0x55d398326f99059ff775485246999027b3197955': { is_honeypot: '1', buy_tax: '0', sell_tax: '99' },
          '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d': { is_open_source: '1', is_honeypot: '0', is_blacklisted: '0', is_mintable: '0', buy_tax: '0', sell_tax: '0' },
        },
      });
    },
  });
  assert.match(requestUrl, /token_security\/56/);
  assert.equal(result.status, 'HIGH_RISK');
  assert.equal(result.highRisk, true);
  assert.ok(result.riskFlags.includes('HONEYPOT'));
  assert.equal(result.executionEnabled, false);
});

test('GoPlus reports incomplete coverage instead of a clean result when required fields are missing', async () => {
  const result = await runGoPlusSecurityAgent({
    task, opportunity, env: {},
    fetchImpl: async () => response({ code: 1, result: {
      '0x55d398326f99059ff775485246999027b3197955': { is_open_source: '1' },
      '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d': { is_open_source: '1' },
    } }),
  });
  assert.equal(result.status, 'INCOMPLETE_COVERAGE');
  assert.equal(result.coverageComplete, false);
  assert.equal(result.highRisk, false);
});

test('GoPlus includes an optional access token only in the server-side Authorization header', async () => {
  let headers;
  await runGoPlusSecurityAgent({
    task,
    opportunity,
    env: { GOPLUS_ACCESS_TOKEN: 'server-secret' },
    fetchImpl: async (_url, options) => {
      headers = options.headers;
      return response({ code: 1, result: {
        '0x55d398326f99059ff775485246999027b3197955': { is_open_source: '1' },
        '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d': { is_open_source: '1' },
      } });
    },
  });
  assert.equal(headers.authorization, 'Bearer server-secret');
});

test('Forta Watcher requires a subscription API key before querying paid GraphQL', async () => {
  const result = await runFortaWatcher({ task, opportunity, env: {}, fetchImpl: async () => { throw new Error('must not fetch'); } });
  assert.equal(result.status, 'NOT_CONFIGURED');
});

test('Forta Watcher queries GraphQL with subscription token and exact chain/address filters', async () => {
  let captured;
  const result = await runFortaWatcher({
    task,
    opportunity,
    env: { FORTA_API_KEY: 'test-forta-key' },
    fetchImpl: async (url, options) => {
      captured = { url, options, body: JSON.parse(options.body) };
      return response({ data: { alerts: {
        alerts: [{
          alertId: 'alert-1',
          addresses: ['0x55d398326f99059ff775485246999027b3197955'],
          createdAt: '2026-12-28T15:00:00Z',
          description: 'Critical exploit alert',
          name: 'BULLX-TEST',
          severity: 'CRITICAL',
          findingType: 'Exploit',
          chainId: 56,
          scanNodeCount: 3,
          source: { transactionHash: '0x123', block: { number: 12345 } },
        }],
        pageInfo: { hasNextPage: false, totalAlerts: { value: 1, relation: 'eq' } },
      } } });
    },
  });
  assert.equal(captured.url, 'https://api.forta.network/graphql');
  assert.equal(captured.body.variables.input.chainId, 56);
  assert.equal(captured.body.variables.input.createdSince, 3600000);
  assert.ok(captured.body.variables.input.addresses.includes('0x55d398326f99059ff775485246999027b3197955'));
  assert.equal(captured.options.headers.authorization, 'Bearer test-forta-key');
  assert.equal(result.status, 'CRITICAL_ALERTS');
  assert.equal(result.criticalCount, 1);
});

test('Tenderly waits for a full transaction payload instead of simulating a quote as a transaction', async () => {
  const result = await runTenderlySimulator({
    task, opportunity,
    env: { TENDERLY_NODE_RPC_URL: 'https://rpc.tenderly.example' },
    fetchImpl: async () => { throw new Error('Must not call RPC without payload'); },
  });
  assert.equal(result.status, 'AWAITING_EXECUTION_PAYLOAD');
  assert.equal(result.simulationExecuted, false);
});

test('Tenderly RPC simulates an actual payload and never broadcasts it', async () => {
  let captured;
  const tx = {
    from: '0x0000000000000000000000000000000000000001',
    to: '0x0000000000000000000000000000000000000002',
    data: '0x12345678',
    gas: '0x1e8480',
    value: '0',
  };
  const result = await runTenderlySimulator({
    task,
    opportunity: { ...opportunity, simulationTransaction: tx },
    env: { TENDERLY_NODE_RPC_URL: 'https://rpc.tenderly.example' },
    fetchImpl: async (url, options) => {
      captured = { url, body: JSON.parse(options.body) };
      return response({ result: { status: true, gas_used: 120000 } });
    },
  });
  assert.equal(captured.body.method, 'tenderly_simulateTransaction');
  assert.equal(captured.body.params[0].to, tx.to);
  assert.equal(result.status, 'SIMULATED_SUCCESS');
  assert.equal(result.simulationExecuted, true);
  assert.equal(result.executionEnabled, false);
});

test('MEV Guardian uses configured BULLX public RPC fallback and reads fee history', async () => {
  let captured;
  const result = await runMevGuardian({
    task,
    opportunity,
    env: {},
    fetchImpl: async (url, options) => {
      captured = { url, body: JSON.parse(options.body) };
      return response({ result: {
        baseFeePerGas: ['0x3b9aca00', '0x3b9aca00'],
        reward: [['0x3b9aca00', '0x77359400']],
      } });
    },
  });
  assert.match(captured.url, /bsc-dataseed\.binance\.org/);
  assert.equal(captured.body.method, 'eth_feeHistory');
  assert.equal(result.source, 'PUBLIC_RPC_ETH_FEE_HISTORY');
  assert.equal(result.relayEndpointKnown, false);
  assert.equal(result.relaySimulation, 'NOT_RUN_SIGNED_BUNDLE_REQUIRED');
  assert.equal(result.latestBaseFeeGwei, 1);
  assert.equal(result.executionEnabled, false);
});

test('Supervisor blocks a candidate on critical GoPlus, Forta or Tenderly evidence', () => {
  const goPlus = superviseAgentEvidence({ GOPLUS_SECURITY: { status: 'HIGH_RISK', highRisk: true } });
  const forta = superviseAgentEvidence({ FORTA_WATCHER: { status: 'CRITICAL_ALERTS', criticalCount: 1 } });
  const tenderly = superviseAgentEvidence({ TENDERLY_SIMULATOR: { status: 'REVERTED' } });
  assert.equal(goPlus.status, 'REJECT');
  assert.equal(forta.status, 'REJECT');
  assert.equal(tenderly.status, 'REJECT');
});

test('Supervisor does not treat an unconfigured or incomplete specialist as security clearance', () => {
  const missing = superviseAgentEvidence({
    GOPLUS_SECURITY: { status: 'ASSESSED_NO_FLAGGED_RISK' },
    FORTA_WATCHER: { status: 'NO_RECENT_ALERTS' },
    MEV_GUARDIAN: { status: 'FEE_WINDOW_OBSERVED' },
    HUMMINGBOT_SCOUT: { status: 'NOT_CONFIGURED' },
    ZEROX_QUOTE_AUDITOR: { status: 'NOT_CONFIGURED' },
    TENDERLY_SIMULATOR: { status: 'AWAITING_EXECUTION_PAYLOAD' },
  });
  assert.equal(missing.status, 'REVIEW');
  assert.equal(missing.executionAuthorized, false);
});

test('Supervisor reaches MONITOR_ONLY only when all six specialists return complete evidence', () => {
  const result = superviseAgentEvidence({
    HUMMINGBOT_SCOUT: { status: 'OBSERVED' },
    ZEROX_QUOTE_AUDITOR: { status: 'INDICATIVE_QUOTE' },
    GOPLUS_SECURITY: { status: 'ASSESSED_NO_FLAGGED_RISK' },
    FORTA_WATCHER: { status: 'NO_RECENT_ALERTS' },
    TENDERLY_SIMULATOR: { status: 'SIMULATED_SUCCESS' },
    MEV_GUARDIAN: { status: 'FEE_WINDOW_OBSERVED' },
  });
  assert.equal(result.status, 'MONITOR_ONLY');
  assert.equal(result.evidenceCoveragePercent, 100);
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.hardRiskGate, 'NO_CRITICAL_FLAG_IN_COMPLETED_EVIDENCE');
});

test('Supervisor requires review for medium Forta alerts and GoPlus review flags', () => {
  const medium = superviseAgentEvidence({ FORTA_WATCHER: { status: 'ALERTS_FOUND', mediumCount: 1 } });
  const tokenReview = superviseAgentEvidence({ GOPLUS_SECURITY: { status: 'REVIEW' } });
  assert.equal(medium.status, 'REVIEW');
  assert.equal(tokenReview.status, 'REVIEW');
});

test('Agent team returns all six specialist outputs plus the seventh supervisor', async () => {
  const env = {};
  const fetchImpl = async (url, options = {}) => {
    if (String(url).includes('gopluslabs.io')) return response({ code: 1, result: {
      '0x55d398326f99059ff775485246999027b3197955': { is_open_source: '1', is_honeypot: '0' },
      '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d': { is_open_source: '1', is_honeypot: '0' },
    } });
    if (String(url).includes('forta.network')) return response({ data: { alerts: { alerts: [], pageInfo: { hasNextPage: false } } } });
    if (String(url).includes('bsc-dataseed.binance.org')) return response({ result: {
      baseFeePerGas: ['0x3b9aca00', '0x3b9aca00'],
      reward: [['0x3b9aca00', '0x77359400']],
    } });
    throw new Error('Unexpected URL ' + url);
  };
  const result = await runBullxAgentTeam({
    task,
    opportunity,
    env,
    fetchImpl,
    includeAi: false,
  });
  assert.equal(result.mode, 'READ_ONLY_MULTI_AGENT');
  assert.equal(result.version, '1.18.0');
  assert.equal(result.executionAuthorized, false);
  assert.equal(result.verdict, 'REVIEW');
  for (const id of [
    'HUMMINGBOT_SCOUT',
    'ZEROX_QUOTE_AUDITOR',
    'GOPLUS_SECURITY',
    'FORTA_WATCHER',
    'TENDERLY_SIMULATOR',
    'MEV_GUARDIAN',
  ]) assert.ok(result.agents[id], id + ' is present');
  assert.equal(result.supervisor.id, 'BULLX_AI_SUPERVISOR');
});

test('Agent team status lists exactly seven named agents', () => {
  const status = getAgentTeamStatus({});
  assert.equal(status.length, 7);
  assert.ok(status.some((row) => row.id === 'BULLX_AI_SUPERVISOR'));
  assert.ok(status.some((row) => row.id === 'GOPLUS_SECURITY' && row.status === 'READY_PUBLIC_API'));
  assert.ok(status.some((row) => row.id === 'FORTA_WATCHER' && row.status === 'NOT_CONFIGURED'));
});

test('BULLX AI fallback receives only sanitized agent evidence and the deterministic verdict', async () => {
  let captured;
  const result = await buildAstraTelegramBrief(async (_path, options) => {
    captured = options;
    return { answer: 'گزارش صرفاً پایشی است.', provider: 'BULLX_AI' };
  }, {
    chain: 'bsc',
    pair: 'USDT/USDC',
    privateKey: 'must-not-be-sent',
    supervisorVerdict: 'REVIEW',
  }, {
    env: {},
    agentEvidence: {
      GOPLUS_SECURITY: { status: 'HIGH_RISK', highRisk: true, riskFlags: ['HONEYPOT'] },
      UNKNOWN_AGENT: { privateKey: 'never-copy' },
    },
  });
  const context = captured.body.context;
  assert.equal(context.supervisorVerdict, 'REVIEW');
  assert.equal(context.agentEvidence.GOPLUS_SECURITY.highRisk, true);
  assert.equal('UNKNOWN_AGENT' in context.agentEvidence, false);
  assert.equal(JSON.stringify(context).includes('must-not-be-sent'), false);
  assert.equal(JSON.stringify(context).includes('never-copy'), false);
  assert.equal(result.provider, 'BULLX_AI');
});
