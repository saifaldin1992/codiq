/**
 * ق-559 — what the merchant himself does with a thing his plan put away. Shown again, it takes a
 * place in the plan like a new one. Deleted, it is written as it was before the plan, and comes
 * back so.
 */
import type { Prisma } from "@prisma/client";
import { assertWithinPlanLimit } from "../entitlement.service.js";

type Tx = Prisma.TransactionClient;

export async function makeRoomFor(tx: Tx, product: { id: string; storeId: string }) {
  const { merchantId } = await tx.store.findUniqueOrThrow({
    where: { id: product.storeId },
    select: { merchantId: true },
  });
  await assertWithinPlanLimit(tx, merchantId, "max_products", 1, "أو احذف منتجاً آخر ليظهر هذا");
  await tx.product.update({
    where: { id: product.id },
    data: { planHiddenAt: null, planHiddenWasActive: null },
  });
}

/** Within `inCategoryRoom`, which has counted it. */
export const showPutAwayCategory = (tx: Tx, id: string) =>
  tx.productCategory.update({
    where: { id },
    data: { hidden: false, planHiddenAt: null, planHiddenWasHidden: null },
  });

export const productAsItWas = (product: {
  isActive: boolean;
  planHiddenWasActive: boolean | null;
}) => ({
  deletedWasActive: product.planHiddenWasActive ?? product.isActive,
  ...{ planHiddenAt: null, planHiddenWasActive: null },
});

export const categoryAsItWas = (category: {
  hidden: boolean;
  planHiddenWasHidden: boolean | null;
}) => ({
  hidden: category.planHiddenWasHidden ?? category.hidden,
  ...{ planHiddenAt: null, planHiddenWasHidden: null },
});

export const seatAsItWas = (seat: { isActive: boolean; planHiddenAt: Date | null }) => ({
  deletedWasActive: seat.isActive || seat.planHiddenAt !== null,
  planHiddenAt: null,
});
