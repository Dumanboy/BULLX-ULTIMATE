import { validateExecutionPolicy } from "./execution-core.js";

export const DEFAULT_EXECUTION_CONTROL = Object.freeze({
  mode: "paper",
  killSwitch: true,
  liveArmed: false,
  allowedChains: Object.freeze([]),
  perChainCapsUsd: Object.freeze({}),
  maxTradeNotionalUsd: 0,
  maxDailyLossUsd: 0,
  maxDailyTradeCount: 0,
  maxGasUsd: 0,
  maxSlippageBps: 0,
  minNetProfitUsd: 0,
});

const EXECUTION_TRANSITIONS = Object.freeze({
  queued: Object.freeze(["paper_simulated", "rejected"]),
  submitted: Object.freeze(["pending", "confirmed", "reverted", "failed", "unknown"]),
  pending: Object.freeze(["confirmed", "reverted", "failed", "unknown"]),
  unknown: Object.freeze(["pending", "confirmed", "reverted", "failed"]),
  paper_simulated: Object.freeze([]),
  rejected: Object.freeze([]),
  confirmed: Object.freeze([]),
  reverted: Object.freeze([]),
  failed: Object.freeze([]),
});

export function normalizeExecutionControl(input = {}) {
  const validated = validateExecutionPolicy(input);
  const policyErrors = [...validated.errors];

  // This release intentionally exposes Paper Mode only. A client cannot arm
  // live execution by writing an entity field or calling a server function.
  if (validated.policy.mode !== "paper" || validated.policy.liveArmed) {
    policyErrors.push("LIVE_MODE_REQUIRES_A_SEPARATE_RELEASE_GATE");
  }

  if (policyErrors.length) {
    return {
      ...DEFAULT_EXECUTION_CONTROL,
      allowedChains: [],
      perChainCapsUsd: {},
      policyErrors,
    };
  }

  const policy = validated.policy;
  return {
    ...DEFAULT_EXECUTION_CONTROL,
    ...policy,
    mode: "paper",
    liveArmed: false,
    allowedChains: [...policy.allowedChains],
    perChainCapsUsd: { ...policy.perChainCapsUsd },
    policyErrors: [],
  };
}

export function canTransitionExecutionState(from, to) {
  return Boolean(EXECUTION_TRANSITIONS[from]?.includes(to));
}