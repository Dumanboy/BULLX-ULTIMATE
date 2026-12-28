import { cn } from "@/lib/utils";
import { fmtPct, fmtPrice, fmtUsd } from "@/lib/format";

export default function PairTable({ pairs }) {
  if (!pairs?.length) {
    return <p className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">جفتی با نقدینگی کافی پیدا نشد.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] border-collapse text-right">
        <thead>
          <tr className="border-b border-border/70 text-[10.5px] uppercase tracking-wider text-muted-foreground">
            <th className="px-4 py-2.5 font-medium">جفت</th>
            <th className="px-4 py-2.5 font-medium">بازار</th>
            <th className="px-4 py-2.5 font-medium">قیمت</th>
            <th className="px-4 py-2.5 font-medium">۲۴ ساعت</th>
            <th className="px-4 py-2.5 font-medium">نقدینگی</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map((pair) => (
            <tr key={pair.id} className="border-b border-border/40 text-[12.5px] transition-colors hover:bg-secondary/40">
              <td className="px-4 py-2.5">
                {pair.url ? (
                  <a
                    href={pair.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
                  >
                    {pair.symbol}/{pair.quote}
                  </a>
                ) : (
                  <span className="font-semibold text-foreground">
                    {pair.symbol}/{pair.quote}
                  </span>
                )}
                <span className="mt-0.5 block text-[10.5px] text-muted-foreground">{pair.chain}</span>
              </td>
              <td className="px-4 py-2.5 text-[11.5px] text-muted-foreground">{pair.dex}</td>
              <td className="num px-4 py-2.5 text-foreground">${fmtPrice(pair.priceUsd)}</td>
              <td className={cn("num px-4 py-2.5", pair.change24h >= 0 ? "text-primary" : "text-destructive")}>
                {fmtPct(pair.change24h)}
              </td>
              <td className="num px-4 py-2.5 text-muted-foreground">{fmtUsd(pair.liquidity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}