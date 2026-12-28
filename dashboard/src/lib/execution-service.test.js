import test from "node:test";
import assert from "node:assert/strict";
import { evaluateSignalForExecution, loadDailyExecutionStats, runPaperExecution } from "./execution-service.server.js";

const NOW = 1_800_000_000_000;

function createHarness({ existingRuns = [], signal = null } = {}) {
  const runs = [...existingRuns];
  const reservations = new Map();
  const calls = { created: 0, claims: 0, completed: 0, released: 0 };

  const actor = {
    async claim({ namespace, key }) {
      calls.claims += 1;
      const composite = `${namespace}:${key}`;
      if (reservations.has(composite)) return { claimed: false, state: reservations.get(composite) };
      reservations.set(composite, "reserved");
      return { claimed: true };
    },
    async complete({ namespace, key, result }) {
      calls.completed += 1;
      reservations.set(`${namespace}:${key}`, { state: "complete", result });
      return { completed: true };
    },
    async release({ namespace, key }) {
      calls.released += 1;
      reservations.delete(`${namespace}:${key}`);
      return { released: true };
    },
  };

  const control = {
    key: "global",
    mode: "paper",
    kill_switch: false,
    live_armed: false,
    allowed_chains: ["ethereum"],
    per_chain_caps_usd: {},
    max_trade_notional_usd: 0,
    max_daily_loss_usd: 0,
    max_daily_trade_count: 0,
    max_gas_usd: 30,
    max_slippage_bps: 50,
    min_net_profit_usd: 5,
  };

  const base44 = {
    asServiceRole: {
      actors: { ExecutionGate: () => actor },
      entities: {
        HuntSignal: {
          get: async (id) => (signal?.id === id ? signal : null),
        },
        ExecutionControl: {
          filter: async () => [control],
        },
        ExecutionRun: {
          filter: async (filter) => filter?.idempotency_key
            ? runs.filter((run) => run.idempotency_key === filter.idempotency_key)
            : runs,
          create: async (record) => {
            calls.created += 1;
            const created = { id: `run-${calls.created}`, ...record };
            runs.push(created);
            return created;
          },
        },
      },
    },
  };

  return { base44, runs, calls };
}

test("loadDailyExecutionStats counts only today's live attempts and net losses", async () => {
  const start = new Date(NOW);
  start.setUTCHours(0, 0, 0, 0);
  const today = new Date(start.getTime() + 60 * 60 * 1000).toISOString();
  const yesterday = new Date(start.getTime() - 60 * 60 * 1000).toISOString();

  const { base44 } = createHarness({
    existingRuns: [
      { mode: "live", decision: "confirmed", realized_pnl_usd: -10, tx_hash: "0x1", created_date: today },
      { mode: "live", decision: "reverted", realized_pnl_usd: -2, tx_hash: "0x2", created_date: today },
      { mode: "live", decision: "confirmed", realized_pnl_usd: 5, tx_hash: "0x3", created_date: today },
      { mode: "paper", decision: "paper_simulated", realized_pnl_usd: -100, created_date: today },
      { mode: "live", decision: "confirmed", realized_pnl_usd: -50, tx_hash: "0x4", created_date: yesterday },
    ],
  });

  const stats = await loadDailyExecutionStats({ base44, now: NOW });
  assert.equal(stats.tradeCount, 3);
  assert.equal(stats.lossUsd, 7);
  assert.equal(stats.recordsConsidered, 5);
});

function signalRecord() {
  return {
    id: "signal-1",
    status: "armed",
    chain: "ethereum",
    symbol: "WETH/USDC",
    buy_dex: "DEX-A",
    sell_dex: "DEX-B",
    amount_usd: 10000,
    net_pct: 0.8,
    expires_at: new Date(NOW + 60_000).toISOString(),
    intent_json: JSON.stringify({ mode: "quote_only", size: { amountUsd: 10000 } }),
  };
}

function executableQuote(overrides = {}) {
  return {
    id: "quote-123",
    executable: true,
    source: "onchain",
    chainId: 1,
    quotedAt: NOW,
    amountUsd: 10000,
    availableUsd: 20000,
    netProfitUsd: 25,
    gasUsd: 10,
    slippageBps: 20,
    ...overrides,
  };
}

test("evaluateSignalForExecution rejects a missing signal", async () => {
  const { base44 } = createHarness();
  await assert.rejects(
    () => evaluateSignalForExecution({ base44, signalId: "missing", now: NOW }),
    (error) => error.status === 404,
  );
});

test("runPaperExecution rejects discovery-only signal prices", async () => {
  const { base44, runs, calls } = createHarness({ signal: signalRecord() });
  const result = await runPaperExecution({ base44, signalId: "signal-1", now: NOW });

  assert.equal(result.run.decision, "rejected");
  assert.ok(result.run.rejection_reasons.includes("EXECUTABLE_QUOTE_REQUIRED"));
  assert.equal(result.run.mode, "paper");
  assert.equal(result.run.tx_hash, undefined);
  assert.equal(result.run.realized_pnl_usd, undefined);
  assert.equal(runs.length, 1);
  assert.equal(calls.completed, 1);
});

test("runPaperExecution records a valid on-chain quote as simulation only", async () => {
  const { base44, calls } = createHarness({ signal: signalRecord() });
  const result = await runPaperExecution({
    base44,
    signalId: "signal-1",
    now: NOW,
    quoteProvider: async () => executableQuote(),
  });

  assert.equal(result.run.decision, "paper_simulated");
  assert.equal(result.run.mode, "paper");
  assert.equal(result.run.tx_hash, undefined);
  assert.equal(result.run.realized_pnl_usd, undefined);
  assert.equal(calls.created, 1);
});

test("duplicate signal execution returns the existing journal entry", async () => {
  const { base44, runs, calls } = createHarness({ signal: signalRecord() });
  const quoteProvider = async () => executableQuote();

  const first = await runPaperExecution({ base44, signalId: "signal-1", now: NOW, quoteProvider });
  const second = await runPaperExecution({ base44, signalId: "signal-1", now: NOW, quoteProvider });

  assert.equal(first.run.id, second.run.id);
  assert.equal(second.duplicate, true);
  assert.equal(runs.length, 1);
  assert.equal(calls.created, 1);
});

test("kill switch produces a rejected journal entry without broadcast capability", async () => {
  const harness = createHarness({ signal: signalRecord() });
  harness.base44.asServiceRole.entities.ExecutionControl.filter = async () => [{
    key: "global",
    mode: "paper",
    kill_switch: true,
    live_armed: false,
    allowed_chains: ["ethereum"],
    per_chain_caps_usd: {},
    max_trade_notional_usd: 0,
    max_daily_loss_usd: 0,
    max_daily_trade_count: 0,
    max_gas_usd: 30,
    max_slippage_bps: 50,
    min_net_profit_usd: 5,
  }];

  const result = await runPaperExecution({
    base44: harness.base44,
    signalId: "signal-1",
    now: NOW,
    quoteProvider: async () => executableQuote(),
  });

  assert.equal(result.run.decision, "rejected");
  assert.ok(result.run.rejection_reasons.includes("KILL_SWITCH_ENABLED"));
});