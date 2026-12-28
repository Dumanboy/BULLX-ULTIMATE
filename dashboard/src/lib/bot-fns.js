import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "./auth-middleware";
import { runHuntTick } from "./hunter";

// اجرای دستی یک دور دیده‌بان از خود کنسول
export const runHuntNow = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(({ context }) => {
    if (context.user.role !== "admin") {
      throw Object.assign(new Error("Forbidden"), { status: 403, code: "FORBIDDEN" });
    }
    return runHuntTick(context.getBase44(), { force: true });
  });