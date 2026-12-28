import { agentResult, chainIdFor, defaultRpcUrlFor, fetchJson, isAddress, safeText, tokenDetails } from './agent-utils.mjs';

const MAX_BLOCK_WINDOW = 2_000;
const DEFAULT_BLOCK_WINDOW = 500;
const RPC_TIMEOUT_MS = 7_000;

const SECURITY_EVENTS = Object.freeze([
  { name: 'OWNERSHIP_TRANSFERRED', topic: '0x8be0079c531659141344cd1fd0a4f28419497f9722a3daafe3b4186f6b6457e0', severity: 'HIGH' },
  { name: 'PAUSED', topic: '0x62e78cea01bee320cd4e420270b5ea74000d11b0c9f74754ebdbfc544b05a258', severity: 'MEDIUM' },
  { name: 'UNPAUSED', topic: '0x5db9ee0a495bf2e6ff9c91a7834c1ba4fdd244a5e8aa4e537bd38aeae4b073aa', severity: 'MEDIUM' },
  { name: 'ROLE_GRANTED', topic: '0x2f8788117e7eff1d82e926ec794901d17c78024a50270940304540a733656f0d', severity: 'HIGH' },
  { name: 'ROLE_REVOKED', topic: '0xf6391f5c32d9c69d2a47ea670b442974b53935d1edc7fd64eb21e047a839171b', severity: 'HIGH' },
  { name: 'ADMIN_CHANGED', topic: '0x7e644d79422f17c01e4894b5f4f588d331ebfa28653d42ae832dc59e38c9798f', severity: 'HIGH' },
  { name: 'PROXY_UPGRADED', topic: '0xbc7cd75a20ee27fd9adebab32041f755214dbc6bffa90cc0225b39da2e5c2d3b', severity: 'HIGH' },
  { name: 'BEACON_UPGRADED', topic: '0x1cf3b03a6cf19fa2baba4df148e9dcabedea7f8a5c07840e207e5c089be95d3e', severity: 'HIGH' },
]);

const EVENT_BY_TOPIC = new Map(SECURITY_EVENTS.map((event) => [event.topic, event]));

function boundedWindow(env) {
  const requested = Number(env.RPC_THREAT_MAX_BLOCKS ?? DEFAULT_BLOCK_WINDOW);
  if (!Number.isFinite(requested)) return DEFAULT_BLOCK_WINDOW;
  return Math.min(MAX_BLOCK_WINDOW, Math.max(50, Math.trunc(requested)));
}

function contractAddresses(task, opportunity, env) {
  return [...new Set([
    tokenDetails(opportunity, 'input', task, env).address,
    tokenDetails(opportunity, 'output', task, env).address,
    opportunity?.buy?.pool,
    opportunity?.sell?.pool,
    opportunity?.buy?.poolAddress,
    opportunity?.sell?.poolAddress,
  ].filter(isAddress).map((value) => value.toLowerCase()))].slice(0, 8);
}

function publicRpcUrl(chain, chainName, env) {
  const custom = env['RPC_THREAT_RPC_URL_' + chainName]
    || env.RPC_THREAT_RPC_URL
    || env['MEV_RPC_URL_' + chainName]
    || env.MEV_RPC_URL;
  const raw = String(custom || defaultRpcUrlFor(chain) || '').trim();
  try {
    const parsed = new URL(raw);
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.toString() : '';
  } catch {
    return '';
  }
}

async function rpcRequest(url, method, params, fetchImpl) {
  const payload = await fetchJson(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }, RPC_TIMEOUT_MS, fetchImpl);
  if (payload?.error || payload?.result === undefined) {
    throw new Error('Public RPC ' + method + ' request failed');
  }
  return payload.result;
}

function safeLog(log) {
  const topic = Array.isArray(log?.topics) ? String(log.topics[0] || '').toLowerCase() : '';
  const event = EVENT_BY_TOPIC.get(topic);
  if (!event) return null;
  return {
    event: event.name,
    severity: event.severity,
    address: safeText(log.address, 48),
    transactionHash: safeText(log.transactionHash, 80),
    blockNumber: safeText(log.blockNumber, 24),
  };
}

