import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  getExecutionStatusForAdmin,
  updateExecutionControlForAdmin,
  listExecutionRunsForAdmin,
} from "@/lib/execution-control.server";

const Chain = z.enum(["ethereum", "base", "arbitrum", "bnb", "polygon"]);
const ControlPatch = z.object({
  mode: z.literal("paper").optional(),
  killSwitch: z.boolean().optional(),
  liveArmed: z.literal(false).optional(),
  allowedChains: z.array(Chain).max(5).optional(),
  perChainCapsUsd: z.record(Chain, z.number().finite().min(0)).optional(),
  maxTradeNotionalUsd: z.number().finite().min(0).optional(),
  maxDailyLossUsd: z.number().finite().min(0).optional(),
  maxDailyTradeCount: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  maxGasUsd: z.number().finite().min(0).max(10_000).optional(),
  maxSlippageBps: z.number().finite().min(0).max(5000).optional(),
  minNetProfitUsd: z.number().finite().min(0).max(100_000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one control field must be provided",
});

const RunListInput = z.object({
  limit: z.number().int().min(1).max(100).default(50),
});

function assertAdmin(context) {
  if (context.user?.role !== "admin") {
    throw Object.assign(new Error("Admins only"), { status: 403, code: "FORBIDDEN" });
  }
}

export const getExecutionStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    assertAdmin(context);
    return getExecutionStatusForAdmin(context.getBase44(), context.user);
  });

export const updateExecutionControl = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(ControlPatch)
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    return updateExecutionControlForAdmin(context.getBase44(), context.user, data);
  });

export const listExecutionRuns = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(RunListInput)
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    return listExecutionRunsForAdmin(context.getBase44(), context.user, data.limit);
  });