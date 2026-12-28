import { Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";

const TICKER = [
  "ETHEREUM",
  "BASE",
  "ARBITRUM",
  "BNB",
  "POLYGON",
  "SOLANA",
  "MODE · QUOTE_ONLY",
  "SIGNING · NONE",
  "PRIVATE KEY · NONE",
];

function Ticker() {
  return (
    <div className="mt-10 overflow-hidden border-y border-border py-2">
      <div className="ticker-track">
        {[0, 1].map((half) => (
          <div key={half} className="flex shrink-0 gap-6 pe-6" aria-hidden={half === 1}>
            {TICKER.map((item) => (
              <span key={item} className="num flex shrink-0 items-center gap-6 text-[10.5px] tracking-[0.18em] text-muted-foreground">
                {item}
                <span aria-hidden className="size-1 bg-primary/70" />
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
      <p className="rise d1 flex items-center gap-2.5 text-[12px] tracking-[0.04em] text-accent">
        <span aria-hidden className="size-1.5 bg-primary" />
        کنسول چندزنجیره‌ای DEX · نسخهٔ ۹.۱.۰
      </p>

      <h1 className="rise d2 mt-5 max-w-[900px] font-heading text-[32px] font-semibold leading-[1.25] tracking-[-0.02em] text-foreground sm:text-[44px] lg:text-[56px]">
        اسپرد بازار را ببین،
        <span className="block text-primary">پیش از آنکه هزینه‌ها آن را ببلعند.</span>
      </h1>

      <p className="rise d3 mt-6 max-w-[680px] text-[14.5px] leading-[2] text-foreground/75 sm:text-[16px]">
        BULLX جفت‌های معاملاتی را در شش زنجیره می‌خواند، قیمت هر بازار را با هم مقایسه می‌کند و اسپرد ناخالص
        را پس از کارمزد، گس و اسلیپیج به شما نشان می‌دهد. هیچ تراکنشی از این کنسول امضا یا ارسال نمی‌شود.
      </p>

      <div className="rise d4 mt-8 flex flex-wrap items-center gap-3">
        <Link to="/scanner" className="btn btn-solid">
          ورود به اسکنر
          <ArrowLeft className="size-4" />
        </Link>
        <Link to="/guardrails" className="btn">
          <ShieldCheck className="size-4 text-primary" />
          قواعد و محدودیت‌ها
        </Link>
      </div>

      <p className="rise d5 num mt-4 text-[10.5px] tracking-[0.06em] text-muted-foreground">
        DEFAULT · VIEW &amp; QUOTE ONLY — NO PRIVATE KEY, NO TRANSACTION
      </p>

      <Ticker />
    </section>
  );
}