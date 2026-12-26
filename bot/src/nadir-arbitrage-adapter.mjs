/**
 * Compatibility adapter for NadirAliOfficial/flash-loan-arbitrage-bot.
 *
 * The upstream project is a legacy ethers-v5 Ethereum-only bot. Its scanner
 * and executor are not copied into the cloud service: the upstream scanner
 * mixes directional quotes with estimated fees and the contract lacks an
 * initiator check in executeOperation. Instead, BULLX consumes fresh quotes
 * from its own authenticated Worker API and uses this adapter only to map
 * upstream DEX identifiers/route metadata into BULLX's quote-only pipeline.
 */
const UPSTREAM = 'NadirAliOfficial/flash-loan-arbitrage-bot';

const DEX_IDS = Object.freeze({
  0: 'UNISWAP_V2',
  1: 'UNISWAP_V3',
  2: 'SUSHISWAP',
  3: 'BALANCER_V2',
  4: 'CURVE',
  5: 'DODO',
});

const VENUE_ALIASES = new Map([
  ['uniswap', 'UNISWAP_V2'],
  ['uniswap v2', 'UNISWAP_V2'],
  ['uniswap-v2', 'UNISWAP_V2'],
  ['uniswap_v2', 'UNISWAP_V2'],
  ['uniswap v3', 'UNISWAP_V3'],
  ['uniswap-v3', 'UNISWAP_V3'],
  ['uniswap_v3', 'UNISWAP_V3'],
  ['sushi', 'SUSHISWAP'],
  ['sushiswap', 'SUSHISWAP'],
  ['sushi swap', 'SUSHISWAP'],
  ['balancer', 'BALANCER_V2'],
  ['balancer v2', 'BALANCER_V2'],
  ['balancer-v2', 'BALANCER_V2'],
  ['balancer vault', 'BALANCER_V2'],
  ['curve', 'CURVE'],
  ['curve finance', 'CURVE'],
  ['dodo', 'DODO'],
  ['dodo exchange', 'DODO'],
]);

const BULLX_EXECUTION_SUPPORT = Object.freeze({
  UNISWAP_V2: 'ALLOWLIST_AND_DEPLOYED_EXECUTOR_REQUIRED',
  UNISWAP_V3: 'ALLOWLIST_AND_DEPLOYED_EXECUTOR_REQUIRED',
  SUSHISWAP: 'ROUTER_VERIFICATION_AND_ALLOWLIST_REQUIRED',
  BALANCER_V2: 'PROVIDER_ADAPTER_AND_FORK_TEST_REQUIRED',
  CURVE: 'NOT_IMPLEMENTED_IN_BULLX_EXECUTOR',
  DODO: 'NOT_IMPLEMENTED_IN_BULLX_EXECUTOR',
});

function text(value) {
  return String(value ?? '').trim();
}

function token(value) {
  return text(value).toUpperCase();
}

export function normalizeNadirDex(value) {
  if (typeof value === 'number' && Number.isInteger(value)) return DEX_IDS[value] || null;
  const raw = text(value);
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return DEX_IDS[Number(raw)] || null;
  const key = raw.toLowerCase().replace(/\s+/g, ' ').trim();
  return VENUE_ALIASES.get(key) || null;
}

function readVenue(side, fallback) {
  return normalizeNadirDex(
    side?.dex ?? side?.protocol ?? side?.venue ?? fallback,
  );
}

function readPool(side) {
  return text(side?.pool ?? side?.poolAddress ?? side?.address ?? side?.poolId) || null;
}

