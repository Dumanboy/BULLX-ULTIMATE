import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Play, Radar } from "lucide-react";
import { toast } from "sonner";
import ConsoleShell from "@/components/console/ConsoleShell";
import WatchForm from "@/components/bot/WatchForm";
import WatchList from "@/components/bot/WatchList";
import SignalFeed from "@/components/bot/SignalFeed";
import EngineCard from "@/components/bot/EngineCard";
import { base44 } from "@/api/base44Client";
import { runHuntNow } from "@/lib/bot-fns";
import { fmtPct } from "@/lib/format";

export const Route = createFileRoute("/bot")({
  head: () => ({
    meta: [
      { title: "ربات دیده‌بان و Paper Mode — BULLX" },
      { name: "description", content: "دیده‌بان بازار BULLX و ثبت نتایج ارزیابی Paper Mode." },
    ],
  }),
  component: BotPage,
});

const OWNER_ERROR = "برای تغییر واچ‌لیست باید با حساب صاحب کنسول وارد شوی.";

function BotPage() {
  const run = useServerFn(runHuntNow);
  const [watches, setWatches] = useState([]);
  const [signals, setSignals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [lastRun, setLastRun] = useState(null);

  async function reload() {
    const [watchRows, signalRows] = await Promise.all([
      base44.entities.HuntWatch.list("-created_date", 20),
      base44.entities.HuntSignal.list("-created_date", 20),
    ]);
    setWatches(watchRows);
    setSignals(signalRows);
  }

  useEffect(() => {
    reload()
      .catch(() => setError("خواندن واچ‌لیست ناموفق بود."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const unsubscribe = base44.entities.HuntSignal.subscribe((event) => {
      if (event.type === "create" && event.data) {
        const signal = event.data;
        setSignals((prev) => [signal, ...prev].slice(0, 20));
        toast.success(`فرصت تازه: ${signal.symbol} · ${fmtPct(signal.net_pct)}`);
      }
    });
    return unsubscribe;
  }, []);

  async function addWatch(values) {
    setBusy(true);
    setError(null);
    try {
      const record = await base44.entities.HuntWatch.create({ ...values, active: true });
      setWatches((prev) => [record, ...prev]);
    } catch {
      setError(OWNER_ERROR);
    } finally {
      setBusy(false);
    }
  }

  async function toggleWatch(watch) {
    setBusy(true);
    setError(null);
    try {
      await base44.entities.HuntWatch.update(watch.id, { active: !watch.active });
      setWatches((prev) => prev.map((item) => (item.id === watch.id ? { ...item, active: !item.active } : item)));
    } catch {
      setError(OWNER_ERROR);
    } finally {
      setBusy(false);
    }
  }

  async function removeWatch(watch) {
    setBusy(true);
    setError(null);
    try {
      await base44.entities.HuntWatch.delete(watch.id);
      setWatches((prev) => prev.filter((item) => item.id !== watch.id));
    } catch {
      setError(OWNER_ERROR);
    } finally {
      setBusy(false);
    }
  }

  async function handleRun() {
    setRunning(true);
    setError(null);
    try {
      const result = await run({});
      setLastRun(result);
      await reload();
    } catch (err) {
      setError(err?.status === 403 ? OWNER_ERROR : "اجرای دیده‌بان ناموفق بود. دوباره تلاش کن.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <ConsoleShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-[30px] font-medium leading-tight text-foreground">ربات دیده‌بان</h1>
            <p className="mt-1.5 max-w-2xl text-[12.5px] leading-6 text-muted-foreground">
              واچ‌لیست را بده و آستانه را تعیین کن؛ دیده‌بان در سرور بازار را می‌سنجد و هر فرصت واجد شرایط را
              به‌صورت سیگنال ثبت و در Paper Mode با کنترل‌های سمت سرور ارزیابی می‌کند. هیچ تراکنش واقعی ارسال نمی‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-[12.5px] font-semibold text-primary-foreground disabled:opacity-60"
          >
            {running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
            {running ? "در حال بررسی" : "بررسی همین حالا"}
          </button>
        </header>

        {error ? (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-[12.5px] text-destructive">
            {error}
          </div>
        ) : null}

        {lastRun ? (
          <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-[12px] text-muted-foreground">
            <span className="num text-foreground">{lastRun.checked}</span> واچ بررسی شد ·{" "}
            <span className="num text-primary">{lastRun.created}</span> سیگنال ثبت شد ·{" "}
            <span className="num">{lastRun.results?.reduce((sum, item) => sum + (item.paperEvaluated || 0), 0) || 0}</span> ارزیابی Paper Mode.
          </div>
        ) : null}

        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <Radar className="size-3.5 text-primary" />
              <h2 className="font-heading text-[15px] font-medium text-foreground">واچ‌لیست</h2>
            </div>
            <span className="text-[10.5px] text-muted-foreground">{watches.length} مورد</span>
          </div>
          <WatchForm onSubmit={addWatch} busy={busy} />
          {loading ? (
            <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">در حال خواندن…</p>
          ) : (
            <WatchList watches={watches} onToggle={toggleWatch} onRemove={removeWatch} busy={busy} />
          )}
        </section>

        <EngineCard />

        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
            <h2 className="font-heading text-[15px] font-medium text-foreground">سیگنال‌های دیده‌بان</h2>
            <span className="num border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] text-primary">
              زنده
            </span>
          </div>
          <SignalFeed signals={signals} />
        </section>
      </div>
    </ConsoleShell>
  );
}