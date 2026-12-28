import { agentResult, chainIdFor, defaultRpcUrlFor, fetchJson, numberFrom, safeText } from './agent-utils.mjs';

function toBigInt(value) {
  try { return BigInt(value); } catch { return null; }
}

function gwei(value) {
  const amount = toBigInt(value);
  if (amount === null) return null;
  return Number(amount) / 1e9;
}

export async function runMevGuardian({ task, opportunity, env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const chainId = chainIdFor(task?.chain ?? opportunity?.chain ?? opportunity?.chainId);
  const chainName = String(task?.chain ?? opportunity?.chain ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '_');
  const rpcUrl = String(env['MEV_RPC_URL_' + chainName] || env.MEV_RPC_URL || defaultRpcUrlFor(task?.chain ?? opportunity?.chain ?? opportunity?.chainId) || '').trim();
  const relayEndpointKnown = Boolean(env.FLASHBOTS_RELAY_URL || chainId === 1);
  if (!rpcUrl) {
    return agentResult('MEV_GUARDIAN', 'NOT_CONFIGURED', {
      chainId,
      relayEndpointKnown,
      relaySimulation: 'NOT_RUN_SIGNED_BUNDLE_REQUIRED',
      reason: 'No public or configured EVM RPC URL is available for this chain.',
      executionEnabled: false,
    });
  }
  try {
    const payload = await fetchJson(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_feeHistory',
        params: ['0x5', 'pending', [50, 90]],
      }),
    }, 7_000, fetchImpl);
    if (payload?.error || !payload?.result) throw new Error('RPC fee-history request failed');
    const history = payload.result;
    const baseFees = Array.isArray(history.baseFeePerGas) ? history.baseFeePerGas.map(gwei).filter(Number.isFinite) : [];
    const rewards = Array.isArray(history.reward) ? history.reward.flat() : [];
    const tips = rewards.map(gwei).filter(Number.isFinite);
    const latestBaseFeeGwei = baseFees.length ? baseFees[baseFees.length - 1] : null;
    const medianTipGwei = tips.length ? [...tips].sort((a, b) => a - b)[Math.floor(tips.length / 2)] : null;
    const p90TipGwei = tips.length ? [...tips].sort((a, b) => a - b)[Math.floor((tips.length - 1) * 0.9)] : null;
    const quotedGasPriceGwei = numberFrom(opportunity?.gasPriceGwei);
    const pressure = latestBaseFeeGwei !== null && p90TipGwei !== null && p90TipGwei > Math.max(0.1, medianTipGwei || 0) * 3;
    return agentResult('MEV_GUARDIAN', pressure ? 'ELEVATED_TIP_PRESSURE' : 'FEE_WINDOW_OBSERVED', {
      chainId,
      source: env['MEV_RPC_URL_' + chainName] || env.MEV_RPC_URL ? 'CONFIGURED_RPC_ETH_FEE_HISTORY' : 'PUBLIC_RPC_ETH_FEE_HISTORY',
      latestBaseFeeGwei,
      medianTipGwei,
      p90TipGwei,
      quotedGasPriceGwei,
      elevatedTipPressure: pressure,
      relayEndpointKnown,
      relaySimulation: 'NOT_RUN_SIGNED_BUNDLE_REQUIRED',
      note: 'Only public fee conditions were sampled. Flashbots eth_callBundle requires an externally signed bundle and relay authentication; no bundle was sent or simulated here.',
      executionEnabled: false,
    });
  } catch (error) {
    return agentResult('MEV_GUARDIAN', 'DEGRADED', {
      chainId,
      relayConfigured,
      relaySimulation: 'NOT_RUN_SIGNED_BUNDLE_REQUIRED',
      reason: safeText(error?.message || String(error), 180),
    });
  }
}
