import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BookmarkPlus, Loader2, Search } from "lucide-react";
import ConsoleShell from "@/components/console/ConsoleShell";
import ChainChips from "@/components/console/ChainChips";
import MetricCard from "@/components/console/MetricCard";
import OpportunityTable from "@/components/console/OpportunityTable";
import PairTable from "@/components/console/PairTable";
import ExecutionPanel from "@/components/console/ExecutionPanel";
import ExecutionPlanDialog from "@/components/console/ExecutionPlanDialog";
import { scanMarket } from "@/lib/server-fns";
import { saveScan } from "@/lib/journal";
import { DEFAULT_POLICY, buildPlan } from "@/lib/execution";
import { fmtPct } from "@/lib/format";

export const Route = createFileRoute("/scanner")({
  head: () => ({
    meta: [
      { title: "اسکنر بازار — BULLX Ultimate" },
      { name: "description", content: "اسکن جفت‌های معاملاتی در شش زنجیره و مقایسهٔ قیمت بازارها با نمایش اسپرد خالص برآوردی." },
    ],
  }),
  component: ScannerPage,
});

function ScannerPage() {
  const scan = useServerFn(scanMarket);
  const [query, setQuery] = useState("");
  const [chain, setChain] = useState("all");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [policy, setPolicy] = useState(DEFAULT_POLICY);
  const [selected, setSelected] = useState(null);
  const [planOpen, setPlanOpen] = useState(false);

  function updatePolicy(patch) {
    setPolicy((current) => ({ ...current, ...patch }));
  }

  function openPlan(opportunity) {
    setSelected(opportunity);
    setPlanOpen(true);
  }

  async function runScan(event) {
    event.preventDefault();
    const term = query.trim();
    if (term.length < 2) {
      setError("دست‌کم دو حرف از نماد یا آدرس توکن را وارد کن.");
      return;
    }
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      const data = await scan({ data: { query: term, chain } });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(err?.message || "خواندن دادهٔ بازار ناموفق بود. دوباره تلاش کن.");
    } finally {
      setLoading(false);
    }
  }

  function handleSave() {
    if (!result) return;
    saveScan({
      query: result.query,
      chain: result.chain,
      bestNet: result.bestNet,
      totalPairs: result.totalPairs,
      reviewed: result.reviewed,
      at: new Date().toISOString(),
    });
    setSaved(true);
  }

  return (
    <ConsoleShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-[30px] font-medium leading-tight text-foreground">اسکنر بازار</h1>
            <p className="mt-1.5 text-[12.5px] text-muted-foreground">
              نماد یا آدرس توکن را وارد کن؛ داده‌های بازار برای کشف اختلاف قیمت خوانده می‌شوند. این داده‌ها quote اجرایی نیستند.
            </p>
          </div>
          <span className="num border border-accent/40 bg-accent/10 px-3 py-1 text-[11px] text-accent">
            کشف بازار · برآورد اولیه، بدون امضا و ارسال
          </span>
        </header>

        <form onSubmit={runScan} className="panel space-y-4 p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="مثلاً PEPE یا آدرس قرارداد"
                className="h-11 w-full rounded-xl border border-border bg-background/60 px-4 pe-10 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary/50"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-[13px] font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
              {loading ? "در حال اسکن" : "اسکن"}
            </button>
          </div>
          <ChainChips value={chain} onChange={setChain} />
        </form>

        {error ? (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-[12.5px] text-destructive">
            {error}
          </div>
        ) : null}

        {result ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard label="جفت‌های خوانده‌شده" value={String(result.totalPairs)} sub={`${result.chains.length} زنجیره`} />
              <MetricCard label="فرصت‌های نیازمند بررسی" value={String(result.reviewed)} sub="برآورد اولیه از دادهٔ بازار" tone="positive" />
              <MetricCard label="بهترین اسپرد خالص تخمینی" value={fmtPct(result.bestNet)} sub="بدون quote اجرایی آنچین" tone={result.bestNet > 0 ? "positive" : "danger"} />
              <MetricCard label="نتیجه برای" value={result.query} sub={result.chain === "all" ? "همهٔ زنجیره‌ها" : result.chain} />
            </div>

            <ExecutionPanel policy={policy} onChange={updatePolicy} opportunities={result.opportunities} />

            <section className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                <h2 className="font-heading text-[15px] font-medium text-foreground">اختلاف قیمت بین بازارها</h2>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saved}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[11.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-60"
                >
                  <BookmarkPlus className="size-3.5" />
                  {saved ? "در ژورنال ذخیره شد" : "ذخیره در ژورنال"}
                </button>
              </div>
              <OpportunityTable rows={result.opportunities} onPlan={openPlan} />
              {saved ? (
                <div className="border-t border-border/60 px-4 py-2.5 text-[11.5px] text-muted-foreground">
                  این اسکن در{" "}
                  <Link to="/journal" className="text-primary underline-offset-4 hover:underline">
                    ژورنال
                  </Link>{" "}
                  ذخیره شد.
                </div>
              ) : null}
            </section>

            <section className="panel overflow-hidden">
              <div className="border-b border-border/70 px-4 py-3">
                <h2 className="font-heading text-[15px] font-medium text-foreground">جفت‌های بازار</h2>
              </div>
              <PairTable pairs={result.pairs} />
            </section>

            {selected ? (
              <ExecutionPlanDialog
                plan={buildPlan(selected, policy)}
                policy={policy}
                open={planOpen}
                onOpenChange={setPlanOpen}
              />
            ) : null}
          </div>
        ) : (
          <div className="panel px-6 py-14 text-center">
            <p className="font-heading text-[15px] font-medium text-foreground">هنوز اسکنی اجرا نشده</p>
            <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-6 text-muted-foreground">
              یک نماد رایج مثل PEPE، AERO یا USDC را وارد کن. نتایج از منبع عمومی بازار خوانده می‌شود و هیچ کلید
              یا کیف پولی لازم نیست.
            </p>
          </div>
        )}
      </div>
    </ConsoleShell>
  );
}