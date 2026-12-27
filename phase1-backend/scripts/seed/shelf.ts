/** A made-up store's shelf: sections, products, their choices and the first count. */
import type { Prisma } from "@prisma/client";
import { daysAgo } from "./days.js";

export interface ShelfVariant {
  sku: string;
  name: string;
  priceIqd: number;
  stockQuantity: number;
  options: Record<string, string>;
}
export interface ShelfProduct {
  sku: string;
  name: string;
  description: string;
  priceIqd: number;
  stockQuantity: number;
  lowStockThreshold: number;
  category: string;
  /** The market's own section, by its id. */
  marketCategoryId?: number;
  variants?: ShelfVariant[];
}
export interface ShelfSection {
  name: string;
  children: string[];
}
/** What an order line needs of a choice on the shelf. */
export interface Shelved {
  id: string;
  productId: string;
  productName: string;
  variantName: string | null;
  priceIqd: number;
}

async function putSections(db: Prisma.TransactionClient, storeId: string, tree: ShelfSection[]) {
  const ids = new Map<string, string>();
  const put = async (name: string, parentCategoryId: string | null) => {
    const normalizedName = name.trim().toLocaleLowerCase("ar-IQ");
    const created = await db.productCategory.create({
      data: { storeId, name, normalizedName, parentCategoryId },
      select: { id: true },
    });
    ids.set(name, created.id);
    return created.id;
  };
  for (const root of tree) {
    const rootId = await put(root.name, null);
    for (const child of root.children) await put(child, rootId);
  }
  return ids;
}

/**
 * The database gives a new product its default choice from the product's own columns. The first of
 * its real choices BECOMES that one, so the shopper's list holds no phantom entry; the rest follow.
 */
async function putChoices(
  db: Prisma.TransactionClient,
  storeId: string,
  productId: string,
  product: ShelfProduct
) {
  const made = await db.productVariant.findFirstOrThrow({
    where: { productId, isDefault: true },
    select: { id: true },
  });
  const shelved = (id: string, variant?: ShelfVariant): [string, Shelved] => [
    variant?.sku ?? product.sku,
    {
      id,
      productId,
      productName: product.name,
      variantName: variant?.name ?? null,
      priceIqd: variant?.priceIqd ?? product.priceIqd,
    },
  ];
  const [first, ...rest] = product.variants ?? [];
  if (!first) return [shelved(made.id)];
  await db.productVariant.update({ where: { id: made.id }, data: { ...first, position: 0 } });
  const all = [shelved(made.id, first)];
  for (const [index, variant] of rest.entries()) {
    const { lowStockThreshold } = product;
    const place = { storeId, productId, position: index + 1, isDefault: false, isActive: true };
    const created = await db.productVariant.create({
      data: { ...variant, ...place, lowStockThreshold },
      select: { id: true },
    });
    all.push(shelved(created.id, variant));
  }
  return all;
}

/** Fills the shelf; answers each choice under its own code, for the order lines. */
export async function stockShelf(
  db: Prisma.TransactionClient,
  storeId: string,
  tree: ShelfSection[],
  products: ShelfProduct[]
) {
  const sections = await putSections(db, storeId, tree);
  const bySku = new Map<string, Shelved>();
  for (const product of products) {
    const { variants: _choices, category, ...columns } = product;
    const { id: productId } = await db.product.create({
      data: { storeId, categoryId: sections.get(category) ?? null, ...columns, isActive: true },
      select: { id: true },
    });
    for (const [sku, choice] of await putChoices(db, storeId, productId, product))
      bySku.set(sku, choice);
    const reason = "initial_stock";
    await db.inventoryMovement.create({
      data: { storeId, productId, delta: product.stockQuantity, reason, createdAt: daysAgo(50) },
    });
  }
  return { sections: sections.size, bySku };
}
