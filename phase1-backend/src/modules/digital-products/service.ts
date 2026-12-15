/**
 * Digital products, the merchant's side: what a product hands over, and its stock of codes.
 *
 * A digital product has ONE option (its default variant), and that variant's stock IS its codes:
 * uploading adds stock, removing an unsold code takes it away. So everything the platform already
 * does with stock — the reservation that stops two buyers taking the last unit, the availability
 * the shop shows, the decrement at completion — guards the codes without knowing about them.
 * A content product hands the same thing to every buyer; its stock is whatever the merchant sets.
 *
 * A digital product ships free (the `free_delivery` tag, ك-5): an order of digital products alone
 * pays no delivery; beside a physical product the fee is paid, as for any mixed order.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import { moveStock } from "../../services/digital-delivery.js";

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
    kind: product.digitalKind,
    content: product.digitalContent,
    codes: { available: count("available"), delivered: count("delivered") },
    latestCodes: latest,
  };
}

export async function setDigital(
  storeId: string,
  productId: string,
  input: { kind: "codes" | "content" | null; content?: string | null }
) {
  const db = await dbForStore(storeId);
  await db.$transaction(async (tx) => {
    const product = await ownProduct(tx, storeId, productId);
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
    const unique = Array.from(new Set(raw.map((code) => code.trim()).filter(Boolean)));
    // One millisecond apart, so «oldest first» hands them over in the order they were pasted.
    const at = Date.now();
    const created = await tx.digitalCode.createMany({
      data: unique.map((code, index) => ({
        storeId,
        productId: product.id,
        code,
        createdAt: new Date(at + index),
      })),
      skipDuplicates: true,
    });
    await moveStock(tx, storeId, product, created.count, "digital_codes_added");
    return { added: created.count, skipped: raw.length - created.count };
  });
}

/** Removes one code nobody has bought yet, and the unit of stock it was. */
export async function removeCode(storeId: string, productId: string, codeId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(codeId))
    throw new HttpError(404, "DIGITAL_CODE_NOT_FOUND", "الرمز غير موجود أو بيع.");
  const db = await dbForStore(storeId);
  await db.$transaction(async (tx) => {
    const product = await ownProduct(tx, storeId, productId);
    const removed = await tx.digitalCode.deleteMany({
      where: { id: codeId, storeId, productId: product.id, status: "available" },
    });
    if (removed.count !== 1)
      throw new HttpError(404, "DIGITAL_CODE_NOT_FOUND", "الرمز غير موجود أو بيع.");
    await moveStock(tx, storeId, product, -1, "digital_code_removed");
  });
}
