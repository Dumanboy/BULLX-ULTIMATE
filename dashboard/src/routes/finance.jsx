import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, RefreshCw, Save, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import ConsoleShell from "@/components/console/ConsoleShell";
import ExecutionReadiness from "@/components/console/ExecutionReadiness";
import ExecutionRunTable from "@/components/console/ExecutionRunTable";
import { getExecutionStatus, listExecutionRuns, updateExecutionControl } from "@/lib/execution-fns";
import { fmtPct } from "@/lib/format";

export const Route = createFileRoute("/finance")({
  head: () => ({
    meta: [
      { title: "وام آنی و کنترل اجرا — Flash Loan" },
      { name: "description", content: "سیاست ریسک سروری، آمادگی واقعی شبکه‌ها، گزارش شبیه‌سازی و محاسبه سود." },
    ],
  }),
  component: FinancePage,
});

const CHAINS = ["ethereum", "base", "arbitrum", "bnb", "polygon"];
const PROVIDERS = [
  { name: "Aave V3", callback: "flashLoanSimple / executeOperation", source: "ظرفیت زنده در این نسخه هنوز خوانده نمی‌شود" },
  { name: "EIP-3156", callback: "maxFlashLoan / flashFee / onFlashLoan", source: "Lender و Adapter تأییدشده ثبت نشده" },
  { name: "Morpho Blue", callback: "flashLoan / onMorphoFlashLoan", source: "ظرفیت لحظه‌ای تأیید نشده" },
  { name: "Balancer V2", callback: "flashLoan / receiveFlashLoan", source: "ظرفیت لحظه‌ای تأیید نشده" },
];

const EMPTY_DRAFT = {
  killSwitch: true,
  allowedChains: [],
  perChainCapsUsd: {},
  maxTradeNotionalUsd: "0",
  maxDailyLossUsd: "0",
  maxDailyTradeCount: "0",
  maxGasUsd: "0",
  maxSlippageBps: "0",
  minNetProfitUsd: "0",
};

function makeDraft(control = {}) {
  const caps = control.perChainCapsUsd && typeof control.perChainCapsUsd === "object"
    ? control.perChainCapsUsd
    : {};
  return {
    ...EMPTY_DRAFT,
    killSwitch: control.killSwitch !== false,
    allowedChains: Array.isArray(control.allowedChains) ? control.allowedChains : [],
    perChainCapsUsd: Object.fromEntries(CHAINS.map((chain) => [chain, String(caps[chain] ?? "")])),
    maxTradeNotionalUsd: String(control.maxTradeNotionalUsd ?? 0),
    maxDailyLossUsd: String(control.maxDailyLossUsd ?? 0),
    maxDailyTradeCount: String(control.maxDailyTradeCount ?? 0),
    maxGasUsd: String(control.maxGasUsd ?? 0),
    maxSlippageBps: String(control.maxSlippageBps ?? 0),
    minNetProfitUsd: String(control.minNetProfitUsd ?? 0),
  };
}

