import { agentResult, chainIdFor, fetchJson, safeText } from './agent-utils.mjs';

function transactionPayload(opportunity) {
  const tx = opportunity?.tenderlyTransaction ?? opportunity?.simulationTransaction ?? opportunity?.executionCandidate?.transaction;
  if (!tx || typeof tx !== 'object') return null;
  const from = tx.from;
  const to = tx.to;
  const data = tx.data ?? tx.input;
  if (!/^0x[a-fA-F0-9]{40}$/.test(String(from || '')) ||
      !/^0x[a-fA-F0-9]{40}$/.test(String(to || '')) ||
      !/^0x(?:[a-fA-F0-9]{2})*$/.test(String(data || ''))) return null;
  return {
    from: String(from).toLowerCase(),
    to: String(to).toLowerCase(),
    data: String(data),
    gas: tx.gas ? String(tx.gas) : '0x0',
    gasPrice: tx.gasPrice ? String(tx.gasPrice) : undefined,
    value: tx.value ? String(tx.value) : '0x0',
  };
}

function statusFrom(result) {
  if (result?.error || result?.error_message || result?.simulation?.error) return 'REVERTED';
  if (result?.status === false || result?.simulation?.status === false || result?.transaction?.status === false) return 'REVERTED';
  if (result?.status === true || result?.simulation?.status === true || result?.transaction?.status === true) return 'SIMULATED_SUCCESS';
  return 'SIMULATION_RESULT_UNCLEAR';
}

export async function runTenderlySimulator({ task, opportunity, env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const tx = transactionPayload(opportunity);
  const chainId = chainIdFor(task?.chain ?? opportunity?.chain ?? opportunity?.chainId);
  const nodeRpc = String(env.TENDERLY_NODE_RPC_URL || '').trim();
  const account = String(env.TENDERLY_ACCOUNT_SLUG || '').trim();
  const project = String(env.TENDERLY_PROJECT_SLUG || '').trim();
  const accessKey = String(env.TENDERLY_ACCESS_KEY || '').trim();
  const configured = Boolean(nodeRpc || (account && project && accessKey));
  if (!configured) {
    return agentResult('TENDERLY_SIMULATOR', 'NOT_CONFIGURED', {
      chainId,
      reason: 'Configure TENDERLY_NODE_RPC_URL or TENDERLY_ACCOUNT_SLUG, TENDERLY_PROJECT_SLUG and TENDERLY_ACCESS_KEY.',
      simulationExecuted: false,
    });
  }
  if (!tx || !chainId) {
    return agentResult('TENDERLY_SIMULATOR', 'AWAITING_EXECUTION_PAYLOAD', {
      chainId,
      reason: 'The current scanner candidate has no complete from/to/calldata transaction payload. A quote cannot be treated as a transaction simulation.',
      simulationExecuted: false,
    });
  }
  try {
    let payload;
    if (nodeRpc) {
      payload = await fetchJson(nodeRpc, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tenderly_simulateTransaction',
          params: [{ ...tx }, 'latest'],
        }),
      }, 12_000, fetchImpl);
      if (payload?.error) throw new Error('Tenderly RPC simulation failed');
      payload = payload?.result || {};
    } else {
      payload = await fetchJson(
        'https://api.tenderly.co/api/v1/account/' + encodeURIComponent(account) + '/project/' + encodeURIComponent(project) + '/simulate',
        {
          method: 'POST',
          headers: { 'X-Access-Key': accessKey, 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({
            network_id: String(chainId),
            from: tx.from,
            to: tx.to,
            input: tx.data,
            gas: tx.gas ? (/^0x/i.test(tx.gas) ? Number.parseInt(tx.gas, 16) : Number(tx.gas)) : 0,
            gas_price: tx.gasPrice ? String(tx.gasPrice) : undefined,
            value: tx.value,
            simulation_type: 'quick',
            save: false,
          }),
        },
        12_000,
        fetchImpl,
      );
    }
    const simulationStatus = statusFrom(payload);
    return agentResult('TENDERLY_SIMULATOR', simulationStatus, {
      chainId,
      simulationExecuted: true,
      gasUsed: payload?.gas_used ?? payload?.transaction?.gas_used ?? null,
      errorMessage: safeText(payload?.error_message ?? payload?.simulation?.error_message ?? payload?.transaction?.error_message, 220),
      simulationId: safeText(payload?.simulation?.id ?? payload?.id, 80),
      note: 'Simulation only. This call does not sign, submit or broadcast the transaction.',
      highRisk: simulationStatus === 'REVERTED',
    });
  } catch (error) {
    return agentResult('TENDERLY_SIMULATOR', 'DEGRADED', {
      chainId,
      simulationExecuted: false,
      reason: safeText(error?.message || String(error), 180),
    });
  }
}
