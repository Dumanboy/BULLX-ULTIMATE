import { cn } from "@/lib/utils";

export const CHAIN_OPTIONS = [
  { id: "all", label: "همه" },
  { id: "ethereum", label: "Ethereum" },
  { id: "base", label: "Base" },
  { id: "arbitrum", label: "Arbitrum" },
  { id: "bsc", label: "BNB" },
  { id: "polygon", label: "Polygon" },
  { id: "solana", label: "Solana" },
];

export default function ChainChips({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {CHAIN_OPTIONS.map((chain) => (
        <button
          key={chain.id}
          type="button"
          onClick={() => onChange(chain.id)}
          className={cn(
            "rounded-lg border px-2.5 py-1 text-[11.5px] transition-colors",
            value === chain.id
              ? "border-primary/40 bg-primary/12 text-primary"
              : "border-border bg-background/40 text-muted-foreground hover:bg-secondary hover:text-foreground",
          )}
        >
          {chain.label}
        </button>
      ))}
    </div>
  );
}