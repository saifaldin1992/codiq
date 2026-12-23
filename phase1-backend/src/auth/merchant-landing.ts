/**
 * ق-416 — the store a merchant's sign-in opens, and the page he lands on.
 *
 * A session names exactly one store. His open stores come first, in the switcher's own order, so
 * «the default store» and «the first row in the switcher» are the same store. With none open he
 * still signs in: the account, its subscription and its numbers are his whatever his stores are.
 * A store he closed himself lands him on the switch that opens it; one the platform stopped, on
 * his subscription.
 */
import { prisma } from "../db/prisma.js";
import { HttpError } from "./auth.errors.js";
import { merchantStoreDashboardPath } from "./redirects.js";

export async function merchantLanding(merchantId: string) {
  const stores = await prisma.store.findMany({
    where: { merchantId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, slug: true, status: true, isActive: true },
  });
  const open = stores.filter((store) => store.isActive);
  const target = open[0] ?? stores.find((store) => store.status === "closed") ?? stores[0];
  if (!target)
    throw new HttpError(
      403,
      "MERCHANT_NO_ACTIVE_STORE",
      "حسابك سليم، لكن لا متجر مرتبط به حالياً. تواصل مع إدارة المنصة."
    );
  const dashboard = merchantStoreDashboardPath(target.slug);
  const page = target.isActive
    ? open.length > 1
      ? "?stores=switch"
      : ""
    : target.status === "closed"
      ? "/stores/manage"
      : "/settings/subscription";
  return { storeId: target.id, path: `${dashboard}${page}`, storeCount: open.length };
}
