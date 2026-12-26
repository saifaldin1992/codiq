/**
 * ق-478, ق-530 — everything one press of «احفظ» asks for, in order: the product, its sizes and
 * colours, what it costs, its pictures, then «نشر» when it was asked for, so no shopper meets it
 * half made. Every step may be sent again: the next press goes on from the one that failed.
 */
import { dashboardApi } from "@/lib/dashboard-api";
import { uploadPictures } from "@/lib/product-pictures";
import { t } from "@/i18n";
import { requireWhole } from "@/lib/whole-number";
import { bodyOf, type NewProduct } from "./new-product";
import { combinationsBody, rowsOf } from "./options/combinations";
import type { Category, Product } from "./shared";

type Answer = { product: Product };
type Variants = { variants: { id: string }[] };
type Press = {
  base: string;
  form: NewProduct;
  categories: Category[];
  files: File[];
  saved: Product | null;
};

const put = <T>(url: string, body: unknown) =>
  dashboardApi<T>(url, { method: "PUT", body: JSON.stringify(body) });

async function sendOptions(url: string, form: NewProduct, product: Product) {
  if (!rowsOf(form.options).length) return product.variants ?? [];
  const combinations = combinationsBody(form.options, product.priceIqd);
  return (await put<Variants>(`${url}/options`, { combinations })).variants;
}

export async function sendProduct(
  { base, form, categories, files, saved }: Press,
  publish: boolean,
  attemptKey: (body: string) => string,
  onProduct: (product: Product) => void
) {
  const costIqd = form.costIqd.trim() ? requireWhole(form.costIqd, t("price.cost")) : null;
  const body = bodyOf(form, categories);
  combinationsBody(form.options, body.priceIqd); // a wrong box is refused before anything is saved
  const more = files.length > 0 || costIqd !== null || rowsOf(form.options).length > 0;
  const create = () =>
    dashboardApi<Answer>(`${base}/products`, {
      method: "POST",
      body: JSON.stringify({
        ...body,
        isActive: publish && !more,
        idempotencyKey: attemptKey(JSON.stringify(body)),
      }),
    });
  const { product } = saved
    ? await dashboardApi<Answer>(`${base}/products/${saved.id}`)
    : await create();
  onProduct(product);
  const url = `${base}/products/${product.id}`;
  const variants = await sendOptions(url, form, product);
  if (costIqd !== null)
    await put(`${url}/costs`, { costs: variants.map(({ id }) => ({ variantId: id, costIqd })) });
  if (files.length && !product.images.length) await uploadPictures(`${url}/images`, files);
  if (publish && !product.isActive)
    await dashboardApi(url, { method: "PATCH", body: JSON.stringify({ isActive: true }) });
}
