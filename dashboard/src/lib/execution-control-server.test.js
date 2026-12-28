import test from "node:test";
import assert from "node:assert/strict";
import { getExecutionStatusForAdmin } from "./execution-control.server.js";

function makeBase44(existingRecord) {
  const calls = [];
  const db = {
    filter: async () => existingRecord ? [existingRecord] : [],
    create: async (record) => ({ id: "created", ...record }),
    update: async (id, patch) => {
      calls.push({ id, patch });
      return { ...existingRecord, ...patch };
    },
  };
  return {
    calls,
    base44: {
      asServiceRole: { entities: { ExecutionControl: db } },
    },
  };
}

test("server migrates legacy global, daily and per-chain caps to unlimited zero values", async () => {
  const existing = {
    id: "control-1",
    key: "global",
    mode: "paper",
    kill_switch: true,
    live_armed: false,
    allowed_chains: ["ethereum", "base"],
    per_chain_caps_usd: { ethereum: 25000, base: 50000 },
    max_trade_notional_usd: 100000,
    max_daily_loss_usd: 250,
    max_daily_trade_count: 20,
    max_gas_usd: 30,
    max_slippage_bps: 50,
    min_net_profit_usd: 0,
  };
  const { base44, calls } = makeBase44(existing);

  const status = await getExecutionStatusForAdmin(base44, { id: "admin-1", role: "admin" });

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].patch, {
    max_trade_notional_usd: 0,
    max_daily_loss_usd: 0,
    max_daily_trade_count: 0,
    per_chain_caps_usd: {},
  });
  assert.equal(status.control.maxTradeNotionalUsd, 0);
  assert.equal(status.control.maxDailyLossUsd, 0);
  assert.equal(status.control.maxDailyTradeCount, 0);
  assert.deepEqual(status.control.perChainCapsUsd, {});
});

test("server does not repeatedly migrate an already unlimited policy", async () => {
  const existing = {
    id: "control-1",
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
    min_net_profit_usd: 0,
  };
  const { base44, calls } = makeBase44(existing);

  const status = await getExecutionStatusForAdmin(base44, { id: "admin-1", role: "admin" });

  assert.equal(calls.length, 0);
  assert.equal(status.control.killSwitch, true);
});