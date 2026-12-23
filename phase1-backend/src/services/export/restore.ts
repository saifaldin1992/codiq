/**
 * Ideas study ح-6 — «استعادة من نسخة»: the owner hands back the ZIP the full copy gave him, and
 * what his store is MISSING comes back — the products (through the very CSV import a merchant
 * already uses, so every rule it enforces still holds) and their pictures.
 *
 * Restore only ADDS. A product whose SKU the store still has (live or in the trash) is left as it
 * is, and a product that already has pictures gets none. Orders, customers, the ledger and the
 * reviews are history written by other people and by money; they stay in the copy to read, and
 * are never written back.
 *
 * ق-321: the categories and coupons it is missing come back too (catalog-extras.ts), and its
 * settings are set to the copy's (settings-copy.ts) — each through its own screen's rules.
 * ق-429: and its collections and delivery rates. ق-454: and each product with every detail
 * products.csv has no column for (product-details.ts), and its bundles.
 *
 * ق-428: the copy stays on the disk; only the entry being used is in memory.
 *
 * `dryRun` answers what would happen and writes nothing — the import's own mandatory preview.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { assertCapabilityAvailable } from "../availability.service.js";
import { dbForStore } from "../../db/tenant-router.js";
import { csvLine, csvUnguardField, parseCsv } from "../csv.js";
import { commitProductsImport, validateProductsCsv } from "../csv-transfer.service.js";
import { addProductImages } from "../product-catalog.service.js";
import { LIVE } from "../soft-delete/constants.js";
import { detectedImageType } from "../storage/validate.js";
import { openWorkFile } from "../work/files.js";
import { restoreCategories, restoreCollections, restoreCoupons } from "./catalog-extras.js";
import { planDetails, writeDetails } from "./product-details.js";
import { restoreSettings } from "./settings-copy.js";
import { openZip, type ZipReader } from "./unzip.js";

/** The upload route's ceiling; the bound on what the archive may unpack to sits above it. */
export const RESTORE_UPLOAD_BYTES = 100 * 1024 * 1024;
const LIMITS = {
  maxEntries: 20_000,
  maxTotalBytes: 300 * 1024 * 1024,
  maxEntryBytes: 32 * 1024 * 1024,
};
/** As many as one upload takes (the gallery route's cap). */
const IMAGES_PER_PRODUCT = 8;

type Store = { id: string; merchantId: string };
/** What another module writes back from its own sheet, after the products. */
type Restorer = (
  store: Store,
  data: Buffer | undefined,
  dryRun: boolean
) => Promise<{ created: number; failed: string[] }>;
type Request = { dryRun: boolean; restoreBundles: Restorer };

const notACopy = () =>
  new HttpError(422, "RESTORE_NOT_A_COPY", "هذا الملف ليس نسخة كوديك: لا يحوي products.csv.");

function sheet(data: Buffer) {
  try {
    return parseCsv(new TextDecoder("utf-8", { fatal: true }).decode(data));
  } catch {
    throw new HttpError(422, "RESTORE_BAD_ZIP", "ملفّ داخل النسخة تالف. ارفع النسخة كما نزّلتها.");
  }
}

/** products.csv without the products the store already has, and the SKUs it still brings. */
function missingProducts(data: Buffer, existing: Set<string>) {
  const [header, ...rows] = sheet(data);
  const column = header?.indexOf("product_sku") ?? -1;
  if (!header || column < 0) throw notACopy();
  const kept = rows.filter((row) => !existing.has(csvUnguardField(row[column] ?? "")));
  const skus = new Set(kept.map((row) => csvUnguardField(row[column] ?? "")));
  const skipped = new Set(rows.map((row) => csvUnguardField(row[column] ?? "")));
  for (const sku of Array.from(skus)) skipped.delete(sku);
  const csv = Buffer.from([header, ...kept].map(csvLine).join(""), "utf8");
  return { csv, rows: kept.length, skus, skipped: skipped.size };
}

/** images.csv: SKU → its picture files' names, in the copy's order. */
async function pictureFiles(copy: ZipReader) {
  const manifest = await copy.read("images.csv");
  const bySku = new Map<string, string[]>();
  if (!manifest) return bySku;
  for (const [rawSku, rawFile] of sheet(manifest).slice(1)) {
    const name = csvUnguardField(rawFile ?? "");
    const sku = csvUnguardField(rawSku ?? "");
    if (!sku || !copy.has(name)) continue;
    bySku.set(sku, [...(bySku.get(sku) ?? []), name]);
  }
  return bySku;
}

function asUpload(data: Buffer, index: number): Express.Multer.File {
  const type = detectedImageType(data);
  return {
    fieldname: "images",
    originalname: `restored-${index + 1}.${type?.extension ?? "img"}`,
    encoding: "7bit",
    mimetype: type?.contentType ?? "application/octet-stream",
    size: data.length,
    buffer: data,
  } as Express.Multer.File;
}

