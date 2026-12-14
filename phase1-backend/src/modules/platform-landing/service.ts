/**
 * Ideas study ع-13 — what the landing page says that is not written in its code: the merchants'
 * words the owner published, and the platform's live numbers. A number is shown only once it is
 * worth saying (LIVE_FLOORS): «٣ متاجر» on a landing page argues against the platform, so below
 * its floor a number is null and the page leaves it out.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import type { TestimonialInput } from "./schema.js";

/** A landing page, not an archive. */
export const MAX_TESTIMONIALS = 12;
/** The smallest number worth putting on the page. */
export const LIVE_FLOORS = { stores: 50, deliveredOrders: 1000 } as const;
/** The counts span every store; they are read at most once in this window. */
const COUNTS_FOR_MS = 10 * 60_000;

const VIEW = {
  id: true,
  authorName: true,
  storeName: true,
  quote: true,
  isPublished: true,
  sortOrder: true,
} as const;
const ORDER = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }];

const notFound = (): never => {
  throw new HttpError(404, "TESTIMONIAL_NOT_FOUND", "الشهادة غير موجودة.");
};

export async function listTestimonials() {
  const rows = await prisma.platformTestimonial.findMany({
    orderBy: ORDER,
    take: MAX_TESTIMONIALS,
    select: VIEW,
  });
  return { testimonials: rows, max: MAX_TESTIMONIALS };
}

export async function createTestimonial(input: TestimonialInput) {
  if ((await prisma.platformTestimonial.count()) >= MAX_TESTIMONIALS) {
    throw new HttpError(
      409,
      "TESTIMONIALS_FULL",
      `الحدّ ${MAX_TESTIMONIALS} شهادة. احذف واحدة قبل أن تضيف غيرها.`
    );
  }
  return { testimonial: await prisma.platformTestimonial.create({ data: input, select: VIEW }) };
}

export async function updateTestimonial(id: string, input: TestimonialInput) {
  const { count } = await prisma.platformTestimonial.updateMany({ where: { id }, data: input });
  if (!count) notFound();
  return {
    testimonial: await prisma.platformTestimonial.findUniqueOrThrow({
      where: { id },
      select: VIEW,
    }),
  };
}

export async function deleteTestimonial(id: string) {
  const { count } = await prisma.platformTestimonial.deleteMany({ where: { id } });
  if (!count) notFound();
}

/** Null below its floor: the page says nothing rather than a small number. */
export const worthSaying = (count: number, floor: number) => (count >= floor ? count : null);

let counted: { at: number; stores: number; deliveredOrders: number } | null = null;

async function liveCounts() {
  const now = Date.now();
  if (counted && now - counted.at < COUNTS_FOR_MS) return counted;
  // Every store at once: the platform's own figure, not one store's data.
  const db = dbForPlatformDesk();
  const [stores, deliveredOrders] = await Promise.all([
    db.store.count({ where: { status: "active" } }),
    db.storeOrder.count({ where: { status: "delivered" } }),
  ]);
  counted = { at: now, stores, deliveredOrders };
  return counted;
}

/** GET /public/landing — the published words, and the numbers worth saying. */
export async function publicLanding() {
  const [testimonials, counts] = await Promise.all([
    prisma.platformTestimonial.findMany({
      where: { isPublished: true },
      orderBy: ORDER,
      take: MAX_TESTIMONIALS,
      select: { id: true, authorName: true, storeName: true, quote: true },
    }),
    liveCounts(),
  ]);
  return {
    testimonials,
    numbers: {
      stores: worthSaying(counts.stores, LIVE_FLOORS.stores),
      deliveredOrders: worthSaying(counts.deliveredOrders, LIVE_FLOORS.deliveredOrders),
    },
  };
}
