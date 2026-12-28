export function fmtUsd(value) {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export function fmtPrice(value) {
  const n = Number(value) || 0;
  if (n === 0) return "0";
  if (n >= 1) return n.toFixed(3);
  if (n >= 0.001) return n.toFixed(6).replace(/0+$/, "");
  return n.toPrecision(4).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

export function fmtPct(value, digits = 2) {
  const n = Number(value) || 0;
  return `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

export function fmtTime(iso) {
  try {
    return new Date(iso).toLocaleString("fa-IR", {
      timeZone: "Asia/Tehran",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}