function readFee(side, fallback) {
  const raw = side?.feeTierBps ?? side?.feeTier ?? side?.fee ?? fallback;
  if (raw === null || raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function validateRouteCycle(opportunity) {
  const buy = opportunity?.buy || {};
  const sell = opportunity?.sell || {};
  const input = token(opportunity?.inputToken ?? opportunity?.tokenIn ?? opportunity?.pair?.tokenA);
  const output = token(opportunity?.outputToken ?? opportunity?.tokenOut ?? opportunity?.pair?.tokenB);
  const buyIn = token(buy.tokenIn ?? buy.inputToken);
  const buyOut = token(buy.tokenOut ?? buy.outputToken);
  const sellIn = token(sell.tokenIn ?? sell.inputToken);
  const sellOut = token(sell.tokenOut ?? sell.outputToken);

  const checks = [];
  if (input && buyIn && input !== buyIn) checks.push('BUY_INPUT_TOKEN_MISMATCH');
  if (output && buyOut && output !== buyOut) checks.push('BUY_OUTPUT_TOKEN_MISMATCH');
  if (output && sellIn && output !== sellIn) checks.push('SELL_INPUT_TOKEN_MISMATCH');
  if (input && sellOut && input !== sellOut) checks.push('SELL_OUTPUT_TOKEN_MISMATCH');

  const buyChain = text(buy.chainId ?? buy.chain);
  const sellChain = text(sell.chainId ?? sell.chain);
  const parentChain = text(opportunity?.chainId ?? opportunity?.chain);
  if (buyChain && sellChain && buyChain !== sellChain) checks.push('CROSS_CHAIN_ROUTE_NOT_ATOMIC');
  if (parentChain && buyChain && parentChain !== buyChain) checks.push('BUY_CHAIN_MISMATCH');
  if (parentChain && sellChain && parentChain !== sellChain) checks.push('SELL_CHAIN_MISMATCH');

  return { valid: checks.length === 0, checks };
}

/**
 * Read upstream-format or BULLX-format route metadata. This never treats the
 * upstream bot's expectedProfit as a trusted quote or authorizes execution.
 */
export function inspectNadirOpportunity(opportunity) {
  const buy = opportunity?.buy || {};
  const sell = opportunity?.sell || {};
  const legacySource = opportunity?.sourceDex;
  const legacyTarget = opportunity?.targetDex;
  const buyVenue = readVenue(buy, legacySource);
  const sellVenue = readVenue(sell, legacyTarget);
  const buyPool = readPool(buy);
  const sellPool = readPool(sell);
  const buyFee = readFee(buy, opportunity?.sourceFee);
  const sellFee = readFee(sell, opportunity?.targetFee);

  const reasons = [];
  if (!buyVenue || !sellVenue) reasons.push('UNSUPPORTED_OR_MISSING_VENUE');
  if (!buyPool || !sellPool) reasons.push('POOL_METADATA_MISSING');
  if (buyPool && sellPool && buyPool.toLowerCase() === sellPool.toLowerCase()) reasons.push('SAME_POOL_ROUTE');
  const cycle = validateRouteCycle(opportunity);
  reasons.push(...cycle.checks);

  let strategy = null;
  if (buyVenue && sellVenue) {
    if (buyVenue !== sellVenue) strategy = 'CROSS_DEX';
    else if (buyFee !== null && sellFee !== null && buyFee !== sellFee) strategy = 'FEE_TIER';
  }
  if (!strategy) reasons.push('ROUTE_STRATEGY_NOT_CLASSIFIABLE');

  const quoteBacked = opportunity?.positiveNet === true &&
    opportunity?.profitability === 'ESTIMATED_NET_PROFIT' &&
    !opportunity?.notEvaluableReason &&
    Number.isFinite(Number(opportunity?.netProfitUsd)) &&
    Number.isFinite(Number(opportunity?.netProfitPercent));

  if (!quoteBacked) reasons.push('BULLX_NET_QUOTE_REQUIRED');

  const compatible = reasons.length === 0 && Boolean(strategy);
  return Object.freeze({
    source: UPSTREAM,
    compatible,
    mode: 'QUOTE_ONLY',
    strategy,
    buyVenue,
    sellVenue,
    buyLegacyDexId: buyVenue ? Object.entries(DEX_IDS).find(([, name]) => name === buyVenue)?.[0] ?? null : null,
    sellLegacyDexId: sellVenue ? Object.entries(DEX_IDS).find(([, name]) => name === sellVenue)?.[0] ?? null : null,
    buyPool,
    sellPool,
    buyFeeTier: buyFee,
    sellFeeTier: sellFee,
    executionEnabled: false,
    executionSupport: {
      buy: buyVenue ? BULLX_EXECUTION_SUPPORT[buyVenue] : null,
      sell: sellVenue ? BULLX_EXECUTION_SUPPORT[sellVenue] : null,
    },
    reasons,
  });
}

export function nadirIntegrationStatus() {
  return Object.freeze({
    id: 'nadir-flash-loan-arbitrage',
    source: UPSTREAM,
    status: 'CONNECTED_TO_BULLX_QUOTE_PIPELINE',
    mode: 'QUOTE_ONLY',
    input: 'Authenticated BULLX Worker /api/scan responses',
    capacity: 'BULLX Worker Aave/Morpho read-only capacity snapshots',
    supportedVenueMetadata: Object.keys(DEX_IDS).map((id) => ({
      legacyDexId: Number(id),
      venue: DEX_IDS[id],
      executionReadiness: BULLX_EXECUTION_SUPPORT[DEX_IDS[id]],
    })),
    executionEnabled: false,
    note: 'Upstream transaction signer and legacy contract are intentionally not run. No private key is required by this integration.',
  });
}
