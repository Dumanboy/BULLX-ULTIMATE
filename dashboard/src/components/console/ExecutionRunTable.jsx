import { fmtTime, fmtUsd } from "@/lib/format";

const DECISIONS = {
  rejected: "ردشده",
  paper_simulated: "شبیه‌سازی‌شده",
  queued: "در صف",
  submitted: "ارسال‌شده",
  pending: "در انتظار تأیید",
  confirmed: "تأییدشده",
  reverted: "برگشت‌خورده",
  failed: "ناموفق",
  unknown: "نامشخص",
};

export default function ExecutionRunTable({ runs = [] }) {
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-border/70 px-4 py-3">
        <h2 className="font-heading text-[15px] font-medium text-foreground">گزارش اجرای سروری</h2>
        <p className="mt-1 text-[11px] text-muted-foreground">سود تحقق‌یافته فقط پس از receipt و تطبیق موجودی قابل ثبت است.</p>
      </div>
      {runs.length === 0 ? (
        <p className="px-4 py-8 text-center text-[12px] text-muted-foreground">هنوز رکوردی ثبت نشده است.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-right text-[11.5px]">
            <thead className="border-b border-border/60 text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">زمان</th>
                <th className="px-4 py-2.5 font-medium">شبکه</th>
                <th className="px-4 py-2.5 font-medium">وضعیت</th>
                <th className="px-4 py-2.5 font-medium">حجم</th>
                <th className="px-4 py-2.5 font-medium">سود برآوردی</th>
                <th className="px-4 py-2.5 font-medium">تراکنش</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id} className="border-b border-border/40">
                  <td className="px-4 py-3 text-muted-foreground">{fmtTime(run.created_date)}</td>
                  <td className="px-4 py-3 capitalize text-foreground">{run.chain || "—"}</td>
                  <td className="px-4 py-3 text-foreground">{DECISIONS[run.decision] ?? run.decision}</td>
                  <td className="num px-4 py-3">{fmtUsd(run.amount_usd)}</td>
                  <td className="num px-4 py-3">{fmtUsd(run.expected_profit_usd)}</td>
                  <td className="num px-4 py-3 text-muted-foreground">{run.tx_hash ? `${run.tx_hash.slice(0, 10)}…` : "بدون تراکنش"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}