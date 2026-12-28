import { scanMarketData } from "./market";
import { buildIntent } from "./execution";
import { runPaperExecution } from "./execution-service.server";

const COOLDOWN_MS = 4 * 60 * 1000;
const INTENT_TTL_MS = 3 * 60 * 1000;
const MIN_DEPTH_RATIO = 3;
const MAX_WATCHES = 20;
const REPEAT_WINDOW_MS = 10 * 60 * 1000;
const AUTO_DISCOVERY_QUERIES = Object.freeze(["WETH", "USDC", "USDT", "WBTC", "WBNB"]);
const AUTO_MIN_TRADE_USD = 10_000;
const AUTO_MIN_NET_PCT = 0.5;
const AUTO_SLIPPAGE_BPS = 50;

function buildAutoWatches() {
  return AUTO_DISCOVERY_QUERIES.map((query) => ({
    id: `auto:${query}`,
    query,
    chain: "all",
    min_net: AUTO_MIN_NET_PCT,
    amount_usd: 0,
    slippage_pct: AUTO_SLIPPAGE_BPS / 100,
    active: true,
  }));
}

function suggestedAutoNotional(liquidityUsd) {
  const capacityEstimate = Math.floor(Math.max(0, Number(liquidityUsd) || 0) / MIN_DEPTH_RATIO);
  return capacityEstimate >= AUTO_MIN_TRADE_USD ? capacityEstimate : 0;
}

export async function runAutoHuntTick(base44) {
  return runHuntTick(base44, { force: true, mode: "auto" });
}

export async function runHuntTick(base44, { force = false, mode = "watchlist" } = {}) {
  const now = Date.now();
  const iso = new Date(now).toISOString();

  await base44.entities.HuntSignal.updateMany(
    { status: "armed", expires_at: { $lt: iso } },
    { $set: { status: "expired" } },
  );

  const watches = mode === "auto"
    ? buildAutoWatches()
    : (await base44.entities.HuntWatch.filter({ active: true })).slice(0, MAX_WATCHES);
  const results = [];

  for (const watch of watches) {
    const isAuto = watch.id.startsWith("auto:");
    const lastRun = watch.last_run_at ? Date.parse(watch.last_run_at) : 0;
    if (!force && !isAuto && now - lastRun < COOLDOWN_MS) {
      results.push({ query: watch.query, created: 0, skipped: true, bestNet: 0 });
      continue;
    }

    const configuredAmount = Math.max(0, Number(watch.amount_usd) || 0);
    const minNet = Number(watch.min_net) || 0;
    const slippageBps = isAuto
      ? AUTO_SLIPPAGE_BPS
      : Math.max(0, Math.round((Number(watch.slippage_pct) || 0) * 100));

    let data;
    try {
      data = await scanMarketData({ query: watch.query, chain: watch.chain || "all" });
    } catch {
      if (!isAuto) {
        await base44.entities.HuntWatch.update(watch.id, {
          last_run_at: iso,
          last_note: "خواندن بازار ناموفق بود",
        });
      }
      results.push({ query: watch.query, created: 0, failed: true, bestNet: 0 });
      continue;
    }

    const recentSignals = await base44.entities.HuntSignal.filter(
      { query: watch.query },
      { sort: "-created_date", limit: 100 },
    );
    const recent = new Set(
      recentSignals
        .filter((signal) => now - Date.parse(signal.created_date) < REPEAT_WINDOW_MS)
        .map((signal) => `${signal.symbol}:${signal.buy_dex}:${signal.sell_dex}`),
    );

    const candidates = data.opportunities
      .map((opp) => ({
        opp,
        amountUsd: isAuto ? suggestedAutoNotional(opp.liquidity) : configuredAmount,
      }))
      .filter(({ opp, amountUsd }) =>
        amountUsd > 0 &&
        opp.net >= minNet &&
        opp.venues >= 2 &&
        opp.liquidity >= amountUsd * MIN_DEPTH_RATIO &&
        !recent.has(`${opp.symbol}:${opp.buyDex}:${opp.sellDex}`),
      );

    let created = 0;
    let paperEvaluated = 0;
    let paperRejected = 0;
    let paperFailed = 0;

    for (const { opp, amountUsd } of candidates) {
      const plan = {
        ...opp,
        amountUsd,
        slippageBps,
        minOutBuy: opp.buyPrice * (1 + slippageBps / 10000),
        minOutSell: opp.sellPrice * (1 - slippageBps / 10000),
      };
      const signal = await base44.entities.HuntSignal.create({
        watch_id: watch.id,
        query: watch.query,
        symbol: opp.symbol,
        chain: opp.chain,
        buy_dex: opp.buyDex,
        sell_dex: opp.sellDex,
        buy_price: opp.buyPrice,
        sell_price: opp.sellPrice,
        gross_pct: Number(opp.gross.toFixed(4)),
        net_pct: Number(opp.net.toFixed(4)),
        liquidity_usd: Math.round(opp.liquidity),
        amount_usd: amountUsd,
        slippage_bps: slippageBps,
        min_net: minNet,
        status: "armed",
        expires_at: new Date(now + INTENT_TTL_MS).toISOString(),
        intent_json: JSON.stringify(buildIntent(plan, { minNet })),
      });
      created += 1;

      try {
        const evaluation = await runPaperExecution({ base44, signalId: signal.id });
        paperEvaluated += 1;
        if (evaluation.run?.decision === "rejected") paperRejected += 1;
      } catch {
        paperFailed += 1;
      }
    }

    if (!isAuto) {
      await base44.entities.HuntWatch.update(watch.id, {
        last_run_at: iso,
        last_note: created
          ? `${created} فرصت تازه`
          : `بدون فرصت · بهترین خالص ${Number(data.bestNet || 0).toFixed(2)}%`,
      });
    }

    results.push({
      query: watch.query,
      created,
      paperEvaluated,
      paperRejected,
      paperFailed,
      bestNet: Number(data.bestNet) || 0,
    });
  }

  return {
    mode,
    checked: results.length,
    created: results.reduce((sum, item) => sum + (item.created || 0), 0),
    paperEvaluated: results.reduce((sum, item) => sum + (item.paperEvaluated || 0), 0),
    paperRejected: results.reduce((sum, item) => sum + (item.paperRejected || 0), 0),
    bestNet: results.reduce((best, item) => Math.max(best, Number(item.bestNet) || 0), 0),
    results,
    nextRecommendedScanSeconds: mode === "auto" ? 45 : null,
    notionalBasis: mode === "auto" ? "one-third of reported pair liquidity; indicative only" : "watchlist configuration",
  };
}