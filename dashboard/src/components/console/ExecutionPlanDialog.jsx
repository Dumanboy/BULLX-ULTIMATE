import { useState } from "react";
import { Check, Copy, Download, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { fmtPct, fmtPrice, fmtUsd } from "@/lib/format";
import { buildIntent } from "@/lib/execution";

export default function ExecutionPlanDialog({ plan, policy, open, onOpenChange }) {
  const [copied, setCopied] = useState(false);
  if (!plan) return null;

  const intent = buildIntent(plan, policy);
  const json = JSON.stringify(intent, null, 2);

  async function copy() {
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function download() {
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bullx-intent-${plan.symbol}-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading text-[15px]">
            برآورد مسیر · {plan.symbol} <span className="num text-muted-foreground">/{plan.quote}</span>
          </DialogTitle>
          <DialogDescription className="text-[11.5px] leading-6">
            مسیر {plan.buyDex} → {plan.sellDex} روی {plan.chain}. این فقط برآورد از دادهٔ کشف بازار است؛ نه quote اجرایی، نه دستور امضا و نه تراکنش قابل ارسال.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 text-[11.5px]">
          <Cell label="حجم سفارش" value={fmtUsd(plan.amountUsd)} />
          <Cell label="سود ناخالص" value={`${fmtUsd(plan.grossUsd)} · ${fmtPct(plan.gross)}`} />
          <Cell label="سود خالص برآوردی" value={`${fmtUsd(plan.netUsd)} · ${fmtPct(plan.net)}`} tone="primary" />
          <Cell label="اسلیپیج مجاز" value={`${(plan.slippageBps / 100).toFixed(2)}%`} />
          <Cell label="حداقل خروجی خرید" value={`$${fmtPrice(plan.minOutBuy)}`} />
          <Cell label="حداقل خروجی فروش" value={`$${fmtPrice(plan.minOutSell)}`} />
        </div>

        <ul className="space-y-2">
          {plan.checks.map((check) => (
            <li key={check.key} className="flex items-start gap-2 text-[11.5px]">
              <span
                className={cn(
                  "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full",
                  check.pass ? "bg-primary/15 text-primary" : "bg-destructive/15 text-destructive",
                )}
              >
                {check.pass ? <Check className="size-3" /> : <X className="size-3" />}
              </span>
              <span className="text-foreground">
                {check.label}
                <span className="ms-1.5 text-muted-foreground">{check.detail}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="rounded-xl border border-border bg-background/60">
          <div className="border-b border-border/60 px-3 py-2 text-[10.5px] uppercase tracking-wider text-muted-foreground">
            پیش‌نمایش برآورد (JSON)
          </div>
          <pre dir="ltr" className="num max-h-44 overflow-auto px-3 py-2 text-[10.5px] leading-5 text-muted-foreground">
            {json}
          </pre>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-[11.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
            {copied ? "کپی شد" : "کپی برآورد"}
          </button>
          <button
            type="button"
            onClick={download}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-[11.5px] font-semibold text-primary-foreground"
          >
            <Download className="size-3.5" />
            دانلود برآورد
          </button>
        </div>

        {plan.eligible ? null : (
          <p className="text-[11px] text-destructive">
            این فرصت با سیاست فعلی مجاز نیست: {plan.blockedReason}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Cell({ label, value, tone }) {
  return (
    <div className="rounded-lg border border-border/70 bg-background/40 px-2.5 py-2">
      <span className="block text-[10.5px] text-muted-foreground">{label}</span>
      <span className={cn("num mt-0.5 block font-semibold", tone === "primary" ? "text-primary" : "text-foreground")}>
        {value}
      </span>
    </div>
  );
}