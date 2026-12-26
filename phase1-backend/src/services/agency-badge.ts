/**
 * ق-538 — when «وكيل معتمد» shows. The owner accepted a paper, its last day has not passed in
 * Baghdad, and the brand still has the name the paper was accepted for: a merchant who renames a
 * brand does not carry its badge to another. It is worked out at every reading, so it ends by
 * itself on its day.
 */
import type { Prisma } from "@prisma/client";
import type { AgencyBadge, BrandAgencyState } from "../../../shared/storefront/brand-agency.js";
import { baghdadDay } from "./store-traffic.service.js";

/** A calendar day as the `date` column keeps it. */
export const asDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
export const asDay = (date: Date) => date.toISOString().slice(0, 10);
const same = (one: string, other: string) =>
  one.trim().toLowerCase() === other.trim().toLowerCase();

const PAPER = { brandName: true, paperEndsOn: true } as const;
export const inForce = () => ({
  status: "approved",
  paperEndsOn: { gte: asDate(baghdadDay()) },
});

/** Read beside a brand: `agencies: agenciesInForce()`, then `badgeOf(brand)`. */
export const agenciesInForce = () =>
  ({
    where: inForce(),
    orderBy: [{ paperEndsOn: "desc" }, { id: "desc" }],
    select: PAPER,
  }) satisfies Prisma.StoreBrand$agenciesArgs;

type Held = { name: string; agencies: { brandName: string; paperEndsOn: Date }[] };

export function badgeOf(brand: Held): AgencyBadge | null {
  const paper = brand.agencies.find((one) => same(one.brandName, brand.name));
  return paper ? { brandName: brand.name, endsOn: asDay(paper.paperEndsOn) } : null;
}

const LAST = {
  ...PAPER,
  brandId: true,
  status: true,
  decisionNote: true,
  createdAt: true,
} as const;

/** The last paper of each of a store's brands, for its merchant. */
export async function lastPapers(db: Prisma.TransactionClient, storeId: string) {
  const rows = await db.brandAgency.findMany({
    where: { storeId },
    distinct: ["brandId"],
    orderBy: [{ brandId: "asc" }, { createdAt: "desc" }],
    select: LAST,
  });
  return new Map(
    rows.map((row) => [
      row.brandId,
      {
        brandName: row.brandName,
        endsOn: asDay(row.paperEndsOn),
        status: row.status as NonNullable<BrandAgencyState["lastPaper"]>["status"],
        note: row.decisionNote,
        sentAt: row.createdAt.toISOString(),
      },
    ])
  );
}

/** A product's brand as a shopper reads it. */
export const brandShown = (brand: (Held & { id: string }) | null) =>
  brand ? { id: brand.id, name: brand.name, agency: badgeOf(brand) } : null;
