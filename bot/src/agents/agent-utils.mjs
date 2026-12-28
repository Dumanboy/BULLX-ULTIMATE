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

export function readTokenRegistry(env = process.env) {
  const raw = String(env.BULLX_AGENT_TOKEN_REGISTRY_JSON || '').trim();
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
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
