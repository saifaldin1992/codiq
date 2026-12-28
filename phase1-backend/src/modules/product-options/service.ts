/**
 * ق-530 — the sizes and colours of a product in one press. The merchant sends every combination
 * the product should have; the ones it lacks are made with their codes, the ones it has keep
 * their code and stock, and the ones left out leave: deleted, or hidden when a past order or a
 * cart in use names them. An option the merchant wrote by hand, with other words, is not touched.
 */
import type { Prisma, ProductVariant } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { COLOUR, SIZE } from "../../../../shared/merchant/product-axes.js";
import type { Combination } from "../../http/schemas/product-options.schema.js";
import { refuseOptionOnDigital } from "../../services/digital-codes.js";
import { nextOptionCode, takeCodeTurn } from "../../services/product-codes.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { variantPayload } from "../../services/variant-fields.js";
import { dropVariant, variantHold } from "../../services/variant-removal.js";

type Tx = Prisma.TransactionClient;
type Product = { id: string; storeId: string; sku: string; lowStockThreshold: number };

const optionsOf = ({ size, colour }: Combination) => ({
  ...(size ? { [SIZE]: size } : {}),
  ...(colour ? { [COLOUR]: colour } : {}),
});
const keyOf = (options: Record<string, unknown>) =>
  JSON.stringify([options[SIZE] ?? null, options[COLOUR] ?? null]);

/** Made here, or the product's one plain option: neither was named by hand. */
function isGenerated(variant: ProductVariant) {
  const names = Object.keys((variant.options ?? {}) as object);
  if (!names.length) return variant.isDefault;
  return names.every((name) => name === SIZE || name === COLOUR);
}

function wantedByKey(combinations: Combination[]) {
  const wanted = new Map(combinations.map((row) => [keyOf(optionsOf(row)), row]));
  if (wanted.size !== combinations.length)
    throw new HttpError(422, "DUPLICATE_COMBINATION", "التركيبة نفسها مكتوبة أكثر من مرة.");
  if (!combinations.some((row) => row.isActive))
    throw new HttpError(422, "NO_COMBINATION_SHOWN", "أبقِ تركيبة واحدة ظاهرة على الأقل.");
  return wanted;
}

/** What a combination says about its option, whether the option is made now or was there. */
const fieldsOf = (row: Combination, position: number) => ({
  name: [row.size, row.colour].filter(Boolean).join("، "),
  priceIqd: row.priceIqd,
  isActive: row.isActive,
  position,
  options: optionsOf(row),
  ...(row.swatch === undefined ? {} : { swatch: row.swatch?.toLowerCase() ?? null }),
});

async function stockArrived(tx: Tx, product: Product, variantId: string, delta: number) {
  if (!delta) return;
  const { storeId, id: productId } = product;
  const reason = "initial_stock";
  await tx.inventoryMovement.create({ data: { storeId, productId, variantId, delta, reason } });
}

async function makeOption(tx: Tx, product: Product, row: Combination, position: number) {
  const { storeId, id: productId } = product;
  const sku = await nextOptionCode(tx, storeId, product.sku);
  const made = await tx.productVariant.create({
    data: {
      ...fieldsOf(row, position),
      storeId,
      productId,
      sku,
      lowStockThreshold: product.lowStockThreshold,
      stockQuantity: row.stockQuantity,
      isDefault: false,
    },
  });
  await stockArrived(tx, product, made.id, row.stockQuantity);
  return made.id;
}

/** The plain option nobody has ordered becomes the first new combination, with its stock. */
async function turnPlain(tx: Tx, product: Product, plain: ProductVariant, row: Combination) {
  const { stockQuantity } = row;
  await tx.productVariant.update({
    where: { id: plain.id },
    data: { ...fieldsOf(row, 0), stockQuantity },
  });
  await stockArrived(tx, product, plain.id, stockQuantity - plain.stockQuantity);
}

/** The ones left out: deleted, or hidden when something still names them or he may not delete. */
async function leaveOut(tx: Tx, storeId: string, gone: ProductVariant[], mayDelete: boolean) {
  let hidden = 0;
  for (const { id } of gone) {
    if (mayDelete && !(await variantHold(tx, id))) await dropVariant(tx, storeId, id);
    else {
      await tx.productVariant.update({ where: { id }, data: { isActive: false } });
      hidden += 1;
    }
  }
  return { hidden, removed: gone.length - hidden };
}

/** The product keeps one default option; it is always one of those shown. */
async function settleDefault(tx: Tx, productId: string, options: ProductVariant[], first: string) {
  const current = options.find((option) => option.isDefault);
  if (current?.id === first) return;
  if (current)
    await tx.productVariant.update({ where: { id: current.id }, data: { isDefault: false } });
  await tx.productVariant.update({ where: { id: first, productId }, data: { isDefault: true } });
}

async function lockProduct(tx: Tx, storeId: string, productId: string) {
  await tx.$queryRaw`SELECT id FROM products
    WHERE id = ${productId}::uuid AND store_id = ${storeId}::uuid AND deleted_at IS NULL
    FOR UPDATE`;
  const product = await tx.product.findFirst({
    where: { id: productId, storeId, ...LIVE },
    include: { variants: { where: LIVE, orderBy: { position: "asc" } } },
  });
  if (!product) throw new HttpError(404, "RESOURCE_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");
  refuseOptionOnDigital(product);
  return product;
}

/** Writes each combination in its order; answers the first one shown. */
async function writeCombinations(
  tx: Tx,
  product: Product & { variants: ProductVariant[] },
  rows: Combination[]
) {
  const optionsNow = product.variants.filter((option) => isGenerated(option));
  const byKey = new Map(
    optionsNow.map((option) => [keyOf({ ...(option.options as object) }), option])
  );
  const plain = byKey.get(keyOf({}));
  let spare = plain && !(await variantHold(tx, plain.id)) ? plain : null;
  const kept = new Set<string>();
  let first: string | null = null;
  for (let position = 0; position < rows.length; position += 1) {
    const row = rows[position]!;
    const known = byKey.get(keyOf(optionsOf(row)));
    let id = known?.id;
    if (known) {
      const { priceIqd, ...fields } = fieldsOf(row, position);
      const data = row.keepPrice ? fields : { ...fields, priceIqd };
      await tx.productVariant.update({ where: { id }, data });
    } else if (spare && row.isActive && !first) {
      await turnPlain(tx, product, spare, row);
      id = spare.id;
      spare = null;
    } else id = await makeOption(tx, product, row, position);
    kept.add(id!);
    if (row.isActive) first ??= id!;
  }
  return { first: first!, gone: optionsNow.filter((option) => !kept.has(option.id)) };
}

export async function setProductOptions(
  storeId: string,
  productId: string,
  combinations: Combination[],
  mayDelete: boolean
) {
  wantedByKey(combinations);
  const db = await dbForStoreWrite(storeId);
  return db.$transaction(
    async (tx) => {
      await takeCodeTurn(tx, storeId);
      const product = await lockProduct(tx, storeId, productId);
      const { first, gone } = await writeCombinations(tx, product, combinations);
      await settleDefault(tx, productId, product.variants, first);
      const left = await leaveOut(tx, storeId, gone, mayDelete);
      const variants = await tx.productVariant.findMany({
        where: { productId, storeId, ...LIVE },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      });
      return { variants: variants.map(variantPayload), ...left };
    },
    { timeout: 20_000 }
  );
}
