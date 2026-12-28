const KEY = "bullx.policy.v1";

// سیاست پیش‌فرض فعال‌سازی هوشمند
export const DEFAULT_POLICY = {
  armed: false,
  minNet: 0.5,
  amountUsd: 500,
  slippagePct: 0.5,
};

const MIN_DEPTH_RATIO = 3; // نقدینگی هر بازار باید دست‌کم سه‌برابر حجم سفارش باشد

export function readPolicy() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return { ...DEFAULT_POLICY, ...(parsed && typeof parsed === "object" ? parsed : {}) };
  } catch {
    return { ...DEFAULT_POLICY };
  }
}

export function savePolicy(policy) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(policy));
  } catch {
    // ذخیرهٔ محلی در دسترس نیست؛ سیاست فقط در همین نشست می‌ماند.
  }
  return policy;
}

export function buildPlan(opportunity, policy) {
  const amountUsd = Math.max(0, Number(policy.amountUsd) || 0);
  const minNet = Number(policy.minNet) || 0;
  const slippageBps = Math.max(0, Math.round((Number(policy.slippagePct) || 0) * 100));

  const grossUsd = (amountUsd * opportunity.gross) / 100;
  const netUsd = (amountUsd * opportunity.net) / 100;
  const minOutBuy = opportunity.buyPrice * (1 + slippageBps / 10000);
  const minOutSell = opportunity.sellPrice * (1 - slippageBps / 10000);

  const checks = [
    {
      key: "amount",
      label: "حجم سفارش",
      pass: amountUsd > 0,
      detail: amountUsd > 0 ? "حجم معتبر است" : "حجم اجرا را بزرگ‌تر از صفر بگذار",
    },
    {
      key: "net",
      label: "آستانهٔ سود خالص",
      pass: opportunity.net >= minNet,
      detail: `خالص ${opportunity.net.toFixed(2)}% در برابر آستانهٔ ${minNet.toFixed(2)}%`,
    },
    {
      key: "depth",
      label: "عمق بازار",
      pass: opportunity.liquidity >= amountUsd * MIN_DEPTH_RATIO,
      detail: `نقدینگی ${Math.round(opportunity.liquidity).toLocaleString("en-US")} دلار برای سفارش ${amountUsd.toLocaleString("en-US")} دلاری`,
    },
    {
      key: "venues",
      label: "دو بازار مستقل",
      pass: opportunity.venues >= 2,
      detail: `${opportunity.venues} بازار در محاسبه`,
    },
  ];

  const blocked = checks.find((check) => !check.pass);

  return {
    ...opportunity,
    amountUsd,
    slippageBps,
    grossUsd,
    netUsd,
    minOutBuy,
    minOutSell,
    minNet,
    checks,
    eligible: !blocked,
    blockedReason: blocked ? blocked.label : null,
  };
}

// بستهٔ قصد اجرا برای تحویل به موتور آنچین (امضا و ارسال بیرون از این کنسول انجام می‌شود)
export function buildIntent(plan, policy) {
  return {
    schema: "bullx.execution-intent/v1",
    mode: "quote_only",
    createdAt: new Date().toISOString(),
    expiresInSeconds: 30,
    chain: plan.chain,
    token: plan.symbol,
    route: { buy: plan.buyDex, sell: plan.sellDex },
    prices: { buy: plan.buyPrice, sell: plan.sellPrice },
    size: { amountUsd: plan.amountUsd, slippageBps: plan.slippageBps },
    limits: {
      minOutBuy: plan.minOutBuy,
      minOutSell: plan.minOutSell,
      expectedNetPct: Number(plan.net.toFixed(4)),
      minNetPct: Number(policy.minNet),
    },
    note: "این فقط پیش‌نمایش برآورد از دادهٔ کشف بازار است؛ quote اجرایی، امضای تراکنش یا مجوز ارسال نیست.",
  };
}