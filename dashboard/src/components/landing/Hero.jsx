import { Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import FlashLoanLogo from "@/components/FlashLoanLogo";

const TICKER = [
  "AAVE V3",
  "MORPHO BLUE",
  "BALANCER V2",
  "EIP-3156",
  "ETHEREUM",
  "ARBITRUM",
  "BASE",
  "MODE · OBSERVE ONLY",
  "LIVE SIGNING · DISABLED",
];

function Ticker() {
  return (
    <div className="mt-10 overflow-hidden border-y border-border py-3">
      <div className="ticker-track">
        {[0, 1].map((half) => (
          <div key={half} className="flex shrink-0 gap-6 pe-6" aria-hidden={half === 1}>
            {TICKER.map((item) => (
              <span key={item} className="num flex shrink-0 items-center gap-6 text-[10px] tracking-[0.18em] text-muted-foreground">
                {item}
                <span aria-hidden className="size-1 rounded-full bg-primary shadow-[0_0_10px_hsl(var(--primary)/.8)]" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Hero() {
  return (
    <section className="pt-10 sm:pt-14">
      <div className="rise d1 flex items-center gap-4">
        <FlashLoanLogo className="size-14 shrink-0 sm:size-[68px]" />
        <div>
          <p className="text-[12px] font-bold tracking-[0.2em] text-primary">FLASH LOAN</p>
          <p className="num mt-1 text-[9px] tracking-[0.14em] text-muted-foreground">ATOMIC LIQUIDITY / MULTI-CHAIN DEFI</p>
          <p className="mt-1 text-[11px] text-accent">کنسول پایش نقدینگی و وام آنی</p>
        </div>
      </div>

      <h1 className="rise d2 mt-7 max-w-[920px] font-heading text-[32px] font-semibold leading-[1.3] tracking-[-0.025em] text-foreground sm:text-[44px] lg:text-[56px]">
        نقدینگی آنی را
        <span className="block text-primary">با دید دقیق‌تر مدیریت کن.</span>
      </h1>

      <p className="rise d3 mt-6 max-w-[720px] text-[14.5px] leading-[2] text-foreground/75 sm:text-[16px]">
        Flash Loan ظرفیت ارائه‌دهندگان چندگانه مانند Aave V3، Morpho Blue، Balancer V2 و EIP-3156 را
        در کنار تحلیل بازار و محاسبهٔ بازده خالص بررسی می‌کند. ظرفیت‌ها و قیمت‌ها باید از منبع زنده
        تأیید شوند؛ موتور اجرای فلش‌لون هنوز deploy و برای معاملهٔ واقعی فعال نشده است.
      </p>

      <div className="rise d4 mt-8 flex flex-wrap items-center gap-3">
        <Link to="/finance" className="btn btn-solid">
          مشاهدهٔ وام آنی
          <ArrowLeft className="size-4" />
        </Link>
        <Link to="/scanner" className="btn">
          ورود به اسکنر
        </Link>
        <Link to="/guardrails" className="btn">
          <ShieldCheck className="size-4 text-primary" />
          قواعد و محدودیت‌ها
        </Link>
      </div>

      <p className="rise d5 num mt-4 text-[10px] tracking-[0.06em] text-muted-foreground">
        OBSERVE / PAPER MODE — NO PRIVATE KEY — LIVE TRANSACTIONS LOCKED
      </p>

      <Ticker />
    </section>
  );
}