export async function runRpcThreatWatcher({
  task,
  opportunity,
  env = process.env,
  fetchImpl = globalThis.fetch,
} = {}) {
  const chain = task?.chain ?? opportunity?.chain ?? opportunity?.chainId;
  const chainId = chainIdFor(chain);
  const chainName = String(chain ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '_');
  const addresses = contractAddresses(task, opportunity, env);
  if (!chainId || !addresses.length) {
    return agentResult('RPC_THREAT_WATCHER', !chainId ? 'UNSUPPORTED_CHAIN' : 'MISSING_ADDRESSES', {
      chainId,
      addressesChecked: addresses,
      reason: !chainId
        ? 'RPC Threat Watcher supports configured EVM chains only.'
        : 'No exact token or pool contract addresses were available for the RPC log filter.',
      executionEnabled: false,
    });
  }

  const rpcUrl = publicRpcUrl(chain, chainName, env);
  if (!rpcUrl) {
    return agentResult('RPC_THREAT_WATCHER', 'NOT_CONFIGURED', {
      chainId,
      addressesChecked: addresses,
      reason: 'No public or configured EVM RPC endpoint is available for this chain.',
      executionEnabled: false,
    });
  }

  const windowBlocks = boundedWindow(env);
  try {
    const headRaw = await rpcRequest(rpcUrl, 'eth_blockNumber', [], fetchImpl);
    if (typeof headRaw !== 'string' || !/^0x[0-9a-f]+$/i.test(headRaw)) {
      throw new Error('RPC returned an invalid latest block number');
    }
    const head = BigInt(headRaw);
    const depth = BigInt(windowBlocks - 1);
    const from = head > depth ? head - depth : 0n;
    const fromBlock = '0x' + from.toString(16);
    const toBlock = '0x' + head.toString(16);
    const logs = await rpcRequest(rpcUrl, 'eth_getLogs', [{
      fromBlock,
      toBlock,
      address: addresses,
      topics: [[...EVENT_BY_TOPIC.keys()]],
    }], fetchImpl);
    if (!Array.isArray(logs)) throw new Error('RPC returned an invalid eth_getLogs result');

    const alerts = logs.map(safeLog).filter(Boolean);
    const highCount = alerts.filter((alert) => alert.severity === 'HIGH').length;
    const mediumCount = alerts.filter((alert) => alert.severity === 'MEDIUM').length;
    const riskFlags = [...new Set(alerts.map((alert) => alert.event))];
    return agentResult('RPC_THREAT_WATCHER', alerts.length ? 'SECURITY_EVENTS_FOUND' : 'NO_RECENT_SECURITY_EVENTS', {
      chainId,
      source: env['RPC_THREAT_RPC_URL_' + chainName] || env.RPC_THREAT_RPC_URL
        ? 'CONFIGURED_RPC'
        : 'PUBLIC_RPC_NO_API_KEY',
      addressesChecked: addresses,
      fromBlock,
      toBlock,
      windowBlocks,
      alertCount: alerts.length,
      highCount,
      mediumCount,
      criticalCount: 0,
      highRisk: false,
      riskFlags,
      alerts: alerts.slice(0, 10),
      note: 'This is bounded event monitoring, not a full threat-intelligence feed. No result in this recent-block window is not a security guarantee. Findings request review; they never authorize execution.',
      executionEnabled: false,
      canPlaceOrders: false,
    });
  } catch (error) {
    return agentResult('RPC_THREAT_WATCHER', 'DEGRADED', {
      chainId,
      source: 'PUBLIC_OR_CONFIGURED_RPC',
      addressesChecked: addresses,
      windowBlocks,
      highRisk: false,
      reason: safeText(error?.message || String(error), 180),
      executionEnabled: false,
      canPlaceOrders: false,
    });
  }
}
