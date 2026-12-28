const RULES = [
  "فقط دارایی‌ها، استخرها و آداپتورهای فهرست‌شده (allowlist) در محاسبه وارد می‌شوند.",
  "هر مسیر باید با همان دارایی شروع و تمام شود؛ طول مسیر محدود است.",
  "سقف کارمزد، مهلت تراکنش، حداقل خروجی هر مرحله و سقف حجم روزانه کنترل می‌شود.",
  "اسپرد مثبت تضمین سود نیست؛ گس، تأخیر و تراکنش برگشتی هزینه دارند.",
  "ارقام ظرفیت فلش‌لون خواندنی است، نه تعهد ارائه‌دهنده به وام.",
];

export default function SafetyList() {
  return (
    <section className="border-t border-border py-9">
      <div className="mb-7 flex items-baseline gap-3">
        <span className="num text-[10.5px] text-primary">02</span>
        <h2 className="text-[11px] tracking-[0.14em] text-accent">قواعدی که کنسول رعایت می‌کند</h2>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>

      <ul className="grid gap-x-10 sm:grid-cols-2">
        {RULES.map((rule, index) => (
          <li key={rule} className="flex items-start gap-3 border-t border-border py-3.5">
            <span className="num mt-0.5 text-[10.5px] text-primary">{String(index + 1).padStart(2, "0")}</span>
            <span aria-hidden className="mt-1.5 size-2 shrink-0 border border-primary bg-primary/25" />
            <p className="text-[12.5px] leading-[1.95] text-foreground/75">{rule}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}