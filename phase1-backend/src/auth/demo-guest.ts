import { config } from "../config.js";
import { prisma } from "../db/prisma.js";
import { DEMO_MERCHANT_EMAIL, DEMO_STORE_SLUG } from "../demo/demo-mode.js";
import { merchantEntered } from "../services/idle-stores/entered.js";
import { HttpError } from "./auth.errors.js";
import { createTypedSession } from "./identity.js";
import { merchantStoreDashboardPath } from "./redirects.js";

/**
 * P27-7 — one-click guest entry for the demo environment.
 *
 * Deliberately NOT a privileged back door: it issues the ordinary merchant session
 * (`createTypedSession("merchant", …)`) for the ONE seeded demo merchant, bound to
 * the ONE seeded demo store, with the same 8-hour lifetime and the same store
 * boundary every other merchant session gets. No password is bypassed for anyone
 * else: the merchant is looked up by the hard-coded seeded email only, and a miss
 * is a plain 404 rather than a fallback to "some merchant".
 *
 * Two independent gates keep it out of every other environment: the route is only
 * registered when the flag is on, and this function refuses when the flag is off.
 */
export async function loginDemoMerchantGuest() {
  if (!config.demoMode) throw new HttpError(404, "RESOURCE_NOT_FOUND", "العنصر المطلوب غير موجود.");
  const merchant = await prisma.merchant.findUnique({
    where: { email: DEMO_MERCHANT_EMAIL },
    select: { id: true, isActive: true, approvalStatus: true },
  });
  if (!merchant || !merchant.isActive || merchant.approvalStatus !== "approved") {
    throw new HttpError(404, "DEMO_NOT_SEEDED", "لم تُبذر بيانات النسخة التجريبية بعد.");
  }
  await merchantEntered(merchant.id); // ق-562
  const store = await prisma.store.findFirst({
    where: { slug: DEMO_STORE_SLUG, merchantId: merchant.id, isActive: true },
    select: { id: true, slug: true },
  });
  if (!store) throw new HttpError(404, "DEMO_NOT_SEEDED", "لم تُبذر بيانات النسخة التجريبية بعد.");
  return {
    accessToken: await createTypedSession("merchant", merchant.id, store.id),
    redirectTo: merchantStoreDashboardPath(store.slug),
  };
}
