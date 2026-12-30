import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Play, Square, Radar, Activity, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import ConsoleShell from "@/components/console/ConsoleShell";
import SignalFeed from "@/components/bot/SignalFeed";
import { base44 } from "@/api/base44Client";
import { runAutoHunt } from "@/lib/bot-fns";
import { fmtPct } from "@/lib/format";

export const Route = createFileRoute("/bot")({
  head: () => ({
    meta: [
      { title: "شکار خودکار بازار — Flash Loan" },
      { name: "description", content: "کشف خودکار فرصت‌ها، تخمین سود خالص و ارزیابی محافظه‌کارانه در Paper Mode." },
    ],
  }),
  component: BotPage,
});

function BotPage() {
  const hunt = useServerFn(runAutoHunt);
  const timerRef = useRef(null);
  const runningRef = useRef(false);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signals, setSignals] = useState([]);
  const [error, setError] = useState(null);
  const [lastRun, setLastRun] = useState(null);

  const reloadSignals = useCallback(async () => {
    const rows = await base44.entities.HuntSignal.list("-created_date", 20);
    setSignals(rows);
  }, []);

  useEffect(() => {
    reloadSignals().catch(() => setError("خواندن وضعیت شکارچی ناموفق بود."));
    const unsubscribe = base44.entities.HuntSignal.subscribe((event) => {
      if (event.type === "create" && event.data) {
        setSignals((previous) => [event.data, ...previous].slice(0, 20));
        toast.success(`فرصت تازه شناسایی شد: ${event.data.symbol} · ${fmtPct(event.data.net_pct)}`);
      }
      if (event.type === "update" && event.data) {
        setSignals((previous) => previous.map((item) => item.id === event.data.id ? event.data : item));
      }
    });
    return () => {
      runningRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      unsubscribe();
    };
  }, [reloadSignals]);

  const runCycle = useCallback(async () => {
    if (!runningRef.current) return;
    setBusy(true);
    setError(null);
    try {
      const result = await hunt({});
      setLastRun({ ...result, at: new Date().toISOString() });
      await reloadSignals();
    } catch (err) {
      setError(err?.status === 403
        ? "برای شروع شکار خودکار باید با حساب مالک/ادمین وارد شوی."
        : "چرخهٔ شکار ناموفق بود؛ اتصال بازار یا دسترسی سرور را بررسی کن.");
    } finally {
      setBusy(false);
      if (runningRef.current) timerRef.current = setTimeout(runCycle, 45_000);
    }
  }, [hunt, reloadSignals]);

  function toggleHunt() {
    if (runningRef.current) {
      runningRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      setRunning(false);
      toast.info("شکار خودکار متوقف شد.");
      return;
    }
    runningRef.current = true;
    setRunning(true);
    toast.success("شکار خودکار شروع شد.");
    runCycle();
  }

  return (
    <ConsoleShell>
      <div className="space-y-6">
        <header className="flex flex-col items-center gap-4 border-y border-border py-9 text-center">
          <div className="terminal-brand-mark size-12 text-[17px]" aria-hidden="true">
            <Radar className="size-6" />
          </div>
          <div>
            <p className="num text-[9px] tracking-[0.24em] text-primary">AUTONOMOUS MARKET HUNTER</p>
            <h1 className="mt-2 font-heading text-[28px] font-semibold text-foreground sm:text-[34px]">
              شکارچی خودکار Flash Loan
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-[12.5px] leading-7 text-muted-foreground">
              توکن‌ها، شبکه‌ها، اختلاف قیمت، درصد سود و حجم پیشنهادی را موتور به‌صورت خودکار بررسی می‌کند.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleHunt}
            disabled={busy && !running}
            className={`mt-2 inline-flex min-w-[220px] items-center justify-center gap-3 border px-8 py-4 text-[14px] font-bold transition-colors disabled:cursor-wait disabled:opacity-70 ${running ? "border-destructive/70 bg-destructive/10 text-destructive hover:bg-destructive/15" : "border-primary bg-primary text-primary-foreground hover:bg-foreground hover:text-background"}`}
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : running ? <Square className="size-4" /> : <Play className="size-5" />}
            {running ? "توقف شکار" : "شروع شکار"}
          </button>
          <span className={`terminal-status ${running ? "" : "border-border text-muted-foreground"}`}>
            <i className={`terminal-status-dot ${running ? "" : "bg-muted-foreground shadow-none"}`} />
            {running ? (busy ? "SCANNING MARKETS" : "HUNTING / TAB ACTIVE") : "HUNTER STANDBY"}
          </span>
        </header>

        {error ? (
          <div role="alert" className="border border-destructive/40 bg-destructive/10 px-4 py-3 text-[12px] text-destructive">
            {error}
          </div>
        ) : null}

        <div className="grid gap-px border border-border bg-border sm:grid-cols-3">
          <Metric icon={Activity} label="چرخه‌های اسکن‌شده" value={lastRun?.checked ?? "—"} />
          <Metric icon={Radar} label="فرصت‌های شناسایی‌شده" value={lastRun?.created ?? "—"} />
          <Metric icon={TrendingUp} label="بهترین سود خالص برآوردی" value={lastRun ? fmtPct(lastRun.bestNet) : "—"} />
        </div>

        <section className="panel space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-[14px] font-semibold text-foreground">عملکرد آخرین چرخه</h2>
            <span className="num text-[9px] text-muted-foreground">AUTO DISCOVERY · 45 SEC / TAB ACTIVE</span>
          </div>
          <div className="grid gap-3 text-[11px] sm:grid-cols-3">
            <div className="border-s border-border ps-3">
              <p className="text-muted-foreground">ارزیابی Paper Mode</p>
              <p className="num mt-1 text-[16px] text-foreground">{lastRun?.paperEvaluated ?? 0}</p>
            </div>
            <div className="border-s border-border ps-3">
              <p className="text-muted-foreground">ردشده توسط کنترل‌ها</p>
              <p className="num mt-1 text-[16px] text-accent">{lastRun?.paperRejected ?? 0}</p>
            </div>
            <div className="border-s border-border ps-3">
              <p className="text-muted-foreground">چرخه ناموفق</p>
              <p className="num mt-1 text-[16px] text-destructive">{lastRun?.results?.filter((item) => item.failed).length ?? 0}</p>
            </div>
          </div>
          <p className="text-[10.5px] leading-6 text-muted-foreground">
            حجم پیشنهادی برابر حداکثر یک‌سوم نقدینگی گزارش‌شدهٔ جفت و حداقل ۱۰٬۰۰۰ دلار است؛ این فقط تخمین کشف بازار است، نه ظرفیت قطعی وام‌دهنده یا قیمت اجرایی.
          </p>
        </section>

        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="font-heading text-[14px] font-semibold text-foreground">فرصت‌های اخیر</h2>
            <span className="num text-[9px] text-muted-foreground">{signals.length} RECORDS</span>
          </div>
          <SignalFeed signals={signals} />
        </section>

        <p className="text-[10.5px] leading-6 text-muted-foreground">
          وضعیت فعلی فقط Paper Mode است. تا اتصال quote و ظرفیت دقیق on-chain، شبیه‌سازی تراکنش و ثبت امن signer، هیچ معاملهٔ واقعی امضا یا ارسال نمی‌شود. حلقهٔ ۴۵ ثانیه‌ای فقط وقتی این صفحه باز بماند فعال است؛ اجرای پس‌زمینهٔ مستقل هنوز تنظیم نشده است.
        </p>
      </div>
    </ConsoleShell>
  );
}

function Metric({ icon: Icon, label, value }) {
  return (
    <div className="bg-card px-4 py-4">
      <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
        <Icon className="size-3.5 text-primary" />
        {label}
      </div>
      <p className="num mt-2 text-[20px] font-semibold text-foreground">{value}</p>
    </div>
  );
}