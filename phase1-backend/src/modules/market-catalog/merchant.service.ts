/**
 * The merchant's side of the market catalog: mapping his categories onto the
 * market's tree, and each product's market details (price before discount,
 * condition, tags, specifications, pre-order, per-order cap) and add-ons.
 * Everything is scoped by storeId first — a product or category of another
 * store answers 404, the same as one that does not exist.
 */
import { matchingProductIds } from "../../services/product-search.js";
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { refusePreorderOfCodes } from "../../services/digital-codes.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  cursorDate,
  decodeListCursor,
  encodeListCursor,
  pageOf,
  parseListLimit,
} from "../../services/list-page.js";
import { assertPreorderCapped } from "../../services/preorder-bookings.js";
import { twinsAmong } from "./in-market.js";
import {
  forgetMarketCategories,
  marketCategoryExists,
  marketCategoryTree,
} from "./categories.service.js";
import type { ProductMarketFieldsInput } from "../../http/schemas/product-details.schema.js";
import { LOCALE } from "../../../../shared/text/locale.js";

export async function storeCategoryMappings(storeId: string) {
  // Bounded: a store's own categories (three levels, a few dozen at most) beside the market tree.
  const categories = await prisma.productCategory.findMany({
    where: { storeId, deletedAt: null },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, parentCategoryId: true, marketCategoryId: true },
  });
  return { categories, marketCategories: (await marketCategoryTree()).categories };
}

async function assertMarketCategory(id: number | null) {
  if (id !== null && !(await marketCategoryExists(id)))
    throw new HttpError(422, "UNKNOWN_MARKET_CATEGORY", "فئة السوق غير موجودة.");
}

export async function mapStoreCategory(
  storeId: string,
  categoryId: string,
  marketCategoryId: number | null
) {
  await assertMarketCategory(marketCategoryId);
  const moved = await prisma.productCategory.updateMany({
    where: { id: categoryId, storeId, deletedAt: null },
    data: { marketCategoryId },
  });
  if (moved.count === 0)
    throw new HttpError(404, "CATEGORY_NOT_FOUND", "التصنيف غير موجود في هذا المتجر.");
  forgetMarketCategories(); // the first product of a category shows it (ق-545)
  return { categoryId, marketCategoryId };
}

const FIELDS_SELECT = {
  id: true,
  name: true,
  priceIqd: true,
  isActive: true,
  createdAt: true,
  marketCategoryId: true,
  compareAtPriceIqd: true,
  condition: true,
  tags: true,
  specs: true,
  isPreorder: true,
  preorderReleaseOn: true,
  preorderShipsBy: true,
  preorderCap: true,
  maxPerOrder: true,
  instalmentsEligible: true,
  instalmentsCashPrice: true,
  category: { select: { name: true, marketCategoryId: true } },
  images: { select: { id: true }, take: 1 },
  addons: {
    select: { id: true, name: true, priceIqd: true, isActive: true },
    orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }],
  },
} satisfies Prisma.ProductSelect;

type FieldsRow = Prisma.ProductGetPayload<{ select: typeof FIELDS_SELECT }>;
const dateOnly = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);

function fieldsView(row: FieldsRow, twins: Set<string>) {
  return {
    id: row.id,
    name: row.name,
    priceIqd: row.priceIqd,
    isActive: row.isActive,
    storeCategory: row.category?.name ?? null,
    // ق-542: without one the market does not show it; a shared name is only pointed at.
    hasPicture: row.images.length > 0,
    sharesName: twins.has(row.id),
    // What the market will file it under: its own choice, else its store category's mapping.
    effectiveMarketCategoryId: row.marketCategoryId ?? row.category?.marketCategoryId ?? null,
    marketCategoryId: row.marketCategoryId,
    compareAtPriceIqd: row.compareAtPriceIqd,
    condition: row.condition,
    tags: row.tags,
    specs: Array.isArray(row.specs) ? row.specs : [],
    isPreorder: row.isPreorder,
    preorderReleaseOn: dateOnly(row.preorderReleaseOn),
    preorderShipsBy: dateOnly(row.preorderShipsBy),
    preorderCap: row.preorderCap,
    maxPerOrder: row.maxPerOrder,
    instalmentsEligible: row.instalmentsEligible,
    instalmentsCashPrice: row.instalmentsCashPrice,
    addons: row.addons,
  };
}

