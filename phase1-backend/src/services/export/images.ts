/**
 * Ideas study ح-6 — the pictures inside the store's full copy. Each live product's images go in at
 * their largest stored size (`full`; a legacy row's one original), under `images/<n>.<ext>`, and
 * `images.csv` says which product (by SKU) each file belongs to and in what order — a SKU is free
 * text, so it never becomes a path. ق-429: the store's own pictures too — its logo, its cover and
 * its banners, which `banners.csv` lists with where each one shows.
 *
 * The copy has a budget: the whole ZIP has to fit back through the restore upload. A picture that
 * does not fit is left out before it is read — its row says how large it is — and one that is no
 * longer stored is passed over; the read-me names every one that stayed out.
 *
 * ق-428: one picture at a time, from the bucket to the file on the disk.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { CSV_UTF8_BOM, csvGuardedLine } from "../csv.js";
import { getProductImageBytes } from "../storage/bucket.js";
import { CATEGORY_ORDER } from "../store-categories.js";
import { LIVE } from "../soft-delete/constants.js";
import { eachPage } from "./sheet-walk.js";
import type { ZipWriter } from "./zip.js";

/** Below the restore upload's 100 MB, with room for the sheets beside the pictures. */
const EXPORT_IMAGE_BUDGET_BYTES = 80 * 1024 * 1024;

const EXTENSION: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

type Stored = { objectKey: string | null; contentType: string | null; byteSize: number | null };

/** A picture that is not in the copy, as the read-me says it. */
export type LeftOut = { what: string; why: "size" | "missing" };

/** The object the row names is not in the bucket: that one picture stays out, the copy goes on. */
const isGone = (error: unknown) => (error as { name?: string })?.name === "NoSuchKey";

/** Puts in the pictures that fit the budget; what stays out is named. */
function pictures(zip: Pick<ZipWriter, "add">, budget: number) {
  let used = 0;
  const leftOut: LeftOut[] = [];
  const without = (what: string, why: LeftOut["why"]) => {
    leftOut.push({ what, why });
    return null;
  };
  return {
    leftOut,
    /** The file's name in the copy, or null when the picture stayed out. */
    put: async (stem: string, what: string, { objectKey, contentType, byteSize }: Stored) => {
      if (!objectKey) return null;
      if (used + (byteSize ?? 0) > budget) return without(what, "size");
      const data = await getProductImageBytes(objectKey).catch((error: unknown) => {
        if (isGone(error)) return null;
        throw error;
      });
      if (!data) return without(what, "missing");
      if (used + data.length > budget) return without(what, "size");
      used += data.length;
      const name = `images/${stem}.${EXTENSION[contentType ?? ""] ?? "img"}`;
      await zip.add(name, data, { stored: true });
      return name;
    },
  };
}

const PAGE = 200;

type Db = Awaited<ReturnType<typeof dbForStore>>;
type Put = ReturnType<typeof pictures>["put"];

/** The store's own pictures; answers `banners.csv`. */
async function storePictures(db: Db, storeId: string, put: Put) {
  const store = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: {
      logoObjectKey: true,
      logoContentType: true,
      logoByteSize: true,
      coverObjectKey: true,
      coverContentType: true,
      coverByteSize: true,
      appIconObjectKey: true,
      appIconContentType: true,
      appIconByteSize: true,
      banners: { orderBy: [{ placement: "asc" }, { sortOrder: "asc" }] },
    },
  });
  await put("logo", "الشعار", {
    objectKey: store.logoObjectKey,
    contentType: store.logoContentType,
    byteSize: store.logoByteSize,
  });
  await put("cover", "الغلاف", {
    objectKey: store.coverObjectKey,
    contentType: store.coverContentType,
    byteSize: store.coverByteSize,
  });
  await put("app-icon", "أيقونة الهاتف", {
    objectKey: store.appIconObjectKey,
    contentType: store.appIconContentType,
    byteSize: store.appIconByteSize,
  });
  let banners = csvGuardedLine(["file", "placement", "link_url", "alt_text", "is_active"]);
  let shown = 0;
  for (const banner of store.banners) {
    shown += 1;
    const file = (await put(`banner-${shown}`, `البنر ${shown}`, banner)) ?? "";
    const { placement, linkUrl, altText, isActive } = banner;
    banners += csvGuardedLine([file, placement, linkUrl, altText, isActive]);
  }
  return banners;
}

/** ق-535: the categories' pictures, by the category's name; `category-images.csv`. */
async function categoryPictures(db: Db, storeId: string, put: Put) {
  const rows = await db.productCategory.findMany({
    where: { storeId, ...LIVE, imageObjectKey: { not: null } },
    orderBy: CATEGORY_ORDER,
  });
  let manifest = csvGuardedLine(["category", "file"]);
  let nth = 0;
  for (const row of rows) {
    nth += 1;
    const picture = {
      objectKey: row.imageObjectKey,
      contentType: row.imageContentType,
      byteSize: row.imageByteSize,
    };
    const file = await put(`category-${nth}`, `القسم ${row.name}`, picture);
    if (file) manifest += csvGuardedLine([row.name, file]);
  }
  return manifest;
}

/** Each live product's pictures, by SKU — the store's own unique name for it; `images.csv`. */
async function productPictures(db: Db, storeId: string, put: Put) {
  let manifest = csvGuardedLine(["product_sku", "file"]);
  let count = 0;
  await eachPage(
    PAGE,
    (after) =>
      db.product.findMany({
        where: { storeId, ...LIVE, ...(after === undefined ? {} : { sku: { gt: after } }) },
        orderBy: { sku: "asc" },
        take: PAGE,
        select: {
          sku: true,
          images: {
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
            select: { objectKey: true, contentType: true, byteSize: true },
          },
        },
      }),
    (product) => product.sku,
    async (page) => {
      for (const { sku, images } of page) {
        let nth = 0;
        for (const image of images) {
          nth += 1;
          // `full` lives at objectKey itself for a variant set; a legacy row IS its original.
          const name = await put(String(count + 1), `المنتج ${sku}، الصورة ${nth}`, image);
          if (!name) continue;
          count += 1;
          manifest += csvGuardedLine([sku, name]);
        }
      }
    }
  );
  return manifest;
}

export async function exportImages(
  storeId: string,
  zip: Pick<ZipWriter, "add">,
  budget = EXPORT_IMAGE_BUDGET_BYTES
) {
  const db = await dbForStore(storeId);
  const { put, leftOut } = pictures(zip, budget);
  const banners = await storePictures(db, storeId, put);
  const categories = await categoryPictures(db, storeId, put);
  const images = await productPictures(db, storeId, put);
  await zip.add("images.csv", Buffer.from(CSV_UTF8_BOM + images, "utf8"));
  await zip.add("banners.csv", Buffer.from(CSV_UTF8_BOM + banners, "utf8"));
  await zip.add("category-images.csv", Buffer.from(CSV_UTF8_BOM + categories, "utf8"));
  return { leftOut };
}
