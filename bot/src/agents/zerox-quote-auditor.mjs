import { agentResult, chainIdFor, decimalToRaw, fetchJson, safeText, tokenDetails } from './agent-utils.mjs';

export async function runZeroXQuoteAuditor({ task, opportunity, env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const apiKey = String(env.ZEROX_API_KEY || '').trim();
  if (!apiKey) {
    return agentResult('ZEROX_QUOTE_AUDITOR', 'NOT_CONFIGURED', {
      reason: 'ZEROX_API_KEY is not configured in the server secret store.',
      mode: 'INDICATIVE_PRICE_ONLY',
    });
  }
  const chainId = chainIdFor(task?.chain ?? opportunity?.chain ?? opportunity?.chainId);
  const sell = tokenDetails(opportunity, 'input', task, env);
  const buy = tokenDetails(opportunity, 'output', task, env);
  const sellAmount = decimalToRaw(task?.amount ?? opportunity?.inputAmount, sell.decimals);
  const taker = String(env.ZEROX_TAKER_ADDRESS || env.BULLX_EXECUTOR_ADDRESS || '').trim();
  if (!chainId || !sell.address || !buy.address || !sellAmount) {
    return agentResult('ZEROX_QUOTE_AUDITOR', 'INSUFFICIENT_TOKEN_METADATA', {
      chainId,
      sellTokenConfigured: Boolean(sell.address && sell.decimals !== null),
      buyTokenConfigured: Boolean(buy.address && buy.decimals !== null),
      amountConfigured: Boolean(sellAmount),
      takerConfigured: Boolean(taker),
      reason: 'A supported chain ID, token addresses/decimals and exact base-unit sell amount are required. The 0x taker is optional for indicative pricing.',
      mode: 'INDICATIVE_PRICE_ONLY',
    });
  }
  if (taker && !/^0x[a-fA-F0-9]{40}$/.test(taker)) {
    return agentResult('ZEROX_QUOTE_AUDITOR', 'INVALID_TAKER_ADDRESS', { reason: 'Configured 0x taker is not a valid EVM address.' });
  }

  const url = new URL('https://api.0x.org/swap/allowance-holder/price');
  url.searchParams.set('chainId', String(chainId));
  url.searchParams.set('sellToken', sell.address);
  url.searchParams.set('buyToken', buy.address);
  url.searchParams.set('sellAmount', sellAmount);
  if (taker && /^0x[a-fA-F0-9]{40}$/.test(taker)) url.searchParams.set('taker', taker);
  try {
    const payload = await fetchJson(url.toString(), {
      headers: { '0x-api-key': apiKey, '0x-version': 'v2', accept: 'application/json' },
    }, 7_000, fetchImpl);
    const liquidityAvailable = payload?.liquidityAvailable === true;
    const routeSources = [...new Set((payload?.route?.fills || [])
      .map((fill) => safeText(fill?.source, 48))
      .filter(Boolean))].slice(0, 12);
    return agentResult('ZEROX_QUOTE_AUDITOR', liquidityAvailable ? 'INDICATIVE_QUOTE' : 'NO_LIQUIDITY', {
      mode: 'INDICATIVE_PRICE_ONLY',
      chainId,
      blockNumber: safeText(String(payload?.blockNumber ?? ''), 32),
      sellToken: sell.address,
      buyToken: buy.address,
      sellAmountRaw: sellAmount,
      takerSupplied: Boolean(taker && /^0x[a-fA-F0-9]{40}$/.test(taker)),
      buyAmountRaw: safeText(String(payload?.buyAmount ?? ''), 96),
      minBuyAmountRaw: safeText(String(payload?.minBuyAmount ?? ''), 96),
      gas: safeText(String(payload?.gas ?? ''), 48),
      gasPrice: safeText(String(payload?.gasPrice ?? ''), 48),
      routeSources,
      liquidityAvailable,
      simulationIncomplete: payload?.issues?.simulationIncomplete === true,
      note: '0x /price is indicative and does not create an order, reserve liquidity or return executable transaction data.',
    });
  } catch (error) {
    return agentResult('ZEROX_QUOTE_AUDITOR', 'DEGRADED', {
      chainId,
      reason: safeText(error?.message || String(error), 180),
      mode: 'INDICATIVE_PRICE_ONLY',
    });
  }
}
