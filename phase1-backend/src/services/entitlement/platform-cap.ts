/**
 * The platform's own ceiling over every plan («stores.max» and friends, set on the owner's
 * settings screen). The registry promised it sits above the plan; the limit checks read the plan
 * alone, so a cap below a plan was shown and never enforced. Read here directly rather than
 * through config.service, which itself reads plans.
 */
import type { DbClient, PlanFeatureCode } from "./plans.js";

const PLATFORM_CAP_SETTING: Record<PlanFeatureCode, string> = {
  max_stores: "stores.max",
  max_products: "catalog.products_max",
  max_categories: "catalog.categories_max",
  max_staff: "team.staff_max",
  max_monthly_orders: "orders.monthly_max",
  max_monthly_sales: "till.sales_monthly_max",
  max_image_storage_mb: "storage.image_mb_max",
};

export async function platformCapFor(
  client: DbClient,
  feature: PlanFeatureCode
): Promise<number | null> {
  const row = await client.platformSetting.findUnique({
    where: { key: `config.${PLATFORM_CAP_SETTING[feature]}` },
    select: { value: true },
  });
  if (!row) return null;
  try {
    const value: unknown = JSON.parse(row.value);
    return Number.isInteger(value) && (value as number) >= 0 ? (value as number) : null;
  } catch {
    return null;
  }
}

/** The limit that actually applies: the plan's, tightened by the platform's cap. */
export async function effectiveLimit(
  client: DbClient,
  plan: { limits: Record<PlanFeatureCode, number> },
  feature: PlanFeatureCode
): Promise<number> {
  const cap = await platformCapFor(client, feature);
  return cap === null ? plan.limits[feature] : Math.min(plan.limits[feature], cap);
}
