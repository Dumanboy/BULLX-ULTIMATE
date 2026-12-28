const DEX_SEARCH = "https://api.dexscreener.com/latest/dex/search";
const SWAP_FEES_PCT = 0.6; // دو سواپ، هر یک ۰.۳٪
const COST_ESTIMATE_PCT = 0.15; // گس + اسلیپیج (برآورد)
const MIN_LIQUIDITY_USD = 10000;
const TOKEN_LOOKUP = "https://api.dexscreener.com/latest/dex/tokens";

// خواندن بازار و ساخت فرصت‌های برآوردی؛ هم اسکنر دستی و هم دیده‌بان زمان‌بندی‌شده از همین استفاده می‌کنند.
export async function scanMarketData({ query, chain: chainInput }) {
  const res = await fetch(`${DEX_SEARCH}?q=${encodeURIComponent(query)}`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`منبع دادهٔ بازار پاسخ نداد (${res.status}).`);

  const payload = await res.json();
  const searchPairs = Array.isArray(payload?.pairs) ? payload.pairs : [];
  const chain = chainInput && chainInput !== "all" ? chainInput : null;

  const topTokens = [
    ...new Set(
      [...searchPairs]
        .sort((a, b) => (Number(b?.liquidity?.usd) || 0) - (Number(a?.liquidity?.usd) || 0))
        .map((p) => p?.baseToken?.address)
        .filter(Boolean),
    ),
  ].slice(0, 4);

  let raw = searchPairs;
  if (topTokens.length) {
    const tokenRes = await fetch(`${TOKEN_LOOKUP}/${topTokens.join(",")}`, {
      headers: { accept: "application/json" },
    });
    if (tokenRes.ok) {
      const tokenJson = await tokenRes.json();
      if (Array.isArray(tokenJson?.pairs)) raw = searchPairs.concat(tokenJson.pairs);
    }
  }

  const unique = new Map();
  for (const pair of raw) {
    if (pair?.pairAddress) unique.set(`${pair.chainId}:${pair.pairAddress}`, pair);
  }

  const pairs = [...unique.values()]
    .filter((p) => p?.baseToken?.address && Number(p?.priceNative) > 0)
    .filter((p) => !chain || p.chainId === chain)
    .map((p) => ({
      id: `${p.chainId}:${p.pairAddress}`,
      chain: p.chainId,
      dex: p.dexId,
      symbol: p.baseToken.symbol,
      quote: p.quoteToken?.symbol ?? "",
      address: p.baseToken.address,
      priceUsd: Number(p.priceUsd) || 0,
      priceNative: Number(p.priceNative) || 0,
      liquidity: Number(p.liquidity?.usd) || 0,
      volume24h: Number(p.volume?.h24) || 0,
      change24h: Number(p.priceChange?.h24) || 0,
      url: typeof p.url === "string" ? p.url : null,
    }))
    .filter((p) => p.liquidity >= MIN_LIQUIDITY_USD)
    .sort((a, b) => b.liquidity - a.liquidity);

  const groups = new Map();
  for (const pair of pairs) {
    if (pair.priceUsd <= 0) continue;
    const key = `${pair.chain}:${pair.address}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(pair);
  }

  const opportunities = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.priceUsd - b.priceUsd);
    const low = sorted[0];
    const high = sorted[sorted.length - 1];
    const gross = ((high.priceUsd - low.priceUsd) / low.priceUsd) * 100;
    const net = gross - SWAP_FEES_PCT - COST_ESTIMATE_PCT;
    opportunities.push({
      id: key,
      symbol: low.symbol,
      quote: "USD",
      chain: low.chain,
      buyDex: low.dex,
      sellDex: high.dex,
      buyPrice: low.priceUsd,
      sellPrice: high.priceUsd,
      gross,
      net,
      liquidity: Math.min(low.liquidity, high.liquidity),
      venues: list.length,
      verdict: net >= 0.25 ? "review" : "rejected",
    });
  }
  opportunities.sort((a, b) => b.gross - a.gross);

  return {
    query,
    chain: chainInput ?? "all",
    pairs: pairs.slice(0, 40),
    opportunities: opportunities.slice(0, 12),
    totalPairs: pairs.length,
    chains: [...new Set(pairs.map((p) => p.chain))],
    bestNet: opportunities[0]?.net ?? 0,
    reviewed: opportunities.filter((o) => o.verdict === "review").length,
  };
}