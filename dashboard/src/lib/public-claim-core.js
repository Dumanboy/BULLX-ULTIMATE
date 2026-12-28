export const PUBLIC_CLAIM_TTL_MS = 60_000;

export function normalizePublicClaimRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  if (typeof body.signalId !== "string") return null;
  const signalId = body.signalId.trim();
  if (!signalId || signalId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(signalId)) return null;
  return { signalId };
}

export function isPublicSignalClaimable(signal, now = Date.now()) {
  if (!signal || signal.status !== "armed") return false;

  const signalExpiry = Date.parse(signal.expires_at ?? "");
  if (!Number.isFinite(signalExpiry) || signalExpiry <= now) return false;

  const claimExpiry = Date.parse(signal.claim_expires_at ?? "");
  if (Number.isFinite(claimExpiry) && claimExpiry > now) return false;

  return true;
}

export function toPublicSignal(signal) {
  return {
    id: signal.id,
    symbol: String(signal.symbol ?? "").slice(0, 40),
    chain: String(signal.chain ?? "").slice(0, 40),
    buyDex: String(signal.buy_dex ?? "").slice(0, 60),
    sellDex: String(signal.sell_dex ?? "").slice(0, 60),
    buyPrice: Number(signal.buy_price) || 0,
    sellPrice: Number(signal.sell_price) || 0,
    grossPct: Number(signal.gross_pct) || 0,
    netPct: Number(signal.net_pct) || 0,
    liquidityUsd: Number(signal.liquidity_usd) || 0,
    amountUsd: Number(signal.amount_usd) || 0,
    slippageBps: Number(signal.slippage_bps) || 0,
    expiresAt: signal.expires_at,
  };
}

export function toPublicIntent(signal) {
  let intent;
  try {
    intent = JSON.parse(signal.intent_json ?? "");
  } catch {
    return null;
  }

  if (intent?.schema !== "bullx.execution-intent/v1" || intent?.mode !== "quote_only") {
    return null;
  }

  return {
    schema: "bullx.execution-intent/v1",
    mode: "quote_only",
    createdAt: typeof intent.createdAt === "string" ? intent.createdAt : null,
    expiresInSeconds: Math.min(30, Math.max(0, Number(intent.expiresInSeconds) || 0)),
    chain: String(signal.chain ?? ""),
    token: String(signal.symbol ?? ""),
    route: {
      buy: String(signal.buy_dex ?? ""),
      sell: String(signal.sell_dex ?? ""),
    },
    prices: {
      buy: Number(signal.buy_price) || 0,
      sell: Number(signal.sell_price) || 0,
    },
    size: {
      amountUsd: Number(signal.amount_usd) || 0,
      slippageBps: Number(signal.slippage_bps) || 0,
    },
    limits: {
      expectedNetPct: Number(signal.net_pct) || 0,
      minNetPct: Number(signal.min_net) || 0,
    },
    note: "Public claim returns discovery-only data. It is not an executable quote, signed transaction, or permission to broadcast.",
  };
}