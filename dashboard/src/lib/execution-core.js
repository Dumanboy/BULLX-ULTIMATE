const SUPPORTED_CHAINS = Object.freeze({
  ethereum: 1,
  base: 8453,
  arbitrum: 42161,
  bnb: 56,
  polygon: 137,
});

const DEFAULT_POLICY = Object.freeze({
  mode: "paper",
  killSwitch: true,
  liveArmed: false,
  allowedChains: [],
  perChainCapsUsd: {},
  maxTradeNotionalUsd: 0,
  maxDailyLossUsd: 0,
  maxDailyTradeCount: 0,
  maxGasUsd: 0,
  maxSlippageBps: 0,
  minNetProfitUsd: 0,
});

const MAX_QUOTE_AGE_MS = 15_000;

function finiteNumber(value, name) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new TypeError(`${name} must be a finite number`);
  }
  return number;
}

function nonNegative(value, name) {
  const number = finiteNumber(value, name);
  if (number < 0) throw new RangeError(`${name} must be non-negative`);
  return number;
}

function roundUsd(value) {
  return Math.round((value + Number.EPSILON) * 1e8) / 1e8;
}

export function calculateNetPnl(input = {}) {
  const amountUsd = finiteNumber(input.amountUsd, "amountUsd");
  if (amountUsd <= 0) throw new RangeError("amountUsd must be greater than zero");

  const grossSpreadBps = finiteNumber(input.grossSpreadBps ?? 0, "grossSpreadBps");
  const flashLoanFeeBps = nonNegative(input.flashLoanFeeBps ?? 0, "flashLoanFeeBps");
  const slippageBps = nonNegative(input.slippageBps ?? 0, "slippageBps");
  const mevBufferBps = nonNegative(input.mevBufferBps ?? 0, "mevBufferBps");
  const gasCostUsd = nonNegative(input.gasUsd ?? 0, "gasUsd");
  const l1FeeUsd = nonNegative(input.l1FeeUsd ?? 0, "l1FeeUsd");

  const grossProfitUsd = amountUsd * grossSpreadBps / 10_000;
  const flashLoanFeeUsd = amountUsd * flashLoanFeeBps / 10_000;
  const slippageCostUsd = amountUsd * slippageBps / 10_000;
  const mevBufferUsd = amountUsd * mevBufferBps / 10_000;
  const totalCostUsd = flashLoanFeeUsd + slippageCostUsd + mevBufferUsd + gasCostUsd + l1FeeUsd;
  const netProfitUsd = grossProfitUsd - totalCostUsd;

  return {
    amountUsd: roundUsd(amountUsd),
    grossProfitUsd: roundUsd(grossProfitUsd),
    flashLoanFeeUsd: roundUsd(flashLoanFeeUsd),
    slippageCostUsd: roundUsd(slippageCostUsd),
    mevBufferUsd: roundUsd(mevBufferUsd),
    gasCostUsd: roundUsd(gasCostUsd),
    l1FeeUsd: roundUsd(l1FeeUsd),
    totalCostUsd: roundUsd(totalCostUsd),
    netProfitUsd: roundUsd(netProfitUsd),
    netPct: roundUsd((netProfitUsd / amountUsd) * 100),
  };
}

export function validateExecutionPolicy(input = {}) {
  const errors = [];
  const policy = { ...DEFAULT_POLICY, ...input };

  if (!["paper", "live"].includes(policy.mode)) errors.push("mode must be paper or live");
  if (typeof policy.killSwitch !== "boolean") errors.push("killSwitch must be boolean");
  if (typeof policy.liveArmed !== "boolean") errors.push("liveArmed must be boolean");

  if (!Array.isArray(policy.allowedChains)) {
    errors.push("allowedChains must be an array");
    policy.allowedChains = [];
  } else {
    const invalidChains = policy.allowedChains.filter((chain) => !Object.hasOwn(SUPPORTED_CHAINS, chain));
    if (invalidChains.length) errors.push(`unsupported chains: ${invalidChains.join(", ")}`);
    policy.allowedChains = [...new Set(policy.allowedChains.filter((chain) => Object.hasOwn(SUPPORTED_CHAINS, chain)))];
  }

  if (!policy.perChainCapsUsd || typeof policy.perChainCapsUsd !== "object" || Array.isArray(policy.perChainCapsUsd)) {
    errors.push("perChainCapsUsd must be an object");
    policy.perChainCapsUsd = {};
  } else {
    const safeCaps = {};
    for (const [chain, cap] of Object.entries(policy.perChainCapsUsd)) {
      const value = Number(cap);
      if (!Object.hasOwn(SUPPORTED_CHAINS, chain) || !Number.isFinite(value) || value < 0) {
        errors.push(`invalid per-chain cap: ${chain}`);
      } else {
        safeCaps[chain] = value;
      }
    }
    policy.perChainCapsUsd = safeCaps;
  }

  const numericRules = [
    ["maxTradeNotionalUsd", false],
    ["maxDailyLossUsd", false],
    ["maxGasUsd", false],
    ["maxSlippageBps", false],
    ["minNetProfitUsd", false],
  ];

  for (const [field, mustBePositive] of numericRules) {
    try {
      const value = nonNegative(policy[field], field);
      if (mustBePositive && value <= 0) errors.push(`${field} must be greater than zero`);
      if (field === "maxSlippageBps" && value > 5000) errors.push("maxSlippageBps cannot exceed 5000");
    } catch (error) {
      errors.push(error.message);
    }
  }

  const count = Number(policy.maxDailyTradeCount);
  if (!Number.isSafeInteger(count) || count < 0) {
    errors.push("maxDailyTradeCount must be a non-negative safe integer; zero means unlimited");
  }

  policy.maxDailyTradeCount = Number.isSafeInteger(count) && count >= 0 ? count : 0;
  policy.maxTradeNotionalUsd = Number(policy.maxTradeNotionalUsd);
  policy.maxDailyLossUsd = Number(policy.maxDailyLossUsd);
  policy.maxGasUsd = Number(policy.maxGasUsd);
  policy.maxSlippageBps = Number(policy.maxSlippageBps);
  policy.minNetProfitUsd = Number(policy.minNetProfitUsd);

  return { valid: errors.length === 0, errors, policy };
}

