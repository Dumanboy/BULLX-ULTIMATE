import { cn } from "@/lib/utils";
import { fmtPct, fmtPrice, fmtUsd } from "@/lib/format";

export default function OpportunityTable({ rows, onPlan }) {
  if (!rows?.length) {
    return (
      <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">
        برای این جست‌وجو بازار دومی پیدا نشد. آدرس قرارداد توکن را وارد کن یا نمادی پرمعامله مثل PEPE را امتحان کن.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[800px] border-collapse text-right">
        <thead>
          <tr className="border-b border-border/70 text-[10.5px] uppercase tracking-wider text-muted-foreground">
            <th className="px-4 py-2.5 font-medium">توکن</th>
            <th className="px-4 py-2.5 font-medium">مسیر</th>
            <th className="px-4 py-2.5 font-medium">خرید (USD)</th>
            <th className="px-4 py-2.5 font-medium">فروش (USD)</th>
            <th className="px-4 py-2.5 font-medium">اسپرد ناخالص</th>
            <th className="px-4 py-2.5 font-medium">خالص برآوردی</th>
            <th className="px-4 py-2.5 font-medium">نقدینگی</th>
            <th className="px-4 py-2.5 font-medium">وضعیت</th>
            <th className="px-4 py-2.5 font-medium">اجرا</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-border/40 text-[12.5px] transition-colors hover:bg-secondary/40">
              <td className="px-4 py-3">
                <span className="font-semibold text-foreground">{row.symbol}</span>
                <span className="num ms-1.5 text-[10.5px] text-muted-foreground">/{row.quote}</span>
                <span className="mt-0.5 block text-[10.5px] text-muted-foreground">{row.chain}</span>
              </td>
              <td className="px-4 py-3 text-[11.5px] text-muted-foreground">
                {row.buyDex} → {row.sellDex}
              </td>
              <td className="num px-4 py-3 text-muted-foreground">${fmtPrice(row.buyPrice)}</td>
              <td className="num px-4 py-3 text-muted-foreground">${fmtPrice(row.sellPrice)}</td>
              <td className="num px-4 py-3 text-accent">{fmtPct(row.gross)}</td>
              <td className={cn("num px-4 py-3 font-semibold", row.net > 0 ? "text-primary" : "text-destructive")}>
                {fmtPct(row.net)}
              </td>
              <td className="num px-4 py-3 text-muted-foreground">{fmtUsd(row.liquidity)}</td>
              <td className="px-4 py-3">
                <span
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-[10.5px]",
                    row.verdict === "review"
                      ? "border-primary/30 bg-primary/10 text-primary"
                      : "border-border bg-secondary text-muted-foreground",
                  )}
                >
                  {row.verdict === "review" ? "قابل بررسی" : "رد شده"}
                </span>
              </td>
              <td className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => onPlan?.(row)}
                  className="rounded-lg border border-border px-2 py-1 text-[10.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  برنامهٔ اجرا
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}