import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import ChainChips from "@/components/console/ChainChips";

const EMPTY = { query: "", chain: "all", min_net: 0.5, amount_usd: 500, slippage_pct: 0.5 };

export default function WatchForm({ onSubmit, busy }) {
  const [form, setForm] = useState(EMPTY);

  function set(patch) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  async function submit(event) {
    event.preventDefault();
    const query = form.query.trim();
    if (query.length < 2) return;
    await onSubmit({ ...form, query });
    setForm({ ...EMPTY, chain: form.chain });
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-b border-border/70 px-4 py-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={form.query}
          onChange={(event) => set({ query: event.target.value })}
          placeholder="نماد یا آدرس توکن، مثلاً PEPE"
          className="h-10 flex-1 rounded-xl border border-border bg-background/60 px-3 text-[12.5px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary/50"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-[12.5px] font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
          افزودن به واچ‌لیست
        </button>
      </div>

      <ChainChips value={form.chain} onChange={(chain) => set({ chain })} />

      <div className="grid gap-2 sm:grid-cols-3">
        <Field label="آستانهٔ سود خالص (%)" value={form.min_net} step="0.1" onChange={(v) => set({ min_net: v })} />
        <Field label="حجم هر اجرا (دلار)" value={form.amount_usd} step="50" onChange={(v) => set({ amount_usd: v })} />
        <Field label="اسلیپیج مجاز (%)" value={form.slippage_pct} step="0.1" onChange={(v) => set({ slippage_pct: v })} />
      </div>
    </form>
  );
}

function Field({ label, value, step, onChange }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10.5px] text-muted-foreground">{label}</span>
      <input
        type="number"
        min="0"
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="num h-9 w-full rounded-lg border border-border bg-background/60 px-2.5 text-[12px] text-foreground outline-none focus:border-primary/50"
      />
    </label>
  );
}