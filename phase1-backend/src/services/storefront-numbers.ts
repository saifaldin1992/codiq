/**
 * ق-537 — may a shopper see how many are left of a product, and how many were sold? Two switches
 * on `stores`, both off until the merchant presses them; the numbers are `modules/product-numbers`.
 */
import type { Prisma } from "@prisma/client";
import type { UpdateStorefrontSettingsInput } from "../http/schemas/storefront-config.schema.js";

export const NUMBERS_SELECT = { showStockLeft: true, showSoldCount: true } as const;
type NumbersRow = { showStockLeft: boolean; showSoldCount: boolean };

export const numbersSettings = ({ showStockLeft, showSoldCount }: NumbersRow) => ({
  showStockLeft,
  showSoldCount,
});

export const showsNumbers = (row: NumbersRow) => row.showStockLeft || row.showSoldCount;

/** An absent switch is left as it is: Prisma writes nothing for `undefined`. */
export const numbersUpdate = (input: UpdateStorefrontSettingsInput): Prisma.StoreUpdateInput => ({
  showStockLeft: input.showStockLeft,
  showSoldCount: input.showSoldCount,
});
