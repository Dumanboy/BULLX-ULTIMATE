import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateNetPnl,
  validateExecutionPolicy,
  evaluateExecutionGuards,
} from "./execution-core.js";

test("calculateNetPnl accounts for all explicit costs in USD and bps", () => {
  const result = calculateNetPnl({
    amountUsd: 10000,
    grossSpreadBps: 150,
    flashLoanFeeBps: 5,
    slippageBps: 20,
    mevBufferBps: 10,
    gasUsd: 12,
    l1FeeUsd: 3,
  });

  assert.equal(result.grossProfitUsd, 150);
  assert.equal(result.flashLoanFeeUsd, 5);
  assert.equal(result.slippageCostUsd, 20);
  assert.equal(result.mevBufferUsd, 10);
  assert.equal(result.gasCostUsd, 12);
  assert.equal(result.l1FeeUsd, 3);
  assert.equal(result.totalCostUsd, 50);
  assert.equal(result.netProfitUsd, 100);
  assert.equal(result.netPct, 1);
});

test("calculateNetPnl rejects zero or negative notional", () => {
  assert.throws(() => calculateNetPnl({ amountUsd: 0 }), /amountUsd/);
  assert.throws(() => calculateNetPnl({ amountUsd: -1 }), /amountUsd/);
});

test("calculateNetPnl rejects missing and non-finite numeric inputs", () => {
  assert.throws(() => calculateNetPnl({ amountUsd: 1000, grossSpreadBps: Number.NaN }), /finite/);
  assert.throws(() => calculateNetPnl({ amountUsd: 1000, gasUsd: Infinity }), /finite/);
});

test("validateExecutionPolicy defaults to paper and disables all live execution", () => {
  const result = validateExecutionPolicy({});
  assert.equal(result.valid, true);
  assert.equal(result.policy.mode, "paper");
  assert.equal(result.policy.killSwitch, true);
  assert.equal(result.policy.liveArmed, false);
});

test("validateExecutionPolicy rejects unsafe or malformed risk limits", () => {
  const result = validateExecutionPolicy({
    mode: "live",
    killSwitch: false,
    liveArmed: true,
    maxTradeNotionalUsd: -5,
    maxDailyLossUsd: Number.NaN,
    maxDailyTradeCount: 0,
    maxGasUsd: 10,
    maxSlippageBps: 100,
    minNetProfitUsd: 5,
    allowedChains: ["unknown-chain"],
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 3);
});

const safeControl = {
  mode: "paper",
  killSwitch: true,
  liveArmed: false,
  allowedChains: ["ethereum"],
  maxTradeNotionalUsd: 25000,
  maxDailyLossUsd: 100,
  maxDailyTradeCount: 5,
  maxGasUsd: 30,
  maxSlippageBps: 50,
  minNetProfitUsd: 5,
};

const eligibleInput = {
  now: 1_800_000_000_000,
  control: { ...safeControl, killSwitch: false },
  signal: { chain: "ethereum", expiresAt: 1_800_000_060_000 },
  quote: {
    executable: true,
    source: "onchain",
    quotedAt: 1_800_000_000_000,
    netProfitUsd: 20,
    amountUsd: 10000,
    gasUsd: 10,
    slippageBps: 20,
    chainId: 1,
  },
  capacity: { availableUsd: 20000, quotedAt: 1_800_000_000_000 },
  dailyStats: { lossUsd: 10, tradeCount: 1 },
};

test("evaluateExecutionGuards allows fresh eligible paper-mode quote", () => {
  const result = evaluateExecutionGuards(eligibleInput);
  assert.equal(result.allowed, true);
  assert.deepEqual(result.reasons, []);
});

test("evaluateExecutionGuards blocks the kill switch", () => {
  const result = evaluateExecutionGuards({
    ...eligibleInput,
    control: { ...eligibleInput.control, killSwitch: true },
  });
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.includes("KILL_SWITCH_ENABLED"));
});

