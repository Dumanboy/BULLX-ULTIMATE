import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { assertAdminUser } from "@/lib/admin-authorization";
import { runHuntTick } from "@/lib/hunter";

export const Route = createFileRoute("/api/public-routes/hunt/tick")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        assertAdminUser(context.user);
        const result = await runHuntTick(context.getBase44(), { force: true });
        return Response.json(result, { headers: { "cache-control": "no-store" } });
      },
    },
  },
});