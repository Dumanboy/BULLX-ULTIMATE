import { Link } from "@tanstack/react-router";
import FlashLoanLogo from "@/components/FlashLoanLogo";

const NAV = [
  { to: "/", label: "نمای کلی", code: "00" },
  { to: "/scanner", label: "اسکنر", code: "01" },
  { to: "/bot", label: "شکارچی", code: "02" },
  { to: "/finance", label: "وام آنی", code: "03" },
  { to: "/journal", label: "ژورنال", code: "04" },
  { to: "/guardrails", label: "امنیت", code: "05" },
];

function Brand() {
  return (
    <Link to="/" dir="ltr" className="flex shrink-0 items-center gap-3 no-underline">
      <FlashLoanLogo className="size-9 shrink-0" />
      <span className="flex flex-col leading-none">
        <span className="num text-[15px] font-bold tracking-[0.28em] text-foreground">FLASH LOAN</span>
        <span className="num mt-1.5 text-[8px] tracking-[0.32em] text-muted-foreground">ATOMIC LIQUIDITY / DEFI</span>
      </span>
    </Link>
  );
}

function Navigation({ mobile = false }) {
  return (
    <nav
      aria-label="ناوبری اصلی"
      className={mobile
        ? "flex gap-1 overflow-x-auto py-2"
        : "hidden flex-1 items-center gap-1 md:flex"}
    >
      {NAV.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          activeOptions={{ exact: item.to === "/" }}
          className={"terminal-nav-link " + (mobile ? "shrink-0 px-3" : "")}
        >
          <span className="num me-2 text-[9px] text-primary/75">{item.code}</span>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export default function ConsoleShell({ children }) {
  return (
    <div className="terminal-app text-foreground">
      <div className="mx-auto w-full max-w-[1320px] px-4 pb-4 sm:px-7 lg:px-10">
        <header className="terminal-header rise sticky top-0 z-30 -mx-4 px-4 sm:-mx-7 sm:px-7 lg:-mx-10 lg:px-10">
          <div className="flex min-h-[66px] items-center gap-5">
            <Brand />
            <Navigation />
            <div className="ms-auto flex shrink-0 items-center gap-2">
              <span className="terminal-status">
                <i className="terminal-status-dot" aria-hidden="true" />
                SYS READY
              </span>
              <span className="num hidden border border-border px-2 py-1.5 text-[9px] text-muted-foreground lg:inline">
                PAPER / LIVE LOCKED
              </span>
            </div>
          </div>
          <div className="border-t border-border/70 md:hidden">
            <Navigation mobile />
          </div>
        </header>

        <div className="terminal-readout">
          <span>NETWORK <strong>// MULTI-CHAIN</strong></span>
          <span>MODE <strong>// PAPER ONLY</strong></span>
          <span>EXECUTION <strong>// LOCKED</strong></span>
          <span className="hidden sm:inline">CONSOLE <strong>// V2.0</strong></span>
        </div>

        <main className="terminal-main">{children}</main>

        <footer className="terminal-footer">
          <span>
            FLASH LOAN / وضعیت فعلی Paper Mode است؛ هیچ کلید خصوصی یا تراکنش زنده‌ای از این رابط امضا و ارسال نمی‌شود.
            اسپرد خام به‌تنهایی سود تحقق‌یافته نیست.
          </span>
          <span className="num shrink-0">END OF SESSION // 09.1</span>
        </footer>
      </div>
    </div>
  );
}