test("evaluateExecutionGuards enforces the lower per-chain notional cap when configured", () => {
  const result = evaluateExecutionGuards({
    ...eligibleInput,
    control: {
      ...eligibleInput.control,
      maxTradeNotionalUsd: 25000,
      perChainCapsUsd: { ethereum: 9000 },
    },
  });
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.includes("TRADE_LIMIT_EXCEEDED"));
});

test("zero disables global, per-chain and daily caps but still requires real capacity and positive net profit", () => {
  const result = evaluateExecutionGuards({
    ...eligibleInput,
    control: {
      ...eligibleInput.control,
      maxTradeNotionalUsd: 0,
      maxDailyLossUsd: 0,
      maxDailyTradeCount: 0,
      minNetProfitUsd: 0,
      perChainCapsUsd: { ethereum: 0 },
    },
    quote: {
      ...eligibleInput.quote,
      amountUsd: 2_500_000,
      netProfitUsd: 0.01,
    },
    capacity: {
      availableUsd: 2_500_000,
      quotedAt: eligibleInput.now,
    },
    dailyStats: {
      lossUsd: 1_000_000,
      tradeCount: 1_000_000,
    },
  });

  assert.equal(result.allowed, true);
  assert.deepEqual(result.reasons, []);
});

test("zero daily trade and loss limits remain unlimited even when stats are unavailable", () => {
  const result = evaluateExecutionGuards({
    ...eligibleInput,
    control: {
      ...eligibleInput.control,
      maxDailyLossUsd: 0,
      maxDailyTradeCount: 0,
    },
    dailyStats: {
      lossUsd: Number.NaN,
      tradeCount: Number.NaN,
    },
  });
  assert.equal(result.reasons.includes("DAILY_LOSS_LIMIT"), false);
  assert.equal(result.reasons.includes("DAILY_TRADE_LIMIT"), false);
});

test("net profit must be strictly positive when minimum profit is zero", () => {
  const result = evaluateExecutionGuards({
    ...eligibleInput,
    quote: { ...eligibleInput.quote, netProfitUsd: 0 },
    control: { ...eligibleInput.control, minNetProfitUsd: 0 },
  });
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.includes("MIN_NET_PROFIT_NOT_MET"));
});

test("evaluateExecutionGuards rejects DexScreener discovery prices", () => {
  const result = evaluateExecutionGuards({
    ...eligibleInput,
    quote: { ...eligibleInput.quote, executable: false, source: "dexscreener" },
  });
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.includes("EXECUTABLE_QUOTE_REQUIRED"));
});

test("evaluateExecutionGuards rejects stale quotes and expired signals", () => {
  const stale = evaluateExecutionGuards({
    ...eligibleInput,
    quote: { ...eligibleInput.quote, quotedAt: 1_799_999_000_000 },
  });
  assert.ok(stale.reasons.includes("STALE_QUOTE"));

  const expired = evaluateExecutionGuards({
    ...eligibleInput,
    signal: { ...eligibleInput.signal, expiresAt: 1_799_999_999_000 },
  });
  assert.ok(expired.reasons.includes("SIGNAL_EXPIRED"));
});

test("evaluateExecutionGuards enforces chain id, capacity and every risk ceiling", () => {
  const result = evaluateExecutionGuards({
    ...eligibleInput,
    quote: {
      ...eligibleInput.quote,
      chainId: 10,
      amountUsd: 30000,
      gasUsd: 50,
      slippageBps: 80,
      netProfitUsd: 1,
    },
    capacity: { availableUsd: 5000, quotedAt: 1_800_000_000_000 },
    dailyStats: { lossUsd: 100, tradeCount: 5 },
  });

  for (const reason of [
    "CHAIN_ID_MISMATCH",
    "TRADE_LIMIT_EXCEEDED",
    "INSUFFICIENT_CAPACITY",
    "DAILY_LOSS_LIMIT",
    "DAILY_TRADE_LIMIT",
    "GAS_LIMIT_EXCEEDED",
    "SLIPPAGE_LIMIT_EXCEEDED",
    "MIN_NET_PROFIT_NOT_MET",
  ]) {
    assert.ok(result.reasons.includes(reason), reason);
  }
});