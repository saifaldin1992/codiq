/**
 * ق-176 — the stock movement log, READ.
 *
 * `inventory_movements` has been written in thirteen places since phase 7 —
 * every sale, restock, return inspection and manual adjustment lands a row
 * with a delta and a reason — and PG-2 gave it snapshot columns (product name,
 * SKU, variant name) stamped by a trigger so the history stays legible after
 * the product itself is purged. The one read in the repository was a `count()`
 * that printed a number inside the delete-confirm sheet, beside a sentence
 * promising the merchant that «سجل حركة المخزون يُحفظ دائماً».
 *
 * It was. Nobody could open it. This is the door.
 *
 * House list dialect (20-2): keyset on `(createdAt, id)`, cursor minted by
 * `encodeListCursor`, page cut by `pageOf`, limit parsed once by
 * `parseListLimit`. `productId` narrows to one product and `q` to those it names (ق-533),
 * one that is gone included, by the name its row kept — the question a merchant actually
 * asks («لماذا نقص هذا؟») — and the cursor stays valid across the narrowing because the
 * keyset is on time, not on position.
 */
import { prisma } from "../db/prisma.js";
import { matchingProductIds } from "./product-search.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "./list-page.js";

const INVENTORY_MOVEMENTS_KIND = "merchant.inventory.movements";

interface InventoryMovementRow {
  id: string;
  productId: string | null;
  variantId: string | null;
  delta: number;
  reason: string;
  /** Snapshot at the time of the movement — survives the product's deletion. */
  productName: string;
  productSku: string;
  variantName: string | null;
  variantSku: string | null;
  createdAt: Date;
  /** ق-533: who changed it by hand; null for a sale. `name` is null for the merchant himself. */
  by: { kind: string; name: string | null } | null;
}

type Written = { actorKind: string | null; actorId: string | null };
async function withNames<Row extends Written>(rows: Row[]) {
  const staff = rows.flatMap((row) => (row.actorKind === "staff" ? [row.actorId!] : []));
  const people = await prisma.staff.findMany({
    where: { id: { in: Array.from(new Set(staff)) } },
    select: { id: true, displayName: true },
  });
  const names = new Map(people.map((one) => [one.id, one.displayName]));
  return rows.map(({ actorKind, actorId, ...row }) => ({
    ...row,
    by: actorKind ? { kind: actorKind, name: names.get(actorId!) ?? null } : null,
  }));
}

export async function listInventoryMovements(
  storeId: string,
  rawLimit: unknown,
  rawCursor: unknown,
  rawProductId: unknown,
  q?: unknown
): Promise<{ movements: InventoryMovementRow[]; nextCursor: string | null }> {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(INVENTORY_MOVEMENTS_KIND, rawCursor, {});
  const productId =
    typeof rawProductId === "string" && rawProductId.trim() ? rawProductId.trim() : undefined;
  const ids = await matchingProductIds(storeId, q);
  const kept = { contains: String(q ?? "").trim(), mode: "insensitive" as const };

  const rows = await prisma.inventoryMovement.findMany({
    where: {
      storeId,
      ...(productId ? { productId } : {}),
      ...(ids ? { OR: [{ productId: { in: ids } }, { productName: kept }] } : {}),
      ...keysetWhere("createdAt", "desc", cursor),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: {
      id: true,
      productId: true,
      variantId: true,
      delta: true,
      reason: true,
      productName: true,
      productSku: true,
      variantName: true,
      variantSku: true,
      createdAt: true,
      actorKind: true,
      actorId: true,
    },
  });

  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(INVENTORY_MOVEMENTS_KIND, last.createdAt, last.id)
  );
  return { movements: await withNames(page), nextCursor };
}
