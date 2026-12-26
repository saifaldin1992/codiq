/**
 * ق-454 — «استعادة من نسخة» brings a product back whole: product_details.csv is read into the
 * products the restore itself creates, inside the transaction that creates them, so none is ever
 * on sale without its sale, its order limit or what it hands over. Its options' costs and its
 * add-ons come with it (product-parts.ts).
 *
 * Each row is held to the rules of the product's own screens. One that breaks them is named, and
 * its product comes back stopped and without them. A product that sells codes comes back stopped
 * with no stock: a copy never carries the codes themselves (ق-426).
 */
import type { Prisma } from "@prisma/client";
import { z, ZodError } from "zod";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import {
  digitalSettingsSchema,
  productMarketFieldsSchema,
} from "../../http/schemas/product-details.schema.js";
import { productTextFields } from "../../http/schemas/product-texts.schema.js";
import { productSaleSchema } from "../../http/schemas/product-sale.schema.js";
import { STORE_BRANDS_MAX, storeBrandNameSchema } from "../../http/schemas/store-brands.schema.js";
import { refusePreorderOfCodes } from "../digital-codes.js";
import { assertPreorderCapped } from "../preorder-bookings.js";
import { parseProductAttributes } from "../product-fields.js";
import { saleWindow } from "../product-sale-fields.js";
import { LIVE } from "../soft-delete/constants.js";
import { records } from "./catalog-extras.js";
import { partsReader, writeParts, type Parts } from "./product-parts.js";

type Row = Record<string, string>;
/** A product the restore is about to create, as the import read it from products.csv. */
type Incoming = {
  productSku: string;
  rows: { productName: string; priceIqd: number; stockQuantity: number; isActive: boolean }[];
};
type Details = {
  brand: string | null;
  marketCategory: string | null;
  data: Prisma.ProductUncheckedUpdateInput;
  parts: Parts;
};
type Sheets = { details?: Buffer; options?: Buffer; addons?: Buffer };
type PlannedDetails = {
  bySku: Map<string, Details>;
  codesProducts: string[];
  detailsRefused: string[];
  /** Brands the store had no room for (STORE_BRANDS_MAX), known once the products are written. */
  brandsLeftOut: string[];
};

const number = (cell = "") => (cell ? Number(cell) : null);
/** ق-536: its place at the front of the store, 1 to 10; anything else is not pinned. */
const pinned = (cell = "") => (/^([1-9]|10)$/.test(cell) ? Number(cell) : null);
const list = (cell = ""): unknown => (cell ? JSON.parse(cell) : []);
const day = (cell = "") => cell.slice(0, 10) || null;
const date = (text: string | null) => (text ? new Date(`${text}T00:00:00Z`) : null);

/** The sale of a row; none when it has none, or when it has already ended. */
function saleOf(row: Row) {
  if (!row.sale_percent || new Date(row.sale_ends_at ?? "") <= new Date()) return {};
  const sale = productSaleSchema.parse({
    percent: Number(row.sale_percent),
    startsAt: row.sale_starts_at,
    endsAt: row.sale_ends_at,
  });
  const { startsAt, endsAt } = saleWindow(sale);
  return { salePercent: sale.percent, saleStartsAt: startsAt, saleEndsAt: endsAt };
}

function digitalOf(row: Row, isPreorder: boolean, options: number) {
  const digital = digitalSettingsSchema.parse({
    kind: row.digital_kind || null,
    content: row.digital_content || null,
  });
  refusePreorderOfCodes(isPreorder, digital.kind);
  if (digital.kind && options > 1) throw new HttpError(422, "DIGITAL_PRODUCT_HAS_OPTIONS", "");
  return {
    digitalKind: digital.kind,
    digitalContent: digital.kind === "content" ? digital.content : null,
  };
}

/** Throws what the product's own screens would answer a row they refuse. */
function detailsOf(row: Row, product: Incoming): Omit<Details, "parts"> {
  const { preorderReleaseOn, preorderShipsBy, marketCategoryId, ...fields } =
    productMarketFieldsSchema.parse({
      marketCategoryId: null, // a copy names it by its slug
      compareAtPriceIqd: number(row.compare_at_price_iqd),
      condition: row.condition || "new",
      tags: row.tags ? row.tags.split(" | ") : [],
      specs: list(row.specs_json),
      isPreorder: row.is_preorder === "true",
      preorderReleaseOn: day(row.preorder_release_on),
      preorderShipsBy: day(row.preorder_ships_by),
      preorderCap: number(row.preorder_cap),
      maxPerOrder: number(row.max_per_order),
    });
  assertPreorderCapped(fields.isPreorder, fields.preorderCap);
  if (fields.compareAtPriceIqd !== null && fields.compareAtPriceIqd <= product.rows[0]!.priceIqd)
    throw new HttpError(422, "COMPARE_AT_NOT_ABOVE_PRICE", "");
  return {
    brand: row.brand ? storeBrandNameSchema.parse({ name: row.brand }).name : null,
    marketCategory: row.market_category || null,
    data: {
      ...fields,
      marketCategoryId,
      preorderReleaseOn: date(preorderReleaseOn),
      preorderShipsBy: date(preorderShipsBy),
      ...saleOf(row),
      ...digitalOf(row, fields.isPreorder, product.rows.length),
      attributes: parseProductAttributes(list(row.attributes_json)),
      ...z.object(productTextFields).parse({
        seoTitle: row.seo_title || null,
        seoDescription: row.seo_description || null,
      }),
      landingEnabled: row.landing_page === "true",
      pinPosition: pinned(row.pin_position),
      // The options keep their own; a product stopped on its own stays stopped.
      ...(row.is_active === "false" ? { isActive: false } : {}),
    },
  };
}

