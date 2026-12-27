/**
 * A record written twice (P2002), said by its own name: which code or name is taken, and where.
 */
import { Prisma } from "@prisma/client";
import { EMAIL_TAKEN_ON_PLATFORM } from "../auth/auth.errors.js";

type Refusal = { code: string; message: string };

/** The accounts a person signs in with: one email across all of them. */
const SIGNS_IN = new Set(["PlatformOwner", "Merchant", "Staff", "PlatformStaff"]);

/** What a repeated record is called: by its model and the column repeated, or its table. */
const DUPLICATES: (Refusal & { model: string; column?: string; table: string })[] = [
  // Review of batches 11-13: the one-reversal-per-order index (migration 20261129100000) is the
  // floor under the ledger's own check; its refusal is that check's answer, not «an account».
  {
    model: "LedgerEntry",
    table: "ledger_entries",
    code: "ALREADY_REVERSED",
    message: "هذا الطلب معكوس مالياً بالفعل.",
  },
  {
    model: "OrderTag",
    table: "order_tags",
    code: "ORDER_TAGS_CONFLICT",
    message:
      "عُدّلت وسوم هذا الطلب من جهاز آخر في اللحظة نفسها — أعِد فتح الطلب وحفظ الوسوم من جديد.",
  },
  {
    model: "ProductCategory",
    column: "normalized_name",
    table: "product_categories",
    code: "DUPLICATE_CATEGORY",
    message: "يوجد تصنيف بهذا الاسم في المتجر.",
  },
  {
    model: "Coupon",
    column: "code",
    table: "coupons",
    code: "DUPLICATE_COUPON_CODE",
    message: "يوجد كوبون بهذا الرمز في المتجر.",
  },
  {
    model: "ProductVariant",
    column: "sku",
    table: "product_variants",
    code: "DUPLICATE_VARIANT_SKU",
    message: "يوجد خيار بهذا الرمز في المتجر.",
  },
  {
    model: "Product",
    column: "sku",
    table: "products",
    code: "DUPLICATE_PRODUCT_SKU",
    message: "يوجد منتج بهذا الرمز في المتجر.",
  },
  {
    model: "PlanUpgradeRequest",
    table: "plan_upgrade_requests",
    code: "DUPLICATE_UPGRADE_REQUEST",
    message: "لديك طلب ترقية معلق بالفعل — بانتظار مراجعة إدارة المنصة.",
  },
];

const said = (code: string, message: string): Refusal => ({ code, message });

function byName(model: string, target: string): Refusal | undefined {
  const named = DUPLICATES.find(
    (row) =>
      target.includes(row.table) ||
      (row.model === model && (!row.column || target.includes(row.column)))
  );
  if (named) return said(named.code, named.message);
  if ((model === "Store" || target.includes("stores")) && /slug|default_subdomain/.test(target))
    return said("DUPLICATE_STORE_SLUG", "رابط المتجر مستخدم بالفعل.");
  if (!target.includes("phone_normalized")) return undefined;
  return model === "Merchant"
    ? said("DUPLICATE_MERCHANT_PHONE", "رقم الهاتف مسجَّل لحساب تاجر آخر على المنصة.")
    : said("DUPLICATE_CUSTOMER_PHONE", "هذا الرقم مسجّل في المتجر — سجّل دخولك.");
}

/** Null for an error that is not a repeated record. */
export function duplicateRefusal(error: unknown): Refusal | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002")
    return null;
  // On PostgreSQL the target is the COLUMNS («store_id, sku»), so the record is read from the
  // model; a constraint's own name still counts, for a refusal that carries no model.
  const { target: columns, modelName } = (error.meta ?? {}) as Record<string, unknown>;
  const target = Array.isArray(columns) ? columns.join(",") : String(columns ?? "");
  const model = String(modelName ?? "");
  // 19-ب: `codiq_guard_owner_merchant_staff_email` raises its own 23505 and
  // Prisma turns that into a P2002 with NO target and no message text —
  // `includes("CODIQ_EMAIL_CONFLICT")` in errors.ts never sees it. A target-less
  // P2002 on an identity model IS that trigger, so it gets the same answer.
  if (["", "null", "undefined"].includes(target) && SIGNS_IN.has(model))
    return said("EMAIL_RESERVED_FOR_PLATFORM_OWNER", EMAIL_TAKEN_ON_PLATFORM);
  return byName(model, target) ?? said("DUPLICATE_IDENTITY", "هذا العنصر موجود بالفعل.");
}
