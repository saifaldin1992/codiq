/**
 * ق-569 — a store's products as Meta and TikTok read them: one line each, at the price its page
 * shows at this moment. Written whole and then sent: they take away what a file does not name, so
 * half of one would empty the merchant's ads.
 *
 * Their two field tables agree on everything but the name of the product's number, so it stands
 * under both names:
 *   https://developers.facebook.com/documentation/ads-commerce/commerce-platform/catalog/fields
 *   https://ads.tiktok.com/help/article/catalog-product-parameters
 */
import type { Prisma } from "@prisma/client";
import { dbForStore } from "../../db/tenant-router.js";
import { csvLine, csvQuotedLine } from "../../services/csv.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { publicProducts } from "../../services/storefront/catalog.js";

const PAGE = 100;
/** Pictures beside the first; both take ten at most. */
const MORE_PICTURES = 4;
const [TITLE_MOST, DESCRIPTION_MOST] = [200, 5000];

/** What enters: it is on sale and has a picture. No ad platform takes medicine on prescription. */
export const IN_FILE = {
  ...LIVE,
  isActive: true,
  requiresPrescription: false,
  images: { some: {} },
} satisfies Prisma.ProductWhereInput;

const COLUMNS = [
  "id",
  "sku_id",
  "title",
  "description",
  "availability",
  "condition",
  "price",
  "sale_price",
  "link",
  "image_link",
  "additional_image_link",
  "brand",
  "product_type",
] as const;
type Line = Record<(typeof COLUMNS)[number], string>;

const BREAKS = new RegExp("[\\p{Cc}\\s]+", "gu");
/** One line of plain text: no control character survives, and none of its words are cut in two. */
function plain(text: string | null, most: number) {
  const clean = (text ?? "").replace(BREAKS, " ").trim();
  if (clean.length <= most) return clean;
  const cut = clean.slice(0, most);
  return cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : most);
}
const dinars = (amount: number) => `${amount} IQD`;

type Card = Awaited<ReturnType<typeof publicProducts>>["products"][number];

/** The price before, when it is lowered now: the one its card crosses out. */
function pricesOf({ minPriceIqd, listPriceIqd, compareAtPriceIqd }: Card) {
  const before = Math.max(listPriceIqd ?? 0, compareAtPriceIqd ?? 0);
  return before > minPriceIqd
    ? { price: dinars(before), sale_price: dinars(minPriceIqd) }
    : { price: dinars(minPriceIqd), sale_price: "" };
}

const EXTRAS = {
  id: true,
  condition: true,
  isPreorder: true,
  brand: { select: { name: true } },
  images: { select: { id: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
} satisfies Prisma.ProductSelect;
type Extras = Prisma.ProductGetPayload<{ select: typeof EXTRAS }>;

/** The store as the file needs it: its pages, its pictures, and whether it takes orders now. */
interface FileStore {
  id: string;
  name: string;
  url: string;
  picturesUrl: string;
  takesOrders: boolean;
}

function lineOf(store: FileStore, card: Card, extras: Extras): Line {
  const [first, ...more] = extras.images
    .slice(0, MORE_PICTURES + 1)
    .map(({ id }) => `${store.picturesUrl}/products/${card.id}/images/${id}/share.jpg`);
  const title = plain(card.name, TITLE_MOST);
  const onSale = extras.isPreorder ? "preorder" : "in stock";
  return {
    id: card.id,
    sku_id: card.id,
    title,
    description: plain(card.description, DESCRIPTION_MOST) || `${title} — ${store.name}`,
    availability: store.takesOrders && card.isAvailable ? onSale : "out of stock",
    condition: extras.condition,
    ...pricesOf(card),
    link: `${store.url}/products/${card.id}`,
    image_link: first!,
    additional_image_link: more.join(","),
    brand: extras.brand?.name ?? store.name,
    product_type: card.category?.name ?? "",
  };
}

export async function adsCatalogFile(store: FileStore): Promise<string> {
  const db = await dbForStore(store.id);
  const lines = [csvLine(COLUMNS)];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<typeof publicProducts>> = await publicProducts(
      store.id,
      PAGE,
      cursor ?? undefined
    );
    const ids = page.products.map((card) => card.id);
    const rows = await db.product.findMany({
      where: { ...IN_FILE, storeId: store.id, id: { in: ids } },
      select: EXTRAS,
    });
    const extras = new Map(rows.map((row) => [row.id, row]));
    for (const card of page.products) {
      const own = extras.get(card.id);
      if (!own) continue;
      const line = lineOf(store, card, own);
      lines.push(csvQuotedLine(COLUMNS.map((name) => line[name])));
    }
    cursor = page.nextCursor;
  } while (cursor);
  return lines.join("");
}
