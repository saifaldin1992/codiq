/**
 * ق-498 — the owner's directories search the whole platform, not the page on the screen: a
 * merchant by his business, his own name, his email or his phone; a store by its name, its link or
 * its merchant. Words are folded by the database's own rule (ق-404), like every search of names.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { cursorDate, type ListCursor } from "./list-page.js";
import { containsWords } from "./search/contains.js";
import { toAsciiDigits } from "../../../shared/text/digits.js";

const DIRECTORIES = {
  merchants: {
    from: Prisma.sql`merchants row`,
    fields: ["row.business_name", "row.owner_name", "row.email"],
  },
  stores: {
    from: Prisma.sql`stores row JOIN merchants m ON m.id = row.merchant_id`,
    fields: ["row.name", "row.slug", "m.business_name", "m.email"],
  },
} as const;

/** The number as it is stored: +964 and the ten digits, however he typed it. */
function phoneMatches(words: string) {
  const digits = toAsciiDigits(words)
    .replace(/[\s+-]/g, "")
    .replace(/^(00964|964|0)/, "");
  return /^\d{4,}$/.test(digits)
    ? Prisma.sql`OR row.phone_normalized LIKE ${`%${digits}%`}`
    : Prisma.empty;
}

/** The ids of one page of what matches, newest first — the order both directories read in. */
export async function searchedIds(
  directory: keyof typeof DIRECTORIES,
  words: string,
  cursor: ListCursor | undefined,
  take: number
): Promise<string[]> {
  const { from, fields } = DIRECTORIES[directory];
  const named = Prisma.join(
    fields.map((field) => containsWords(Prisma.raw(field), words)),
    " OR "
  );
  const phone = directory === "merchants" ? phoneMatches(words) : Prisma.empty;
  const after = cursor
    ? Prisma.sql`AND (row.created_at, row.id) < (${cursorDate(cursor)}, ${cursor.id}::uuid)`
    : Prisma.empty;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT row.id FROM ${from}
    WHERE (${named} ${phone}) ${after}
    ORDER BY row.created_at DESC, row.id DESC LIMIT ${take}`;
  return rows.map((row) => row.id);
}

type PlatformTargetKind = "merchant" | "store";

/**
 * Who an act is for, found by name: at most ten, each with the value the act's own route takes (a
 * merchant's email, a store's link).
 */
export async function platformTargets(kind: PlatformTargetKind, words: string) {
  const order = [{ createdAt: "desc" as const }, { id: "desc" as const }];
  if (kind === "merchant") {
    const ids = await searchedIds("merchants", words, undefined, 10);
    const rows = await prisma.merchant.findMany({
      where: { id: { in: ids } },
      select: { email: true, businessName: true },
      orderBy: order,
    });
    return rows.map((row) => ({ value: row.email, name: row.businessName, detail: row.email }));
  }
  const ids = await searchedIds("stores", words, undefined, 10);
  const rows = await prisma.store.findMany({
    where: { id: { in: ids } },
    select: { slug: true, name: true, merchant: { select: { businessName: true } } },
    orderBy: order,
  });
  return rows.map((row) => ({
    value: row.slug,
    name: row.name,
    detail: row.merchant.businessName,
  }));
}
