import { cn } from "@/lib/utils";

const TONES = {
  default: "text-foreground",
  positive: "text-primary",
  warning: "text-accent",
  danger: "text-destructive",
};

export default function MetricCard({ label, value, sub, tone = "default" }) {
  return (
    <div className="border border-border bg-card px-4 py-3.5">
      <p className="text-[11px] tracking-[0.04em] text-accent">{label}</p>
      <p className={cn("num mt-2 text-2xl font-semibold tracking-tight", TONES[tone])}>{value}</p>
      {sub ? <p className="mt-1 text-[11px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}