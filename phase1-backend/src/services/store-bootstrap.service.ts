import { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";
import { GOVERNORATE_KEYS } from "./governorates.js";
import { assertStoreSlugNotReserved } from "./reserved-slugs.js";

/** ق-476: what a new store asks for delivery to any governorate, until its merchant answers. */
export const SUGGESTED_DELIVERY_IQD = 5_000;

// ق-162: the list lives in ONE place now, beside the Arabic name a shopper
// reads. It used to be a private array here and a private label map in
// `DeliveryRatesManager.tsx`, and nothing made the two agree — which is how a
// shopper came to be asked, in Arabic, for a value only stored in English.

/** Creates only locked-ready settings for a new store; no external provider is activated. */
export async function createStoreFoundation(
  input: { merchantId: string; name: string; slug: string; defaultSubdomain: string },
  client: typeof prisma | Prisma.TransactionClient = prisma
) {
  const slug = input.slug.trim().toLowerCase();
  const defaultSubdomain = input.defaultSubdomain.trim().toLowerCase();
  if (!slug || !defaultSubdomain) {
    throw new HttpError(400, "INVALID_STORE_IDENTIFIER", "رابط المتجر ونطاقه الفرعي مطلوبان.");
  }
  // 19-د: this function is the ONE place a slug and a subdomain are written, so
  // it is where the reserved-label rule is unavoidable rather than remembered.
  // Both columns are checked: `default_subdomain` is what `addressOf` matches
  // a hostname against, and nothing forces the two to stay equal forever.
  assertStoreSlugNotReserved(slug);
  assertStoreSlugNotReserved(defaultSubdomain);
  return client.store.create({
    data: {
      merchantId: input.merchantId,
      name: input.name.trim(),
      slug,
      defaultSubdomain,
      customDomain: null,
      paymentMethods: {
        create: [
          // ق-209: lowercase, the code every order carries; the card row that could
          // never be switched on is gone — a gateway arrives with 25أ, not as a dead row.
          { code: "cod", displayName: "الدفع عند الاستلام", isEnabled: true },
        ],
      },
      notificationSettings: {
        // ق-477: his orders reach his mail from the first one. What markets to customers (the
        // forgotten cart) and the daily summary have switches of their own, off until he asks.
        create: { provider: null, apiKey: null, senderId: null, isEnabled: true },
      },
      deliveryRates: {
        create: GOVERNORATE_KEYS.map((governorate) => ({
          governorate,
          amountIqd: SUGGESTED_DELIVERY_IQD,
          isEnabled: true,
          isSuggested: true,
        })),
      },
    },
  });
}
