import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import ConsoleShell from "@/components/console/ConsoleShell";
import { clearJournal, readJournal, removeScan } from "@/lib/journal";
import { fmtPct, fmtTime } from "@/lib/format";

export const Route = createFileRoute("/journal")({
  head: () => ({
    meta: [
      { title: "ژورنال اسکن‌ها — BULLX Ultimate" },
      { name: "description", content: "تاریخچهٔ اسکن‌های ذخیره‌شده در این مرورگر با بهترین سود خالص برآوردی." },
    ],
  }),
  component: JournalPage,
});

function JournalPage() {
  const [entries, setEntries] = useState([]);

  useEffect(() => {
    setEntries(readJournal());
  }, []);

  return (
    <ConsoleShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-[30px] font-medium leading-tight text-foreground">ژورنال اسکن‌ها</h1>
            <p className="mt-1.5 text-[12.5px] text-muted-foreground">
              اسکن‌های ذخیره‌شده در این مرورگر نگه داشته می‌شوند؛ اطلاعات به سرور فرستاده نمی‌شود.
            </p>
          </div>
          {entries.length ? (
            <button
              type="button"
              onClick={() => setEntries(clearJournal())}
              className="rounded-lg border border-border px-3 py-1.5 text-[11.5px] text-muted-foreground transition-colors hover:border-destructive/40 hover:text-destructive"
            >
              پاک کردن همه
            </button>
          ) : null}
        </header>

        {entries.length === 0 ? (
          <div className="panel px-6 py-14 text-center">
            <p className="font-heading text-[15px] font-medium text-foreground">ژورنال خالی است</p>
            <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-6 text-muted-foreground">
              در صفحهٔ اسکنر، پس از هر جست‌وجو دکمهٔ «ذخیره در ژورنال» را بزن تا نتیجه برای مقایسهٔ بعدی بماند.
            </p>
            <Link
              to="/scanner"
              className="mt-5 inline-flex rounded-xl bg-primary px-5 py-2.5 text-[13px] font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5"
            >
              رفتن به اسکنر
            </Link>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {entries.map((entry) => (
              <li key={entry.id} className="panel flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-foreground">{entry.query}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {entry.chain === "all" ? "همهٔ زنجیره‌ها" : entry.chain} · {fmtTime(entry.at)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                    <span>
                      جفت‌ها: <span className="num text-foreground">{entry.totalPairs}</span>
                    </span>
                    <span>
                      قابل بررسی: <span className="num text-foreground">{entry.reviewed}</span>
                    </span>
                    <span>
                      بهترین خالص:{" "}
                      <span className={`num ${entry.bestNet > 0 ? "text-primary" : "text-destructive"}`}>
                        {fmtPct(entry.bestNet)}
                      </span>
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="حذف از ژورنال"
                  onClick={() => setEntries(removeScan(entry.id))}
                  className="rounded-lg border border-border p-1.5 text-muted-foreground transition-colors hover:border-destructive/40 hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </ConsoleShell>
  );
}