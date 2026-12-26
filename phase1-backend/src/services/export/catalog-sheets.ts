/**
 * ق-429 — the catalog's other half: what products.csv, whose columns are the import's, has no
 * column for.
 */
import { keysetWhere } from "../list-page.js";
import { LIVE } from "../soft-delete/constants.js";
import { eachPage, eachProduct, newestFirst, type CopySheet, type Reading } from "./sheet-walk.js";

const PRODUCT = { id: true, sku: true } as const;
/** A list or an object as it is stored; an empty one is an empty cell. */
const json = (value: unknown) => {
  const written = JSON.stringify(value ?? null);
  return ["null", "[]", "{}"].includes(written) ? "" : written;
};

const productDetails: CopySheet = {
  file: "product_details.csv",
  about: "ما لا يحمله ملفّ المنتجات: العلامة والوسوم والتخفيض والحجز المسبق وحدّ الطلب",
  header: [
    "product_sku",
    "brand",
    "tags",
    "condition",
    "compare_at_price_iqd",
    "sale_percent",
    "sale_starts_at",
    "sale_ends_at",
    "is_preorder",
    "preorder_release_on",
    "preorder_ships_by",
    "preorder_cap",
    "max_per_order",
    "digital_kind",
    "digital_content",
    "published_at",
    "specs_json",
    "attributes_json",
    "market_category",
    "landing_page",
    "pin_position",
    "is_active",
    "seo_title",
    "seo_description",
  ],
  rows: ({ db, storeId, line }) =>
    eachProduct(
      storeId,
      (page) =>
        db.product.findMany({
          ...page,
          where: { ...page.where, ...LIVE },
          include: {
            brand: { select: { name: true } },
            marketCategory: { select: { slug: true } },
          },
        }),
      (row) =>
        line([
          row.sku,
          row.brand?.name,
          row.tags.join(" | "),
          row.condition,
          row.compareAtPriceIqd,
          row.salePercent,
          row.saleStartsAt,
          row.saleEndsAt,
          row.isPreorder,
          row.preorderReleaseOn,
          row.preorderShipsBy,
          row.preorderCap,
          row.maxPerOrder,
          row.digitalKind,
          row.digitalContent,
          row.publishedAt,
          json(row.specs),
          json(row.attributes),
          row.marketCategory?.slug,
          row.landingEnabled,
          row.pinPosition,
          row.isActive,
          row.seoTitle,
          row.seoDescription,
        ])
    ),
};

const variantDetails: CopySheet = {
  file: "variant_details.csv",
  about: "ما لا يحمله ملفّ المنتجات عن كلّ خيار: كلفته عليك ولونه وملاحظة كمّيّته وترتيبه",
  header: [
    "product_sku",
    "variant_sku",
    "cost_iqd",
    "swatch",
    "quantity_note",
    "is_default",
    "position",
  ],
  rows: ({ db, storeId, line }) =>
    eachProduct(
      storeId,
      (page) =>
        db.product.findMany({
          ...page,
          where: { ...page.where, ...LIVE },
          select: {
            ...PRODUCT,
            variants: {
              where: { ...LIVE },
              orderBy: { position: "asc" },
              include: { costs: { select: { costIqd: true } } },
            },
          },
        }),
      async (product) => {
        for (const variant of product.variants)
          await line([
            product.sku,
            variant.sku,
            variant.costs[0]?.costIqd,
            variant.swatch,
            variant.quantityNote,
            variant.isDefault,
            variant.position,
          ]);
      }
    ),
};

const addons: CopySheet = {
  file: "product_addons.csv",
  about: "إضافات المنتجات وأسعارها",
  header: ["product_sku", "name", "price_iqd", "is_active", "position"],
  rows: ({ db, storeId, line }) =>
    eachProduct(
      storeId,
      (page) =>
        db.product.findMany({
          ...page,
          where: { ...page.where, ...LIVE },
          select: { ...PRODUCT, addons: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
        }),
      async (product) => {
        for (const addon of product.addons)
          await line([product.sku, addon.name, addon.priceIqd, addon.isActive, addon.sortOrder]);
      }
    ),
};

const brands: CopySheet = {
  file: "brands.csv",
  about: "علامات المتجر التجاريّة",
  header: ["name"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.storeBrand.findMany({ where: { storeId }, orderBy: { name: "asc" } });
    for (const brand of rows) await line([brand.name]);
  },
};

const collections: CopySheet = {
  file: "collections.csv",
  about: "المجموعات بترتيبها",
  header: ["title", "is_active", "show_in_menu"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.storeCollection.findMany({
      where: { storeId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });
    for (const row of rows) await line([row.title, row.isActive, row.showInMenu]);
  },
};

const collectionProducts: CopySheet = {
  file: "collection_products.csv",
  about: "منتجات كلّ مجموعة بترتيبها",
  header: ["collection", "product_sku"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.storeCollection.findMany({
      where: { storeId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        title: true,
        items: {
          where: { product: { ...LIVE } },
          orderBy: { position: "asc" },
          select: { product: { select: { sku: true } } },
        },
      },
    });
    for (const row of rows) for (const item of row.items) await line([row.title, item.product.sku]);
  },
};

const BUNDLES = 100;
const bundles: CopySheet = {
  file: "bundles.csv",
  about: "الباقات: سعر كلّ باقة وما فيها",
  header: ["bundle", "description", "price_iqd", "is_active", "variant_sku", "quantity"],
  rows: ({ db, storeId, line }) =>
    eachPage(
      BUNDLES,
      (after) =>
        db.productBundle.findMany({
          where: { storeId, ...(after ? { id: { gt: after } } : {}) },
          orderBy: { id: "asc" },
          take: BUNDLES,
          include: {
            items: {
              orderBy: { position: "asc" },
              select: { quantity: true, variant: { select: { sku: true } } },
            },
          },
        }),
      (bundle) => bundle.id,
      async (page) => {
        for (const { items, ...bundle } of page)
          for (const item of items)
            await line([
              bundle.name,
              bundle.description,
              bundle.priceIqd,
              bundle.isActive,
              item.variant.sku,
              item.quantity,
            ]);
      }
    ),
};

const MOVEMENTS = 500;
function movementRows({ db, storeId, line }: Reading) {
  return newestFirst(
    MOVEMENTS,
    (cursor) =>
      db.inventoryMovement.findMany({
        where: { storeId, ...keysetWhere("createdAt", "desc", cursor) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: MOVEMENTS,
      }),
    async (page) => {
      for (const row of page)
        await line([
          row.createdAt,
          row.productSku,
          row.productName,
          row.variantSku,
          row.variantName,
          row.delta,
          row.reason,
        ]);
    }
  );
}
const inventoryMovements: CopySheet = {
  file: "inventory_movements.csv",
  about: "حركة المخزون: كلّ زيادة ونقصان وسببها",
  header: [
    "created_at",
    "product_sku",
    "product_name",
    "variant_sku",
    "variant_name",
    "delta",
    "reason",
  ],
  rows: movementRows,
};

const optionLists: CopySheet = {
  file: "option_lists.csv",
  about: "قوائم القياسات والألوان المحفوظة لمنتجاتك",
  header: ["name", "sizes", "colours_json"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.storeOptionList.findMany({
      where: { storeId },
      orderBy: { name: "asc" },
    });
    for (const row of rows) await line([row.name, row.sizes.join(" | "), json(row.colours)]);
  },
};

export const CATALOG_SHEETS = [
  optionLists,
  productDetails,
  variantDetails,
  addons,
  brands,
  collections,
  collectionProducts,
  bundles,
  inventoryMovements,
];
