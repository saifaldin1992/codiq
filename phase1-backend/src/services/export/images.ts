/**
 * Ideas study ح-6 — the pictures inside the store's full copy. Each live product's images go in at
 * their largest stored size (`full`; a legacy row's one original), under `images/<n>.<ext>`, and
 * `images.csv` says which product (by SKU) each file belongs to and in what order — a SKU is free
 * text, so it never becomes a path. ق-429: the store's own pictures too — its logo, its cover and
 * its banners, which `banners.csv` lists with where each one shows.
 *
 * The copy has a budget: the whole ZIP has to fit back through the restore upload. Pictures past
 * it are counted, not silently dropped — the read-me says how many stayed out.
 *
 * ق-428: one picture at a time, from the bucket to the file on the disk.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { CSV_UTF8_BOM, csvGuardedLine } from "../csv.js";
import { getProductImageBytes } from "../storage/bucket.js";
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

type Stored = { objectKey: string | null; contentType: string | null };

/** The object the row names is not in the bucket: that one picture stays out, the copy goes on. */
const isGone = (error: unknown) => (error as { name?: string })?.name === "NoSuchKey";

/** Puts pictures in until the budget is spent; what stays out is counted. */
function pictures(zip: ZipWriter, budget: number) {
  let used = 0;
  let omitted = 0;
  return {
    omitted: () => omitted,
    /** The file's name in the copy, or null when the picture stayed out. */
    put: async (stem: string, { objectKey, contentType }: Stored) => {
      if (!objectKey) return null;
      const data =
        used < budget
          ? await getProductImageBytes(objectKey).catch((error: unknown) => {
              if (isGone(error)) return null;
              throw error;
            })
          : null;
      if (!data || used + data.length > budget) {
        if (data) used = budget; // spent: the rest are counted without being read
        omitted += 1;
        return null;
      }
      used += data.length;
      const name = `images/${stem}.${EXTENSION[contentType ?? ""] ?? "img"}`;
      await zip.add(name, data, { stored: true });
      return name;
    },
  };
}

const PAGE = 200;

export async function exportImages(
  storeId: string,
  zip: ZipWriter,
  budget = EXPORT_IMAGE_BUDGET_BYTES
) {
  const db = await dbForStore(storeId);
  const { put, omitted } = pictures(zip, budget);
  const store = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: {
      logoObjectKey: true,
      logoContentType: true,
      coverObjectKey: true,
      coverContentType: true,
      banners: { orderBy: [{ placement: "asc" }, { sortOrder: "asc" }] },
    },
  });
  await put("logo", { objectKey: store.logoObjectKey, contentType: store.logoContentType });
  await put("cover", { objectKey: store.coverObjectKey, contentType: store.coverContentType });
  let banners = csvGuardedLine(["file", "placement", "link_url", "alt_text", "is_active"]);
  let shown = 0;
  for (const banner of store.banners) {
    shown += 1;
    const file = (await put(`banner-${shown}`, banner)) ?? "";
    const { placement, linkUrl, altText, isActive } = banner;
    banners += csvGuardedLine([file, placement, linkUrl, altText, isActive]);
  }
  let manifest = csvGuardedLine(["product_sku", "file"]);
  let count = 0;
  // By SKU, the store's own unique name for a product.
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
            select: { objectKey: true, contentType: true },
          },
        },
      }),
    (product) => product.sku,
    async (page) => {
      for (const { sku, images } of page)
        for (const image of images) {
          // `full` lives at objectKey itself for a variant set; a legacy row IS its original.
          const name = await put(String(count + 1), image);
          if (!name) continue;
          count += 1;
          manifest += csvGuardedLine([sku, name]);
        }
    }
  );
  await zip.add("images.csv", Buffer.from(CSV_UTF8_BOM + manifest, "utf8"));
  await zip.add("banners.csv", Buffer.from(CSV_UTF8_BOM + banners, "utf8"));
  return { omitted: omitted() };
}
