import { useState } from "react";
import { Check, Copy, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { fmtPct, fmtTime, fmtUsd } from "@/lib/format";

const STATUS = {
  armed: { label: "در صف ارزیابی", className: "border-primary/30 bg-primary/10 text-primary" },
  delivered: { label: "تحویل‌شده", className: "border-chart-3/40 bg-chart-3/10 text-chart-3" },
  expired: { label: "منقضی", className: "border-border bg-secondary text-muted-foreground" },
};

export default function SignalFeed({ signals }) {
  const [copiedId, setCopiedId] = useState(null);
  const [claimingId, setClaimingId] = useState(null);
  const [claimed, setClaimed] = useState({});

  if (!signals?.length) {
    return (
      <p className="px-4 py-10 text-center text-[12.5px] leading-6 text-muted-foreground">
        هنوز سیگنالی ثبت نشده. پس از اسکن و عبور از آستانهٔ اولیه، نتایج اینجا نمایش داده می‌شوند و برای Paper Mode ارزیابی می‌شوند.
      </p>
    );
  }

  async function copy(signal) {
    try {
      await navigator.clipboard.writeText(signal.intent_json ?? "");
      setCopiedId(signal.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  }

  async function claim(signal) {
    setClaimingId(signal.id);
    try {
      const response = await fetch("/api/public-routes/hunt/claim", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ signalId: signal.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = result.error === "SIGNAL_ALREADY_CLAIMED"
          ? "این سیگنال قبلاً توسط کاربر دیگری Claim شده است."
          : result.error === "SIGNAL_NOT_CLAIMABLE"
            ? "سیگنال دیگر فعال یا قابل Claim نیست."
            : "Claim ناموفق بود؛ دوباره تلاش کن.";
        toast.error(message);
        return;
      }
      setClaimed((prev) => ({ ...prev, [signal.id]: result.claimExpiresAt }));
      toast.success("Claim عمومی با موفقیت ثبت شد؛ رزرو ۶۰ ثانیه‌ای است.");
    } catch {
      toast.error("ارتباط با سرویس Claim برقرار نشد.");
    } finally {
      setClaimingId(null);
    }
  }

  return (
    <ul className="divide-y divide-border/50">
      {signals.map((signal) => {
        const status = STATUS[signal.status] ?? STATUS.expired;
        const isClaimed = Boolean(claimed[signal.id]);
        return (
          <li key={signal.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="num text-[13px] font-semibold text-foreground">{signal.symbol}</span>
            <span className="text-[10.5px] text-muted-foreground">{signal.chain}</span>
            <span className="num text-[11px] text-muted-foreground">
              {signal.buy_dex} → {signal.sell_dex}
            </span>
            <span className="num rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
              {fmtPct(signal.net_pct)}
            </span>
            <span className="num text-[10.5px] text-muted-foreground">
              {fmtUsd(signal.amount_usd)} · نقدینگی {fmtUsd(signal.liquidity_usd)}
            </span>
            <span className={cn("rounded-md border px-1.5 py-0.5 text-[10px]", status.className)}>{status.label}</span>
            <span className="text-[10px] text-muted-foreground/80">تا {fmtTime(signal.expires_at)}</span>
            <button
              type="button"
              onClick={() => claim(signal)}
              disabled={signal.status !== "armed" || Boolean(claimed[signal.id]) || claimingId === signal.id}
              className="inline-flex items-center gap-1 border border-primary/35 px-2 py-1 text-[10.5px] text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-45"
              title="رزرو عمومی ۶۰ ثانیه‌ای؛ بدون مجوز اجرای معامله"
            >
              {isClaimed ? <Check className="size-3" /> : <LockKeyhole className="size-3" />}
              {claimingId === signal.id ? "در حال Claim" : isClaimed ? "Claim شد" : "Claim عمومی"}
            </button>
            <button
              type="button"
              onClick={() => copy(signal)}
              className="ms-auto inline-flex items-center gap-1 border border-border px-2 py-1 text-[10.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              {copiedId === signal.id ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
              {copiedId === signal.id ? "کپی شد" : "کپی برآورد"}
            </button>
          </li>
        );
      })}
    </ul>
  );
}