/**
 * Ideas study ج-9 — the merchant's own words to a shopper who has just ordered («شكراً لطلبك،
 * نتصل بك خلال ساعة»). One column on `stores`, written in «واجهة المتجر», shown under the
 * platform's own confirmation line. The public payload carries `orderThanks` only once written.
 */
import type { Prisma } from "@prisma/client";
import type { UpdateStorefrontSettingsInput } from "../http/schemas/storefront-config.schema.js";

export const THANKS_SELECT = { orderThanksText: true } as const;
type ThanksRow = { orderThanksText: string | null };

export const thanksSettings = (row: ThanksRow) => ({ orderThanksText: row.orderThanksText });

/** `""` or null clears it; the schema has already trimmed it and capped it at 300. */
export function thanksUpdate(input: UpdateStorefrontSettingsInput): Prisma.StoreUpdateInput {
  if (input.orderThanksText === undefined) return {};
  return { orderThanksText: input.orderThanksText?.trim() || null };
}
