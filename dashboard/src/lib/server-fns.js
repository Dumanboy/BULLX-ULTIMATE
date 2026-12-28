import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { scanMarketData } from "./market";

export const scanMarket = createServerFn({ method: "GET" })
  .validator(
    z.object({
      query: z.string().trim().min(2).max(64),
      chain: z.string().max(24).optional(),
    }),
  )
  .handler(({ data }) => scanMarketData({ query: data.query, chain: data.chain }));