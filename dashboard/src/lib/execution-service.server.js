import { evaluateExecutionGuards } from "./execution-core.js";
import { getExecutionStatusForAdmin } from "./execution-control.server.js";

const RESERVATION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

async function createIdempotencyKey(signal, quote) {
  const identity = [
    signal.id,
    signal.chain,
    signal.buy_dex,
    signal.sell_dex,
    quote?.id ?? quote?.quoteId ?? quote?.blockNumber ?? "discovery-only",
  ].join("|");
  const bytes = new TextEncoder().encode(identity);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function parseIntent(signal) {
  if (!signal.intent_json) return null;
  try {
    return JSON.parse(signal.intent_json);
  } catch {
    return null;
  }
}

async function getSignal(base44, signalId) {
  if (typeof signalId !== "string" || signalId.length < 1 || signalId.length > 128) {
    throw Object.assign(new Error("Invalid signal id"), { status: 400, code: "INVALID_SIGNAL_ID" });
  }
  const signal = await base44.asServiceRole.entities.HuntSignal.get(signalId).catch((error) => {
    if (error?.status === 404) return null;
    throw error;
  });
  if (!signal) throw Object.assign(new Error("Signal not found"), { status: 404, code: "SIGNAL_NOT_FOUND" });
  return signal;
}

async function findExistingRun(base44, idempotencyKey) {
  const records = await base44.asServiceRole.entities.ExecutionRun.filter(
    { idempotency_key: idempotencyKey },
    { sort: "-created_date", limit: 1 },
  );
  return records[0] ?? null;
}

export async function loadDailyExecutionStats({ base44, now = Date.now() }) {
  const startOfDay = new Date(now);
  startOfDay.setUTCHours(0, 0, 0, 0);
  const startTimestamp = startOfDay.getTime();
  const recentRuns = await base44.asServiceRole.entities.ExecutionRun.filter(
    {},
    { sort: "-created_date", limit: 100 },
  );

  const todaysLiveRuns = recentRuns.filter((run) => {
    const createdAt = Date.parse(run.created_date ?? run.started_at ?? "");
    return run.mode === "live" && Number.isFinite(createdAt) && createdAt >= startTimestamp && createdAt <= now;
  });

  const realizedNetUsd = todaysLiveRuns.reduce((sum, run) => {
    const value = Number(run.realized_pnl_usd);
    return sum + (Number.isFinite(value) ? value : 0);
  }, 0);

  const tradeCount = todaysLiveRuns.filter((run) =>
    Boolean(run.tx_hash) || ["submitted", "pending", "confirmed", "reverted", "failed", "unknown"].includes(run.decision),
  ).length;

  return {
    lossUsd: Math.max(0, -realizedNetUsd),
    tradeCount,
    recordsConsidered: recentRuns.length,
    asOf: new Date(now).toISOString(),
  };
}

export async function evaluateSignalForExecution({
  base44,
  signalId,
  now = Date.now(),
  quoteProvider = null,
  dailyStats = null,
}) {
  if (!base44?.asServiceRole) {
    throw new TypeError("A server-side Base44 service client is required");
  }

  const signal = await getSignal(base44, signalId);
  const currentDailyStats = dailyStats ?? await loadDailyExecutionStats({ base44, now });
  const intent = parseIntent(signal);
  let quote = null;

  if (typeof quoteProvider === "function") {
    try {
      quote = await quoteProvider({ signal, intent });
    } catch {
      quote = null;
    }
  }

  const idempotencyKey = await createIdempotencyKey(signal, quote);
  const gate = base44.asServiceRole.actors.ExecutionGate("global");
  const claim = await gate.claim({
    namespace: "signal",
    key: idempotencyKey,
    expiresAt: now + RESERVATION_TTL_MS,
  });

  if (!claim?.claimed) {
    return {
      duplicate: true,
      run: await findExistingRun(base44, idempotencyKey),
    };
  }

  let runRecord = null;
  try {
    const status = await getExecutionStatusForAdmin(base44, { id: "server", role: "admin" });
    const guardQuote = quote ?? {
      executable: false,
      source: "dexscreener",
      quotedAt: 0,
      chainId: null,
      amountUsd: Number(signal.amount_usd) || 0,
      availableUsd: 0,
      netProfitUsd: 0,
      gasUsd: 0,
      slippageBps: Number(signal.slippage_bps) || 0,
    };
    const capacity = quote
      ? { availableUsd: quote.availableUsd, quotedAt: quote.quotedAt }
      : { availableUsd: 0, quotedAt: 0 };

    const guards = evaluateExecutionGuards({
      now,
      control: status.control,
      signal: {
        chain: signal.chain,
        expiresAt: Date.parse(signal.expires_at),
      },
      quote: guardQuote,
      capacity,
      dailyStats: currentDailyStats,
    });

    const decision = guards.allowed ? "paper_simulated" : "rejected";
    const route = {
      buy: signal.buy_dex,
      sell: signal.sell_dex,
      token: signal.symbol,
      quoteSource: quote?.source ?? "discovery_only",
    };
    runRecord = await base44.asServiceRole.entities.ExecutionRun.create({
      signal_id: signal.id,
      chain: signal.chain,
      mode: "paper",
      idempotency_key: idempotencyKey,
      decision,
      rejection_reasons: guards.reasons,
      expected_profit_usd: Number.isFinite(Number(quote?.netProfitUsd)) ? Number(quote.netProfitUsd) : 0,
      expected_net_pct: Number.isFinite(Number(signal.net_pct)) ? Number(signal.net_pct) : 0,
      amount_usd: Number.isFinite(Number(quote?.amountUsd)) ? Number(quote.amountUsd) : Number(signal.amount_usd) || 0,
      route_json: JSON.stringify(route),
      quote_id: quote?.id ?? quote?.quoteId ?? "",
      quote_block: Number.isInteger(quote?.blockNumber) ? quote.blockNumber : undefined,
      quote_timestamp: Number.isFinite(Number(quote?.quotedAt)) ? new Date(Number(quote.quotedAt)).toISOString() : undefined,
      started_at: new Date(now).toISOString(),
      completed_at: new Date(now).toISOString(),
      failure_reason: guards.reasons.length ? guards.reasons.join(",") : undefined,
    });

    await gate.complete({
      namespace: "signal",
      key: idempotencyKey,
      result: { runId: runRecord.id, decision },
    }).catch((error) => {
      // A journal record already exists. Keep the reservation so a retry cannot
      // create a second entry while the actor state is being reconciled.
      return { gateSyncFailed: true, error };
    });

    return { duplicate: false, run: runRecord, guards };
  } catch (error) {
    if (!runRecord) {
      await gate.release({ namespace: "signal", key: idempotencyKey }).catch(() => undefined);
    }
    throw error;
  }
}

export async function runPaperExecution(input) {
  return evaluateSignalForExecution(input);
}