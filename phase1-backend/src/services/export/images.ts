/**
 * Ideas study ح-6 — the product pictures inside the store's full copy. Each live product's images
 * go in at their largest stored size (`full`; a legacy row's one original), under
 * `images/<n>.<ext>`, and `images.csv` says which product (by SKU) each file belongs to and in
 * what order — a SKU is free text, so it never becomes a path.
 *
 * The copy has a budget: the whole ZIP has to fit back through the restore upload. Pictures past
 * it are counted, not silently dropped — the read-me says how many stayed out.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { CSV_UTF8_BOM, csvGuardedLine } from "../csv.js";
import { getProductImageBytes } from "../storage/bucket.js";
import { LIVE } from "../soft-delete/constants.js";

/** Below the restore upload's 100 MB, with room for the sheets beside the pictures. */
const EXPORT_IMAGE_BUDGET_BYTES = 80 * 1024 * 1024;

const EXTENSION: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

export async function exportImages(storeId: string, budget = EXPORT_IMAGE_BUDGET_BYTES) {
  const db = await dbForStore(storeId);
  const rows = await db.productImage.findMany({
    where: { storeId, product: { storeId, ...LIVE } },
    select: { objectKey: true, contentType: true, product: { select: { sku: true } } },
    orderBy: [{ product: { sku: "asc" } }, { sortOrder: "asc" }, { id: "asc" }],
  });
  const files: { name: string; data: Buffer; stored: true }[] = [];
  let manifest = `${CSV_UTF8_BOM}${csvGuardedLine(["product_sku", "file"])}`;
  let used = 0;
  let omitted = 0;
  for (const row of rows) {
    // `full` lives at objectKey itself for a variant set, and a legacy row IS its original.
    const data = await getProductImageBytes(row.objectKey);
    if (used + data.length > budget) {
      omitted += 1;
      continue;
    }
    used += data.length;
    const name = `images/${files.length + 1}.${EXTENSION[row.contentType] ?? "img"}`;
    files.push({ name, data, stored: true });
    manifest += csvGuardedLine([row.product.sku, name]);
  }
  return { files, manifest: Buffer.from(manifest, "utf8"), omitted };
}
