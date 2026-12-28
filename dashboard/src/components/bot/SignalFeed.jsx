import { cn } from "@/lib/utils";
import { fmtPct, fmtTime, fmtUsd } from "@/lib/format";

const STATUS = {
  armed: { label: "در صف ارزیابی", className: "border-primary/30 bg-primary/10 text-primary" },
  delivered: { label: "تحویل‌شده", className: "border-chart-3/40 bg-chart-3/10 text-chart-3" },
  expired: { label: "منقضی", className: "border-border bg-secondary text-muted-foreground" },
};

export default function SignalFeed({ signals }) {
  if (!signals?.length) {
    return (
      <p className="px-4 py-10 text-center text-[12px] leading-7 text-muted-foreground">
        هنوز فرصتی پیدا نشده است. شکارچی پس از آغاز، بازارها را خودکار بررسی می‌کند.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border/60">
      {signals.map((signal) => {
        const status = STATUS[signal.status] ?? STATUS.expired;
        const estimate = (Number(signal.amount_usd) || 0) * (Number(signal.net_pct) || 0) / 100;
        return (
          <li key={signal.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="num text-[13px] font-semibold text-foreground">{signal.symbol}</span>
                <span className="text-[10px] text-muted-foreground">{signal.chain}</span>
                <span className={cn("border px-1.5 py-0.5 text-[9px]", status.className)}>{status.label}</span>
              </div>
              <p className="num mt-1 text-[10px] text-muted-foreground">
                {signal.buy_dex} → {signal.sell_dex} · {fmtTime(signal.expires_at)}
              </p>
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="num text-[12px] font-semibold text-primary">{fmtPct(signal.net_pct)}</span>
              <span className="text-[9px] text-muted-foreground">سود خالص برآوردی</span>
              <span className="num text-[11px] text-foreground">{fmtUsd(estimate)}</span>
            </div>
            <div className="text-start sm:text-end">
              <span className="num text-[11px] text-foreground">{fmtUsd(signal.amount_usd)}</span>
              <span className="ms-1 text-[9px] text-muted-foreground">حجم تخمینی</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}