const LIMIT_MAX = 100;
export async function marketProductFieldsPage(
  storeId: string,
  rawCursor: unknown,
  rawLimit: unknown,
  q?: unknown
) {
  const limit = parseListLimit(rawLimit, LIMIT_MAX, 25);
  const cursor = decodeListCursor("merchant-market-products", rawCursor);
  const at = cursor ? cursorDate(cursor) : null;
  const named = await matchingProductIds(storeId, q);
  const rows = await prisma.product.findMany({
    where: {
      storeId,
      deletedAt: null,
      ...(named ? { id: { in: named } } : {}),
      ...(cursor && at
        ? { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: FIELDS_SELECT,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor("merchant-market-products", last.createdAt, last.id)
  );
  const twins = await twinsAmong(
    storeId,
    page.map((row) => row.id)
  );
  return { products: page.map((row) => fieldsView(row, twins)), nextCursor };
}

async function loadOwn(storeId: string, productId: string) {
  const row = await prisma.product.findFirst({
    where: { id: productId, storeId, deletedAt: null },
    select: { ...FIELDS_SELECT, digitalKind: true },
  });
  if (!row) throw new HttpError(404, "PRODUCT_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");
  return row;
}

type AddonInput = { id?: string; name: string; priceIqd: number; isActive: boolean };

/**
 * Replaces the whole add-on list at once: a short list edited on one screen, in its own order.
 *
 * Review batch 7, ت-٧: an add-on sent back with its `id` is updated IN PLACE and keeps it; one
 * left out is removed; a new one is created. Deleting and re-creating them all gave every one a
 * new id on each save of the product's market details, and a shopper's cart line holds add-on
 * ids — every such line turned «إضافة غير متاحة» though nothing had changed.
 */
function addonWrites(
  storeId: string,
  product: { id: string; addons: { id: string }[] },
  addons: AddonInput[]
) {
  const owned = new Set(product.addons.map((addon) => addon.id));
  const kept = addons.flatMap((addon) => (addon.id ? [addon.id] : []));
  if (kept.some((id) => !owned.has(id)) || new Set(kept).size !== kept.length)
    throw new HttpError(422, "ADDON_NOT_FOUND", "إحدى الإضافات ليست من إضافات هذا المنتج.");
  return [
    prisma.productAddon.deleteMany({
      where: { storeId, productId: product.id, id: { notIn: kept } },
    }),
    ...addons.map(({ id, name, priceIqd, isActive }, sortOrder) => {
      const data = { name, priceIqd, isActive, sortOrder };
      return id
        ? prisma.productAddon.update({ where: { id }, data })
        : prisma.productAddon.create({ data: { storeId, productId: product.id, ...data } });
    }),
  ];
}

/** ق-494: the product's market data and its add-ons are one save. Left out, the add-ons stay. */
export async function updateProductMarketFields(
  storeId: string,
  productId: string,
  { addons, ...input }: ProductMarketFieldsInput & { addons?: AddonInput[] }
) {
  const current = await loadOwn(storeId, productId);
  refusePreorderOfCodes(input.isPreorder, current.digitalKind);
  const cap = input.preorderCap === undefined ? current.preorderCap : input.preorderCap;
  assertPreorderCapped(input.isPreorder, cap);
  await assertMarketCategory(input.marketCategoryId);
  if (input.compareAtPriceIqd !== null && input.compareAtPriceIqd <= current.priceIqd) {
    throw new HttpError(
      422,
      "COMPARE_AT_NOT_ABOVE_PRICE",
      `السعر قبل الخصم يجب أن يكون أعلى من سعر المنتج (${current.priceIqd.toLocaleString(LOCALE)} د.ع).`
    );
  }
  const fields = prisma.product.update({
    where: { id: current.id },
    data: {
      marketCategoryId: input.marketCategoryId,
      compareAtPriceIqd: input.compareAtPriceIqd,
      condition: input.condition,
      tags: input.tags,
      specs: input.specs,
      isPreorder: input.isPreorder,
      preorderReleaseOn: input.preorderReleaseOn
        ? new Date(`${input.preorderReleaseOn}T00:00:00Z`)
        : null,
      preorderShipsBy: input.preorderShipsBy
        ? new Date(`${input.preorderShipsBy}T00:00:00Z`)
        : null,
      maxPerOrder: input.maxPerOrder,
      // س-5: no pre-order, no cap; left out, the cap stays as it was.
      preorderCap: input.isPreorder ? cap : null,
      ...(input.instalmentsEligible !== undefined
        ? { instalmentsEligible: input.instalmentsEligible }
        : {}),
      // Not sold in instalments means not at the cash price either.
      ...(input.instalmentsCashPrice !== undefined || input.instalmentsEligible === false
        ? {
            instalmentsCashPrice:
              input.instalmentsEligible === false ? false : input.instalmentsCashPrice,
          }
        : {}),
    },
    select: { id: true },
  });
  await prisma.$transaction([...(addons ? addonWrites(storeId, current, addons) : []), fields]);
  forgetMarketCategories();
  const twins = await twinsAmong(storeId, [current.id]);
  return { product: fieldsView(await loadOwn(storeId, productId), twins) };
}
