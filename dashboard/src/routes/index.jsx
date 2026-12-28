import { createFileRoute, Link } from "@tanstack/react-router";
import ConsoleShell from "@/components/console/ConsoleShell";
import Hero from "@/components/landing/Hero";
import FeatureGrid from "@/components/landing/FeatureGrid";
import SafetyList from "@/components/landing/SafetyList";

const STATS = [
  { label: "زنجیره‌های پشتیبانی‌شده", value: "۶" },
  { label: "پرووایدر فلش‌لون پایش‌شده", value: "۴" },
  { label: "وضعیت اجرا", value: "بسته" },
  { label: "امضای تراکنش", value: "ندارد" },
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BULLX Ultimate — اسکنر اسپرد چندزنجیره‌ای" },
      {
        name: "description",
        content:
          "BULLX: خواندن جفت‌های معاملاتی در شش زنجیره، مقایسهٔ قیمت بازارها و نمایش اسپرد خالص پس از کارمزد، گس و اسلیپیج — در حالت فقط-استعلام.",
      },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <ConsoleShell>
      <Hero />

      <section className="rise d5 grid grid-cols-2 gap-px border-y border-foreground bg-border sm:grid-cols-4">
        {STATS.map((item) => (
          <div key={item.label} className="bg-background px-4 py-4">
            <p className="text-[10.5px] tracking-[0.04em] text-accent">{item.label}</p>
            <p className="num mt-1.5 text-[18px] font-semibold text-primary">{item.value}</p>
          </div>
        ))}
      </section>

      <FeatureGrid />
      <SafetyList />

      <section className="mt-10 flex flex-col items-start justify-between gap-6 border-y border-foreground py-9 sm:flex-row sm:items-center sm:gap-10">
        <div>
          <h2 className="font-heading text-[24px] font-semibold text-foreground sm:text-[30px]">آمادهٔ اسکن بازار هستی؟</h2>
          <p className="mt-2.5 text-[13px] leading-[1.95] text-foreground/75">
            یک نماد یا آدرس توکن وارد کن؛ جفت‌های فعال و اختلاف قیمت بین بازارها را ببین.
          </p>
        </div>
        <Link to="/scanner" className="btn btn-solid shrink-0">
          شروع اسکن
        </Link>
      </section>
    </ConsoleShell>
  );
}