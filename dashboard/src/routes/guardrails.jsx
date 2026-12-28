import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, CircleDashed } from "lucide-react";
import ConsoleShell from "@/components/console/ConsoleShell";

export const Route = createFileRoute("/guardrails")({
  head: () => ({
    meta: [
      { title: "قواعد امنیتی — BULLX Ultimate" },
      { name: "description", content: "کنترل‌های امنیتی کنسول BULLX: allowlist، سقف کارمزد، مهلت تراکنش، pause و وضعیت استقرار." },
    ],
  }),
  component: GuardrailsPage,
});

const STATUS = [
  { label: "حالت اجرا", value: "Paper Mode", note: "کلید توقف سرور روشن است؛ تراکنش واقعی مسدود است.", done: false },
  { label: "استقرار قرارداد", value: "انجام نشده", note: "هیچ آدرس پرووایدر یا آداپتور فعال نیست.", done: false },
  { label: "Secretهای سرور", value: "تنظیم نشده", note: "فهرست Secretهای این اپ خالی است؛ کلیدها فقط باید در Dashboard → Secrets ثبت شوند.", done: false },
  { label: "حالت پیش‌فرض", value: "Paper Mode", note: "فقط ارزیابی و ثبت تصمیم انجام می‌شود؛ امضا و ارسال تراکنش ندارد.", done: true },
];

const CONTROLS = [
  ["allowlist پرووایدر و دارایی", "فقط آدرس‌های ثبت‌شده در مسیر محاسبه وارد می‌شوند."],
  ["هم‌ارزی دارایی مسیر", "مسیر باید با همان دارایی وام شروع و تمام شود."],
  ["حداقل خروجی هر مرحله", "هر leg سقف اسلیپیج مستقل دارد."],
  ["سقف کارمزد و مهلت", "کارمزد بالاتر از حد و تراکنش دیرتر از مهلت رد می‌شود."],
  ["سقف هر معامله و حجم روزانه", "محدودیت روی هر دارایی جداگانه تعریف می‌شود."],
  ["cooldown و pause", "توقف اضطراری و فاصلهٔ زمانی بین معاملات."],
  ["گیرندهٔ ثابت سود", "آدرس دریافت سود در زمان استقرار immutable است."],
  ["بدون فراخوانی دلخواه", "هدف فراخوانی فقط آداپتورهای از پیش تأییدشده است."],
];

const CHECKLIST = [
  "آدرس Pool/Vault/Singleton را از registry رسمی بگیر و chain ID و bytecode را تأیید کن.",
  "Reserve فعال، flashLoanEnabled، نقدینگی، decimals و کارمزد را در همان بلاک اجرا بخوان.",
  "آدرس Adapter/Router/Quoter را با منابع رسمی بررسی و allowlist کن.",
  "روی fork همان شبکه مسیر موفق، مسیر زیان‌ده، callback جعلی و توقف اضطراری را تست کن.",
  "ممیزی مستقل انسانی و تست canary با سقف بسیار کوچک انجام بده.",
  "کلید اجرای سرور را در secret manager نگه دار؛ نه در ریپو، نه در اپ، نه در چت.",
];

function GuardrailsPage() {
  return (
    <ConsoleShell>
      <div className="space-y-6">
        <header>
          <h1 className="font-heading text-[30px] font-medium leading-tight text-foreground">قواعد امنیتی</h1>
          <p className="mt-1.5 max-w-2xl text-[12.5px] leading-6 text-muted-foreground">
            این کنسول بر پایهٔ همان کنترل‌هایی کار می‌کند که موتور BULLX برای اجرای اتمیک تعریف کرده است. تا
            تکمیل استقرار، تست fork و ممیزی مستقل، هیچ تراکنشی از این‌جا خارج نمی‌شود.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STATUS.map((item) => (
            <div key={item.label} className="panel p-4">
              <p className="text-[11px] text-muted-foreground">{item.label}</p>
              <p className={`mt-2 text-[15px] font-bold ${item.done ? "text-primary" : "text-accent"}`}>{item.value}</p>
              <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground/80">{item.note}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="panel p-5">
            <h2 className="font-heading text-[15px] font-medium text-foreground">کنترل‌های تعریف‌شده برای فاز انتشار</h2>
            <ul className="mt-4 space-y-3">
              {CONTROLS.map(([title, body]) => (
                <li key={title} className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <div>
                    <p className="text-[12.5px] font-medium text-foreground">{title}</p>
                    <p className="text-[11.5px] leading-5 text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel p-5">
            <h2 className="font-heading text-[15px] font-medium text-foreground">چک‌لیست پیش از هر اجرای واقعی</h2>
            <ol className="mt-4 space-y-3">
              {CHECKLIST.map((item, index) => (
                <li key={item} className="flex gap-2.5">
                  <CircleDashed className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <p className="text-[11.5px] leading-6 text-muted-foreground">
                    <span className="num me-1.5 text-primary">{String(index + 1).padStart(2, "0")}</span>
                    {item}
                  </p>
                </li>
              ))}
            </ol>
            <p className="mt-4 rounded-xl border border-accent/25 bg-accent/8 p-3 text-[11.5px] leading-6 text-accent">
              موفقیت کامپایل یا unit test جای ممیزی امنیتی را نمی‌گیرد.
            </p>
          </section>
        </div>
      </div>
    </ConsoleShell>
  );
}