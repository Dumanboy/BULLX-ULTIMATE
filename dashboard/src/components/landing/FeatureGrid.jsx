import { Layers, Gauge, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    icon: Layers,
    title: "اسکن چندزنجیره‌ای",
    body: "Ethereum، Base، Arbitrum، BNB، Polygon و Solana در یک نما؛ جفت‌های کم‌عمق پیش از محاسبه حذف می‌شوند.",
  },
  {
    icon: Gauge,
    title: "سود خالص، نه اسپرد خام",
    body: "کارمزد دو سواپ، برآورد گس، اسلیپیج و حاشیهٔ MEV از اسپرد ناخالص کم می‌شود تا عدد قابل بررسی بماند.",
  },
  {
    icon: Lock,
    title: "اجرا بسته است",
    body: "کنسول هیچ تراکنشی امضا نمی‌کند. کلید خصوصی، seed phrase و کیف پول در این سرویس وجود ندارد.",
  },
];

export default function FeatureGrid() {
  return (
    <section className="border-t border-border py-9">
      <div className="mb-7 flex items-baseline gap-3">
        <span className="num text-[10.5px] text-primary">01</span>
        <h2 className="text-[11px] tracking-[0.14em] text-accent">قابلیت‌های اصلی</h2>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>

      <div className="grid gap-7 md:grid-cols-3 md:gap-0">
        {FEATURES.map(({ icon: Icon, title, body }, index) => (
          <div
            key={title}
            className={cn("md:px-6", index > 0 && "md:border-s md:border-border", index === 0 && "md:ps-0")}
          >
            <div className="flex items-center gap-2.5">
              <span className="num text-[10.5px] text-primary">{String(index + 1).padStart(2, "0")}</span>
              <Icon className="size-4 text-accent" strokeWidth={1.8} />
            </div>
            <h3 className="mt-3 font-heading text-[16px] font-semibold text-foreground">{title}</h3>
            <p className="mt-2 text-[12.5px] leading-[1.95] text-foreground/70">{body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}