function FinancePage() {
  const readStatus = useServerFn(getExecutionStatus);
  const readRuns = useServerFn(listExecutionRuns);
  const saveControl = useServerFn(updateExecutionControl);

  const [status, setStatus] = useState(null);
  const [runs, setRuns] = useState([]);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusError, setStatusError] = useState("");

  const [loan, setLoan] = useState("10000");
  const [spread, setSpread] = useState("1.2");
  const [fee, setFee] = useState("0.05");
  const [slippage, setSlippage] = useState("0.3");
  const [gas, setGas] = useState("12");

  const loanNum = Math.max(Number(loan) || 0, 0);
  const grossProfit = (loanNum * (Number(spread) || 0)) / 100;
  const feeCost = (loanNum * (Number(fee) || 0)) / 100;
  const slipCost = (loanNum * (Number(slippage) || 0)) / 100;
  const gasCost = Number(gas) || 0;
  const net = grossProfit - feeCost - slipCost - gasCost;
  const netPct = loanNum > 0 ? (net / loanNum) * 100 : 0;
  const breakEven = loanNum > 0 ? ((feeCost + slipCost + gasCost) / loanNum) * 100 : 0;

  const fields = [
    { label: "مبلغ وام (دلار)", value: loan, set: setLoan, step: "100" },
    { label: "اسپرد ناخالص (٪)", value: spread, set: setSpread, step: "0.1" },
    { label: "کارمزد پرووایدر (٪)", value: fee, set: setFee, step: "0.01" },
    { label: "اسلیپیج (٪)", value: slippage, set: setSlippage, step: "0.1" },
    { label: "گس و هزینهٔ L1 (دلار)", value: gas, set: setGas, step: "1" },
  ];

  const refresh = useCallback(async () => {
    const [nextStatus, nextRuns] = await Promise.all([
      readStatus({}),
      readRuns({ data: { limit: 50 } }),
    ]);
    setStatus(nextStatus);
    setRuns(nextRuns);
    setDraft(makeDraft(nextStatus.control));
    setStatusError("");
  }, [readRuns, readStatus]);

  useEffect(() => {
    let active = true;
    Promise.all([readStatus({}), readRuns({ data: { limit: 50 } })])
      .then(([nextStatus, nextRuns]) => {
        if (!active) return;
        setStatus(nextStatus);
        setRuns(nextRuns);
        setDraft(makeDraft(nextStatus.control));
      })
      .catch((error) => {
        if (!active) return;
        setStatusError(error?.status === 401 || error?.status === 403
          ? "برای مشاهده و تغییر کنترل‌های سروری باید با حساب ادمین وارد شوی."
          : "خواندن وضعیت سرور ناموفق بود.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [readRuns, readStatus]);

  function updateDraft(patch) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function toggleChain(chain) {
    const selected = draft.allowedChains.includes(chain);
    updateDraft({
      allowedChains: selected
        ? draft.allowedChains.filter((item) => item !== chain)
        : [...draft.allowedChains, chain],
    });
  }

  async function handleSave() {
    setSaving(true);
    try {
      const payload = {
        mode: "paper",
        killSwitch: draft.killSwitch,
        liveArmed: false,
        allowedChains: draft.allowedChains,
        perChainCapsUsd: Object.fromEntries(
          Object.entries(draft.perChainCapsUsd).map(([chain, value]) => [chain, Number(value) || 0]),
        ),
        maxTradeNotionalUsd: Number(draft.maxTradeNotionalUsd) || 0,
        maxDailyLossUsd: Number(draft.maxDailyLossUsd) || 0,
        maxDailyTradeCount: Number(draft.maxDailyTradeCount) || 0,
        maxGasUsd: Number(draft.maxGasUsd) || 0,
        maxSlippageBps: Number(draft.maxSlippageBps) || 0,
        minNetProfitUsd: Number(draft.minNetProfitUsd) || 0,
      };
      await saveControl({ data: payload });
      await refresh();
      toast.success("سیاست Paper Mode در سرور ذخیره شد.");
    } catch (error) {
      toast.error(error?.message || "ذخیرهٔ سیاست ناموفق بود.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRefresh() {
    setLoading(true);
    try {
      await refresh();
    } catch {
      setStatusError("به‌روزرسانی وضعیت سرور ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ConsoleShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-[30px] font-medium leading-tight text-foreground">مالی و کنترل اجرا</h1>
            <p className="mt-1.5 max-w-2xl text-[12.5px] leading-6 text-muted-foreground">
              سیاست ریسک در سرور ذخیره می‌شود. در این نسخه فقط ارزیابی و شبیه‌سازی انجام می‌شود و هیچ کلیدی تراکنش را امضا نمی‌کند.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-[11.5px] text-muted-foreground disabled:opacity-50"
          >
            <RefreshCw className="size-3.5" /> تازه‌سازی
          </button>
        </header>

        {statusError ? (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-[12px] text-destructive">
            {statusError}
          </div>
        ) : null}

        <ExecutionReadiness status={status} loading={loading} />

        <section className="panel space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-[15px] font-medium text-foreground">سیاست ریسک سروری · Paper Mode</h2>
              <p className="mt-1 text-[11px] text-muted-foreground">این محدودیت‌ها در سمت سرور بررسی می‌شوند؛ فعال‌سازی زنده از این صفحه ممکن نیست.</p>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 px-3 py-2">
              <ShieldAlert className="size-4 text-destructive" />
              <span className="text-[11px] text-foreground">کلید توقف اضطراری</span>
              <Switch
                checked={draft.killSwitch}
                onCheckedChange={(checked) => updateDraft({ killSwitch: checked })}
                aria-label="کلید توقف اضطراری"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["maxTradeNotionalUsd", "سقف حجم هر معامله (USD) · ۰=بدون سقف", "50"],
              ["maxDailyLossUsd", "سقف زیان روزانه (USD) · ۰=بدون سقف", "10"],
              ["maxDailyTradeCount", "تعداد معاملات روزانه · ۰=بدون سقف", "1"],
              ["maxGasUsd", "حداکثر گس (USD)", "1"],
              ["maxSlippageBps", "حداکثر اسلیپیج (bps)", "5"],
              ["minNetProfitUsd", "حداقل سود خالص (USD)", "1"],
            ].map(([key, label, step]) => (
              <label key={key} className="block">
                <span className="mb-1.5 block text-[11px] text-muted-foreground">{label}</span>
                <input
                  type="number"
                  min="0"
                  step={step}
                  value={draft[key]}
                  onChange={(event) => updateDraft({ [key]: event.target.value })}
                  className="num h-10 w-full rounded-lg border border-border bg-background/60 px-3 text-[12.5px] text-foreground outline-none focus:border-primary/50"
                />
              </label>
            ))}
          </div>

          <div className="space-y-3 border-t border-border/60 pt-3">
            <p className="text-[11.5px] font-medium text-foreground">شبکه‌های مجاز برای Paper Mode</p>
            <div className="flex flex-wrap gap-2">
              {CHAINS.map((chain) => (
                <button
                  key={chain}
                  type="button"
                  onClick={() => toggleChain(chain)}
                  className={"rounded-lg border px-3 py-1.5 text-[11px] capitalize transition-colors " + (draft.allowedChains.includes(chain) ? "border-primary/50 bg-primary/10 text-primary" : "border-border text-muted-foreground")}
                >
                  {chain}
                </button>
              ))}
            </div>
            {draft.allowedChains.length ? (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {draft.allowedChains.map((chain) => (
                  <label key={chain} className="block">
                    <span className="mb-1 block text-[10.5px] capitalize text-muted-foreground">سقف {chain} (USD) · ۰=بدون سقف</span>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={draft.perChainCapsUsd[chain] ?? "0"}
                      onChange={(event) => updateDraft({ perChainCapsUsd: { ...draft.perChainCapsUsd, [chain]: event.target.value } })}
                      className="num h-9 w-full rounded-lg border border-border bg-background/60 px-3 text-[12px] text-foreground outline-none focus:border-primary/50"
                    />
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">هیچ شبکه‌ای انتخاب نشده؛ اجرای Paper در همهٔ شبکه‌ها مسدود می‌ماند.</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
            <p className="max-w-xl text-[10.5px] leading-5 text-muted-foreground">در سقف مبلغ، زیان روزانه، تعداد معاملات و سقف هر شبکه، مقدار صفر یعنی بدون سقف. ظرفیت واقعی وام/استخر، quote آنچین تازه، سود خالص مثبت، کنترل گس و اسلیپیج همچنان الزامی‌اند. این فرم فقط سیاست Paper Mode را ذخیره می‌کند.</p>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading || Boolean(statusError)}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-[11.5px] font-semibold text-primary-foreground disabled:opacity-50"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              ذخیرهٔ سیاست
            </button>
          </div>
        </section>

        <section className="panel overflow-hidden">
          <div className="border-b border-border/70 px-4 py-3">
            <h2 className="font-heading text-[15px] font-medium text-foreground">ماتریس پرووایدرهای فلش‌لون</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">هیچ ظرفیت یا کارمزدی بدون خواندن زنده از قرارداد مقداردهی نمی‌شود.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-right">
              <thead>
                <tr className="border-b border-border/70 text-[10.5px] text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">پرووایدر</th>
                  <th className="px-4 py-2.5 font-medium">callback</th>
                  <th className="px-4 py-2.5 font-medium">منبع ظرفیت</th>
                  <th className="px-4 py-2.5 font-medium">ظرفیت فعلی</th>
                </tr>
              </thead>
              <tbody>
                {PROVIDERS.map((provider) => (
                  <tr key={provider.name} className="border-b border-border/40 text-[11.5px]">
                    <td className="px-4 py-3 font-semibold text-foreground">{provider.name}</td>
                    <td className="num px-4 py-3 text-muted-foreground">{provider.callback}</td>
                    <td className="px-4 py-3 text-muted-foreground">{provider.source}</td>
                    <td className="px-4 py-3 text-muted-foreground">نامشخص · خواندن زنده متصل نیست</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="panel p-4">
            <h2 className="font-heading text-[15px] font-medium text-foreground">محاسبهٔ سناریوی سود خالص</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">ورودی‌ها دستی هستند؛ نتیجه quote زنده یا ظرفیت وام نیست.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {fields.map((field) => (
                <label key={field.label} className="block">
                  <span className="mb-1.5 block text-[11px] text-muted-foreground">{field.label}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step={field.step}
                    min="0"
                    value={field.value}
                    onChange={(event) => field.set(event.target.value)}
                    className="num h-10 w-full rounded-lg border border-border bg-background/60 px-3 text-[13px] text-foreground outline-none focus:border-primary/50"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="panel flex flex-col justify-between p-4">
            <div>
              <h2 className="font-heading text-[15px] font-medium text-foreground">نتیجهٔ محاسبه</h2>
              <dl className="mt-4 space-y-2.5 text-[12px]">
                <div className="flex items-center justify-between"><dt className="text-muted-foreground">سود ناخالص</dt><dd className="num">$<span>{grossProfit.toFixed(2)}</span></dd></div>
                <div className="flex items-center justify-between"><dt className="text-muted-foreground">کارمزد</dt><dd className="num text-destructive">−$<span>{feeCost.toFixed(2)}</span></dd></div>
                <div className="flex items-center justify-between"><dt className="text-muted-foreground">اسلیپیج</dt><dd className="num text-destructive">−$<span>{slipCost.toFixed(2)}</span></dd></div>
                <div className="flex items-center justify-between"><dt className="text-muted-foreground">گس و L1</dt><dd className="num text-destructive">−$<span>{gasCost.toFixed(2)}</span></dd></div>
              </dl>
              <div className="my-4 h-px bg-border" />
              <div className="flex items-end justify-between">
                <span className="text-[12px] text-muted-foreground">سود خالص</span>
                <span className={"num text-2xl font-semibold " + (net > 0 ? "text-primary" : "text-destructive")}>$<span>{net.toFixed(2)}</span></span>
              </div>
              <p className="mt-1 text-end text-[11px] text-muted-foreground">{fmtPct(netPct)} از مبلغ وام</p>
            </div>
            <div className="mt-4 rounded-xl border border-border bg-background/50 p-3 text-[11px] leading-6 text-muted-foreground">
              نقطهٔ سربه‌سر این سناریو {fmtPct(breakEven)} اسپرد است.
            </div>
          </section>
        </div>

        <ExecutionRunTable runs={runs} />
      </div>
    </ConsoleShell>
  );
}