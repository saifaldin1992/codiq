/**
 * ق-478 — the codes a store writes by itself. A product saved without a code takes the store's
 * next number («P-1001», «P-1002»…), and an option without one takes its product's code and the
 * next number after it («P-1001-2»). A code the merchant writes is kept as it was written.
 */
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";

const FIRST_CODE = 1001;
const CODE_ROOM = 72; // of the 80 a code may have: the rest is for the option's number

/** Two products saved in the same moment take their numbers one after the other. */
export async function takeCodeTurn(tx: Prisma.TransactionClient, storeId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`product-code:${storeId}`}))`;
}

/** Products in the bin count too: one brought back finds its code still its own. */
export async function nextProductCode(tx: Prisma.TransactionClient, storeId: string) {
  const [row] = await tx.$queryRaw<{ next: number }[]>`
    SELECT (GREATEST(${FIRST_CODE - 1}, COALESCE(MAX(code), 0)) + 1)::int AS next
    FROM (
      SELECT substring(sku from '^P-([0-9]{1,8})$')::int AS code
      FROM products WHERE store_id = ${storeId}::uuid
      UNION ALL
      SELECT substring(sku from '^P-([0-9]{1,8})$')::int
      FROM product_variants WHERE store_id = ${storeId}::uuid
    ) codes`;
  return `P-${row!.next}`;
}

export async function nextOptionCode(
  tx: Prisma.TransactionClient,
  storeId: string,
  productCode: string
) {
  const base = `${productCode.slice(0, CODE_ROOM)}-`;
  const taken = await tx.productVariant.findMany({
    where: { storeId, sku: { startsWith: base } },
    select: { sku: true },
  });
  const numbers = taken.map(({ sku }) => sku.slice(base.length)).filter((n) => /^\d{1,6}$/.test(n));
  return `${base}${Math.max(1, ...numbers.map(Number)) + 1}`;
}

/** The same form sent again names the same product: its id is made from the form's own key. */
export function productIdFor(storeId: string, key: unknown): string | null {
  if (typeof key !== "string" || !key) return null;
  const hex = createHash("sha256").update(`product:${storeId}:${key}`).digest("hex");
  const variant = ((parseInt(hex[16]!, 16) & 3) | 8).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variant}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}
