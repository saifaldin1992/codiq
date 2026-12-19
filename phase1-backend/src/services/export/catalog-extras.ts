/**
 * Decision ق-321 — the copy carries the store's categories and coupons too, and «استعادة من
 * نسخة» brings back the ones the store is missing. As with products, restore only ADDS: a
 * category whose name the store still has, or a coupon whose code it still has, is left as it
 * is. Each goes in through the same service the merchant's own screen uses, so every rule it
 * keeps still holds. A coupon's customer group is not carried: groups are customer data.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import { normalizeCouponCode } from "../coupon.service.js";
import { createCoupon } from "../coupon-admin.service.js";
import { CSV_UTF8_BOM, csvGuardedLine, csvLine, csvUnguardField, parseCsv } from "../csv.js";
import { createCategory, normalizeName } from "../product-catalog.service.js";
import { LIVE } from "../soft-delete/constants.js";

const CATEGORY_HEADER = ["name", "parent_name"];
const COUPON_HEADER = [
  "code",
  "kind",
  "percent_off",
  "amount_off_iqd",
  "min_subtotal_iqd",
  "max_uses_total",
  "max_uses_per_customer",
  "starts_at",
  "ends_at",
  "is_active",
  "campaign_tag",
];

const sheetText = (lines: string[]) => Buffer.from(CSV_UTF8_BOM + lines.join(""), "utf8");

export async function exportCategoriesCsv(storeId: string) {
  const db = await dbForStore(storeId);
  const rows = await db.productCategory.findMany({
    where: { storeId, ...LIVE },
    select: { name: true, parent: { select: { name: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const body = rows.map((row) => csvGuardedLine([row.name, row.parent?.name ?? ""]));
  return sheetText([csvLine(CATEGORY_HEADER), ...body]);
}

export async function exportCouponsCsv(storeId: string) {
  const db = await dbForStore(storeId);
  const rows = await db.coupon.findMany({
    where: { storeId, ...LIVE },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const body = rows.map((row) =>
    csvGuardedLine([
      row.code,
      row.kind,
      row.percentOff,
      row.amountOffIqd,
      row.minSubtotalIqd,
      row.maxUsesTotal,
      row.maxUsesPerCustomer,
      row.startsAt?.toISOString() ?? "",
      row.endsAt?.toISOString() ?? "",
      row.isActive,
      row.campaignTag ?? "",
    ])
  );
  return sheetText([csvLine(COUPON_HEADER), ...body]);
}

/** A sheet as records keyed by its header, every cell unguarded. */
function records(data: Buffer | undefined, required: string) {
  if (!data) return [];
  let table: string[][];
  try {
    table = parseCsv(new TextDecoder("utf-8", { fatal: true }).decode(data).replace(/^\uFEFF/, ""));
  } catch {
    throw new HttpError(422, "RESTORE_BAD_ZIP", "ملفّ داخل النسخة تالف. ارفع النسخة كما نزّلتها.");
  }
  const [header, ...rows] = table;
  if (!header?.includes(required)) return [];
  return rows.map((row) =>
    Object.fromEntries(header.map((name, index) => [name, csvUnguardField(row[index] ?? "")]))
  );
}

/** Categories the store does not have, parents before children. */
async function missingCategories(storeId: string, data: Buffer | undefined) {
  const db = await dbForStore(storeId);
  const live = await db.productCategory.findMany({
    where: { storeId, ...LIVE },
    select: { id: true, normalizedName: true },
  });
  const have = new Map(live.map((row) => [row.normalizedName, row.id]));
  const wanted = records(data, "name").filter(
    (row) => row.name?.trim() && !have.has(normalizeName(row.name))
  );
  const ordered: Array<Record<string, string>> = [];
  const placed = new Set<string>();
  const place = (row: Record<string, string>, depth = 0) => {
    const key = normalizeName(row.name!);
    if (placed.has(key) || depth > 50) return;
    const parent = wanted.find(
      (other) => normalizeName(other.name!) === normalizeName(row.parent_name ?? "")
    );
    if (parent) place(parent, depth + 1);
    placed.add(key);
    ordered.push(row);
  };
  for (const row of wanted) place(row);
  return { have, ordered };
}

export async function restoreCategories(
  storeId: string,
  data: Buffer | undefined,
  dryRun: boolean
) {
  const { have, ordered } = await missingCategories(storeId, data);
  if (dryRun) return { created: ordered.length };
  let created = 0;
  for (const row of ordered) {
    const parentCategoryId = row.parent_name ? have.get(normalizeName(row.parent_name)) : undefined;
    const category = await createCategory(storeId, { name: row.name, parentCategoryId });
    have.set(normalizeName(category.name), category.id);
    created += 1;
  }
  return { created };
}

const numberOrUndefined = (text: string | undefined) => (text ? Number(text) : undefined);

function couponBody(row: Record<string, string>) {
  return {
    code: row.code,
    kind: row.kind,
    percentOff: numberOrUndefined(row.percent_off),
    amountOffIqd: numberOrUndefined(row.amount_off_iqd),
    minSubtotalIqd: numberOrUndefined(row.min_subtotal_iqd),
    maxUsesTotal: numberOrUndefined(row.max_uses_total),
    maxUsesPerCustomer: numberOrUndefined(row.max_uses_per_customer),
    startsAt: row.starts_at || undefined,
    endsAt: row.ends_at || undefined,
    isActive: row.is_active === "true",
    campaignTag: row.campaign_tag || undefined,
  };
}

export async function restoreCoupons(storeId: string, data: Buffer | undefined, dryRun: boolean) {
  const db = await dbForStore(storeId);
  const live = await db.coupon.findMany({
    where: { storeId, ...LIVE },
    select: { codeNormalized: true },
  });
  const have = new Set(live.map((row) => row.codeNormalized));
  const missing = records(data, "code").filter(
    (row) => row.code && !have.has(normalizeCouponCode(row.code) ?? "")
  );
  if (dryRun) return { created: missing.length, failed: [] as string[] };
  let created = 0;
  const failed: string[] = [];
  for (const row of missing) {
    try {
      await createCoupon(storeId, couponBody(row));
      created += 1;
    } catch (error) {
      // One coupon the rules refuse (a code in the wrong shape, a past end date) is named; the
      // rest still go in.
      if (!(error instanceof HttpError)) throw error;
      failed.push(row.code!);
    }
  }
  return { created, failed };
}
