import { AlertTriangle, Clock3, ShieldCheck } from "lucide-react";

export default function EngineCard() {
  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center gap-2 border-b border-border/70 px-4 py-3">
        <ShieldCheck className="size-3.5 text-primary" />
        <h2 className="font-heading text-[15px] font-medium text-foreground">وضعیت موتور سروری</h2>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        <div className="flex gap-2.5 rounded-lg border border-border/70 p-3">
          <Clock3 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div>
            <p className="text-[11.5px] font-medium text-foreground">پایش بازار</p>
            <p className="mt-1 text-[10.5px] leading-5 text-muted-foreground">
              از دکمهٔ «بررسی همین حالا» برای اجرای دستی یک دور دیده‌بان استفاده کن. زمان‌بندی ابری هنوز پیکربندی نشده است.
            </p>
          </div>
        </div>
        <div className="flex gap-2.5 rounded-lg border border-primary/25 p-3">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          <div>
            <p className="text-[11.5px] font-medium text-foreground">Claim عمومی</p>
            <p className="mt-1 text-[10.5px] leading-5 text-muted-foreground">
              API عمومی Claim برای رزرو انحصاری ۶۰ ثانیه‌ای سیگنال فعال است. خروجی فقط دادهٔ کشف بازار است؛ امضا یا اجرای معامله انجام نمی‌شود.
            </p>
          </div>
        </div>
        <div className="flex gap-2.5 rounded-lg border border-destructive/25 p-3 sm:col-span-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div>
            <p className="text-[11.5px] font-medium text-foreground">ارسال تراکنش</p>
            <p className="mt-1 text-[10.5px] leading-5 text-muted-foreground">
              LIVE همچنان مسدود است. Claim عمومی مجوز معامله نیست و مسیر امضای تراکنش یا Broadcast را فعال نمی‌کند.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}