import { scanMarketData } from "./market";
import { buildIntent } from "./execution";
import { runPaperExecution } from "./execution-service.server";

const COOLDOWN_MS = 4 * 60 * 1000; // هر واچ حداکثر هر چهار دقیقه یک‌بار
const INTENT_TTL_MS = 3 * 60 * 1000; // عمر دستور آماده
const MIN_DEPTH_RATIO = 3; // نقدینگی باید دست‌کم سه‌برابر حجم سفارش باشد
const MAX_WATCHES = 20;
const REPEAT_WINDOW_MS = 10 * 60 * 1000;

// یک دور دیده‌بان: هر واچ فعال را می‌خواند و فرصت‌های واجد شرایط را به‌صورت سیگنال آماده ذخیره می‌کند.
export async function runHuntTick(base44, { force = false } = {}) {
  const now = Date.now();
  const iso = new Date(now).toISOString();

  await base44.entities.HuntSignal.updateMany(
    { status: "armed", expires_at: { $lt: iso } },
    { $set: { status: "expired" } },
  );

  const watches = (await base44.entities.HuntWatch.filter({ active: true })).slice(0, MAX_WATCHES);
  const results = [];

  for (const watch of watches) {
    const lastRun = watch.last_run_at ? Date.parse(watch.last_run_at) : 0;
    if (!force && now - lastRun < COOLDOWN_MS) {
      results.push({ query: watch.query, created: 0, skipped: true });
      continue;
    }

    const amountUsd = Math.max(0, Number(watch.amount_usd) || 0);
    const minNet = Number(watch.min_net) || 0;
    const slippageBps = Math.max(0, Math.round((Number(watch.slippage_pct) || 0) * 100));

    let data;
    try {
      data = await scanMarketData({ query: watch.query, chain: watch.chain || "all" });
    } catch {
      await base44.entities.HuntWatch.update(watch.id, { last_run_at: iso, last_note: "خواندن بازار ناموفق بود" });
      results.push({ query: watch.query, created: 0, failed: true });
      continue;
    }

    const open = await base44.entities.HuntSignal.filter({ query: watch.query, status: "armed" });
    const recent = new Set(
      open
        .filter((signal) => now - Date.parse(signal.created_date) < REPEAT_WINDOW_MS)
        .map((signal) => `${signal.symbol}:${signal.buy_dex}:${signal.sell_dex}`),
    );

    const hits = data.opportunities.filter(
      (opp) =>
        opp.net >= minNet &&
        opp.venues >= 2 &&
        opp.liquidity >= amountUsd * MIN_DEPTH_RATIO &&
        !recent.has(`${opp.symbol}:${opp.buyDex}:${opp.sellDex}`),
    );

    let created = 0;
    let paperEvaluated = 0;
    let paperRejected = 0;
    let paperFailed = 0;
    for (const opp of hits) {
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

    await base44.entities.HuntWatch.update(watch.id, {
      last_run_at: iso,
      last_note: created
        ? `${created} فرصت تازه`
        : `بدون فرصت · بهترین خالص ${data.bestNet.toFixed(2)}%`,
    });
    results.push({ query: watch.query, created, paperEvaluated, paperRejected, paperFailed });
  }

  return {
    checked: results.length,
    created: results.reduce((sum, item) => sum + (item.created || 0), 0),
    results,
  };
}