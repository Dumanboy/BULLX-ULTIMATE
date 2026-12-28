import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "./auth-middleware";
import { runAutoHuntTick, runHuntTick } from "./hunter";

function requireAdmin(user) {
  if (!user || user.role !== "admin") {
    throw Object.assign(new Error("Forbidden"), { status: 403, code: "FORBIDDEN" });
  }
}

export const runAutoHunt = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(({ context }) => {
    requireAdmin(context.user);
    return runAutoHuntTick(context.getBase44());
  });

// Retained for backward compatibility with existing admin tooling.
export const runHuntNow = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(({ context }) => {
    requireAdmin(context.user);
    return runHuntTick(context.getBase44(), { force: true });
  });