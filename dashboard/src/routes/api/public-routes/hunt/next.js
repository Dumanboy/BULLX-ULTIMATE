import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { assertAdminUser } from "@/lib/admin-authorization";

export const Route = createFileRoute("/api/public-routes/hunt/next")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      GET: async ({ context }) => {
        assertAdminUser(context.user);
        const base44 = context.getBase44();
        const now = new Date().toISOString();

        const signals = await base44.entities.HuntSignal.filter(
          { status: "armed", expires_at: { $gt: now } },
          { sort: "-created_date", limit: 1 },
        );
        const signal = signals[0] ?? null;

        if (!signal) {
          return Response.json({ signal: null }, { headers: { "cache-control": "no-store" } });
        }

        // This endpoint is a read-only admin queue view. It never claims or
        // changes a signal and never returns raw intent JSON to an external caller.
        return Response.json(
          {
            signal: {
              id: signal.id,
              symbol: signal.symbol,
              chain: signal.chain,
              buyDex: signal.buy_dex,
              sellDex: signal.sell_dex,
              netPct: signal.net_pct,
              amountUsd: signal.amount_usd,
              expiresAt: signal.expires_at,
            },
          },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});