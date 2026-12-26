/**
 * BULLX integration adapter for manuelinfosec/flash-arb-bot.
 * MIT-licensed upstream architecture reference. No upstream executor, signer,
 * deploy workflow, private key or transaction-broadcasting code is imported.
 */
export const MANUEL_FLASH_ARB = Object.freeze({
  id: 'MANUEL_FLASH_ARB',
  name: 'Manuel Flash Arb',
  upstream: 'https://github.com/manuelinfosec/flash-arb-bot',
  upstreamCommit: 'dd89d1ccfefb4a7ec34d993ec3ee7fa27ac865f5',
  license: 'MIT',
  chainId: '42161',
  network: 'Arbitrum One',
  lender: 'Aave V3',
  route: 'Uniswap V3 <-> SushiSwap V2',
  strategy: 'MANUEL_AAVE_V3_UNISWAP_V3_SUSHISWAP_V2',
  mode: 'QUOTE_ONLY',
  liveExecutionEnabled: false,
});

const ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const VALID_V3_FEES = new Set([100, 500, 3000, 10000]);

function norm(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ');
}
function venue(side) {
  return norm(side?.dex || side?.protocol || side?.venue || side?.name);
}
function poolAddress(side) {
  const value = side?.poolAddress || side?.pool || side?.address;
  return typeof value === 'string' && ADDRESS.test(value) ? value : null;
}
function readV3Fee(side) {
  const rawTier = side?.v3Fee ?? side?.feeTier;
  if (rawTier !== undefined && rawTier !== null && rawTier !== '') {
    const value = Number(rawTier);
    return Number.isInteger(value) && VALID_V3_FEES.has(value) ? value : null;
  }
  const bps = side?.feeTierBps ?? side?.feeBps ?? side?.fee;
  if (bps === undefined || bps === null || bps === '') return null;
  const n = Number(bps);
  if (!Number.isFinite(n)) return null;
  const normalized = n < 100 ? n * 100 : n;
  return Number.isInteger(normalized) && VALID_V3_FEES.has(normalized) ? normalized : null;
}
function isSushiV2(side) {
  const descriptor = [venue(side), norm(side?.kind), norm(side?.version), norm(side?.protocolVersion)].join(' ');
  return descriptor.includes('sushi') &&
    (descriptor.includes('v2') || side?.isV2 === true || norm(side?.kind) === 'v2');
}
function isUniswapV3(side) {
  return venue(side).includes('uniswap') && readV3Fee(side) !== null;
}
function isArbitrum(chain) {
  const value = norm(chain);
  return value === '42161' || value === 'arbitrum' || value === 'arbitrum one' || value === 'arbitrum mainnet';
}

/**
 * Strict classification: chain + explicit venues + canonical pool addresses
 * + supported Uniswap V3 fee tier. Ambiguous route metadata is rejected.
 */
export function classifyManuelFlashArb(chain, opportunity) {
  if (!isArbitrum(chain) || !opportunity || typeof opportunity !== 'object') return null;
  const buy = opportunity.buy || {};
  const sell = opportunity.sell || {};
  const sides = [buy, sell];
  const uni = sides.find(isUniswapV3);
  const sushi = sides.find(isSushiV2);
  if (!uni || !sushi || uni === sushi) return null;
  const uniPool = poolAddress(uni);
  const sushiPool = poolAddress(sushi);
  if (!uniPool || !sushiPool || uniPool.toLowerCase() === sushiPool.toLowerCase()) return null;

  return Object.freeze({
    ...MANUEL_FLASH_ARB,
    buyDex: venue(buy),
    sellDex: venue(sell),
    uniswapV3Pool: uniPool,
    sushiSwapV2Pool: sushiPool,
    uniswapV3Fee: readV3Fee(uni),
  });
}

export function manuelFlashArbStatus(enabled = true) {
  return {
    id: MANUEL_FLASH_ARB.id,
    name: MANUEL_FLASH_ARB.name,
    upstream: MANUEL_FLASH_ARB.upstream,
    upstreamCommit: MANUEL_FLASH_ARB.upstreamCommit,
    license: MANUEL_FLASH_ARB.license,
    network: MANUEL_FLASH_ARB.network,
    chainId: MANUEL_FLASH_ARB.chainId,
    lender: MANUEL_FLASH_ARB.lender,
    route: MANUEL_FLASH_ARB.route,
    status: enabled ? 'READY_FOR_EXPLICIT_QUOTE_METADATA' : 'DISABLED_BY_CONFIGURATION',
    mode: enabled ? MANUEL_FLASH_ARB.mode : 'DISABLED',
    liveExecutionEnabled: false,
    quoteSource: 'BULLX_WORKER_SCAN_API',
    capacityRequirement: 'AAVE_V3_READ_ONLY_FLASH_LOAN_ELIGIBILITY',
    requiredQuoteFields: ['buy/sell venue', 'canonical pool address', 'Uniswap V3 fee tier', 'positive net profit'],
  };
}