/** Products with no picture yet that the copy has pictures for: id, SKU and the files. */
async function galleriesToFill(storeId: string, pictures: Map<string, string[]>) {
  if (!pictures.size) return [];
  const db = await dbForStore(storeId);
  const bare = await db.product.findMany({
    where: { storeId, ...LIVE, sku: { in: Array.from(pictures.keys()) }, images: { none: {} } },
    select: { id: true, sku: true },
  });
  return bare.map((product) => ({
    ...product,
    files: pictures.get(product.sku)!.slice(0, IMAGES_PER_PRODUCT),
  }));
}

async function fillGalleries(storeId: string, copy: ZipReader, pictures: Map<string, string[]>) {
  let added = 0;
  const failed: string[] = [];
  for (const product of await galleriesToFill(storeId, pictures)) {
    const files = [];
    for (const name of product.files) files.push(asUpload((await copy.read(name))!, files.length));
    try {
      added += (await addProductImages(storeId, product.id, files)).length;
    } catch (error) {
      // One product's pictures are whole or absent (addProductImages); a refused set — a plan
      // limit, an unreadable file — is named, and the rest still go in.
      if (!(error instanceof HttpError)) throw error;
      failed.push(product.sku);
    }
  }
  return { added, failed };
}

/** Coupons are a plan feature: a store whose plan has them closed gets none back. */
async function couponsOpen(store: Store) {
  try {
    await assertCapabilityAvailable("offers.coupons", store);
    return true;
  } catch (error) {
    if (error instanceof HttpError) return false;
    throw error;
  }
}

/** ق-321 — after the products (which may already create some categories of their own). */
async function restoreExtras(store: Store, copy: ZipReader, { dryRun, restoreBundles }: Request) {
  const categories = await restoreCategories(store.id, await copy.read("categories.csv"), dryRun);
  const coupons = (await couponsOpen(store))
    ? await restoreCoupons(store.id, await copy.read("coupons.csv"), dryRun)
    : { created: 0, failed: [] };
  const collections = await restoreCollections(
    store.id,
    {
      collections: await copy.read("collections.csv"),
      products: await copy.read("collection_products.csv"),
    },
    dryRun
  );
  const bundles = await restoreBundles(store, await copy.read("bundles.csv"), dryRun);
  const settings = await restoreSettings(store, await copy.read("settings.json"), dryRun);
  const counts = dryRun
    ? {
        newCategories: categories.created,
        newCoupons: coupons.created,
        newCollections: collections.created,
        newBundles: bundles.created,
      }
    : {
        createdCategories: categories.created,
        createdCoupons: coupons.created,
        createdCollections: collections.created,
        createdBundles: bundles.created,
      };
  return {
    ...counts,
    couponsFailed: coupons.failed,
    collectionsFailed: collections.failed,
    bundlesFailed: bundles.failed,
    settings: settings.sections,
    settingsRefused: settings.refused,
  };
}

/** `path`: the uploaded copy, on the disk. */
export async function restoreStoreCopy(store: Store, path: string, request: Request) {
  const file = await openWorkFile(path, "read");
  try {
    return await restoreFrom(store, await openZip(file, LIMITS), request);
  } finally {
    await file.close();
  }
}

async function restoreFrom(store: Store, copy: ZipReader, request: Request) {
  const storeId = store.id;
  const products = await copy.read("products.csv");
  if (!products) throw notACopy();
  const db = await dbForStore(storeId);
  const known = await db.product.findMany({ where: { storeId }, select: { sku: true } });
  const missing = missingProducts(products, new Set(known.map((row) => row.sku)));
  const validation = missing.rows ? await validateProductsCsv(storeId, missing.csv) : null;
  const sheets = {
    details: await copy.read("product_details.csv"),
    options: await copy.read("variant_details.csv"),
    addons: await copy.read("product_addons.csv"),
  };
  const details = planDetails(sheets, validation?.groups ?? []);
  const pictures = await pictureFiles(copy);
  const preview = {
    newProducts: validation?.newProducts ?? 0,
    newVariants: validation?.newVariants ?? 0,
    skippedProducts: missing.skipped,
    codesProducts: details.codesProducts,
    detailsRefused: details.detailsRefused,
    errors: validation?.errors ?? [],
  };
  if (request.dryRun) {
    const bare = await galleriesToFill(storeId, pictures);
    const fromNew = Array.from(missing.skus).map((sku) => pictures.get(sku)?.length ?? 0);
    const images = [...bare.map((product) => product.files.length), ...fromNew].reduce(
      (sum, count) => sum + Math.min(count, IMAGES_PER_PRODUCT),
      0
    );
    return { dryRun: true, ...preview, images, ...(await restoreExtras(store, copy, request)) };
  }
  if (preview.errors.length) return { dryRun: false, ...preview, rejected: true as const };
  const created = validation
    ? await commitProductsImport(storeId, validation, (tx) => writeDetails(tx, storeId, details))
    : null;
  const images = await fillGalleries(storeId, copy, pictures);
  return {
    dryRun: false,
    ...preview,
    createdProducts: created?.createdProducts ?? 0,
    createdVariants: created?.createdVariants ?? 0,
    imagesAdded: images.added,
    imagesFailed: images.failed,
    brandsLeftOut: details.brandsLeftOut,
    ...(await restoreExtras(store, copy, request)),
  };
}
