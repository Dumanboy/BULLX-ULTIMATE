const BLOCKER_LABELS = {
  DEDICATED_SIGNER_AND_RPC_SECRETS_NOT_CONFIGURED: "کلید اختصاصی و RPC امن در Secret Manager تنظیم نشده‌اند.",
  VERIFIED_EXECUTOR_CONTRACTS_NOT_CONFIGURED: "قرارداد Executor و Routerهای مجاز مستقر و تأیید نشده‌اند.",
  ONCHAIN_EXECUTABLE_QUOTE_AND_CAPACITY_ADAPTERS_NOT_CONFIGURED: "Quote اجرایی و ظرفیت لحظه‌ای وام/استخر هنوز متصل نیست.",
  EXACT_TRANSACTION_SIMULATION_AND_NONCE_LOCK_NOT_RELEASED: "شبیه‌سازی دقیق تراکنش و قفل nonce آمادهٔ انتشار نیست.",
};

export default function ExecutionReadiness({ status, loading = false }) {
  if (loading) return <section className="panel p-4 text-sm text-muted-foreground">در حال بررسی وضعیت سرور…</section>;
  if (!status) return <section className="panel p-4 text-sm text-muted-foreground">وضعیت سرور در دسترس نیست.</section>;

  return (
    <section className="panel space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-[15px] font-medium text-foreground">آمادگی اجرای سروری</h2>
          <p className="mt-1 text-[11.5px] text-muted-foreground">وضعیت از تنظیمات سمت سرور خوانده می‌شود.</p>
        </div>
        <div className="rounded-lg border border-border px-3 py-1.5 text-[11px] text-muted-foreground">
          Paper Mode · اجرای زنده مسدود
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-5">
        {status.chains.map((chain) => (
          <div key={chain.chain} className="rounded-lg border border-border/70 bg-background/40 p-2.5">
            <p className="text-[11.5px] font-semibold capitalize text-foreground">{chain.chain}</p>
            <p className="mt-1 text-[10.5px] text-muted-foreground">تنظیم‌نشده</p>
          </div>
        ))}
      </div>
      <div className="space-y-2 border-t border-border/60 pt-3">
        <p className="text-[11.5px] font-medium text-foreground">موارد مسدودکننده</p>
        <ul className="space-y-1.5">
          {status.liveBlockers.map((blocker) => (
            <li key={blocker} className="text-[11px] leading-5 text-muted-foreground">
              • {BLOCKER_LABELS[blocker] ?? blocker}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}