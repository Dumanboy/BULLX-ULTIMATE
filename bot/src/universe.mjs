export function parsePairSet(value = "") {
  return new Set(String(value).split(",").map((item) => item.trim().toUpperCase()).filter(Boolean));
}

function tokenAmounts(token) {
  const amounts = Array.isArray(token?.amounts) ? token.amounts : [];
  return amounts.filter((amount) => amount !== undefined && amount !== null && String(amount).trim() !== "");
}

/**
 * Build a deterministic, chain-scoped scan universe from the complete token and
 * sizing registry returned by BULLX /api/scan-options. This does not claim to
 * discover every token deployed on every public chain.
 */
export function buildScanTasks(chains, { whitelist = new Set(), blacklist = new Set() } = {}) {
  if (!Array.isArray(chains)) throw new TypeError("chains must be an array");
  const output = [];
  const seen = new Set();
  for (const chain of chains) {
    if (!chain || chain.id === undefined || chain.id === null || !Array.isArray(chain.tokens)) continue;
    const tokenSymbols = new Set();
    const tokens = chain.tokens.filter((token) => {
      if (!token || typeof token.symbol !== "string" || !token.symbol.trim()) return false;
      const symbol = token.symbol.trim().toUpperCase();
      // The current quote API addresses assets by symbol, not contract address.
      // Keep one deterministic row per symbol instead of generating ambiguous duplicate paths.
      if (tokenSymbols.has(symbol)) return false;
      tokenSymbols.add(symbol);
      return true;
    });
    for (let i = 0; i < tokens.length; i += 1) {
      for (let j = i + 1; j < tokens.length; j += 1) {
        const a = tokens[i];
        const b = tokens[j];
        const directions = [
          ...tokenAmounts(a).map((amount) => ({ tokenIn: a.symbol, tokenOut: b.symbol, amount })),
          ...tokenAmounts(b).map((amount) => ({ tokenIn: b.symbol, tokenOut: a.symbol, amount })),
        ];
        for (const direction of directions) {
          const pair = (direction.tokenIn + "/" + direction.tokenOut).toUpperCase();
          const scopedPair = (String(chain.id) + ":" + pair).toUpperCase();
          if (whitelist.size && !whitelist.has(pair) && !whitelist.has(scopedPair)) continue;
          if (blacklist.has(pair) || blacklist.has(scopedPair)) continue;
          const key = [String(chain.id).toLowerCase(), pair, String(direction.amount)].join("|");
          if (seen.has(key)) continue;
          seen.add(key);
          output.push({ chain: chain.id, ...direction, pair });
        }
      }
    }
  }
  return output;
}
