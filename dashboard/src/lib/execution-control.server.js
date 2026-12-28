import { DEFAULT_EXECUTION_CONTROL, normalizeExecutionControl } from "./execution-control-core.js";

const CHAINS = Object.freeze(["ethereum", "base", "arbitrum", "bnb", "polygon"]);
const LIVE_BLOCKERS = Object.freeze([
  "DEDICATED_SIGNER_AND_RPC_SECRETS_NOT_CONFIGURED",
  "VERIFIED_EXECUTOR_CONTRACTS_NOT_CONFIGURED",
  "ONCHAIN_EXECUTABLE_QUOTE_AND_CAPACITY_ADAPTERS_NOT_CONFIGURED",
  "EXACT_TRANSACTION_SIMULATION_AND_NONCE_LOCK_NOT_RELEASED",
]);

function adminOnly(user) {
  if (!user || user.role !== "admin") {
    throw Object.assign(new Error("Admins only"), { status: 403, code: "FORBIDDEN" });
  }
}

function toCorePolicy(record) {
  if (!record) return { ...DEFAULT_EXECUTION_CONTROL };
  return {
    mode: record.mode ?? "paper",
    killSwitch: record.kill_switch !== false,
    liveArmed: record.live_armed === true,
    allowedChains: Array.isArray(record.allowed_chains) ? record.allowed_chains : [],
    perChainCapsUsd: record.per_chain_caps_usd && typeof record.per_chain_caps_usd === "object"
      ? record.per_chain_caps_usd
      : {},
    maxTradeNotionalUsd: Number(record.max_trade_notional_usd) || 0,
    maxDailyLossUsd: Number(record.max_daily_loss_usd) || 0,
    maxDailyTradeCount: Number(record.max_daily_trade_count) || 0,
    maxGasUsd: Number(record.max_gas_usd) || 0,
    maxSlippageBps: Number(record.max_slippage_bps) || 0,
    minNetProfitUsd: Number(record.min_net_profit_usd) || 0,
  };
}

function toDatabaseRecord(policy, updatedBy) {
  return {
    key: "global",
    mode: "paper",
    kill_switch: policy.killSwitch,
    live_armed: false,
    allowed_chains: policy.allowedChains,
    per_chain_caps_usd: policy.perChainCapsUsd ?? {},
    max_trade_notional_usd: policy.maxTradeNotionalUsd,
    max_daily_loss_usd: policy.maxDailyLossUsd,
    max_daily_trade_count: policy.maxDailyTradeCount,
    max_gas_usd: policy.maxGasUsd,
    max_slippage_bps: policy.maxSlippageBps,
    min_net_profit_usd: policy.minNetProfitUsd,
    updated_by: updatedBy,
  };
}

async function getOrCreateControlRecord(base44) {
  const db = base44.asServiceRole.entities.ExecutionControl;
  const records = await db.filter({ key: "global" }, { sort: "-updated_date", limit: 1 });
  if (records[0]) {
    const current = records[0];
    const hasLegacyCaps =
      Number(current.max_trade_notional_usd ?? 0) > 0 ||
      Number(current.max_daily_loss_usd ?? 0) > 0 ||
      Number(current.max_daily_trade_count ?? 0) > 0 ||
      Object.values(current.per_chain_caps_usd ?? {}).some((cap) => Number(cap) > 0);

    if (hasLegacyCaps) {
      return db.update(current.id, {
        max_trade_notional_usd: 0,
        max_daily_loss_usd: 0,
        max_daily_trade_count: 0,
        per_chain_caps_usd: {},
      });
    }
    return current;
  }

  return db.create(toDatabaseRecord(DEFAULT_EXECUTION_CONTROL, "system"));
}

export async function getExecutionStatusForAdmin(base44, user) {
  adminOnly(user);
  const record = await getOrCreateControlRecord(base44);
  const policy = normalizeExecutionControl(toCorePolicy(record));

  const chains = CHAINS.map((chain) => ({
    chain,
    state: "not_configured",
    liveEnabled: false,
    blockerCount: LIVE_BLOCKERS.length,
  }));

  return {
    control: policy,
    chains,
    liveExecutionAllowed: false,
    liveBlockers: [...LIVE_BLOCKERS],
    schedulerConfigured: false,
    signingConfigured: false,
    checkedAt: new Date().toISOString(),
  };
}

export async function updateExecutionControlForAdmin(base44, user, patch) {
  adminOnly(user);
  const record = await getOrCreateControlRecord(base44);
  const current = toCorePolicy(record);
  const next = normalizeExecutionControl({ ...current, ...patch });

  if (next.policyErrors.length) {
    throw Object.assign(new Error(next.policyErrors.join("; ")), {
      status: 400,
      code: "INVALID_EXECUTION_POLICY",
      details: next.policyErrors,
    });
  }

  // This control plane deliberately permits Paper Mode policy changes only.
  const updated = await base44.asServiceRole.entities.ExecutionControl.update(
    record.id,
    toDatabaseRecord(next, user.id),
  );
  return normalizeExecutionControl(toCorePolicy(updated));
}

export async function listExecutionRunsForAdmin(base44, user, limit = 50) {
  adminOnly(user);
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  return base44.asServiceRole.entities.ExecutionRun.filter(
    {},
    { sort: "-created_date", limit: safeLimit },
  );
}

export const EXECUTION_CHAIN_NAMES = CHAINS;
export const EXECUTION_LIVE_BLOCKERS = LIVE_BLOCKERS;