const refusal = (error: unknown) =>
  error instanceof ZodError || error instanceof HttpError || error instanceof SyntaxError;

/** Comes back as a draft: it goes on sale when the merchant publishes it. */
function stop(product: Incoming, change: { stockQuantity?: 0 } = {}) {
  for (const option of product.rows) Object.assign(option, { isActive: false, ...change });
}

/** Reads the sheets beside the products they are for, stopping those that must not go on sale. */
export function planDetails(sheets: Sheets, products: Incoming[]): PlannedDetails {
  const incoming = new Map(products.map((product) => [product.productSku, product]));
  const plan: PlannedDetails = {
    bySku: new Map(),
    codesProducts: [],
    detailsRefused: [],
    brandsLeftOut: [],
  };
  const partsOf = partsReader(sheets);
  for (const row of records(sheets.details, "product_sku")) {
    const product = incoming.get(row.product_sku ?? "");
    if (!product) continue;
    const { productName } = product.rows[0]!;
    try {
      const details = { ...detailsOf(row, product), parts: partsOf(product.productSku) };
      plan.bySku.set(product.productSku, details);
      if (details.data.digitalKind !== "codes") continue;
      plan.codesProducts.push(productName);
      stop(product, { stockQuantity: 0 });
    } catch (error) {
      if (!refusal(error)) throw error;
      plan.detailsRefused.push(productName);
      stop(product);
    }
  }
  return plan;
}

const brandKey = (name: string) => name.trim().toLowerCase();

/** The store's brands by name, with the copy's added while there is room for them. */
async function brandsByName(tx: Prisma.TransactionClient, storeId: string, wanted: string[]) {
  const byName = async () => {
    const brands = await tx.storeBrand.findMany({
      where: { storeId },
      select: { id: true, name: true },
    });
    return new Map(brands.map((brand) => [brandKey(brand.name), brand.id]));
  };
  const have = await byName();
  const missing = new Map(wanted.map((name) => [brandKey(name), name]));
  for (const key of Array.from(have.keys())) missing.delete(key);
  if (!missing.size) return have;
  const room = Math.max(0, STORE_BRANDS_MAX - have.size);
  await tx.storeBrand.createMany({
    data: Array.from(missing.values(), (name) => ({ storeId, name })).slice(0, room),
  });
  return byName();
}

/** The market's categories by slug: one the market no longer has is left empty. */
async function marketCategories(storeId: string, slugs: string[]) {
  const db = await dbForStore(storeId);
  const rows = await db.marketCategory.findMany({
    where: { slug: { in: slugs } },
    select: { id: true, slug: true },
  });
  return new Map(rows.map((row) => [row.slug, row.id]));
}

/** Writes the plan onto the products just created, in their own transaction. */
export async function writeDetails(
  tx: Prisma.TransactionClient,
  storeId: string,
  { bySku, brandsLeftOut }: PlannedDetails
) {
  if (!bySku.size) return;
  const planned = Array.from(bySku.values());
  const brands = await brandsByName(
    tx,
    storeId,
    planned.flatMap(({ brand }) => brand ?? [])
  );
  for (const { brand } of planned)
    if (brand && !brands.has(brandKey(brand)) && !brandsLeftOut.includes(brand))
      brandsLeftOut.push(brand);
  const categories = await marketCategories(
    storeId,
    planned.flatMap(({ marketCategory }) => marketCategory ?? [])
  );
  const created = await tx.product.findMany({
    where: { storeId, ...LIVE, sku: { in: Array.from(bySku.keys()) } },
    select: {
      id: true,
      sku: true,
      variants: { where: LIVE, select: { id: true, sku: true } },
    },
  });
  for (const { sku, ...product } of created) {
    const { brand, marketCategory, data, parts } = bySku.get(sku)!;
    await tx.product.update({
      where: { id: product.id },
      data: {
        ...data,
        brandId: brand ? (brands.get(brandKey(brand)) ?? null) : null,
        marketCategoryId: marketCategory ? (categories.get(marketCategory) ?? null) : null,
      },
    });
    await writeParts(tx, storeId, product, parts);
  }
}