export function evaluateExecutionGuards(input = {}) {
  const reasons = [];
  const now = Number(input.now ?? Date.now());
  const { valid, errors, policy } = validateExecutionPolicy(input.control ?? {});

  if (!valid) reasons.push("POLICY_INVALID", ...errors.map((error) => `POLICY:${error}`));
  if (policy.killSwitch) reasons.push("KILL_SWITCH_ENABLED");

  const signal = input.signal ?? {};
  const quote = input.quote ?? {};
  const capacity = input.capacity ?? {};
  const dailyStats = input.dailyStats ?? {};
  const chain = signal.chain;

  if (!Object.hasOwn(SUPPORTED_CHAINS, chain) || !policy.allowedChains.includes(chain)) {
    reasons.push("CHAIN_NOT_ALLOWED");
  }
  if (Number.isFinite(Number(quote.chainId)) && SUPPORTED_CHAINS[chain] !== Number(quote.chainId)) {
    reasons.push("CHAIN_ID_MISMATCH");
  } else if (!Number.isFinite(Number(quote.chainId))) {
    reasons.push("CHAIN_ID_MISSING");
  }

  if (quote.executable !== true || quote.source !== "onchain") {
    reasons.push("EXECUTABLE_QUOTE_REQUIRED");
  }

  const quoteTime = Number(quote.quotedAt);
  const capacityTime = Number(capacity.quotedAt);
  if (!Number.isFinite(quoteTime) || quoteTime > now || now - quoteTime > MAX_QUOTE_AGE_MS) {
    reasons.push("STALE_QUOTE");
  }
  if (!Number.isFinite(capacityTime) || capacityTime > now || now - capacityTime > MAX_QUOTE_AGE_MS) {
    reasons.push("STALE_CAPACITY");
  }

  const expiresAt = Number(signal.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) reasons.push("SIGNAL_EXPIRED");

  const amountUsd = Number(quote.amountUsd);
  const availableUsd = Number(capacity.availableUsd);
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) reasons.push("INVALID_TRADE_AMOUNT");
  const chainCap = Number(policy.perChainCapsUsd?.[chain] ?? 0);
  const globalCap = Number(policy.maxTradeNotionalUsd ?? 0);
  const activeCaps = [globalCap, chainCap].filter((cap) => Number.isFinite(cap) && cap > 0);
  const effectiveTradeCap = activeCaps.length ? Math.min(...activeCaps) : Number.POSITIVE_INFINITY;
  if (Number.isFinite(amountUsd) && amountUsd > effectiveTradeCap) reasons.push("TRADE_LIMIT_EXCEEDED");
  if (!Number.isFinite(availableUsd) || availableUsd < amountUsd) reasons.push("INSUFFICIENT_CAPACITY");

  const dailyLossUsd = Number(dailyStats.lossUsd ?? 0);
  const dailyTradeCount = Number(dailyStats.tradeCount ?? 0);
  if (policy.maxDailyLossUsd > 0 && (!Number.isFinite(dailyLossUsd) || dailyLossUsd >= policy.maxDailyLossUsd)) {
    reasons.push("DAILY_LOSS_LIMIT");
  }
  if (policy.maxDailyTradeCount > 0 && (!Number.isFinite(dailyTradeCount) || dailyTradeCount >= policy.maxDailyTradeCount)) {
    reasons.push("DAILY_TRADE_LIMIT");
  }

  const gasUsd = Number(quote.gasUsd);
  if (!Number.isFinite(gasUsd) || gasUsd > policy.maxGasUsd) reasons.push("GAS_LIMIT_EXCEEDED");

  const slippageBps = Number(quote.slippageBps);
  if (!Number.isFinite(slippageBps) || slippageBps > policy.maxSlippageBps) reasons.push("SLIPPAGE_LIMIT_EXCEEDED");

  const netProfitUsd = Number(quote.netProfitUsd);
  if (!Number.isFinite(netProfitUsd) || netProfitUsd <= policy.minNetProfitUsd) reasons.push("MIN_NET_PROFIT_NOT_MET");

  if (policy.mode === "live" && !policy.liveArmed) reasons.push("LIVE_NOT_ARMED");

  return {
    allowed: reasons.length === 0,
    reasons: [...new Set(reasons)],
    metrics: {
      chain,
      chainId: quote.chainId ?? null,
      amountUsd: Number.isFinite(amountUsd) ? amountUsd : null,
      availableUsd: Number.isFinite(availableUsd) ? availableUsd : null,
      netProfitUsd: Number.isFinite(netProfitUsd) ? netProfitUsd : null,
      quoteAgeMs: Number.isFinite(quoteTime) ? now - quoteTime : null,
    },
  };
}

export const EXECUTION_SUPPORTED_CHAINS = SUPPORTED_CHAINS;
export const EXECUTION_DEFAULT_POLICY = DEFAULT_POLICY;