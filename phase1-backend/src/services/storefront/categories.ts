/**
 * The store's categories as its shoppers see them. ق-535: one the merchant hid is not among them,
 * and its branches go with it; its products stay in the store and in its search.
 */
import type { Prisma } from "@prisma/client";
import { dbForStore } from "../../db/tenant-router.js";
import { CATEGORY_ORDER } from "../store-categories.js";
import { LIVE } from "../soft-delete/constants.js";
import { storeCategoryPicturePath } from "../store-pictures.js";

const SHOWN = { hidden: false } as const;
const TOP = { parentCategoryId: null } as const;
/** Itself and what it sits under, up to the top: the tree is three deep. */
const SHOWN_TO_THE_TOP = {
  ...SHOWN,
  OR: [TOP, { parent: { ...SHOWN, OR: [TOP, { parent: SHOWN }] } }],
} satisfies Prisma.ProductCategoryWhereInput;

/**
 * A category is public when it, or a shown branch of it, carries an active product, so the
 * parents of browsable branches stay visible even without products of their own (2026-08-26).
 */
export async function publicCategories(store: { id: string; slug: string }) {
  const stocked = { products: { some: { isActive: true } } } as const;
  const db = await dbForStore(store.id);
  const rows = await db.productCategory.findMany({
    where: {
      ...{ storeId: store.id, ...LIVE },
      AND: [
        SHOWN_TO_THE_TOP,
        {
          OR: [
            stocked,
            { children: { some: { ...SHOWN, ...stocked } } },
            { children: { some: { ...SHOWN, children: { some: { ...SHOWN, ...stocked } } } } },
          ],
        },
      ],
    },
    select: { id: true, name: true, parentCategoryId: true, imageObjectKey: true },
    orderBy: CATEGORY_ORDER,
  });
  return rows.map(({ imageObjectKey, ...category }) => ({
    ...category,
    imageUrl: storeCategoryPicturePath(store.slug, category.id, imageObjectKey),
  }));
}

/**
 * Nested category tree (2026-08-26): a category filter includes the products of every descendant.
 * Resolved level by level — store-scoped at each hop and cheap, the tree being three deep.
 */
export async function categoryFilterIds(storeId: string, categoryId: string) {
  return withBranches(storeId, categoryId, {});
}

/** The same for a shopper who opens the category's page: a hidden one has nothing in it. */
export async function shownCategoryIds(storeId: string, categoryId: string) {
  const db = await dbForStore(storeId);
  const shown = await db.productCategory.count({
    where: { id: categoryId, storeId, ...LIVE, ...SHOWN_TO_THE_TOP },
  });
  return shown ? withBranches(storeId, categoryId, SHOWN) : [];
}

async function withBranches(
  storeId: string,
  categoryId: string,
  only: Prisma.ProductCategoryWhereInput
) {
  const db = await dbForStore(storeId);
  const ids = [categoryId];
  const seen = new Set(ids);
  let frontier = ids;
  while (frontier.length) {
    const children = await db.productCategory.findMany({
      where: { storeId, parentCategoryId: { in: frontier }, ...LIVE, ...only },
      select: { id: true },
    });
    frontier = children.map((child) => child.id).filter((id) => !seen.has(id));
    for (const id of frontier) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

/** A product's category with what tells whether shoppers see it. */
export const PRODUCT_CATEGORY = {
  select: {
    ...{ id: true, name: true, parentCategoryId: true, hidden: true },
    parent: { select: { hidden: true, parent: { select: { hidden: true } } } },
  },
} satisfies { select: Prisma.ProductCategorySelect };
type OfProduct = Prisma.ProductCategoryGetPayload<typeof PRODUCT_CATEGORY>;

/** The category named beside a product; none when it is hidden, or sits under a hidden one. */
export function shownCategory(category: OfProduct | null) {
  if (!category || category.hidden || category.parent?.hidden || category.parent?.parent?.hidden)
    return null;
  const { id, name, parentCategoryId } = category;
  return { id, name, parentCategoryId };
}
