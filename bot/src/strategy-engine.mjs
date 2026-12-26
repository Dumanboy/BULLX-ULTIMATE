import { evaluateNetOpportunity } from './risk.mjs';

function clean(value) {
  return String(value ?? '').trim().toLowerCase();
}

function feeTier(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function classifyOpportunity(opportunity) {
  if (!opportunity || typeof opportunity !== 'object') return 'UNCLASSIFIED';
  const buy = opportunity.buy || {};
  const sell = opportunity.sell || {};
  const buyDex = clean(buy.dex || buy.protocol || buy.venue);
  const sellDex = clean(sell.dex || sell.protocol || sell.venue);
  const buyPool = clean(buy.pool);
  const sellPool = clean(sell.pool);
  const buyFee = feeTier(buy.feeTierBps ?? buy.feeTier ?? buy.fee);
  const sellFee = feeTier(sell.feeTierBps ?? sell.feeTier ?? sell.fee);
  if (buyDex && sellDex && buyDex === sellDex && buyFee !== null && sellFee !== null && buyFee !== sellFee) return 'FEE_TIER';
  if (buyDex && sellDex && buyDex !== sellDex && buyPool && sellPool) return 'CROSS_DEX';
  return 'UNCLASSIFIED';
}

export function evaluateStrategyOpportunity(opportunity, options = {}) {
  const strategy = classifyOpportunity(opportunity);
  const economics = evaluateNetOpportunity(opportunity, options.minNetProfitUsd ?? 0.5, options.minNetProfitPercent ?? 0.1);
  if (strategy === 'UNCLASSIFIED') return { eligible: false, strategy, reason: 'STRATEGY_METADATA_INCOMPLETE', economics };
  if (!economics.eligible) return { eligible: false, strategy, reason: economics.reason, economics };
  return { eligible: true, strategy, reason: 'ESTIMATED_NET_QUOTE_ONLY', economics };
}

export function strategyRegistry() {
  return [
    { id: 'manuelFlashArb', name: 'Manuel Flash Arb - Arbitrum', status: 'ACTIVE_WHEN_ARBITRUM_AAVE_UNISWAP_V3_SUSHISWAP_V2_METADATA_AND_AAVE_CAPACITY_ARE_PRESENT', mode: 'quote-only',
      description: 'آداپتر راهبرد پروژهٔ manuelinfosec/flash-arb-bot؛ فقط Quoteهای صریح Uniswap V3 و SushiSwap V2 روی Arbitrum را با ظرفیت خواندنی Aave V3 می‌پذیرد.' },
    { id: 'crossDex', name: 'Cross-DEX', status: 'ACTIVE_WHEN_API_RETURNS_TWO_POOL_QUOTES', mode: 'quote-only',
      description: 'مقایسه دو Quote با venue و pool metadata که API برمی‌گرداند؛ فقط برآورد سود خالص API.' },
    { id: 'feeTier', name: 'Fee-tier', status: 'CONDITIONAL_ON_FEE_TIER_METADATA', mode: 'quote-only',
      description: 'فقط وقتی API برای دو مسیر، DEX یکسان و fee tier متفاوت را صریح برگرداند.' },
    { id: 'triangular', name: 'Triangular', status: 'NOT_ENABLED_MISSING_THREE_LEG_QUOTES', mode: 'disabled',
      description: 'تا دریافت سه قیمت متوالی A→B→C→A با مقدارهای دقیق و هزینه هر مرحله فعال نمی‌شود.' },
    { id: 'newPool', name: 'New-pool radar', status: 'NOT_ENABLED_MISSING_CHAIN_EVENT_INDEXER', mode: 'disabled',
      description: 'کشف استخر جدید نیازمند event indexer و بررسی honeypot/liquidity است.' },
    { id: 'historicalReplay', name: 'Historical replay', status: 'AVAILABLE_FROM_PERSISTED_QUOTE_SAMPLES', mode: 'quote-replay-not-execution',
      description: 'بازپخش نمونه‌های واقعی Quote؛ نتیجه، P/L معامله‌شده یا سود تحقق‌یافته نیست.' },
    { id: 'parameterCalibration', name: 'Parameter calibration', status: 'HEURISTIC_REQUIRES_MINIMUM_SAMPLE', mode: 'offline-heuristic',
      description: 'تنظیم آستانه روی داده تاریخی با holdout زمانی؛ یادگیری تضمین‌کننده سود نیست.' },
  ];
}
