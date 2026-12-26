/**
 * ق-513 — how the owner arranges the market: the order of its banners and of its categories, and
 * the name of what each banner leads to, so that he reads a name and not an address.
 */
import type { MarketBanner } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { forgetMarketCategories } from "../market-catalog/categories.service.js";

/** The first given is the first shown; one deleted meanwhile is passed over. */
export async function orderBanners(ids: string[]) {
  await prisma.$transaction(
    ids.map((id, sortOrder) =>
      prisma.marketBanner.updateMany({ where: { id }, data: { sortOrder } })
    )
  );
  return { ordered: ids.length };
}

export async function orderCategories(ids: number[]) {
  await prisma.$transaction(
    ids.map((id, sortOrder) =>
      prisma.marketCategory.updateMany({ where: { id }, data: { sortOrder } })
    )
  );
  forgetMarketCategories();
  return { ordered: ids.length };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Link = Pick<MarketBanner, "linkKind" | "linkTarget">;

/** Of each kind, the names of what these links lead to. Bounded by the banners asked about. */
const NAMES: Record<string, (targets: string[]) => Promise<[string, string][]>> = {
  product: async (targets) =>
    (
      await dbForPlatformDesk().product.findMany({
        where: { id: { in: targets.filter((id) => UUID.test(id)) }, deletedAt: null },
        select: { id: true, name: true },
      })
    ).map((row) => [row.id, row.name]),
  store: async (targets) =>
    (
      await dbForPlatformDesk().store.findMany({
        where: { slug: { in: targets } },
        select: { slug: true, name: true },
      })
    ).map((row) => [row.slug, row.name]),
  category: async (targets) =>
    (
      await prisma.marketCategory.findMany({
        where: { slug: { in: targets } },
        select: { slug: true, nameAr: true },
      })
    ).map((row) => [row.slug, row.nameAr]),
  collection: async (targets) =>
    (
      await prisma.marketCollection.findMany({
        where: { slug: { in: targets } },
        select: { slug: true, title: true },
      })
    ).map((row) => [row.slug, row.title]),
  mall: async (targets) =>
    (
      await prisma.marketMall.findMany({
        where: { slug: { in: targets } },
        select: { slug: true, name: true },
      })
    ).map((row) => [row.slug, row.name]),
};

/** The rows with `linkName`: the name, or null when nothing of that address is there. */
export async function withLinkNames<Row extends Link>(rows: Row[]) {
  const names = new Map<string, string>();
  for (const [kind, find] of Object.entries(NAMES)) {
    const targets = rows.flatMap((row) =>
      row.linkKind === kind && row.linkTarget ? [row.linkTarget] : []
    );
    if (!targets.length) continue;
    for (const [target, name] of await find(targets)) names.set(`${kind} ${target}`, name);
  }
  return rows.map((row) => ({
    ...row,
    linkName: names.get(`${row.linkKind} ${row.linkTarget}`) ?? null,
  }));
}
