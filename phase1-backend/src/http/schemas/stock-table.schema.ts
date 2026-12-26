/** ق-533 — which lines of the stock table are asked for. */
import { z } from "zod";
import { optionalSearchNeedleSchema } from "./search.schema.js";

/** `low`: nearly out; `out`: nothing left to sell. */
export const stockTableQuerySchema = z
  .object({
    q: optionalSearchNeedleSchema,
    show: z.enum(["all", "low", "out"]).default("all"),
    limit: z.unknown(),
    cursor: z.unknown(),
  })
  .partial({ limit: true, cursor: true });
export type StockTableQuery = z.infer<typeof stockTableQuerySchema>;
