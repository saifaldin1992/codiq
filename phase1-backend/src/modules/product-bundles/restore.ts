/**
 * ق-454 — the bundles «استعادة من نسخة» brings back: those the store has none of by that name,
 * each written through the merchant's own screen, after the products it names by their SKU. One
 * whose product is not on sale, or that no longer saves anything, is named instead.
 */
import { ZodError } from "zod";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";
import { records } from "../../services/export/catalog-extras.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { bundleSchema } from "./schema.js";
import { createBundle } from "./service.js";

type Row = Record<string, string>;

/** Bundles are a plan feature: a store whose plan has them closed gets none back. */
async function bundlesOpen(merchantId: string) {
  try {
    await assertPlanSwitch(merchantId, "bundles");
    return true;
  } catch (error) {
    if (error instanceof HttpError) return false;
    throw error;
  }
}

/** bundles.csv has a line for each product of a bundle; here, the lines of each missing bundle. */
async function missingBundles(storeId: string, data: Buffer | undefined) {
  const db = await dbForStore(storeId);
  const have = await db.productBundle.findMany({ where: { storeId }, select: { name: true } });
  const names = new Set(have.map((row) => row.name));
  const missing = new Map<string, Row[]>();
  for (const row of records(data, "bundle"))
    if (row.bundle && !names.has(row.bundle))
      missing.set(row.bundle, [...(missing.get(row.bundle) ?? []), row]);
  return missing;
}

async function bundleFrom(storeId: string, name: string, lines: Row[]) {
  const db = await dbForStore(storeId);
  const variants = await db.productVariant.findMany({
    where: { storeId, ...LIVE, sku: { in: lines.map((line) => line.variant_sku ?? "") } },
    select: { id: true, sku: true },
  });
  const idOf = new Map(variants.map((variant) => [variant.sku, variant.id]));
  const [first] = lines;
  return bundleSchema.parse({
    name,
    description: first!.description || null,
    priceIqd: Number(first!.price_iqd),
    isActive: first!.is_active === "true",
    items: lines.map((line) => ({
      variantId: idOf.get(line.variant_sku ?? ""),
      quantity: Number(line.quantity),
    })),
  });
}

export async function restoreBundles(
  store: { id: string; merchantId: string },
  data: Buffer | undefined,
  dryRun: boolean
) {
  const none = { created: 0, failed: [] as string[] };
  const missing = await missingBundles(store.id, data);
  if (!missing.size || !(await bundlesOpen(store.merchantId))) return none;
  if (dryRun) return { ...none, created: missing.size };
  const result = none;
  for (const [name, lines] of Array.from(missing)) {
    try {
      await createBundle(store.id, await bundleFrom(store.id, name, lines));
      result.created += 1;
    } catch (error) {
      if (!(error instanceof HttpError) && !(error instanceof ZodError)) throw error;
      result.failed.push(name);
    }
  }
  return result;
}
