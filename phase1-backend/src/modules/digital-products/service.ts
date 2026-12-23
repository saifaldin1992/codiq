/**
 * Digital products, the merchant's side: what a product hands over, and its stock of codes.
 *
 * A digital product has ONE option (its default variant), and that variant's stock IS its codes:
 * uploading adds stock, removing an unsold code takes it away (`services/digital-codes.ts`). So
 * the reservation that stops two buyers taking the last unit, and the availability the shop shows,
 * guard the codes without knowing about them.
 * A content product hands the same thing to every buyer; its stock is whatever the merchant sets.
 *
 * A digital product ships free (the `free_delivery` tag, ك-5): an order of digital products alone
 * pays no delivery; beside a physical product the fee is paid, as for any mixed order.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import { TERMINAL_ORDER_STATUSES } from "../../../../shared/orders/transitions.js";
import {
  codeFingerprints,
  codesOpen,
  lockCodeStock,
  openCode,
  refusePreorderOfCodes,
  refuseWhileCodesClosed,
  sealCode,
  syncCodeStock,
} from "../../services/digital-codes.js";

const FREE_DELIVERY_TAG = "free_delivery";

async function ownProduct(db: Prisma.TransactionClient, storeId: string, productId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(productId))
    throw new HttpError(404, "PRODUCT_NOT_FOUND", "المنتج غير موجود.");
  const product = await db.product.findFirst({
    where: { id: productId, storeId, deletedAt: null },
    select: {
      id: true,
      tags: true,
      digitalKind: true,
      digitalContent: true,
      isPreorder: true,
      variants: { where: { deletedAt: null }, select: { id: true, isDefault: true } },
    },
  });
  if (!product) throw new HttpError(404, "PRODUCT_NOT_FOUND", "المنتج غير موجود.");
  return product;
}

/** What the merchant sees: the kind, the content, and how many codes are left and gone. */
export async function digitalSummary(storeId: string, productId: string) {
  const db = await dbForStore(storeId);
  const product = await ownProduct(db, storeId, productId);
  const counts = await db.digitalCode.groupBy({
    by: ["status"],
    where: { storeId, productId: product.id },
    _count: { _all: true },
  });
  const count = (status: string) => counts.find((row) => row.status === status)?._count._all ?? 0;
  // The newest unsold codes, so a wrong paste can be taken back one by one.
  const latest = await db.digitalCode.findMany({
    where: { storeId, productId: product.id, status: "available" },
    select: { id: true, code: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  });
  return {
    codesOpen: await codesOpen(db),
    kind: product.digitalKind,
    content: product.digitalContent,
    codes: { available: count("available"), delivered: count("delivered") },
    latestCodes: latest.map((row) => ({ id: row.id, code: openCode(row.code) })),
  };
}

/** What a product hands over does not change under an order that is still waiting for it. */
async function changeKind(
  tx: Prisma.TransactionClient,
  storeId: string,
  productId: string,
  kind: "codes" | "content" | null
) {
  if (kind === "codes") await refuseWhileCodesClosed(tx);
  const waiting = await tx.storeOrder.count({
    where: {
      storeId,
      status: { notIn: [...TERMINAL_ORDER_STATUSES] },
      items: { some: { productId } },
    },
  });
  if (waiting > 0)
    throw new HttpError(
      409,
      "PRODUCT_HAS_OPEN_ORDERS",
      "لهذا المنتج طلبات لم تكتمل؛ أكملها أو ألغها ثمّ غيّر ما يسلّمه."
    );
}

export async function setDigital(
  storeId: string,
  productId: string,
  input: { kind: "codes" | "content" | null; content?: string | null }
) {
  const db = await dbForStore(storeId);
  await db.$transaction(async (tx) => {
    await ownProduct(tx, storeId, productId);
    // The lock checkout takes: no order is written while the kind changes.
    await tx.$queryRaw`
      SELECT id FROM products
       WHERE id = ${productId}::uuid AND store_id = ${storeId}::uuid AND deleted_at IS NULL
         FOR UPDATE`;
    const product = await ownProduct(tx, storeId, productId);
    const changes = input.kind !== product.digitalKind;
    if (changes) await changeKind(tx, storeId, product.id, input.kind);
    refusePreorderOfCodes(product.isPreorder, input.kind);
    if (input.kind && product.variants.length > 1)
      throw new HttpError(
        422,
        "DIGITAL_PRODUCT_HAS_OPTIONS",
        "المنتج الرقميّ بخيار واحد؛ احذف الخيارات الأخرى أولاً."
      );
    const tags =
      input.kind && !product.tags.includes(FREE_DELIVERY_TAG)
        ? [...product.tags, FREE_DELIVERY_TAG]
        : product.tags;
    await tx.product.update({
      where: { id: product.id },
      data: {
        digitalKind: input.kind,
        digitalContent: input.kind === "content" ? (input.content ?? null) : null,
        tags,
      },
    });
    if (changes && input.kind === "codes")
      await syncCodeStock(tx, storeId, product.id, "digital_codes_only");
  });
  return digitalSummary(storeId, productId);
}

/** Adds the pasted codes; an empty line or a code the product already has is skipped. */
export async function addCodes(storeId: string, productId: string, raw: string[]) {
  const db = await dbForStore(storeId);
  return db.$transaction(async (tx) => {
    const product = await ownProduct(tx, storeId, productId);
    if (product.digitalKind !== "codes")
      throw new HttpError(422, "NOT_A_CODES_PRODUCT", "اجعل المنتج «رموزاً» قبل رفع الرموز.");
    await refuseWhileCodesClosed(tx);
    await lockCodeStock(tx, storeId, product.id);
    const pasted = Array.from(new Set(raw.map((code) => code.trim()).filter(Boolean))).map(
      (code) => ({ code, keys: codeFingerprints(product.id, code) })
    );
    const known = await tx.digitalCode.findMany({
      where: { productId: product.id, codeKey: { in: pasted.flatMap((row) => row.keys) } },
      select: { codeKey: true },
    });
    const have = new Set(known.map((row) => row.codeKey));
    const fresh = pasted.filter((row) => !row.keys.some((key) => have.has(key)));
    // One millisecond apart, so «oldest first» hands them over in the order they were pasted.
    const at = Date.now();
    await tx.digitalCode.createMany({
      data: fresh.map(({ code, keys }, index) => ({
        storeId,
        productId: product.id,
        code: sealCode(code),
        codeKey: keys[0],
        createdAt: new Date(at + index),
      })),
    });
    await syncCodeStock(tx, storeId, product.id, "digital_codes_added");
    return { added: fresh.length, skipped: raw.length - fresh.length };
  });
}

/** Removes one code nobody has bought or is waiting for, and the unit of stock it was. */
export async function removeCode(storeId: string, productId: string, codeId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(codeId))
    throw new HttpError(404, "DIGITAL_CODE_NOT_FOUND", "الرمز غير موجود أو بيع.");
  const db = await dbForStore(storeId);
  await db.$transaction(async (tx) => {
    const product = await ownProduct(tx, storeId, productId);
    await lockCodeStock(tx, storeId, product.id);
    const removed = await tx.digitalCode.deleteMany({
      where: { id: codeId, storeId, productId: product.id, status: "available" },
    });
    if (removed.count !== 1)
      throw new HttpError(404, "DIGITAL_CODE_NOT_FOUND", "الرمز غير موجود أو بيع.");
    const { free } = await syncCodeStock(tx, storeId, product.id, "digital_code_removed");
    if (free < 0)
      throw new HttpError(
        409,
        "DIGITAL_CODE_PROMISED",
        "هذا الرمز محجوز لطلب ينتظر التسليم؛ أضف رمزاً بديلاً قبل حذفه."
      );
  });
}
