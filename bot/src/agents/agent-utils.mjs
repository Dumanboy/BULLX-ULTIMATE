const DEFAULT_TOKEN_REGISTRY = Object.freeze({
  '56': {
    USDT: { address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18 },
    USDC: { address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', decimals: 18 },
    WBNB: { address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18 },
    BTCB: { address: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c', decimals: 18 },
    ETH: { address: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8', decimals: 18 },
  },
  '1': {
    USDC: { address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
    WETH: { address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', decimals: 18 },
  },
  '137': {
    USDC: { address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', decimals: 6 },
    WPOL: { address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', decimals: 18 },
  },
  '42161': {
    USDC: { address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
    WETH: { address: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', decimals: 18 },
  },
  '10': {
    USDC: { address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', decimals: 6 },
    WETH: { address: '0x4200000000000000000000000000000000000006', decimals: 18 },
  },
  '8453': {
    USDC: { address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
    WETH: { address: '0x4200000000000000000000000000000000000006', decimals: 18 },
  },
});

const DEFAULT_RPC_BY_CHAIN = Object.freeze({
  '1': 'https://ethereum-rpc.publicnode.com',
  '10': 'https://optimism-rpc.publicnode.com',
  '56': 'https://bsc-dataseed.binance.org/',
  '137': 'https://polygon-bor-rpc.publicnode.com',
  '8453': 'https://base-rpc.publicnode.com',
  '42161': 'https://arbitrum-one-rpc.publicnode.com',
});

const CHAIN_IDS = Object.freeze({
  ethereum: 1, mainnet: 1, eth: 1,
  optimism: 10, op: 10,
  bsc: 56, bnb: 56, 'bnb smart chain': 56,
  gnosis: 100,
  polygon: 137,
  base: 8453,
  arbitrum: 42161, 'arbitrum one': 42161,
  avalanche: 43114,
  linea: 59144,
  scroll: 534352,
});

export function safeText(value, maxLength = 180) {
  if (typeof value !== 'string') return null;
  return [...value].map((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : character;
  }).join('').trim().slice(0, maxLength);
}

export function chainIdFor(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (/^\d+$/.test(raw)) return Number(raw);
  return CHAIN_IDS[raw] ?? null;
}

export function isAddress(value) {
  return typeof value === 'string' && /^0x[a-fA-F0-9]{40}$/.test(value);
}

export function defaultRpcUrlFor(chain) {
  const id = chainIdFor(chain);
  return id === null ? null : DEFAULT_RPC_BY_CHAIN[String(id)] || null;
}

export function readTokenRegistry(env = process.env) {
  const merged = Object.fromEntries(Object.entries(DEFAULT_TOKEN_REGISTRY).map(([chain, tokens]) => [
    chain, Object.fromEntries(Object.entries(tokens).map(([symbol, token]) => [symbol, { ...token }])),
  ]));
  const raw = String(env.BULLX_AGENT_TOKEN_REGISTRY_JSON || '').trim();
  if (!raw) return merged;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return merged;
    for (const [chain, tokens] of Object.entries(value)) {
      if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) continue;
      merged[chain] ||= {};
      for (const [symbol, token] of Object.entries(tokens)) {
        if (token && typeof token === 'object' && !Array.isArray(token)) {
          merged[chain][symbol.toUpperCase()] = { ...(merged[chain][symbol.toUpperCase()] || {}), ...token };
        }
      }
    }
    return merged;
  } catch {
    return merged;
  }
}

function registryEntry(registry, chain, symbol) {
  const id = chainIdFor(chain);
  const chainEntry = registry[String(id)] || registry[String(chain).toLowerCase()] || {};
  const token = chainEntry[String(symbol || '').toUpperCase()] || {};
  return token && typeof token === 'object' ? token : {};
}

export function tokenDetails(opportunity, side, task, env = process.env) {
  const isInput = side === 'input';
  const direct = isInput
    ? opportunity?.inputTokenAddress ?? opportunity?.tokenInAddress ?? opportunity?.tokenIn?.address ?? opportunity?.inputToken?.address
    : opportunity?.outputTokenAddress ?? opportunity?.tokenOutAddress ?? opportunity?.tokenOut?.address ?? opportunity?.outputToken?.address;
  const symbol = isInput
    ? opportunity?.inputToken ?? opportunity?.tokenIn?.symbol ?? task?.tokenIn
    : opportunity?.outputToken ?? opportunity?.tokenOut?.symbol ?? task?.tokenOut;
  const registry = readTokenRegistry(env);
  const configured = registryEntry(registry, task?.chain ?? opportunity?.chain ?? opportunity?.chainId, symbol);
  const address = isAddress(direct) ? direct : (isAddress(configured.address) ? configured.address : null);
  const decimalsRaw = isInput
    ? opportunity?.inputTokenDecimals ?? opportunity?.tokenInDecimals
    : opportunity?.outputTokenDecimals ?? opportunity?.tokenOutDecimals;
  const decimals = Number.isInteger(Number(decimalsRaw)) && decimalsRaw !== undefined && decimalsRaw !== null
    ? Number(decimalsRaw)
    : (Number.isInteger(Number(configured.decimals)) ? Number(configured.decimals) : null);
  return {
    symbol: safeText(String(symbol ?? ''), 24),
    address: address ? address.toLowerCase() : null,
    decimals: Number.isInteger(decimals) && decimals >= 0 && decimals <= 36 ? decimals : null,
  };
}

export function decimalToRaw(value, decimals) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) return null;
  const raw = String(value ?? '').trim();
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
  const [whole, fraction = ''] = raw.split('.');
  if (fraction.length > decimals) return null;
  const padded = (fraction + '0'.repeat(decimals)).slice(0, decimals);
  try {
    return (BigInt(whole) * (10n ** BigInt(decimals)) + BigInt(padded || '0')).toString();
  } catch {
    return null;
  }
}

export function numberFrom(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export async function fetchJson(url, options = {}, timeoutMs = 7_000, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch implementation is unavailable');
  const response = await fetchImpl(url, {
    ...options,
    signal: options.signal || AbortSignal.timeout(timeoutMs),
  });
  const raw = await response.text();
  let payload;
  try { payload = raw ? JSON.parse(raw) : {}; } catch { throw new Error('Provider returned invalid JSON'); }
  if (!response.ok) {
    throw new Error('Provider HTTP ' + response.status + ': ' + safeText(payload?.message || payload?.error || response.statusText, 160));
  }
  return payload;
}

export function agentResult(id, status, details = {}) {
  return Object.freeze({
    id,
    status,
    checkedAt: new Date().toISOString(),
    executionEnabled: false,
    ...details,
  });
}
