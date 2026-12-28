import { Power, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtTime } from "@/lib/format";

export default function WatchList({ watches, onToggle, onRemove, busy }) {
  if (!watches?.length) {
    return (
      <p className="px-4 py-10 text-center text-[12.5px] leading-6 text-muted-foreground">
        واچ‌لیست خالی است. یک نماد اضافه کن تا دیده‌بان هر دور همان را بسنجد.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border/50">
      {watches.map((watch) => (
        <li key={watch.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="num text-[13px] font-semibold text-foreground">{watch.query}</span>
          <span className="rounded-md border border-border bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
            {watch.chain === "all" ? "همهٔ زنجیره‌ها" : watch.chain}
          </span>
          <span className="num text-[11px] text-muted-foreground">
            آستانه {Number(watch.min_net ?? 0).toFixed(2)}% · {Number(watch.amount_usd ?? 0).toLocaleString("en-US")} دلار
          </span>
          <span
            className={cn(
              "rounded-md border px-1.5 py-0.5 text-[10px]",
              watch.active
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border bg-secondary text-muted-foreground",
            )}
          >
            {watch.active ? "فعال" : "خاموش"}
          </span>
          <span className="text-[10.5px] text-muted-foreground/80">
            {watch.last_run_at ? `${fmtTime(watch.last_run_at)} · ${watch.last_note ?? ""}` : "هنوز بررسی نشده"}
          </span>
          <span className="ms-auto flex items-center gap-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => onToggle(watch)}
              title={watch.active ? "خاموش کردن" : "روشن کردن"}
              className="rounded-lg border border-border p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
            >
              <Power className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onRemove(watch)}
              title="حذف"
              className="rounded-lg border border-border p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
            >
              <Trash2 className="size-3.5" />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}