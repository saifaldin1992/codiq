/**
 * ق-501 — whether a store link is free, asked by the sign-up form while the merchant writes it, and
 * one like it that is when it is taken. The registration checks again by itself: this answer is
 * for the person typing, never a promise that the link is kept.
 */
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";
import { isReservedStoreSlug } from "./reserved-slugs.js";
import { STORE_SLUG_MESSAGE, STORE_SLUG_PATTERN } from "./store-slug.js";

const ENDINGS = ["-shop", "-store", "-iq", "-2", "-3", "-4", "-5"];

export async function storeLinkState(raw: unknown) {
  if (typeof raw !== "string" || !STORE_SLUG_PATTERN.test(raw))
    throw new HttpError(422, "INVALID_STORE_SLUG", STORE_SLUG_MESSAGE);
  const likeIt = ENDINGS.map((ending) => `${raw}${ending}`);
  const usable = [raw, ...likeIt].filter(
    (slug) => STORE_SLUG_PATTERN.test(slug) && !isReservedStoreSlug(slug)
  );
  const held = await prisma.store.findMany({
    where: { OR: [{ slug: { in: usable } }, { defaultSubdomain: { in: usable } }] },
    select: { slug: true, defaultSubdomain: true },
    take: usable.length * 2,
  });
  const taken = new Set(held.flatMap((store) => [store.slug, store.defaultSubdomain]));
  const free = usable.filter((slug) => !taken.has(slug));
  const available = free[0] === raw;
  return { slug: raw, available, suggestion: available ? null : (free[0] ?? null) };
}
