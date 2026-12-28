import { ShieldCheck, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildPlan } from "@/lib/execution";

const FIELDS = [
  { key: "minNet", label: "حداقل اسپرد خالص تخمینی (٪)", step: "0.1", min: "0" },
  { key: "amountUsd", label: "حجم فرضی برای محاسبه (USD)", step: "50", min: "0" },
  { key: "slippagePct", label: "اسلیپیج فرضی (٪)", step: "0.1", min: "0" },
];

export default function ExecutionPanel({ policy, onChange, opportunities = [] }) {
  const plans = opportunities.map((item) => buildPlan(item, policy));
  const eligible = plans.filter((plan) => plan.eligible).length;

  return (
    <section className="panel space-y-4 p-4">
      <div>
        <h2 className="flex items-center gap-2 font-heading text-[15px] font-medium text-foreground">
          <SlidersHorizontal className="size-4 text-primary" />
          پارامترهای برآورد بازار
        </h2>
        <p className="mt-1.5 text-[11.5px] leading-6 text-muted-foreground">
          این مقادیر فقط برای رتبه‌بندی نتایج اسکن هستند. کلید فعال‌سازی یا مجوز ارسال تراکنش محسوب نمی‌شوند؛ سیاست واقعی فقط در بخش Finance و سمت سرور ذخیره می‌شود.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {FIELDS.map((field) => (
          <label key={field.key} className="block">
            <span className="mb-1.5 block text-[11px] text-muted-foreground">{field.label}</span>
            <input
              type="number"
              inputMode="decimal"
              step={field.step}
              min={field.min}
              value={policy[field.key]}
              onChange={(event) => onChange({ [field.key]: Number(event.target.value) })}
              className="num h-10 w-full rounded-xl border border-border bg-background/60 px-3 text-[13px] text-foreground outline-none transition-colors focus:border-primary/50"
            />
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/60 pt-3 text-[11.5px]">
        <span className={cn("inline-flex items-center gap-1.5", eligible > 0 ? "text-primary" : "text-muted-foreground")}>
          <ShieldCheck className="size-3.5" />
          {eligible > 0
            ? `${eligible} نتیجه از نظر غربال اولیه مناسب است`
            : "هیچ نتیجه‌ای از غربال اولیه عبور نکرده است"}
        </span>
        <span className="text-muted-foreground">
          {plans.length} نتیجه · نیازمند quote آنچین و کنترل ریسک سرور
        </span>
      </div>
    </section>
  );
}