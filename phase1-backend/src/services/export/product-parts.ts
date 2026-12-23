/**
 * ق-454 — the smaller parts of a restored product, each with a sheet of its own in the copy: what
 * every option costs, its colour and its quantity note (variant_details.csv), and the product's
 * add-ons (product_addons.csv). Held, like its details, to the rules of the product's own screens.
 */
import type { Prisma } from "@prisma/client";
import { productAddonsSchema } from "../../http/schemas/product-details.schema.js";
import { variantCostSchema } from "../../http/schemas/product-costs.schema.js";
import { variantQuantityNote, variantSwatch } from "../variant-fields.js";
import { records } from "./catalog-extras.js";

type Row = Record<string, string>;
export type Parts = {
  options: Map<string, { costIqd: number | null; look: Prisma.ProductVariantUpdateInput }>;
  addons: { name: string; priceIqd: number; isActive: boolean }[];
};

const optionOf = (row: Row) => ({
  costIqd: variantCostSchema.parse(row.cost_iqd ? Number(row.cost_iqd) : null),
  look: {
    ...(row.swatch ? { swatch: variantSwatch(row.swatch) } : {}),
    ...(row.quantity_note ? { quantityNote: variantQuantityNote(row.quantity_note) } : {}),
  },
});

const addonOf = (row: Row) => ({
  name: row.name,
  priceIqd: row.price_iqd ? Number(row.price_iqd) : null,
  isActive: row.is_active !== "false",
});

/** The rows of a sheet by the product they are of. */
function byProduct(sheet: Buffer | undefined) {
  const rows = new Map<string, Row[]>();
  for (const row of records(sheet, "product_sku"))
    rows.set(row.product_sku!, [...(rows.get(row.product_sku!) ?? []), row]);
  return (sku: string) => rows.get(sku) ?? [];
}

/** Reads both sheets once; then a product's parts, or the refusal of its screens. */
export function partsReader(sheets: { options?: Buffer; addons?: Buffer }) {
  const options = byProduct(sheets.options);
  const addons = byProduct(sheets.addons);
  return (sku: string): Parts => ({
    options: new Map(options(sku).map((row) => [row.variant_sku ?? "", optionOf(row)])),
    addons: productAddonsSchema.parse({ addons: addons(sku).map(addonOf) }).addons,
  });
}

type Created = { id: string; variants: { id: string; sku: string }[] };

/** Writes a product's parts, in the transaction that created it. */
export async function writeParts(
  tx: Prisma.TransactionClient,
  storeId: string,
  product: Created,
  { options, addons }: Parts
) {
  for (const { id, sku } of product.variants) {
    const option = options.get(sku);
    if (!option) continue;
    if (Object.keys(option.look).length)
      await tx.productVariant.update({ where: { id }, data: option.look });
    if (option.costIqd !== null)
      await tx.variantCost.create({ data: { storeId, variantId: id, costIqd: option.costIqd } });
  }
  if (addons.length)
    await tx.productAddon.createMany({
      data: addons.map(({ name, priceIqd, isActive }, sortOrder) => ({
        storeId,
        productId: product.id,
        name,
        priceIqd,
        isActive,
        sortOrder,
      })),
    });
}
