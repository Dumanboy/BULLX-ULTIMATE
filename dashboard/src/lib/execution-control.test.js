import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_EXECUTION_CONTROL,
  normalizeExecutionControl,
  canTransitionExecutionState,
} from "./execution-control-core.js";

test("normalizeExecutionControl always defaults to a locked Paper Mode", () => {
  const result = normalizeExecutionControl();
  assert.equal(result.mode, "paper");
  assert.equal(result.killSwitch, true);
  assert.equal(result.liveArmed, false);
  assert.deepEqual(result.allowedChains, []);
  assert.equal(result.maxTradeNotionalUsd, 0);
});

test("normalizeExecutionControl rejects browser attempts to arm live mode", () => {
  const result = normalizeExecutionControl({
    mode: "live",
    killSwitch: false,
    liveArmed: true,
    allowedChains: ["ethereum"],
    maxTradeNotionalUsd: 10000,
    maxDailyLossUsd: 100,
    maxDailyTradeCount: 1,
    maxGasUsd: 10,
    maxSlippageBps: 20,
    minNetProfitUsd: 5,
  });

  assert.equal(result.mode, "paper");
  assert.equal(result.killSwitch, true);
  assert.equal(result.liveArmed, false);
  assert.ok(result.policyErrors.length > 0);
});

test("normalizeExecutionControl preserves only valid bounded settings", () => {
  const result = normalizeExecutionControl({
    mode: "paper",
    killSwitch: false,
    liveArmed: false,
    allowedChains: ["ethereum", "base"],
    maxTradeNotionalUsd: 20000,
    maxDailyLossUsd: 100,
    maxDailyTradeCount: 5,
    maxGasUsd: 30,
    maxSlippageBps: 100,
    minNetProfitUsd: 10,
  });

  assert.deepEqual(result.allowedChains, ["ethereum", "base"]);
  assert.equal(result.maxTradeNotionalUsd, 20000);
  assert.equal(result.mode, "paper");
});

test("canTransitionExecutionState allows only valid forward states", () => {
  assert.equal(canTransitionExecutionState("queued", "paper_simulated"), true);
  assert.equal(canTransitionExecutionState("queued", "rejected"), true);
  assert.equal(canTransitionExecutionState("submitted", "confirmed"), true);
  assert.equal(canTransitionExecutionState("confirmed", "submitted"), false);
  assert.equal(canTransitionExecutionState("paper_simulated", "submitted"), false);
  assert.equal(canTransitionExecutionState("missing", "confirmed"), false);
});

test("DEFAULT_EXECUTION_CONTROL cannot be mutated by callers", () => {
  assert.equal(Object.isFrozen(DEFAULT_EXECUTION_CONTROL), true);
});